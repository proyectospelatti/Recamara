// Tamaño de la pantalla, guardado. Preguntárselo a la página en cada cuadro la obliga a reacomodarse entera
// (todo el marcador) antes de contestar: en un teléfono modesto eran 2,5 ms por cuadro.
export const pantalla = { w: innerWidth, h: innerHeight };
const medir = () => ((pantalla.w = innerWidth), (pantalla.h = innerHeight));
// En la fase de captura: antes de que cualquier otro reciba el aviso.
for (const e of ['resize', 'orientationchange', 'fullscreenchange', 'pageshow']) addEventListener(e, medir, true);
globalThis.visualViewport?.addEventListener('resize', medir);
