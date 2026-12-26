// Despliegue: elección de clase y escuadrón. Aparece sola al entrar a la partida y al caer,
// y se abre desde la pausa. También dibuja el panel del escuadrón durante el juego.
// El estilo vive acá (y no en game.css) para que se pueda tocar el HUD sin pisarse.
import { ROLES, WEAPONS } from './shared.js';

const TEAM = ['AZUL', 'ÁMBAR'],
  TINT = ['#84d5fa', '#ff9e71'],
  SQUADS = ['ALFA', 'BRAVO', 'CHARLIE', 'DELTA'],
  SQUAD_GREEN = '#a8ee91';

// Lo que cada clase aporta. stats: ataque, alcance, movilidad, equipo (0 a 10).
const INFO = [
  {
    tag: 'PRIMERA LÍNEA',
    text: 'Toma las posiciones y encabeza el asalto de infantería.',
    gear: [['GRANADAS', '× 2']],
    skill: ['VERSÁTIL', 'Equilibrado para pelear de cerca o a media distancia y sostener la línea con sus dos granadas.'],
    stats: [7, 6, 8, 3],
  },
  {
    tag: 'SOSTÉN DEL ESCUADRÓN',
    text: 'Mantiene vivos a los suyos y vuelve rápido a la pelea.',
    gear: [['BOTIQUÍN', 'Cura a 6 m'], ['GRANADA', '× 1']],
    skill: ['REANIMAR', 'Mantené apretado al lado de un caído 2,5 segundos y lo levantás. Curás solo con estar cerca.'],
    stats: [5, 3, 9, 9],
  },
  {
    tag: 'FUEGO DE COBERTURA',
    text: 'Clava al rival en su lugar, reparte munición y es el único que frena a los blindados.',
    gear: [['LC-90', 'Lanzacohetes · 2 cohetes'], ['CAJA DE MUNICIÓN', 'A 8 m · Granadas × 2']],
    skill: ['ANTIBLINDADO Y MUNICIÓN', 'Tecla 4 o el botón del cohete: al costado o atrás del blindado perfora (2 cohetes por vida). Los aliados a 8 m y vos recuperan cargadores y vendas.'],
    stats: [8, 6, 4, 8],
  },
  {
    tag: 'OJOS DEL EQUIPO',
    text: 'Elimina de lejos y deja a los rivales a la vista de todos.',
    gear: [['TP-8', 'Mira 4× fija'], ['GRANADA', '× 1']],
    skill: ['MARCA', 'Cada rival que impactás aparece en el mapa de tu equipo durante 8 s. A la cabeza, cae de un tiro.'],
    stats: [9, 10, 5, 5],
  },
];
const STAT_NAMES = ['ATAQUE', 'ALCANCE', 'MOVILIDAD', 'EQUIPO'];
const SIDEARM = { 4: 'Pistola .45', 15: 'Pistola 9 mm', 16: 'Revólver .357', 17: 'Automática 9 mm' };
const WEAPON_LINE = {
  0: 'Asalto · 30 cart.',
  1: 'Batalla · 20 cart.',
  2: 'Subfusil · 32 cart.',
  3: 'Subfusil 9 mm · 17',
  7: 'Ametralladora · 100',
  8: 'Cerrojo · 5 cart.',
  10: 'Pega fuerte · 30',
  11: 'Escopeta · 8 cart.',
  12: 'Subfusil firme · 30',
  13: 'Semiautomático · 20',
  14: 'Tambor · 60 cart.',
};
// Emblemas propios, dibujados con trazos (se animan al elegir la clase).
const EMBLEM = [
  // Asalto: tres galones que avanzan y la punta de lanza.
  '<path d="M10 44 32 26 54 44"/><path d="M10 54 32 36 54 54"/><path d="M20 20 32 8 44 20"/><path d="M32 8v10"/>',
  // Médico: escudo con la cruz de brazos redondeados y el pulso.
  '<path d="M32 6 52 13v15c0 14-9 24-20 30C21 52 12 42 12 28V13Z"/><path d="M27 18h10v8h8v10h-8v8H27v-8h-8V26h8Z"/>',
  // Apoyo: caja de munición con tres cartuchos asomando.
  '<path d="M10 30h44v24H10Z"/><path d="M10 38h44M24 30v24M40 30v24"/><path d="M19 30V16l3-6 3 6v14M29 30V14l3-6 3 6v16M39 30V16l3-6 3 6v14"/>',
  // Tirador: retícula con puntos de distancia.
  '<circle cx="32" cy="32" r="20"/><circle cx="32" cy="32" r="3"/><path d="M32 4v14M32 46v14M4 32h14M46 32h14"/><path d="M38 32h2M44 32h1M32 38v2M32 44v1"/>',
];

