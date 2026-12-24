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
    return ['ahora' => $t, 'vinculado' => strlen((string) (ajustes()['oficial'] ?? '')) >= 32, 'conectados' => conectados(), 'oficiales' => $of, 'salas' => $salas, 'horas' => $horas, 'dias' => array_values(array_map(fn($d) => ['t' => $d['t'], 'v' => $d['v'], 'p' => $d['p']], $dias)), 'reportes' => $rep, 'nuevos' => count(array_filter($rep, fn($r) => $r['estado'] === 'nuevo')),
        'errores' => pedir('SELECT fecha, texto FROM c17_hechos ORDER BY n DESC LIMIT 8')->fetchAll(),
        'registro' => pedir('SELECT creada, hecha, texto FROM c17_ordenes ORDER BY n DESC LIMIT 14')->fetchAll(),
        'bloqueos' => array_map(fn($b) => ['marca' => trim($b['marca']), 'nombre' => $b['nombre'], 'hasta' => (int) $b['hasta']], pedir('SELECT marca, nombre, hasta FROM c17_bloqueos WHERE hasta > ? ORDER BY creada DESC LIMIT 60', [$t])->fetchAll())];
}
// Cada acción queda escrita. Las que van a una sala se cumplen cuando la sala contesta (en unos 3 segundos).
function orden(string $sala, string $tipo, string $dato, string $texto, bool $hecha = false): void {
    pedir('INSERT INTO c17_ordenes (sala, tipo, dato, creada, hecha, texto) VALUES (?, ?, ?, ?, ?, ?)', [$sala, $tipo, $dato, time(), $hecha ? time() : 0, mb_substr($texto, 0, 230)]);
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
    if ($acto === 'desbloquear') {
        $x = $txt('quien', 24);
        $n = pedir('SELECT nombre FROM c17_bloqueos WHERE marca = ?', [$x])->fetchColumn();
        if ($n === false) throw new DomainException('Ese bloqueo ya no está.');
        pedir('DELETE FROM c17_bloqueos WHERE marca = ?', [$x]);
        orden('', 'desbloquear', $x, "Desbloqueaste a {$n}", true);
        return "{$n} puede volver a entrar.";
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
