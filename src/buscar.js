// BUSCAR SERVIDOR: la lista de partidas que otros jugadores tienen abiertas en sus equipos, y crear la propia.
// El radar no es adorno: cada punto es una partida, más lejos del centro cuanto más ping se espera, y hacia el lado del
// mundo donde está el anfitrión.
import { MAPS, mapId } from './map.js';
import { cleanGarage } from './shared.js';
import { ART } from './practice-setup.js';
import { ask, knock, cleanIce, guessPing, zone, zoneName, zoneSide, seal, local } from './salas.js';
import { reach, dial, online, STUN } from './enlace.js';
import { insist } from './insistir.js';
import { abiertos } from './presencia.js';
import { openRoom, proof, phone, PEOPLE } from './anfitrion.js';
import { CSS as CSS_REGLAS, cuantas, dibujar, normaPropia, vacias } from './reglas.js';
const LEVEL = ['RECLUTA', 'SOLDADO', 'VETERANO'],
  SHORT = { juntos: 'COOPERATIVO', bandos: 'DOS BANDOS', personas: 'SOLO PERSONAS' },
  MODES = {
    juntos: ['JUNTOS CONTRA BOTS', 'Todas las personas en el mismo bando.', '<path d="M4 20v-3a3 3 0 0 1 6 0v3M12 20v-3a3 3 0 0 1 6 0v3"/><circle cx="7" cy="10.500" r="2"/><circle cx="15" cy="10.500" r="2"/><path d="M22 6h9m-3-3 3 3-3 3M34 4v5M38 4v5M42 4v5"/>'],
    bandos: ['DOS BANDOS CON BOTS', 'Personas repartidas, los bots completan.', '<path d="M4 20v-3a3 3 0 0 1 6 0v3M34 20v-3a3 3 0 0 1 6 0v3"/><circle cx="7" cy="10.500" r="2"/><circle cx="37" cy="10.500" r="2"/><path d="M15 9h14m-3-3 3 3-3 3M18 6l-3 3 3 3M18 18h2M24 18h2"/>'],
    personas: ['SOLO PERSONAS', 'Sin bots. Empieza cuando son dos.', '<path d="M4 20v-3a3 3 0 0 1 6 0v3M34 20v-3a3 3 0 0 1 6 0v3"/><circle cx="7" cy="10.500" r="2"/><circle cx="37" cy="10.500" r="2"/><path d="M17 7l10 10M27 7L17 17"/>'],
  },
  STAGES = ['PREPARANDO EL EQUIPO', 'LLAMANDO AL ANFITRIÓN', 'ABRIENDO EL CAMINO', 'ENTRANDO'];
