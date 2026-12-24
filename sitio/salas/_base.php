<?php
// Base de las salas por internet de Cota 17: la lista de BUSCAR SERVIDOR y el buzón con el que dos equipos se
// encuentran. La partida NO pasa por acá: cuando se conectan, hablan directo entre ellos (WebRTC).
//
// No hace falta configurar nada: los datos van a cota17-datos/salas.sqlite, fuera de la carpeta pública, igual que
// los reportes. Para usar MySQL, o sumar un TURN o un servidor fijo, se crea cota17-datos/salas.php (nunca en el
// repositorio ni en public_html), que devuelve lo que haga falta de esto:
//   <?php return [
//     'mysql' => ['base' => '…', 'usuario' => '…', 'clave' => '…', 'host' => 'localhost'],
//     'turn'  => ['urls' => ['turn:mi.vps:3478?transport=udp', 'turns:mi.vps:5349'], 'secreto' => '…'], // coturn: use-auth-secret
//     'fijos' => [['nombre' => 'Oficial', 'mapa' => 'valle', 'url' => 'wss://juego.midominio/']],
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
const MAPAS = ['valle' => 'Valle Norte', 'quebrada' => 'Quebrada Roja', 'istmo' => 'El Istmo'];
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
        $db->exec('PRAGMA synchronous=OFF'); // nada de esto dura más de unos minutos
    }
    // Una marca por base evita preguntar en cada consulta si las tablas ya están.
    $f = marca();
    if (!is_file($f)) { tablas($db, (bool) $m); @file_put_contents($f, '1'); }
    return $db;
}
function marca(): string { return datos('/salas-' . substr(hash('sha256', json_encode(ajustes()['mysql'] ?? '') . '|1'), 0, 12) . '.ok'); }
function tablas(PDO $db, bool $mysql): void {
    $fin = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin' : '';
    $solo = $mysql ? 'BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    if (!$mysql) $db->exec('PRAGMA journal_mode=WAL');
    $db->exec("CREATE TABLE IF NOT EXISTS c17_salas (id CHAR(12) NOT NULL PRIMARY KEY, ficha CHAR(64) NOT NULL, duenio CHAR(24) NOT NULL, nombre VARCHAR(40) NOT NULL, mapa VARCHAR(12) NOT NULL, modo VARCHAR(12) NOT NULL, tropas SMALLINT NOT NULL, nivel SMALLINT NOT NULL, gente SMALLINT NOT NULL, tope SMALLINT NOT NULL, clave SMALLINT NOT NULL, zona VARCHAR(8) NOT NULL, equipo VARCHAR(4) NOT NULL, version VARCHAR(16) NOT NULL, sello VARCHAR(16) NOT NULL, linaje CHAR(64) NOT NULL, creada INT NOT NULL, visto INT NOT NULL)$fin");
    $db->exec("CREATE TABLE IF NOT EXISTS c17_visitas (id CHAR(12) NOT NULL PRIMARY KEY, sala CHAR(12) NOT NULL, ficha CHAR(64) NOT NULL, creada INT NOT NULL)$fin");
    $db->exec("CREATE TABLE IF NOT EXISTS c17_cartas (n $solo, sala CHAR(12) NOT NULL, para CHAR(12) NOT NULL, de CHAR(12) NOT NULL, tipo VARCHAR(12) NOT NULL, dato TEXT NOT NULL, creada INT NOT NULL)$fin");
    $db->exec("CREATE TABLE IF NOT EXISTS c17_limites (huella CHAR(24) NOT NULL PRIMARY KEY, n INT NOT NULL, hasta INT NOT NULL)$fin");
    foreach (['salas_visto ON c17_salas (visto)', 'salas_linaje ON c17_salas (linaje)', 'visitas_sala ON c17_visitas (sala)', 'cartas_para ON c17_cartas (sala, para)', 'limites_hasta ON c17_limites (hasta)'] as $i)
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
    pedir('DELETE FROM c17_visitas WHERE creada < ?', [$t - CARTA]);
    pedir('DELETE FROM c17_cartas WHERE creada < ?', [$t - CARTA]);
    pedir('DELETE FROM c17_limites WHERE hasta < ?', [$t]);
}
function azar(int $n): string {
    $l = 'abcdefghijkmnpqrstuvwxyz23456789';
    for ($s = '', $i = 0; $i < $n; $i++) $s .= $l[random_int(0, 31)];
    return $s;
}
// ---------- Nombre de la sala: una línea corta, sin símbolos raros y sin insultos ----------
function nombreLimpio(mixed $s): string {
    if (!is_string($s) || !mb_check_encoding($s, 'UTF-8')) return '';
    $s = preg_replace(['/<[^>]*>/u', '/[^\p{L}\p{N} _.,!?¡¿+*#:()-]/u'], '', mb_substr($s, 0, 200)) ?? '';
    return trim(mb_substr(trim(preg_replace('/ +/u', ' ', $s) ?? ''), 0, 24));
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
