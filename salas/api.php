<?php
// Salas por internet. Un solo pedido: POST con JSON {a: acción, …}. Va como texto simple para que el navegador no haga
// una consulta previa (en la app el origen es un archivo). Acciones: listar, crear, latido, cerrar, entrar, carta,
// buzon, oficial, los nombres de jugador y su progreso.
declare(strict_types=1);
require __DIR__ . '/_base.php';
header('Access-Control-Allow-Origin: *');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
function fin(int $http, array $r): never { http_response_code($http); echo json_encode($r, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE); exit; }
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { header('Access-Control-Allow-Methods: POST'); header('Access-Control-Allow-Headers: Content-Type'); http_response_code(204); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fin(405, ['error' => 'metodo']);
const TOPE = 48000;
if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > TOPE) fin(413, ['error' => 'grande']);
$crudo = (string) file_get_contents('php://input', false, null, 0, TOPE + 1);
if (strlen($crudo) > TOPE) fin(413, ['error' => 'grande']);
$m = json_decode($crudo, true, 8);
if (!is_array($m) || ($m['cota17'] ?? 0) !== 1 || !is_string($m['a'] ?? null)) fin(400, ['error' => 'formato']);
$ent = fn(string $k, int $a, int $b, int $si = 0): int => is_int($m[$k] ?? null) ? max($a, min($b, $m[$k])) : $si;
$cod = fn(string $k, string $forma): string => is_string($m[$k] ?? null) && preg_match($forma, $m[$k]) ? $m[$k] : '';
$uno = fn(string $k, array $de): string => is_string($m[$k] ?? null) && in_array($m[$k], $de, true) ? $m[$k] : $de[0];
const ID = '/\A[a-z2-9]{12}\z/';
const FICHA = '/\A[a-f0-9]{48}\z/';
$sala = function () use ($cod): array {
    $id = $cod('id', ID);
    $s = $id === '' ? false : pedir('SELECT * FROM c17_salas WHERE id = ?', [$id])->fetch();
    if (!$s) fin(404, ['error' => 'cerrada']);
    return $s;
};
// Solo el dueño de la sala (o de la visita) tiene su ficha; acá queda nada más que el resumen.
$esDe = fn(array $q): bool => ($f = $cod('ficha', FICHA)) !== '' && hash_equals(trim((string) $q['ficha']), hash('sha256', $f));
// Entrega lo que llegó después de `hasta` y borra lo que ya se recibió: si una respuesta se pierde, no se pierde la carta.
$cartas = function (string $sala, string $para) use ($ent): array {
    $hasta = $ent('hasta', 0, PHP_INT_MAX);
    $q = pedir('SELECT n, de, tipo, dato FROM c17_cartas WHERE sala = ? AND para = ? AND n > ? ORDER BY n LIMIT 24', [$sala, $para, $hasta])->fetchAll();
    if ($hasta) pedir('DELETE FROM c17_cartas WHERE sala = ? AND para = ? AND n <= ?', [$sala, $para, $hasta]);
    return array_map(fn($c) => ['n' => (int) $c['n'], 'de' => trim($c['de']), 'tipo' => $c['tipo'], 'dato' => $c['dato']], $q);
};
$mandar = function (string $sala, string $para, string $de, string $tipo, string $dato): void {
    if ((int) pedir('SELECT COUNT(*) FROM c17_cartas WHERE sala = ? AND para = ?', [$sala, $para])->fetchColumn() >= 60) fin(429, ['error' => 'muchos']);
    pedir('INSERT INTO c17_cartas (sala, para, de, tipo, dato, creada) VALUES (?, ?, ?, ?, ?, ?)', [$sala, $para, $de, $tipo, $dato, time()]);
};
$dato = function () use ($m): string {
    $d = $m['dato'] ?? null;
    if (!is_string($d) || $d === '' || strlen($d) > LETRAS || !mb_check_encoding($d, 'UTF-8')) fin(400, ['error' => 'formato']);
    return $d;
};
// Los topes por dirección son amplios: con datos móviles, muchos jugadores salen por la misma.
$cupo = fn(string $q, int $n, int $s) => freno($q, $n, $s) ? null : fin(429, ['error' => 'muchos']);
try {
    if (random_int(1, 40) === 1) limpiar();
    switch ($m['a']) {
        case 'listar':
            $cupo('listar', 900, 60);
            $sello = $cod('sello', '/\A\w{4,16}\z/');
            $hace = time() - VIVA;
            $q = pedir('SELECT id, nombre, mapa, modo, tropas, nivel, gente, tope, clave, zona, equipo, version FROM c17_salas WHERE sello = ? AND visto >= ? AND marca NOT IN (SELECT marca FROM c17_bloqueos WHERE hasta > ?) ORDER BY (gente < tope) DESC, gente DESC, creada DESC LIMIT 100', [$sello, $hace, time()])->fetchAll();
            foreach ($q as &$s) foreach (['tropas', 'nivel', 'gente', 'tope', 'clave'] as $k) $s[$k] = (int) $s[$k];
            unset($s);
            $otras = (int) pedir('SELECT COUNT(*) FROM c17_salas WHERE sello <> ? AND visto >= ?', [$sello, $hace])->fetchColumn();
            $of = [];
            foreach (oficiales() as $o) {
                if (!empty($o['saliendo'])) continue;
                foreach ($o['salas'] as $x) {
                    if (empty($x['abierta'])) continue;
                    // El Istmo cambia de terreno entre versiones: solo entra quien lo tiene igual.
                    $vale = $x['mapa'] === 'istmo' && isset($o['sirveIstmo']) ? $o['sirveIstmo'] : ($o['sirve'] ?? []);
                    if ($o['sello'] === $sello || in_array($sello, $vale, true)) $of[] = array_diff_key($x, ['ahora' => 1, 'paso' => 1]) + ['oficial' => 1, 'clave' => 0, 'equipo' => 'pc', 'version' => $o['version']];
                    else $otras++;
                }
            }
            muestrear();
            fin(200, ['ok' => true, 'oficiales' => $of, 'salas' => $q, 'otras' => $otras, 'hielo' => hielo()]);
        case 'presente':
        case 'chau':
            $cupo('presente', 400, 60);
            $yo = $cod('yo', '/\A[0-9a-v]{12}\z/');
            if ($yo === '') fin(400, ['error' => 'formato']);
            if ($m['a'] === 'chau') pedir('DELETE FROM c17_presentes WHERE yo = ?', [$yo]);
            elseif (pedir('UPDATE c17_presentes SET visto = ? WHERE yo = ?', [time(), $yo])->rowCount() < 1)
                try { pedir('INSERT INTO c17_presentes (yo, visto) VALUES (?, ?)', [$yo, time()]); } catch (PDOException) { /* dos avisos en el mismo segundo */ }
            fin(200, ['ok' => true, 'abiertos' => abiertos(), 'minima' => minima()]);
        case 'entrada':
            $cupo('entrada', 90, 60);
            $que = $m['que'] ?? null;
            $red = $m['red'] ?? null;
            $eq = $m['equipo'] ?? null;
            if (!in_array($que, ENTRADAS, true) || !in_array($red, ['wifi', 'datos', 'otra'], true) || !in_array($eq, ['cel', 'pc'], true)) fin(400, ['error' => 'formato']);
            pedir('INSERT INTO c17_entradas (dia, que, red, equipo, n) VALUES (?, ?, ?, ?, 1) ' . (isset(ajustes()['mysql']) ? 'ON DUPLICATE KEY UPDATE n = n + 1' : 'ON CONFLICT(dia, que, red, equipo) DO UPDATE SET n = n + 1'), [intdiv(time(), 86400), $que, $red, $eq]);
            fin(200, ['ok' => true]);
        case 'falla':
            $cupo('falla', 30, 600);
            $que = $m['que'] ?? null;
            if (!in_array($que, ENTRADAS, true) || $que === 'entro') fin(400, ['error' => 'formato']);
            pedir('INSERT INTO c17_fallas (fecha, que, red, equipo, version, nombre, sala, propia, texto, ms, pais) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [time() - $ent('hace', 0, 7 * 86400), $que, $uno('red', ['otra', 'wifi', 'datos']), $uno('equipo', ['pc', 'cel']), $cod('version', '/\A[\d.]{1,16}\z/'), nombreLimpio($m['nombre'] ?? '', 16), nombreLimpio($m['sala'] ?? '', 40), ($m['propia'] ?? false) === true ? 1 : 0, nombreLimpio($m['texto'] ?? '', 160), $ent('ms', 0, 60000), $cod('pais', '/\A[A-Z]{2}(-[A-Z]{1,3})?\z/')]);
            fin(200, ['ok' => true]);
        case 'nombre-ver':
        case 'nombre-pedir':
        case 'nombre-mio':
        case 'nombre-soltar':
            $ver = $m['a'] === 'nombre-ver';
            $cupo($ver ? 'nombrever' : 'nombre', $ver ? 240 : 60, 60);
            $llave = ($s = $cod('llave', '/\A[a-f0-9]{32}\z/')) === '' ? '' : hash('sha256', 'c17nombre|' . $s);
            if (!$ver && $llave === '') fin(400, ['error' => 'formato']);
            if ($m['a'] === 'nombre-soltar') {
                foreach (['c17_nombres', 'c17_progresos', 'c17_vinculos', 'c17_google'] as $x) pedir("DELETE FROM $x WHERE llave = ?", [$llave]);
                fin(200, ['ok' => true]);
            }
            $mio = $llave === '' ? false : pedir('SELECT canon, nombre FROM c17_nombres WHERE llave = ? AND hasta = 0', [$llave])->fetch();
            if ($m['a'] === 'nombre-mio') {
                if (!$mio) fin(404, ['error' => 'nadie']);
                pedir('UPDATE c17_nombres SET visto = ? WHERE canon = ?', [time(), $mio['canon']]);
                fin(200, ['ok' => true, 'nombre' => $mio['nombre'], 'pase' => paseNombre($mio['nombre'])]);
            }
            $n = is_string($m['nombre'] ?? null) && mb_check_encoding($m['nombre'], 'UTF-8') ? trim(mb_substr($m['nombre'], 0, 40)) : '';
            if (($mal = nombreMal($n)) !== '') fin($ver ? 200 : 400, $ver ? ['ok' => true, 'libre' => false, 'motivo' => $mal] : ['error' => $mal]);
            if ($ver) fin(200, ['ok' => true] + (nombreLibre($n, $llave) ? ['libre' => true] : ['libre' => false, 'motivo' => 'ocupado', 'ideas' => nombreIdeas($n)]));
            $c = canon($n);
            $t = time();
            if ($mio && $mio['canon'] === $c) pedir('UPDATE c17_nombres SET nombre = ?, visto = ? WHERE canon = ?', [$n, $t, $c]);
            else {
                // El que venció se suelta recién cuando otro lo pide: si vuelve antes, el dueño lo encuentra.
                if (($v = pedir('SELECT llave, creado, visto, hasta FROM c17_nombres WHERE canon = ?', [$c])->fetch()) && !hash_equals(trim($v['llave']), $llave) && nombreVencido($v))
                    pedir('DELETE FROM c17_nombres WHERE canon = ? AND visto = ?', [$c, $v['visto']]);
                // Volver a uno propio que quedó guardado no cuenta como cambio.
                $vuelve = pedir('SELECT 1 FROM c17_nombres WHERE canon = ? AND llave = ?', [$c, $llave])->fetchColumn();
                if (!$vuelve) {
                    if (!nombreLibre($n)) fin(409, ['error' => 'ocupado', 'ideas' => nombreIdeas($n)]);
                    if ($mio && ($g = pedir('SELECT COUNT(*) AS n, MIN(hasta) AS h FROM c17_nombres WHERE llave = ? AND hasta > ?', [$llave, $t])->fetch()) && (int) $g['n'] >= CAMBIOS) fin(429, ['error' => 'espera', 'dias' => max(1, (int) ceil(((int) $g['h'] - $t) / 86400))]);
                    $mio || $cupo('nombrenuevo', 40, 3600);
                    // Dos personas a la vez: la clave de la tabla deja pasar a una sola.
                    try { pedir('INSERT INTO c17_nombres (canon, nombre, llave, creado, visto, hasta) VALUES (?, ?, ?, ?, ?, 0)', [$c, $n, $llave, $t, $t]); }
                    catch (PDOException) { fin(409, ['error' => 'ocupado', 'ideas' => nombreIdeas($n)]); }
                } else pedir('UPDATE c17_nombres SET nombre = ?, visto = ?, hasta = 0 WHERE canon = ?', [$n, $t, $c]);
                if ($mio) pedir('UPDATE c17_nombres SET hasta = ? WHERE canon = ?', [$t + GUARDADO, $mio['canon']]);
            }
            fin(200, ['ok' => true, 'nombre' => $n, 'pase' => paseNombre($n)]);
        case 'oficial':
            // El servidor oficial cuenta cómo está. Va firmado con una clave que solo tienen él y este sitio.
            $clave = (string) (ajustes()['oficial'] ?? '');
            $cuerpo = is_string($m['cuerpo'] ?? null) ? $m['cuerpo'] : '';
            $hora = $ent('hora', 0, PHP_INT_MAX);
            if (strlen($clave) < 32) fin(403, ['error' => 'sinclave']);
            if (!is_string($m['firma'] ?? null) || !hash_equals(hash_hmac('sha256', $hora . '|' . $cuerpo, $clave), $m['firma'])) { $cupo('firma', 60, 60); fin(403, ['error' => 'firma']); }
            if (abs($hora / 1000 - time()) > 90) fin(403, ['error' => 'hora', 'hora' => time()]);
            $c = json_decode($cuerpo, true, 8);
            $puesto = is_string($c['puesto'] ?? null) && preg_match('/\A[a-z0-9]{1,8}\z/', $c['puesto']) ? $c['puesto'] : fin(400, ['error' => 'formato']);
            // Un pedido repetido (copiado de la red) no sirve: cada uno tiene que ser más nuevo que el anterior.
            if ((int) pedir('SELECT COALESCE(MAX(hora), 0) FROM c17_oficiales WHERE puesto = ?', [$puesto])->fetchColumn() >= $hora) fin(409, ['error' => 'repetido']);
            $salas = [];
            foreach (array_slice(is_array($c['salas'] ?? null) ? $c['salas'] : [], 0, 12) as $x) {
                if (!is_array($x) || !is_string($x['id'] ?? null) || !preg_match('/\Aof-[a-z0-9-]{1,20}\z/', $x['id']) || !isset(MAPAS[$x['mapa'] ?? '']) || !preg_match('#\Awss?://[\w.:/-]{4,120}\z#', (string) ($x['url'] ?? ''))) continue;
                $tope = entero($x['tope'] ?? 16, 2, 32);
                $salas[] = ['id' => $x['id'], 'nombre' => nombreLimpio($x['nombre'] ?? '', 32) ?: MAPAS[$x['mapa']], 'mapa' => $x['mapa'], 'modo' => in_array($x['modo'] ?? '', MODOS, true) ? $x['modo'] : 'bandos', 'tropas' => entero($x['tropas'] ?? 0, 0, 16), 'nivel' => entero($x['nivel'] ?? 1, 0, 2), 'gente' => entero($x['gente'] ?? 0, 0, $tope), 'tope' => $tope, 'zona' => preg_match('/\A[A-Z]{2}(-[A-Z]{1,3})?\z/', (string) ($x['zona'] ?? '')) ? $x['zona'] : '', 'url' => $x['url'], 'abierta' => entero($x['abierta'] ?? 1, 0, 1), 'paso' => round((float) ($x['paso'] ?? 0), 2), 'reglas' => array_slice(array_values(array_filter(is_array($x['reglas'] ?? null) ? $x['reglas'] : [], fn($q) => is_string($q) && preg_match('/\A[\p{Lu}0-9ª ]{3,28}\z/u', $q))), 0, 6), 'ahora' => resumen($x['ahora'] ?? null)];
            }
            $eq = is_array($c['equipo'] ?? null) ? $c['equipo'] : [];
            $equipo = [];
            foreach (['cpu', 'mem', 'memTotal', 'disco', 'discoTotal', 'sube', 'baja', 'carga', 'encendido', 'propia'] as $k) $equipo[$k] = is_int($eq[$k] ?? null) || is_float($eq[$k] ?? null) ? round(max(0, min(1e13, (float) $eq[$k])), 2) : null;
            $dato = json_encode(['version' => preg_match('/\A[\w.]{1,16}\z/', (string) ($c['version'] ?? '')) ? $c['version'] : '', 'saliendo' => entero($c['saliendo'] ?? 0, 0, 1), 'sirve' => array_slice(array_values(array_filter(is_array($c['sirve'] ?? null) ? $c['sirve'] : [], fn($q) => is_string($q) && preg_match('/\A\w{4,16}\z/', $q))), 0, 24), 'sirveIstmo' => array_slice(array_values(array_filter(is_array($c['sirveIstmo'] ?? null) ? $c['sirveIstmo'] : [], fn($q) => is_string($q) && preg_match('/\A\w{4,16}\z/', $q))), 0, 24), 'equipo' => $equipo, 'salas' => $salas], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            if (pedir('UPDATE c17_oficiales SET sello = ?, hora = ?, visto = ?, dato = ? WHERE puesto = ?', [$v = preg_match('/\A\w{4,16}\z/', (string) ($c['sello'] ?? '')) ? $c['sello'] : '', $hora, time(), $dato, $puesto])->rowCount() < 1)
                pedir('INSERT INTO c17_oficiales (puesto, sello, hora, visto, dato) VALUES (?, ?, ?, ?, ?)', [$puesto, $v, $hora, time(), $dato]);
            foreach (array_slice(is_array($c['errores'] ?? null) ? $c['errores'] : [], 0, 10) as $x) if (is_string($x)) pedir('INSERT INTO c17_hechos (fecha, texto) VALUES (?, ?)', [time(), mb_substr(preg_replace('/[^\P{C}\n]/u', '', $x) ?? '', 0, 400)]);
            if (!empty($c['fin'])) pedir('DELETE FROM c17_oficiales WHERE puesto = ?', [$puesto]);
            muestrear();
            $cfg = servidores();
            fin(200, ['ok' => true, 'config' => $cfg['n'] >= 0 && $cfg['n'] !== ($c['cfg'] ?? null) ? $cfg : null, 'ordenes' => ordenes(array_column($salas, 'id'), $c['hechas'] ?? null), 'bloqueos' => pedir('SELECT marca FROM c17_bloqueos WHERE hasta > ? LIMIT 500', [time()])->fetchAll(PDO::FETCH_COLUMN)]);
        case 'crear':
            $cupo('crear', 40, 600);
            limpiar();
            $sello = $cod('sello', '/\A\w{4,16}\z/');
            if ($sello === '') fin(400, ['error' => 'formato']);
            if (bloqueada($marca = marcaDe($m['marca'] ?? null))) fin(403, ['error' => 'bloqueado']);
            $duenio = huella('sala');
            if ((int) pedir('SELECT COUNT(*) FROM c17_salas WHERE duenio = ?', [$duenio])->fetchColumn() >= 12) fin(429, ['error' => 'muchos']);
            if ((int) pedir('SELECT COUNT(*) FROM c17_salas')->fetchColumn() >= SALAS) fin(503, ['error' => 'lleno']);
            $mapa = $uno('mapa', array_keys(MAPAS));
            $nombre = nombreLimpio($m['nombre'] ?? '');
            $cambio = $nombre === '' || malsonante($nombre);
            if ($cambio) $nombre = MAPAS[$mapa];
            $id = azar(12);
            $ficha = bin2hex(random_bytes(24));
            $tope = $ent('tope', 2, 16, 8);
            pedir('INSERT INTO c17_salas (id, ficha, duenio, nombre, mapa, modo, tropas, nivel, gente, tope, clave, zona, equipo, version, sello, detalle, marca, creada, visto) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [$id, hash('sha256', $ficha), $duenio, $nombre, $mapa, $uno('modo', MODOS), $ent('tropas', 0, 16), $ent('nivel', 0, 2, 1), $ent('gente', 1, $tope, 1), $tope, $ent('clave', 0, 1), $cod('zona', '/\A[A-Z]{2}(-[A-Z]{1,3})?\z/'), $uno('equipo', ['pc', 'cel']), $cod('version', '/\A[\w.]{1,16}\z/'), $sello, '', $marca, time(), time()]);
            fin(200, ['ok' => true, 'id' => $id, 'ficha' => $ficha, 'nombre' => $nombre, 'cambio' => $cambio, 'hielo' => hielo()]);
        case 'latido':
            $cupo('latido', 1200, 60);
            $s = $sala();
            if (!$esDe($s)) fin(403, ['error' => 'ficha']);
            pedir('UPDATE c17_salas SET visto = ?, gente = ?, detalle = ? WHERE id = ?', [time(), $ent('gente', 1, (int) $s['tope'], 1), isset($m['ahora']) ? json_encode(resumen($m['ahora']), JSON_UNESCAPED_UNICODE) : $s['detalle'], $s['id']]);
            muestrear();
            fin(200, ['ok' => true, 'cartas' => $cartas($s['id'], ''), 'ordenes' => ordenes([$s['id']], $m['hechas'] ?? null)]);
        // El progreso de quien registró su nombre. No se pisa: si otro equipo guardó mientras tanto, se devuelve lo que
        // hay para que el juego junte los dos y vuelva a mandar.
        case 'prog-leer':
        case 'prog-guardar':
        case 'vinculo-crear':
            $cupo('prog', 600, 60);
            $s = $cod('llave', '/\A[a-f0-9]{32}\z/');
            $llave = hash('sha256', 'c17nombre|' . $s);
            if ($s === '' || !($mio = pedir('SELECT nombre FROM c17_nombres WHERE llave = ? AND hasta = 0', [$llave])->fetch())) fin(404, ['error' => 'nadie']);
            if ($m['a'] === 'vinculo-crear') {
                $cupo('vinculo', 20, 600);
                $codigo = azar(8);
                pedir('DELETE FROM c17_vinculos WHERE llave = ?', [$llave]);
                pedir('INSERT INTO c17_vinculos (codigo, llave, sobre, hasta) VALUES (?, ?, ?, ?)', [hash_hmac('sha256', $codigo, sal()), $llave, cerrarSobre($s, $codigo), time() + VINCULO]);
                fin(200, ['ok' => true, 'codigo' => $codigo, 'dura' => VINCULO]);
            }
            $hay = pedir('SELECT dato FROM c17_progresos WHERE llave = ?', [$llave])->fetchColumn();
            if ($m['a'] === 'prog-leer') fin(200, ['ok' => true, 'dato' => (string) $hay, 'marca' => $hay ? marcaDato($hay) : '']);
            $d = $m['dato'] ?? null;
            if (!is_string($d) || $d === '' || strlen($d) > PROGRESO || !mb_check_encoding($d, 'UTF-8')) fin(400, ['error' => 'formato']);
            if ($hay && marcaDato($hay) !== $cod('base', '/\A[a-f0-9]{16}\z/')) fin(200, ['ok' => true, 'otro' => $hay, 'marca' => marcaDato($hay)]);
            if (pedir('UPDATE c17_progresos SET dato = ?, visto = ? WHERE llave = ?', [$d, time(), $llave])->rowCount() < 1 && !$hay)
                pedir('INSERT INTO c17_progresos (llave, dato, visto) VALUES (?, ?, ?)', [$llave, $d, time()]);
            fin(200, ['ok' => true, 'marca' => marcaDato($d)]);
        // Entrar con Google. La primera vez, la cuenta del juego que ya había en este equipo queda unida a la de Google (o se
        // crea una). Después, desde cualquier equipo, devuelve esa misma cuenta con su nombre y su progreso.
        case 'google-entrar':
            $cupo('google', 40, 600);
            $cred = is_string($m['credencial'] ?? null) && strlen($m['credencial']) < 4096 ? $m['credencial'] : '';
            if ($cred === '' || ($sub = quienGoogle($cred)) === '') fin(403, ['error' => 'google']);
            $quien = hash_hmac('sha256', 'google|' . $sub, sal());
            $t = time();
            $trae = ($x = $cod('llave', '/\A[a-f0-9]{32}\z/')) === '' ? '' : hash('sha256', 'c17nombre|' . $x);
            // La cuenta que hay en este equipo es de otra persona de Google: no se mezcla con la que entra.
            $duenio = $trae === '' ? false : pedir('SELECT quien FROM c17_google WHERE llave = ?', [$trae])->fetchColumn();
            $ajena = $duenio !== false && !hash_equals(trim($duenio), $quien);
            $f = pedir('SELECT * FROM c17_google WHERE quien = ?', [$quien])->fetch();
            $s = $f ? abrirSobre($f['sobre'], 'google|' . $sub) : '';
            if ($s === '' && !empty($m['solo'])) fin(404, ['error' => 'nadie']); // la página para borrar la cuenta no crea una
            if ($s === '') {
                $s = $trae === '' || $ajena ? bin2hex(random_bytes(16)) : $x;
                pedir('DELETE FROM c17_google WHERE quien = ?', [$quien]);
                try { pedir('INSERT INTO c17_google (quien, llave, sobre, creado, visto) VALUES (?, ?, ?, ?, ?)', [$quien, hash('sha256', 'c17nombre|' . $s), cerrarSobre($s, 'google|' . $sub), $t, $t]); }
                catch (PDOException) { // el mismo desde dos equipos a la vez: vale el que llegó primero
                    $f = pedir('SELECT * FROM c17_google WHERE quien = ?', [$quien])->fetch();
                    if (!$f || ($s = abrirSobre($f['sobre'], 'google|' . $sub)) === '') fin(409, ['error' => 'repetido']);
                }
            } else pedir('UPDATE c17_google SET visto = ? WHERE quien = ?', [$t, $quien]);
            $llave = hash('sha256', 'c17nombre|' . $s);
            $mio = pedir('SELECT canon, nombre FROM c17_nombres WHERE llave = ? AND hasta = 0', [$llave])->fetch();
            if ($mio) pedir('UPDATE c17_nombres SET visto = ? WHERE canon = ?', [$t, $mio['canon']]);
            $hay = (string) pedir('SELECT dato FROM c17_progresos WHERE llave = ?', [$llave])->fetchColumn();
            fin(200, ['ok' => true, 'llave' => $s, 'ajena' => $ajena, 'nombre' => $mio ? $mio['nombre'] : '', 'pase' => $mio ? paseNombre($mio['nombre']) : '', 'dato' => $hay, 'marca' => $hay ? marcaDato($hay) : '']);
        case 'vinculo-usar':
            $cupo('vinculousar', 12, 600);
            $codigo = $cod('codigo', '/\A[a-z2-9]{8}\z/');
            $v = $codigo === '' ? false : pedir('SELECT * FROM c17_vinculos WHERE codigo = ? AND hasta >= ?', [$h = hash_hmac('sha256', $codigo, sal()), time()])->fetch();
            $s = $v ? abrirSobre($v['sobre'], $codigo) : '';
            $mio = $s === '' ? false : pedir('SELECT nombre FROM c17_nombres WHERE llave = ? AND hasta = 0', [trim($v['llave'])])->fetch();
            if (!$mio) fin(404, ['error' => 'codigo']);
            pedir('DELETE FROM c17_vinculos WHERE codigo = ?', [$h]);
            $hay = (string) pedir('SELECT dato FROM c17_progresos WHERE llave = ?', [trim($v['llave'])])->fetchColumn();
            fin(200, ['ok' => true, 'llave' => $s, 'nombre' => $mio['nombre'], 'pase' => paseNombre($mio['nombre']), 'dato' => $hay, 'marca' => $hay ? marcaDato($hay) : '']);
        case 'cerrar':
            $cupo('cerrar', 60, 60);
            $s = $sala();
            if (!$esDe($s)) fin(403, ['error' => 'ficha']);
            foreach (['c17_salas WHERE id', 'c17_visitas WHERE sala', 'c17_cartas WHERE sala'] as $q) pedir("DELETE FROM $q = ?", [$s['id']]);
            fin(200, ['ok' => true]);
        case 'entrar':
            $cupo('entrar', 240, 60);
            $s = $sala();
            if ($s['visto'] < time() - VIVA) fin(404, ['error' => 'cerrada']);
            if ($s['sello'] !== $cod('sello', '/\A\w{4,16}\z/')) fin(409, ['error' => 'version']);
            if ($s['gente'] >= $s['tope']) fin(409, ['error' => 'llena']);
            if ((int) pedir('SELECT COUNT(*) FROM c17_visitas WHERE sala = ? AND creada >= ?', [$s['id'], time() - 20])->fetchColumn() >= 40) fin(429, ['error' => 'muchos']);
            if (bloqueada($marca = marcaDe($m['marca'] ?? null))) fin(403, ['error' => 'bloqueado']);
            $d = $dato();
            $id = azar(12);
            $ficha = bin2hex(random_bytes(24));
            pedir('INSERT INTO c17_visitas (id, sala, ficha, marca, creada) VALUES (?, ?, ?, ?, ?)', [$id, $s['id'], hash('sha256', $ficha), $marca, time()]);
            $mandar($s['id'], '', $id, 'oferta', $d);
            fin(200, ['ok' => true, 'visita' => $id, 'ficha' => $ficha]);
        case 'carta':
        case 'buzon':
            $cupo('cartas', 2400, 60);
            $s = $sala();
            $v = $cod('visita', ID);
            $v = $v === '' ? false : pedir('SELECT * FROM c17_visitas WHERE id = ? AND sala = ?', [$v, $s['id']])->fetch();
            if (!$v) fin(404, ['error' => 'visita']);
            $soyVisita = $esDe($v);
            if (!$soyVisita && !$esDe($s)) fin(403, ['error' => 'ficha']);
            if ($m['a'] === 'carta') {
                $mandar($s['id'], $soyVisita ? '' : $v['id'], $soyVisita ? $v['id'] : '', $uno('tipo', ['hielo', 'respuesta', 'no']), $dato());
                fin(200, ['ok' => true]);
            }
            if (!$soyVisita) fin(403, ['error' => 'ficha']);
            fin(200, ['ok' => true, 'cartas' => $cartas($s['id'], $v['id'])]);
        default:
            fin(400, ['error' => 'formato']);
    }
} catch (Throwable $e) {
    // Si alguien borró las tablas o cambió la base, la próxima vez se arman de nuevo.
    @unlink(marca());
    error_log('cota17 salas: ' . $e->getMessage());
    fin(500, ['error' => 'base']);
}
