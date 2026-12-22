import { MAPS, mapId } from './map.js';
// Panel de la práctica en solitario: cuántos soldados por bando y qué tan difíciles son los bots.
// Se abre al tocar PRÁCTICA EN SOLITARIO y recuerda la última elección. El estilo vive acá para
// no pisarse con el menú ni con el HUD.
const SIZES = [
  { n: 1, label: 'SOLO', note: 'Campo libre, sin bots' },
  { n: 4, label: '4 VS 4', note: 'Escaramuza' },
  { n: 8, label: '8 VS 8', note: 'Dos escuadrones' },
  { n: 12, label: '12 VS 12', note: 'Tres escuadrones' },
  { n: 16, label: '16 VS 16', note: 'Mapa completo' },
];
const LEVELS = [
  { name: 'RECLUTA', text: 'Tardan en reaccionar y tiran ráfagas largas. Para aprender el mapa.', bars: 1 },
  { name: 'SOLDADO', text: 'Se cubren, flanquean y tiran granadas. Una partida pareja.', bars: 2 },
  { name: 'VETERANO', text: 'Reaccionan rápido, adelantan al blanco y castigan cada error.', bars: 3 },
];
const CSS = `
#practiceSetup{position:absolute;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;
 background:radial-gradient(ellipse 70% 65% at 50% 45%,#0b1415d0,#060a0bf4);animation:psVeil .3s ease-out}
#practiceSetup[hidden]{display:none}
.psCard{position:relative;width:min(58rem,96vw);max-height:96dvh;overflow:auto;display:grid;gap:.9rem;padding:1.1rem 1.5rem 1.2rem;
 background:linear-gradient(180deg,#141e1ff2,#0b1213f7);border:1px solid #ffffff1c;
 clip-path:polygon(0 0,calc(100% - 1.5rem) 0,100% 1.5rem,100% 100%,1.5rem 100%,0 calc(100% - 1.5rem));
 animation:psRise .45s cubic-bezier(.2,.9,.25,1.12)}
.psCard:before{content:'';position:absolute;left:0;top:0;width:100%;height:3px;background:linear-gradient(90deg,#84d5fa,#efb85c 50%,#ff9e71)}
.psHead{display:flex;align-items:center;gap:.7rem;font:700 1.02rem Narrow;letter-spacing:.2em;color:var(--gold)}
.psHead svg{width:2.1rem;height:1.6rem}
.psHead i{flex:1;height:1px;background:linear-gradient(90deg,#efb85c88,transparent)}
.psTitle{margin:0;font:800 2.6rem/.9 Narrow;letter-spacing:.03em;color:#f6f5ec}
.psTitle span{display:block;margin-top:.35rem;font:600 .85rem Barlow,sans-serif;letter-spacing:.06em;color:#b9c0b7}
.psLabel{font:700 .78rem Narrow;letter-spacing:.24em;color:#a9b2a8;display:flex;align-items:center;gap:.6rem}
.psLabel:after{content:'';flex:1;height:1px;background:#ffffff14}
.psSizes{display:grid;grid-template-columns:repeat(5,1fr);gap:.5rem}
.psSize{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:.25rem;padding:.6rem .7rem .65rem;text-align:left;
 border:1px solid #ffffff22;background:#0f1718d0;color:#dfe2d8;overflow:hidden;cursor:pointer;
 opacity:0;animation:psCardIn .45s cubic-bezier(.2,.9,.25,1.1) forwards;animation-delay:calc(.08s + var(--i)*.05s);
 transition:border-color .25s,transform .18s,background .3s}
.psSize:hover{transform:translateY(-2px);border-color:#ffffff45}
.psSize b{font:800 1.45rem/1 Narrow;letter-spacing:.05em;white-space:nowrap}
.psSize small{font-size:.7rem;letter-spacing:.08em;color:#a9b2a8;white-space:nowrap}
.psSize .army{display:flex;align-items:center;gap:.35rem;height:1.1rem;margin-top:.15rem}
.psSize .side{display:flex;flex-wrap:wrap;gap:2px;width:2.7rem}
.psSize .side i{width:.34rem;height:.34rem;transform:scale(0);transition:transform .25s cubic-bezier(.2,1.6,.4,1)}
.psSize .side.a i{background:#84d5fa}.psSize .side.b i{background:#ff9e71}
.psSize .vs{font:700 .6rem Narrow;color:#ffffff55}
.psSize.on{border-color:var(--gold);background:linear-gradient(160deg,#efb85c24,#0f1718e0 55%)}
.psSize.on b{color:#fff3d6}
.psSize.on .side i{transform:scale(1);transition-delay:calc(var(--k)*18ms)}
.psSize:not(.on) .side i{transform:scale(.6);opacity:.35}
.psSize .sweep{position:absolute;inset:0;pointer-events:none;background:linear-gradient(105deg,transparent 35%,#ffffff22 50%,transparent 65%);transform:translateX(-120%)}
.psSize.on .sweep{animation:psSweep .9s ease-out}
#practiceSetup.net .psSizes{grid-template-columns:repeat(4,1fr)}
.psSides{display:grid;grid-template-columns:1fr 1fr;gap:.5rem}
.psSide{border:1px solid #ffffff1f;background:#141c1a;color:#dfe3d8;padding:.6rem .8rem;text-align:left;cursor:pointer;transition:border-color .18s,background .18s,transform .18s}
.psSide{display:block;min-width:0}
.psSide b{display:block;font:700 1.05rem Narrow;letter-spacing:.08em}
.psSide small{display:block;color:#9fa99f;font-size:.78rem}
.psSide:hover{transform:translateY(-2px);background:#1b2622}
.psSide.on{border-color:#e0b04a;background:linear-gradient(100deg,#e0b04a2b,#141c1a 70%)}
.psLevels{display:grid;grid-template-columns:repeat(3,1fr);gap:.5rem}
.psLevel{position:relative;display:grid;grid-template-columns:1fr auto;grid-template-rows:auto auto;gap:.3rem .6rem;align-items:center;
 padding:.65rem .8rem .7rem;text-align:left;border:1px solid #ffffff22;background:#0f1718d0;color:#dfe2d8;cursor:pointer;overflow:hidden;
 opacity:0;animation:psCardIn .45s cubic-bezier(.2,.9,.25,1.1) forwards;animation-delay:calc(.3s + var(--i)*.06s);
 transition:border-color .25s,transform .18s,background .3s}
.psLevel:hover{transform:translateY(-2px);border-color:#ffffff45}
.psLevel b{font:800 1.3rem/1 Narrow;letter-spacing:.1em}
.psLevel p{grid-column:1/-1;margin:0;font-size:.78rem;line-height:1.3;color:#b9c0b7}
.psLevel .chev{display:flex;gap:3px}
.psLevel .chev i{width:.55rem;height:.95rem;background:#ffffff1c;clip-path:polygon(0 0,60% 0,100% 50%,60% 100%,0 100%,40% 50%);transition:background .3s}
.psLevel.on{border-color:#ff9e71;background:linear-gradient(160deg,#ff9e7124,#0f1718e0 55%)}
.psLevel.on .chev i.f{background:#ff9e71;animation:psChev .5s ease-out both;animation-delay:calc(var(--k)*.08s)}
.psLevel.on p{color:#e3e6dd}
.psFoot{display:flex;align-items:center;gap:.8rem;flex-wrap:wrap}
.psHint{flex:1;min-width:12rem;font-size:.78rem;letter-spacing:.05em;color:#b9c0b7}
.psHint b{color:var(--gold);font-weight:600}
.psBack{height:3rem;padding:0 1.2rem;border:1px solid #ffffff30;background:#0f1718;color:#dfe2d8;font:700 1rem Narrow;letter-spacing:.18em;cursor:pointer}
.psBack:hover{background:#1c2829}
.psGo{position:relative;min-width:14rem;height:3rem;display:flex;align-items:center;justify-content:center;gap:.7rem;padding:0 1.4rem;border:0;cursor:pointer;
 font:800 1.25rem Narrow;letter-spacing:.2em;color:#16130b;overflow:hidden;background:linear-gradient(90deg,#efb85c,#f4cf86);
 clip-path:polygon(.8rem 0,100% 0,calc(100% - .8rem) 100%,0 100%)}
.psGo:before{content:'';position:absolute;inset:0;background:linear-gradient(105deg,transparent 30%,#ffffff70 50%,transparent 70%);transform:translateX(-120%);animation:psSweep 2.4s ease-in-out .8s infinite}
.psGo svg{width:1.4rem;height:1.4rem;stroke:#16130b;stroke-width:2.6;fill:none;transition:transform .2s}
.psGo:hover svg{transform:translateX(.3rem)}
.psMaps{display:grid;grid-template-columns:1fr 1fr;gap:.5rem}
.psMap{position:relative;display:grid;grid-template-columns:auto 1fr;align-items:end;gap:.1rem .7rem;height:6.2rem;padding:.55rem .8rem;text-align:left;overflow:hidden;
 border:1px solid #ffffff22;background:#0f1718;color:#f6f5ec;cursor:pointer;transition:border-color .25s,transform .18s}
.psMap svg{stroke:none;stroke-width:1;fill:#000;position:absolute;inset:0;width:100%;height:100%;opacity:.5;filter:saturate(.55);transition:opacity .35s,filter .35s,transform .6s}
.psMap:after{content:'';position:absolute;inset:0;background:linear-gradient(0deg,#0a1010e8,transparent 72%)}
.psMap b,.psMap small{position:relative;z-index:1;text-shadow:0 1px 4px #000}
.psMap b{font:800 1.5rem/1 Narrow;letter-spacing:.05em;white-space:nowrap}
.psMap small{justify-self:end;font-size:.78rem;color:#dfe2d8;text-align:right}
.psMap:hover{transform:translateY(-2px);border-color:#ffffff50}
.psMap.on{border-color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold)}
.psMap.on svg{opacity:1;filter:none;transform:scale(1.05)}
.psMap.on b{color:var(--gold)}
.psMap .sails{transform-origin:236px 34px;animation:psTurn 9s linear infinite}
.psMap .palm{transform-origin:284px 82px;animation:psSwayP 3.6s ease-in-out infinite alternate}
@keyframes psTurn{to{transform:rotate(360deg)}}
@keyframes psSwayP{from{transform:rotate(-2.5deg)}to{transform:rotate(2.5deg)}}
@keyframes psVeil{from{opacity:0}}
@keyframes psRise{from{opacity:0;transform:translateY(1.2rem) scale(.985)}}
@keyframes psCardIn{from{opacity:0;transform:translateY(.8rem)}to{opacity:1;transform:none}}
@keyframes psSweep{to{transform:translateX(120%)}}
@keyframes psChev{from{opacity:0;transform:translateX(-.4rem)}}
@media (max-width:760px),(max-height:520px){
 .psCard{padding:.8rem 1rem .9rem;gap:.65rem}
 .psTitle{font-size:2rem}
 .psSizes{grid-template-columns:repeat(5,minmax(0,1fr));gap:.35rem}
 .psSize{padding:.45rem .5rem}
 .psSize b{font-size:1.1rem}
 .psSize small{display:none}
 .psMap{height:4.3rem;padding:.4rem .6rem}
 .psMap b{font-size:1.15rem}
 .psMap small{font-size:.66rem}
 .psLevel p{font-size:.72rem}
}
@media (prefers-reduced-motion:reduce){#practiceSetup *{animation:none !important;opacity:1 !important}}
`;
const read = (k, d) => {
  try {
    const v = Number(localStorage.getItem('c17.' + k));
    return Number.isFinite(v) && localStorage.getItem('c17.' + k) !== null ? v : d;
  } catch {
    return d;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem('c17.' + k, String(v));
  } catch {}
};
// Viñetas de cada mapa, dibujadas a mano: el molino del valle y la torre de la quebrada.
const ART = {
  valle:
    '<svg viewBox="0 0 320 90" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="av" x2="0" y2="1"><stop stop-color="#5f8fb5"/><stop offset="1" stop-color="#d9dcc6"/></linearGradient></defs><rect width="320" height="90" fill="url(#av)"/><path d="M0 58 40 34 78 52 120 26 170 54 214 32 262 55 320 30V90H0z" fill="#7f97a0"/><path d="M0 68q80-22 160-6t160-8v36H0z" fill="#6f8447"/><path d="M0 78q90-14 170-4t150-6v22H0z" fill="#4c6433"/><g class="sails"><path d="M236 34 262 20M236 34 222 8M236 34 210 48M236 34 250 60" stroke="#5a4330" stroke-width="3"/></g><path d="M228 72 231 36q5-8 10 0l3 36z" fill="#eadfc4"/><path d="M229 37 236 26l7 11z" fill="#8a4a35"/><path d="M60 76V62l14-9 14 9v14z" fill="#e8d8b8"/><path d="M56 63 74 51l18 12z" fill="#a8523a"/><path d="M100 78V66l11-7 11 7v12z" fill="#dcb48f"/><path d="M97 67l14-9 14 9z" fill="#9a4b36"/><circle cx="150" cy="66" r="9" fill="#3f5a2c"/><circle cx="160" cy="70" r="8" fill="#4d6b33"/></svg>',
  quebrada:
    '<svg viewBox="0 0 320 90" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="aq" x2="0" y2="1"><stop stop-color="#4d88a8"/><stop offset="1" stop-color="#f0cf9c"/></linearGradient></defs><rect width="320" height="90" fill="url(#aq)"/><circle cx="70" cy="28" r="9" fill="#fff0c8"/><path d="M0 60 22 34H70L86 56 128 60 150 30H206L226 58 262 40H320V90H0z" fill="#c98c5e"/><path d="M0 72q70-14 150-3t170-7v28H0z" fill="#dba873"/><path d="M52 80V60H96V80zM104 82V54h34v28zM206 81V62h46v19z" fill="#c17a52"/><path d="M60 66h7v7h-7zM80 66h8v14h-8zM112 62h7v7h-7zM125 62h7v7h-7zM214 68h8v7h-8zM236 67h8v14h-8z" fill="#4b2d1e"/><path d="M168 82V34h22v48z" fill="#d79a68"/><path d="M165 34v-7h5v4h4v-4h5v4h4v-4h5v4h5v3z" fill="#d79a68"/><path d="M175 44h8v11h-8z" fill="#4b2d1e"/><g class="palm"><path d="M284 82q-2-18 2-34" stroke="#6a4a30" stroke-width="3" fill="none"/><path d="M286 48q-14-8-24 4 12-5 24-4 12-10 24 2-12-3-24-2-6-14-18-14 12 4 18 14 6-13 19-10-12 2-19 10z" fill="#4f7436"/></g></svg>',
};
let root = null,
  onStart = null,
  size = 8,
  level = 1,
  map = mapId,
  online = false,
  together = true;
