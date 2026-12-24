// Texturas sacadas de fotos reales (Poly Haven, ambientCG y cgbookcase, licencia CC0).
// Van dentro del juego y se abren de fondo: hasta que están, se ven las pintadas por código, y si
// el navegador no las puede abrir, quedan esas.
import metal from './texturas/metal.webp';
import steel from './texturas/steel.webp';
import polymer from './texturas/polymer.webp';
import rubber from './texturas/rubber.webp';
import wood from './texturas/wood.webp';
import canvas from './texturas/canvas.webp';
import tread from './texturas/tread.webp';
import paint from './texturas/paint.webp';
import armor from './texturas/armor.webp';
import m00 from './texturas/mundo_00.webp';
import m01 from './texturas/mundo_01.webp';
import m02 from './texturas/mundo_02.webp';
import m03 from './texturas/mundo_03.webp';
import m04 from './texturas/mundo_04.webp';
import m05 from './texturas/mundo_05.webp';
import m06 from './texturas/mundo_06.webp';
import m07 from './texturas/mundo_07.webp';
import m08 from './texturas/mundo_08.webp';
import m09 from './texturas/mundo_09.webp';
import m10 from './texturas/mundo_10.webp';
import m11 from './texturas/mundo_11.webp';
import m12 from './texturas/mundo_12.webp';
import m13 from './texturas/mundo_13.webp';
import m15 from './texturas/mundo_15.webp';
import m16 from './texturas/mundo_16.webp';
import m17 from './texturas/mundo_17.webp';
import m19 from './texturas/mundo_19.webp';
import m20 from './texturas/mundo_20.webp';
import m21 from './texturas/mundo_21.webp';
import m22 from './texturas/mundo_22.webp';
import m23 from './texturas/mundo_23.webp';
import m24 from './texturas/mundo_24.webp';
import m25 from './texturas/mundo_25.webp';
import h_copa from './texturas/hoja_copa.webp';
import h_pino from './texturas/hoja_pino.webp';
import h_matorral from './texturas/hoja_matorral.webp';
import h_ramitas from './texturas/hoja_ramitas.webp';
import h_ramitas_secas from './texturas/hoja_ramitas_secas.webp';
import h_pasto from './texturas/hoja_pasto.webp';
import h_roble_lejos from './texturas/hoja_roble_lejos.webp';
import h_pino_lejos from './texturas/hoja_pino_lejos.webp';
import h_seco from './texturas/hoja_seco.webp';
import h_cipres from './texturas/hoja_cipres.webp';

// Hojas, ramas y plantas enteras (hechas con Gemini y recortadas): color arriba y silueta abajo.
export const LEAF_PHOTO = { copa: h_copa, pino: h_pino, matorral: h_matorral, pasto: h_pasto, roble_lejos: h_roble_lejos, pino_lejos: h_pino_lejos, seco: h_seco, cipres: h_cipres, ramitas: h_ramitas, ramitas_secas: h_ramitas_secas };
// Mundo: color arriba y relieve abajo. La lona (22) va primero: otras capas usan su trama.
export const LAYER_PHOTO = { 22: m22, 0: m00, 1: m01, 2: m02, 3: m03, 4: m04, 5: m05, 6: m06, 7: m07, 8: m08, 9: m09, 10: m10, 11: m11, 12: m12, 13: m13, 15: m15, 16: m16, 17: m17, 19: m19, 20: m20, 21: m21, 23: m23, 24: m24, 25: m25 };
// Armas, vehículos y equipo: color, rugosidad y relieve, uno al lado del otro.
export const GEAR_PHOTO = { metal, steel, polymer, rubber, wood, canvas, tread, paint, armor };

const pending = [];
// Para saber cuándo terminó de llegar todo.
export const photosReady = async () => {
  for (let i = 0; i < pending.length; i++) await pending[i];
};
export const track = (job) => (pending.push(job.catch((e) => console.warn('foto', e))), job);
export const openPhoto = (bytes) => createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