const LOCK = '<svg class="lk" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3M12 14.500v2.500"/></svg>';
const CSS = `
#srv{position:absolute;inset:0;z-index:31;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse 75% 70% at 38% 45%,#0b1a1cd6,#05090af7);animation:srvVeil .3s ease-out}
#srv .room .rules{display:block;margin-top:.15rem;font:700 .74rem/1.2 Narrow;letter-spacing:.06em;color:var(--gold);white-space:normal}
#srv .room .rules:empty{display:none}
#srv .room:has(.rules:not(:empty)){height:5.9rem}
#srv[hidden],#srv [hidden]{display:none!important}
#srv .card{position:relative;width:min(74rem,96vw);height:min(35.8rem,96dvh);display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:.8rem;padding:1.1rem 1.4rem 1rem;color:#e9ebe1;
 background:linear-gradient(180deg,#132023f5,#0a1213fa);border:1px solid #ffffff1c;clip-path:polygon(0 0,calc(100% - 1.6rem) 0,100% 1.6rem,100% 100%,1.6rem 100%,0 calc(100% - 1.6rem));animation:srvIn .42s cubic-bezier(.2,.9,.25,1.1)}
#srv .card:before{content:'';position:absolute;left:0;top:0;width:100%;height:3px;background:linear-gradient(90deg,#84d5fa,#efb85c 50%,#ff9e71)}
#srv button{font:800 1rem Narrow;letter-spacing:.1em;color:#e9ebe1;background:#132022;border:1px solid #ffffff2b;cursor:pointer;transition:border-color .2s,transform .15s,background .25s,color .2s}
#srv button:active{transform:scale(.975)}
#srv button:focus-visible,#srv input:focus-visible{outline:2px solid #84d5fa;outline-offset:2px}
#srv .top{display:flex;align-items:center;gap:1rem;padding-right:1.2rem}
#srv h2{margin:0;font:800 2.35rem/.95 Narrow;letter-spacing:.03em;color:#f6f5ec;white-space:nowrap}
#srv .sum{flex:1;min-width:0;font:600 .86rem/1.25 Barlow,sans-serif;letter-spacing:.02em;color:#a9b5ae;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#srv .sum b{color:#84d5fa;font-weight:600}
#srv .sum b.gold{color:var(--gold)}
#srv .new{display:flex;align-items:center;gap:.6rem;min-height:3.4rem;padding:0 1.3rem 0 1.1rem;color:#14100a;border:0;background:linear-gradient(100deg,#ffd98a,var(--gold));clip-path:polygon(.7rem 0,100% 0,calc(100% - .7rem) 100%,0 100%);font-size:1.16rem;white-space:nowrap}
#srv .new svg{width:1.3rem;height:1.3rem;fill:none;stroke:currentColor;stroke-width:3;stroke-linecap:round}
#srv .body{display:grid;grid-template-columns:15.6rem minmax(0,1fr);gap:1.3rem;min-height:0}
#srv aside{display:flex;flex-direction:column;gap:.7rem;min-height:0}
#srv .radar{position:relative;flex:none;width:14rem;height:14rem;margin:0 auto;border-radius:50%;background:radial-gradient(circle,#1c4a4a55,#0c1a1c 68%);box-shadow:inset 0 0 0 1px #84d5fa40,inset 0 0 2.4rem #0008}
#srv .radar i{position:absolute;inset:0;margin:auto;height:auto;border-radius:50%;border:1px solid #84d5fa2c;opacity:1;transform:none;background:none}
#srv .radar i:nth-of-type(1){width:33%;height:33%}#srv .radar i:nth-of-type(2){width:66%;height:66%}
#srv .radar u{position:absolute;inset:0;border-radius:50%;overflow:hidden}
#srv .radar u:before{content:'';position:absolute;inset:0;background:conic-gradient(from 0deg,transparent 0 72%,#84d5fa08 74%,#84d5fa66 99.500%,#d9f4ff 100%);animation:srvSweep 4s linear infinite}
#srv .radar u:after{content:'';position:absolute;inset:0;background:linear-gradient(#84d5fa22,#84d5fa22) 50% 0/1px 100% no-repeat,linear-gradient(#84d5fa22,#84d5fa22) 0 50%/100% 1px no-repeat}
#srv .radar small{position:absolute;left:50%;transform:translate(.25rem,-.1rem);font:600 .58rem Barlow,sans-serif;letter-spacing:.04em;color:#84d5fa99}
#srv .radar em{position:absolute;left:0;top:0;width:.72rem;height:.72rem;margin:-.36rem;border-radius:50%;background:#7fe07f;color:#7fe07f;transition:left .6s,top .6s,transform .25s}
#srv .radar em:after{content:'';position:absolute;inset:0;border-radius:50%;box-shadow:0 0 0 1px currentColor;animation:srvBlip 4s ease-out infinite;animation-delay:var(--d)}
#srv .radar em.mid{background:#f2cf5b;color:#f2cf5b}#srv .radar em.far{background:#ff8d66;color:#ff8d66}#srv .radar em.shut{opacity:.4}
#srv .radar em.on{transform:scale(1.9)}
#srv .radar .me{left:50%;top:50%;width:.5rem;height:.5rem;margin:-.25rem;background:#fff;border-radius:50%;position:absolute;box-shadow:0 0 .8rem #84d5fa}
#srv .cap{display:flex;align-items:center;gap:.5rem;font:700 .74rem Narrow;letter-spacing:.2em;color:#93a19b}
#srv .cap:after{content:'';flex:1;height:1px;background:#ffffff14}
#srv .maps{display:grid;grid-template-columns:1fr 1fr;gap:.35rem}
#srv .maps button,#srv .flags button{min-height:2.7rem;padding:0 .5rem;font-size:.86rem;letter-spacing:.08em;color:#b9c4bd;white-space:nowrap}
#srv .flags{display:grid;grid-template-columns:1fr 1fr;gap:.35rem}
#srv .maps .on,#srv .flags .on,#srv .opts .on{border-color:var(--gold);color:#ffe9bd;background:linear-gradient(150deg,#efb85c38,#132022 75%)}
#srv .list *,#srv .law *{touch-action:pan-y}
#srv .list{position:relative;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;gap:.45rem;padding:.1rem .5rem .1rem .1rem;scrollbar-width:thin;scrollbar-color:#84d5fa55 transparent;touch-action:pan-y;overscroll-behavior:contain}
#srv .room{position:relative;flex:none;display:grid;grid-template-columns:7.4rem minmax(0,1fr) 8.6rem 6.4rem 2.4rem;align-items:center;gap:0 .9rem;height:4.7rem;padding:0 .9rem 0 0;text-align:left;letter-spacing:.02em;overflow:hidden;border-color:#ffffff1f;background:#0e181adb;animation:srvRow .4s cubic-bezier(.2,.9,.25,1.1) backwards;animation-delay:var(--w,0s)}
#srv .room:before{content:'';position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--q,#7fe07f);transform-origin:50% 100%;transition:width .2s}
#srv .room:hover,#srv .room:focus-visible{border-color:#84d5fa88;background:#16272bea}
#srv .room:hover:before{width:6px}
#srv .room .pic{position:relative;height:100%;overflow:hidden;clip-path:polygon(0 0,100% 0,calc(100% - 1.4rem) 100%,0 100%)}
#srv .room .pic svg{position:absolute;inset:0;width:100%;height:100%;fill:#000;stroke:none;stroke-width:1;transition:transform .5s}
#srv .room:hover .pic svg{transform:scale(1.09)}
#srv .room b{display:block;font:800 1.34rem/1.1 Narrow;letter-spacing:.03em;color:#f6f5ec;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#srv .room small{display:block;margin-top:.22rem;font:600 .78rem/1.2 Barlow,sans-serif;letter-spacing:0;color:#a9b5ae;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#srv .room .who{display:flex;align-items:center;gap:.6rem;min-width:0}
#srv .room .seal{display:none;position:relative;overflow:hidden;flex:none;align-items:center;gap:.25rem;height:auto;width:auto;padding:.16rem .5rem .16rem .35rem;opacity:1;transform:none;font:800 .74rem/1 Narrow;letter-spacing:.14em;color:#14100a;background:linear-gradient(100deg,#ffe0a0,var(--gold));clip-path:polygon(.35rem 0,100% 0,calc(100% - .35rem) 100%,0 100%)}
#srv .room .seal svg{width:.95rem;height:.95rem;fill:none;stroke:currentColor;stroke-width:1.7}
#srv .room .seal:after{content:'';position:absolute;inset:0;background:linear-gradient(105deg,transparent 35%,#fff9 50%,transparent 65%);transform:translateX(-120%);animation:srvShine 4.5s ease-in-out infinite}
#srv .room.house .seal{display:flex}
#srv .room.house{border-color:#efb85c70;background:linear-gradient(100deg,#2a2414e6,#0e181adb 60%)}
#srv .room .crowd span{display:flex;gap:2px;height:.62rem;margin-bottom:.35rem}
#srv .room .crowd s{flex:1;max-width:.8rem;background:#ffffff1c;transform:skewX(-14deg);transition:background .4s}
#srv .room .crowd s.f{background:#84d5fa}
#srv .room .crowd s.b{background:#efb85c66}
#srv .room .crowd strong{white-space:nowrap}
#srv .room .crowd small{margin-top:.1rem;font-size:.7rem}
#srv .room .crowd strong{font:800 1rem Narrow;letter-spacing:.06em;color:#cfe9f5}
#srv .room .sig{display:grid;grid-template-columns:auto 1fr;align-items:end;gap:.1rem .45rem;color:var(--q,#7fe07f)}
#srv .room .sig svg{width:1.3rem;height:1.1rem;fill:currentColor;stroke:none}
#srv .room .sig strong{font:800 1.05rem/1 Narrow;color:inherit;letter-spacing:.02em}
#srv .room .sig small{grid-column:1/3;margin:0;font-size:.66rem;letter-spacing:.03em}
#srv .lk{width:1.35rem;height:1.35rem;fill:none;stroke:var(--gold);stroke-width:1.9;justify-self:end}
#srv .go{width:1.5rem;height:1.5rem;fill:none;stroke:#84d5fa;stroke-width:2.2;stroke-linecap:round;justify-self:end;transition:transform .2s}
#srv .room:hover .go{transform:translateX(.25rem)}
#srv .room.shut{opacity:.52;cursor:default}
#srv .room.shut .go{opacity:0}
#srv .bone{flex:none;height:4.7rem;border:1px solid #ffffff12;background:linear-gradient(100deg,#ffffff08 30%,#84d5fa1c 50%,#ffffff08 70%) 0 0/220% 100%;animation:srvBone 1.4s linear infinite;animation-delay:var(--w)}
#srv .none{margin:auto;max-width:27rem;text-align:center;font:600 .95rem/1.5 Barlow,sans-serif;color:#a9b5ae;animation:srvLine .4s ease-out}
#srv .none b{display:block;margin-bottom:.4rem;font:800 1.6rem Narrow;letter-spacing:.05em;color:#f6f5ec}
#srv .none button{display:block;margin:.9rem auto 0;min-height:3rem;padding:0 1.3rem}
#srv .foot{display:flex;align-items:center;gap:.9rem;padding-left:1rem}
#srv .say{flex:1;font:600 .9rem/1.3 Barlow,sans-serif;color:#a9b5ae;min-height:1.2rem}
#srv .say.bad{color:#ffb08d;padding:.45rem .8rem;border-left:3px solid #ff8d66;background:#ff8d661a;animation:srvLine .3s ease-out}
#srv .foot button{min-height:3.1rem;padding:0 1.4rem;letter-spacing:.14em}
#srv .foot .cta{display:flex;align-items:center;gap:.7rem;color:#14100a;border:0;background:linear-gradient(100deg,#ffd98a,var(--gold));clip-path:polygon(.7rem 0,100% 0,calc(100% - .7rem) 100%,0 100%);font-size:1.16rem;padding:0 1.8rem}
#srv .foot .cta svg{width:1.3rem;height:1.3rem;fill:none;stroke:currentColor;stroke-width:2.6}
#srv .make{display:grid;grid-template-columns:17rem minmax(0,1fr);gap:1.4rem;min-height:0}
#srv .land{display:grid;grid-template-rows:repeat(4,minmax(0,1fr));gap:.5rem;min-height:0}
#srv .land button{position:relative;overflow:hidden;text-align:left;padding:0 .8rem .5rem;display:flex;align-items:flex-end;animation:srvRow .4s cubic-bezier(.2,.9,.25,1.1) backwards;animation-delay:var(--w)}
#srv .land svg{position:absolute;inset:0;width:100%;height:100%;fill:#000;stroke:none;stroke-width:1;opacity:.45;filter:saturate(.5);transition:opacity .35s,filter .35s,transform .6s}
#srv .land button:after{content:'';position:absolute;inset:0;background:linear-gradient(0deg,#0a1010ec,transparent 75%)}
#srv .land b{position:relative;z-index:1;font:800 1.35rem/1 Narrow;letter-spacing:.05em;text-shadow:0 1px 4px #000}
#srv .land .on{border-color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold)}
#srv .land .on svg{opacity:1;filter:none;transform:scale(1.05)}
#srv .land .on b{color:var(--gold)}
#srv .form{display:flex;flex-direction:column;justify-content:space-between;gap:.55rem;min-height:0}
#srv .form>*{animation:srvLine .4s ease-out backwards;animation-delay:var(--w,.05s)}
#srv .form .cap{margin-bottom:.35rem}
#srv .form input{width:100%;height:3.1rem;padding:0 .9rem;background:#0a1213;border:1px solid #ffffff2e;color:#fff;font:600 1.12rem Barlow,sans-serif;letter-spacing:.01em}
#srv .modes{display:grid;grid-template-columns:repeat(3,1fr);gap:.5rem}
#srv .modes button{display:grid;gap:.25rem;padding:.55rem .75rem .6rem;text-align:left;align-content:start}
#srv .modes svg{width:3.6rem;height:1.8rem;fill:none;stroke:#8fa09a;stroke-width:1.9;stroke-linecap:round;transition:stroke .3s}
#srv .modes b{font:800 1.04rem/1.05 Narrow;letter-spacing:.05em}
#srv .modes small{font:600 .76rem/1.25 Barlow,sans-serif;letter-spacing:0;color:#a9b5ae}
#srv .modes .on{border-color:var(--gold);background:linear-gradient(160deg,#efb85c2b,#132022 70%)}
#srv .modes .on svg{stroke:var(--gold)}
#srv .pair{display:grid;grid-template-columns:1fr 1fr;gap:1.1rem}
#srv .opts{display:flex}
#srv .opts button{flex:1;min-height:2.95rem;padding:0 .3rem;font-size:.95rem;letter-spacing:.05em;color:#b9c4bd;margin-left:-1px}
#srv .opts button.on{position:relative;z-index:1}
#srv .off{opacity:.33;pointer-events:none}
#srv .step{display:grid;grid-template-columns:3.4rem 1fr 3.4rem;align-items:center;border:1px solid #ffffff2b;background:#0a1213}
#srv .step button{height:3.1rem;border:0;font-size:1.6rem;line-height:1}
#srv .step output{text-align:center;font:800 1.5rem Narrow;color:var(--gold)}
#srv .step output small{margin-left:.4rem;font:600 .74rem Barlow,sans-serif;color:#a9b5ae;letter-spacing:0}
#srv .pass{display:grid;grid-template-columns:auto 1fr;gap:0}
#srv .pass button{min-height:3.1rem;padding:0 .9rem;display:flex;align-items:center;gap:.5rem;font-size:.9rem}
#srv .pass .lk{width:1.15rem;height:1.15rem;stroke:currentColor}
#srv .pass.on button{border-color:var(--gold);color:var(--gold)}
#srv .pass:not(.on) input{opacity:.4;pointer-events:none}
#srv .over{position:absolute;inset:0;z-index:3;display:grid;place-content:center;justify-items:center;gap:1.1rem;padding:1rem 2rem;text-align:center;background:radial-gradient(ellipse at 50% 40%,#122629fa,#080f10fd);animation:srvVeil .25s ease-out}
#srv .over .lk{width:3.4rem;height:3.4rem;stroke-width:1.5;justify-self:center;animation:srvLock .5s cubic-bezier(.2,1.6,.4,1)}
#srv .over h3{margin:0;font:800 2.1rem/1 Narrow;letter-spacing:.03em;color:#f6f5ec}
#srv .over p{max-width:32rem;font:600 .95rem/1.45 Barlow,sans-serif;color:#a9b5ae}
#srv .over form{display:flex;gap:.6rem;width:min(30rem,80vw)}
#srv .over input{flex:1;height:3.4rem;padding:0 1rem;background:#0a1213;border:1px solid #ffffff3a;color:#fff;font:600 1.25rem Barlow,sans-serif;letter-spacing:.06em}
#srv .over button{min-height:3.4rem;padding:0 1.5rem}
#srv .over .cta{color:#14100a;border:0;background:linear-gradient(100deg,#ffd98a,var(--gold))}
#srv .link{position:relative;width:min(30rem,78vw);height:5.4rem}
#srv .link svg{width:100%;height:100%;fill:none;stroke:#84d5fa;stroke-width:1.5;overflow:visible}
#srv .link .wave{stroke-dasharray:4 7;animation:srvFlow 1s linear infinite;opacity:.35;transition:opacity .4s,stroke .4s}
#srv .link .node{fill:#0d1a1c}
#srv .link .ping{fill:none;opacity:0;transform-box:fill-box;transform-origin:center;animation:srvRing 1.8s ease-out infinite}
#srv .link .pack{fill:#fff;stroke:none;opacity:0}
#srv .link[data-s="1"] .pack{animation:srvPack 1.3s ease-in-out infinite}
#srv .link[data-s="2"] .wave,#srv .link[data-s="3"] .wave{opacity:1;stroke:#7fe07f}
#srv .link[data-s="2"] .pack{animation:srvPack .7s ease-in-out infinite alternate}
#srv .link[data-s="3"] .pack{animation:srvPack .35s linear infinite}
#srv .steps{display:flex;gap:.35rem}
#srv .steps span{width:5.4rem;height:.3rem;background:#ffffff1c;transform:skewX(-20deg);overflow:hidden}
#srv .steps span:before{content:'';display:block;height:100%;background:var(--gold);transform:scaleX(0);transform-origin:0 0;transition:transform .5s cubic-bezier(.2,.8,.3,1)}
#srv .steps .f:before{transform:scaleX(1)}
#srv .steps .now:before{transform:scaleX(.55);animation:srvPulse 1s ease-in-out infinite alternate}
@keyframes srvVeil{from{opacity:0}}
@keyframes srvIn{from{opacity:0;transform:translateY(1.4rem) scale(.98)}}
@keyframes srvRow{from{opacity:0;transform:translateX(-1rem)}}
@keyframes srvLine{from{opacity:0;transform:translateY(.4rem)}}
@keyframes srvShine{55%,100%{transform:translateX(120%)}}
@keyframes srvLock{from{transform:translateY(-.8rem) rotate(-8deg);opacity:0}}
@keyframes srvSweep{to{transform:rotate(360deg)}}
@keyframes srvBlip{0%{transform:scale(1);opacity:1}45%,100%{transform:scale(3.4);opacity:0}}
@keyframes srvBone{from{background-position:120% 0}to{background-position:-100% 0}}
@keyframes srvFlow{to{stroke-dashoffset:-22}}
@keyframes srvRing{0%{transform:scale(1);opacity:.8}100%{transform:scale(2.1);opacity:0}}
@keyframes srvPack{0%{transform:translateX(0);opacity:0}15%,85%{opacity:1}100%{transform:translateX(232px);opacity:0}}
@keyframes srvPulse{to{opacity:.45}}
@media (pointer:coarse){#srv .room small{font-size:.95rem}#srv .room b{font-size:1.5rem}#srv .room .sig small{font-size:.8rem}#srv .room .crowd strong{font-size:1.1rem}#srv .room{grid-template-columns:7.4rem minmax(0,1fr) 9.4rem 7.6rem 2.4rem}#srv .sum{font-size:.98rem}#srv .cap{font-size:.84rem}#srv .modes small,#srv .step output small{font-size:.88rem}#srv .say{font-size:1rem}#srv .over p,#srv .none{font-size:1.1rem}#srv .maps button,#srv .flags button{min-height:3.5rem}#srv .radar{width:12.6rem;height:12.6rem}#srv .foot button,#srv .new{min-height:3.8rem}#srv .room,#srv .bone{height:5.1rem}#srv .opts button,#srv .step button,#srv .form input,#srv .pass button{min-height:3.5rem;height:3.5rem}#srv .modes{gap:.4rem}}
@media (max-aspect-ratio:3/2){#srv .body{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr)}#srv .radar{display:none}#srv aside{display:grid;grid-template-columns:1fr 1fr}#srv .maps{grid-template-columns:repeat(5,1fr)}#srv .sum{white-space:normal}}
/* Celulares chicos: el sello queda en ícono para que el nombre entre entero. */
@media (max-width:700px){#srv .room{grid-template-columns:4.6rem minmax(0,1fr) 8.2rem 5rem 1.6rem;gap:0 .6rem;padding-right:.6rem}#srv .room .seal{font-size:0;gap:0;padding:.18rem .3rem}#srv .room b{font-size:1.2rem}}
@media (prefers-reduced-motion:reduce){#srv *,#srv *:before,#srv *:after{animation:none!important;transition:none!important}}
`;
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const recall = (k, d) => {
  try {
    const v = localStorage.getItem('c17.' + k);
    return v === null ? d : v;
  } catch {
    return d;
  }
};
const keep = (k, v) => {
  try {
    localStorage.setItem('c17.' + k, String(v));
  } catch {}
};
export const canPlayOnline = online;
let root,
  acts = null,
  timer = 0,
  rooms = [],
  other = 0,
  loaded = false,
  asking = false,
  sour = '', // por qué no se pudo pedir la lista
  ice = STUN;
