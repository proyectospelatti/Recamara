// Pantalla del tanque: lo que ve la tripulación adentro del blindado. A la izquierda la actitud del
// casco (perfil con el cañón, y de atrás con el rolido), velocidad y rumbo; al medio la planta con la
// torreta girada respecto del casco, los golpes por zona y quién va en cada puesto; a la derecha la
// munición, la recarga y el telémetro. El que va en la escotilla ve solo la planta, en la esquina.
import { $, touch } from './controls.js';
import { AP, HE, kindOf, shellsOf, heavyArmor, seatOrder, inBase } from './shared.js';

const DEG = 180 / Math.PI,
  clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  signed = (d) => (Math.round(d) > 0 ? '+' : Math.round(d) < 0 ? '−' : '') + Math.abs(Math.round(d)) + '°',
  cardinal = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'],
  SEAT = ['MANDO', 'PASAJERO', '12,7'];
// Planta a 10 unidades por metro, con el frente hacia arriba (medidas del modelo, armor.js).
const HULL = 'M-10 -34.5L10 -34.5L12.5 -28.3L12.5 30.5L-12.5 30.5L-12.5 -28.3Z',
  ZONES = {
    front: 'M-15.8 -34L15.8 -34L15.8 -18L-15.8 -18Z',
    rear: 'M-15.8 19L15.8 19L15.8 32L-15.8 32Z',
    left: 'M-15.8 -17L-8 -17L-8 18L-15.8 18Z',
    right: 'M15.8 -17L8 -17L8 18L15.8 18Z',
  },
  TURRET = 'M-6.8 -11.9L6.8 -11.9L10.65 -6L10.65 11.7L8.3 13L8.3 22.6L-8.3 22.6L-8.3 13L-10.65 11.7L-10.65 -6Z';
let el = null,
  q = {},
  was = {},
  max = 0;