const CSS = `
#deploy{position:absolute;inset:0;z-index:19;display:flex;align-items:center;justify-content:center;
 background:radial-gradient(ellipse 70% 60% at 50% 45%,#0b1415c4,#070c0df2),
 repeating-radial-gradient(circle at 18% 120%,#ffffff07 0 1px,transparent 1px 2.6rem),#0a1112d0;
 animation:dpVeil .35s ease-out;--tc:#84d5fa}
#deploy.t1{--tc:#ff9e71}
.dpCard{position:relative;width:min(76rem,97vw);height:min(35.2rem,97dvh);display:grid;
 grid-template-rows:auto minmax(0,1fr) auto auto;gap:.7rem;padding:1.05rem 1.5rem 1.1rem;
 background:linear-gradient(180deg,#141e1fee,#0c1314f4);border:1px solid #ffffff1a;
 clip-path:polygon(0 0,calc(100% - 1.6rem) 0,100% 1.6rem,100% 100%,1.6rem 100%,0 calc(100% - 1.6rem));
 animation:dpRise .45s cubic-bezier(.2,.9,.25,1.12)}
.dpCard:before{content:'';position:absolute;left:0;top:0;width:100%;height:3px;
 background:linear-gradient(90deg,var(--tc),transparent 60%);opacity:.85}
.dpHead{display:flex;align-items:center;gap:.7rem;font:700 1.05rem Narrow;letter-spacing:.2em;color:var(--gold)}
.dpHead svg{width:2.1rem;height:1.6rem}
.dpHead i{flex:1;height:1px;background:linear-gradient(90deg,#efb85c88,transparent)}
.dpHead .dpTeam{color:var(--tc)}
.dpDown{display:none;align-items:center;gap:.6rem;color:#f6f5ec}
#deploy.down .dpDown{display:flex}
.dpDown b{font:800 1.05rem Narrow;letter-spacing:.16em;color:#ff8a6a}
.dpRing{width:2.6rem;height:2.6rem;position:relative}
.dpRing svg{width:100%;height:100%;transform:rotate(-90deg)}
.dpRing circle{fill:none;stroke-width:3}
.dpRing .bg{stroke:#ffffff1c}.dpRing .fg{stroke:var(--gold);stroke-linecap:round;transition:stroke-dashoffset .25s linear}
.dpRing span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:800 1.15rem Narrow}
.dpMedic{display:none;font:700 .85rem Narrow;letter-spacing:.14em;color:${SQUAD_GREEN};animation:dpPulse 1s ease-in-out infinite}
#deploy.saved .dpMedic{display:block}
.dpMain{display:grid;grid-template-columns:1.42fr 1fr;gap:1.2rem;min-height:0}
.dpRoles{display:flex;gap:.55rem;min-height:0}
.dpRole{position:relative;flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;
 padding:.7rem .75rem .75rem;text-align:left;border:1px solid #ffffff1f;color:#dfe2d8;overflow:hidden;
 background:#0f1718;background:linear-gradient(180deg,#121b1c,#0d1415 55%,color-mix(in srgb,var(--tc) 12%,#0d1415));
 clip-path:polygon(0 0,calc(100% - .9rem) 0,100% .9rem,100% 100%,0 100%);
 transition:flex-grow .45s cubic-bezier(.2,.9,.25,1),border-color .25s,transform .18s,background .3s;
 opacity:0;animation:dpCard .5s cubic-bezier(.2,.9,.25,1.1) forwards;animation-delay:calc(.08s + var(--i)*.07s);letter-spacing:.04em}
.dpRole:hover{transform:translateY(-2px);border-color:#ffffff40}
.dpRole.on{flex-grow:1.85;border-color:var(--tc);color:#f6f5ec;background:#17292b;
 background:linear-gradient(180deg,color-mix(in srgb,var(--tc) 16%,#121b1c),#0f1718 60%,color-mix(in srgb,var(--tc) 22%,#0f1718))}
.dpRole .num{font:800 .8rem Narrow;letter-spacing:.2em;color:#9aa49e}
.dpRole.on .num{color:var(--tc)}
.dpRole .stripe{position:absolute;right:0;top:0;width:55%;height:.5rem;opacity:0;
 background:repeating-linear-gradient(-45deg,var(--tc) 0 .35rem,transparent .35rem .7rem);background-size:200% 100%;transition:opacity .3s}
.dpRole.on .stripe{opacity:.75;animation:dpStripe 1.2s linear infinite}
.dpRole svg.em{width:min(5.4rem,100%);height:5.4rem;margin:.55rem auto .4rem;fill:none;stroke:#c9cdc3;stroke-width:2.6;stroke-linejoin:round;stroke-linecap:round;
 transition:stroke .3s,transform .4s;flex:none}
.dpRole.on svg.em{stroke:var(--tc);transform:scale(1.08);filter:drop-shadow(0 0 .45rem color-mix(in srgb,var(--tc) 55%,transparent))}
.dpRole.on svg.em *{stroke-dasharray:220;stroke-dashoffset:220;animation:dpDraw .9s ease-out forwards}
.dpRole b{font:800 1.55rem/1 Narrow;letter-spacing:.06em;white-space:nowrap}
.dpRole small{margin-top:.2rem;font-size:.72rem;letter-spacing:.12em;color:#a9b2a8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.dpRole .stats{width:100%;margin-top:auto;display:grid;gap:.28rem;opacity:0;max-height:0;transition:opacity .35s .1s,max-height .45s}
.dpRole.on .stats{opacity:1;max-height:8rem}
.dpRole .st{display:grid;grid-template-columns:5.2rem 1fr;align-items:center;gap:.4rem;font:700 .66rem Narrow;letter-spacing:.14em;color:#b9c0b7}
.dpRole .st div{height:.36rem;background:#ffffff14;position:relative;overflow:hidden}
.dpRole .st i{position:absolute;inset:0 auto 0 0;width:calc(var(--v)*10%);background:linear-gradient(90deg,var(--tc),#f6f5ec);transform-origin:left;transform:scaleX(0)}
.dpRole.on .st i{animation:dpBar .6s cubic-bezier(.2,.9,.25,1) forwards;animation-delay:calc(.15s + var(--k)*.06s)}
.dpRole .sweep{position:absolute;inset:0;pointer-events:none;background:linear-gradient(105deg,transparent 35%,#ffffff1f 50%,transparent 65%);transform:translateX(-120%)}
.dpRole.on .sweep{animation:dpSweep 1.1s ease-out .1s}
.dpKey{position:absolute;right:.55rem;top:.75rem;font:700 .7rem Narrow;color:#ffffff55;border:1px solid #ffffff2a;padding:0 .3rem}
.dpInfo{min-height:0;display:flex;flex-direction:column;gap:.5rem;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
.dpInfo h2{margin:0;font:800 2.5rem/.9 Narrow;letter-spacing:.04em;display:flex;align-items:baseline;gap:.6rem}
.dpInfo h2 span{font:700 .82rem Narrow;letter-spacing:.2em;color:var(--tc)}
.dpInfo p{margin:0;font-size:.92rem;line-height:1.3;color:#cfd4cc}
.dpInfo .anim{animation:dpSlide .4s ease-out both}
.dpEdit{display:grid;grid-template-columns:1fr 1fr;gap:.45rem}
.dpEdit button{display:grid;grid-template-columns:1fr auto;align-items:center;text-align:left;gap:.1rem .25rem;min-height:3rem;padding:.4rem .58rem;background:#efb85c12;color:#fff3d6;border:1px solid #efb85c88}
.dpEdit button:is(:hover,:focus-visible){background:#efb85c30;border-color:var(--gold)}
.dpEdit small{font:700 .75rem Narrow;letter-spacing:.1em;color:#dfd8c8}
.dpEdit b{grid-row:2;font:800 1.17rem Narrow}
.dpEdit span{white-space:nowrap;grid-row:1/3;grid-column:2;font:800 .88rem Narrow;letter-spacing:.04em;color:var(--gold)}
.dpGuns{display:grid;grid-template-columns:1fr 1fr;gap:.45rem}
.dpGuns button{flex-direction:column;align-items:flex-start;padding:.38rem .6rem .42rem;border:1px solid #ffffff26;background:#0f1718cc;text-align:left;position:relative;overflow:hidden}
.dpGuns button b{font:700 1.08rem Narrow;letter-spacing:.07em}
.dpGuns button span{font-size:.7rem;color:#a9b2a8;letter-spacing:.06em}
.dpGuns button.on{border-color:var(--gold);background:linear-gradient(90deg,#efb85c26,#0f1718cc)}
.dpGuns button.on:after{content:'';position:absolute;right:.45rem;top:.45rem;width:.5rem;height:.5rem;background:var(--gold);transform:rotate(45deg)}
.dpGuns button:only-child{grid-column:span 2}
.dpRole.vedada{cursor:not-allowed;border-style:dashed;background:none;transform:none}
.dpRole.vedada>*{opacity:.38}
.dpRole.vedada:after{content:'NO VA EN ESTE SERVIDOR';position:absolute;left:.7rem;right:.7rem;bottom:.7rem;font:800 .8rem/1.15 Narrow;letter-spacing:.06em;color:var(--gold)}
.dpGuns .cerrada{border-style:dashed;background:none;cursor:not-allowed}
.dpGuns .cerrada b{color:#a9b2a8}
.dpGuns .cerrada span{display:flex;align-items:center;gap:.3rem;color:var(--gold)}
.dpGuns .cerrada svg{width:.95rem;height:.95rem}
.dpGear{display:flex;flex-wrap:wrap;gap:.35rem .9rem;font-size:.78rem;color:#b9c0b7;letter-spacing:.06em}
.dpGear span b{font:700 .85rem Narrow;letter-spacing:.12em;color:#f6f5ec;margin-right:.3rem}
.dpSkill{margin-top:auto;display:grid;grid-template-columns:auto 1fr;gap:.2rem .7rem;align-items:center;padding:.55rem .75rem;
 border-left:3px solid var(--tc);background:#ffffff0d;background:linear-gradient(90deg,color-mix(in srgb,var(--tc) 14%,transparent),transparent)}
.dpSkill svg{grid-row:span 2;width:2.1rem;height:2.1rem;fill:none;stroke:var(--tc);stroke-width:3;stroke-linecap:round;stroke-linejoin:round;animation:dpFloat 2.6s ease-in-out infinite}
.dpSkill b{font:800 .95rem Narrow;letter-spacing:.18em;color:var(--tc)}
.dpSkill span{font-size:.8rem;line-height:1.28;color:#dfe2d8}
.dpSquads{display:grid;grid-template-columns:auto repeat(4,1fr);gap:.55rem;align-items:stretch}
.dpSquads h4{margin:0;align-self:center;width:5.4rem;font:700 .78rem/1.2 Narrow;letter-spacing:.2em;color:#a9b2a8}
.dpSq{position:relative;display:grid;grid-template-columns:auto 1fr;grid-template-rows:auto auto;gap:.1rem .6rem;align-items:center;justify-items:start;
 padding:.45rem .7rem;border:1px solid #ffffff22;background:#0f1718cc;text-align:left;overflow:hidden;opacity:0;animation:dpCard .45s ease-out forwards;animation-delay:calc(.3s + var(--i)*.05s)}
.dpSq .L{grid-row:span 2;font:800 2.1rem/1 Narrow;color:#ffffff38;transition:color .3s}
.dpSq b{font:800 1rem Narrow;letter-spacing:.16em}
.dpSq .pips{display:flex;gap:.25rem}
.dpSq .pips i{width:1.45rem;height:1.45rem;border:1px solid #ffffff30;display:flex;align-items:center;justify-content:center;font:700 .66rem Narrow;font-style:normal;color:#0d1415;background:#ffffff08;transition:background .3s}
.dpSq .pips i.f{background:#c9cdc3}
.dpSq .pips i.me{background:${SQUAD_GREEN};animation:dpPulse 1.4s ease-in-out infinite}
.dpSq.on{border-color:${SQUAD_GREEN};background:linear-gradient(90deg,#a8ee9122,#0f1718cc)}
.dpSq.on .L{color:${SQUAD_GREEN}}
.dpSq.full:not(.on){opacity:.45 !important;cursor:default}
.dpSq em{position:absolute;right:.5rem;top:.35rem;font:700 .62rem Narrow;letter-spacing:.16em;font-style:normal;color:#ff9e71}
.dpFoot{display:flex;align-items:center;gap:1rem}
.dpNote{flex:1;font-size:.8rem;letter-spacing:.08em;color:#b9c0b7}
.dpNote b{color:var(--gold);font-weight:600}
.dpGo{position:relative;min-width:15rem;height:3rem;gap:.7rem;padding:0 1.5rem;font:800 1.25rem Narrow;letter-spacing:.2em;color:#16130b;overflow:hidden;
 background:linear-gradient(90deg,#efb85c,#f4cf86);clip-path:polygon(.8rem 0,100% 0,calc(100% - .8rem) 100%,0 100%)}
.dpGo:before{content:'';position:absolute;inset:0;background:linear-gradient(105deg,transparent 30%,#ffffff70 50%,transparent 70%);transform:translateX(-120%);animation:dpSweep 2.4s ease-in-out 1s infinite}
.dpGo svg{width:1.4rem;height:1.4rem;stroke:#16130b;stroke-width:2.6;fill:none;transition:transform .2s}
.dpGo:hover svg{transform:translateX(.3rem)}
.dpGo.wait{background:linear-gradient(90deg,#3a4544,#4b5655);color:#e8eae2}
.dpGo.wait svg{stroke:#e8eae2}
@keyframes dpVeil{from{opacity:0}}
@keyframes dpRise{from{opacity:0;transform:translateY(1.2rem) scale(.985)}}
@keyframes dpCard{from{opacity:0;transform:translateY(1rem)}to{opacity:1;transform:none}}
@keyframes dpDraw{to{stroke-dashoffset:0}}
@keyframes dpBar{to{transform:scaleX(1)}}
@keyframes dpSweep{to{transform:translateX(120%)}}
@keyframes dpStripe{to{background-position:-1.98rem 0}}
@keyframes dpSlide{from{opacity:0;transform:translateX(.8rem)}}
@keyframes dpPulse{50%{opacity:.55}}
@keyframes dpFloat{50%{transform:translateY(-.18rem)}}
@media (max-height:520px),(pointer:coarse){
 .dpCard{padding:.8rem 1.1rem .85rem;gap:.55rem}
 .dpRole svg.em{height:4.3rem;margin:.35rem auto .25rem}
 .dpRole b{font-size:1.35rem}
 .dpInfo h2{font-size:2.1rem}
 .dpInfo p{font-size:.86rem}
 .dpKey{display:none}
}
@media (orientation:portrait){#deploy{visibility:hidden}}
/* Panel del escuadrón durante el juego */
#squadPanel{position:absolute;left:var(--edge);top:6.2rem;display:flex;flex-direction:column;gap:.22rem;pointer-events:none;z-index:2}
#squadPanel:empty{display:none}
#squadPanel .h{display:flex;align-items:center;gap:.45rem;font:800 .9rem Narrow;letter-spacing:.18em;color:${SQUAD_GREEN};
 background:linear-gradient(90deg,#101919e6,#10191900);padding:.18rem .55rem;border-left:3px solid ${SQUAD_GREEN}}
#squadPanel .h small{font:700 .7rem Narrow;color:#cfd6cc;letter-spacing:.14em}
#squadPanel .m{display:grid;grid-template-columns:1.2rem 7.6rem 3.4rem;align-items:center;gap:.35rem;padding:.12rem .55rem;
 background:linear-gradient(90deg,#0d1415c8,#0d141500);font:700 .8rem Narrow;letter-spacing:.06em;color:#eef0e6;animation:dpSlide .35s ease-out both}
#squadPanel .m .g{color:${SQUAD_GREEN};text-align:center}
#squadPanel .m .n{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#squadPanel .m .hp{height:.3rem;background:#ffffff1a;position:relative;overflow:hidden;transition:background .25s}
#squadPanel .m .hp i,#squadPanel .m .hp s{position:absolute;inset:0;transform-origin:left center;transform:scaleX(var(--v,1))}
#squadPanel .m .hp i{background:${SQUAD_GREEN};transition:transform .35s cubic-bezier(.2,.8,.3,1),background-color .3s}
#squadPanel .m .hp s{background:#f6f2e0b0;transition:transform .55s ease-in .3s}
#squadPanel .m .hp b{display:none;font:inherit}
#squadPanel .m.low .hp i{background:#ff9e71}
#squadPanel .m.heal .hp i{box-shadow:0 0 .45rem ${SQUAD_GREEN}}
#squadPanel .m.dead{color:#9aa39d}
#squadPanel .m.dead .g{color:#ff8a6a}
#squadPanel .m.dead .hp{background:none;height:auto;font:700 .62rem Narrow;letter-spacing:.12em;color:#ff8a6a}
#squadPanel .m.dead .hp i,#squadPanel .m.dead .hp s{display:none}
#squadPanel .m.dead .hp b{display:inline}
#squadPanel .m.me .n{color:var(--gold)}
#aidToasts{position:absolute;left:50%;top:60%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:.25rem;pointer-events:none;z-index:3}
#aidToasts div{font:800 1rem Narrow;letter-spacing:.16em;padding:.15rem .7rem;background:#0d1415b8;border-bottom:2px solid currentColor;animation:dpToast 1.9s ease-out forwards}
#aidToasts .heal{color:${SQUAD_GREEN}}#aidToasts .ammo{color:#efb85c}#aidToasts .spot{color:#ff8a6a}#aidToasts .rev{color:#f6f5ec}
@keyframes dpToast{0%{opacity:0;transform:translateY(.6rem) scale(.9)}12%{opacity:1;transform:none}75%{opacity:1}100%{opacity:0;transform:translateY(-.8rem)}}
@media (max-height:520px),(pointer:coarse){#squadPanel{top:5.2rem}#squadPanel .m{grid-template-columns:1.1rem 6.2rem 2.8rem;font-size:.74rem}}
`;

