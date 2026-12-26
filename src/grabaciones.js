// Grabaciones de armas, pasos y mundo (se arman con herramientas/sonidos/armar.py).
import c0 from './sonidos/cuerpo/agachar-1.mp3';
import c1 from './sonidos/cuerpo/agachar-2.mp3';
import c2 from './sonidos/cuerpo/agachar-3.mp3';
import c3 from './sonidos/cuerpo/parar-1.mp3';
import c4 from './sonidos/cuerpo/parar-2.mp3';
import c5 from './sonidos/cuerpo/parar-3.mp3';
import c6 from './sonidos/cuerpo/tirar-1.mp3';
import c7 from './sonidos/cuerpo/tirar-2.mp3';
import c8 from './sonidos/cuerpo/tirar-3.mp3';
import c9 from './sonidos/cuerpo/levantar-1.mp3';
import c10 from './sonidos/cuerpo/levantar-2.mp3';
import c11 from './sonidos/cuerpo/levantar-3.mp3';
import c12 from './sonidos/cuerpo/arrastre-1.mp3';
import c13 from './sonidos/cuerpo/arrastre-2.mp3';
import c14 from './sonidos/cuerpo/arrastre-3.mp3';
import s0 from './sonidos/armas/disparo-0.mp3';
import s1 from './sonidos/armas/disparo-1.mp3';
import s2 from './sonidos/armas/disparo-10.mp3';
import s3 from './sonidos/armas/disparo-11.mp3';
import s4 from './sonidos/armas/disparo-12.mp3';
import s5 from './sonidos/armas/disparo-13.mp3';
import s6 from './sonidos/armas/disparo-14.mp3';
import s7 from './sonidos/armas/disparo-15.mp3';
import s8 from './sonidos/armas/disparo-16.mp3';
import s9 from './sonidos/armas/disparo-17.mp3';
import s10 from './sonidos/armas/disparo-2.mp3';
import s11 from './sonidos/armas/disparo-3.mp3';
import s12 from './sonidos/armas/disparo-4.mp3';
import s13 from './sonidos/armas/disparo-7.mp3';
import s14 from './sonidos/armas/disparo-8.mp3';
import s15 from './sonidos/armas/recarga-0.mp3';
import s16 from './sonidos/armas/recarga-1.mp3';
import s17 from './sonidos/armas/recarga-10.mp3';
import s18 from './sonidos/armas/recarga-11.mp3';
import s19 from './sonidos/armas/recarga-12.mp3';
import s20 from './sonidos/armas/recarga-13.mp3';
import s21 from './sonidos/armas/recarga-14.mp3';
import s22 from './sonidos/armas/recarga-15.mp3';
import s23 from './sonidos/armas/recarga-16.mp3';
import s24 from './sonidos/armas/recarga-17.mp3';
import s25 from './sonidos/armas/recarga-2.mp3';
import s26 from './sonidos/armas/recarga-3.mp3';
import s27 from './sonidos/armas/recarga-4.mp3';
import s28 from './sonidos/armas/recarga-7.mp3';
import s29 from './sonidos/armas/recarga-8.mp3';
import s30 from './sonidos/armas/seco-acero.mp3';
import s31 from './sonidos/armas/seco-cerrojo.mp3';
import s32 from './sonidos/armas/seco-escopeta.mp3';
import s33 from './sonidos/armas/seco-fusil.mp3';
import s34 from './sonidos/armas/seco-kr.mp3';
import s35 from './sonidos/armas/seco-pistola.mp3';
import s36 from './sonidos/armas/seco-revolver.mp3';
import s37 from './sonidos/armas/seco-subfusil.mp3';
import s38 from './sonidos/mundo/caida-1.mp3';
import s39 from './sonidos/mundo/caida-2.mp3';
import s40 from './sonidos/mundo/carne-1.mp3';
import s41 from './sonidos/mundo/carne-2.mp3';
import s42 from './sonidos/mundo/carne-3.mp3';
import s43 from './sonidos/mundo/explosion-1.mp3';
import s44 from './sonidos/mundo/explosion-2.mp3';
import s45 from './sonidos/mundo/explosion-lejos.mp3';
import s46 from './sonidos/mundo/fuego.mp3';
import s47 from './sonidos/mundo/pajaros-1.mp3';
import s48 from './sonidos/mundo/pajaros-2.mp3';
import s49 from './sonidos/mundo/pajaros-3.mp3';
import s50 from './sonidos/mundo/puerta-abre.mp3';
import s51 from './sonidos/mundo/puerta-cierra.mp3';
import s52 from './sonidos/mundo/tajo-1.mp3';
import s53 from './sonidos/mundo/tajo-2.mp3';
import s54 from './sonidos/mundo/venda-abre.mp3';
import s55 from './sonidos/mundo/venda-fin.mp3';
import s56 from './sonidos/mundo/venda-vuelta-1.mp3';
import s57 from './sonidos/mundo/venda-vuelta-2.mp3';
import s58 from './sonidos/mundo/vidrio-1.mp3';
import s59 from './sonidos/mundo/vidrio-2.mp3';
import s60 from './sonidos/mundo/vidrio-3.mp3';
import s61 from './sonidos/pasos/pasto-1.mp3';
import s62 from './sonidos/pasos/pasto-2.mp3';
import s63 from './sonidos/pasos/pasto-3.mp3';
import s64 from './sonidos/pasos/pasto-4.mp3';
import s65 from './sonidos/pasos/piedra-1.mp3';
import s66 from './sonidos/pasos/piedra-2.mp3';
import s67 from './sonidos/pasos/piedra-3.mp3';
import s68 from './sonidos/pasos/piedra-4.mp3';
import s69 from './sonidos/pasos/tierra-1.mp3';
import s70 from './sonidos/pasos/tierra-2.mp3';
import s71 from './sonidos/pasos/tierra-3.mp3';
import s72 from './sonidos/pasos/tierra-4.mp3';
import s73 from './sonidos/pasos/tierra-5.mp3';
import s74 from './sonidos/pasos/tierra-6.mp3';
import r1 from './sonidos/mundo/rebote-1.mp3';
import r2 from './sonidos/mundo/rebote-2.mp3';
import r3 from './sonidos/mundo/rebote-3.mp3';
// Balas que pasan cerca (herramientas/sonidos/balas.py).
import b0 from './sonidos/balas/bala-lejos-1.mp3';
import b1 from './sonidos/balas/bala-lejos-2.mp3';
import b2 from './sonidos/balas/bala-lejos-3.mp3';
import b3 from './sonidos/balas/bala-lenta-1.mp3';
import b4 from './sonidos/balas/bala-lenta-2.mp3';
import b5 from './sonidos/balas/bala-lenta-3.mp3';
import b6 from './sonidos/balas/bala-roza-1.mp3';
import b7 from './sonidos/balas/bala-roza-2.mp3';
import b8 from './sonidos/balas/bala-roza-3.mp3';
import b9 from './sonidos/balas/bala-roza-4.mp3';
import b10 from './sonidos/balas/bala-roza-5.mp3';
import b11 from './sonidos/balas/bala-roza-6.mp3';
import b12 from './sonidos/balas/bala-roza-7.mp3';
import b13 from './sonidos/balas/bala-seca-1.mp3';
import b14 from './sonidos/balas/bala-seca-2.mp3';
import b15 from './sonidos/balas/bala-seca-3.mp3';
import b16 from './sonidos/balas/bala-seca-4.mp3';
import b17 from './sonidos/balas/bala-seca-5.mp3';
export const GRABACIONES = {
  'armas/disparo-0': s0,
  'armas/disparo-1': s1,
  'armas/disparo-10': s2,
  'armas/disparo-11': s3,
  'armas/disparo-12': s4,
  'armas/disparo-13': s5,
  'armas/disparo-14': s6,
  'armas/disparo-15': s7,
  'armas/disparo-16': s8,
  'armas/disparo-17': s9,
  'armas/disparo-2': s10,
  'armas/disparo-3': s11,
  'armas/disparo-4': s12,
  'armas/disparo-7': s13,
  'armas/disparo-8': s14,
  'armas/recarga-0': s15,
  'armas/recarga-1': s16,
  'armas/recarga-10': s17,
  'armas/recarga-11': s18,
  'armas/recarga-12': s19,
  'armas/recarga-13': s20,
  'armas/recarga-14': s21,
  'armas/recarga-15': s22,
  'armas/recarga-16': s23,
  'armas/recarga-17': s24,
  'armas/recarga-2': s25,
  'armas/recarga-3': s26,
  'armas/recarga-4': s27,
  'armas/recarga-7': s28,
  'armas/recarga-8': s29,
  'armas/seco-acero': s30,
  'armas/seco-cerrojo': s31,
  'armas/seco-escopeta': s32,
  'armas/seco-fusil': s33,
  'armas/seco-kr': s34,
  'armas/seco-pistola': s35,
  'armas/seco-revolver': s36,
  'armas/seco-subfusil': s37,
  'mundo/caida-1': s38,
  'mundo/caida-2': s39,
  'mundo/carne-1': s40,
  'mundo/carne-2': s41,
  'mundo/carne-3': s42,
  'mundo/explosion-1': s43,
  'mundo/explosion-2': s44,
  'mundo/explosion-lejos': s45,
  'mundo/fuego': s46,
  'mundo/pajaros-1': s47,
  'mundo/pajaros-2': s48,
  'mundo/pajaros-3': s49,
  'mundo/puerta-abre': s50,
  'mundo/puerta-cierra': s51,
  'mundo/tajo-1': s52,
  'mundo/tajo-2': s53,
  'mundo/venda-abre': s54,
  'mundo/venda-fin': s55,
  'cuerpo/agachar-1': c0,
  'cuerpo/agachar-2': c1,
  'cuerpo/agachar-3': c2,
  'cuerpo/parar-1': c3,
  'cuerpo/parar-2': c4,
  'cuerpo/parar-3': c5,
  'cuerpo/tirar-1': c6,
  'cuerpo/tirar-2': c7,
  'cuerpo/tirar-3': c8,
  'cuerpo/levantar-1': c9,
  'cuerpo/levantar-2': c10,
  'cuerpo/levantar-3': c11,
  'cuerpo/arrastre-1': c12,
  'cuerpo/arrastre-2': c13,
  'cuerpo/arrastre-3': c14,
  'mundo/venda-vuelta-1': s56,
  'mundo/venda-vuelta-2': s57,
  'mundo/vidrio-1': s58,
  'mundo/vidrio-2': s59,
  'mundo/vidrio-3': s60,
  'pasos/pasto-1': s61,
  'pasos/pasto-2': s62,
  'pasos/pasto-3': s63,
  'pasos/pasto-4': s64,
  'pasos/piedra-1': s65,
  'pasos/piedra-2': s66,
  'pasos/piedra-3': s67,
  'pasos/piedra-4': s68,
  'pasos/tierra-1': s69,
  'pasos/tierra-2': s70,
  'pasos/tierra-3': s71,
  'pasos/tierra-4': s72,
  'pasos/tierra-5': s73,
  'pasos/tierra-6': s74,
  'mundo/rebote-1': r1,
  'mundo/rebote-2': r2,
  'mundo/rebote-3': r3,
  'balas/bala-lejos-1': b0,
  'balas/bala-lejos-2': b1,
  'balas/bala-lejos-3': b2,
  'balas/bala-lenta-1': b3,
  'balas/bala-lenta-2': b4,
  'balas/bala-lenta-3': b5,
  'balas/bala-roza-1': b6,
  'balas/bala-roza-2': b7,
  'balas/bala-roza-3': b8,
  'balas/bala-roza-4': b9,
  'balas/bala-roza-5': b10,
  'balas/bala-roza-6': b11,
  'balas/bala-roza-7': b12,
  'balas/bala-seca-1': b13,
  'balas/bala-seca-2': b14,
  'balas/bala-seca-3': b15,
  'balas/bala-seca-4': b16,
  'balas/bala-seca-5': b17,
};
