// Lo que se ve del progreso: tarjeta del menú, barra y carteles de experiencia en la partida, subida de rango,
// cierre de partida con el desglose y la hoja de servicio (estadísticas, camino de rangos, logros, personalizar y
// guardado). El estilo vive acá para no pisarse con el HUD ni con el menú. Los números los pone progreso.js.
import { RANGOS, GRADOS, PREMIOS, PISO, PISO_PARTIDA, MAXIMO, LOGROS, COSMETICOS, desbloqueos, proximo, avance } from './rangos.js';
import { insignia, ficha, emblema } from './insignias.js';
import { MAPS } from './map.js';
import { WEAPONS } from './shared.js';
import { muestra } from './pinturas.js';

const mil = (n) => Math.round(n).toLocaleString('es-AR');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const horas = (s) => (s < 3600 ? Math.round(s / 60) + ' min' : (s / 3600).toFixed(s < 36000 ? 1 : 0).replace('.', ',') + ' h');
const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '—');
const el = (tag, cls, html = '') => {
  const e = document.createElement(tag);
  if (tag === 'button') e.type = 'button';
  if (cls) e.className = cls;
  e.innerHTML = html;
  return e;
};
// Cada insignia se dibuja una sola vez y después se reusa por referencia: la tabla se rehace muchas veces por segundo.
const cajon = el('div');
cajon.setAttribute('aria-hidden', 'true');
cajon.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
const hechas = new Set();
function usar(tipo, n, cls = '') {
  const id = 'pg-' + tipo + '-' + n;
  if (!hechas.has(id)) {
    if (!cajon.parentNode) document.body.append(cajon);
    hechas.add(id);
    const svg = tipo === 'r' ? insignia(n) : tipo === 'g' ? ficha(n) : emblema(n);
    cajon.append(el('div', '', svg.replace(/^<svg /, '<svg width="0" height="0" ').replace(/(<svg[^>]*>)([^]*)(<\/svg>)$/, '$1<symbol id="' + id + '" viewBox="0 0 64 64">$2</symbol>$3')));
  }
  return '<svg class="insig ' + cls + '" viewBox="0 0 64 64"><use href="#' + id + '"/></svg>';
}
export const placaDe = (rango, grado) => (grado ? usar('g', grado) : rango ? usar('r', rango) : '');
const insDe = (n, partida) => (partida ? usar('g', n) : usar('r', n));