function build() {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  root = document.createElement('section');
  root.id = 'practiceSetup';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Práctica en solitario');
  const pips = (n, cls) => '<div class="side ' + cls + '">' + Array.from({ length: 16 }, (_, k) => (k < n ? '<i style="--k:' + k + '"></i>' : '')).join('') + '</div>';
  root.innerHTML =
    '<div class="psCard">' +
    '<div class="psHead"><svg><use href="#badge"/></svg> COTA 17 <i></i> <span class="psKind"></span></div>' +
    '<h2 class="psTitle"></h2>' +
    '<div class="psLabel psLocal">MAPA</div><div class="psMaps">' +
    Object.entries(MAPS).map(([k, m]) => '<button type="button" class="psMap" data-map="' + k + '">' + ART[k] + '<b>' + m.title + '</b><small>' + m.note + '</small></button>').join('') +
    '</div><div class="psLabel">TROPAS POR BANDO</div><div class="psSizes">' +
    SIZES.map(
      (s, i) =>
        '<button type="button" class="psSize" data-n="' + s.n + '" style="--i:' + i + '"><span class="sweep"></span><b>' + s.label + '</b><small>' + s.note + '</small>' +
        '<div class="army">' + (s.n > 1 ? pips(s.n, 'a') + '<span class="vs">VS</span>' + pips(s.n, 'b') : pips(1, 'a')) + '</div></button>',
    ).join('') +
    '</div><div class="psLabel">BOTS</div><div class="psLevels">' +
    LEVELS.map(
      (l, i) =>
        '<button type="button" class="psLevel" data-l="' + i + '" style="--i:' + i + '"><b>' + l.name + '</b><span class="chev">' +
        [0, 1, 2].map((k) => '<i class="' + (k < l.bars ? 'f' : '') + '" style="--k:' + k + '"></i>').join('') +
        '</span><p>' + l.text + '</p></button>',
    ).join('') +
    '</div><div class="psLabel psNet">PERSONAS</div><div class="psSides psNet">' +
    '<button type="button" class="psSide" data-t="1"><b>MISMO BANDO</b><small>Todos juntos contra los bots</small></button>' +
    '<button type="button" class="psSide" data-t="0"><b>REPARTIDAS</b><small>Personas y bots en los dos bandos</small></button>' +
    '</div><div class="psFoot"><div class="psHint"></div><button type="button" class="psBack">VOLVER</button>' +
    '<button type="button" class="psGo"><span>DESPLEGAR</span><svg><use href="#play"/></svg></button></div></div>';
  document.body.append(root);
  root.addEventListener('click', (e) => {
    const s = e.target.closest('.psSize'),
      l = e.target.closest('.psLevel');
    const mp = e.target.closest('.psMap'),
      side = e.target.closest('.psSide');
    if (side) (together = side.dataset.t === '1'), refresh();
    if (mp) (map = mp.dataset.map), refresh();
    if (s) (size = Number(s.dataset.n)), refresh();
    if (l) (level = Number(l.dataset.l)), refresh();
    if (e.target.closest('.psBack') || e.target === root) close();
    if (e.target.closest('.psGo')) start();
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
    else if (e.key === 'Enter' && !e.target.closest('.psBack')) (e.preventDefault(), start());
  });
}
function refresh() {
  root.querySelector('.psKind').textContent = online ? 'EN LÍNEA' : 'ENTRENAMIENTO';
  root.querySelector('.psTitle').innerHTML = online
    ? 'ONLINE CON BOTS<span>Los bots completan los dos bandos. Cada persona que entra reemplaza a uno. Elige quien abre la sala.</span>'
    : 'PRÁCTICA EN SOLITARIO<span>Partida local contra bots que toman zonas, se cubren y te buscan.</span>';
  root.querySelectorAll('.psLocal,.psMaps').forEach((b) => (b.style.display = online ? 'none' : ''));
  root.querySelectorAll('.psNet').forEach((b) => (b.style.display = online ? '' : 'none'));
  root.querySelector('.psSize[data-n="1"]').style.display = online ? 'none' : '';
  root.querySelectorAll('.psSide').forEach((b) => b.classList.toggle('on', (b.dataset.t === '1') === together));
  if (online && size < 2) size = 8;
  root.classList.toggle('net', online);
  root.querySelectorAll('.psMap').forEach((b) => b.classList.toggle('on', b.dataset.map === map));
  root.querySelectorAll('.psSize').forEach((b) => b.classList.toggle('on', Number(b.dataset.n) === size));
  root.querySelectorAll('.psLevel').forEach((b) => {
    b.classList.toggle('on', Number(b.dataset.l) === level);
    b.disabled = size <= 1;
    b.style.opacity = size <= 1 ? '.4' : '';
  });
  const touch = matchMedia('(pointer:coarse)').matches;
  root.querySelector('.psHint').innerHTML = online
    ? 'Hasta <b>32</b> soldados entre personas y bots.' + (touch && size > 8 ? ' En el celular rinde mejor hasta <b>8 VS 8</b>.' : '')
    : size <= 1
      ? 'Sin bots: para recorrer el mapa y probar armas.'
      : 'Vos vas en el bando <b>AZUL</b> con ' + (size - 1) + ' compañeros contra ' + size + ' rivales.' +
        (touch && size > 8 ? ' En el celular rinde mejor hasta <b>8 VS 8</b>.' : '');
}
function start() {
  write('botsN', size);
  write('botsLevel', level);
  close();
  if (online) write('botsJuntos', together ? 1 : 0);
  onStart?.(online ? { n: size, level, together } : { n: size > 1 ? size : 0, level, map });
}
function close() {
  if (root) root.hidden = true;
}
// Abre el panel; al desplegar llama a go({ n, level }).
export function openPracticeSetup(go, net = false) {
  if (!root) build();
  online = net;
  together = read('botsJuntos', 1) !== 0;
  onStart = go;
  size = SIZES.some((s) => s.n === read('botsN', 8)) ? read('botsN', 8) : 8;
  level = Math.min(2, Math.max(0, read('botsLevel', 1) | 0));
  refresh();
  root.hidden = false;
  // Reinicia las animaciones de entrada.
  for (const el of root.querySelectorAll('.psCard,.psSize,.psLevel')) {
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
  }
  root.querySelector('.psGo').focus({ preventScroll: true });
}
