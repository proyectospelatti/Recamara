<?php
// Panel privado de reportes. La contraseña la elige el dueño la primera vez, con un enlace de un solo uso.
declare(strict_types=1);
require __DIR__ . '/_base.php';
$https = ($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
session_name('c17panel');
session_set_cookie_params(['lifetime' => 60 * 86400, 'path' => '/reportes/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Strict']);
ini_set('session.gc_maxlifetime', (string) (60 * 86400));
@mkdir(datos('/sesiones'), 0700, true);
session_save_path(datos('/sesiones'));
session_start();
$nonce = base64_encode(random_bytes(12));
header("Content-Security-Policy: default-src 'none'; img-src 'self' data:; font-src 'self'; style-src 'self' 'nonce-$nonce'; script-src 'nonce-$nonce'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
header('Cache-Control: no-store');
$_SESSION['ficha'] ??= bin2hex(random_bytes(16));
$post = $_SERVER['REQUEST_METHOD'] === 'POST';
if ($post && !hash_equals($_SESSION['ficha'], (string) ($_POST['ficha'] ?? ''))) { http_response_code(403); exit('Volvé a cargar la página.'); }
$clave = datos('/clave.txt');
$alta = datos('/alta.txt');
$aviso = '';
$ir = function (string $q = ''): never { header('Location: ./' . $q, true, 303); exit; };
// Alta: solo sirve con el enlace, y el enlace se quema al usarlo.
$llave = (string) ($_REQUEST['alta'] ?? '');
$puedeAlta = $llave !== '' && is_file($alta) && hash_equals(trim((string) file_get_contents($alta)), hash('sha256', $llave));
if ($llave !== '' && !$puedeAlta) $aviso = 'Ese enlace ya se usó o no es válido.';
if ($post && $puedeAlta && isset($_POST['nueva'])) {
    $n = (string) $_POST['nueva'];
    if (mb_strlen($n) < 10) $aviso = 'Usá 10 caracteres o más.';
    else {
        file_put_contents($clave, password_hash($n, PASSWORD_DEFAULT), LOCK_EX);
        @chmod($clave, 0600);
        @unlink($alta);
        session_regenerate_id(true);
        $_SESSION['dentro'] = hash('sha256', (string) file_get_contents($clave));
        $ir();
    }
}
if ($post && isset($_POST['clave'])) {
    if (!freno('entrar', 8, 900)) $aviso = 'Demasiados intentos. Esperá 15 minutos.';
    elseif (is_file($clave) && password_verify((string) $_POST['clave'], (string) file_get_contents($clave))) {
        session_regenerate_id(true);
        $_SESSION['dentro'] = hash('sha256', (string) file_get_contents($clave));
        $ir();
    } else $aviso = 'Contraseña incorrecta.';
}
$dentro = is_file($clave) && hash_equals(hash('sha256', (string) file_get_contents($clave)), (string) ($_SESSION['dentro'] ?? ''));
if ($dentro && isset($_GET['foto'])) {
    $f = datos('/reportes/' . codigoValido((string) $_GET['foto']) . '.jpg');
    if (!is_file($f)) { http_response_code(404); exit; }
    header('Content-Type: image/jpeg');
    header('Cache-Control: private, max-age=86400');
    readfile($f);
    exit;
}
if ($dentro && $post) {
    if (isset($_POST['salir'])) { $_SESSION = []; session_destroy(); $ir(); }
    $c = codigoValido((string) ($_POST['codigo'] ?? ''));
    $f = datos("/reportes/$c.json");
    if ($c !== '' && is_file($f)) {
        if (isset($_POST['borrar'])) borrarReporte($c);
        elseif (isset(ESTADOS[$_POST['estado'] ?? ''])) {
            $r = json_decode((string) file_get_contents($f), true);
            $t = filemtime($f);
            $r['estado'] = $_POST['estado'];
            file_put_contents($f, json_encode($r, JSON_UNESCAPED_UNICODE), LOCK_EX);
            touch($f, $t);
        }
    }
    $ir(isset(ESTADOS[$_POST['ver'] ?? '']) ? '?ver=' . $_POST['ver'] : '');
}
function hace(int $t): string {
    $s = max(1, time() - $t);
    return $s < 3600 ? 'hace ' . max(1, intdiv($s, 60)) . ' min' : ($s < 86400 ? 'hace ' . intdiv($s, 3600) . ' h' : ($s < 172800 ? 'ayer' : date('d/m · H:i', $t)));
}
// Del texto que manda el navegador, lo que sirve: modelo y versión.
function equipo(string $ua): string {
    if (preg_match('/Android (\d+)[^;]*; ([^;)]+?)(?: Build|\))/', $ua, $m)) return "$m[2] · Android $m[1]";
    if (preg_match('/Windows NT/', $ua)) return 'PC con Windows' . (preg_match('/(Edg|Chrome|Firefox)\/(\d+)/', $ua, $b) ? ' · ' . ($b[1] === 'Edg' ? 'Edge' : $b[1]) . " $b[2]" : '');
    return mb_substr($ua, 0, 60) ?: 'Equipo desconocido';
}
$todos = [];
if ($dentro) {
    limpiar();
    foreach (glob(datos('/reportes/*.json')) ?: [] as $f) if (is_array($r = json_decode((string) file_get_contents($f), true))) $todos[] = $r + ['codigo' => basename($f, '.json')];
    usort($todos, fn($a, $b) => $b['fecha'] <=> $a['fecha']);
}
$ver = isset(ESTADOS[$_GET['ver'] ?? '']) ? $_GET['ver'] : '';
$cuenta = array_count_values(array_column($todos, 'estado'));
$lista = $ver ? array_values(array_filter($todos, fn($r) => $r['estado'] === $ver)) : $todos;
$ficha = '<input type="hidden" name="ficha" value="' . h($_SESSION['ficha']) . '">';
function punto(array $r): string {
    if (empty($r['mapa']) || !isset($r['x'], $r['z'])) return '';
    [, $w, $z] = MAPAS[$r['mapa']];
    return sprintf('left:%.2f%%;top:%.2f%%', 50 + 50 * max(-1, min(1, $r['x'] / $w)), 50 + 50 * max(-1, min(1, $r['z'] / $z)));
}
$css = '';
?><!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="theme-color" content="#0a1112">
<title>Reportes · Cota 17</title><link rel="icon" href="/arte/icono.png"><link rel="stylesheet" href="/arte/sitio.css?v=2"></head>
<body class="panel">
<?php if (!$dentro): ?>
<main class="puerta">
 <p class="marca"><b>COTA</b> 17</p>
 <h1><?= $puedeAlta ? 'Elegí tu contraseña' : 'Reportes de jugadores' ?></h1>
 <?php if ($puedeAlta): ?><p>Con esta contraseña vas a entrar siempre. Este enlace deja de servir cuando la guardes.</p>
 <form method="post"><?= $ficha ?><input type="hidden" name="alta" value="<?= h($llave) ?>"><label>Contraseña nueva<input type="password" name="nueva" minlength="10" required autocomplete="new-password"></label><button>GUARDAR Y ENTRAR</button></form>
 <?php elseif (is_file($clave)): ?><form method="post"><?= $ficha ?><label>Contraseña<input type="password" name="clave" required autocomplete="current-password"></label><button>ENTRAR</button></form>
 <?php else: ?><p>Todavía no tiene contraseña. Abrí el enlace de alta para elegirla.</p><?php endif ?>
 <?php if ($aviso): ?><p class="mal" role="alert"><?= h($aviso) ?></p><?php endif ?>
</main>
<?php else: ?>
<header class="tope"><p class="marca"><b>COTA</b> 17</p><h1>Reportes</h1><form method="post"><?= $ficha ?><button name="salir" value="1" class="suave">Salir</button></form></header>
<nav class="filtros"><a href="./" class="<?= $ver ? '' : 'on' ?>">Todos <b><?= count($todos) ?></b></a><?php foreach (ESTADOS as $k => $n): ?><a href="?ver=<?= $k ?>" class="<?= $k ?> <?= $ver === $k ? 'on' : '' ?>"><?= h(ucfirst(mb_strtolower($n))) ?> <b><?= $cuenta[$k] ?? 0 ?></b></a><?php endforeach ?></nav>
<?php if (!$lista): ?><p class="vacio">No hay reportes <?= $ver ? 'en esta lista' : 'todavía. Cuando un jugador mande uno, aparece acá' ?>.</p><?php endif ?>
<?php $con = array_filter($lista, fn($r) => punto($r) !== ''); if ($con): ?>
<section class="mapas"><?php foreach (MAPAS as $k => [$n]): $aca = array_filter($con, fn($r) => $r['mapa'] === $k); if (!$aca) continue; ?>
 <figure class="<?= $k ?>"><div><img src="/arte/mapa-<?= $k ?>.jpg" alt="Mapa de <?= h($n) ?>"><?php foreach ($aca as $r): ?><a href="#r<?= $r['codigo'] ?>" class="pin <?= h($r['estado']) ?>" data-p="<?= punto($r) ?>" aria-label="Reporte <?= h($r['codigo']) ?>"></a><?php endforeach ?></div><figcaption><?= h($n) ?> <b><?= count($aca) ?></b></figcaption></figure>
<?php endforeach ?></section><?php endif ?>
<main class="lista"><?php foreach ($lista as $r): $p = punto($r); ?>
 <article id="r<?= $r['codigo'] ?>" class="<?= h($r['estado']) ?>">
  <?php if (!empty($r['captura'])): ?><a class="foto" href="?foto=<?= $r['codigo'] ?>" target="_blank" rel="noopener"><img loading="lazy" src="?foto=<?= $r['codigo'] ?>" alt="Captura del juego"></a><?php endif ?>
  <div class="cuerpo">
   <p class="linea"><span class="tipo"><?= h(TIPOS[$r['tipo']] ?? '') ?></span><time><?= h(hace((int) $r['fecha'])) ?></time></p>
   <p class="texto"><?= $r['texto'] !== '' ? nl2br(h($r['texto'])) : '<em>Sin comentario</em>' ?></p>
   <p class="equipo"><?= h(equipo($r['equipo'])) ?> · versión <?= h($r['version'] ?: '?') ?></p>
   <details><summary>Datos del momento</summary>
    <dl><?php foreach (['Modo' => $r['modo'], 'Lugar' => $r['mapa'] ? MAPAS[$r['mapa']][0] . (isset($r['x']) ? sprintf(' · %d, %d, altura %d', $r['x'], $r['z'], $r['y']) : '') : '', 'Vehículo' => $r['vehiculo'], 'Arma' => $r['arma'], 'Postura' => $r['postura'], 'Vida' => $r['vida'], 'Minuto' => $r['minuto'], 'Cuadros por segundo' => $r['fps'], 'Ping' => $r['ping'], 'Calidad' => $r['calidad'], 'Rendimiento' => $r['ritmo'] ?? '', 'Pantalla' => $r['pantalla'], 'Placa de video' => $r['video'], 'Código' => $r['codigo']] as $k => $v) if ($v !== '' && $v !== null): ?><div><dt><?= $k ?></dt><dd><?= h($v) ?></dd></div><?php endif ?></dl>
    <?php if ($p !== ''): ?><div class="lugar <?= h($r['mapa']) ?>"><img loading="lazy" src="/arte/mapa-<?= h($r['mapa']) ?>.jpg" alt=""><?php foreach ($r['rastro'] as $q): if (!isset($q[0], $q[1])) continue; ?><i class="paso" data-p="<?= punto(['mapa' => $r['mapa'], 'x' => $q[0], 'z' => $q[1]]) ?>"></i><?php endforeach ?><i class="pin <?= h($r['estado']) ?>" data-p="<?= $p ?>"></i></div><?php endif ?>
    <?php if ($r['errores']): ?><pre><?= h(implode("\n\n", $r['errores'])) ?></pre><?php endif ?>
   </details>
   <form method="post" class="acciones"><?= $ficha ?><input type="hidden" name="codigo" value="<?= $r['codigo'] ?>"><input type="hidden" name="ver" value="<?= h($ver) ?>"><?php foreach (ESTADOS as $k => $n): ?><button name="estado" value="<?= $k ?>" class="<?= $k ?> <?= $r['estado'] === $k ? 'on' : '' ?>"><?= h($n) ?></button><?php endforeach ?><button name="borrar" value="1" class="suave borrar">Borrar</button></form>
  </div>
 </article><?php endforeach ?>
</main>
<script nonce="<?= $nonce ?>">
for (const e of document.querySelectorAll('[data-p]')) e.style.cssText = e.dataset.p;
for (const b of document.querySelectorAll('.borrar')) b.onclick = (e) => confirm('¿Borrar este reporte? No se puede recuperar.') || e.preventDefault();
</script>
<?php endif ?>
</body></html>