const rows = new Map(),
  blips = new Map(),
  filter = { map: '', room: false, open: false };
const q = (s) => root.querySelector(s);
const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b);
const tint = (ms) => (ms === null || ms > 160 ? 'far' : ms > 85 ? 'mid' : 'near');
const HUE = { near: '#7fe07f', mid: '#f2cf5b', far: '#ff8d66' };
const bars = (ms) => {
  const n = ms === null ? 1 : ms <= 45 ? 4 : ms <= 85 ? 3 : ms <= 160 ? 2 : 1;
  return '<svg viewBox="0 0 22 18" aria-hidden="true">' + [0, 1, 2, 3].map((i) => '<path d="M' + i * 6 + ' ' + (14 - i * 4) + 'h4V18h-4z"' + (i < n ? '' : ' opacity=".22"') + '/>').join('') + '</svg>';
};
function build() {
  const style = el('style');
  style.textContent = CSS + CSS_REGLAS;
  document.head.append(style);
  root = el('section');
  root.id = 'srv';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Buscar servidor');
  root.innerHTML =
    '<div class="card"><div class="top"><h2></h2><div class="sum" aria-live="polite"></div><div class="tabs" role="tablist" hidden><button type="button" data-t="">PARTIDA</button><button type="button" data-t="1">REGLAS<small></small></button></div><button type="button" class="new"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>CREAR PARTIDA</button></div>' +
    '<div class="body"><aside><div class="radar" aria-hidden="true"><i></i><i></i><u></u><small style="top:33.500%">60</small><small style="top:17%">120 ms</small><div class="me"></div></div>' +
    '<div class="cap">MAPA</div><div class="maps">' + [['', 'TODOS'], ['valle', 'VALLE'], ['quebrada', 'QUEBRADA'], ['istmo', 'ISTMO'], ['ceniza', 'CIUDAD']].map(([k, n]) => '<button type="button" data-map="' + k + '">' + n + '</button>').join('') + '</div>' +
    '<div class="flags"><button type="button" data-f="room">CON LUGAR</button><button type="button" data-f="open">SIN CLAVE</button></div></aside><div class="list"></div></div>' +
    '<div class="make" hidden><div class="land">' + Object.keys(MAPS).map((k, i) => '<button type="button" data-map="' + k + '" style="--w:' + i * 0.06 + 's">' + ART[k].replace(/id="a/g, 'id="s').replace(/url\(#a/g, 'url(#s') + '<b>' + MAPS[k].title + '</b></button>').join('') + '</div>' +
    '<div class="law" hidden></div><div class="form"><div><div class="cap">NOMBRE DEL SERVIDOR</div><input class="nm" maxlength="24" autocomplete="off" spellcheck="false" aria-label="Nombre del servidor"></div>' +
    '<div style="--w:.1s"><div class="cap">MODO</div><div class="modes">' + Object.entries(MODES).map(([k, [n, t, d]]) => '<button type="button" data-mode="' + k + '"><svg viewBox="0 0 46 22" aria-hidden="true">' + d + '</svg><b>' + n + '</b><small>' + t + '</small></button>').join('') + '</div></div>' +
    '<div class="pair force" style="--w:.15s"><div><div class="cap">TROPAS POR BANDO</div><div class="opts" data-k="n">' + [4, 8, 12, 16].map((n) => '<button type="button" data-v="' + n + '">' + n + ' VS ' + n + '</button>').join('') + '</div></div>' +
    '<div><div class="cap">BOTS</div><div class="opts" data-k="level">' + LEVEL.map((n, i) => '<button type="button" data-v="' + i + '">' + n + '</button>').join('') + '</div></div></div>' +
    '<div class="pair" style="--w:.2s"><div><div class="cap">PERSONAS COMO MÁXIMO</div><div class="step"><button type="button" data-d="-1" aria-label="Menos">−</button><output></output><button type="button" data-d="1" aria-label="Más">+</button></div></div>' +
    '<div><div class="cap">CONTRASEÑA</div><div class="pass"><button type="button">' + LOCK + '<span></span></button><input maxlength="20" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Contraseña" placeholder="Entra cualquiera"></div></div></div></div></div>' +
    '<div class="foot"><div class="say" aria-live="polite"></div><button type="button" class="back">VOLVER</button><button type="button" class="cta launch" hidden>ABRIR SERVIDOR<svg viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></button></div>' +
    '<div class="over key" hidden>' + LOCK + '<h3></h3><p>Esta partida es con contraseña. Pedísela a quien la creó.</p><form><input maxlength="20" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Contraseña"><button class="cta">ENTRAR</button><button type="button" class="no">CANCELAR</button></form></div>' +
    '<div class="over trip" hidden><h3></h3><div class="link" data-s="0"><svg viewBox="0 0 300 54"><path class="wave" d="M34 27H266"/><circle class="ping" cx="22" cy="27" r="12"/><circle class="node" cx="22" cy="27" r="12"/><circle cx="22" cy="24" r="3.200"/><path d="M16 33a6 6 0 0 1 12 0"/><circle class="node" cx="278" cy="27" r="12"/><path d="M272 22h12v7h-12zM275 33h6M278 29v4"/><circle class="pack" cx="34" cy="27" r="2.600"/></svg></div><div class="steps">' + STAGES.map(() => '<span></span>').join('') + '</div><p aria-live="polite"></p><button type="button" class="no">CANCELAR</button></div></div>';
  document.body.append(root);
  root.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') e.preventDefault(), back();
  });
  root.addEventListener('keyup', (e) => e.stopPropagation());
  q('.back').onclick = back;
  q('.new').onclick = () => view('make');
  q('.trip .no').onclick = () => acts.cancel();
  q('.key .no').onclick = () => (q('.key').hidden = true);
  q('.key form').onsubmit = (e) => {
    e.preventDefault();
    const key = q('.key input').value.trim();
    if (key) join(wanted, key);
    else q('.key input').focus();
  };
  for (const b of root.querySelectorAll('.maps button')) b.onclick = () => ((filter.map = b.dataset.map), paint());
  for (const b of root.querySelectorAll('.flags button')) b.onclick = () => ((filter[b.dataset.f] = !filter[b.dataset.f]), paint());
  if (HOUSE_ONLY) root.querySelector('.flags [data-f=open]').hidden = true;
  buildMake();
}
// true: solo servidores oficiales, ni se crean partidas propias ni se listan las de otros.
const HOUSE_ONLY = false;
// ---------- Crear ----------
const own = { map: mapId, mode: 'juntos', n: 8, level: 1, people: PEOPLE.usual, locked: false, laws: false, norma: vacias(), garage: cleanGarage() };
function buildMake() {
  own.mode = MODES[recall('srvModo')] ? recall('srvModo') : 'juntos';
  own.n = [4, 8, 12, 16].includes(+recall('srvTropas')) ? +recall('srvTropas') : 8;
  own.level = Math.min(2, Math.max(0, recall('srvNivel', 1) | 0));
  own.people = Math.min(PEOPLE.max, Math.max(2, recall('srvGente', PEOPLE.usual) | 0));
  try {
    Object.assign(own.norma, normaPropia(JSON.parse(recall('srvNorma', 'null'))) || {});
    own.garage = cleanGarage(JSON.parse(recall('srvVehiculos', '{}')));
  } catch {}
  for (const b of root.querySelectorAll('.tabs button'))
    b.onclick = () => {
      own.laws = !!b.dataset.t;
      if (own.laws) laws();
      paintMake();
    };
  for (const b of root.querySelectorAll('.land button')) b.onclick = () => ((own.map = b.dataset.map), own.laws && laws(), paintMake());
  for (const b of root.querySelectorAll('.modes button')) b.onclick = () => ((own.mode = b.dataset.mode), paintMake());
  for (const s of root.querySelectorAll('.form .opts')) for (const b of s.children) b.onclick = () => ((own[s.dataset.k] = +b.dataset.v), paintMake());
  for (const b of root.querySelectorAll('.step button')) b.onclick = () => ((own.people = Math.min(PEOPLE.max, Math.max(2, own.people + +b.dataset.d))), paintMake());
  q('.pass button').onclick = () => {
    own.locked = !own.locked;
    paintMake();
    if (own.locked) q('.pass input').focus();
  };
  q('.launch').onclick = launch;
}
const laws = () => {
  dibujar(q('.law'), own.norma, own.garage, own.map, paintMake);
  q('.law').scrollTop = 0;
};
function paintMake() {
  for (const b of root.querySelectorAll('.tabs button')) b.classList.toggle('on', !!b.dataset.t === own.laws), b.setAttribute('aria-selected', !!b.dataset.t === own.laws);
  q('.tabs small').textContent = cuantas(own.norma, own.garage) || '';
  q('.law').hidden = !own.laws;
  q('.form').hidden = own.laws;
  for (const b of root.querySelectorAll('.land button')) b.classList.toggle('on', b.dataset.map === own.map), b.setAttribute('aria-pressed', b.dataset.map === own.map);
  for (const b of root.querySelectorAll('.modes button')) b.classList.toggle('on', b.dataset.mode === own.mode), b.setAttribute('aria-pressed', b.dataset.mode === own.mode);
  for (const s of root.querySelectorAll('.form .opts')) for (const b of s.children) b.classList.toggle('on', own[s.dataset.k] === +b.dataset.v);
  q('.force').classList.toggle('off', own.mode === 'personas');
  q('.step output').innerHTML = own.people + '<small>' + (own.people === PEOPLE.max ? (phone ? 'lo más para un celular' : 'lo más para una PC') : 'contándote') + '</small>';
  q('.pass').classList.toggle('on', own.locked);
  q('.pass span').textContent = own.locked ? 'CON' : 'SIN';
  q('.pass input').placeholder = own.locked ? 'Escribila acá' : 'Entra cualquiera';
  say(phone && own.mode !== 'personas' && own.n > 8 ? 'En el celular rinde mejor hasta 8 VS 8: la partida corre en tu equipo.' : phone ? 'La partida corre en tu celular. Conviene wifi y el cargador a mano.' : 'La partida corre en tu PC: si cerrás el juego, se termina para todos.');
}
function launch() {
  const key = own.locked ? q('.pass input').value.trim() : '';
  if (own.locked && key.length < 3) return say('Escribí una contraseña de 3 letras o más, o sacala.', true), void q('.pass input').focus();
  const name = q('.nm').value.trim();
  for (const [k, v] of [['srvNombre', name], ['srvModo', own.mode], ['srvTropas', own.n], ['srvNivel', own.level], ['srvGente', own.people]]) keep(k, v);
  const norma = normaPropia(own.norma),
    garage = cleanGarage(own.garage);
  keep('srvNorma', JSON.stringify(norma));
  keep('srvVehiculos', JSON.stringify(garage));
  acts.create({ map: own.map, name, mode: own.mode, people: own.people, key, bots: { n: own.mode === 'personas' ? 0 : own.n, level: own.level, together: own.mode === 'juntos', garage, ...(norma ? { norma } : {}) } });
}
// ---------- Lista ----------
const say = (t, bad = false) => {
  const s = q('.say');
  s.textContent = t || '';
  s.classList.toggle('bad', !!bad && !!t);
};
function view(which) {
  const make = which === 'make';
  q('h2').textContent = make ? 'CREAR PARTIDA' : 'BUSCAR SERVIDOR';
  q('.body').hidden = make;
  q('.new').hidden = make || HOUSE_ONLY;
  q('.make').hidden = q('.launch').hidden = q('.tabs').hidden = !make;
  q('.sum').hidden = make;
  q('.key').hidden = q('.trip').hidden = true;
  say('');
  if (make) {
    own.laws = false;
    q('.nm').value = recall('srvNombre', '') || 'Sala de ' + (recall('name', '') || 'Lince');
    q('.sum').textContent = 'Va a aparecer en la lista para que cualquiera pueda unirse.';
    paintMake();
  } else paint();
}
const back = () => {
  if (!q('.trip').hidden) return acts.cancel();
  if (!q('.key').hidden) return void (q('.key').hidden = true);
  if (!q('.make').hidden) return view('list');
  closeServers();
};
let wanted = null;
function choose(r) {
  if (r.full) return;
  if (!r.key) return join(r, '');
  wanted = r;
  q('.key h3').textContent = r.name.toUpperCase();
  q('.key').hidden = false;
  q('.key input').value = '';
  q('.key input').focus();
}
const join = (r, key) => (say(''), acts.join({ id: r.id, ...(r.url ? { url: r.url } : {}), name: r.name, map: r.map, key, ice }));
// Lo que manda el sitio también se revisa: se dibuja como texto y con valores conocidos.
function read(list, official) {
  const SAFE = local ? /^wss?:\/\/[\w.:/-]+$/ : /^wss:\/\/[\w.:/-]+$/,
    word = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').slice(0, n);
  const out = (Array.isArray(list) ? list : []).slice(0, 100).flatMap((s, i) => {
    if (!s || !(official ? /^of-[a-z0-9-]{1,20}$/ : /^[a-z2-9]{12}$/).test(s.id) || (official && !SAFE.test(s.url)) || !Object.hasOwn(MAPS, s.mapa)) return [];
    const max = Math.min(official ? 32 : 16, Math.max(2, s.tope | 0)),
      n = Math.min(max, Math.max(official ? 0 : 1, s.gente | 0));
    return [{ i, id: s.id, ...(official ? { url: s.url } : {}), name: word(s.nombre, 32) || 'Partida', map: s.mapa, mode: MODES[s.modo] ? s.modo : 'juntos', n: s.tropas | 0, level: Math.min(2, Math.max(0, s.nivel | 0)), people: n, max, full: n >= max, key: !!s.clave, zone: zoneName(s.zona), phone: s.equipo === 'cel', ms: guessPing(s.zona), side: zoneSide(s.zona, s.id), rules: (Array.isArray(s.reglas) ? s.reglas : []).slice(0, 6).map((q) => word(q, 28)) }];
  });
  // Primero donde se puede entrar; después lo más cercano, y a igual distancia, donde ya hay gente.
  const rank = (r) => (r.full ? 1e4 : 0) + (r.ms ?? 180) - r.people * 9;
  return out.sort((a, b) => rank(a) - rank(b));
}
const visible = () => rooms.filter((r) => (!filter.map || r.map === filter.map) && (!filter.room || !r.full) && (!filter.open || !r.key));
// Gente y bots, siempre por separado: «combatiendo» suma a los dos, y al lado dice cuántos son de verdad.
function troops(r) {
  const total = r.mode === 'personas' || !r.n ? 0 : Math.max(r.n * 2, r.people),
    bots = total - r.people;
  if (r.full) return { bots: 0, big: 'LLENA', small: plural(r.people, 'persona', 'personas') };
  if (!total) return { bots: 0, big: r.people + ' / ' + r.max, small: r.people ? 'solo personas' : 'esperando gente' };
  if (!r.people) return { bots, big: bots + ' BOTS LISTOS', small: 'Entrás y arranca' };
  return { bots, big: total + ' COMBATIENDO', small: plural(r.people, 'persona', 'personas') + ' + ' + plural(bots, 'bot', 'bots') };
}
function dress(b, r) {
  const mark = JSON.stringify([r.name, r.people, r.max, r.full, r.key, r.ms, r.mode, r.n, r.level, r.map, r.rules]);
  if (b.mark === mark) return;
  b.mark = mark;
  const t = troops(r);
  b.classList.toggle('shut', r.full);
  b.classList.toggle('house', !!r.url);
  b.style.setProperty('--q', HUE[tint(r.ms)]);
  b.querySelector('b').textContent = r.name;
  b.querySelector('.info').textContent = [MAPS[r.map].title, SHORT[r.mode], ...(r.mode === 'personas' || !r.n ? [] : [r.n + ' VS ' + r.n, LEVEL[r.level]])].join('  ·  ');
  b.querySelector('.rules').textContent = r.rules.join('  ·  ');
  b.querySelector('.crowd').innerHTML = r.max ? '<span>' + Array.from({ length: Math.min(16, r.max) }, (_, i) => '<s' + (i < r.people * Math.min(16, r.max) / r.max ? ' class="f"' : i < (r.people + t.bots) * Math.min(16, r.max) / r.max ? ' class="b"' : '') + '></s>').join('') + '</span><strong>' + t.big + '</strong><small>' + t.small + '</small>' : '<strong>ABIERTO</strong>';
  const sig = b.querySelector('.sig');
  sig.innerHTML = bars(r.ms) + '<strong>' + (r.ms === null ? '¿?' : '≈' + r.ms + ' ms') + '</strong><small></small>';
  sig.querySelector('small').textContent = r.zone || 'SIN DATO';
  b.querySelector('.end').innerHTML = r.key ? LOCK : '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>';
  b.setAttribute('aria-label', r.name + ', ' + MAPS[r.map].title + ', ' + t.big.toLowerCase() + ', ' + t.small + (r.key ? ', con contraseña' : '') + (r.full ? ', llena' : ''));
}
function row(r) {
  const b = el('button', 'room');
  b.type = 'button';
  // Los degradados de cada viñeta llevan su propio nombre: repetidos, se apagan al esconder el primero.
  const tag = 'r' + r.id.replace(/\W/g, '') + '-';
  b.innerHTML = '<div class="pic">' + ART[r.map].replace(/id="a/g, 'id="' + tag).replace(/url\(#a/g, 'url(#' + tag) + '</div><div><div class="who"><i class="seal"><svg viewBox="0 0 16 16"><path d="M8 1l5.500 2.200v4.300c0 3.600-2.300 6-5.500 7.500-3.200-1.500-5.500-3.900-5.500-7.500V3.200zM5.300 8l2 2 3.600-4"/></svg>OFICIAL</i><b></b></div><small class="info"></small><small class="rules"></small></div><div class="crowd"></div><div class="sig"></div><div class="end" style="display:grid"></div>';
  b.onclick = () => choose(b.room);
  b.onmouseenter = b.onfocus = () => blips.get(b.room.id)?.classList.add('on');
  b.onmouseleave = b.onblur = () => blips.get(b.room.id)?.classList.remove('on');
  return b;
}
function paint() {
  if (!q('.make').hidden) return;
  for (const b of root.querySelectorAll('.maps button')) b.classList.toggle('on', b.dataset.map === filter.map), b.setAttribute('aria-pressed', b.dataset.map === filter.map);
  for (const b of root.querySelectorAll('.flags button')) b.classList.toggle('on', filter[b.dataset.f]), b.setAttribute('aria-pressed', filter[b.dataset.f]);
  const list = q('.list'),
    now = visible(),
    sum = q('.sum');
  if (!loaded && !sour) {
    sum.textContent = 'Buscando partidas abiertas…';
    if (!list.querySelector('.bone')) list.replaceChildren(...[0, 1, 2, 3].map((i) => { const b = el('div', 'bone'); b.style.setProperty('--w', i * 0.12 + 's'); return b; }));
    return;
  }
  const people = rooms.reduce((a, r) => a + r.people, 0);
  sum.innerHTML = rooms.length ? '<b>' + (HOUSE_ONLY ? plural(rooms.length, 'servidor oficial', 'servidores oficiales') : plural(rooms.length, 'partida abierta', 'partidas abiertas')) + '</b>' + (people ? '  ·  ' + plural(people, 'persona jugando', 'personas jugando') : '') + (abiertos() > Math.max(1, people) ? '  ·  ' + abiertos() + ' con el juego abierto' : '') : sour ? 'Sin conexión con la lista' : HOUSE_ONLY ? 'Los servidores oficiales no contestan en este momento' : 'Nadie tiene una partida abierta en este momento';
  if (other) sum.innerHTML += '  ·  <b class="gold">' + plural(other, 'más con otra versión del juego', 'más con otra versión del juego') + '</b>';
  for (const [id, b] of rows) if (!now.some((r) => r.id === id)) b.remove(), rows.delete(id);
  if (!now.length) {
    const box = el('div', 'none'),
      kind = sour ? 'sour' : rooms.length ? 'cut' : 'empty';
    if (list.firstChild?.kind !== kind) {
      box.kind = kind;
      box.append(el('b', '', sour ? 'NO PUDIMOS TRAER LA LISTA' : rooms.length ? 'NINGUNA PASA EL FILTRO' : HOUSE_ONLY ? 'SERVIDORES EN MANTENIMIENTO' : 'SÉ EL PRIMERO EN ABRIR UNA'), sour || (rooms.length ? 'Hay partidas, pero no con lo que elegiste a la izquierda.' : HOUSE_ONLY ? 'Vuelven solos en unos minutos. Mientras tanto podés jugar contra los bots desde el menú.' : 'La partida corre en tu equipo y aparece acá para todos: los demás tocan y entran. No hay que instalar ni configurar nada.'));
      const b = el('button', '', sour ? 'REINTENTAR' : rooms.length ? 'VER TODAS' : HOUSE_ONLY ? 'REINTENTAR' : 'CREAR PARTIDA');
      b.type = 'button';
      b.onclick = sour || (HOUSE_ONLY && !rooms.length) ? () => ((sour = ''), (loaded = false), paint(), look()) : rooms.length ? () => (Object.assign(filter, { map: '', room: false, open: false }), paint()) : () => view('make');
      box.append(b);
      list.replaceChildren(box);
    }
  } else {
    for (const x of [...list.children]) if (!x.classList.contains('room')) x.remove();
    now.forEach((r, i) => {
      let b = rows.get(r.id);
      if (!b) {
        rows.set(r.id, (b = row(r)));
        b.style.setProperty('--w', Math.min(i, 8) * 0.05 + 's');
      }
      b.room = r;
      dress(b, r);
      if (list.children[i] !== b) list.insertBefore(b, list.children[i] || null);
    });
  }
  // Radar
  const radar = q('.radar');
  for (const [id, e] of blips) if (!now.some((r) => r.id === id)) e.remove(), blips.delete(id);
  for (const r of now) {
    let e = blips.get(r.id);
    if (!e) blips.set(r.id, (e = el('em'))), radar.append(e);
    const far = Math.min(0.93, 0.1 + (r.ms ?? 200) / 200) * 50;
    e.className = tint(r.ms) + (r.full ? ' shut' : '');
    e.style.left = 50 + Math.sin(r.side) * far + '%';
    e.style.top = 50 - Math.cos(r.side) * far + '%';
    // La onda sale justo cuando pasa la aguja (da una vuelta cada 4 s).
    e.style.setProperty('--d', (((r.side / (2 * Math.PI)) % 1) + 1) % 1 * 4 - 4 + 's');
  }
}
// La que conviene: donde hay más gente. Si no hay nadie, todos van a la misma (la primera de la lista del dueño, con
// bots): así dos que entran a la vez se encuentran en lugar de quedar solos en servidores distintos.
export const best = (list) =>
  list.filter((r) => !r.full && !r.key).sort((a, b) => b.people - a.people || (a.mode === 'personas') - (b.mode === 'personas') || !!b.url - !!a.url || a.i - b.i)[0] || null;
let freshAt = -1e9;
async function fetchRooms() {
  const r = await ask('listar');
  // Primero las partidas que abrió la gente; los servidores oficiales, siempre al final.
  rooms = [...(HOUSE_ONLY ? [] : read(r.salas)), ...read(r.oficiales, true)];
  other = r.otras | 0;
  const list = cleanIce(r.hielo);
  if (list.length) ice = list;
  loaded = true;
  sour = '';
  freshAt = performance.now();
}
// Botón JUGAR AHORA: le mantiene al día a qué partida lleva mientras el menú está a la vista.
export function watchBest(shown, tell) {
  const go = async () => {
    if (shown() && !document.hidden) {
      try {
        await fetchRooms();
        tell(best(rooms));
      } catch {
        tell(undefined);
      }
    }
    setTimeout(go, 15000);
  };
  go();
}
// Devuelve true si entró a alguna; false si no hay ninguna a la que ir.
export async function playNow(a) {
  acts = a;
  if (performance.now() - freshAt > 6000) await fetchRooms();
  const r = best(rooms);
  if (r) a.join({ id: r.id, ...(r.url ? { url: r.url } : {}), name: r.name, map: r.map, ice });
  return !!r;
}
export const describe = (r) => (r.people ? plural(r.people, 'PERSONA JUGANDO', 'PERSONAS JUGANDO') : r.mode === 'personas' || !r.n ? 'SOLO PERSONAS' : r.n + ' VS ' + r.n + ' CON BOTS');
async function look() {
  clearTimeout(timer);
  if (!root || root.hidden) return;
  if (!asking && !document.hidden && q('.trip').hidden) {
    asking = true;
    try {
      await fetchRooms();
    } catch (e) {
      // Un pedido perdido no vacía la lista que ya se ve.
      if (!rooms.length || e.code !== 'red') (sour = e.message), (rooms = []);
    }
    asking = false;
    if (!root.hidden && q('.make').hidden) paint();
  }
  clearTimeout(timer);
  timer = setTimeout(look, 4000);
}
export function openServers(a, why = '') {
  if (!root) build();
  acts = a;
  root.hidden = false;
  loaded = false;
  own.map = mapId;
  view('list');
  if (why) say(why, true);
  look();
}
export function closeServers() {
  if (!root) return;
  root.hidden = true;
  clearTimeout(timer);
}
// ---------- Entrar y abrir ----------
function trip(title, step, text) {
  if (!root) build(), view('list');
  root.hidden = false;
  q('.key').hidden = true;
  q('.trip').hidden = false;
  q('.trip h3').textContent = title;
  stage(step, text);
}
function stage(n, text) {
  q('.link').dataset.s = n;
  q('.steps').hidden = text !== undefined;
  [...q('.steps').children].forEach((s, i) => ((s.className = i < n ? 'f' : i === n ? 'now' : '')));
  q('.trip p').textContent = text ?? STAGES[n];
}
export function enterRoom({ id, url, name, key, ice: servers }) {
  trip(String(name || 'PARTIDA').toUpperCase(), url ? 3 : 0);
  if (url) return insist(() => dial(url), (n) => stage(3, 'Tarda en contestar. Probando de nuevo (' + (n + 1) + ' de 3)…'));
  return reach({
    ice: cleanIce(servers).length ? cleanIce(servers) : ice,
    onStage: (n) => stage(n),
    begin: (sdp) => knock(id, JSON.stringify({ sdp, ...(key ? { llave: proof(key, id, sdp) } : {}) })),
  });
}
export function hostOnline(o) {
  trip('ABRIENDO TU SERVIDOR', 1, 'Avisando en la lista que tu partida está abierta…');
  return openRoom({ ...o, seal });
}
