// Liberation: al caer se abre el mapa entero y ahí se toca dónde volver, la base o un sector propio con suministros.
// Mientras el mapa está abierto el servidor espera la orden (hold); al tocar DESPLEGAR sale apenas se cumple la espera.
import { MEDIC, zoneRadius } from './shared.js';
import { SUPPLY } from './liberation/suministros.js';
import { points, bases, bounds, LETTERS, lotes } from './map.js';
import { OBRAS } from './liberation/lotes.js';

const TINT = ['#84d5fa', '#ff9e71'],
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  touch = matchMedia('(pointer: coarse)').matches;
const CSS = `
#volver{position:absolute;inset:0;z-index:19;display:grid;grid-template-columns:auto minmax(0,24rem);grid-template-rows:minmax(0,1fr);justify-content:center;gap:clamp(.8rem,2vw,2rem);
 padding:max(.7rem,env(safe-area-inset-top)) max(1rem,env(safe-area-inset-right)) max(.7rem,env(safe-area-inset-bottom)) max(1rem,env(safe-area-inset-left));
 background:radial-gradient(ellipse at 32% 50%,#0d1615ee,#060a0afa 75%);color:#eef0e4;font-family:Barlow,sans-serif;--gold:#ffd98a;animation:vvVe .28s both}
#volver[hidden]{display:none}
@keyframes vvVe{from{opacity:0}}
#volver .vvMapa{position:relative;height:min(100%,60vw);aspect-ratio:1;align-self:center;animation:vvEntra .45s cubic-bezier(.2,.9,.25,1) both}
@keyframes vvEntra{from{opacity:0;transform:scale(1.06)}}
#volver canvas{position:absolute;inset:0;width:100%;height:100%;display:block;border:1px solid #ffffff26}
#volver .vvMapa:after{content:'';position:absolute;inset:0;pointer-events:none;background:linear-gradient(#ffd98a00,#ffd98a14 96%,#ffd98a66);height:22%;animation:vvBarre 1.1s .1s ease-out both}
@keyframes vvBarre{from{transform:translateY(-100%)}to{transform:translateY(460%);opacity:0}}
#volver .pin{position:absolute;width:2.9rem;height:2.9rem;margin:-1.45rem 0 0 -1.45rem;padding:0;border:0;background:none;color:#10171a;cursor:pointer;touch-action:manipulation;animation:vvPin .4s calc(.12s + var(--i)*.03s) cubic-bezier(.2,1.5,.4,1) both}
@keyframes vvPin{from{opacity:0;transform:translateY(-.8rem) scale(.5)}}
#volver .pin i{position:absolute;left:50%;top:50%;width:1.25rem;height:1.25rem;margin:-.625rem;transform:rotate(45deg);background:var(--c);border:2px solid #10171a;box-shadow:0 0 0 1px var(--c),0 .2rem .5rem #000a;transition:transform .2s,background .3s}
#volver .pin b{position:absolute;inset:0;display:grid;place-items:center;font:800 .98rem/1 Narrow;pointer-events:none}
#volver .pin small{position:absolute;left:50%;top:78%;transform:translateX(-50%);font:800 .68rem/1 Narrow;letter-spacing:.04em;color:var(--gold);text-shadow:0 1px 2px #000,0 0 4px #000;white-space:nowrap;pointer-events:none}
#volver .pin.no{cursor:default}
#volver .pin.no i{opacity:.72;transform:rotate(45deg) scale(.82)}
#volver .pin.no small{color:#c3cac0}
#volver .pin.pelea i{animation:vvPelea .7s infinite alternate}
@keyframes vvPelea{to{background:#ff5a3c;box-shadow:0 0 0 1px #ff5a3c,0 0 1rem #ff5a3c}}
#volver .pin.on i{transform:rotate(45deg) scale(1.28)}
#volver .pin.on:before{content:'';position:absolute;inset:-.1rem;border:2px solid var(--gold);border-radius:50%;animation:vvLate 1.5s infinite}
@keyframes vvLate{0%{transform:scale(.62);opacity:1}80%,to{transform:scale(1.35);opacity:0}}
#volver .pin.base i{width:1.75rem;height:1.1rem;margin:-.55rem -.875rem;transform:none;clip-path:polygon(0 0,100% 0,100% 62%,50% 100%,0 62%);border:0;box-shadow:none}
#volver .pin.base.on i{transform:scale(1.25)}
#volver .pin.base b{font-size:.62rem;padding-bottom:.18rem}
#volver .vvLado{display:flex;flex-direction:column;justify-content:center;min-width:min(17rem,32vw);max-width:24rem;gap:.55rem;overflow:hidden;animation:vvLado .4s .08s both}
@keyframes vvLado{from{opacity:0;transform:translateX(1.2rem)}}
#volver .vvTit{display:flex;align-items:baseline;gap:.6rem;font:800 1.02rem/1 Narrow;letter-spacing:.16em;color:var(--gold)}
#volver .vvPor{font:600 .82rem/1.25 Barlow;color:#c3cac0;min-height:1.05rem}
#volver .vvPor.medico{color:#a8ee91}
#volver .vvFicha{flex:0 1 auto;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:.5rem;padding:.7rem .95rem;border-left:4px solid var(--c);background:linear-gradient(100deg,#1a2524f2,#0f1718c0);clip-path:polygon(0 0,calc(100% - .9rem) 0,100% .9rem,100% 100%,0 100%)}
#volver .vvFicha.cambia>*{animation:vvCambia .28s both}
@keyframes vvCambia{from{opacity:0;transform:translateX(.7rem)}}
#volver .vvNom{margin:0;font:800 1.85rem/1 Narrow;letter-spacing:.03em;text-transform:uppercase}
#volver .vvEst{font:700 .84rem/1.2 Barlow;color:var(--c)}
#volver .vvObras{display:flex;flex-wrap:wrap;gap:.3rem}
#volver .vvObras:empty{display:none}
#volver .vvObras span{padding:.16rem .5rem;font:800 .74rem/1.1 Narrow;letter-spacing:.06em;color:#17120a;background:#ffd98a;clip-path:polygon(0 0,100% 0,calc(100% - .35rem) 100%,0 100%)}
#volver dl{margin:0;display:grid;grid-template-columns:repeat(3,auto);justify-content:space-between;gap:.4rem}
#volver dt{font:600 .7rem/1.1 Barlow;color:#aab2a8}
#volver dd{margin:.1rem 0 0;font:800 1.3rem/1 Narrow}
#volver .vvBot{display:grid;grid-template-columns:1fr 1fr;gap:.5rem}
#volver .vvBot button{min-height:2.75rem;padding:.3rem .6rem;border:1px solid #ffffff3a;background:#101819;color:#eef0e4;font:800 .92rem/1.05 Narrow;letter-spacing:.06em;cursor:pointer;transition:transform .12s,background .2s}
#volver .vvBot button:active{transform:scale(.97)}
#volver .vvBot .vvEspera:not([hidden])+.vvClase,#volver .vvBot .vvEspera{grid-column:auto}
#volver .vvBot .vvEspera[hidden]{display:none}
#volver .vvBot .vvEspera[hidden]+.vvClase{grid-column:1/-1}
#volver .vvIr{grid-column:1/-1;position:relative;overflow:hidden;min-height:3.5rem!important;border:0!important;background:linear-gradient(100deg,#ffd98a,#e9a94a)!important;color:#17120a!important;font-size:1.3rem!important;clip-path:polygon(0 0,100% 0,100% calc(100% - .8rem),calc(100% - .8rem) 100%,0 100%)}
#volver .vvIr u{position:absolute;inset:0;background:#0f1718d8;transform-origin:right;transform:scaleX(var(--falta,0));transition:transform .25s linear;text-decoration:none}
#volver .vvIr span{position:relative}
#volver .vvIr.falta{color:#fff4dc!important;text-shadow:0 1px 3px #000}
#volver .vvIr.pedido{background:#2a3331!important;color:var(--gold)!important}
@media (max-height:480px){#volver .vvNom{font-size:1.5rem}#volver .vvLado{gap:.4rem}#volver .vvFicha{padding:.45rem .8rem;gap:.35rem}#volver .vvIr{min-height:3rem!important;font-size:1.15rem!important}#volver dd{font-size:1.1rem}}
@media (orientation:portrait){#volver{visibility:hidden}}
@media (prefers-reduced-motion:reduce){#volver *{animation-duration:.01s!important}}
`;

