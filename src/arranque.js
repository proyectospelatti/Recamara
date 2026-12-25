// Va primero en main.js. Si los arranques anteriores murieron siempre por la mitad, no se carga nada más: la página ya
// está mostrando qué hacer (ver el guion corto de index.html).
export const arranque = globalThis.cotaArranque || { n: 0, listo() {} };
if (arranque.alto) throw new Error('Arranque detenido');
// Dos arranques cortados en un celular: se pasa a la calidad más baja, que es la que menos memoria pide.
export const liviano = arranque.n >= 2 && !!globalThis.matchMedia?.('(pointer: coarse)').matches;
