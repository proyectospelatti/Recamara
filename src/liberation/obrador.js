// Las obras de Liberation en la pantalla: dibujo por etapas, martillo, menú de los talleres y del arsenal, avisos e íconos.
// main.js lo crea solo en el istmo y lo llama una vez por cuadro. Las reglas están en obras.js.
import * as T from 'three';
import { points, lotes, obras as piezas } from '../map.js';
import { ROLES } from '../shared.js';
import { materialLib, sombraCalada, moldeEnObra, cortarObra, LoteLib } from '../props-liberation-mallas.js';
import { bandGeometry, setBand, CRUCE } from '../fundido.js';
import { PROPS } from '../props-liberation.js';
import { OBRAS, PEDIDOS, ARSENAL, PESADO, lugar, enMundo } from './lotes.js';
import { OBRA, inicial, etapa, parte, plantar, trabajo, lista, obraEn, noSePuede, noHayArsenal, cupo } from './obras.js';
import { COSTO_ARMA, COSTO_PIEZA, costoEquipo } from './costos.js';
import { SUPPLY } from './suministros.js';
import { zoneOf } from '../armory-data.js';
const { min, max, abs, sin, cos, PI, hypot } = Math;
const $ = (id) => document.getElementById(id);
const GOLPE = 0.62; // segundos por martillazo