export function crearDespliegue({ costo, dibujar, mandar, tomar, soltar, clase, tapado, clic }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const root = document.createElement('section');
  root.id = 'volver';
  root.hidden = true;
  root.setAttribute('aria-label', 'Elegir dónde volver');
  root.innerHTML = `<div class="vvMapa"><canvas width="${touch ? 760 : 1000}" height="${touch ? 760 : 1000}"></canvas></div>
 <div class="vvLado"><div class="vvTit">ELEGÍ DÓNDE VOLVER</div><div class="vvPor"></div>
 <div class="vvFicha"><h3 class="vvNom"></h3><div class="vvEst"></div><div class="vvObras"></div><dl><div><dt>Suministros</dt><dd></dd></div><div><dt>Compañeros</dt><dd></dd></div><div><dt>De donde caíste</dt><dd></dd></div></dl></div>
 <div class="vvBot"><button type="button" class="vvEspera">ESPERAR AL MÉDICO</button><button type="button" class="vvClase">CAMBIAR CLASE</button><button type="button" class="vvIr"><u></u><span></span></button></div></div>`;
  document.getElementById('game').after(root);
  const $ = (s) => root.querySelector(s),
    lienzo = $('canvas'),
    mapa = $('.vvMapa'),
    ficha = $('.vvFicha'),
    datos = root.querySelectorAll('dd'),
    ir = $('.vvIr'),
    // Mismo encuadre que el mapa grande.
    lugar = (o) => [50 + (o.x / (2.06 * bounds.x)) * 100, 50 + (o.z / (2.06 * bounds.x)) * 100];
  const pines = [-1, ...points.keys()].map((i, n) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = i < 0 ? 'pin base' : 'pin';
    b.style.setProperty('--i', n);
    b.innerHTML = '<i></i><b>' + (i < 0 ? 'BASE' : LETTERS[i]) + '</b><small></small>';
    b.onclick = () => elegir(i);
    mapa.append(b);
    return { i, b, chico: b.lastChild, clase: '' };
  });
  let elegido = -1,
    pedido = false,
    cerrado = -1, // caída en la que prefirió esperar al médico
    caida = null, // dónde cayó
    vez = -1,
    desde = 0,
    total = 1,
    dibujado = 0,
    ultimo = null,
    puesta = -2;
  const pone = (el, v) => el.textContent !== v && (el.textContent = v);
  const falta = (state, me, i) => {
    if (i < 0) return '';
    const pt = state.points[i];
    return pt.owner !== me.team ? (pt.owner < 0 ? 'Todavía no es de nadie' : 'Lo tiene el enemigo') : pt.contested ? 'En disputa: no se puede volver ahí' : pt.supply < SUPPLY.spawn ? 'Sin suministros: falta un camión' : '';
  };
  function elegir(i) {
    if (!ultimo || falta(...ultimo, i)) return void (i !== elegido && mirar(i));
    clic(true);
    elegido = i;
    pedido = false;
    mandar({ at: i, hold: true });
    mirar(i);
  }
  // La ficha puede mostrar uno que ahora no sirve (con el motivo) sin cambiar lo elegido.
  let mirado = -1;
  function mirar(i) {
    mirado = i;
    puesta = -2;
    if (ultimo) pintar(...ultimo);
  }
  function abrir(state, me) {
    root.hidden = false;
    ultimo = [state, me];
    pedido = false;
    if (falta(state, me, elegido)) elegido = -1;
    mirado = elegido;
    puesta = -2;
    soltar();
    mandar({ at: elegido, hold: true });
    const [x, z] = lugar(bases[me.team]);
    Object.assign(pines[0].b.style, { left: x + '%', top: z + '%' });
    points.forEach((p, i) => {
      const [a, b] = lugar(p);
      Object.assign(pines[i + 1].b.style, { left: a + '%', top: b + '%' });
    });
    pintar(state, me);
  }
  function cerrar() {
    if (root.hidden) return;
    root.hidden = true;
  }
  ir.onclick = () => {
    if (!ultimo || pedido) return;
    if (mirado !== elegido) return;
    pedido = true;
    clic(true);
    mandar({ at: elegido, go: true });
    tomar();
    pintar(...ultimo);
  };
  $('.vvEspera').onclick = () => {
    cerrado = vez;
    cerrar();
    tomar();
  };
  $('.vvClase').onclick = clase;
  document.addEventListener(
    'keydown',
    (e) => {
      if (root.hidden || tapado()) return;
      const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.code];
      if (paso) {
        const van = pines.map((q) => q.i).filter((i) => ultimo && !falta(...ultimo, i));
        elegir(van[(van.indexOf(elegido) + paso + van.length) % van.length]);
      } else if (e.code === 'Enter' || e.code === 'Space') ir.click();
      else if (e.code === 'KeyM' && ultimo?.[1].down) $('.vvEspera').click();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
  function pintar(state, me) {
    root.style.setProperty('--mio', TINT[me.team]);
    for (const q of pines) {
      const pt = state.points[q.i],
        dueno = q.i < 0 ? me.team : pt.owner,
        no = falta(state, me, q.i),
        c = 'pin' + (q.i < 0 ? ' base' : '') + (no ? ' no' : '') + (pt?.contested ? ' pelea' : '') + (q.i === mirado ? ' on' : '');
      if (q.clase !== c + dueno) (q.b.className = c), q.b.style.setProperty('--c', TINT[dueno] || '#f4f2e8'), (q.clase = c + dueno);
      pone(q.chico, q.i < 0 ? '■ ' + Math.floor(state.port?.[me.team] ?? 0) : dueno === me.team ? '■ ' + Math.floor(pt.supply || 0) : '');
    }
    const i = mirado,
      pt = state.points[i],
      at = i < 0 ? bases[me.team] : points[i],
      no = falta(state, me, i),
      dueno = i < 0 ? me.team : pt.owner,
      R = i < 0 ? 90 : zoneRadius(at) * 1.3;
    if (puesta !== i) {
      puesta = i;
      ficha.classList.remove('cambia');
      void ficha.offsetWidth;
      ficha.classList.add('cambia');
      pone($('.vvNom'), i < 0 ? 'Base' : points[i].name);
    }
    ficha.style.setProperty('--c', no && dueno === me.team ? '#ffb45a' : TINT[dueno] || '#d8dbd0');
    pone($('.vvEst'), no || (i < 0 ? 'Siempre disponible, sin gastar suministros' : 'Tuyo. Volver acá gasta ' + (costo?.() ?? SUPPLY.spawn) + ' suministros'));
    // Lo que ya hay construido: ahí se piden vehículos o se cambia el equipo.
    const hay = state.obras ? lotes.filter((l) => l.point === i && (i >= 0 || l.base === me.team) && dueno === me.team && state.obras[l.i].progress >= 1).map((l) => OBRAS[l.kind].name) : [],
      caja = $('.vvObras');
    if (caja.dataset.k !== hay.join()) (caja.dataset.k = hay.join()), caja.replaceChildren(...hay.map((n) => Object.assign(document.createElement('span'), { textContent: n })));
    pone(datos[0], String(Math.floor((i < 0 ? state.port?.[me.team] : dueno === me.team ? pt.supply : 0) || 0)));
    pone(datos[1], String(state.players.filter((q) => q.team === me.team && q.id !== me.id && q.hp > 0 && dist(q, at) < R).length));
    pone(datos[2], Math.round(dist(at, caida || me)) + ' m');
    // Herido: todavía lo pueden levantar.
    const herido = !!me.down && me.respawn > 0.3;
    let medico = Infinity;
    if (herido) for (const q of state.players) if (q.team === me.team && q.id !== me.id && q.hp > 0 && (q.role ?? 0) === 1) medico = Math.min(medico, dist(q, me));
    const por = $('.vvPor');
    por.classList.toggle('medico', herido && medico < 120);
    pone(por, herido ? (medico < 120 ? 'Estás herido. Hay un médico a ' + Math.round(medico) + ' m' : 'Estás herido y no hay médicos cerca') : 'Tocá un punto del mapa');
    $('.vvEspera').hidden = !herido;
    // Cuánto falta para poder salir: herido, lo que tarda en rendirse; muerto, la espera de siempre.
    const espera = Math.max(0, herido && !pedido ? MEDIC.minRespawn - (MEDIC.bleed - me.respawn) : me.respawn || 0);
    total = Math.max(total, espera, 0.1);
    ir.style.setProperty('--falta', (espera / total).toFixed(3));
    ir.classList.toggle('pedido', pedido);
    ir.classList.toggle('falta', espera > 0.05);
    ir.disabled = mirado !== elegido;
    const s = Math.ceil(espera);
    pone(ir.lastChild, mirado !== elegido ? 'NO DISPONIBLE' : pedido ? (s > 0 ? 'SALÍS EN ' + s : 'SALIENDO…') : 'DESPLEGAR' + (s > 0 ? ' EN ' + s : ''));
    const t = performance.now();
    if (t - dibujado > (touch ? 200 : 110)) (dibujado = t), dibujar(state, me, lienzo);
  }
  return {
    get visible() {
      return !root.hidden;
    },
    reabrir() {
      cerrado = -1;
      desde = 0;
    },
    // Una vez por cuadro. listo: el cuerpo ya terminó de caer (o de volar).
    cuadro(state, me, listo) {
      const muerto = me.hp <= 0 && state.phase === 'playing' && !(me.ko > 0);
      if (!muerto) {
        if (!root.hidden) cerrar();
        if (me.hp > 0) (caida = null), (total = 1), (cerrado = -1), (desde = 0);
        return;
      }
      const t = performance.now();
      if (!caida) (caida = { x: me.x, z: me.z }), (desde = t), (vez = me.deaths);
      if (root.hidden) {
        // Eligió esperar al médico: el mapa vuelve solo cuando ya no lo pueden levantar.
        if (!listo || t - desde < 1500 || (cerrado === vez && me.down && me.respawn > 0.3)) return;
        return abrir(state, me);
      }
      ultimo = [state, me];
      // El elegido se perdió: vuelve a la base.
      if (falta(state, me, elegido)) {
        const vio = mirado === elegido;
        elegido = -1;
        pedido = false;
        mandar({ at: -1, hold: true });
        if (vio) mirado = -1;
      }
      pintar(state, me);
    },
    cerrar,
  };
}
