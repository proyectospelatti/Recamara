<?php
// La versión del juego que se sirve en /jugar/. Mira la rama main del repositorio (a lo sumo una vez por minuto) y,
// si hay una nueva, la baja y la deja comprimida en v/. Si algo falla, sigue la que estaba.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
const FUENTE = 'https://raw.githubusercontent.com/proyectospelatti/Recamara/main/';
$dir = __DIR__ . '/v';
@mkdir($dir, 0755, true);
$ficha = "$dir/version.json";
// Cada vez que cambia el sitio, el alojamiento arma esta carpeta de cero y se perdía el juego bajado: la página tomaba la
// última versión sin esperar a los servidores. Queda una copia en cota17-datos (enlazarla no: link() está desactivada en el alojamiento).
$datos = getenv('C17_DATOS') ?: dirname(rtrim((string) $_SERVER['DOCUMENT_ROOT'], '/')) . '/cota17-datos';
$resguardo = "$datos/web";
$pasa = function ($de, $a) {
    if (!is_file("$de/version.json") || (!is_dir($a) && !@mkdir($a, 0755, true))) return;
    $x = json_decode((string) @file_get_contents("$de/version.json"), true)['archivo'] ?? '';
    if (!preg_match('/^cota17-[\d.]+\.bin$/', $x) || !is_file("$de/$x")) return;
    if (!is_file("$a/$x")) @copy("$de/$x", "$a/$x.nuevo") && @rename("$a/$x.nuevo", "$a/$x");
    @copy("$de/version.json", "$a/version.json.r") && @rename("$a/version.json.r", "$a/version.json");
};
if (!is_file($ficha)) $pasa($resguardo, $dir);
$lee = fn() => is_file($ficha) && ($e = json_decode((string) @file_get_contents($ficha), true)) && is_file("$dir/{$e['archivo']}") ? $e : null;
$da = function ($e) { http_response_code($e ? 200 : 503); exit(json_encode($e ? ['v' => $e['v'], 'archivo' => 'v/' . $e['archivo'], 'bytes' => $e['bytes']] : ['error' => 'sin-juego'])); };
$hay = $lee();
if ($hay && time() - $hay['mirado'] < 60) $da($hay);
set_time_limit(120);
$candado = fopen("$dir/candado", 'c');
// Otro visitante ya la está bajando: el que tiene una para jugar no espera.
if (!flock($candado, $hay ? LOCK_EX | LOCK_NB : LOCK_EX)) $da($hay);
$hay = $lee();
if ($hay && time() - $hay['mirado'] < 60) $da($hay);
$guarda = function ($e) use ($ficha) { $e['mirado'] = time(); file_put_contents("$ficha.nuevo", json_encode($e)); rename("$ficha.nuevo", $ficha); return $e; };
$pide = function ($url, $a = null, $seg = 8) {
    $c = curl_init($url);
    curl_setopt_array($c, [CURLOPT_FAILONERROR => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => $seg, CURLOPT_ENCODING => '', $a ? CURLOPT_FILE : CURLOPT_RETURNTRANSFER => $a ?: true]);
    $r = curl_exec($c);
    curl_close($c);
    return $r;
};
// Con el repositorio privado se lee por git, con una llave que solo puede leerlo (cota17-datos/llave, fuera de la carpeta
// pública). Sin esa llave, o si falla, se prueba como cuando era público.
$copia = "$datos/juego.git";
$git = function (array $a, $en = null, $seg = 25) use ($datos, $copia) {
    $ssh = "ssh -F /dev/null -i '$datos/llave/repo' -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=6 -o StrictHostKeyChecking=yes -o UserKnownHostsFile='$datos/llave/github'";
    $p = @proc_open(['timeout', (string) $seg, 'git', "--git-dir=$copia", ...$a], [['file', '/dev/null', 'r'], $en ?: ['pipe', 'w'], ['file', '/dev/null', 'w']], $t, null, ['PATH' => '/usr/local/bin:/usr/bin:/bin', 'HOME' => $datos, 'GIT_SSH_COMMAND' => $ssh, 'GIT_TERMINAL_PROMPT' => '0']);
    if (!is_resource($p)) return false;
    $s = $en ? '' : stream_get_contents($t[1]);
    return proc_close($p) === 0 ? $s : false;
};
$porGit = false;
if (is_file("$datos/llave/repo") && function_exists('proc_open')) {
    if (!is_dir($copia)) {
        $git(['init', '-q', '--bare']);
        $git(['remote', 'add', 'origin', 'git@github.com:proyectospelatti/Recamara.git']);
        $git(['config', 'remote.origin.promisor', 'true']);
        $git(['config', 'remote.origin.partialclonefilter', 'blob:none']);
    }
    $porGit = $git(['fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', 'main']) !== false;
}
$paquete = $porGit ? $git(['show', 'FETCH_HEAD:package.json']) : $pide(FUENTE . 'package.json');
$nueva = json_decode((string) $paquete, true)['version'] ?? '';
if (!preg_match('/^\d+\.\d+\.\d+$/', $nueva) || ($hay && $nueva === $hay['v'])) $da($hay ? $guarda($hay) : null);
// Los servidores oficiales se actualizan solos, hasta diez minutos después: si la página se adelanta, quien entra no ve
// ninguno. Se espera a que estén en la misma versión; si en media hora no llegan, se sigue igual.
if ($hay) {
    if (($hay['espera'] ?? '') !== $nueva) $hay = ['espera' => $nueva, 'desde' => time()] + $hay;
    try {
        require_once dirname(__DIR__) . '/salas/_base.php';
        $tarde = array_filter(oficiales(600), fn($o) => version_compare($o['version'] ?? $nueva, $nueva, '<'));
    } catch (Throwable) { $tarde = []; }
    if ($tarde && time() - $hay['desde'] < 1800) $da($guarda($hay));
}
$crudo = tempnam(sys_get_temp_dir(), 'c17');
$f = fopen($crudo, 'w');
$ok = $porGit ? $git(['cat-file', 'blob', 'FETCH_HEAD:public/index.html'], $f, 100) !== false : $pide(FUENTE . 'public/index.html', $f, 90);
fclose($f);
clearstatcache();
$inicio = (string) file_get_contents($crudo, false, null, 0, 400);
$fin = trim((string) @file_get_contents($crudo, false, null, max(0, filesize($crudo) - 40)));
if ($ok && str_contains($inicio, 'data-v="' . $nueva . '"') && str_ends_with($fin, '-->')) {
    $archivo = "cota17-$nueva.bin";
    $e = fopen($crudo, 'r');
    $s = gzopen("$dir/$archivo.nuevo", 'wb6');
    while (!feof($e)) gzwrite($s, fread($e, 1 << 19));
    fclose($e);
    gzclose($s);
    rename("$dir/$archivo.nuevo", "$dir/$archivo");
    $antes = $hay['archivo'] ?? '';
    $hay = $guarda(['v' => $nueva, 'archivo' => $archivo, 'bytes' => filesize("$dir/$archivo")]);
    // Cada versión pesa: la copia de git arranca de cero la próxima vez.
    if ($porGit) @rename($copia, $viejo = "$datos/juego-" . time() . '.viejo') && array_map(fn($x) => $x->isDir() && !$x->isLink() ? @rmdir((string) $x) : @unlink((string) $x), iterator_to_array(new RecursiveIteratorIterator(new RecursiveDirectoryIterator($viejo, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST), false)) && @rmdir($viejo);
    // Queda también la anterior, por si alguien la está bajando.
    foreach (glob("$dir/cota17-*") as $x) if (!in_array(basename($x), [$archivo, $antes], true)) @unlink($x);
}
@unlink($crudo);
if ($hay) {
    $pasa($dir, $resguardo);
    foreach (glob("$resguardo/cota17-*") as $x) if (basename($x) !== $hay['archivo']) @unlink($x);
}
$da($hay);