const CANDADO = '<svg class="can"><use href="#lockIcon"/></svg>';
const CURVAS = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='520' height='360' fill='none' stroke='%23efb85c' stroke-opacity='.13'%3E%3Cpath d='M-20 300C70 230 120 330 220 270S380 180 540 250M-20 262C80 190 130 292 226 230S390 140 540 210M-20 222C90 150 140 250 232 190S400 100 540 168M30 60C60 10 150 0 180 46S150 130 92 122 6 104 30 60ZM52 66C74 32 140 24 158 54S140 108 96 104 36 94 52 66ZM76 70C90 50 128 46 138 62S128 90 100 88 66 84 76 70ZM380 40C410 4 480 12 486 52S430 104 396 88 354 72 380 40ZM404 50C420 30 456 36 460 56S430 80 410 74 392 64 404 50Z'/%3E%3C/svg%3E\")";
const CSS = `
.insig{stroke-width:0;filter:none!important;overflow:visible;flex:none}
.can{width:1em;height:1em}
/* ---------- Menú ---------- */
#pgMenu{position:absolute;right:4.6vw;bottom:8.8rem;display:grid;grid-template-columns:auto 1fr;gap:.1rem .95rem;align-items:center;width:min(23rem,34vw);padding:.75rem 1.1rem .8rem .85rem;text-align:left;letter-spacing:.02em;
 background:${CURVAS} 60% 40%/34rem,linear-gradient(100deg,#0d1516ee,#0d1516b0);border:1px solid #ffffff24;clip-path:polygon(0 0,calc(100% - 1rem) 0,100% 1rem,100% 100%,1rem 100%,0 calc(100% - 1rem));transition:transform .2s,border-color .2s;animation:pgEntra .6s cubic-bezier(.2,.9,.25,1.05) .25s backwards}
#pgMenu:before{content:'';position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--gold)}
#pgMenu:hover{transform:translateX(-.35rem);border-color:#efb85c88}
#pgMenu .insig{grid-row:1/4;width:4.9rem;height:4.9rem;transition:transform .4s cubic-bezier(.2,1.6,.4,1)}
#pgMenu:hover .insig{transform:scale(1.06) rotate(-3deg)}
#pgMenu small{font:700 max(11px,.8rem) Narrow;letter-spacing:.16em;color:var(--gold)}
#pgMenu b{font:800 max(15px,1.6rem)/1 Narrow;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pgBarra{display:block;position:relative;height:.42rem;width:100%;margin:.42rem 0 .3rem;background:#ffffff1a;overflow:hidden;opacity:1;transform:none}
.pgBarra u{position:absolute;inset:0;background:linear-gradient(90deg,#c98a3a,var(--gold) 70%,#ffe3a6);transform:scaleX(var(--k,0));transform-origin:left;transition:transform .7s cubic-bezier(.2,.9,.25,1)}
.pgBarra:after{content:'';position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(10% - 2px),#0b1213 0 10%)}
#pgMenu em{grid-column:2;display:block;font:600 max(11px,.82rem)/1.25 Barlow;letter-spacing:.01em;color:#b9c0b7;font-style:normal}
#menu:has(#pgMenu) #version{bottom:2rem}
/* ---------- Aviso en el menú ---------- */
#pgAviso{position:fixed;left:50%;bottom:max(1.1rem,env(safe-area-inset-bottom));z-index:66;display:flex;align-items:center;gap:1rem;max-width:min(46rem,92vw);padding:.8rem .8rem .8rem 1.1rem;font:600 max(12px,.98rem)/1.35 Barlow;color:#f2f0e4;
 background:linear-gradient(100deg,#2b2413f5,#151d1df5);border-left:3px solid var(--gold);clip-path:polygon(0 0,calc(100% - .8rem) 0,100% .8rem,100% 100%,0 100%);transform:translateX(-50%);animation:pgBaja .45s cubic-bezier(.2,.9,.25,1.1)}
#pgAviso b{color:var(--gold)}
#pgAviso button{min-height:44px;padding:0 1.1rem;font:800 1.05rem Narrow;letter-spacing:.1em;color:#1a150a;background:var(--gold)}
/* ---------- En la partida ---------- */
#game #pgChip{position:absolute;right:0;bottom:calc(100% + .32rem);display:flex;align-items:center;gap:.4rem;height:1.75rem;padding:0 .6rem 0 .3rem;background:var(--glass);clip-path:var(--plate);font:800 .92rem/1 Narrow;letter-spacing:.09em;white-space:nowrap;color:var(--ink);opacity:.82;transition:opacity .3s}
#pgChip .insig{width:1.5rem;height:1.5rem}
#pgChip .pgBarra{width:4.6rem;height:.3rem;margin:0}
#pgChip.lib{color:#bdf3ff}
#pgChip.lib .pgBarra u{background:linear-gradient(90deg,#2f8597,#8feaff)}
#pgChip.suma{opacity:1}
#pgChip.suma .insig{animation:pgLatido .4s ease-out}
#game.driver #pgChip{right:auto;left:0;bottom:calc(100% + 2.4rem)}
#pgGana{position:absolute;left:calc(50% + 6.4rem);top:51%;display:grid;justify-items:start;gap:.1rem;pointer-events:none;opacity:0;transform:translateX(-.5rem);transition:opacity .35s,transform .35s;zoom:var(--uiS,1)}
#pgGana.on{opacity:1;transform:none;transition-duration:.12s}
#pgGana>b{font:800 1.75rem/1 Narrow;letter-spacing:.03em;color:var(--gold);font-variant-numeric:tabular-nums;text-shadow:0 0 .8rem #efb85c66,0 1px 3px #000c}
#pgGana.golpe>b{animation:pgGolpe .22s ease-out}
#pgGana span{font:700 .92rem/1.18 Narrow;letter-spacing:.1em;color:#f2f0e4;text-shadow:0 1px 3px #000d;white-space:nowrap;animation:pgRenglon .25s ease-out}
#pgGana span i{display:inline;font-style:normal;color:var(--gold);margin-left:.45rem;opacity:.9}
#pgSube{position:absolute;left:50%;top:11.5%;width:min(38rem,74vw);transform:translateX(-50%);display:grid;justify-items:center;text-align:center;pointer-events:none;z-index:6}
#pgSube .aro{position:relative;width:6rem;height:6rem;display:grid;place-items:center}
#pgSube .aro .insig{width:5.4rem;height:5.4rem;animation:pgSello .55s cubic-bezier(.2,1.5,.35,1) both}
#pgSube .aro>i{position:absolute;inset:.2rem;border:2px solid var(--gold);border-radius:47% 53% 55% 45%/52% 46% 54% 48%;animation:pgOnda 1.5s ease-out var(--d) both}
#pgSube.lib .aro>i{border-color:#8feaff}
#pgSube small{font:700 .92rem Narrow;letter-spacing:.3em;color:var(--gold);animation:pgSubeT .4s ease-out .25s backwards}
#pgSube.lib small{color:#8feaff}
#pgSube h3{font:800 2.2rem/1 Narrow;letter-spacing:.04em;text-shadow:0 2px 10px #000b;animation:pgSubeT .4s ease-out .32s backwards}
#pgSube .nuevos{display:flex;flex-wrap:wrap;justify-content:center;gap:.35rem;margin-top:.35rem}
#pgSube .nuevos span{padding:.28rem .75rem;font:700 .95rem Narrow;letter-spacing:.08em;background:var(--glass2);box-shadow:inset 0 -2px var(--gold);animation:pgSubeT .35s ease-out var(--d) backwards}
#pgSube.lib .nuevos span{box-shadow:inset 0 -2px #58c4d8}
#pgSube.fuera{opacity:0;transition:opacity .5s}
/* ---------- Tabla ---------- */
#list span .insig{width:1.35em;height:1.35em;vertical-align:-.32em;margin-right:.35em}
#list .pgNota{grid-column:1/-1;margin-top:.3rem;font:600 max(10px,.72rem)/1.3 Barlow;letter-spacing:.02em;color:#8fd9e6;white-space:normal;text-align:left!important}
#final .t em .insig{width:2.3rem;height:2.3rem}
/* ---------- Tarjetas grandes ---------- */
.pgVelo{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-family:Barlow,sans-serif;font-weight:600;color:#f2f0e4;background:radial-gradient(ellipse 72% 66% at 50% 45%,#0b1415d8,#060a0bf6);animation:pgVelo .3s ease-out;--chico:max(11px,.8rem)}
#perfil{z-index:64}
#pgFin{z-index:58}
.pgCard{position:relative;width:min(80rem,97vw);height:min(40rem,96dvh);display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:.8rem;padding:1.05rem 1.5rem 1.1rem;background:${CURVAS} 100% 0/40rem,linear-gradient(180deg,#141e1ff5,#0a1112fa);border:1px solid #ffffff1c;
 clip-path:polygon(0 0,calc(100% - 1.6rem) 0,100% 1.6rem,100% 100%,1.6rem 100%,0 calc(100% - 1.6rem));animation:pgSube .45s cubic-bezier(.2,.9,.25,1.1)}
.pgCard:before{content:'';position:absolute;left:0;top:0;width:100%;height:3px;background:linear-gradient(90deg,var(--gold),transparent 70%)}
.pgCard button{letter-spacing:.06em}
.pgCab{display:flex;align-items:center;gap:.7rem;font:700 1.02rem Narrow;letter-spacing:.18em;color:var(--gold)}
.pgCab>svg{width:2.1rem;height:1.6rem}
.pgTabs{flex:1;display:flex;gap:.3rem;margin-left:.6rem;overflow-x:auto;scrollbar-width:none}
.pgTabs button{position:relative;min-height:max(40px,2.7rem);padding:0 1.05rem;font:700 max(13px,1.06rem) Narrow;color:#b9c0b7;background:none;white-space:nowrap}
.pgTabs button.on{color:#f6f5ec}
.pgTabs button.on:after{content:'';position:absolute;left:.8rem;right:.8rem;bottom:0;height:3px;background:var(--gold);animation:pgRaya .3s ease-out}
.pgPie{display:flex;align-items:center;gap:1rem}
.pgPie p{flex:1;font:600 var(--chico)/1.35 Barlow;color:#a9b2a8}
.pgPie .cta{min-width:13rem;min-height:max(44px,3rem);padding:0 1.4rem;font-size:1.2rem}
.pgCuerpo{min-height:0;overflow:hidden auto;scrollbar-width:none}
.pgCuerpo,.pgCuerpo *{touch-action:pan-x pan-y}
.pgCuerpo>div{animation:pgPagina .35s ease-out}
/* Hoja de servicio */
.pgHoja{display:grid;grid-template-columns:19rem 1fr;gap:1.6rem;min-height:100%}
.pgYo{display:grid;justify-items:center;align-content:center;text-align:center;gap:.15rem;padding:.5rem 1rem;background:linear-gradient(180deg,#ffffff0a,transparent);border-left:1px solid #ffffff14;border-right:1px solid #ffffff14}
.pgYo .grande{width:10.5rem;height:10.5rem;margin-bottom:.3rem;animation:pgSello .6s cubic-bezier(.2,1.5,.35,1)}
.pgYo small{font:700 var(--chico) Narrow;letter-spacing:.2em;color:var(--gold)}
.pgYo h3{font:800 2.2rem/1 Narrow}
.pgYo p{font:600 var(--chico)/1.35 Barlow;color:#b9c0b7}
.pgYo .chapa{display:flex;align-items:center;gap:.55rem;margin-bottom:.3rem;font:800 1.35rem Narrow;letter-spacing:.04em}
.pgYo .chapa .insig{width:2.1rem;height:2.1rem}
.pgDatos{display:grid;align-content:center;gap:.75rem;min-width:0}
.pgFila{display:grid;grid-template-columns:repeat(5,1fr);gap:.5rem}
.pgDato{padding:.5rem .7rem .55rem;background:#ffffff0a;box-shadow:inset 0 2px #ffffff1c;animation:pgRenglon .35s ease-out calc(var(--i)*.03s) backwards}
.pgDato b{display:block;font:800 max(17px,1.75rem)/1.05 Narrow;font-variant-numeric:tabular-nums}
.pgDato span{font:600 var(--chico)/1.2 Barlow;color:#a9b2a8}
.pgDato.oro{box-shadow:inset 0 2px var(--gold)}
.pgDoble{display:grid;grid-template-columns:1fr 1.35fr;gap:.9rem}
.pgDoble h4,.pgSec h4{margin:0 0 .35rem;font:700 max(12px,.92rem) Narrow;letter-spacing:.12em;color:#c9cfc3}
.pgArma{display:flex;align-items:center;gap:.8rem;padding:.65rem .8rem;background:#ffffff0a;box-shadow:inset 3px 0 var(--gold)}
.pgArma svg{width:3rem;height:2.3rem;color:var(--gold)}
.pgArma b{display:block;font:800 max(15px,1.4rem)/1.05 Narrow}
.pgArma span{font:600 var(--chico)/1.3 Barlow;color:#b9c0b7}
.pgMapa{display:grid;grid-template-columns:9.6rem 1fr auto;align-items:center;gap:.7rem;font:700 max(12px,.95rem) Narrow;letter-spacing:.05em}
.pgMapa+.pgMapa{margin-top:.34rem}
.pgMapa .pgBarra{margin:0}
.pgMapa span{color:#b9c0b7}
/* Camino */
.pgCamino{display:grid;grid-template-rows:auto minmax(0,1fr);gap:.6rem;height:100%}
.pgElige{display:flex;align-items:center;gap:.4rem}
.pgElige button{min-height:max(38px,2.5rem);padding:0 1rem;font:700 max(12px,.98rem) Narrow;border:1px solid #ffffff24;background:none;color:#b9c0b7}
.pgElige button.on{color:#14100a;background:var(--gold);border-color:var(--gold)}
.pgElige p{flex:1;font:600 var(--chico)/1.3 Barlow;color:#a9b2a8;padding-left:.6rem}
.pgRiel{display:flex;gap:.5rem;overflow:auto hidden;scrollbar-width:none;padding-bottom:.2rem;min-height:0}
.pgPaso{position:relative;flex:0 0 11.6rem;display:flex;flex-direction:column;align-items:center;text-align:center;padding:.7rem .6rem .6rem;background:#ffffff08;border:1px solid #ffffff14}
.pgPaso .insig{width:5.2rem;height:5.2rem}
.pgPaso em{font:700 var(--chico) Narrow;letter-spacing:.12em;color:#a9b2a8;font-style:normal}
.pgPaso b{font:800 max(13px,1.15rem)/1.05 Narrow;min-height:2.1em;display:grid;place-items:center}
.pgPaso small{font:600 var(--chico) Barlow;color:#8f9a92;font-variant-numeric:tabular-nums}
.pgPaso ul{list-style:none;margin:.4rem 0 0;padding:.4rem 0 0;width:100%;border-top:1px solid #ffffff14;display:grid;gap:.22rem}
.pgPaso li{font:700 max(12px,.93rem)/1.15 Narrow;letter-spacing:.02em}
.pgPaso li i{display:block;width:auto;height:auto;transform:none;background:none;opacity:1;font:600 max(10px,.7rem)/1.1 Barlow;font-style:normal;color:#8f9a92}
.pgPaso.falta .insig{filter:grayscale(1) brightness(.7)!important;opacity:.55}
.pgPaso.falta li,.pgPaso.falta b{color:#a9b2a8}
.pgPaso.aca{border-color:var(--gold);background:linear-gradient(180deg,#efb85c2e,#ffffff08);box-shadow:inset 0 3px var(--gold)}
.pgPaso.aca:after{content:'ESTÁS ACÁ';position:absolute;top:.35rem;left:.45rem;font:800 max(9px,.64rem) Narrow;letter-spacing:.1em;color:var(--gold)}
/* Logros y personalizar */
.pgLogros{display:grid;grid-template-columns:repeat(auto-fill,minmax(21rem,1fr));gap:.55rem}
.pgLogro{display:grid;grid-template-columns:auto 1fr auto;gap:0 .8rem;align-items:center;padding:.6rem .8rem;background:#ffffff08;border-left:3px solid #ffffff24}
.pgLogro svg.med{grid-row:1/3;width:2.6rem;height:2.6rem;color:#7d8880}
.pgLogro b{font:800 max(13px,1.15rem)/1.1 Narrow}
.pgLogro span{grid-column:2;font:600 var(--chico)/1.25 Barlow;color:#a9b2a8}
.pgLogro em{grid-row:1/3;grid-column:3;font:800 max(13px,1.1rem) Narrow;font-style:normal;color:#b9c0b7;font-variant-numeric:tabular-nums}
.pgLogro .pgBarra{grid-column:1/-1;height:.26rem;margin:.45rem 0 0}
.pgLogro.si{border-color:var(--gold);background:linear-gradient(100deg,#efb85c24,#ffffff08)}
.pgLogro.si svg.med,.pgLogro.si em{color:var(--gold)}
.pgPers{display:grid;grid-template-columns:20rem 1fr;gap:1.5rem}
.pgVista{align-self:start;display:grid;gap:.7rem;position:sticky;top:0}
.pgChapa{display:grid;grid-template-columns:auto 1fr auto;gap:0 .8rem;align-items:center;padding:.8rem;background:linear-gradient(100deg,#efb85c26,#0b1213);border-left:3px solid var(--gold)}
.pgChapa .insig{width:3.6rem;height:3.6rem}
.pgChapa b{font:800 max(15px,1.5rem)/1 Narrow}
.pgChapa span{display:block;font:600 var(--chico)/1.3 Barlow;color:#b9c0b7}
.pgPieza{position:relative;height:8.6rem;background:var(--m) center/cover;clip-path:polygon(0 0,calc(100% - 1rem) 0,100% 1rem,100% 100%,0 100%)}
.pgPieza span{position:absolute;left:0;bottom:0;padding:.3rem .8rem;font:700 max(12px,.95rem) Narrow;letter-spacing:.06em;background:#0b1213d8}
.pgGrilla{display:grid;grid-template-columns:repeat(auto-fill,minmax(8.2rem,1fr));gap:.5rem;margin-bottom:1rem}
.pgCosa{position:relative;flex-direction:column;gap:.3rem;padding:.55rem .4rem .5rem;min-height:8rem;background:#ffffff08;border:1px solid #ffffff18;letter-spacing:0;transition:transform .15s,border-color .2s}
.pgCosa:hover{transform:translateY(-2px);border-color:#ffffff50}
.pgCosa .insig{width:4.4rem;height:4.4rem}
.pgCosa .tela{width:100%;height:4.4rem;background:var(--m) center/cover;display:block;opacity:1;transform:none}
.pgCosa b{font:700 max(12px,1rem)/1.1 Narrow}
.pgCosa span{display:flex;align-items:center;gap:.25rem;font:700 var(--chico)/1.1 Narrow;color:#a9b2a8}
.pgCosa.on{border-color:var(--gold);box-shadow:inset 0 3px var(--gold);background:#efb85c1c}
.pgCosa.on span{color:var(--gold)}
.pgCosa.no .insig,.pgCosa.no .tela{filter:grayscale(1) brightness(.75)!important;opacity:.45}
/* Guardado */
.pgGuarda{display:grid;grid-template-columns:1fr 1fr;gap:1.4rem;align-items:start}
.pgSec{display:grid;gap:.6rem;padding:.9rem 1rem 1rem;background:#ffffff08;border-top:2px solid #ffffff24}
.pgSec p{font:600 max(12px,.92rem)/1.45 Barlow;color:#cfd4cc}
.pgSec textarea{width:100%;height:5.6rem;padding:.6rem .7rem;resize:none;border:1px solid #ffffff30;background:#0b1213;color:#ffe3a6;font:700 max(12px,.95rem)/1.4 monospace;user-select:text;-webkit-user-select:text;outline:none}
.pgSec textarea:focus{border-color:var(--gold)}
.pgSec .fila{display:flex;gap:.5rem;flex-wrap:wrap;align-items:center}
.pgSec button{min-height:max(42px,2.8rem);padding:0 1.1rem;font:700 max(13px,1.05rem) Narrow;border:1px solid #efb85c88;color:var(--gold);background:#0f1718}
.pgSec button.si{color:#14100a;background:var(--gold)}
.pgSec output{font:700 max(12px,.95rem)/1.3 Barlow;color:#a8ee91}
.pgSec output.mal{color:#ff9e71}
.pgLuz{display:inline-block;transform:none;opacity:1;width:.65rem;height:.65rem;margin-right:.5rem;border-radius:50%;background:#7fe07f;box-shadow:0 0 .6rem #7fe07f}
.pgLuz.no{background:#8f9a92;box-shadow:none}
.pgClave{display:grid;gap:.35rem;margin:.6rem 0;padding:.9rem 1rem;background:#060b0c;border-left:4px solid var(--gold);animation:pgClave .35s cubic-bezier(.2,1.3,.4,1)}
.pgClave[hidden]{display:none}
.pgClave b{font:800 3.2rem/1 Narrow;letter-spacing:.09em;color:var(--gold);user-select:text}
.pgClave small{font:700 .95rem Narrow;letter-spacing:.05em;color:#cfd6ce}
@keyframes pgClave{from{opacity:0;transform:translateY(10px)}}
/* ---------- Cierre de partida ---------- */
.pgCierre{display:grid;grid-template-columns:20.5rem 1fr 17.5rem;gap:1.4rem;height:100%}
.pgCierre .pgYo{align-content:center}
.pgCierre .pgYo .grande{width:9rem;height:9rem}
.pgCierre .suma{font:800 2.5rem/1 Narrow;color:var(--gold);font-variant-numeric:tabular-nums}
.pgLista{min-height:0;overflow:hidden auto;scrollbar-width:none;align-self:center;max-height:100%}
.pgLista div{display:grid;grid-template-columns:1fr auto 5.2rem;gap:.8rem;align-items:baseline;padding:.34rem .2rem .36rem;border-bottom:1px solid #ffffff14;font:700 max(13px,1.14rem)/1.15 Narrow;letter-spacing:.02em;animation:pgRenglon .35s ease-out calc(.25s + var(--i)*.09s) backwards}
.pgLista div span{color:#a9b2a8;font-size:.92em}
.pgLista div b{text-align:right;color:var(--gold);font:inherit;font-variant-numeric:tabular-nums}
.pgNuevo{align-self:center;display:grid;gap:.4rem;max-height:100%;overflow:hidden auto;scrollbar-width:none}
.pgNuevo h4{margin:0;font:700 max(12px,.95rem) Narrow;letter-spacing:.12em;color:#c9cfc3}
.pgNuevo div{display:grid;grid-template-columns:auto 1fr;gap:0 .7rem;align-items:center;padding:.45rem .7rem;background:linear-gradient(100deg,#efb85c26,#ffffff08);border-left:3px solid var(--gold);animation:pgSubeT .4s ease-out calc(1.1s + var(--i)*.14s) backwards}
.pgNuevo div svg{grid-row:1/3;width:1.8rem;height:1.8rem;color:var(--gold)}
.pgNuevo div b{font:800 max(13px,1.12rem)/1.1 Narrow}
.pgNuevo div span{font:600 var(--chico)/1.2 Barlow;color:#b9c0b7}
.pgNuevo p{font:600 max(12px,.9rem)/1.4 Barlow;color:#b9c0b7}
.pgResumen{display:flex;gap:1.6rem;font:600 var(--chico) Barlow;color:#a9b2a8}
.pgResumen b{display:inline;font:800 max(14px,1.3rem) Narrow;color:#f2f0e4;margin-right:.35rem;font-variant-numeric:tabular-nums}
.pgGrado{display:grid;grid-template-columns:auto 1fr;gap:0 .6rem;align-items:center;text-align:left;margin-top:.6rem;padding:.45rem .7rem;background:#58c4d81c;border-left:3px solid #58c4d8;width:100%}
.pgGrado .insig{grid-row:1/3;width:2.6rem;height:2.6rem}
.pgGrado b{font:800 max(12px,1.05rem)/1.1 Narrow;color:#cdf6ff}
.pgGrado span{font:600 max(10px,.74rem)/1.25 Barlow;color:#9fc4cc}
/* ---------- Pausa y armería ---------- */
#pgPausa{min-height:max(40px,2.6rem);gap:.5rem;padding:0 .9rem 0 .5rem;font:700 max(12px,1rem) Narrow;letter-spacing:.06em;border:1px solid #efb85c66;background:#0f1718}
#pgPausa .insig{width:1.9rem;height:1.9rem}
#armory .amLock{position:relative}
#armory .amLock>span{display:grid;gap:.1rem}
#armory .amLock small{font:600 max(10px,.68rem)/1 Barlow;color:var(--dim)}
#armory .amLock>i{position:absolute;left:0;right:0;bottom:-.42rem;height:3px;width:auto;opacity:1;transform:none;background:linear-gradient(90deg,var(--gold) calc(var(--k)*100%),#ffffff2b 0)}
#armory .amGun .amLock small{display:none}
#armory .amGun .amLock{color:var(--gold)}
#armory .amPide{flex:none;font:700 max(10px,.72rem)/1.1 Narrow;letter-spacing:.03em;color:#8fd9e6;border:1px solid #58c4d866;padding:.16rem .36rem}
#armory .amGun .amPide{position:absolute;top:.3rem;right:.35rem}
#pgArm{position:absolute;left:50%;top:calc(var(--topH,0px) + 4.9rem);transform:translateX(-50%);display:flex;align-items:center;gap:.5rem;pointer-events:none;font:700 max(12px,.95rem) Narrow;letter-spacing:.05em;color:#e9e6d6}
#pgArm .insig{width:2rem;height:2rem}
#pgArm .pgBarra{width:7rem;margin:0}
#pgArm.lib{color:#bdf3ff}
#pgArm.lib .pgBarra u{background:linear-gradient(90deg,#2f8597,#8feaff)}
#armory.zoomed #pgArm{opacity:0}
@keyframes pgEntra{from{opacity:0;transform:translateX(1.5rem)}}
@keyframes pgBaja{from{opacity:0;transform:translate(-50%,-1.2rem)}}
@keyframes pgVelo{from{opacity:0}}
@keyframes pgSube{from{opacity:0;transform:translateY(1.2rem) scale(.985)}}
@keyframes pgSubeT{from{opacity:0;transform:translateY(.8rem)}}
@keyframes pgSello{0%{opacity:0;transform:scale(2.1) rotate(-14deg)}55%{opacity:1;transform:scale(.93)}100%{transform:none}}
@keyframes pgOnda{0%{opacity:0;transform:scale(.45) rotate(0)}25%{opacity:.8}100%{opacity:0;transform:scale(2.5) rotate(38deg)}}
@keyframes pgGolpe{from{transform:scale(1.28)}}
@keyframes pgLatido{40%{transform:scale(1.35)}}
@keyframes pgRenglon{from{opacity:0;transform:translateX(-.7rem)}}
@keyframes pgPagina{from{opacity:0;transform:translateX(.9rem)}}
@keyframes pgRaya{from{transform:scaleX(0)}}
@media (max-height:520px){
 .pgCard{height:97dvh;padding:.7rem 1.1rem .75rem;gap:.55rem}
 #pgMenu{width:min(25rem,36vw)}
 .pgHoja{grid-template-columns:17rem 1fr;gap:1.1rem}
 .pgYo .grande{width:8.4rem;height:8.4rem}
 .pgCierre{grid-template-columns:18rem 1fr 17rem;gap:1.1rem}
 .pgCierre .pgYo .grande{width:7.6rem;height:7.6rem}
 .pgPaso .insig{width:4.4rem;height:4.4rem}
 .pgPaso{flex-basis:13rem}
 .pgDatos{gap:.55rem}
 .pgTabs button{padding:0 .8rem}
 .pgSec .otro{height:4.4rem}
 .pgSec{gap:.4rem;padding:.6rem .9rem .7rem}
 #pgArm{top:6.6rem}
}
@media (orientation:portrait){.pgVelo{visibility:hidden}}
@media (prefers-reduced-motion:reduce){.pgVelo *,#pgSube *,#pgMenu{animation:none!important}}
`;
const ICONO = { arma: 'rifleIcon', mira: 'target', boca: 'rifleIcon', lateral: 'laserIcon', inferior: 'handIcon', cargador: 'reloadIcon', municion: 'bullet', pintura: 'badge', emblema: 'badge' };
const icono = (d) => '<svg><use href="#' + (ICONO[d.zona] || ICONO[d.tipo] || 'badge') + '"/></svg>';
const nombreDe = (d) => (d.tipo === 'pieza' && d.zona === 'inferior' && !/vertical|bípode|tope/i.test(d.nombre) ? 'Agarre ' + d.nombre.toLowerCase() : d.tipo === 'pieza' && d.zona === 'cargador' ? 'Cargador ampliado' : d.tipo === 'pieza' && d.zona === 'municion' ? 'Munición trazadora' : d.tipo === 'pieza' && d.opcion === 'supfunda' ? 'Silenciador con funda' : d.tipo === 'pieza' && d.opcion === 'supmono' ? 'Silenciador monobloque' : d.tipo === 'pieza' && d.opcion === 'vertical' ? 'Agarre vertical' : d.nombre);
const MEDALLA = '<svg class="med" viewBox="0 0 24 24"><path d="M8 2l4 6 4-6M12 8a7 7 0 1 0 .01 0M12 11.500l1.200 2.300 2.500.4-1.800 1.800.4 2.500-2.300-1.100-2.300 1.100.4-2.500L8.300 14.200l2.500-.4z"/></svg>';

