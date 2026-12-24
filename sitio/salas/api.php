<?php
// Salas por internet. Un solo pedido: POST con JSON {a: acción, …}. Va como texto simple para que el navegador no haga
// una consulta previa (en la app el origen es un archivo). Acciones: listar, crear, latido, cerrar, entrar, carta, buzon.
declare(strict_types=1);
require __DIR__ . '/_base.php';
header('Access-Control-Allow-Origin: *');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
function fin(int $http, array $r): never { http_response_code($http); echo json_encode($r, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE); exit; }
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { header('Access-Control-Allow-Methods: POST'); header('Access-Control-Allow-Headers: Content-Type'); http_response_code(204); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fin(405, ['error' => 'metodo']);
const TOPE = 12000;
if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > TOPE) fin(413, ['error' => 'grande']);
$crudo = (string) file_get_contents('php://input', false, null, 0, TOPE + 1);
if (strlen($crudo) > TOPE) fin(413, ['error' => 'grande']);
$m = json_decode($crudo, true, 6);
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
            $q = pedir('SELECT id, nombre, mapa, modo, tropas, nivel, gente, tope, clave, zona, equipo, version FROM c17_salas WHERE sello = ? AND visto >= ? ORDER BY (gente < tope) DESC, gente DESC, creada DESC LIMIT 100', [$sello, $hace])->fetchAll();
            foreach ($q as &$s) foreach (['tropas', 'nivel', 'gente', 'tope', 'clave'] as $k) $s[$k] = (int) $s[$k];
            unset($s);
            $otras = (int) pedir('SELECT COUNT(*) FROM c17_salas WHERE sello <> ? AND visto >= ?', [$sello, $hace])->fetchColumn();
            $fijos = [];
            foreach (array_slice((array) (ajustes()['fijos'] ?? []), 0, 10) as $f) if (preg_match('#\Awss://[\w.:/-]+\z#', (string) ($f['url'] ?? ''))) $fijos[] = ['nombre' => nombreLimpio($f['nombre'] ?? 'Servidor'), 'mapa' => isset(MAPAS[$f['mapa'] ?? '']) ? $f['mapa'] : 'valle', 'url' => $f['url']];
            fin(200, ['ok' => true, 'salas' => $q, 'otras' => $otras, 'fijos' => $fijos]);
        case 'crear':
            $cupo('crear', 40, 600);
            limpiar();
            $sello = $cod('sello', '/\A\w{4,16}\z/');
            if ($sello === '') fin(400, ['error' => 'formato']);
            $duenio = huella('sala');
            if ((int) pedir('SELECT COUNT(*) FROM c17_salas WHERE duenio = ?', [$duenio])->fetchColumn() >= 12) fin(429, ['error' => 'muchos']);
            if ((int) pedir('SELECT COUNT(*) FROM c17_salas')->fetchColumn() >= SALAS) fin(503, ['error' => 'lleno']);
            $mapa = $uno('mapa', array_keys(MAPAS));
            $nombre = nombreLimpio($m['nombre'] ?? '');
            $cambio = $nombre === '' || malsonante($nombre);
            if ($cambio) $nombre = MAPAS[$mapa];
            // El linaje une la partida con su continuación cuando cambia el anfitrión: solo lo conocen los que estaban adentro.
            $linaje = ($x = $cod('linaje', FICHA)) === '' ? '' : hash('sha256', $x);
            if ($linaje !== '') pedir('DELETE FROM c17_salas WHERE linaje = ?', [$linaje]);
            $id = azar(12);
            $ficha = bin2hex(random_bytes(24));
            $tope = $ent('tope', 2, 16, 8);
            pedir('INSERT INTO c17_salas (id, ficha, duenio, nombre, mapa, modo, tropas, nivel, gente, tope, clave, zona, equipo, version, sello, linaje, creada, visto) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [$id, hash('sha256', $ficha), $duenio, $nombre, $mapa, $uno('modo', MODOS), $ent('tropas', 0, 16), $ent('nivel', 0, 2, 1), $ent('gente', 1, $tope, 1), $tope, $ent('clave', 0, 1), $cod('zona', '/\A[A-Z]{2}(-[A-Z]{1,3})?\z/'), $uno('equipo', ['pc', 'cel']), $cod('version', '/\A[\w.]{1,16}\z/'), $sello, $linaje, time(), time()]);
            fin(200, ['ok' => true, 'id' => $id, 'ficha' => $ficha, 'nombre' => $nombre, 'cambio' => $cambio, 'hielo' => hielo()]);
        case 'latido':
            $cupo('latido', 1200, 60);
            $s = $sala();
            if (!$esDe($s)) fin(403, ['error' => 'ficha']);
            pedir('UPDATE c17_salas SET visto = ?, gente = ? WHERE id = ?', [time(), $ent('gente', 1, (int) $s['tope'], 1), $s['id']]);
            fin(200, ['ok' => true, 'cartas' => $cartas($s['id'], '')]);
        case 'cerrar':
            $cupo('cerrar', 60, 60);
            $s = $sala();
            if (!$esDe($s)) fin(403, ['error' => 'ficha']);
            foreach (['c17_salas WHERE id', 'c17_visitas WHERE sala', 'c17_cartas WHERE sala'] as $q) pedir("DELETE FROM $q = ?", [$s['id']]);
            fin(200, ['ok' => true]);
        case 'heredera':
            // ¿Ya hay una sala que sigue a la que se cortó?
            $cupo('listar', 900, 60);
            $x = $cod('linaje', FICHA);
            $id = $x === '' ? false : pedir('SELECT id FROM c17_salas WHERE linaje = ? AND visto >= ?', [hash('sha256', $x), time() - VIVA])->fetchColumn();
            fin(200, ['ok' => true, 'id' => $id ?: null]);
        case 'entrar':
            $cupo('entrar', 240, 60);
            $s = $sala();
            if ($s['visto'] < time() - VIVA) fin(404, ['error' => 'cerrada']);
            if ($s['sello'] !== $cod('sello', '/\A\w{4,16}\z/')) fin(409, ['error' => 'version']);
            if ($s['gente'] >= $s['tope']) fin(409, ['error' => 'llena']);
            if ((int) pedir('SELECT COUNT(*) FROM c17_visitas WHERE sala = ? AND creada >= ?', [$s['id'], time() - 20])->fetchColumn() >= 40) fin(429, ['error' => 'muchos']);
            $d = $dato();
            $id = azar(12);
            $ficha = bin2hex(random_bytes(24));
            pedir('INSERT INTO c17_visitas (id, sala, ficha, creada) VALUES (?, ?, ?, ?)', [$id, $s['id'], hash('sha256', $ficha), time()]);
            $mandar($s['id'], '', $id, 'oferta', $d);
            fin(200, ['ok' => true, 'visita' => $id, 'ficha' => $ficha]);
        case 'hielo':
            $cupo('entrar', 240, 60);
            fin(200, ['ok' => true, 'hielo' => hielo()]);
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
