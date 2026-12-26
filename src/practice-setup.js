import { GARAGE, cleanGarage } from './shared.js';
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
.psSize .side{display:flex;flex-wrap:wrap;gap:2px;width:3.3rem}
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
.psCars{display:none;gap:.45rem;grid-template-columns:1fr}
#practiceSetup.cars .psCard>:not(.psHead,.psTitle,.psCars,.psFoot){display:none!important}
#practiceSetup.cars .psCars{display:grid}
.psCar{display:grid;grid-template-columns:6.4rem 1fr auto;align-items:center;gap:.4rem 1rem;padding:.4rem .8rem .4rem .5rem;border:1px solid #ffffff22;background:#0f1718d0;
 animation:psCardIn .4s cubic-bezier(.2,.9,.25,1.1) both;animation-delay:calc(var(--i)*.05s);transition:border-color .25s,background .3s}
.psCar.on{border-color:#efb85c66;background:linear-gradient(100deg,#efb85c1c,#0f1718e0 45%)}
.psCar svg{width:6rem;height:2.7rem;fill:#8b948a;stroke:none;transition:fill .3s,transform .3s}
.psCar.on svg{fill:var(--gold)}
.psCar:not(.on) svg{opacity:.45;transform:translateX(-.3rem)}
.psCar b{display:block;font:800 1.2rem/1.1 Narrow;letter-spacing:.09em}
.psCar .t{display:grid;grid-template-columns:1fr 3.6rem;align-items:center;gap:.7rem;transition:opacity .25s}
.psCar:not(.on) .t{opacity:.25;pointer-events:none}
.psCar input{width:100%;height:2rem;margin:0;accent-color:#efb85c;cursor:pointer}
.psCar output{font:700 1.05rem Narrow;letter-spacing:.04em;color:var(--gold);text-align:right}
.psCar .sw{min-width:5.6rem;min-height:2.7rem;border:1px solid #ffffff30;background:#0a1011;color:#b9c0b7;font:700 .95rem Narrow;letter-spacing:.12em;cursor:pointer}
.psCar.on .sw{border-color:var(--gold);color:var(--gold)}
.psCarsBtn,.psArs{height:3rem;padding:0 1rem;border:1px solid #efb85c66;background:#0f1718;color:var(--gold);font:700 1rem Narrow;letter-spacing:.14em;cursor:pointer}
.psArs{color:#e6ddc6;border-color:#ffffff2e;white-space:nowrap}
.psArs[aria-pressed=true]{color:var(--gold);border-color:var(--gold)}
.psCarsBtn:hover,.psArs:hover{background:#1c2829}
#practiceSetup.cars .psArs,#practiceSetup.cars .psCarsBtn,#practiceSetup.cars .psGo{display:none}
.psReset{display:none;height:3rem;padding:0 1rem;border:1px solid #ffffff30;background:none;color:#b9c0b7;font:700 .9rem Narrow;letter-spacing:.14em;cursor:pointer}
#practiceSetup.cars .psReset{display:block}
.psFoot{display:flex;align-items:center;gap:.8rem;flex-wrap:wrap}
.psHint{flex:1;min-width:12rem;font-size:.78rem;letter-spacing:.05em;color:#b9c0b7}
.psHint b{color:var(--gold);font-weight:600}
.psBack{height:3rem;padding:0 1.2rem;border:1px solid #ffffff30;background:#0f1718;color:#dfe2d8;font:700 1rem Narrow;letter-spacing:.18em;cursor:pointer}
.psBack:hover{background:#1c2829}
.psGo{position:relative;margin-left:auto;min-width:14rem;height:3rem;display:flex;align-items:center;justify-content:center;gap:.7rem;padding:0 1.4rem;border:0;cursor:pointer;
 font:800 1.25rem Narrow;letter-spacing:.2em;color:#16130b;overflow:hidden;background:linear-gradient(90deg,#efb85c,#f4cf86);
 clip-path:polygon(.8rem 0,100% 0,calc(100% - .8rem) 100%,0 100%)}
.psGo:before{content:'';position:absolute;inset:0;background:linear-gradient(105deg,transparent 30%,#ffffff70 50%,transparent 70%);transform:translateX(-120%);animation:psSweep 2.4s ease-in-out .8s infinite}
.psGo svg{width:1.4rem;height:1.4rem;stroke:#16130b;stroke-width:2.6;fill:none;transition:transform .2s}
.psGo:hover svg{transform:translateX(.3rem)}
/* Teléfonos chicos: el pie entra en un solo renglón. */
@media (max-width:640px){.psFoot{gap:.45rem}.psHint{min-width:0;font-size:.7rem}.psBack{padding:0 .7rem;letter-spacing:.08em}.psGo{min-width:9.5rem;padding:0 .9rem;letter-spacing:.1em}}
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
export const ART = {
  ceniza:
    '<svg viewBox="0 0 320 90" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="ac" x2="0" y2="1"><stop stop-color="#6f7f88"/><stop offset="1" stop-color="#e0c39a"/></linearGradient></defs><rect width="320" height="90" fill="url(#ac)"/><path d="M212 40q-8-10 2-16t-2-14 12-12h34q-8 10-14 14t0 12-10 12-6 8z" fill="#3a3734" opacity=".55"/><path d="M0 58V44h16V34h20v12h14v-8h18v20zM252 58V38h14v-8h16v14h12V34h26v24z" fill="#8d8a80"/><path d="M58 90V30l8-4 6 5 9-7 7 6h14v60z" fill="#b5aa98"/><path d="M112 90V46h34l5 6 6-3 5 9 7 3v29z" fill="#a0604a"/><path d="M182 90V52h44v38z" fill="#c9b58c"/><path d="M178 53l26-13 26 13z" fill="#7d4433"/><path d="M66 40h8v10h-8zM82 40h8v10h-8zM66 58h8v10h-8zM82 58h8v10h-8zM120 56h9v10h-9zM136 56h9v10h-9zM190 62h9v10h-9zM209 62h9v10h-9z" fill="#262320"/><path d="M0 80q80-6 160-2t160-2v14H0z" fill="#4a4844"/><path d="M20 78l8-8h22l9 6 9 2v4H18zM238 80l6-7h16l5 5 10 1v5h-38z" fill="#2c2623"/><path d="M96 84l10-9 9 4 9-6 12 11zM150 85l8-6 7 3 8-5 9 8z" fill="#8f877a"/></svg>',
  istmo:
    '<svg viewBox="0 0 320 90" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="ai" x2="0" y2="1"><stop stop-color="#6f9db8"/><stop offset="1" stop-color="#e3dcc4"/></linearGradient><linearGradient id="am" x2="0" y2="1"><stop stop-color="#5d93a3"/><stop offset="1" stop-color="#1f4653"/></linearGradient></defs><rect width="320" height="90" fill="url(#ai)"/><path d="M0 52Q50 30 96 46T190 40T320 50V90H0z" fill="#7d8f88"/><path d="M0 60Q60 44 130 56T250 60L320 64V90H0z" fill="#4d6647"/><path d="M0 72Q90 58 176 68T320 66V90H0z" fill="url(#am)"/><path d="M0 74Q60 64 120 76T210 90H0z" fill="#c9b98c"/><path d="M259 66l4-46h10l4 46z" fill="#efe9d8"/><path d="M260.300 52h15.400l.9 8h-17z" fill="#a8432f"/><path d="M262 20v-7q6-5 12 0v7z" fill="#2c3638"/><path d="M274 15L320 4v19z" fill="#fff3c0" opacity=".45"/><path d="M40 62l12-7 12 7v9H40zM70 60l9-6 9 6v11H70z" fill="#e7d9bb"/><path d="M38 62l14-9 14 9zM68 60l11-8 11 8z" fill="#96482f"/><path d="M176 76h34l-5 7h-24zM190 76V62l10 12z" fill="#22312f"/></svg>',
  valle:
    '<svg viewBox="0 0 320 90" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="av" x2="0" y2="1"><stop stop-color="#5f8fb5"/><stop offset="1" stop-color="#d9dcc6"/></linearGradient></defs><rect width="320" height="90" fill="url(#av)"/><path d="M0 58 40 34 78 52 120 26 170 54 214 32 262 55 320 30V90H0z" fill="#7f97a0"/><path d="M0 68q80-22 160-6t160-8v36H0z" fill="#6f8447"/><path d="M0 78q90-14 170-4t150-6v22H0z" fill="#4c6433"/><g class="sails"><path d="M236 34 262 20M236 34 222 8M236 34 210 48M236 34 250 60" stroke="#5a4330" stroke-width="3"/></g><path d="M228 72 231 36q5-8 10 0l3 36z" fill="#eadfc4"/><path d="M229 37 236 26l7 11z" fill="#8a4a35"/><path d="M60 76V62l14-9 14 9v14z" fill="#e8d8b8"/><path d="M56 63 74 51l18 12z" fill="#a8523a"/><path d="M100 78V66l11-7 11 7v12z" fill="#dcb48f"/><path d="M97 67l14-9 14 9z" fill="#9a4b36"/><circle cx="150" cy="66" r="9" fill="#3f5a2c"/><circle cx="160" cy="70" r="8" fill="#4d6b33"/></svg>',
  quebrada:
    '<svg viewBox="0 0 320 90" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="aq" x2="0" y2="1"><stop stop-color="#4d88a8"/><stop offset="1" stop-color="#f0cf9c"/></linearGradient></defs><rect width="320" height="90" fill="url(#aq)"/><circle cx="70" cy="28" r="9" fill="#fff0c8"/><path d="M0 60 22 34H70L86 56 128 60 150 30H206L226 58 262 40H320V90H0z" fill="#c98c5e"/><path d="M0 72q70-14 150-3t170-7v28H0z" fill="#dba873"/><path d="M52 80V60H96V80zM104 82V54h34v28zM206 81V62h46v19z" fill="#c17a52"/><path d="M60 66h7v7h-7zM80 66h8v14h-8zM112 62h7v7h-7zM125 62h7v7h-7zM214 68h8v7h-8zM236 67h8v14h-8z" fill="#4b2d1e"/><path d="M168 82V34h22v48z" fill="#d79a68"/><path d="M165 34v-7h5v4h4v-4h5v4h4v-4h5v4h5v3z" fill="#d79a68"/><path d="M175 44h8v11h-8z" fill="#4b2d1e"/><g class="palm"><path d="M284 82q-2-18 2-34" stroke="#6a4a30" stroke-width="3" fill="none"/><path d="M286 48q-14-8-24 4 12-5 24-4 12-10 24 2-12-3-24-2-6-14-18-14 12 4 18 14 6-13 19-10-12 2-19 10z" fill="#4f7436"/></g></svg>',
};
// Reaparición de vehículos: nombre, silueta y segundos de cada tipo (0: no aparece).
const CARS = [
  { k: 'quad', name: 'CUATRICICLO', art: 'M10 32a7 7 0 1 0 14 0 7 7 0 1 0-14 0zM56 32a7 7 0 1 0 14 0 7 7 0 1 0-14 0zM12 24q6-7 14-3l5 3h16l6-6q9-3 16 6l-2 2q-8-6-14 2l-3 4H27q-3-8-13-5zM44 20l5-8 5 1-4 8z' },
  { k: 'jeep', name: '4×4', art: 'M10 33a7 7 0 1 0 14 0 7 7 0 1 0-14 0zM60 33a7 7 0 1 0 14 0 7 7 0 1 0-14 0zM4 31V20l3-3 2-10h34l8 10 24 3 4 4v7h-5q-3-8-10-8t-11 8H27q-3-8-10-8T8 31zM14 10l-1 7h13v-7zM29 10v7h16l-5-7z' },
  { k: 'truck', name: 'CAMIONETA 12,7', art: 'M10 34a7 7 0 1 0 14 0 7 7 0 1 0-14 0zM62 34a7 7 0 1 0 14 0 7 7 0 1 0-14 0zM3 32V21h34l3-9h15l8 9 16 2 3 4v5h-5q-3-8-11-8t-11 8H28q-3-8-11-8T7 32zM43 14l-2 7h17l-5-7zM19 20v-6l-4-4 26-3v2l-20 3 3 8z' },
  { k: 'cargo', name: 'CAMIÓN DE CARGA', only: 'istmo', art: 'M7 34a6 6 0 1 0 12 0 6 6 0 1 0-12 0zM48 34a6 6 0 1 0 12 0 6 6 0 1 0-12 0zM62 34a6 6 0 1 0 12 0 6 6 0 1 0-12 0zM2 32v-9l9-3 5-9h11v21h-6q-2-6-8-6t-7 6zM18 14l-4 6h9v-6zM30 9q22-5 46 0v23h-3q-2-5-6-5t-7 5q-2-5-6-5t-7 5H30z' },
  { k: 'ifv', name: 'BLINDADO LIVIANO', art: 'M8 29h68l4 5-6 6H12l-7-6zM6 27l5-9h16l3-7h22l4 5 26-1v2l-26 2-1 3 20 1 6 4zM14 34a2.6 2.6 0 1 0 .1 0zM26 34a2.6 2.6 0 1 0 .1 0zM38 34a2.6 2.6 0 1 0 .1 0zM50 34a2.6 2.6 0 1 0 .1 0zM62 34a2.6 2.6 0 1 0 .1 0z' },
  { k: 'tank', name: 'TANQUE PESADO', art: 'M4 28h76l4 5-8 8H12l-9-8zM5 26l6-6h12l3-9q2-3 6-3h18q5 0 6 5l33 0v4l-33 1v2h20l8 6zM36 8V5h8v3z' },
];
let garage = null;
const readGarage = () => {
  try {
    return cleanGarage(JSON.parse(localStorage.getItem('c17.vehiculos') || '{}'));
  } catch {
    return cleanGarage();
  }
};
const clock = (s) => (s < 60 ? s + ' s' : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'));
let root = null,
  onStart = null,
  size = 8,
  level = 1,
  map = mapId,
  online = false,
  lan = false, // sala para el mismo wifi: se elige también el mapa
  together = true,
  bloqueos = false;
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
    '</div><div class="psCars">' +
    CARS.map(
      (c, i) =>
        '<div class="psCar" data-k="' + c.k + '" style="--i:' + i + '"><svg viewBox="0 0 88 44" aria-hidden="true"><path fill-rule="evenodd" d="' + c.art + '"/></svg><div><b>' + c.name + '</b>' +
        '<div class="t"><input type="range" min="10" max="240" step="5" aria-label="Segundos para reaparecer: ' + c.name + '"><output></output></div></div>' +
        '<button type="button" class="sw"></button></div>',
    ).join('') +
    '</div><div class="psFoot"><div class="psHint"></div><button type="button" class="psReset">VALORES NORMALES</button><button type="button" class="psArs"></button><button type="button" class="psCarsBtn">VEHÍCULOS</button><button type="button" class="psBack">VOLVER</button>' +
    '<button type="button" class="psGo"><span>DESPLEGAR</span><svg><use href="#play"/></svg></button></div></div>';
  document.body.append(root);
  root.addEventListener('input', (e) => {
    const c = e.target.closest('.psCar');
    if (c) (garage[c.dataset.k] = Number(e.target.value)), saveGarage(), refreshCars();
  });
  root.addEventListener('click', (e) => {
    const sw = e.target.closest('.sw');
    if (sw) {
      const k = sw.closest('.psCar').dataset.k;
      garage[k] = garage[k] ? 0 : GARAGE[k];
      saveGarage();
      return refreshCars();
    }
    if (e.target.closest('.psReset')) return (garage = cleanGarage()), saveGarage(), refreshCars();
    if (e.target.closest('.psArs')) return (bloqueos = !bloqueos), write('botsBloqueos', bloqueos ? 1 : 0), refresh();
    if (e.target.closest('.psCarsBtn')) return root.classList.add('cars'), refresh();
    if (e.target.closest('.psBack') && root.classList.contains('cars')) return root.classList.remove('cars'), refresh();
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
function saveGarage() {
  try {
    localStorage.setItem('c17.vehiculos', JSON.stringify(garage));
  } catch {}
}
function refreshCars() {
  for (const c of root.querySelectorAll('.psCar')) {
    const s = garage[c.dataset.k],
      only = CARS.find((q) => q.k === c.dataset.k).only;
    c.style.display = only && only !== map ? 'none' : '';
    c.classList.toggle('on', s > 0);
    c.querySelector('.sw').textContent = s ? 'APARECE' : 'NO APARECE';
    c.querySelector('.sw').setAttribute('aria-pressed', s ? 'true' : 'false');
    c.querySelector('output').textContent = s ? clock(s) : '—';
    if (s) c.querySelector('input').value = s;
  }
}
function refresh() {
  root.querySelector('.psKind').textContent = lan ? 'MISMO WIFI' : online ? 'EN LÍNEA' : 'ENTRENAMIENTO';
  root.querySelector('.psTitle').innerHTML = lan
    ? 'CREAR PARTIDA<span>Los bots completan los dos bandos. Cada amigo que entra reemplaza a uno.</span>'
    : online
    ? 'ONLINE CON BOTS<span>Los bots completan los dos bandos. Cada persona que entra reemplaza a uno. Elige quien abre la sala.</span>'
    : 'PRÁCTICA EN SOLITARIO<span>Partida local contra bots que toman zonas, se cubren y te buscan.</span>';
  root.querySelectorAll('.psLocal,.psMaps').forEach((b) => (b.style.display = online && !(lan && window.C17Red) ? 'none' : ''));
  root.querySelectorAll('.psNet').forEach((b) => (b.style.display = online ? '' : 'none'));
  root.querySelectorAll('.psSide').forEach((b) => b.classList.toggle('on', (b.dataset.t === '1') === together));
  if (online && size < 2) size = 8;
  root.classList.toggle('net', online);
  // En la práctica está todo a mano para probar; quien quiera, la juega con los desbloqueos de verdad.
  const ars = root.querySelector('.psArs');
  ars.style.display = online || root.classList.contains('cars') ? 'none' : '';
  ars.textContent = bloqueos ? 'ARSENAL: POR RANGO' : 'ARSENAL: TODO LIBRE';
  ars.setAttribute('aria-pressed', bloqueos);
  root.querySelectorAll('.psMap').forEach((b) => b.classList.toggle('on', b.dataset.map === map));
  const mio = online && !(lan && window.C17Red) ? mapId : map;
  root.querySelectorAll('.psSize').forEach((b) => (b.classList.toggle('on', Number(b.dataset.n) === size), (b.style.display = online && b.dataset.n === '1' ? 'none' : '')));
  root.querySelector('.psCarsBtn').style.display = MAPS[mio].aPie ? 'none' : '';
  root.querySelectorAll('.psLevel').forEach((b) => {
    b.classList.toggle('on', Number(b.dataset.l) === level);
    b.disabled = size <= 1;
    b.style.opacity = size <= 1 ? '.4' : '';
  });
  if (root.classList.contains('cars')) {
    root.querySelector('.psTitle').innerHTML = 'VEHÍCULOS<span>Cuánto tarda en volver cada uno después de destruido, y cuáles se usan en la partida.</span>';
    root.querySelector('.psHint').textContent = 'Vale para los dos bandos.';
    return refreshCars();
  }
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
  onStart?.(online ? { n: size, level, together, garage, ...(lan ? { map } : {}) } : { n: size > 1 ? size : 0, level, map, garage, bloqueos });
}
function close() {
  if (root) root.hidden = true;
}
// Abre el panel; al desplegar llama a go({ n, level }).
export function openPracticeSetup(go, net = false) {
  if (!root) build();
  online = !!net;
  lan = net === 'lan';
  map = mapId;
  garage = readGarage();
  root.classList.remove('cars');
  together = read('botsJuntos', 1) !== 0;
  bloqueos = read('botsBloqueos', 0) === 1;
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