export function makeObrador({ scene, ctl, touch, audio, note, toast, send, loadout, arsenal }) {
  // ---------- Dibujo ----------
  // Cada pieza lleva sus tres niveles, que se cruzan punto por punto con la distancia igual que el resto de los objetos.
  const fichas = lotes.map(() => ({ seen: '', piezas: new Map(), key: '' }));
  let reach = touch ? 0.62 : 1;
  const marcas = new LoteLib(scene, piezas.map((o) => o.marca), { alcance: reach, sombras: 0 });
  const quieta = new Map(); // lote -> copia de su marca
  {
    const n = new Map();
    for (const { marca } of piezas) {
      const i = n.get(marca.k) || 0;
      n.set(marca.k, i + 1);
      const c = marcas.tipos.find((t) => t.k === marca.k).copias[i];
      quieta.set(marca.obra, { c, m: c.m });
    }
  }
  const NADA = new T.Matrix4().makeScale(0, 0, 0).setPosition(0, -90, 0);
  function pieza(f, it) {
    if (f.piezas.has(it.k)) return f.piezas.get(it.k);
    const m = new T.Matrix4().compose(new T.Vector3(it.x, it.y, it.z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), it.giro), new T.Vector3(1, 1, 1)),
      p = {
        it,
        on: false,
        step: -1,
        mallas: [0, 1, 2].map((nivel) => {
          const obra = moldeEnObra(it.k, nivel),
            geo = bandGeometry(obra);
          geo.userData = obra.userData;
          geo.boundingSphere = obra.boundingSphere;
          const q = new T.InstancedMesh(geo, materialLib(), 1);
          q.setMatrixAt(0, m);
          q.setColorAt(0, new T.Color(0xffffff));
          q.castShadow = nivel < (touch ? 1 : 2);
          q.receiveShadow = true;
          if (geo.groups.some((g) => g.materialIndex === 1)) q.customDepthMaterial = sombraCalada();
          q.visible = false;
          scene.add(q);
          return q;
        }),
      };
    f.piezas.set(it.k, p);
    return p;
  }
  const L = [0, 0, 0];
  function mostrar(f, it, t, cam) {
    const p = pieza(f, it),
      far = hypot(it.x - cam.x, it.z - cam.z);
    p.on = true;
    PROPS[it.k].lod.forEach((d, i) => (L[i] = d * reach));
    p.mallas.forEach((q, v) => {
      q.visible = far < L[v] + 14 && (!v || far > L[v - 1] * (1 - CRUCE) - 14);
      if (q.visible && p.reach !== reach) setBand(q, v ? L[v - 1] : 0, L[v]);
    });
    if (p.mallas.every((q, v) => q.visible === false || q.geometry.attributes.tramo.getW(0) > 0)) p.reach = undefined;
    const n = Math.round(t * 400);
    if (n === p.step) return false;
    p.step = n;
    let grew = false;
    for (const q of p.mallas) {
      const s = cortarObra(q.geometry, t);
      if (q.userData.paso !== undefined && s !== q.userData.paso) grew = true;
      q.userData.paso = s;
    }
    return grew;
  }
  // ---------- Vehículo en la fosa: burros debajo del chasis mientras lo arman ----------
  const burro = new T.Mesh(new T.CylinderGeometry(0.03, 0.15, 1, 12), new T.MeshStandardMaterial({ color: 0x8a3a2c, roughness: 0.7, metalness: 0.3 })),
    burros = new T.InstancedMesh(burro.geometry, burro.material, 32);
  burros.count = 0;
  burros.frustumCulled = false;
  burros.castShadow = true;
  scene.add(burros);
  const alza = (job) => 0.3 * min(1, max(0, job.left - 0.3) / 1.6);
  // ---------- Martillos ----------
  const cabo = new T.MeshStandardMaterial({ color: 0x9a7448, roughness: 0.75 }),
    fierro = new T.MeshStandardMaterial({ color: 0x4d4f4e, roughness: 0.42, metalness: 0.75 });
  function martillo() {
    const g = new T.Group(),
      mango = new T.Mesh(new T.LatheGeometry([[0, -0.1], [0.016, -0.1], [0.019, -0.07], [0.015, 0], [0.0125, 0.12], [0.012, 0.21], [0, 0.21]].map(([r, y]) => new T.Vector2(r, y)), 10), cabo),
      cabeza = new T.Mesh(new T.LatheGeometry([[0, -0.062], [0.015, -0.062], [0.017, -0.055], [0.017, -0.038], [0.011, -0.03], [0.0125, 0.012], [0, 0.014]].map(([r, y]) => new T.Vector2(r, y)), 12), fierro),
      unas = new T.TubeGeometry(new T.CatmullRomCurve3([[0, 0, 0], [0, 0.004, 0.03], [0, -0.008, 0.055], [0, -0.032, 0.074]].map((v) => new T.Vector3(...v))), 8, 0.0075, 6);
    cabeza.rotation.x = PI / 2;
    cabeza.position.y = 0.2;
    g.add(mango, cabeza);
    for (const s of [-1, 1]) {
      const u = new T.Mesh(unas, fierro);
      u.position.set(s * 0.008, 0.2, 0.006);
      u.rotation.z = s * 0.16;
      g.add(u);
    }
    g.traverse((o) => (o.castShadow = true));
    return g;
  }
  const pool = [];
  let usados = 0;
  const herramienta = () => {
    if (usados === pool.length) pool.push(martillo()), scene.add(pool.at(-1));
    const g = pool[usados++];
    g.visible = true;
    return g;
  };
  // Curva del golpe: sube despacio, baja de golpe y rebota apenas. 0 arriba, 1 pegando.
  const curva = (u) => (u < 0.55 ? 1 - (u / 0.55) ** 0.7 * (2 - (u / 0.55) ** 0.7) : u < 0.72 ? ((u - 0.55) / 0.17) ** 2.2 : 1 - 0.12 * sin(((u - 0.72) / 0.28) * PI));
  const Q = new T.Quaternion(),
    E = new T.Euler(),
    P = new T.Vector3(),
    M = new T.Matrix4(),
    ONE = new T.Vector3(1, 1, 1);
  const sonado = new Map();
  function suena(id, t, pos, stage) {
    const n = Math.floor(t / GOLPE + 0.28);
    if (sonado.get(id) === n) return;
    sonado.set(id, n);
    audio.impact(stage === 1 ? 'metal' : 'wood', pos);
  }
  // Manos del que martilla visto de afuera (para grab del soldado). Devuelve null si no está trabajando.
  function manos(p, x, y, z, yaw, t) {
    if (!p.build) return null;
    const i = obraEn(x, z, OBRA.reach + 1),
      tt = t + (p.id % 7) * 0.09,
      k = curva((tt / GOLPE) % 1),
      fx = -sin(yaw),
      fz = -cos(yaw),
      rx = cos(yaw),
      rz = -sin(yaw),
      at = (r, f, h) => ({ x: x + rx * r + fx * f, y: y + h, z: z + rz * r + fz * f, w: 1 }),
      R = at(0.17, 0.34 + 0.14 * k, 1.42 - 0.44 * k),
      g = herramienta();
    g.position.set(R.x, R.y, R.z);
    g.quaternion.setFromEuler(E.set(-0.2 - 1.25 * k, yaw, 0, 'YXZ'));
    suena(p.id, tt, { x: R.x, y: R.y, z: R.z }, i < 0 ? 0 : etapa(estado[i]?.progress || 0));
    return { k: 1, L: at(-0.13, 0.47, 0.93 + 0.012 * k), R };
  }
  // Lo mismo en primera persona: puntos delante de la cámara.
  function manosPropias(cam, t) {
    const k = curva((t / GOLPE) % 1),
      at = (a, b, c) => (P.set(a, b, c).applyMatrix4(cam.matrixWorld), { x: P.x, y: P.y, z: P.z, w: 1 }),
      R = at(0.19 - 0.05 * k, -0.1 - 0.15 * k, -0.5 - 0.06 * k),
      g = herramienta();
    g.position.set(R.x, R.y, R.z);
    g.quaternion.copy(cam.quaternion).multiply(Q.setFromEuler(E.set(0.35 - 1.5 * k, 0.2, 0.12)));
    suena(-1, t, null, cerca < 0 ? 0 : etapa(estado[cerca]?.progress || 0));
    return { L: at(-0.13, -0.27 + 0.006 * k, -0.5), R };
  }

  // ---------- Interfaz ----------
  const btn = $('obraBtn'),
    card = $('obraCard'),
    menu = $('obraMenu');
  let estado = lotes.map(inicial),
    cerca = -1, // obra para trabajar
    pide = -1, // taller o arsenal para usar
    abierto = -1,
    menuKey = '',
    me = null,
    state = null,
    modo = -1; // armería abierta desde este arsenal
  const txt = (el, s) => el.textContent !== s && (el.textContent = s);
  const nombre = (i) => OBRAS[lotes[i].kind].name;
  const sitio = (i) => (lotes[i].base === undefined ? points[lotes[i].point].name.toUpperCase() : 'BASE');
  const pideArsenal = () => costoEquipo({ ...loadout() }, arsenal.puesto()) + (loadout().role !== arsenal.puesto().role ? OBRA.role : 0);
  function entradas(i) {
    const l = lotes[i],
      pt = lugar(state, l);
    if (l.kind === ARSENAL) {
      const why = noHayArsenal(state, me.team, i),
        full = me.grenades >= ROLES[me.role || 0].grenades;
      return [
        { name: 'ARMERÍA', nota: 'cambiar arma, miras y accesorios', off: why, go: () => abrirArmeria(i) },
        { name: 'GRANADA', nota: me.grenades + ' de ' + ROLES[me.role || 0].grenades, cost: OBRA.nade, off: why || (full ? 'YA LLEVÁS TODAS' : pt.supply < OBRA.nade ? 'FALTAN SUMINISTROS' : null), go: () => send({ t: 'arsenal', nade: true }) },
      ];
    }
    return PEDIDOS.flatMap((q, k) => {
      if (q.obra !== l.kind) return [];
      const { used } = cupo(state.vehicles, me.team, k);
      return [{ name: q.name, nota: q.nota, cost: q.cost, extra: q.time + ' s  ·  ' + used + '/' + q.max, off: noSePuede(state, me.team, i, k), go: () => send({ t: 'pedido', i, k }) }];
    });
  }
  function cerrar() {
    abierto = -1;
    menuKey = '';
    menu.hidden = true;
    ctl.menu = null;
  }
  function abrir(i) {
    if (abierto === i) return cerrar();
    abierto = i;
    menuKey = '';
    menu.hidden = false;
    audio.uiOpen?.();
    pintarMenu();
  }
  function abrirArmeria(i) {
    cerrar();
    modo = i;
    arsenal.abrir();
  }
  function pintarMenu() {
    const i = abierto,
      list = entradas(i),
      pt = lugar(state, lotes[i]),
      job = estado[i].job,
      key = [i, Math.floor(pt.supply), job ? Math.ceil(job.left) : '', ...list.map((o) => o.off + o.nota + o.extra)].join('|');
    ctl.menu = (n) => {
      const o = entradas(i)[n];
      if (!o) return;
      if (o.off) return audio.empty(0), note(o.off);
      audio.uiClick?.();
      o.go();
    };
    if (key === menuKey) return;
    menuKey = key;
    menu.innerHTML =
      '<header><b>' + nombre(i) + '</b><span>' + sitio(i) + '</span><em>■ ' + Math.floor(pt.supply) + '</em></header>' +
      list
        .map((o, n) => '<button type="button" data-n="' + n + '"' + (o.off ? ' class="off"' : '') + '>' + (touch ? '' : '<kbd>' + (n + 1) + '</kbd>') + '<span><b>' + o.name + '</b><small>' + (o.off || o.nota) + '</small></span><i>' + (o.cost ? '■ ' + o.cost : 'ABRIR') + (o.extra ? '<small>' + o.extra + '</small>' : '') + '</i></button>')
        .join('') +
      (job ? '<footer><span>ARMANDO ' + PEDIDOS[job.k].name + '</span><b>' + Math.ceil(job.left) + ' s</b><u style="--w:' + (1 - job.left / PEDIDOS[job.k].time).toFixed(3) + '"></u></footer>' : '') +
      '<p>' + (touch ? 'TOCÁ AFUERA PARA CERRAR' : 'H PARA CERRAR') + '</p>';
  }
  menu.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    const b = e.target.closest('button');
    if (b) ctl.menu?.(+b.dataset.n);
  });
  // Tecla H o botón: con obra por hacer se mantiene apretado; con una lista, abre su menú.
  ctl.obra = () => {
    if (abierto >= 0) return cerrar();
    if (cerca >= 0 && trabajo(estado[cerca]) === 'construir') return;
    if (pide >= 0) abrir(pide);
  };
  function interfaz() {
    const live = me && me.hp > 0 && me.vehicle < 0 && !(me.trip > 0) && !(me.ko > 0) && !me.drag && state.phase === 'playing',
      mio = (l) => lugar(state, l).owner === me.team;
    cerca = live ? obraEn(me.x, me.z, OBRA.reach, false, (l) => mio(l) && trabajo(estado[l.i])) : -1;
    pide = live ? obraEn(me.x, me.z, OBRA.menu, true, (l) => mio(l) && lista(estado[l.i])) : -1;
    if (abierto >= 0 && (pide !== abierto || !live)) cerrar();
    if (modo >= 0 && (!live || pide !== modo) && arsenal.abierta()) (modo = -1), arsenal.cerrar(), note('EL ARSENAL YA NO ESTÁ DISPONIBLE');
    ctl.canBuild = cerca >= 0;
    const ver = cerca >= 0 ? cerca : pide,
      i = ver >= 0 ? ver : live ? obraEn(me.x, me.z, 7, false, (l) => estado[l.i].progress > 0) : -1;
    btn.hidden = ver < 0 || abierto >= 0;
    if (ver >= 0) {
      const task = cerca >= 0 ? trabajo(estado[cerca]) : null,
        o = OBRAS[lotes[ver].kind];
      txt(btn.lastElementChild, (touch ? '' : task ? 'MANTENÉ H  ·  ' : 'H  ·  ') + (task === 'construir' ? 'CONSTRUIR' : task ? 'REPARAR' : lotes[ver].kind === ARSENAL ? 'USAR ARSENAL' : 'PEDIR VEHÍCULO'));
      btn.classList.toggle('busy', !!me.build);
      btn.style.setProperty('--r', task ? (task === 'construir' ? estado[ver].progress : estado[ver].life).toFixed(3) : 0);
      void o;
    }
    card.hidden = i < 0 || abierto >= 0;
    if (i < 0) return;
    const ob = estado[i],
      l = lotes[i],
      o = OBRAS[l.kind],
      pt = lugar(state, l),
      done = lista(ob);
    txt(card.children[0], o.name);
    txt(card.children[1], '■ ' + Math.floor(pt.supply));
    card.children[2].style.setProperty('--w', (done ? ob.life : ob.progress).toFixed(3));
    card.classList.toggle('hurt', done && ob.life < 0.6);
    txt(
      card.children[3],
      !mio(l)
        ? 'OBRA ENEMIGA  ·  VOLALA CON EXPLOSIVOS'
        : done
          ? ob.job
            ? 'ARMANDO ' + PEDIDOS[ob.job.k].name + '  ·  ' + Math.ceil(ob.job.left) + ' s'
            : ob.life < 1
              ? 'DAÑADO  ·  ' + Math.round(ob.life * 100) + '%'
              : 'LISTO PARA USAR'
          : (ob.progress ? Math.floor(ob.progress * 100) + '%  ·  FALTAN ■ ' : 'CUESTA ■ ') + Math.ceil(o.cost * (1 - ob.progress)) + (pt.supply < 1 ? '  ·  SIN SUMINISTROS' : ''),
    );
  }

  // ---------- Avisos del servidor ----------
  function evento(m) {
    const quien = (id) => state?.players.find((q) => q.id === id)?.name || 'Un compañero';
    if (m.kind === 'obra') {
      const o = m.i >= 0 && nombre(m.i),
        mio = me && m.team === me.team;
      if (m.what === 'frenada') note(m.why);
      else if (m.what === 'empieza') m.id !== me?.id && toast('⚒  OBRA EN ' + sitio(m.i) + '  ·  ' + o, 'ammo');
      else if (m.what === 'lista') mio ? (toast('⚒  ' + o + ' LISTO EN ' + sitio(m.i), 'rev'), audio.beep()) : m.by && toast('EL RIVAL TERMINÓ UN ' + o + ' EN ' + sitio(m.i), 'spot');
      else if (m.what === 'ataque') note('ATACAN EL ' + o + '  ·  ' + sitio(m.i)), audio.beep(false);
      else if (m.what === 'destruida') toast((m.foe ? (mio ? 'DESTRUIMOS EL ' : 'PERDIMOS EL ') : 'VOLARON EL ') + o + '  ·  ' + sitio(m.i), mio ? 'rev' : 'spot');
      return true;
    }
    if (m.kind === 'pedido') {
      const q = PEDIDOS[m.k];
      if (m.what === 'no') note(m.why), audio.empty(0);
      else if (m.what === 'ok') m.id === me?.id ? (toast('PEDIDO: ' + q.name + '  ·  ' + q.time + ' s', 'ammo'), audio.attach(true)) : toast(quien(m.id) + ' PIDIÓ ' + q.name, 'ammo');
      else if (m.what === 'listo' && (m.id === me?.id || pide === m.i)) toast(q.name + ' LISTO  ·  ' + sitio(m.i), 'rev'), audio.beep();
      return true;
    }
    if (m.kind === 'arsenal') {
      if (!m.ok) note(m.why), m.basic || audio.empty(0);
      else audio.attach(true), toast(m.nade ? 'GRANADA  ·  ■ ' + m.cost : 'EQUIPO CAMBIADO' + (m.cost ? '  ·  ■ ' + m.cost : ''), 'ammo');
      return true;
    }
    if (m.kind === 'merit') {
      const t = { construir: 'CONSTRUISTE', reparar: 'REPARASTE', abastecer: 'ABASTECISTE', 'obra-destruida': 'DESTRUISTE UNA OBRA', capturar: 'CAPTURASTE' }[m.what];
      if (t) toast(t + '  +' + m.value, 'rev');
      return true;
    }
    return false;
  }

  // ---------- Una vez por cuadro ----------
  let vuelta = 0;
  return {
    evento,
    manos,
    manosPropias,
    // Antes de dibujar las manos: los martillos de este cuadro se cuentan de nuevo.
    empezar: () => void (usados = 0),
    terminar() {
      for (let i = usados; i < pool.length; i++) pool[i].visible = false;
    },
    olvidar() {
      for (const f of fichas) f.key = '';
      estado = lotes.map(inicial);
      lotes.forEach((l) => plantar(l.i, estado[l.i]));
      cerrar();
      modo = -1;
    },
    get estado() {
      return estado;
    },
    nivel(k) {
      reach = k;
      marcas.alcance = k;
      marcas.ultima.x = 1e9;
    },
    update(s, yo, cam, t, dt, fx, vehicles) {
      if (!s.obras) return;
      state = s;
      me = yo;
      estado = s.obras;
      const c = cam.position;
      let n = 0,
        moved = false;
      vuelta++;
      lotes.forEach((l) => {
        const ob = estado[l.i],
          f = fichas[l.i],
          it = piezas[l.i],
          far = hypot(l.x - c.x, l.z - c.z),
          e = etapa(ob.progress),
          key = e + '|' + (ob.ruin > 0 && !ob.progress) + '|' + (ob.progress > 0);
        if (key !== f.key) {
          f.key = key;
          plantar(l.i, ob);
          const q = quieta.get(l.i);
          q.c.m = ob.progress || ob.ruin ? NADA : q.m;
          moved = true;
        }
        for (const p of f.piezas.values()) p.on = false;
        if (far < 900) {
          let grew = false;
          if (ob.progress) for (let k = 0; k < 3; k++) if (!k || e >= k) grew = mostrar(f, it.partes[k], parte(ob.progress, k), c) || grew;
          if (e > 0 && e < 3) mostrar(f, it.andamio, 1, c);
          if (ob.ruin && !ob.progress) mostrar(f, it.ruina, 1, c);
          if (grew && far < 60 && !(f.dust > t)) {
            f.dust = t + 0.25;
            const [x, z] = enMundo(l, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 7);
            fx.polvo?.({ x, y: l.y + 0.2, z });
          }
        }
        for (const p of f.piezas.values()) if (!p.on) for (const q of p.mallas) q.visible = false;
        // El vehículo que se está armando va levantado sobre cuatro burros, con ruido de herramientas.
        if (ob.job) {
          const v = s.vehicles[ob.job.v],
            obj = vehicles[ob.job.v],
            up = alza(ob.job);
          if (v && obj?.visible) {
            obj.position.y += up;
            if (up > 0.05 && n < 28)
              for (const [a, b] of [[-0.6, -1.2], [0.6, -1.2], [-0.6, 1.2], [0.6, 1.2]]) {
                const w = l.kind === PESADO ? 1.7 : 1,
                  [x, z] = enMundo(l, a * w, b * w);
                const h = up + (l.kind === PESADO ? 0.42 : 0.36);
                P.set(v.x + x - l.x, l.y + 0.06 + h * 0.5, v.z + z - l.z);
                burros.setMatrixAt(n++, M.compose(P, Q.identity(), ONE.set(1, h, 1)));
              }
            ONE.set(1, 1, 1);
            if (far < 45 && t > (f.clank || 0)) {
              f.clank = t + 0.35 + Math.random() * 1.1;
              audio.impact('metal', { x: v.x + (Math.random() - 0.5) * 2, y: v.y + 0.7, z: v.z + (Math.random() - 0.5) * 3 });
            }
          }
        }
      });
      burros.count = n;
      burros.visible = n > 0;
      if (n) burros.instanceMatrix.needsUpdate = true;
      marcas.actualizar(c, moved);
      if (vuelta % 4 === 0 || abierto >= 0) interfaz();
      if (abierto >= 0) pintarMenu();
      void dt;
    },
    // ---------- Armería con precios ----------
    // Mientras está abierta desde un arsenal: cada arma y pieza muestra lo que cuesta ponérsela.
    precio(o) {
      if (lotes[modo]?.base !== undefined) return 0;
      if (o.type === 'gun') return COSTO_ARMA[o.gun] || 0;
      return COSTO_PIEZA[o.zone]?.cost[zoneOf(o.zone).options.findIndex((q) => q.key === o.option)] || 0;
    },
    get enArsenal() {
      return modo >= 0;
    },
    total: pideArsenal,
    notaArsenal() {
      const n = pideArsenal(),
        have = state && lotes[modo] ? Math.floor(lugar(state, lotes[modo]).supply) : 0;
      if (lotes[modo]?.base !== undefined) return 'EN LA BASE EL EQUIPO NO SE COBRA';
      return n > have ? 'CUESTA ■ ' + n + '  ·  EL SECTOR TIENE ■ ' + have : n ? 'CONFIRMAR CUESTA ■ ' + n + ' DE ■ ' + have : 'LO QUE LLEVÁS PUESTO NO SE PAGA';
    },
    // Al cerrar la armería: confirma y paga, o deja todo como estaba.
    salirArsenal(confirma) {
      if (modo < 0) return false;
      modo = -1;
      if (confirma) send({ t: 'arsenal', ...arsenal.pedido() });
      return true;
    },
    costoReaparecer: () => SUPPLY.spawn + costoEquipo(loadout()),
  };
}
// Ícono de cada obra para el mapa y el radar, centrado en (0, 0), de unos 14 de lado.
export function iconoObra(x, kind, color, ob) {
  x.save();
  x.lineJoin = x.lineCap = 'round';
  x.fillStyle = '#10171ae0';
  x.beginPath();
  x.arc(0, 0, 9.5, 0, 6.2832);
  x.fill();
  x.lineWidth = 1.6;
  x.strokeStyle = color;
  x.globalAlpha = ob.progress < 1 ? 0.55 : 1;
  x.beginPath();
  if (kind === 0) x.moveTo(-5.5, 4.5), x.lineTo(-5.5, 0), x.bezierCurveTo(-5.5, -7, 5.5, -7, 5.5, 0), x.lineTo(5.5, 4.5), x.moveTo(-2.5, 4.5), x.lineTo(-2.5, 1.5), x.lineTo(2.5, 1.5), x.lineTo(2.5, 4.5);
  else if (kind === 1) x.moveTo(-6, 5), x.lineTo(-4, -4.5), x.lineTo(4, -4.5), x.lineTo(6, 5), x.moveTo(0, -4.5), x.lineTo(0, -0.5), x.moveTo(-2, 1), x.bezierCurveTo(-2, 3.8, 2.2, 3.8, 2, 0.8);
  else x.moveTo(-6, 2.5), x.lineTo(-1.5, 0.5), x.lineTo(6.5, -2.5), x.moveTo(-1.5, 0.5), x.lineTo(-0.6, 4), x.moveTo(1, -0.4), x.lineTo(0.2, -3.6), x.lineTo(3, -4.4);
  x.stroke();
  x.globalAlpha = 1;
  // Aro: lo que lleva hecho, o la vida que le queda.
  const k = ob.progress < 1 ? ob.progress : ob.life;
  if (k < 0.995) {
    x.strokeStyle = ob.progress < 1 ? '#ffd98a' : '#ff7a55';
    x.lineWidth = 1.8;
    x.beginPath();
    x.arc(0, 0, 9.5, -1.5708, -1.5708 + k * 6.2832);
    x.stroke();
  }
  x.restore();
}
