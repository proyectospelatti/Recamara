import { PRIVACY } from './reporte.js';
// Ajustes del jugador: se guardan en el dispositivo y se aplican al instante.
import { editLayout } from './layout.js';
const KEY = 'c17.settings';
export const defaults = {
  sens: 1,
  adsSens: 0.45,
  invert: false,
  fov: 68,
  scale: 1,
  // Gráficos: sombras (0 no, 1 bajas, 2 altas), pasto y efectos (fracción), distancia del detalle fino, tope de
  // cuadros por segundo (0 sin tope), si se los muestra y si el juego puede aflojar solo cuando va lento.
  shadows: 2,
  grass: 1,
  effects: 1,
  reach: 1,
  fpsCap: globalThis.matchMedia?.('(pointer: coarse)').matches ? 60 : 0, // en el celular, 60: más rápido calienta y al rato va peor
  showFps: false,
  ownBody: true, // el propio cuerpo en primera persona
  autoRes: true,
  // Sangre al recibir un tiro, manchas y charcos.
  blood: true,
  vibra: true,
  // Voces de los soldados (0 no, 1 solo mi bando, 2 todas) y su texto en pantalla.
  voices: 2,
  subs: true,
  master: 0.85,
  combat: 1,
  ambient: 0.8,
  ui: 0.9,
  joy: 1,
  buttons: 0.85,
  showNet: true,
  // Tamaño de la mira y del marcador de impacto (1 = normal).
  aimSize: 1,
  hitSize: 1,
  // Letras de las zonas sobre el terreno: 0 no se ven, 0.55 suaves, 1 normales. Arriba, en el marcador, están siempre.
  marks: 1,
  // Tamaño de los datos en pantalla (vida, munición, radar, marcador, tanque); los botones van aparte.
  uiSize: 1,
  // Calidad gráfica: -1 automática; -2 MUY BAJA, 0 BAJA, 1 MEDIA, 2 ALTA, 3 ULTRA.
  quality: -1,
};
export const TIERS = ['BAJA', 'MEDIA', 'ALTA', 'ULTRA'];
function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
}
export const settings = { ...defaults, ...load() };
// Hasta la v122 las sombras eran sí o no.
if (typeof settings.shadows === 'boolean') settings.shadows = settings.shadows ? 2 : 0;
const subs = [];
export function onChange(f) {
  subs.push(f);
  f(settings, null);
}
export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {}
}
export function set(key, value) {
  settings[key] = value;
  save();
  for (const f of subs) f(settings, key);
}

