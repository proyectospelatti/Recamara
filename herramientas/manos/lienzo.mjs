// Un "document" de mentira para poder armar los modelos fuera del navegador.
const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4) : any), apply: () => any, set: () => true });
globalThis.document ??= { createElement: () => ({ getContext: () => any, width: 0, height: 0, style: {} }), documentElement: { dataset: {} } };
globalThis.ImageData ??= class {}; globalThis.Image ??= class {}; globalThis.window ??= globalThis; globalThis.addEventListener ??= () => {};