export function buildProgreso(deps) {
  const P = deps.progreso,
    { audio } = deps,
    style = el('style');
  style.textContent = CSS;
  document.head.append(style);
  const $ = (id) => document.getElementById(id);

  // ---------- Avisos sueltos ----------
  const cola = [];
  function aviso(html) {
    cola.push(html);
    if (!$('pgAviso')) sigue();
  }
  function sigue() {
    $('pgAviso')?.remove();
    const html = cola.shift();
    if (!html) return;
    const box = el('div', '', '<div>' + html + '</div>'),
      ok = el('button', '', 'ENTENDIDO');
    box.id = 'pgAviso';
    box.setAttribute('role', 'status');
    ok.onclick = () => (audio.uiClick(), sigue());
    box.append(ok);
    document.body.append(box);
    // En plena partida no se puede tocar: se va solo.
    if (deps.state()) setTimeout(() => box.isConnected && sigue(), 6500);
  }
  const listaCambios = (cs) => cs.map((c) => esc(c.de) + ' → <b>' + esc(c.a) + '</b> (rango ' + c.rango + ')').join(' · ');

  // ---------- Tarjeta del menú ----------
  const menu = el('button', '', '');
  menu.id = 'pgMenu';
  menu.setAttribute('aria-label', 'Tu rango y tu hoja de servicio');
  menu.onclick = () => perfil('hoja');
  $('menu').append(menu);
  function pintaMenu() {
    const a = P.avance(),
      d = proximo(a.n);
    const html =
      usar('r', a.n) + '<small>RANGO ' + a.n + '</small><b>' + a.rango.nombre + '</b><i class="pgBarra" style="--k:' + a.k.toFixed(3) + '"><u></u></i>' +
      '<em>' + (a.tope ? 'Llegaste a la cima del escalafón.' : 'Faltan ' + mil(a.falta) + (d && d.rango === a.n + 1 ? ' para ' + esc(nombreDe(d)) : ' para el próximo')) + '</em>';
    if (menu.dataset.h !== html) (menu.innerHTML = html), (menu.dataset.h = html);
  }

  // ---------- Barra chica del HUD ----------
  const chip = el('aside');
  chip.id = 'pgChip';
  $('vitals').append(chip);
  let chipKey = '',
    chipT = 0;
  function pintaChip(suma) {
    const lib = P.juego.lib,
      a = lib ? P.avancePartida() : P.avance(),
      key = lib + ':' + a.n;
    if (key !== chipKey) {
      chipKey = key;
      chip.className = lib ? 'lib' : '';
      chip.title = lib ? 'Grado de esta partida' : a.rango.nombre;
      chip.innerHTML = (lib ? usar('g', a.n) : usar('r', a.n)) + '<span>' + (lib ? 'GRADO ' + a.rango.corto + ' DE LA PARTIDA' : a.rango.corto) + '</span><i class="pgBarra"><u></u></i>';
    }
    chip.lastElementChild.style.setProperty('--k', a.k.toFixed(3));
    if (!suma) return;
    chip.classList.remove('suma');
    void chip.offsetWidth;
    chip.classList.add('suma');
    clearTimeout(chipT);
    chipT = setTimeout(() => chip.classList.remove('suma'), 3200);
  }

  // ---------- Carteles de experiencia ----------
  const gana = el('div', '', '<b></b>');
  gana.id = 'pgGana';
  $('game').append(gana);
  let monto = 0,
    ganaT = 0;
  const renglones = new Map();
  function limpiaGana() {
    monto = 0;
    renglones.clear();
    gana.classList.remove('on');
    setTimeout(() => !gana.classList.contains('on') && gana.querySelectorAll('span').forEach((s) => s.remove()), 380);
  }
  function muestraGana(list) {
    if (!gana.classList.contains('on')) gana.querySelectorAll('span').forEach((s) => s.remove()), renglones.clear();
    for (const [que, , exp, texto] of list) {
      if (!exp || !PREMIOS[que]) continue;
      monto += exp;
      const name = texto || PREMIOS[que].uno;
      let r = renglones.get(name);
      if (!r) {
        r = { e: el('span'), exp: 0 };
        renglones.set(name, r);
        gana.append(r.e);
        if (gana.children.length > 5) {
          const old = gana.children[1];
          for (const [k, q] of renglones) if (q.e === old) renglones.delete(k);
          old.remove();
        }
      }
      r.exp += exp;
      r.e.innerHTML = esc(name) + '<i>' + mil(r.exp) + '</i>';
    }
    if (!monto) return;
    gana.firstElementChild.textContent = '+' + mil(monto);
    gana.classList.add('on');
    gana.classList.remove('golpe');
    void gana.offsetWidth;
    gana.classList.add('golpe');
    clearTimeout(ganaT);
    ganaT = setTimeout(limpiaGana, 2600);
  }

  // ---------- Subida de rango o de grado ----------
  const subidas = [];
  let subiendo = null;
  function sube(s) {
    subidas.push(s);
    if (!subiendo) otraSubida();
  }
  function otraSubida() {
    subiendo?.remove();
    subiendo = null;
    const s = subidas.shift();
    if (!s || !deps.state()) return void (subidas.length = 0);
    const { lib, n, nuevos } = s,
      r = (lib ? GRADOS : RANGOS)[n - 1];
    subiendo = el(
      'div',
      lib ? 'lib' : '',
      '<div class="aro">' + [0, 1, 2].map((k) => '<i style="--d:' + (0.12 + k * 0.22) + 's"></i>').join('') + (lib ? usar('g', n) : usar('r', n)) + '</div><small>' + (lib ? 'GRADO ' + r.corto + ' EN ESTA PARTIDA' : 'ASCENSO  ·  RANGO ' + n) + '</small><h3>' + r.nombre.toUpperCase() + '</h3>' +
        (nuevos.length ? '<div class="nuevos">' + nuevos.slice(0, 5).map((d, i) => '<span style="--d:' + (0.55 + i * 0.12) + 's">' + esc(nombreDe(d)) + '</span>').join('') + '</div>' : ''),
    );
    subiendo.id = 'pgSube';
    $('game').append(subiendo);
    audio.promote(lib);
    navigator.vibrate?.([30, 50, 60]);
    const box = subiendo,
      dura = nuevos.length ? 4600 : 3400;
    setTimeout(() => box.classList.add('fuera'), dura - 500);
    setTimeout(() => subiendo === box && otraSubida(), dura);
  }

  // ---------- Cierre de partida ----------
  let cierre = null,
    cierreT = 0;
  function cierraCierre(volver = true) {
    clearTimeout(cierreT);
    if (!cierre) return;
    cierre.remove();
    cierre = null;
    if (volver) deps.lock();
  }
  function abreCierre(f) {
    cierraCierre(false);
    deps.rest();
    const filas = Object.entries(f.cuentas || {})
        .filter(([k, [, exp]]) => PREMIOS[k] && exp > 0)
        .sort((a, b) => b[1][1] - a[1][1]),
      nuevos = desbloqueos().filter((d) => d.rango > f.rangoAntes && d.rango <= avance(f.ahora).n),
      a1 = avance(f.ahora),
      d = proximo(a1.n);
    cierre = el(
      'section',
      'pgVelo',
      '<article class="pgCard" role="dialog" aria-label="Resumen de la partida"><div class="pgCab"><svg><use href="#badge"/></svg> PARTE DE COMBATE<span style="flex:1"></span><div class="pgResumen"><span><b>' + f.bajas + '</b>bajas</span><span><b>' + f.muertes + '</b>muertes</span><span><b>' + f.puesto + '.º</b>de ' + f.de + '</span></div></div>' +
        '<div class="pgCierre"><div class="pgYo"><div class="ins"></div><small></small><h3></h3><i class="pgBarra"><u></u></i><p class="faltan"></p><div class="suma">+0</div><p>de experiencia' + (f.gano ? ' con la victoria' : '') + '</p>' +
        (f.lib ? '<div class="pgGrado">' + usar('g', f.grado) + '<b>Grado ' + GRADOS[f.grado - 1].corto + ', ' + GRADOS[f.grado - 1].nombre + '</b><span>Fue el de esta partida. La próxima arranca de cero.</span></div>' : '') +
        '</div><div class="pgLista">' +
        (filas.length ? filas.map(([k, [n, exp]], i) => '<div style="--i:' + i + '">' + PREMIOS[k].varios + '<span>' + (['terminar', 'ganar', 'podio'].includes(k) ? '' : '× ' + mil(n)) + '</span><b>+' + mil(exp) + '</b></div>').join('') : '<p>Esta vez no sumaste. Tomar posiciones, ayudar a los tuyos y voltear rivales da experiencia.</p>') +
        '</div><div class="pgNuevo"><h4>' + (nuevos.length ? 'DESBLOQUEASTE' : 'LO QUE SIGUE') + '</h4>' +
        (nuevos.length ? nuevos : d ? desbloqueos().filter((q) => q.rango === d.rango) : [])
          .slice(0, 6)
          .map((q, i) => '<div style="--i:' + i + '">' + icono(q) + '<b>' + esc(nombreDe(q)) + '</b><span>' + (nuevos.length ? esc(q.clase) : 'Con el rango ' + q.rango) + '</span></div>')
          .join('') +
        '</div></div><div class="pgPie"><p>' + (P.juego.modo === 'libre' ? 'En la práctica todo el equipo está a mano; en las demás partidas vale lo que desbloqueaste.' : 'Lo desbloqueado ya está en la armería.') + '</p><button type="button" class="cta pgSeguir">SEGUIR</button></div></article>',
    );
    cierre.id = 'pgFin';
    document.body.append(cierre);
    cierre.querySelector('.pgSeguir').onclick = () => (audio.uiClick(), cierraCierre());
    // La barra avanza por los rangos que se subieron, con el total corriendo.
    const ins = cierre.querySelector('.ins'),
      [small, h3, barra, faltan, suma] = ['small', 'h3', '.pgBarra', '.faltan', '.suma'].map((q) => cierre.querySelector('.pgYo ' + q)),
      box = cierre,
      total = f.exp,
      t0 = performance.now() + 700,
      dura = Math.min(3600, 1100 + 500 * (a1.n - f.rangoAntes));
    let visto = 0,
      tic = 0;
    const paso = () => {
      if (cierre !== box) return;
      const u = Math.max(0, Math.min(1, (performance.now() - t0) / dura)),
        e = 1 - (1 - u) ** 2.2,
        a = avance(f.antes + (f.ahora - f.antes) * e);
      if (a.n !== visto) {
        if (visto) audio.promote(false);
        visto = a.n;
        ins.innerHTML = usar('r', a.n, 'grande');
        small.textContent = 'RANGO ' + a.n;
        h3.textContent = a.rango.nombre;
        barra.firstElementChild.style.transition = 'none';
      }
      barra.style.setProperty('--k', a.k.toFixed(4));
      suma.textContent = '+' + mil(total * e);
      faltan.textContent = a.tope ? 'Cima del escalafón' : 'Faltan ' + mil(a.falta) + ' para el rango ' + (a.n + 1);
      if (u > 0 && u < 1 && performance.now() - tic > 70) (tic = performance.now()), audio.tally(u);
      if (u < 1) requestAnimationFrame(paso);
    };
    paso();
  }

  // ---------- Hoja de servicio ----------
  const TABS = [['hoja', 'HOJA DE SERVICIO'], ['camino', 'RANGOS'], ['logros', 'LOGROS'], ['pers', 'PERSONALIZAR'], ['guarda', 'GUARDADO']];
  let panel = null,
    tab = 'hoja',
    camino = null;
  function cierraPerfil() {
    panel?.remove();
    panel = null;
  }
  function perfil(cual = tab) {
    tab = cual;
    audio.bootSound();
    audio.uiOpen();
    if (!panel) {
      deps.rest();
      panel = el('section', 'pgVelo', '<article class="pgCard" role="dialog" aria-label="Tu progreso"><div class="pgCab"><svg><use href="#badge"/></svg><nav class="pgTabs"></nav></div><div class="pgCuerpo"></div><div class="pgPie"><p></p><button type="button" class="cta pgVolver">VOLVER</button></div></article>');
      panel.id = 'perfil';
      const nav = panel.querySelector('.pgTabs');
      for (const [k, name] of TABS) {
        const b = el('button', '', name);
        b.dataset.k = k;
        b.onclick = () => (audio.uiClick(), (tab = k), pagina());
        nav.append(b);
      }
      panel.querySelector('.pgVolver').onclick = () => (audio.uiClick(), cierraPerfil());
      panel.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Escape') cierraPerfil();
      });
      document.body.append(panel);
      panel.querySelector('.pgVolver').focus({ preventScroll: true });
    }
    pagina();
  }
  function pagina() {
    if (!panel) return;
    for (const b of panel.querySelectorAll('.pgTabs button')) b.classList.toggle('on', b.dataset.k === tab);
    const cuerpo = panel.querySelector('.pgCuerpo'),
      pie = panel.querySelector('.pgPie p');
    pie.textContent = { hoja: 'Todo lo que jugaste, en todos tus equipos.', camino: 'Se gana jugando: bajas, asistencias, curar, reanimar, tomar y defender posiciones, llevar suministros y terminar la partida.', logros: 'Algunos logros dan un emblema para Personalizar.', pers: 'Son adornos: no cambian ninguna estadística.', guarda: '' }[tab];
    const caja = el('div');
    cuerpo.replaceChildren(caja);
    cuerpo.scrollTop = 0;
    ({ hoja, camino: rangos, logros, pers, guarda })[tab](caja);
  }
  function hoja(box) {
    const t = P.totales(),
      a = P.avance(),
      fav = Object.entries(t.armas).sort((x, y) => y[1][0] - x[1][0])[0],
      dato = (v, name, i, oro) => '<div class="pgDato' + (oro ? ' oro' : '') + '" style="--i:' + i + '"><b>' + v + '</b><span>' + name + '</span></div>';
    box.className = 'pgHoja';
    box.innerHTML =
      '<div class="pgYo">' + usar('r', a.n, 'grande') + '<small>RANGO ' + a.n + ' DE ' + MAXIMO + '</small><h3>' + a.rango.nombre + '</h3><i class="pgBarra" style="--k:' + a.k.toFixed(3) + '"><u></u></i><p>' + (a.tope ? 'Cima del escalafón' : 'Faltan ' + mil(a.falta) + ' de experiencia') + '</p><div class="chapa" style="margin-top:.6rem">' + usar('e', P.perfil.puesto.emblema) + esc(deps.name() || 'Soldado') + '</div><p>' + mil(a.exp) + ' en total</p></div>' +
      '<div class="pgDatos"><div class="pgFila">' +
      dato(horas(t.segundos), 'jugadas', 0, 1) + dato(mil(t.bajas), 'bajas', 1, 1) + dato((t.bajas / Math.max(1, t.muertes)).toFixed(2).replace('.', ','), 'bajas por muerte', 2, 1) + dato(pct(t.aciertos, t.tiros), 'precisión', 3, 1) + dato(pct(t.ganadas, t.partidas), 'victorias', 4, 1) +
      dato(mil(t.asistencias), 'asistencias', 5) + dato(pct(t.cabezas, t.bajas), 'bajas a la cabeza', 6) + dato(mil(t.capturas), 'posiciones tomadas', 7) + dato(mil(t.levantados), 'reanimados', 8) + dato(mil(t.vehiculos), 'vehículos destruidos', 9) +
      '</div><div class="pgDoble"><div><h4>ARMA FAVORITA</h4><div class="pgArma"><svg><use href="#rifleIcon"/></svg><div>' +
      (fav && fav[1][0] ? '<b>' + WEAPONS[fav[0]].name + '</b><span>' + mil(fav[1][0]) + ' bajas · ' + pct(fav[1][2], fav[1][1]) + ' de precisión</span>' : '<b>Todavía ninguna</b><span>Aparece con tus primeras bajas.</span>') +
      '</div></div></div><div><h4>VICTORIAS POR MAPA</h4>' +
      Object.entries(MAPS).map(([k, m]) => {
        const [p, g] = t.mapas[k] || [0, 0];
        return '<div class="pgMapa">' + m.title + '<i class="pgBarra" style="--k:' + (p ? g / p : 0).toFixed(3) + '"><u></u></i><span>' + (p ? g + ' de ' + p : 'sin jugar') + '</span></div>';
      }).join('') +
      '</div></div></div>';
  }
  function rangos(box) {
    camino ??= P.juego.lib ? 'partida' : 'permanente';
    const lib = camino === 'partida',
      a = lib ? P.avancePartida() : P.avance(),
      aca = lib && !P.juego.lib ? 0 : a.n,
      piso = lib ? PISO_PARTIDA : PISO,
      todo = desbloqueos(camino);
    box.className = 'pgCamino';
    box.innerHTML =
      '<div class="pgElige"><button type="button" data-c="permanente"' + (lib ? '' : ' class="on"') + '>PERMANENTE</button><button type="button" data-c="partida"' + (lib ? ' class="on"' : '') + '>LIBERATION, POR PARTIDA</button><p>' + (lib ? 'En Liberation todos arrancan de cero en cada partida. Este grado habilita el equipo mientras dura y después se borra.' : 'Se guarda para siempre y habilita el equipo en todos los modos, menos Liberation.') + '</p></div><div class="pgRiel">' +
      (lib ? GRADOS : RANGOS)
        .map((r) => {
          const abre = todo.filter((d) => d.rango === r.n);
          return '<div class="pgPaso' + (r.n === aca ? ' aca' : r.n > (aca || 99) ? ' falta' : '') + '">' + insDe(r.n, lib) + '<em>' + (lib ? 'GRADO ' + r.corto : 'RANGO ' + r.n) + '</em><b>' + r.nombre + '</b><small>' + mil(piso[r.n - 1]) + '</small><ul>' + abre.slice(0, 7).map((d) => '<li>' + esc(nombreDe(d)) + '<i>' + esc(d.clase) + '</i></li>').join('') + '</ul></div>';
        })
        .join('') +
      '</div>';
    for (const b of box.querySelectorAll('.pgElige button')) b.onclick = () => (audio.uiClick(), (camino = b.dataset.c), pagina());
    const riel = box.querySelector('.pgRiel'),
      yo = box.querySelector('.aca');
    if (yo) riel.scrollLeft = yo.offsetLeft - riel.offsetLeft - riel.clientWidth / 2 + yo.offsetWidth / 2;
    riel.addEventListener('wheel', (e) => (riel.scrollLeft += e.deltaY || e.deltaX), { passive: true });
  }
  function logros(box) {
    const t = P.totales();
    box.className = 'pgLogros';
    box.innerHTML = LOGROS.map((l) => {
      const v = Math.min(t[l.de[0]], l.de[1]),
        si = !!P.perfil.logros[l.id],
        da = COSMETICOS.find((c) => c.gana?.logro === l.id);
      return '<div class="pgLogro' + (si ? ' si' : '') + '">' + MEDALLA + '<b>' + l.nombre + '</b><em>' + (si ? 'LISTO' : mil(v) + ' / ' + mil(l.de[1])) + '</em><span>' + l.texto + (da ? ' Da el emblema ' + da.nombre + '.' : '') + '</span><i class="pgBarra" style="--k:' + (si ? 1 : v / l.de[1]).toFixed(3) + '"><u></u></i></div>';
    }).join('');
  }
  function pers(box) {
    const puesto = P.perfil.puesto,
      a = P.avance(),
      como = (c) => (c.gana?.rango ? 'Rango ' + c.gana.rango : c.gana?.logro ? LOGROS.find((l) => l.id === c.gana.logro).nombre : ''),
      cosa = (c) => {
        const mia = P.tiene(c.id),
          on = puesto[c.tipo] === c.id;
        return '<button type="button" class="pgCosa' + (on ? ' on' : '') + (mia ? '' : ' no') + '" data-id="' + c.id + '" data-tipo="' + c.tipo + '" aria-pressed="' + on + '">' + (c.tipo === 'emblema' ? usar('e', c.id) : '<i class="tela" style="--m:url(' + muestra(c.id) + ')"></i>') + '<b>' + c.nombre + '</b><span>' + (on ? 'Puesto' : mia ? 'Elegir' : CANDADO + como(c)) + '</span></button>';
      };
    box.className = 'pgPers';
    box.innerHTML =
      '<div class="pgVista"><div class="pgChapa">' + usar('e', puesto.emblema) + '<div><b>' + esc(deps.name() || 'Soldado') + '</b><span>' + a.rango.nombre + '</span></div>' + usar('r', a.n) + '</div><div class="pgPieza" style="--m:url(' + muestra(puesto.pintura, true) + ')"><span>Pintura ' + esc(COSMETICOS.find((c) => c.id === puesto.pintura)?.nombre || '') + '</span></div><p style="font:600 var(--chico)/1.4 Barlow;color:#a9b2a8">Así te ven en la tabla. La pintura va en tus armas y la ven todos.</p></div>' +
      '<div class="pgSec" style="padding:0;background:none;border:0"><div><h4>EMBLEMAS</h4><div class="pgGrilla">' + COSMETICOS.filter((c) => c.tipo === 'emblema').map(cosa).join('') + '</div><h4>PINTURAS DE ARMA</h4><div class="pgGrilla">' + COSMETICOS.filter((c) => c.tipo === 'pintura').map(cosa).join('') + '</div></div></div>';
    for (const b of box.querySelectorAll('.pgCosa'))
      b.onclick = () => {
        if (!P.poner(b.dataset.tipo, b.dataset.id)) {
          b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], 240);
          return audio.uiClick();
        }
        audio.attach(true);
        const at = panel.querySelector('.pgCuerpo').scrollTop;
        pagina();
        panel.querySelector('.pgCuerpo').scrollTop = at;
      };
  }
  function guarda(box) {
    const n = P.nube,
      e = n.estado(),
      nom = P.perfil.nom,
      luz = (si, t) => '<p><i class="pgLuz' + (si ? '' : ' no') + '"></i>' + t + '</p>';
    box.className = 'pgGuarda';
    box.innerHTML =
      '<div class="pgSec"><h4>DÓNDE SE GUARDA</h4>' +
      luz(nom, nom ? 'En tu cuenta, como <b>' + esc(nom.n) + '</b>: el mismo progreso en la PC y en el celular.' : 'Registrá tu nombre para tener el mismo progreso en la PC y en el celular.') +
      luz(1, 'En este equipo, con una copia de respaldo.') +
      (n.tipo === 'play'
        ? luz(e.sesion, e.sesion ? 'En Google Play Juegos' + (e.jugador ? ', como <b>' + esc(e.jugador) + '</b>' : '') + '.' : 'Google Play Juegos está sin conectar. Si lo conectás, tu cuenta vuelve sola al cambiar de celular.')
        : n.tipo === 'archivo'
          ? luz(1, 'También en un archivo del juego en esta PC.')
          : '') +
      '<div class="fila">' + (nom ? '<button type="button" data-a="sync">SINCRONIZAR AHORA</button>' : '') + (n.tipo === 'play' ? (e.sesion ? (e.logros ? '<button type="button" data-a="logros">LOGROS</button>' : '') + (e.tabla ? '<button type="button" data-a="tabla">POSICIONES</button>' : '') : '<button type="button" class="si" data-a="entrar">CONECTAR</button>') : '') + '</div><output aria-live="polite"></output></div>' +
      '<div class="pgSec">' +
      (nom
        ? '<h4>USAR EN OTRO EQUIPO</h4><p>Pedí un código acá y escribilo en el otro, en <b>Ya juego en otro equipo</b> o en esta misma pantalla. Se juntan los dos progresos.</p><div class="pgClave" hidden><b></b><small></small></div><div class="fila"><button type="button" class="si" data-a="codigo">MOSTRAR CÓDIGO</button></div>'
        : '<h4>PASAR EL PROGRESO A OTRO EQUIPO</h4><p>Copiá este código y pegalo en el otro. No se pierde nada y repetirlo no suma de más.</p><textarea class="mio" readonly spellcheck="false" aria-label="Tu código"></textarea><div class="fila"><button type="button" class="si" data-a="copiar">COPIAR CÓDIGO</button></div>') +
      '<output aria-live="polite"></output><h4 style="margin-top:.8rem">TRAER DE OTRO EQUIPO</h4><textarea class="otro" spellcheck="false" autocomplete="off" autocapitalize="characters" placeholder="Escribí o pegá acá el código" aria-label="Código del otro equipo"></textarea><div class="fila"><button type="button" data-a="traer">TRAER PROGRESO</button></div><output aria-live="polite"></output></div>';
    const [out1, out2, out3] = box.querySelectorAll('output'),
      mio = box.querySelector('.mio'),
      di = (o, t, mal) => ((o.textContent = t), o.classList.toggle('mal', !!mal));
    if (mio) (mio.value = P.codigo()), (mio.onfocus = () => mio.select());
    box.onclick = async (ev) => {
      const boton = ev.target.closest('[data-a]'),
        a = boton?.dataset.a;
      if (!a) return;
      audio.uiClick();
      if (a === 'copiar') {
        let ok = false;
        try {
          await navigator.clipboard.writeText(mio.value);
          ok = true;
        } catch {
          mio.focus();
          mio.select();
          try {
            ok = document.execCommand('copy');
          } catch {}
        }
        di(out2, ok ? 'Copiado. Pegalo en el otro equipo.' : 'Mantené apretado el código para copiarlo.', !ok);
      } else if (a === 'codigo') {
        const clave = box.querySelector('.pgClave');
        boton.disabled = true;
        di(out2, 'Pidiendo el código…');
        try {
          // Primero sube lo último: el otro equipo tiene que encontrar todo.
          await P.alServidor();
          const r = await P.cuenta.codigo(nom.k),
            c = r.codigo.toUpperCase();
          clave.firstChild.textContent = c.slice(0, 4) + '-' + c.slice(4);
          clave.lastChild.textContent = 'SIRVE UNA VEZ, POR 10 MINUTOS. NO SE LO PASES A NADIE.';
          clave.hidden = false;
          boton.textContent = 'OTRO CÓDIGO';
          di(out2, '');
        } catch (x) {
          di(out2, x.message, true);
        }
        boton.disabled = false;
      } else if (a === 'traer') {
        const text = box.querySelector('.otro').value,
          corto = P.cuenta.limpio(text);
        if (corto) {
          boton.disabled = true;
          di(out3, 'Buscando tu cuenta…');
          try {
            const r = await P.vincular(corto);
            aviso('Este equipo ya usa la cuenta de <b>' + esc(r.nombre) + '</b>' + (r.suma > 0 ? ': sumaste ' + mil(r.suma) + ' de experiencia.' : '.'));
            pagina();
          } catch (x) {
            di(out3, x.message, true);
            boton.disabled = false;
          }
          return;
        }
        const r = P.importar(text);
        if (r.error) return di(out3, r.error, true);
        di(out3, r.suma ? 'Listo: sumaste ' + mil(r.suma) + ' de experiencia.' : 'Listo: ya tenías todo lo de ese equipo.');
        if (mio) mio.value = P.codigo();
      } else if (a === 'entrar') {
        di(out1, 'Conectando…');
        const r = await n.entrar();
        if (r.error || !n.estado().sesion) return di(out1, 'No se pudo conectar con Google Play Juegos. Probá de nuevo en un rato.', true);
        await P.sincronizar();
        pagina();
      } else if (a === 'sync') {
        di(out1, 'Sincronizando…');
        if (n.tipo === 'play' && n.estado().sesion) P.sincronizar();
        const ok = await P.alServidor();
        di(out1, ok ? 'Todo al día.' : 'No se pudo. Se reintenta solo.', !ok);
      } else n.ver(a);
    };
  }

  // ---------- Pausa y armería ----------
  const pausa = el('button');
  pausa.id = 'pgPausa';
  pausa.onclick = () => perfil(P.juego.lib ? 'camino' : 'hoja');
  $('reportPause').before(pausa);
  const arm = el('div');
  arm.id = 'pgArm';
  $('armory').append(arm);
  function pintaPausa() {
    const lib = P.juego.lib,
      a = lib ? P.avancePartida() : P.avance(),
      html = insDe(a.n, lib) + '<span>' + (lib ? 'GRADO ' + a.rango.corto + ' EN ESTA PARTIDA' : a.rango.nombre.toUpperCase()) + '</span>';
    if (pausa.dataset.h !== html) (pausa.innerHTML = html), (pausa.dataset.h = html);
    arm.className = lib ? 'lib' : '';
    arm.innerHTML = insDe(a.n, lib) + '<span>' + (lib ? 'GRADO ' + a.rango.corto + ' EN ESTA PARTIDA' : 'RANGO ' + a.n) + '</span><i class="pgBarra" style="--k:' + a.k.toFixed(3) + '"><u></u></i><span>' + (P.juego.dentro && P.juego.modo === 'libre' ? 'PRÁCTICA: TODO A MANO' : a.tope ? '' : 'FALTAN ' + mil(a.falta)) + '</span>';
  }

  // ---------- Conexiones ----------
  P.on('gana', (list) => {
    muestraGana(list);
    pintaChip(true);
  });
  P.on('cambio', () => {
    pintaMenu();
    pintaPausa();
    if (deps.state()) pintaChip(false);
    deps.sync();
  });
  P.on('entrar', () => {
    chipKey = '';
    camino = null;
    limpiaGana();
    pintaChip(false);
    pintaPausa();
  });
  P.on('rango', ({ ahora, nuevos }) => {
    // En Liberation manda el grado de la partida: el ascenso permanente se cuenta al final.
    if (!P.juego.lib) sube({ lib: false, n: ahora, nuevos });
  });
  P.on('grado', ({ ahora, nuevos }) => sube({ lib: true, n: ahora, nuevos }));
  P.on('logros', (list) => list.forEach((l) => deps.toast?.('LOGRO  ·  ' + l.nombre.toUpperCase())));
  P.on('fin', (f) => {
    // Primero la victoria o la derrota y los mejores; después, el parte propio.
    clearTimeout(cierreT);
    cierreT = setTimeout(() => deps.state() && abreCierre(f), 3600);
  });
  P.on('nueva', ({ lib }) => {
    chipKey = '';
    limpiaGana();
    if (lib) deps.deCero(), aviso('Empezó una partida nueva: <b>el grado y el arsenal de Liberation arrancan de cero</b>.');
  });
  P.on('puesto', () => (pintaMenu(), deps.luce()));
  P.on('aviso', (t) => aviso(esc(t)));
  if (P.rescate === 'copia') aviso('Lo guardado estaba dañado y <b>se recuperó de la copia de respaldo</b>.');
  else if (P.rescate === 'nuevo') aviso('Lo guardado en este equipo estaba dañado y no se pudo leer. Si tenés tu código o Google Play Juegos, <b>tu progreso vuelve desde ahí</b>.');
  if (deps.cambiadas?.length) aviso('Llegaron los rangos. Tu equipo guardado tenía piezas que todavía no desbloqueaste: ' + listaCambios(deps.cambiadas) + '. En la práctica podés seguir usando todo.');
  pintaMenu();
  pintaPausa();
  return {
    perfil,
    aviso,
    cierre: abreCierre,
    sube,
    gana: (l) => (muestraGana(l), pintaChip(true)),
    // Para el botón atrás del celular: cierra lo que esté abierto.
    atras() {
      if (panel) return cierraPerfil(), true;
      if (cierre) return cierraCierre(), true;
      return false;
    },
    fuera() {
      cierraCierre(false);
      subidas.length = 0;
      subiendo?.remove();
      subiendo = null;
      limpiaGana();
    },
  };
}