// Esquema del panel. touch: solo en pantallas táctiles; desk: solo con mouse.
const groups = [
  {
    title: 'CONTROL',
    items: [
      { key: 'sens', label: 'Sensibilidad', min: 0.3, max: 3, step: 0.05, fmt: (v) => v.toFixed(2) + '×' },
      { key: 'adsSens', label: 'Sensibilidad al apuntar', min: 0.2, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + '%' },
      { key: 'invert', label: 'Invertir eje vertical', type: 'toggle' },
      { key: 'joy', label: 'Tamaño del joystick', min: 0.75, max: 1.4, step: 0.05, fmt: (v) => Math.round(v * 100) + '%', touch: true },
      { key: 'buttons', label: 'Opacidad de botones', min: 0.3, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + '%', touch: true },
      { key: 'layout', label: 'Posición y tamaño de los botones', type: 'action', text: 'EDITAR', touch: true, run: editLayout },
    ],
  },
  {
    title: 'GRÁFICOS',
    items: [
      { key: 'quality', label: 'Calidad gráfica', type: 'choice', options: [[-1, 'AUTO'], [-2, 'MUY BAJA'], [0, 'BAJA'], [1, 'MEDIA'], [2, 'ALTA'], [3, 'ULTRA']] },
      { key: 'fpsCap', label: 'Límite de FPS', type: 'choice', options: [[30, '30'], [45, '45'], [60, '60'], [90, '90'], [120, '120'], [0, 'SIN LÍMITE']] },
      { key: 'showFps', label: 'Mostrar FPS', type: 'toggle' },
      { key: 'autoRes', label: 'Ajuste automático si va lento', type: 'toggle' },
      { key: 'scale', label: 'Resolución', min: 0.5, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + '%' },
      { key: 'shadows', label: 'Sombras', type: 'choice', options: [[0, 'NO'], [1, 'BAJAS'], [2, 'ALTAS']] },
      { key: 'grass', label: 'Pasto', type: 'choice', options: [[0, 'NO'], [0.55, 'POCO'], [1, 'NORMAL'], [1.3, 'MUCHO']] },
      { key: 'effects', label: 'Humo, chispas y polvo', type: 'choice', options: [[0.35, 'POCOS'], [0.7, 'MEDIOS'], [1, 'TODOS']] },
      { key: 'reach', label: 'Distancia del detalle', type: 'choice', options: [[0.55, 'CORTA'], [0.8, 'MEDIA'], [1, 'LARGA']] },
    ],
  },
  {
    title: 'IMAGEN',
    items: [
      { key: 'fov', label: 'Campo de visión', min: 60, max: 95, step: 1, fmt: (v) => v + '°' },
      { key: 'ownBody', label: 'Ver mi cuerpo en primera persona', type: 'toggle' },
      { key: 'blood', label: 'Sangre y manchas', type: 'toggle' },
      { key: 'vibra', label: 'Vibración al disparar (celular)', type: 'toggle' },
      { key: 'uiSize', label: 'Escala de la interfaz', min: 0.6, max: 1.5, step: 0.05, fmt: (v) => Math.round(v * 100) + '%' },
      { key: 'marks', label: 'Letras de las zonas en el mapa', type: 'choice', options: [[0, 'NO'], [0.55, 'SUAVES'], [1, 'NORMALES']] },
      { key: 'showNet', label: 'Mostrar jugadores y ping', type: 'toggle' },
    ],
  },
  {
    title: 'SONIDO',
    items: [
      { key: 'master', label: 'Volumen general', min: 0, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + '%' },
      { key: 'combat', label: 'Combate y vehículos', min: 0, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + '%' },
      { key: 'ambient', label: 'Ambiente', min: 0, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + '%' },
      { key: 'voices', label: 'Voces de los soldados', type: 'choice', options: [[0, 'NO'], [1, 'MI BANDO'], [2, 'TODAS']] },
      { key: 'subs', label: 'Texto de las voces', type: 'toggle' },
      { key: 'ui', label: 'Avisos', min: 0, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + '%' },
    ],
  },
  {
    title: 'MIRA',
    items: [
      { type: 'preview' },
      { key: 'aimSize', label: 'Tamaño de la mira', min: 0.5, max: 2, step: 0.05, fmt: (v) => Math.round(v * 100) + '%' },
      { key: 'hitSize', label: 'Marcador de impacto', min: 0.5, max: 2, step: 0.05, fmt: (v) => Math.round(v * 100) + '%' },
    ],
  },
];