const props = new WeakMap();
function set(node, k, v) {
  let m = props.get(node);
  if (!m) props.set(node, (m = {}));
  if (m[k] === v) return;
  m[k] = v;
  if (k === 'text') node.textContent = v;
  else if (k === 'turn') node.setAttribute('transform', v);
  else if (k[0] === '-') node.style.setProperty(k, v);
  else if (k === 'hidden') node.hidden = v;
  else node.classList.toggle(k, v);
}
function replay(node, name) {
  node.classList.remove(name);
  void (node.getBBox ? node.getBBox() : node.offsetWidth);
  node.classList.add(name);
}
function build() {
  el = $('tankScreen');
  let rose = '';
  for (let i = 0; i < 72; i++) if (i % 18) rose += '<path d="M0 -48V' + (i % 6 ? -46 : -43.5) + '" transform="rotate(' + i * 5 + ')"/>';
  rose += ['N', 'E', 'S', 'O'].map((c, i) => '<g transform="rotate(' + i * 90 + ')"><text y="-45"' + (i ? '' : ' class="n"') + '>' + c + '</text></g>').join('');
  const round = (i, icon) => '<div class="round" data-i="' + i + '">' + (touch ? '' : '<kbd>' + (i + 1) + '</kbd>') + '<svg viewBox="0 0 34 14"><use href="#' + icon + '"/></svg><span><strong></strong><i></i></span><b></b></div>';
  el.innerHTML =
    '<div class="tsTop"><span class="tsName"></span><div class="crew"></div></div>' +
    '<div class="tsBody"><div class="tsAtt"><div class="dials">' +
    // Perfil: casco, torreta y cañón
    '<div class="dial pitch"><svg viewBox="-30 -20 60 40"><path class="sky" d="M-30 6H30"/><path class="marks" d="M-28 0h3M-28 -6h5M-28 -12h3M-28 6h5M-28 12h3"/><g class="tilt"><path class="solid" d="M-19 6L-23 1L-15 -3H18L20 2L17 6Z"/><circle cx="-18" cy="6" r="2"/><circle cx="-10" cy="7" r="2.4"/><circle cx="-3" cy="7" r="2.4"/><circle cx="4" cy="7" r="2.4"/><circle cx="11" cy="7" r="2.4"/><circle cx="17" cy="5" r="2"/><g class="tube"><path d="M0 0H-23"/></g><path class="solid" d="M-8 -3L-5 -9H7L11 -3Z"/></g></svg><p><small>CABECEO</small><b></b></p></div>' +
    // De atrás: orugas, casco y torreta
    '<div class="dial roll"><svg viewBox="-30 -20 60 40"><path class="sky" d="M-30 6H30"/><path class="marks" d="M0 -20v3M-17.5 -13.5l1.7 2.2M17.5 -13.5l-1.7 2.2M-9.5 -18.5l1 2.6M9.5 -18.5l-1 2.6"/><g class="tilt"><path class="solid" d="M-15 9V-1H-9V9ZM15 9V-1H9V9ZM-13 -1L-11 -4H11L13 -1V4H-13ZM-8 -4L-6 -10H6L8 -4Z"/><path class="hand" d="M0 -11V-16"/></g></svg><p><small>ROLIDO</small><b></b></p></div></div>' +
    '<div class="run"><div class="kmh"><b></b><small>KM/H</small><span class="brake" hidden>FRENO</span></div><div class="hd"><span><b></b><em></em></span><small>RUMBO</small></div></div></div>' +
    '<div class="tsPlan"><svg viewBox="-54 -54 108 108"><defs><radialGradient id="tsCone" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="46"><stop offset="0.2" stop-color="#efb85c" stop-opacity="0.65"/><stop offset="1" stop-color="#efb85c" stop-opacity="0"/></radialGradient><mask id="tsSeg" maskUnits="userSpaceOnUse" x="-55" y="-55" width="110" height="110"><circle r="50.6" pathLength="200" stroke="#fff" stroke-width="6" stroke-dasharray="3.8 1.2"/></mask></defs>' +
    // Vida del casco: el arco de afuera, en cuarenta tramos
    '<g class="ring"><circle r="50.6" pathLength="200" transform="rotate(-90)"/><circle class="ghost" r="50.6" pathLength="100" transform="rotate(-90)" mask="url(#tsSeg)"/><circle class="life" r="50.6" pathLength="100" transform="rotate(-90)" mask="url(#tsSeg)"/></g>' +
    '<g class="rose">' + rose + '</g><g class="lookAt"><path class="eye" d="M0 -41L-3 -36.5H3Z"/></g>' +
    '<g class="hull"><path class="belt" d="M-14.2 -31V29M14.2 -31V29"/><path d="' + HULL + '"/><path d="M-12.5 -18H12.5M-12.5 19H12.5" fill="none"/></g>' +
    '<g class="hurt">' + Object.entries(ZONES).map(([k, d]) => '<path data-z="' + k + '" d="' + d + '"/>').join('') + '</g>' +
    '<circle class="seat s1" cx="5" cy="25" r="2.6"/>' +
    '<g class="turret"><path class="cone" d="M0 0L-13 -44A46 46 0 0 1 13 -44Z"/><g class="recoil"><path class="bore" d="M0 -10V-38"/><path class="bore2" pathLength="100" d="M0 -10V-38"/><path class="tip" d="M-2.4 -40.5h4.8v4.5h-4.8z"/></g><path class="shell" d="' + TURRET + '"/><g class="hurt"><path data-z="turret" d="' + TURRET + '"/></g><circle class="seat s0" cx="4.6" cy="0" r="2.8"/>' +
    '<g transform="translate(-4.5 5)"><g class="hatch"><circle r="3.3"/><path d="M0 -3.3V-15"/></g></g></g></svg>' +
    '<div class="rd hp"><small>CASCO</small><b></b></div><div class="rd rng"><small></small><b></b></div><div class="rd tw"><small>TORRE</small><span><b></b><em></em></span></div><div class="rd el"><small>CAÑÓN</small><b></b></div></div>' +
    '<div class="tsAmmo">' + round(AP, 'apIcon') + round(HE, 'heIcon') + '<u class="fire"><i></i><span></span></u></div></div><div class="tsSweep"></div>';
  const f = (s) => el.querySelector(s);
  q = {
    name: f('.tsName'), ring: f('.ring'), life: f('.hp b'), crew: f('.crew'), pitch: f('.pitch .tilt'), pitchBox: f('.pitch'), pitchN: f('.pitch b'), tube: f('.pitch .tube'),
    roll: f('.roll .tilt'), rollBox: f('.roll'), rollN: f('.roll b'), kmh: f('.kmh b'), brake: f('.brake'), hd: f('.hd b'), card: f('.hd em'), rose: f('.rose'), look: f('.lookAt'),
    turret: f('.turret'), recoil: f('.recoil'), bore: f('.bore2'), hatch: f('.hatch'), tw: f('.tw b'), side: f('.tw em'), el: f('.el b'),
    zones: [...el.querySelectorAll('.hurt path')], rounds: [...el.querySelectorAll('.round')], rngL: f('.rng small'), rng: f('.rng b'), status: f('.fire'), statusT: f('.fire span'), seats: [f('.s0'), f('.s1')],
  };
}
// o: { v (último estado), d (posición dibujada), me, state, mg, optic, reach, look, pitch, roll, hand }
export function tankScreen(o) {
  if (!el) build();
  const game = $('game');
  if (!!o === el.hidden) (el.hidden = !o), game.classList.toggle('tanking', !!o);
  if (!o) return void (was = {});
  const { v, d, me, state } = o,
    kind = kindOf(v),
    shells = shellsOf(v),
    heavy = heavyArmor(v);
  if (was.id !== v.id || was.seat !== me.seat) {
    // Otro tanque u otro puesto: la pantalla vuelve a encender.
    was = { id: v.id, seat: me.seat };
    max = shells.reload;
    set(q.name, 'text', heavy ? 'TANQUE PESADO ' + (v.team ? 'B-1' : 'M-1') : 'BLINDADO ' + (v.team ? 'B-2' : 'M-2'));
    q.crew.innerHTML = seatOrder(v).map((i) => '<span data-s="' + i + '">' + (i === 1 && heavy ? 'PASAJ.' : SEAT[i]) + '</span>').join('');
    q.crewList = [...q.crew.children];
    q.rounds.forEach((r, i) => set(r.querySelector('strong'), 'text', shells.kinds[i].name));
      q.hatch.style.display = heavy ? '' : 'none';
    el.classList.toggle('mini', o.mg);
  }
  // Vida del casco, golpes por zona y tripulación
  const life = clamp(v.hp / kind.hp);
  set(q.ring, '--hp', life.toFixed(3));
  set(q.ring, '--ghost', (was.ghost = was.ghost > life ? Math.max(life, was.ghost - 0.006) : life).toFixed(3));
  set(q.life, 'text', Math.ceil(life * 100) + '%');
  set(el, 'low', life < 0.3);
  if (was.hp - v.hp > kind.hp * 0.03) replay(el, 'jolt');
  was.hp = v.hp;
  const dents = v.dents || [0, 0, 0, 0],
    hurt = { front: dents[0], rear: dents[1], left: dents[2], right: dents[3], turret: v.scar || 0 };
  for (const z of q.zones) {
    const k = z.dataset.z,
      h = clamp(hurt[k]);
    if (was[k] !== undefined && h - was[k] > 0.02) replay(z, 'flash');
    was[k] = h;
    set(z, '--h', h.toFixed(2));
  }
  for (const s of q.crewList) {
    const i = +s.dataset.s;
    set(s, 'on', v.seats[i] != null);
    set(s, 'me', i === me.seat);
  }
  q.seats.forEach((s, i) => set(s, 'on', v.seats[i] != null));
  // Planta: la rosa gira con el casco; la torreta, respecto del casco.
  const hd = ((-d.yaw * DEG) % 360 + 360) % 360,
    ty = wrap(d.ty || 0) * DEG;
  set(q.rose, 'turn', 'rotate(' + (-hd).toFixed(1) + ')');
  set(q.turret, 'turn', 'rotate(' + (-ty).toFixed(1) + ')');
  set(q.look, 'turn', 'rotate(' + (-wrap(o.look - d.yaw) * DEG).toFixed(1) + ')');
  if (heavy) set(q.hatch, 'on', v.seats[2] != null), set(q.hatch, 'turn', 'rotate(' + (-(d.gy || 0) * DEG).toFixed(1) + ')');
  // En la escotilla los números son los de la ametralladora.
  const aim = o.mg ? wrap(o.look - d.yaw) * DEG : ty,
    deg = Math.abs(Math.round(aim));
  set(q.tw.parentNode.previousSibling, 'text', o.mg ? '12,7' : 'TORRE');
  set(q.tw, 'text', deg + '°');
  set(q.side, 'text', deg < 1 || deg > 179 ? '' : aim > 0 ? 'IZQ' : 'DER');
  set(q.el.previousSibling, 'text', o.mg ? 'ELEV.' : 'CAÑÓN');
  set(q.el, 'text', signed(((o.mg ? d.gp : d.tp) || 0) * DEG));
  // Recarga: cuánto dura la que corre (completa o por cambio de munición)
  const cool = v.cool || 0;
  if (cool > (was.cool ?? 0) + 0.12) (max = Math.max(cool, 0.2)), was.cool !== undefined && v.shells?.[v.shell] < was['n' + v.shell] && (q.recoil.classList.add('shot'), setTimeout(() => q.recoil.classList.remove('shot'), 60));
  was.cool = cool;
  const load = cool > 0.05 ? clamp(1 - cool / max) : 1;
  set(q.bore, '--load', load.toFixed(2));
  if (!o.mg) {
    // Actitud del casco. En pantalla el frente mira a la izquierda: subir la trompa gira al revés.
    const pitch = o.pitch * DEG,
      roll = -o.roll * DEG;
    set(q.pitch, 'turn', 'rotate(' + pitch.toFixed(1) + ' 0 6)');
    set(q.tube, 'turn', 'translate(-6 -6) rotate(' + ((d.tp || 0) * DEG).toFixed(1) + ') scale(' + (0.35 + 0.65 * Math.abs(Math.cos(d.ty || 0))).toFixed(2) + ' 1)');
    set(q.pitchN, 'text', signed(pitch));
    set(q.pitchBox, 'steep', Math.abs(pitch) > 14);
    set(q.roll, 'turn', 'rotate(' + roll.toFixed(1) + ' 0 6)');
    set(q.rollN, 'text', signed(roll));
    set(q.rollBox, 'steep', Math.abs(roll) > 14);
    set(q.kmh, 'text', String(Math.round(Math.abs(d.speed || 0) * 3.6)));
    set(q.brake, 'hidden', !o.hand);
    set(q.hd, 'text', String(Math.round(hd) % 360).padStart(3, '0') + '°');
    set(q.card, 'text', cardinal[Math.round(hd / 45) % 8]);
    // Munición
    const stock = v.shells || [0, 0];
    q.rounds.forEach((r, i) => {
      const n = r.lastChild,
        on = v.shell === i;
      if (was['n' + i] !== undefined && was['n' + i] !== stock[i]) replay(n, 'bump');
      was['n' + i] = stock[i];
      set(n, 'text', String(stock[i]));
      set(r, '--left', clamp(stock[i] / shells.kinds[i].stock).toFixed(3));
      set(r, '--load', on ? load.toFixed(2) : '0');
      set(r, 'on', on);
      set(r, 'ready', on && load >= 1);
      set(r, 'none', !stock[i]);
    });
    const full = shells.kinds.every((k, i) => stock[i] >= k.stock),
      filling = !full && me.seat === 0 && Math.abs(d.speed || 0) < 2 && inBase(v, v.team);
    set(q.statusT, 'text', !stock[v.shell] ? 'VACÍO' : load < 1 ? 'CARGA ' + cool.toFixed(1).replace('.', ',') : filling ? 'ABASTECE' : 'LISTO');
    set(q.status, '--load', load.toFixed(2));
    set(q.status, 'ok', !!stock[v.shell] && load >= 1);
    set(q.status, 'bad', !stock[v.shell]);
    // El telémetro: en el visor ya está escrito bajo la mira, acá va el aumento.
    set(q.rngL, 'text', o.optic ? 'VISOR' : 'TELÉM.');
    set(q.rng, 'text', me.seat ? '—' : o.optic ? (Math.tan(o.fov / DEG / 2) / Math.tan(12 / DEG)).toFixed(1).replace('.', ',') + '×' : o.reach > 690 || !o.reach ? '—' : Math.round(o.reach) + ' m');
  }
  if (touch) {
    const b = $('shellBtn');
    set(b, 'isHe', v.shell === HE);
    set(b, '--load', load.toFixed(2));
    set(b.lastElementChild, 'text', v.shell === HE ? 'EXPLOS.' : 'PERFOR.');
  }
  void state;
}
