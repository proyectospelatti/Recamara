# Audio de los vehículos

Todo lo que suena en los vehículos sale de grabaciones de esta carpeta. El componente que
las mezcla es `src/vehicle-audio.js`; qué archivo usa cada sonido, sus volúmenes y sus
rangos se eligen en `vehiculos.json`. No hay sonidos generados con osciladores ni ruido.

## Cómo cambiar un sonido

1. Poné el archivo (OGG, WAV o MP3) en la subcarpeta que corresponda.
2. Escribí su ruta en `vehiculos.json` (por ejemplo `"jeep/motor-ralenti.ogg"`).
3. Compilá (`npm run build`). Todo lo que está en esta carpeta entra solo al juego.

Los bucles tienen que venir sin costura. `herramientas/preparar_sonidos_vehiculos.py` deja
cualquier grabación lista (costura, volumen parejo, recorte y mono) si querés pasarla por ahí.
Para un tipo de vehículo nuevo, copiá el bloque de `jeep` o `blindado` en `tipos` con otro
nombre y sumalo a `porNumero` en el lugar de su `kind`.

## Estructura

```
src/sonidos/vehiculos/
├── vehiculos.json        configuración de cada tipo de vehículo
├── comun/                lo que comparten (suelo, derrape, freno)
├── jeep/                 4×4
├── camioneta/            camioneta con ametralladora (diésel)
└── blindado/             blindado de orugas
```

## Archivos

Bucle = suena seguido mientras dura la condición, con fundido de entrada y salida.
Suelto = suena una vez. Las duraciones son las recomendadas para reemplazos.

### comun/

| Archivo | Tipo | Duración | Cuándo suena |
|---|---|---|---|
| neumaticos-asfalto.ogg | bucle | 3-5 s | Rodando sobre cemento (encima de construcciones). Volumen y tono suben con la velocidad. |
| neumaticos-tierra.ogg | bucle | 3-5 s | Huellas de los costados y patios de tierra. |
| neumaticos-barro.ogg | bucle | 3-5 s | Hondonadas verdes y húmedas. |
| neumaticos-piedra.ogg | bucle | 3-5 s | Camino principal de ripio. |
| neumaticos-cesped.ogg | bucle | 3-5 s | Campo abierto. |
| derrape.ogg | bucle | 2-4 s | 4×4 doblando fuerte de costado o frenando a más de 4 m/s. |
| freno.ogg | suelto | 1-2 s | 4×4 que empieza a frenar fuerte a más de 5 m/s. |

### jeep/

| Archivo | Tipo | Duración | Cuándo suena |
|---|---|---|---|
| motor-ralenti.ogg | bucle | 4-6 s | Motor a menos de 1550 rpm. Tono constante, sin acelerones. |
| motor-rpm-bajas.ogg | bucle | 4-6 s | 1050 a 2700 rpm. |
| motor-rpm-medias.ogg | bucle | 4-6 s | 2100 a 3800 rpm. |
| motor-rpm-altas.ogg | bucle | 4-6 s | Más de 3200 rpm. |
| desaceleracion.ogg | bucle | 3-5 s | Sin acelerar, en marcha y con el motor alto (freno motor). |
| arranque.ogg | suelto | 2-4 s | Al subir alguien con el motor apagado. El ralentí entra a los 1,3 s. |
| apagado.ogg | suelto | 1,5-3 s | Al bajarse todos con el vehículo quieto. |
| aceleracion.ogg | suelto | 1,5-2,5 s | Pisar a fondo de golpe desde parado o casi. |
| cambio-marcha-1.ogg, cambio-marcha-2.ogg | suelto | 0,5-1 s | Cada cambio de marcha (al azar, sin repetir). |
| escape-petardeo.ogg | suelto | 1-1,5 s | A veces al soltar el acelerador con el motor alto y en algunos cambios. |
| transmision.ogg | bucle | 3-5 s | En movimiento; tono según la velocidad. |
| vibracion-chasis.ogg | bucle | 3-5 s | En movimiento; más fuerte en suelo áspero y adentro. |
| suspension-1/2/3.ogg | suelto | 0,5-1,2 s | Pozos y lomas (golpe vertical) y golpes sueltos al azar en suelo áspero. |
| choque-1.ogg | suelto | 1-2 s | Choque fuerte. |
| choque-2.ogg | suelto | 0,7-1,5 s | Choque leve. |
| puerta.ogg | suelto | 1-1,5 s | Subir o bajar. |

### blindado/

| Archivo | Tipo | Duración | Cuándo suena |
|---|---|---|---|
| motor-ralenti.ogg | bucle | 4-6 s | Motor diésel a menos de 1150 rpm. |
| motor-rpm-bajas.ogg | bucle | 4-6 s | 850 a 1750 rpm. |
| motor-rpm-medias.ogg | bucle | 4-6 s | 1400 a 2250 rpm. |
| motor-rpm-altas.ogg | bucle | 4-6 s | Más de 1950 rpm. |
| desaceleracion.ogg | bucle | 3-5 s | Sin acelerar, en marcha y con el motor alto. |
| arranque.ogg | suelto | 3-5 s | Al subir alguien con el motor apagado. El ralentí entra a los 2,2 s. |
| apagado.ogg | suelto | 2-4 s | Al bajarse todos con el vehículo quieto. |
| aceleracion.ogg | suelto | 2-3 s | Pisar a fondo de golpe desde parado o casi. |
| cambio-marcha.ogg | suelto | 0,5-1 s | Cada cambio de marcha. |
| transmision.ogg | bucle | 3-5 s | En movimiento; tono según la velocidad. |
| orugas-lento.ogg | bucle | 3-5 s | Orugas hasta unos 3 m/s; se cruza con la rápida hasta 8 m/s. |
| orugas-rapido.ogg | bucle | 3-5 s | Orugas desde unos 3 m/s. |
| orugas-chirrido.ogg | bucle | 2-4 s | Al doblar en movimiento. |
| torreta.ogg | bucle | 2-4 s | Mientras gira la torreta; tono según la velocidad de giro. |
| vibracion-chasis.ogg | bucle | 3-5 s | Siempre con el motor en marcha; más fuerte en movimiento y adentro. |
| suspension-1/2.ogg | suelto | 0,5-1,2 s | Pozos, lomas y golpes al azar en suelo áspero. |
| choque-1.ogg | suelto | 1-2 s | Choque fuerte. |
| choque-2.ogg | suelto | 0,7-1,5 s | Choque leve. |
| escotilla.ogg | suelto | 1-2 s | Subir o bajar. |

## Escucha

- Afuera: 3D con caída por distancia, aire que apaga los agudos de lejos, ocultación detrás
  de lomas y construcciones (más grave y más bajo) y Doppler al pasar.
- Conductor: sin 3D, motor con filtro de paso bajo (4×4 abierto, más suave; blindado, más cerrado).
- Pasajero: igual, con el motor más tapado.
- Se escuchan a la vez como mucho 6 vehículos en PC y 4 en celular, los más cercanos.