// Google Play pide que la privacidad se pueda leer dentro del juego; las licencias, sus autores.
const LEGAL = [
  [
    'PRIVACIDAD',
    [
      'Cota 17 no pide crear una cuenta, no tiene publicidad y no sigue lo que hacés. Recibimos información si jugás por internet, si mandás un reporte de errores, y un aviso anónimo de que el juego está abierto.',
      'En Android, si tenés Google Play Juegos, una copia de tu progreso queda en tu cuenta de Google y se te propone tu nombre de jugador.',
      'Tu nombre de jugador se registra en nuestro sitio para que nadie más lo use, y con él se guarda tu progreso, para que sea el mismo en la PC y en el celular. Se borran con «Borrar mi nombre». Tus ajustes quedan solo en este equipo.',
      'En MISMO WIFI los equipos se hablan directo entre ellos: los demás jugadores de esa red ven tu nombre de jugador y lo que hacés en la partida. Nada de eso pasa por un servidor nuestro ni queda guardado.',
      'Un reporte de errores lleva lo que escribís, la captura (podés sacarla), tu posición dentro del juego y datos técnicos del equipo. Se borra solo a los 90 días, o antes con el código que te damos.',
      'Permisos: red, para jugar por wifi y mandar reportes, y vibración.',
      'Política completa: ' + PRIVACY,
    ],
  ],
  [
    'LICENCIAS',
    [
      'Cota 17 © 2026 WinglayGames.',
      'three.js © 2010-2025 three.js authors. ws © 2011 Einar Otto Stangvik, 2013 Arnout Kazemier y colaboradores, 2016 Luigi Pinca y colaboradores. Las dos con licencia MIT:',
      'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
      'Tipografía Barlow © 2017 The Barlow Project Authors, licencia SIL Open Font 1.1 (openfontlicense.org).',
      'Sonidos y fotos de texturas de dominio público (CC0): The Free Firearm Sound Library, OpenGameArt, Poly Haven, ambientCG, cgbookcase y ShareTextures. Gracias.',
    ],
  ],
];
function legal() {
  const box = document.createElement('div');
  box.className = 'group legal';
  for (const [title, lines] of LEGAL) {
    const d = document.createElement('details'),
      s = document.createElement('summary');
    s.textContent = title;
    d.append(s, ...lines.map((t) => Object.assign(document.createElement('p'), { textContent: t })));
    box.append(d);
  }
  return box;
}
export function buildPanel(panel, touch, onClose) {
  const body = panel.querySelector('.settingsBody');
  const refresh = [];
  let delay = 0;
  for (const g of groups) {
    const box = document.createElement('div');
    box.className = 'group g-' + g.title.toLowerCase();
    box.innerHTML = '<h3>' + g.title + '</h3>';
    for (const it of g.items) {
      if ((it.touch && !touch) || (it.desk && touch)) continue;
      // Mover botones usa propiedades que los navegadores de antes de 2022 no tienen.
      if (it.key === 'layout' && !window.CSS?.supports?.('translate', '1px')) continue;
      if (it.type === 'preview') {
        const demo = document.createElement('div');
        demo.className = 'aimBox';
        demo.setAttribute('aria-hidden', 'true');
        demo.innerHTML = '<div class="aimDemo"><i></i><i></i><i></i><i></i><u></u></div><div class="hitDemo"></div>';
        box.append(demo);
        continue;
      }
      const row = document.createElement('label');
      row.className = 'setting';
      row.style.setProperty('--d', (delay += 0.025) + 's');
      const name = document.createElement('span');
      name.textContent = it.label;
      row.append(name);
      if (it.type === 'action') {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'openEdit';
        b.textContent = it.text;
        b.onclick = (e) => {
          e.preventDefault();
          it.run();
        };
        row.append(b);
      } else if (it.type === 'choice') {
        row.classList.add('pick');
        const set3 = document.createElement('div');
        set3.className = 'choice';
        set3.style.setProperty('--n', it.options.length > 5 ? 3 : it.options.length);
        for (const [v, text] of it.options) {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = text;
          b.onclick = (e) => {
            e.preventDefault();
            set(it.key, v);
          };
          set3.append(b);
          refresh.push(() => b.classList.toggle('on', settings[it.key] === v));
        }
        row.append(set3);
      } else if (it.type === 'toggle') {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'toggle';
        b.innerHTML = '<i></i>';
        b.onclick = (e) => {
          e.preventDefault();
          set(it.key, !settings[it.key]);
        };
        row.append(b);
        refresh.push(() => {
          b.classList.toggle('on', !!settings[it.key]);
          b.setAttribute('aria-pressed', settings[it.key] ? 'true' : 'false');
        });
      } else {
        const input = document.createElement('input');
        Object.assign(input, { type: 'range', min: it.min, max: it.max, step: it.step });
        const out = document.createElement('output');
        input.oninput = () => {
          set(it.key, Number(input.value));
          out.classList.remove('pop');
          void out.offsetWidth;
          out.classList.add('pop');
        };
        row.append(input, out);
        refresh.push(() => {
          input.value = settings[it.key];
          out.textContent = it.fmt(settings[it.key]);
          input.style.setProperty('--fill', ((settings[it.key] - it.min) / (it.max - it.min)) * 100 + '%');
        });
      }
      box.append(row);
    }
    body.append(box);
  }
  body.append(legal());
  onChange(() => refresh.forEach((f) => f()));
  panel.querySelector('#settingsReset').onclick = () => {
    for (const k of Object.keys(defaults)) settings[k] = defaults[k];
    set('sens', defaults.sens);
  };
  panel.querySelector('#settingsDone').onclick = onClose;
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !panel.hidden) {
      e.stopImmediatePropagation();
      onClose();
    }
  }, true);
}
