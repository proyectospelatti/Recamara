<?php
// Cualquiera puede borrar su propio reporte con el código que le dio el juego.
declare(strict_types=1);
require __DIR__ . '/_base.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { header('Location: /privacidad/#borrar'); exit; }
$ok = freno('borrar', 10, 3600) && borrarReporte((string) ($_POST['codigo'] ?? ''));
header('Location: /privacidad/?borrado=' . ($ok ? 'si' : 'no') . '#borrar', true, 303);
