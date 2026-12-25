// Ajuste automático en el celular: decide cuándo aflojar el dibujo y cuándo volver a pedir más.
// Los escalones están en main.js (RELIEF): 0 nada, 3 calidad más baja, 6 y 7 MUY BAJA.
// flojo: el equipo viene justo; las banderas lejanas, las poses y los textos del tablero se actualizan menos seguido.
export const carga = { flojo: false };
const TRAMO = 1.2; // segundos que se miran antes de decidir
export function ajuste(ultimo = 7) {
  let desde = 0,
    cuadros = 0,
    trabajo = 0, // ms de procesador gastados en armar los cuadros
    peor = 0,
    antes = 0,
    lentos = 0,
    rapidos = 0,
    calma = 0, // hasta cuándo no se juzga: recién cambió algo
    techo = 0; // hasta cuándo no volver a pedir más: recién se probó y no llegó
  const reinicia = () => (desde = cuadros = trabajo = peor = antes = 0);
  return {
    // Partida nueva: los primeros segundos arma texturas y no cuentan.
    empieza(t) {
      reinicia();
      lentos = rapidos = 0;
      calma = t + 4;
    },
    // t: segundos; ms: lo que tardó en armar este cuadro; nivel: escalón actual; meta: cuadros pedidos.
    // Devuelve el escalón que corresponde (el mismo, si no hay nada que cambiar).
    cuadro(t, ms, nivel, meta = 60) {
      if (t < calma) return reinicia(), nivel;
      if (!desde) return (desde = antes = t), nivel;
      cuadros++;
      trabajo += ms;
      peor = Math.max(peor, t - antes);
      antes = t;
      const pasaron = t - desde;
      if (pasaron < TRAMO) return nivel;
      // Un tirón suelto no es ir lento: el peor cuadro queda afuera de la cuenta.
      const fps = cuadros > 3 ? (cuadros - 1) / (pasaron - peor) : cuadros / pasaron,
        procesador = trabajo / 1000 / pasaron > 0.72;
      reinicia();
      const bajo = Math.min(nivel < 4 ? 40 : 30, meta * 0.86);
      lentos = fps < bajo ? lentos + (fps < 28 ? 2 : 1) : 0;
      rapidos = fps > Math.min(56, meta * 0.94) ? rapidos + 1 : 0;
      let va = nivel;
      if (lentos >= 2 && nivel < ultimo) {
        va = nivel + (fps < 20 ? 3 : fps < 28 ? 2 : 1);
        // Si no da abasto el procesador, bajar la definición no ayuda: se va directo a dibujar menos cosas.
        if (procesador) va = Math.max(va, nivel < 3 ? 3 : 6);
        va = Math.min(ultimo, va);
        if (t < techo) techo = t + 90;
        lentos = 0;
      } else if (rapidos >= 9 && nivel > 0 && t > techo) {
        va = nivel - 1;
        techo = t + 14;
        rapidos = 0;
      }
      if (va !== nivel) calma = t + 0.8;
      return va;
    },
  };
}
