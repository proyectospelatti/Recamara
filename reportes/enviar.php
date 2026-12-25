<?php
// Recibe un reporte del juego (JSON) y devuelve su código. No guarda nombre, cuenta ni dirección de internet.
declare(strict_types=1);
require __DIR__ . '/_base.php';
header('Access-Control-Allow-Origin: *');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
function fin(int $http, array $r): never { http_response_code($http); echo json_encode($r, JSON_UNESCAPED_UNICODE); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fin(405, ['error' => 'metodo']);
const TOPE = 900000;
if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > TOPE) fin(413, ['error' => 'grande']);
$crudo = (string) file_get_contents('php://input', false, null, 0, TOPE + 1);
if (strlen($crudo) > TOPE) fin(413, ['error' => 'grande']);
$m = json_decode($crudo, true, 8);
if (!is_array($m) || ($m['cota17'] ?? 0) !== 1) fin(400, ['error' => 'formato']);
if (!freno('envio', 12, 3600)) fin(429, ['error' => 'muchos']);
if (count(glob(datos('/reportes/*.json')) ?: []) >= 4000) fin(503, ['error' => 'lleno']);
$txt = function (mixed $v, int $n): string {
    if (!is_string($v)) return '';
    $v = preg_replace('/[^\P{C}\n]/u', '', $v) ?? '';
    return trim(mb_substr($v, 0, $n));
};
$num = fn(mixed $v): ?float => is_int($v) || is_float($v) ? round(max(-1e7, min(1e7, (float) $v)), 2) : null;
$texto = $txt($m['texto'] ?? '', 800);
$tipo = is_string($m['tipo'] ?? null) && isset(TIPOS[$m['tipo']]) ? $m['tipo'] : 'juego';
if ($texto === '' && empty($m['captura'])) fin(400, ['error' => 'vacio']);
$r = ['texto' => $texto, 'tipo' => $tipo, 'estado' => 'nuevo', 'fecha' => time()];
$r['mapa'] = is_string($m['mapa'] ?? null) && isset(MAPAS[$m['mapa']]) ? $m['mapa'] : '';
foreach (['version' => 24, 'modo' => 40, 'equipo' => 260, 'video' => 160, 'arma' => 40, 'vehiculo' => 40, 'postura' => 40, 'pantalla' => 40, 'calidad' => 24, 'ritmo' => 60] as $k => $n) $r[$k] = $txt($m[$k] ?? '', $n);
foreach (['x', 'y', 'z', 'giro', 'fps', 'ping', 'vida', 'minuto', 'memoria'] as $k) $r[$k] = $num($m[$k] ?? null);
$r['errores'] = [];
foreach (array_slice(is_array($m['errores'] ?? null) ? $m['errores'] : [], 0, 8) as $e) if (($e = $txt($e, 500)) !== '') $r['errores'][] = $e;
$r['rastro'] = [];
foreach (array_slice(is_array($m['rastro'] ?? null) ? $m['rastro'] : [], 0, 40) as $q)
    if (is_array($q)) $r['rastro'][] = array_map($num, array_slice(array_values($q), 0, 4));
$letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
do { $c = ''; for ($i = 0; $i < 10; $i++) $c .= $letras[random_int(0, 31)]; } while (is_file(datos("/reportes/$c.json")));
$r['captura'] = false;
if (is_string($m['captura'] ?? null) && preg_match('#^data:image/jpeg;base64,#', $m['captura'])) {
    $b = base64_decode(substr($m['captura'], 23), true);
    $i = $b === false ? false : @getimagesizefromstring($b);
    // Se vuelve a dibujar: así solo queda la imagen y nada de lo que pudiera venir escondido.
    if ($i && $i[2] === IMAGETYPE_JPEG && $i[0] <= 1600 && $i[1] <= 1600 && ($im = @imagecreatefromstring($b))) {
        $r['captura'] = imagejpeg($im, datos("/reportes/$c.jpg"), 80);
        @chmod(datos("/reportes/$c.jpg"), 0600);
    }
}
$f = datos("/reportes/$c.json");
if (file_put_contents($f, json_encode($r, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE), LOCK_EX) === false) fin(500, ['error' => 'disco']);
@chmod($f, 0600);
if (random_int(1, 15) === 1) limpiar();
fin(200, ['ok' => true, 'codigo' => $c]);
