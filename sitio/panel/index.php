<?php
// Panel del dueño: qué pasa ahora en las partidas por internet, y acciones. Entra con la misma contraseña que /reportes/
// (si todavía no la eligió, con el mismo enlace de alta de un solo uso). Todo lo que se ve sale de las salas de verdad.
declare(strict_types=1);
require __DIR__ . '/../salas/_base.php';
date_default_timezone_set('America/Argentina/Buenos_Aires');
$https = ($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
session_name('c17dueno');
session_set_cookie_params(['lifetime' => 30 * 86400, 'path' => '/panel/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Strict']);
ini_set('session.gc_maxlifetime', (string) (30 * 86400));
@mkdir(datos('/sesiones'), 0700, true);
session_save_path(datos('/sesiones'));
session_start();
header("Content-Security-Policy: default-src 'none'; img-src 'self' data:; font-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
header('Cache-Control: no-store');
$_SESSION['ficha'] ??= bin2hex(random_bytes(16));
$post = $_SERVER['REQUEST_METHOD'] === 'POST';
$clave = datos('/clave.txt');
$alta = datos('/alta.txt');
$h = fn(mixed $s): string => htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
$json = function (int $http, array $r): never { http_response_code($http); header('Content-Type: application/json; charset=utf-8'); echo json_encode($r, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE); exit; };
$dentro = is_file($clave) && hash_equals(hash('sha256', (string) file_get_contents($clave)), (string) ($_SESSION['dentro'] ?? ''));
if (isset($_GET['datos']) || isset($_GET['acto'])) {
    if (!$dentro) $json(401, ['error' => 'sesion']);
    $ficha = $_SESSION['ficha'];
    session_write_close(); // que un pedido no espere al otro
    require __DIR__ . '/_datos.php';
    try {
        if (isset($_GET['datos'])) $json(200, estado());
        if (!$post || !hash_equals($ficha, (string) ($_SERVER['HTTP_X_FICHA'] ?? ''))) $json(403, ['error' => 'ficha']);
        $m = json_decode((string) file_get_contents('php://input', false, null, 0, 12000), true, 8);
        $json(200, ['ok' => true, 'dice' => actuar(is_array($m) ? $m : [])]);
    } catch (DomainException $e) {
        $json(400, ['error' => $e->getMessage()]);
    } catch (Throwable $e) {
        error_log('cota17 panel: ' . $e->getMessage());
        $json(500, ['error' => 'La base de datos no contestó.']);
    }
}
$aviso = '';
$ir = function (): never { header('Location: ./', true, 303); exit; };
if ($post && !hash_equals($_SESSION['ficha'], (string) ($_POST['ficha'] ?? ''))) { http_response_code(403); exit('Volvé a cargar la página.'); }
$adentro = function () use ($clave, $ir): never { session_regenerate_id(true); $_SESSION['dentro'] = hash('sha256', (string) file_get_contents($clave)); $_SESSION['ficha'] = bin2hex(random_bytes(16)); $ir(); };
$llave = is_string($_REQUEST['alta'] ?? null) ? $_REQUEST['alta'] : '';
$puedeAlta = $llave !== '' && is_file($alta) && hash_equals(trim((string) file_get_contents($alta)), hash('sha256', $llave));
if ($llave !== '' && !$puedeAlta) $aviso = 'Ese enlace ya se usó o no es válido.';
if ($post && $puedeAlta && is_string($_POST['nueva'] ?? null)) {
    if (mb_strlen($_POST['nueva']) < 10) $aviso = 'Usá 10 caracteres o más.';
    else {
        file_put_contents($clave, password_hash($_POST['nueva'], PASSWORD_DEFAULT), LOCK_EX);
        @chmod($clave, 0600);
        @unlink($alta);
        $adentro();
    }
}
if ($post && is_string($_POST['clave'] ?? null)) {
    if (!freno('panel', 8, 900)) $aviso = 'Demasiados intentos. Esperá 15 minutos.';
    elseif (is_file($clave) && password_verify($_POST['clave'], (string) file_get_contents($clave))) $adentro();
    else $aviso = 'Contraseña incorrecta.';
}
if ($post && $dentro && isset($_POST['salir'])) { $_SESSION = []; session_destroy(); $ir(); }
$ficha = '<input type="hidden" name="ficha" value="' . $h($_SESSION['ficha']) . '">';
?><!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="theme-color" content="#0a1112">
<title>Panel · Cota 17</title><link rel="icon" href="/arte/icono.png"><link rel="stylesheet" href="/arte/sitio.css?v=2"><link rel="stylesheet" href="panel.css?v=6"></head>
<body class="panel">
<?php if (!$dentro): ?>
<main class="puerta">
 <p class="marca"><b>COTA</b> 17</p>
 <h1><?= $puedeAlta ? 'Elegí tu contraseña' : 'Panel del dueño' ?></h1>
 <?php if ($puedeAlta): ?><p>Con esta contraseña vas a entrar acá y en los reportes. Este enlace deja de servir cuando la guardes.</p>
 <form method="post"><?= $ficha ?><input type="hidden" name="alta" value="<?= $h($llave) ?>"><label>Contraseña nueva<input type="password" name="nueva" minlength="10" required autocomplete="new-password"></label><button>GUARDAR Y ENTRAR</button></form>
 <?php elseif (is_file($clave)): ?><p>Es la misma contraseña que en los reportes.</p><form method="post"><?= $ficha ?><label>Contraseña<input type="password" name="clave" required autocomplete="current-password"></label><button>ENTRAR</button></form>
 <?php else: ?><p>Todavía no tiene contraseña. Abrí el enlace de alta para elegirla.</p><?php endif ?>
 <?php if ($aviso): ?><p class="mal" role="alert"><?= $h($aviso) ?></p><?php endif ?>
</main>
<?php else: ?>
<header class="tope"><p class="marca"><b>COTA</b> 17</p><h1>Panel</h1><a class="pase" href="/reportes/">Reportes</a><form method="post"><?= $ficha ?><button name="salir" value="1" class="suave">Salir</button></form></header>
<main id="tablero" data-ficha="<?= $h($_SESSION['ficha']) ?>">
 <section class="ahora"><div class="cuantos"><b id="n">–</b><span>con el juego abierto<small>ahora mismo</small></span></div><div class="cuantos dos2"><b id="j">–</b><span>jugando por internet<small id="reparto"></small></span></div><div id="senal" role="status"></div></section>
 <section class="equipo" id="equipo"></section>
 <section class="aviso"><form id="aviso"><label for="texto">Anuncio para todos los que están jugando</label><div><input id="texto" maxlength="140" required placeholder="En 10 minutos reiniciamos para actualizar"><button>ANUNCIAR</button></div></form></section>
 <section class="aviso"><form id="minima"><label for="desde">Versión mínima para jugar por internet <small id="desdeya"></small></label><div><input id="desde" type="number" inputmode="numeric" min="0" max="99999" required placeholder="135"><button>EXIGIR</button></div></form></section>
 <section><div class="cab"><h2>Servidores oficiales</h2><button type="button" id="nuevo">CREAR SERVIDOR</button></div><div class="salas" id="oficiales"></div></section>
 <section><h2>Salas de jugadores</h2><div class="salas" id="propias"></div></section>
 <section class="grafico"><div class="cab"><h2>Conectados</h2><div class="elige" role="group"><button type="button" data-g="horas" class="on">24 horas</button><button type="button" data-g="dias">30 días</button></div></div><div id="grafico"></div><p class="nota" id="notag"></p></section>
 <section><h2>¿Logran entrar? <small>últimos 7 días</small></h2><div id="entradas"></div></section>
 <section><h2>No pudieron entrar <small>los últimos 14 días</small></h2><div id="fallas"></div></section>
 <section><h2>Nombres registrados <small id="cuantosn"></small></h2><p class="nota">Los que nadie usa se liberan solos: a los 7 días si se probaron una vez, a los 45 si jugaron.</p><input id="busca" type="search" placeholder="Buscar un nombre" aria-label="Buscar un nombre" autocomplete="off" spellcheck="false"><div id="nombres"></div></section>
 <div class="dos"><section><h2>Equipos</h2><div id="aparatos"></div></section><section><h2>Versiones</h2><div id="versiones"></div></section></div>
 <div class="dos"><section><h2>Reportes recientes</h2><div id="reportes"></div></section><section><h2>Errores del servidor</h2><div id="errores"></div></section></div>
 <div class="dos"><section><h2>Registro de acciones</h2><div id="registro"></div></section><section><h2>Bloqueados</h2><div id="bloqueos"></div></section></div>
</main>
<dialog id="pregunta"><form method="dialog"><h2></h2><p></p><label id="plazo" hidden>Durante<select><option value="1">1 día</option><option value="7" selected>7 días</option><option value="30">30 días</option><option value="365">1 año</option></select></label><div><button value="si"></button><button value="no" class="suave">Cancelar</button></div></form></dialog>
<dialog id="taller" aria-label="Configurar servidor"></dialog>
<div id="eco" role="alert" hidden></div>
<script src="taller.js?v=3"></script><script src="panel.js?v=7"></script>
<?php endif ?>
</body></html>
