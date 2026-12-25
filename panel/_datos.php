<?php
// Lo que muestra el panel y lo que puede ordenar. Lo usa index.php, ya con la sesión comprobada.
declare(strict_types=1);
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === '_datos.php') { http_response_code(404); exit; }
function estado(): array {
    muestrear();
    limpiar();
    $t = time();
    $of = oficiales(86400);
    foreach ($of as &$o) $o['hace'] = $t - $o['visto'];
    unset($o);
    $salas = [];
    foreach (pedir('SELECT * FROM c17_salas WHERE visto >= ? ORDER BY gente DESC, creada', [$t - VIVA])->fetchAll() as $s)
        $salas[] = ['id' => trim($s['id']), 'nombre' => $s['nombre'], 'mapa' => $s['mapa'], 'modo' => $s['modo'], 'tropas' => (int) $s['tropas'], 'gente' => (int) $s['gente'], 'tope' => (int) $s['tope'], 'clave' => (int) $s['clave'], 'zona' => $s['zona'], 'equipo' => $s['equipo'], 'version' => $s['version'], 'edad' => $t - (int) $s['creada'], 'ahora' => json_decode($s['detalle'], true) ?: null];
    // Conectados: máximo por hora. Una hora sin muestras no es cero: es que nadie preguntó por la lista ni reportó.
    $h = intdiv($t, 3600);
    $filas = [];
    foreach (pedir('SELECT hora, suma, veces, maximo FROM c17_horas WHERE hora > ?', [$h - 31 * 24])->fetchAll() as $q) $filas[(int) $q['hora']] = $q;
    $horas = $dias = [];
    for ($i = 23; $i >= 0; $i--) $horas[] = ['t' => date('H', ($h - $i) * 3600) . ' h', 'v' => isset($filas[$h - $i]) ? (int) $filas[$h - $i]['maximo'] : null, 'p' => isset($filas[$h - $i]) ? round($filas[$h - $i]['suma'] / $filas[$h - $i]['veces'], 1) : null];
    for ($i = 29; $i >= 0; $i--) $dias[date('Y-m-d', $t - $i * 86400)] = ['t' => date('d/m', $t - $i * 86400), 'v' => null, 'p' => null, 's' => 0, 'n' => 0];
    foreach ($filas as $k => $q) if (isset($dias[$d = date('Y-m-d', $k * 3600)])) { $x = &$dias[$d]; $x['v'] = max($x['v'] ?? 0, (int) $q['maximo']); $x['s'] += $q['suma']; $x['n'] += $q['veces']; $x['p'] = round($x['s'] / $x['n'], 1); unset($x); }
    $rep = [];
    $archivos = glob(datos('/reportes/*.json')) ?: [];
    usort($archivos, fn($a, $b) => filemtime($b) <=> filemtime($a));
    foreach (array_slice($archivos, 0, 6) as $f) if (is_array($r = json_decode((string) file_get_contents($f), true))) $rep[] = ['codigo' => basename($f, '.json'), 'texto' => mb_substr((string) ($r['texto'] ?? ''), 0, 160), 'tipo' => $r['tipo'] ?? '', 'estado' => $r['estado'] ?? 'nuevo', 'fecha' => (int) ($r['fecha'] ?? 0), 'version' => $r['version'] ?? ''];
    return ['ahora' => $t, 'vinculado' => strlen((string) (ajustes()['oficial'] ?? '')) >= 32, 'conectados' => $con = conectados(), 'abiertos' => max(abiertos(), array_sum($con)), 'oficiales' => $of, 'servidores' => servidores()['salas'], 'maximo' => SERVIDORES, 'minima' => minima(), 'salas' => $salas, 'horas' => $horas, 'dias' => array_values(array_map(fn($d) => ['t' => $d['t'], 'v' => $d['v'], 'p' => $d['p']], $dias)), 'reportes' => $rep, 'nuevos' => count(array_filter($rep, fn($r) => $r['estado'] === 'nuevo')),
        'entradas' => array_map(fn($e) => ['que' => $e['que'], 'red' => $e['red'], 'n' => (int) $e['n']], pedir('SELECT que, red, SUM(n) AS n FROM c17_entradas WHERE dia > ? GROUP BY que, red', [intdiv($t, 86400) - 7])->fetchAll()),
        'fallas' => array_map(fn($f) => ['ms' => (int) $f['ms'], 'fecha' => (int) $f['fecha'], 'propia' => (int) $f['propia']] + $f, pedir('SELECT fecha, que, red, equipo, version, nombre, sala, propia, texto, ms, pais FROM c17_fallas ORDER BY n DESC LIMIT 40')->fetchAll()),
        'nombres' => array_map(fn($x) => ['canon' => $x['canon'], 'nombre' => $x['nombre'], 'creado' => (int) $x['creado'], 'visto' => (int) $x['visto'], 'hasta' => (int) $x['hasta'], 'progreso' => (int) $x['progreso']], pedir('SELECT n.canon, n.nombre, n.creado, n.visto, n.hasta, (SELECT COUNT(*) FROM c17_progresos p WHERE p.llave = n.llave) AS progreso FROM c17_nombres n ORDER BY n.visto DESC LIMIT 500')->fetchAll()),
        'errores' => pedir('SELECT fecha, texto FROM c17_hechos ORDER BY n DESC LIMIT 8')->fetchAll(),
        'registro' => pedir('SELECT creada, hecha, texto FROM c17_ordenes ORDER BY n DESC LIMIT 14')->fetchAll(),
        'bloqueos' => array_map(fn($b) => ['marca' => trim($b['marca']), 'nombre' => $b['nombre'], 'hasta' => (int) $b['hasta']], pedir('SELECT marca, nombre, hasta FROM c17_bloqueos WHERE hasta > ? ORDER BY creada DESC LIMIT 60', [$t])->fetchAll())];
}
// Cada acción queda escrita. Las que van a una sala se cumplen cuando la sala contesta (en unos 3 segundos).
function orden(string $sala, string $tipo, string $dato, string $texto, bool $hecha = false): void {
    pedir('INSERT INTO c17_ordenes (sala, tipo, dato, creada, hecha, texto) VALUES (?, ?, ?, ?, ?, ?)', [$sala, $tipo, $dato, time(), $hecha ? time() : 0, mb_substr($texto, 0, 230)]);
}
// Lo que llega del formulario, en limpio. La lista de armas, piezas y vehículos sale de catalogo.json (la arma el juego).
function servidorLimpio(mixed $s): array {
    if (!is_array($s)) throw new DomainException('No se entendió la configuración.');
    $cat = json_decode((string) file_get_contents(__DIR__ . '/catalogo.json'), true);
    $de = fn(mixed $l, array $hay): array => array_values(array_filter($hay, fn($x) => is_array($l) && in_array($x, $l, true)));
    $nombre = nombreLimpio($s['nombre'] ?? '', 32);
    if (mb_strlen($nombre) < 3) throw new DomainException('Poné un nombre de 3 letras o más.');
    if (!is_string($s['mapa'] ?? null) || !isset(MAPAS[$s['mapa']])) throw new DomainException('Elegí un mapa.');
    $n = is_array($s['norma'] ?? null) ? $s['norma'] : [];
    $clases = $de($n['clases'] ?? null, array_keys($cat['clases']));
    if (count($clases) === count($cat['clases'])) throw new DomainException('Dejá permitida al menos una clase.');
    $todas = array_column($cat['armas'], 'id');
    $armas = $de($n['armas'] ?? null, $todas);
    if (!array_diff($cat['secundarias'], $armas)) throw new DomainException('Dejá permitida al menos una pistola.');
    $queda = false;
    foreach ($cat['clases'] as $i => $c) if (!in_array($i, $clases, true) && array_diff($c['armas'], $armas)) $queda = true;
    if (!$queda) throw new DomainException('A las clases permitidas no les queda ningún arma principal.');
    $piezas = [];
    foreach ($cat['piezas'] as $z) foreach ($z['opciones'] as $o) $piezas[] = $z['id'] . '.' . $o['id'];
    $tropas = entero($s['tropas'] ?? 0, 0, 16);
    if ($tropas === 1) $tropas = 2;
    return ['id' => is_string($s['id'] ?? null) && preg_match('/\A[a-z0-9]{2,12}\z/', $s['id']) ? $s['id'] : '', 'nombre' => $nombre, 'mapa' => $s['mapa'], 'modo' => $tropas === 0 ? 'personas' : (($s['modo'] ?? '') === 'juntos' ? 'juntos' : 'bandos'), 'tropas' => $tropas, 'nivel' => entero($s['nivel'] ?? 1, 0, 2), 'tope' => entero($s['tope'] ?? 32, 2, ($s['modo'] ?? '') === 'juntos' && $tropas ? 16 : 32),
        'vehiculos' => $de($s['vehiculos'] ?? null, array_column($cat['vehiculos'], 'id')),
        'norma' => ['vista' => in_array($n['vista'] ?? 0, [1, 3], true) ? $n['vista'] : 0, 'clases' => $clases, 'armas' => $armas, 'piezas' => $de($n['piezas'] ?? null, $piezas), 'granadas' => ($n['granadas'] ?? false) === true]];
}
function actuar(array $m): string {
    $txt = fn(string $k, int $n): string => is_string($m[$k] ?? null) ? trim(mb_substr(preg_replace('/[\p{C}<>]/u', '', $m[$k]) ?? '', 0, $n)) : '';
    $acto = $txt('acto', 20);
    $nombres = [];
    foreach (oficiales() as $o) foreach ($o['salas'] as $s) $nombres[$s['id']] = $s['nombre'];
    foreach (pedir('SELECT id, nombre FROM c17_salas WHERE visto >= ?', [time() - VIVA])->fetchAll() as $s) $nombres[trim($s['id'])] = $s['nombre'];
    if ($acto === 'aviso') {
        $t = $txt('texto', 140);
        if ($t === '') throw new DomainException('Escribí el anuncio.');
        if (!$nombres) throw new DomainException('No hay ninguna sala abierta para avisar.');
        foreach ($nombres as $id => $n) orden((string) $id, 'aviso', $t, "Anuncio en «{$n}»: $t");
        return 'Anuncio mandado a ' . count($nombres) . (count($nombres) === 1 ? ' sala.' : ' salas.');
    }
    if ($acto === 'minima') {
        $n = $m['n'] ?? null;
        if (!is_int($n) || $n < 0 || $n > 99999) throw new DomainException('Escribí el número de versión, por ejemplo 135.');
        // Pedir una versión que todavía no salió dejaría a todos afuera.
        $hay = max([0, ...array_map(fn($o) => (int) substr(strrchr('.' . $o['version'], '.'), 1), oficiales(86400))]);
        if ($hay && $n > $hay) throw new DomainException("La {$n} todavía no salió: la última es la {$hay}.");
        guardarMinima($n);
        orden('', 'minima', '', $n ? "Pediste la versión {$n} o más nueva para jugar por internet" : 'Dejaste jugar por internet con cualquier versión', true);
        return $n ? "Desde ahora hace falta la versión {$n}." : 'Ya no se exige ninguna versión.';
    }
    if ($acto === 'guardar') {
        $s = servidorLimpio($m['servidor'] ?? null);
        $lista = servidores()['salas'];
        $i = $s['id'] === '' ? false : array_search($s['id'], array_column($lista, 'id'), true);
        if ($s['id'] !== '' && $i === false) throw new DomainException('Ese servidor ya no existe.');
        if ($i === false) {
            if (count($lista) >= SERVIDORES) throw new DomainException('El VPS aguanta ' . SERVIDORES . ' servidores a la vez. Eliminá uno para crear otro.');
            do $s['id'] = 's' . substr(azar(6), 0, 6); while (in_array($s['id'], array_column($lista, 'id'), true));
            $lista[] = $s;
        } else $lista[$i] = $s;
        guardarServidores($lista);
        orden('', 'guardar', '', ($i === false ? 'Creaste el servidor' : 'Configuraste') . " «{$s['nombre']}»", true);
        return $i === false ? "«{$s['nombre']}» abre en unos segundos." : "«{$s['nombre']}» se reinicia con lo nuevo.";
    }
    if ($acto === 'eliminar') {
        $id = $txt('id', 12);
        $lista = servidores()['salas'];
        $i = array_search($id, array_column($lista, 'id'), true);
        if ($i === false) throw new DomainException('Ese servidor ya no existe.');
        $n = $lista[$i]['nombre'];
        array_splice($lista, $i, 1);
        guardarServidores($lista);
        orden('', 'eliminar', '', "Eliminaste el servidor «{$n}»", true);
        return "«{$n}» se cierra.";
    }
    if ($acto === 'desbloquear') {
        $x = $txt('quien', 24);
        $n = pedir('SELECT nombre FROM c17_bloqueos WHERE marca = ?', [$x])->fetchColumn();
        if ($n === false) throw new DomainException('Ese bloqueo ya no está.');
        pedir('DELETE FROM c17_bloqueos WHERE marca = ?', [$x]);
        orden('', 'desbloquear', $x, "Desbloqueaste a {$n}", true);
        return "{$n} puede volver a entrar.";
    }
    if ($acto === 'soltar') {
        $x = $txt('canon', 40);
        $n = pedir('SELECT nombre FROM c17_nombres WHERE canon = ?', [$x])->fetchColumn();
        if ($n === false) throw new DomainException('Ese nombre ya estaba libre.');
        pedir('DELETE FROM c17_nombres WHERE canon = ?', [$x]);
        orden('', 'soltar', '', "Liberaste el nombre «{$n}»", true);
        return "«{$n}» quedó libre: lo puede elegir cualquiera.";
    }
    $sala = $txt('sala', 24);
    if (!isset($nombres[$sala])) throw new DomainException('Esa sala ya no está abierta.');
    $de = $nombres[$sala];
    $oficial = str_starts_with($sala, 'of-');
    if ($acto === 'cerrar' || $acto === 'reiniciar' || ($acto === 'abrir' && $oficial)) {
        orden($sala, $acto, '', ['cerrar' => 'Cerraste', 'reiniciar' => 'Reiniciaste la partida de', 'abrir' => 'Volviste a abrir'][$acto] . " «{$de}»");
        return 'Orden mandada.';
    }
    if ($acto === 'expulsar' || $acto === 'bloquear') {
        $quien = $txt('quien', 24);
        $n = nombreLimpio($m['nombre'] ?? '') ?: 'Jugador';
        $dueno = $quien === '' && !$oficial; // el que aloja la sala
        if ($quien === '' && $oficial) throw new DomainException('Ese jugador ya se fue.');
        if ($acto === 'bloquear') {
            $marca = $oficial ? (preg_match('/\A[a-f0-9]{24}\z/', $quien) ? $quien : '') : trim((string) ($dueno ? pedir('SELECT marca FROM c17_salas WHERE id = ?', [$sala]) : pedir('SELECT marca FROM c17_visitas WHERE id = ? AND sala = ?', [$quien, $sala]))->fetchColumn());
            if ($marca === '') throw new DomainException('Ese juego no manda su marca: se lo puede expulsar, pero no bloquear.');
            $dias = is_int($m['dias'] ?? null) ? max(1, min(365, $m['dias'])) : 7;
            pedir('DELETE FROM c17_bloqueos WHERE marca = ?', [$marca]);
            pedir('INSERT INTO c17_bloqueos (marca, nombre, creada, hasta) VALUES (?, ?, ?, ?)', [$marca, $n, time(), time() + $dias * 86400]);
        }
        $que = $acto === 'bloquear' ? "Bloqueaste por $dias " . ($dias === 1 ? 'día' : 'días') . ' a' : 'Expulsaste a';
        orden($sala, $dueno ? 'cerrar' : 'expulsar', $quien, "$que {$n}, en «{$de}»");
        return $dueno ? 'Es el anfitrión: su sala se cierra.' : 'Orden mandada.';
    }
    throw new DomainException('Acción desconocida.');
}
