<?php
// Base de las salas por internet de Cota 17: la lista de BUSCAR SERVIDOR y el buzón con el que dos equipos se
// encuentran. La partida NO pasa por acá: cuando se conectan, hablan directo entre ellos (WebRTC).
//
// No hace falta configurar nada: los datos van a cota17-datos/salas.sqlite, fuera de la carpeta pública, igual que
// los reportes. Para usar MySQL, sumar un TURN o vincular el servidor oficial, se crea cota17-datos/salas.php (nunca en el
// repositorio ni en public_html), que devuelve lo que haga falta de esto:
//   <?php return [
//     'mysql' => ['base' => '…', 'usuario' => '…', 'clave' => '…', 'host' => 'localhost'],
//     'turn'  => ['urls' => ['turn:mi.vps:3478?transport=udp', 'turns:mi.vps:5349'], 'secreto' => '…'], // coturn: use-auth-secret
//     'oficial' => '…', // la clave del servidor oficial (servidor/instalar.sh la crea): solo con ella se registran salas OFICIAL
//   ];
// Las tablas se crean solas la primera vez.
declare(strict_types=1);
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === '_base.php') { http_response_code(404); exit; }
ini_set('display_errors', '0');
const VIVA = 14;      // segundos sin latido y la sala deja de verse
const RESTO = 60;     // segundos sin latido y se borra
const CARTA = 90;     // segundos que espera una carta o una visita sin terminar
const SALAS = 400;    // salas vivas a la vez
const LETRAS = 8000;  // largo máximo de una carta
const MAPAS = ['valle' => 'Valle Norte', 'quebrada' => 'Quebrada Roja', 'istmo' => 'El Istmo', 'ceniza' => 'Ciudad Ceniza'];
const TOCA = 3 * 86400; // segundos que se guardan los errores del servidor
const ENTRADAS = ['entro', 'lejos', 'bloqueado', 'tiempo', 'cortada', 'rechazo', 'carga'];
const MODOS = ['juntos', 'bandos', 'personas'];
function datos(string $sub = ''): string {
    $d = getenv('C17_DATOS') ?: dirname(rtrim((string) $_SERVER['DOCUMENT_ROOT'], '/')) . '/cota17-datos';
    if (!is_dir($d)) @mkdir($d, 0700, true);
    return $d . $sub;
}
function sal(): string {
    $f = datos('/sal.txt');
    if (!is_file($f)) { @file_put_contents($f, bin2hex(random_bytes(32)), LOCK_EX); @chmod($f, 0600); }
    return (string) file_get_contents($f);
}
function ajustes(): array {
    static $a = null;
    if ($a === null) { $f = datos('/salas.php'); $a = is_file($f) ? (array) (include $f) : []; }
    return $a;
}
function base(): PDO {
    static $db = null;
    if ($db) return $db;
    $m = ajustes()['mysql'] ?? null;
    $op = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false, PDO::ATTR_TIMEOUT => 4];
    if ($m) $db = new PDO('mysql:host=' . ($m['host'] ?? 'localhost') . (empty($m['puerto']) ? '' : ';port=' . (int) $m['puerto']) . ';dbname=' . $m['base'] . ';charset=utf8mb4', $m['usuario'], $m['clave'], $op);
    else {
        $db = new PDO('sqlite:' . datos('/salas.sqlite'), null, null, $op);
        $db->exec('PRAGMA busy_timeout=4000');
        $db->exec('PRAGMA synchronous=NORMAL'); // acá viven los nombres y el progreso
    }
    // Una marca por base evita preguntar en cada consulta si las tablas ya están.
    $f = marca();
    if (!is_file($f)) { tablas($db, (bool) $m); @file_put_contents($f, '1'); }
    return $db;
}
function marca(): string { return datos('/salas-' . substr(hash('sha256', json_encode(ajustes()['mysql'] ?? '') . '|9'), 0, 12) . '.ok'); }
function tablas(PDO $db, bool $mysql): void {
    $fin = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin' : '';
    $solo = $mysql ? 'BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    if (!$mysql) $db->exec('PRAGMA journal_mode=WAL');
    $db->exec("CREATE TABLE IF NOT EXISTS c17_salas (id CHAR(12) NOT NULL PRIMARY KEY, ficha CHAR(64) NOT NULL, duenio CHAR(24) NOT NULL, nombre VARCHAR(40) NOT NULL, mapa VARCHAR(12) NOT NULL, modo VARCHAR(12) NOT NULL, tropas SMALLINT NOT NULL, nivel SMALLINT NOT NULL, gente SMALLINT NOT NULL, tope SMALLINT NOT NULL, clave SMALLINT NOT NULL, zona VARCHAR(8) NOT NULL, equipo VARCHAR(4) NOT NULL, version VARCHAR(16) NOT NULL, sello VARCHAR(16) NOT NULL, detalle TEXT NOT NULL, marca CHAR(24) NOT NULL, creada INT NOT NULL, visto INT NOT NULL)$fin");
    $db->exec("CREATE TABLE IF NOT EXISTS c17_visitas (id CHAR(12) NOT NULL PRIMARY KEY, sala CHAR(12) NOT NULL, ficha CHAR(64) NOT NULL, marca CHAR(24) NOT NULL, creada INT NOT NULL)$fin");
    $db->exec("CREATE TABLE IF NOT EXISTS c17_cartas (n $solo, sala CHAR(12) NOT NULL, para CHAR(12) NOT NULL, de CHAR(12) NOT NULL, tipo VARCHAR(12) NOT NULL, dato TEXT NOT NULL, creada INT NOT NULL)$fin");
    $db->exec("CREATE TABLE IF NOT EXISTS c17_limites (huella CHAR(24) NOT NULL PRIMARY KEY, n INT NOT NULL, hasta INT NOT NULL)$fin");
    // Servidor oficial y panel del dueño: cómo está cada proceso, órdenes, registro, bloqueos y conectados por hora.
    $db->exec("CREATE TABLE IF NOT EXISTS c17_oficiales (puesto VARCHAR(8) NOT NULL PRIMARY KEY, sello VARCHAR(16) NOT NULL, hora BIGINT NOT NULL, visto INT NOT NULL, dato TEXT NOT NULL)$fin");
    $db->exec("CREATE TABLE IF NOT EXISTS c17_hechos (n $solo, fecha INT NOT NULL, texto VARCHAR(400) NOT NULL)$fin");
    $db->exec("CREATE TABLE IF NOT EXISTS c17_ordenes (n $solo, sala VARCHAR(24) NOT NULL, tipo VARCHAR(12) NOT NULL, dato TEXT NOT NULL, creada INT NOT NULL, hecha INT NOT NULL, texto VARCHAR(240) NOT NULL)$fin");
    $db->exec("CREATE TABLE IF NOT EXISTS c17_bloqueos (marca CHAR(24) NOT NULL PRIMARY KEY, nombre VARCHAR(40) NOT NULL, creada INT NOT NULL, hasta INT NOT NULL)$fin");
    $db->exec("CREATE TABLE IF NOT EXISTS c17_minutos (minuto INT NOT NULL PRIMARY KEY)$fin");
    $db->exec("CREATE TABLE IF NOT EXISTS c17_horas (hora INT NOT NULL PRIMARY KEY, suma INT NOT NULL, veces INT NOT NULL, maximo INT NOT NULL)$fin");
    // Quién tiene el juego abierto: un número al azar por apertura, que se borra al minuto y medio.
    $db->exec("CREATE TABLE IF NOT EXISTS c17_presentes (yo CHAR(12) NOT NULL PRIMARY KEY, visto INT NOT NULL)$fin");
    // Lo que el dueño configuró. A diferencia del resto, esto no vence.
    $db->exec("CREATE TABLE IF NOT EXISTS c17_ajustes (nombre VARCHAR(20) NOT NULL PRIMARY KEY, n INT NOT NULL, dato TEXT NOT NULL)$fin");
    // Nombres de jugador, uno por persona. canon: el nombre sin mayúsculas, acentos ni signos. llave: resumen del secreto que
    // tiene solo ese juego. hasta: 0 en uso; si no, hasta cuándo le queda guardado a quien se lo cambió.
    $db->exec("CREATE TABLE IF NOT EXISTS c17_nombres (canon VARCHAR(40) NOT NULL PRIMARY KEY, nombre VARCHAR(40) NOT NULL, llave CHAR(64) NOT NULL, creado INT NOT NULL, visto INT NOT NULL, hasta INT NOT NULL)$fin");
    // Progreso de cada jugador registrado: el mismo texto que guarda su juego, con su llave resumida. Y los códigos para usar
    // la cuenta en otro equipo: duran diez minutos y lo que guardan solo se abre con el código, que acá no queda.
    $db->exec("CREATE TABLE IF NOT EXISTS c17_progresos (llave CHAR(64) NOT NULL PRIMARY KEY, dato TEXT NOT NULL, visto INT NOT NULL)$fin");
    $db->exec("CREATE TABLE IF NOT EXISTS c17_vinculos (codigo CHAR(64) NOT NULL PRIMARY KEY, llave CHAR(64) NOT NULL, sobre VARCHAR(200) NOT NULL, hasta INT NOT NULL)$fin");
    // Cuenta de Google de cada jugador: solo un resumen del número que la identifica (ni correo ni nombre) y, cerrado con la
    // sal del sitio, el secreto de su cuenta del juego para poder dárselo cuando entra desde otro equipo.
    $db->exec("CREATE TABLE IF NOT EXISTS c17_google (quien CHAR(64) NOT NULL PRIMARY KEY, llave CHAR(64) NOT NULL, sobre VARCHAR(200) NOT NULL, creado INT NOT NULL, visto INT NOT NULL)$fin");
    // Cuántos entraron a los servidores oficiales y cuántos no, por día y motivo. Son sumas: no dicen quién.
    $db->exec("CREATE TABLE IF NOT EXISTS c17_entradas (dia INT NOT NULL, que VARCHAR(12) NOT NULL, red VARCHAR(8) NOT NULL, equipo VARCHAR(4) NOT NULL, n INT NOT NULL, PRIMARY KEY (dia, que, red, equipo))$fin");
    // Cada intento de entrar que no salió, para que el dueño sepa por qué y pueda ayudar. Se borra a los 14 días.
    $db->exec("CREATE TABLE IF NOT EXISTS c17_fallas (n $solo, fecha INT NOT NULL, que VARCHAR(12) NOT NULL, red VARCHAR(8) NOT NULL, equipo VARCHAR(4) NOT NULL, version VARCHAR(16) NOT NULL, nombre VARCHAR(40) NOT NULL, sala VARCHAR(40) NOT NULL, propia SMALLINT NOT NULL, texto VARCHAR(200) NOT NULL, ms INT NOT NULL, pais VARCHAR(8) NOT NULL)$fin");
    foreach (['nombres_llave ON c17_nombres (llave)', 'google_llave ON c17_google (llave)', 'salas_visto ON c17_salas (visto)', 'ordenes_sala ON c17_ordenes (sala, hecha)', 'visitas_sala ON c17_visitas (sala)', 'cartas_para ON c17_cartas (sala, para)', 'limites_hasta ON c17_limites (hasta)'] as $i)
        try { $db->exec("CREATE INDEX c17_$i"); } catch (PDOException) { /* ya estaba */ }
}
function pedir(string $sql, array $v = []): PDOStatement {
    $q = base()->prepare($sql);
    foreach (array_values($v) as $i => $x) $q->bindValue($i + 1, $x, is_int($x) ? PDO::PARAM_INT : PDO::PARAM_STR);
    $q->execute();
    return $q;
}
// La dirección nunca se guarda: solo una huella con sal que cambia cada día y se borra a los minutos.
function huella(string $que): string { return substr(hash_hmac('sha256', $que . '|' . ($_SERVER['REMOTE_ADDR'] ?? '') . '|' . date('Y-m-d'), sal()), 0, 24); }
function freno(string $que, int $max, int $segundos): bool {
    $tramo = intdiv(time(), $segundos);
    $h = huella($que . $tramo);
    $suma = isset(ajustes()['mysql']) ? 'ON DUPLICATE KEY UPDATE n = n + 1' : 'ON CONFLICT(huella) DO UPDATE SET n = n + 1';
    pedir("INSERT INTO c17_limites (huella, n, hasta) VALUES (?, 1, ?) $suma", [$h, ($tramo + 1) * $segundos]);
    return (int) pedir('SELECT n FROM c17_limites WHERE huella = ?', [$h])->fetchColumn() <= $max;
}
function limpiar(): void {
    $t = time();
    pedir('DELETE FROM c17_salas WHERE visto < ?', [$t - RESTO]);
    // La visita queda mientras viva la sala: es lo que permite bloquear a alguien desde el panel.
    pedir('DELETE FROM c17_visitas WHERE creada < ? AND sala NOT IN (SELECT id FROM c17_salas)', [$t - CARTA]);
    pedir('DELETE FROM c17_cartas WHERE creada < ?', [$t - CARTA]);
    pedir('DELETE FROM c17_limites WHERE hasta < ?', [$t]);
    pedir('DELETE FROM c17_oficiales WHERE visto < ?', [$t - 86400]);
    pedir('DELETE FROM c17_hechos WHERE fecha < ?', [$t - TOCA]);
    pedir('DELETE FROM c17_ordenes WHERE creada < ?', [$t - 90 * 86400]);
    pedir('DELETE FROM c17_bloqueos WHERE hasta < ?', [$t]);
    pedir('DELETE FROM c17_vinculos WHERE hasta < ?', [$t]);
    pedir('DELETE FROM c17_progresos WHERE visto < ?', [$t - 730 * 86400]);
    pedir('DELETE FROM c17_google WHERE visto < ?', [$t - 730 * 86400]);
    respaldar();
    pedir('DELETE FROM c17_presentes WHERE visto < ?', [$t - ATENTO]);
    pedir('DELETE FROM c17_entradas WHERE dia < ?', [intdiv($t, 86400) - 60]);
    pedir('DELETE FROM c17_fallas WHERE fecha < ? OR n < (SELECT m FROM (SELECT MAX(n) - 600 AS m FROM c17_fallas) AS x)', [$t - 14 * 86400]);
    pedir('DELETE FROM c17_minutos WHERE minuto < ?', [intdiv($t, 60) - 5]);
    pedir('DELETE FROM c17_horas WHERE hora < ?', [intdiv($t, 3600) - 400 * 24]);
}
// Una copia por día de la base (nombres y progreso), las últimas siete.
function respaldar(): void {
    if (isset(ajustes()['mysql'])) return; // MySQL tiene los respaldos del alojamiento
    $d = datos('/copias');
    if (is_file($f = $d . '/' . date('Y-m-d') . '.sqlite')) return;
    if (!is_dir($d)) @mkdir($d, 0700, true);
    try {
        base()->exec("VACUUM INTO '" . str_replace("'", "''", $f) . "'");
        @chmod($f, 0600);
        foreach (array_slice(array_reverse(glob($d . '/*.sqlite') ?: []), 7) as $x) @unlink($x);
    } catch (PDOException $e) { error_log('cota17 respaldo: ' . $e->getMessage()); }
}
// ---------- Progreso guardado con el nombre ----------
const VINCULO = 600;     // segundos que sirve un código
const PROGRESO = 40000;  // largo máximo de un progreso
function marcaDato(string $d): string { return substr(hash('sha256', $d), 0, 16); }
function llaveSobre(string $codigo): string { return hash_hmac('sha256', 'vinculo|' . $codigo, sal(), true); }
function cerrarSobre(string $secreto, string $codigo): string {
    $iv = random_bytes(12);
    $x = openssl_encrypt($secreto, 'aes-256-gcm', llaveSobre($codigo), OPENSSL_RAW_DATA, $iv, $sello);
    return base64_encode($iv . $sello . $x);
}
function abrirSobre(string $s, string $codigo): string {
    $s = (string) base64_decode($s, true);
    return strlen($s) < 29 ? '' : (string) openssl_decrypt(substr($s, 28), 'aes-256-gcm', llaveSobre($codigo), OPENSSL_RAW_DATA, substr($s, 0, 12), substr($s, 12, 16));
}
// El juego guarda en cada equipo un número al azar; acá llega solo su resumen. No dice quién es nadie, pero deja bloquear
// a un equipo sin usar su dirección (con datos móviles, muchos jugadores comparten la misma).
function marcaDe(mixed $m): string { return is_string($m) && preg_match('/\A[a-f0-9]{32}\z/', $m) ? substr(hash('sha256', 'c17|' . $m), 0, 24) : ''; }
function bloqueada(string $marca): bool { return $marca !== '' && (bool) pedir('SELECT 1 FROM c17_bloqueos WHERE marca = ? AND hasta > ?', [$marca, time()])->fetchColumn(); }
// Personas conectadas ahora a las partidas por internet: [en salas oficiales, en salas de jugadores].
const ATENTO = 95; // segundos sin aviso y se da por cerrado (el juego avisa cada 40)
function abiertos(): int { return (int) pedir('SELECT COUNT(*) FROM c17_presentes WHERE visto >= ?', [time() - ATENTO])->fetchColumn(); }
function conectados(): array {
    $de = 0;
    foreach (oficiales() as $o) foreach ($o['salas'] as $s) $de += $s['gente'];
    return [$de, (int) pedir('SELECT COALESCE(SUM(gente), 0) FROM c17_salas WHERE visto >= ?', [time() - VIVA])->fetchColumn()];
}
function oficiales(int $margen = VIVA): array {
    $r = [];
    foreach (pedir('SELECT * FROM c17_oficiales WHERE visto >= ? ORDER BY puesto', [time() - $margen])->fetchAll() as $o)
        if (is_array($d = json_decode($o['dato'], true))) $r[] = ['puesto' => $o['puesto'], 'sello' => $o['sello'], 'visto' => (int) $o['visto']] + $d;
    return $r;
}
// Una muestra por minuto, la toma el primero que pase.
function muestrear(): void {
    $min = intdiv(time(), 60);
    if (pedir((isset(ajustes()['mysql']) ? 'INSERT IGNORE' : 'INSERT OR IGNORE') . ' INTO c17_minutos (minuto) VALUES (?)', [$min])->rowCount() < 1) return;
    $n = array_sum(conectados());
    $hora = intdiv($min, 60);
    if (pedir('UPDATE c17_horas SET suma = suma + ?, veces = veces + 1, maximo = CASE WHEN maximo < ? THEN ? ELSE maximo END WHERE hora = ?', [$n, $n, $n, $hora])->rowCount() < 1)
        try { pedir('INSERT INTO c17_horas (hora, suma, veces, maximo) VALUES (?, ?, 1, ?)', [$hora, $n, $n]); } catch (PDOException) { /* la abrió otro recién */ }
}
// Órdenes del panel para una sala: se repiten hasta que el que la aloja confirma.
function ordenes(array $salas, mixed $hechas): array {
    if (!$salas) return [];
    $van = implode(',', array_fill(0, count($salas), '?'));
    foreach (array_slice(is_array($hechas) ? $hechas : [], 0, 20) as $n) if (is_int($n)) pedir("UPDATE c17_ordenes SET hecha = ? WHERE n = ? AND hecha = 0 AND sala IN ($van)", [time(), $n, ...$salas]);
    return array_map(fn($o) => ['n' => (int) $o['n'], 'sala' => $o['sala'], 'tipo' => $o['tipo'], 'dato' => $o['dato']], pedir("SELECT n, sala, tipo, dato FROM c17_ordenes WHERE hecha = 0 AND creada >= ? AND sala IN ($van) ORDER BY n LIMIT 20", [time() - 60, ...$salas])->fetchAll());
}
// ---------- Servidores oficiales que arma el dueño ----------
const SERVIDORES = 5; // los que aguanta el VPS a la vez (MAX_SALAS)
// n sube con cada cambio: el servidor pide la lista cuando el suyo es otro. -1: nunca se tocó y van los de fábrica.
function servidores(): array {
    $r = pedir('SELECT n, dato FROM c17_ajustes WHERE nombre = ?', ['servidores'])->fetch();
    if ($r) return ['n' => (int) $r['n'], 'salas' => (array) json_decode($r['dato'], true)];
    return ['n' => -1, 'salas' => array_map(fn($m) => ['id' => $m . '1', 'nombre' => MAPAS[$m] . ' 1', 'mapa' => $m, 'modo' => 'bandos', 'tropas' => 16, 'nivel' => 1, 'tope' => 32, 'vehiculos' => [], 'norma' => ['vista' => 0, 'clases' => [], 'armas' => [], 'piezas' => [], 'granadas' => false]], ['valle', 'quebrada', 'istmo'])];
}
function guardarServidores(array $salas): void {
    $dato = json_encode(array_values($salas), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (pedir('UPDATE c17_ajustes SET n = n + 1, dato = ? WHERE nombre = ?', [$dato, 'servidores'])->rowCount() < 1)
        pedir('INSERT INTO c17_ajustes (nombre, n, dato) VALUES (?, ?, ?)', ['servidores', 1, $dato]);
}
// Desde qué versión (el último número: 135) se puede jugar por internet. 0: todas. La pone el dueño en su panel.
function minima(): int { return (int) pedir('SELECT n FROM c17_ajustes WHERE nombre = ?', ['minima'])->fetchColumn(); }
function guardarMinima(int $n): void {
    if (pedir('UPDATE c17_ajustes SET n = ? WHERE nombre = ?', [$n, 'minima'])->rowCount() < 1 && !pedir("SELECT 1 FROM c17_ajustes WHERE nombre = 'minima'")->fetchColumn())
        pedir('INSERT INTO c17_ajustes (nombre, n, dato) VALUES (?, ?, ?)', ['minima', $n, '']);
}
function entero(mixed $v, int $a, int $b, int $si = 0): int { return is_int($v) || is_float($v) ? (int) max($a, min($b, $v)) : $si; }
// Cómo va una partida, en limpio: puntaje, minutos que quedan y quiénes juegan.
function resumen(mixed $d): array {
    if (!is_array($d)) return [];
    $j = [];
    foreach (array_slice(is_array($d['j'] ?? null) ? $d['j'] : [], 0, 32) as $p)
        if (is_array($p)) $j[] = [mb_substr(nombreLimpio($p[0] ?? ''), 0, 18), ($p[1] ?? '') === 'cel' ? 'cel' : (($p[1] ?? '') === 'pc' ? 'pc' : ''), is_int($p[2] ?? null) ? entero($p[2], 0, 9999) : null, entero($p[3] ?? 0, 0, 65535), entero($p[4] ?? 0, 0, 65535), entero($p[5] ?? 0, 0, 1), is_string($p[6] ?? null) && preg_match('/\A[a-z0-9]{1,24}\z/', $p[6]) ? $p[6] : ''];
    return ['p' => [entero($d['p'][0] ?? 0, 0, 65535), entero($d['p'][1] ?? 0, 0, 65535)], 'r' => entero($d['r'] ?? 0, 0, 36000), 'f' => in_array($d['f'] ?? '', ['waiting', 'playing', 'ended'], true) ? $d['f'] : 'waiting', 'j' => $j];
}
function azar(int $n): string {
    $l = 'abcdefghijkmnpqrstuvwxyz23456789';
    for ($s = '', $i = 0; $i < $n; $i++) $s .= $l[random_int(0, 31)];
    return $s;
}
// ---------- Nombre de la sala: una línea corta, sin símbolos raros y sin insultos ----------
function nombreLimpio(mixed $s, int $n = 24): string {
    if (!is_string($s) || !mb_check_encoding($s, 'UTF-8')) return '';
    $s = preg_replace(['/<[^>]*>/u', '/[^\p{L}\p{N} _.,!?¡¿+*#:()-]/u'], '', mb_substr($s, 0, 200)) ?? '';
    return trim(mb_substr(trim(preg_replace('/ +/u', ' ', $s) ?? ''), 0, $n));
}
// Filtro básico. Se compara por palabra entera o por cómo empieza (así «computadora» o «disputa» pasan), después de sacar
// acentos, números usados como letras y letras repetidas.
const FEAS = ['puta', 'puto', 'putas', 'putos', 'putita', 'putito', 'pija', 'pijas', 'verga', 'vergas', 'poronga', 'concha', 'conchas', 'cagon', 'cagona', 'culo', 'culos', 'trolo', 'trola', 'trolos', 'forro', 'forra', 'forros', 'marica', 'maricon', 'maricones', 'zorra', 'perra', 'coger', 'cojer', 'garchar', 'garcha', 'teta', 'tetas', 'orto', 'mogolico', 'mogolica', 'mogolicos', 'negros', 'sudaca', 'sudacas', 'judios', 'viado', 'caralho', 'porra', 'buceta', 'dick', 'cock', 'pussy', 'cunt', 'whore', 'slut', 'nigga', 'nigger', 'niggers', 'fag', 'faggot', 'rape', 'nazi', 'nazis', 'sexo', 'porno', 'porn', 'hdp'];
const RAICES = ['pelotud', 'boludo', 'boluda', 'mierd', 'culiad', 'culiao', 'conchud', 'hijodep', 'hijoput', 'chupam', 'chupal', 'cogid', 'retrasad', 'imbecil', 'malparid', 'gonorrea', 'pendej', 'cabron', 'follar', 'violador', 'pedofil', 'hitler', 'fuck', 'bitch', 'motherf', 'asshole', 'foder', 'fodase'];
function malsonante(string $s): bool {
    $s = strtr(mb_strtolower($s), ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'à' => 'a', 'è' => 'e', 'ã' => 'a', 'õ' => 'o', 'ç' => 'c', 'ñ' => 'n', '0' => 'o', '1' => 'i', '3' => 'e', '4' => 'a', '5' => 's', '7' => 't', '!' => 'i', '*' => '', '.' => '', '_' => ' ', '-' => ' ']);
    // Letras sueltas («p u t a») se leen juntas.
    $s = preg_replace_callback('/(?<![a-z])[a-z](?:[^a-z]+[a-z](?![a-z])){2,}/', fn($m) => preg_replace('/[^a-z]/', '', $m[0]), $s) ?? $s;
    foreach (preg_split('/[^a-z]+/', $s, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $p) {
        $corta = preg_replace('/(.)\1+/', '$1', $p) ?? $p;
        if (in_array($p, FEAS, true) || ($corta !== $p && in_array($corta, FEAS, true))) return true;
        foreach (RAICES as $r) if (str_starts_with($p, $r) || str_starts_with($corta, $r)) return true;
    }
    return false;
}
// ---------- Entrar con Google ----------
// Identificador público del juego en Google (el mismo para la web y Android). No es una clave.
const GOOGLE_ID = '167362430914-kn8ojuptf2ugt8rhsoi5e2co5suhvtft.apps.googleusercontent.com';
// Claves públicas con las que Google firma, guardadas unas horas. Si falta la que hace falta, se piden de nuevo (no más de una vez por minuto).
function clavesGoogle(string $kid): string {
    $f = datos('/google-claves.json');
    $hay = is_file($f) ? (array) json_decode((string) file_get_contents($f), true) : [];
    $edad = is_file($f) ? time() - filemtime($f) : PHP_INT_MAX;
    if ($edad > 6 * 3600 || (!isset($hay[$kid]) && $edad > 60)) {
        $x = @file_get_contents((string) (ajustes()['google_claves'] ?? 'https://www.googleapis.com/oauth2/v1/certs'), false, stream_context_create(['http' => ['timeout' => 6]]));
        $n = $x === false ? null : json_decode($x, true);
        if (is_array($n) && $n) { $hay = $n; @file_put_contents($f, json_encode($n), LOCK_EX); }
    }
    return is_string($hay[$kid] ?? null) ? $hay[$kid] : '';
}
// Quién es, según la credencial que Google le dio al juego: su número de cuenta, o '' si no vale. Todo lo demás que trae
// (correo, nombre, foto) se descarta acá mismo.
function quienGoogle(string $cred): string {
    $p = explode('.', $cred);
    if (count($p) !== 3) return '';
    [$c, $d, $firma] = array_map(fn($x) => (string) base64_decode(strtr($x, '-_', '+/')), $p);
    $c = json_decode($c, true);
    $d = json_decode($d, true);
    if (!is_array($c) || !is_array($d) || ($c['alg'] ?? '') !== 'RS256' || !is_string($c['kid'] ?? null)) return '';
    $k = clavesGoogle($c['kid']);
    if ($k === '' || openssl_verify($p[0] . '.' . $p[1], $firma, $k, OPENSSL_ALGO_SHA256) !== 1) return '';
    $t = time();
    if (!in_array($d['iss'] ?? '', ['https://accounts.google.com', 'accounts.google.com'], true) || ($d['aud'] ?? '') !== GOOGLE_ID || !is_int($d['exp'] ?? null) || $d['exp'] < $t - 60 || (int) ($d['iat'] ?? 0) > $t + 300) return '';
    return is_string($d['sub'] ?? null) && preg_match('/\A\d{5,40}\z/', $d['sub']) ? $d['sub'] : '';
}
// ---------- Nombres de jugador ----------
const GUARDADO = 30 * 86400; // lo que le queda reservado el nombre anterior a quien se lo cambia
const CAMBIOS = 2;           // cambios por ese plazo
// Un nombre que nadie usa vuelve a quedar libre: a los 7 días si se probó una sola vez y nunca se guardó progreso, y si no a los 45.
const SIN_USO = 7 * 86400;
const DORMIDO = 45 * 86400;
function nombreVencido(array $q): bool {
    $t = time();
    if ((int) $q['hasta']) return (int) $q['hasta'] < $t;
    $quieto = $t - (int) $q['visto'];
    if ($quieto > DORMIDO) return true;
    return $quieto > SIN_USO && (int) $q['visto'] - (int) $q['creado'] < 86400 && !pedir('SELECT 1 FROM c17_progresos WHERE llave = ?', [trim($q['llave'])])->fetchColumn();
}
// Dos nombres que se leen igual son el mismo: «Lucas», «LUCÁS» y «lu_cas».
function canon(string $s): string {
    $s = strtr(mb_strtolower($s), ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'à' => 'a', 'è' => 'e', 'ì' => 'i', 'ò' => 'o', 'ù' => 'u', 'â' => 'a', 'ê' => 'e', 'ô' => 'o', 'ä' => 'a', 'ö' => 'o', 'ã' => 'a', 'õ' => 'o', 'ç' => 'c', '0' => 'o', '1' => 'i', 'l' => 'i']);
    return preg_replace('/[ _.-]/', '', $s) ?? '';
}
// Por qué no sirve un nombre, o '' si sirve. No dice si está ocupado.
function nombreMal(string $n): string {
    $l = mb_strlen($n);
    if ($l < 3) return 'corto';
    if ($l > 16) return 'largo';
    if (!preg_match('/\A[a-z0-9áéíóúüàèìòùâêôäöãõçñ_.-]+( [a-z0-9áéíóúüàèìòùâêôäöãõçñ_.-]+)*\z/iu', $n) || !preg_match('/\p{L}/u', $n) || mb_strlen(canon($n)) < 3) return 'signos';
    // Los del juego y los que parecen de un bot o de alguien sin registrar.
    if (preg_match('/\A(cotai7|wingiay|oficiai|admin|moderad|soporte|servidor|sistema)/', canon($n)) || preg_match('/\A(sdo|cbo|sgto|inv|soldado|jugador)([ ._-]|\z)/i', $n)) return 'reservado';
    return malsonante($n) ? 'feo' : '';
}
function nombreLibre(string $n, string $llave = ''): bool {
    $q = pedir('SELECT llave, creado, visto, hasta FROM c17_nombres WHERE canon = ?', [canon($n)])->fetch();
    return !$q || nombreVencido($q) || ($llave !== '' && hash_equals(trim($q['llave']), $llave));
}
// Hasta tres parecidos que estén libres.
function nombreIdeas(string $n): array {
    $r = [];
    $c = mb_substr($n, 0, 13);
    foreach (['_' . random_int(2, 99), '.' . random_int(2, 99), '_AR', random_int(100, 999), '_X' . random_int(2, 9), random_int(10, 99)] as $f)
        if (count($r) < 3 && nombreMal($i = $c . $f) === '' && nombreLibre($i)) $r[] = $i;
    return $r;
}
// Permiso que el juego muestra al entrar a una sala oficial: prueba que el nombre es suyo sin preguntarle a nadie.
function paseNombre(string $n): string {
    $k = (string) (ajustes()['oficial'] ?? '');
    $v = time() + 30 * 86400;
    return strlen($k) < 32 ? '' : $v . '.' . substr(hash_hmac('sha256', 'nombre|' . $v . '|' . $n, $k), 0, 32);
}
// Servidores para que dos equipos se encuentren. STUN es gratis y alcanza para la mayoría. Si hay un TURN
// configurado, se entrega un permiso que vence solo: el secreto no sale de acá.
function hielo(): array {
    $s = [['urls' => ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478']]];
    $t = ajustes()['turn'] ?? null;
    if ($t && !empty($t['urls']) && !empty($t['secreto'])) {
        $u = (string) (time() + 6 * 3600);
        $s[] = ['urls' => array_values((array) $t['urls']), 'username' => $u, 'credential' => base64_encode(hash_hmac('sha1', $u, (string) $t['secreto'], true))];
    }
    return $s;
}
