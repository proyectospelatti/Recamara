// Panel de la práctica en solitario: cuántos soldados por bando y qué tan difíciles son los bots.
// Se abre al tocar PRÁCTICA EN SOLITARIO y recuerda la última elección. El estilo vive acá para
// no pisarse con el menú ni con el HUD.
const SIZES = [
  { n: 1, label: 'SOLO', note: 'Campo libre, sin bots' },
  { n: 4, label: '4 VS 4', note: 'Escaramuza' },
  { n: 8, label: '8 VS 8', note: 'Dos escuadrones' },
  { n: 12, label: '12 VS 12', note: 'Tres escuadrones' },
  { n: 16, label: '16 VS 16', note: 'Valle completo' },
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
let root = null,
  onStart = null,
  size = 8,
  level = 1;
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
    '<div class="psHead"><svg><use href="#badge"/></svg> COTA 17 <i></i> ENTRENAMIENTO</div>' +
    '<h2 class="psTitle">PRÁCTICA EN SOLITARIO<span>Partida local contra bots que toman zonas, se cubren y te buscan.</span></h2>' +
    '<div class="psLabel">TROPAS POR BANDO</div><div class="psSizes">' +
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
    '</div><div class="psFoot"><div class="psHint"></div><button type="button" class="psBack">VOLVER</button>' +
    '<button type="button" class="psGo"><span>DESPLEGAR</span><svg><use href="#play"/></svg></button></div></div>';
  document.body.append(root);
  root.addEventListener('click', (e) => {
    const s = e.target.closest('.psSize'),
      l = e.target.closest('.psLevel');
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
  root.querySelectorAll('.psSize').forEach((b) => b.classList.toggle('on', Number(b.dataset.n) === size));
  root.querySelectorAll('.psLevel').forEach((b) => {
    b.classList.toggle('on', Number(b.dataset.l) === level);
    b.disabled = size <= 1;
    b.style.opacity = size <= 1 ? '.4' : '';
  });
  const touch = matchMedia('(pointer:coarse)').matches;
  root.querySelector('.psHint').innerHTML =
    size <= 1
      ? 'Sin bots: para recorrer el valle y probar armas.'
      : 'Vos vas en el bando <b>AZUL</b> con ' + (size - 1) + ' compañeros contra ' + size + ' rivales.' +
        (touch && size > 8 ? ' En el celular rinde mejor hasta <b>8 VS 8</b>.' : '');
}
function start() {
  write('botsN', size);
  write('botsLevel', level);
  close();
  onStart?.({ n: size > 1 ? size : 0, level });
}
function close() {
  if (root) root.hidden = true;
}
// Abre el panel; al desplegar llama a go({ n, level }).
export function openPracticeSetup(go) {
  if (!root) build();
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
