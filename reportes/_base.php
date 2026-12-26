<?php
// Base compartida de los reportes de errores de Cota 17. Los datos viven fuera de la carpeta pública.
declare(strict_types=1);
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === '_base.php') { http_response_code(404); exit; }
ini_set('display_errors', '0');
date_default_timezone_set('America/Argentina/Buenos_Aires');
const DIAS = 90;
const TIPOS = ['traba' => 'SE TRABÓ', 'grafico' => 'SE VE MAL', 'control' => 'NO RESPONDE', 'juego' => 'JUEGA RARO', 'idea' => 'IDEA'];
const MAPAS = ['valle' => ['Valle Norte', 530, 407], 'quebrada' => ['Quebrada Roja', 530, 407], 'istmo' => ['El Istmo', 1150, 1150], 'ceniza' => ['Ciudad Ceniza', 265, 203.5]];
const ESTADOS = ['nuevo' => 'NUEVO', 'curso' => 'EN CURSO', 'listo' => 'RESUELTO'];
function datos(string $sub = ''): string {
    $d = getenv('C17_DATOS') ?: dirname(rtrim((string) $_SERVER['DOCUMENT_ROOT'], '/')) . '/cota17-datos';
    foreach (['', '/reportes', '/limites'] as $s) if (!is_dir($d . $s)) @mkdir($d . $s, 0700, true);
    return $d . $sub;
}
function sal(): string {
    $f = datos('/sal.txt');
    if (!is_file($f)) { @file_put_contents($f, bin2hex(random_bytes(32)), LOCK_EX); @chmod($f, 0600); }
    return (string) file_get_contents($f);
}
// Freno por dirección: se guarda una huella que cambia cada día, nunca la dirección.
function freno(string $que, int $max, int $segundos): bool {
    $tramo = intdiv(time(), $segundos);
    $f = datos('/limites/') . $que . '-' . $tramo . '-' . substr(hash_hmac('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . date('Y-m-d'), sal()), 0, 24);
    $h = @fopen($f, 'c+');
    if (!$h) return false;
    flock($h, LOCK_EX);
    $n = (int) stream_get_contents($h) + 1;
    ftruncate($h, 0); rewind($h); fwrite($h, (string) $n);
    flock($h, LOCK_UN); fclose($h);
    return $n <= $max;
}
function codigoValido(string $c): string {
    $c = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $c) ?? '');
    return preg_match('/^[A-HJ-NP-Z2-9]{10}$/', $c) ? $c : '';
}
function borrarReporte(string $c): bool {
    $c = codigoValido($c);
    if ($c === '' || !is_file(datos("/reportes/$c.json"))) return false;
    @unlink(datos("/reportes/$c.jpg"));
    return @unlink(datos("/reportes/$c.json"));
}
// Los reportes se borran solos a los 90 días, y las huellas del freno a los dos.
function limpiar(): void {
    foreach (glob(datos('/reportes/*')) ?: [] as $f) if (filemtime($f) < time() - DIAS * 86400) @unlink($f);
    foreach (glob(datos('/limites/*')) ?: [] as $f) if (filemtime($f) < time() - 2 * 86400) @unlink($f);
}
function h(mixed $s): string { return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