const store = {
  get() {
    try {
      return JSON.parse(localStorage.getItem('c17.picks') || '{}') || {};
    } catch {
      return {};
    }
  },
  set(v) {
    try {
      localStorage.setItem('c17.picks', JSON.stringify(v));
    } catch {}
  },
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

export function buildDeploy(deps) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const root = document.createElement('section');
  root.id = 'deploy';
  root.hidden = true;
  root.innerHTML = `<article class="dpCard" role="dialog" aria-label="Despliegue">
  <div class="dpHead"><svg><use href="#badge"/></svg> DESPLIEGUE <span class="dpTeam"></span><i></i>
   <span class="dpMedic"></span>
   <span class="dpDown"><b>FUERA DE COMBATE</b><span class="dpRing"><svg viewBox="0 0 40 40"><circle class="bg" cx="20" cy="20" r="17"/><circle class="fg" cx="20" cy="20" r="17"/></svg><span>6</span></span></span></div>
  <div class="dpMain"><div class="dpRoles"></div><div class="dpInfo"></div></div>
  <div class="dpSquads"><h4>ELEGÍ TU ESCUADRÓN</h4></div>
  <div class="dpFoot"><div class="dpNote"></div><button type="button" class="dpGo"><span>DESPLEGAR</span><svg viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></button></div>
 </article>`;
  const game = document.getElementById('game');
  game.after(root);
  const panel = document.createElement('div');
  panel.id = 'squadPanel';
  const toasts = document.createElement('div');
  toasts.id = 'aidToasts';
  game.append(panel, toasts);

  const $ = (s) => root.querySelector(s),
    rolesBox = $('.dpRoles'),
    info = $('.dpInfo'),
    squadsBox = $('.dpSquads'),
    note = $('.dpNote'),
    go = $('.dpGo'),
    ring = $('.dpRing .fg'),
    ringText = $('.dpRing span'),
    medicText = $('.dpMedic');
  const R = 2 * Math.PI * 17;
  ring.style.strokeDasharray = R;
  let mode = 'join',
    lastRole = -1,
    pendingSquad = null,
    pendingAt = 0,
    lastSquads = '',
    savedBy = '',
    savedUntil = 0;

  const cards = ROLES.map((r, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dpRole';
    b.style.setProperty('--i', i);
    const guns = r.primaries.slice(0, 2).map((g) => WEAPONS[g].name).join(' / ') + (r.primaries.length > 2 ? ' +' + (r.primaries.length - 2) : '');
    b.innerHTML =
      '<i class="stripe"></i><i class="sweep"></i><span class="num">0' + (i + 1) + '</span><span class="dpKey">' + (i + 1) + '</span>' +
      '<svg class="em" viewBox="0 0 64 64">' + EMBLEM[i] + '</svg><b>' + r.name + '</b><small>' + guns + (r.launcher ? ' · LC-90' : '') + '</small>' +
      '<div class="stats">' +
      INFO[i].stats.map((v, k) => '<div class="st" style="--v:' + v + ';--k:' + k + '">' + STAT_NAMES[k] + '<div><i></i></div></div>').join('') +
      '</div>';
    b.onclick = () => pickRole(i);
    rolesBox.append(b);
    return b;
  });
  const squadButtons = SQUADS.map((name, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dpSq';
    b.style.setProperty('--i', i);
    b.innerHTML = '<span class="L">' + name[0] + '</span><b>' + name + '</b><span class="pips">' + '<i></i>'.repeat(4) + '</span><em hidden>COMPLETO</em>';
    b.onclick = () => pickSquad(i);
    squadsBox.append(b);
    return b;
  });

  let editing = null;
  // En Liberation el equipo se cambia en un arsenal: desde la pausa solo se mira.
  const cerrada = () => mode === 'menu' && !!deps.soloArsenal?.();
  function editWeapon(slot) {
    if (cerrada()) return deps.soloArsenal(true);
    editing = slot;
    root.inert = true;
    deps.customize(slot);
  }
  function returnFromArmory() {
    if (!editing) return;
    root.inert = false;
    const slot = editing;
    editing = null;
    if (root.hidden) return;
    lastRole = -1;
    paint();
    info.querySelector('[data-edit="' + slot + '"]').focus({ preventScroll: true });
  }
  function pickRole(i) {
    const l = deps.getLoadout();
    if (l.role !== i && cerrada()) return deps.soloArsenal(true);
    if (l.role === i || deps.offer?.({ type: 'role', role: i })?.locked) return;
    const picks = store.get();
    picks[l.role] = l.primary;
    store.set(picks);
    deps.click(true);
    deps.setLoadout({ ...l, role: i, primary: picks[i] ?? ROLES[i].primaries[0] });
    paint();
  }
  function pickGun(g) {
    const l = deps.getLoadout();
    if (l.primary !== g && cerrada()) return deps.soloArsenal(true);
    if (l.primary === g || deps.offer?.({ type: 'gun', gun: g, slot: 'primary' })?.locked) return;
    const picks = store.get();
    picks[l.role] = g;
    store.set(picks);
    deps.click(true);
    deps.setLoadout({ ...l, primary: g });
    paint();
  }
  function pickSquad(i) {
    const me = deps.me();
    if (!me || me.squad === i || squadButtons[i].classList.contains('full')) return;
    pendingSquad = i;
    pendingAt = performance.now();
    deps.click(true);
    deps.squad(i);
    lastSquads = '';
  }
  function paint() {
    const l = deps.getLoadout(),
      role = l.role || 0,
      r = ROLES[role],
      d = INFO[role];
    cards.forEach((c, i) => {
      const shut = !!deps.offer?.({ type: 'role', role: i })?.locked;
      c.classList.toggle('on', i === role);
      c.classList.toggle('vedada', shut);
      c.setAttribute('aria-disabled', shut);
    });
    if (role === lastRole) {
      info.querySelector('[data-edit="primary"] b').textContent = WEAPONS[l.primary].name;
      for (const b of info.querySelectorAll('.dpGuns button')) b.classList.toggle('on', +b.dataset.g === l.primary);
      return;
    }
    lastRole = role;
    info.innerHTML =
      '<h2 class="anim">' + r.name + '<span>' + d.tag + '</span></h2>' +
      '<p class="anim" style="animation-delay:.04s">' + d.text + '</p>' +
      '<div class="dpEdit">' +
      ['primary','secondary'].map((slot) => '<button type="button" data-edit="' + slot + '"><small>' +
        (slot === 'primary' ? 'PRINCIPAL' : 'SECUNDARIA') + '</small><b>' + WEAPONS[l[slot]].name + '</b><span>' + (cerrada() ? 'SE CAMBIA EN UN ARSENAL' : 'MODIFICAR ›') + '</span></button>').join('') +
      '</div>' +
      '<div class="dpGuns anim" style="animation-delay:.08s">' +
      r.primaries
        .map((g) => {
          const o = deps.offer?.({ type: 'gun', gun: g, slot: 'primary' });
          return '<button type="button" data-g="' + g + '" class="' + (g === l.primary ? 'on' : '') + (o?.locked ? ' cerrada' : '') + '"' + (o?.locked ? ' aria-disabled="true"' : '') + '><b>' + WEAPONS[g].name + '</b><span>' + (o?.locked ? '<svg><use href="#lockIcon"/></svg>' + o.locked : WEAPON_LINE[g]) + '</span></button>';
        })
        .join('') +
      '</div>' +
      '<div class="dpGear anim" style="animation-delay:.12s"><span><b>' + WEAPONS[l.secondary].name + '</b>' + (SIDEARM[l.secondary] || 'Pistola') + '</span>' +
      d.gear.filter(([a]) => !(/granada/i.test(a) && deps.sinGranadas?.())).map(([a, b]) => '<span><b>' + a + '</b>' + b + '</span>').join('') +
      '</div>' +
      '<div class="dpSkill anim" style="animation-delay:.16s"><svg viewBox="0 0 64 64">' + EMBLEM[role] + '</svg><b>' + d.skill[0] + '</b><span>' + d.skill[1] + '</span></div>';
    for (const b of info.querySelectorAll('[data-edit]')) b.onclick = () => editWeapon(b.dataset.edit);
    for (const b of info.querySelectorAll('.dpGuns button')) b.onclick = () => pickGun(+b.dataset.g);
  }

  function open(m = 'join') {
    mode = m;
    lastRole = -1;
    lastSquads = '';
    deps.pause?.();
    root.hidden = false;
    // Reinicia las animaciones de entrada.
    for (const el of [root.firstElementChild, ...cards, ...squadButtons]) {
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
    }
    paint();
    frame(true);
  }
  function close() {
    if (root.hidden) return;
    root.hidden = true;
    deps.closed?.();
  }
  go.onclick = () => {
    deps.click(true);
    close();
    deps.lock?.();
  };
  document.addEventListener(
    'keydown',
    (e) => {
      if (root.hidden || editing) return;
      if (e.code === 'Enter' && e.target.closest?.('button')) return;
      if (e.code === 'Escape' || e.code === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        close();
        if (e.code === 'Enter') deps.lock?.();
      } else if (/^Digit[1-4]$/.test(e.code)) {
        e.stopImmediatePropagation();
        pickRole(+e.code.slice(-1) - 1);
      }
    },
    true,
  );

  // Se llama en cada cuadro: escuadrones, cuenta para reaparecer y estado del cambio.
  function frame(force = false) {
    const state = deps.state(),
      me = deps.me();
    if (!state || !me) return;
    if (root.hidden && !force) return;
    root.classList.toggle('t1', me.team === 1);
    const team = root.querySelector('.dpTeam');
    if (team.textContent !== '· BANDO ' + TEAM[me.team]) team.textContent = '· BANDO ' + TEAM[me.team];
    const dead = me.hp <= 0 && state.phase !== 'ended';
    root.classList.toggle('down', dead);
    if (dead) {
      const left = Math.max(0, me.respawn);
      ring.style.strokeDashoffset = R * (1 - Math.min(1, left / 6));
      const s = String(Math.ceil(left));
      if (ringText.textContent !== s) ringText.textContent = s;
    }
    const saved = dead && performance.now() < savedUntil;
    root.classList.toggle('saved', saved);
    if (saved && medicText.textContent !== savedBy) medicText.textContent = savedBy;
    // Escuadrones del bando, con sus integrantes.
    if (pendingSquad !== null && (me.squad === pendingSquad || performance.now() - pendingAt > 1500)) pendingSquad = null;
    const mine = pendingSquad ?? me.squad;
    const members = SQUADS.map((_, i) => state.players.filter((p) => p.team === me.team && p.squad === i));
    const key = mine + '|' + members.map((m) => m.map((p) => p.id + ':' + (p.role ?? 0)).join(',')).join('/');
    if (key !== lastSquads) {
      lastSquads = key;
      squadButtons.forEach((b, i) => {
        const list = members[i],
          // En la práctica siempre hay lugar: un bot cede el suyo.
          full = list.length >= 4 && mine !== i && !state.practice && !state.room;
        b.classList.toggle('on', mine === i);
        b.classList.toggle('full', full);
        b.querySelector('em').hidden = !full;
        b.querySelectorAll('.pips i').forEach((pip, k) => {
          const p = list[k];
          pip.className = p ? (p.id === me.id ? 'me' : 'f') : '';
          pip.textContent = p ? ROLES[p.role ?? 0].glyph : '';
          pip.title = p ? p.name : '';
        });
      });
    }
    const l = deps.getLoadout(),
      mounted = deps.mounted(),
      same = (mounted.role ?? 0) === l.role && mounted.primary === l.primary && mounted.secondary === l.secondary;
    const msg = dead
      ? 'Elegí tu clase mientras esperás.  <b>Reaparecés en la base' + (same ? '' : ' como ' + ROLES[l.role].name) + '.</b>'
      : same
        ? 'Equipado como <b>' + ROLES[l.role].name + '</b> en el escuadrón <b>' + SQUADS[mine] + '</b>.'
        : 'El cambio a <b>' + ROLES[l.role].name + '</b> se aplica en tu base o al reaparecer.';
    if (note.dataset.m !== msg) {
      note.innerHTML = msg;
      note.dataset.m = msg;
    }
    go.classList.toggle('wait', dead);
    const label = dead ? 'LISTO' : 'DESPLEGAR';
    if (go.firstElementChild.textContent !== label) go.firstElementChild.textContent = label;
  }

  // Panel del escuadrón: compañeros con su clase y su vida, a la izquierda.
  // Cada fila se crea una sola vez y después solo se actualiza lo que cambió: así la
  // vida sube o baja suave y el panel no se redibuja (antes parpadeaba al curarse).
  const rows = new Map();
  let head = null,
    order = '';
  const setText = (el, v) => el.textContent !== v && (el.textContent = v);
  const toggle = (el, c, on) => el.classList.contains(c) !== !!on && el.classList.toggle(c, !!on);
  function resetPanel() {
    panel.replaceChildren();
    rows.clear();
    head = null;
    order = '';
  }
  function squadPanel(state, me) {
    if (!state || !me || me.squad == null) {
      if (head) resetPanel();
      return;
    }
    if (!head) {
      head = document.createElement('div');
      head.className = 'h';
      head.append(document.createTextNode(''), document.createElement('small'));
      panel.append(head);
    }
    const list = state.players
      .filter((p) => p.team === me.team && p.squad === me.squad)
      .sort((a, b) => (a.id === me.id ? -1 : b.id === me.id ? 1 : a.id - b.id));
    setText(head.firstChild, SQUADS[me.squad] + ' ');
    setText(head.lastChild, list.length + '/4 · ' + ROLES[me.role ?? 0].name);
    const seen = new Set();
    for (const p of list) {
      seen.add(p.id);
      let r = rows.get(p.id);
      if (!r) {
        const el = document.createElement('div');
        el.className = 'm';
        el.innerHTML = '<span class="g"></span><span class="n"></span><span class="hp"><s></s><i></i><b>CAÍDO</b></span>';
        r = { el, g: el.children[0], n: el.children[1], bar: el.querySelector('i'), ghost: el.querySelector('s'), hp: -1, until: 0 };
        rows.set(p.id, r);
      }
      const dead = p.hp <= 0,
        hp = Math.max(0, Math.min(100, Math.round(p.hp))),
        now = performance.now();
      setText(r.g, ROLES[p.role ?? 0].glyph);
      setText(r.n, p.name);
      if (r.hp !== hp) {
        // Brillo corto al curarse (vuelve de caído o recupera vida), sin reiniciar la fila.
        if (r.hp >= 0 && hp > r.hp && !dead) r.until = now + 450;
        const v = (hp / 100).toFixed(3);
        r.bar.style.setProperty('--v', v);
        r.ghost.style.setProperty('--v', v);
        r.hp = hp;
      }
      toggle(r.el, 'dead', dead);
      toggle(r.el, 'low', !dead && p.hp < 40);
      toggle(r.el, 'me', p.id === me.id);
      toggle(r.el, 'heal', now < r.until);
    }
    for (const [id, r] of rows)
      if (!seen.has(id)) {
        r.el.remove();
        rows.delete(id);
      }
    // Solo se reacomoda el DOM si entró, salió o cambió de lugar alguien.
    const want = list.map((p) => p.id).join(',');
    if (want !== order) {
      order = want;
      let prev = head;
      for (const p of list) {
        const el = rows.get(p.id).el;
        if (prev.nextSibling !== el) prev.after(el);
        prev = el;
      }
    }
  }
  function toast(text, kind) {
    const el = document.createElement('div');
    el.className = kind;
    el.textContent = text;
    toasts.append(el);
    while (toasts.children.length > 3) toasts.firstChild.remove();
    setTimeout(() => el.remove(), 1900);
  }
  return {
    open,
    close,
    frame,
    squadPanel,
    returnFromArmory,
    toast,
    refresh: () => ((lastRole = -1), paint()),
    get visible() {
      return !root.hidden;
    },
    get mode() {
      return mode;
    },
    reviving(name) {
      savedBy = name + ' TE ESTÁ REANIMANDO';
      savedUntil = performance.now() + 2500;
    },
    clearPanel() {
      resetPanel();
      toasts.replaceChildren();
    },
  };
}
