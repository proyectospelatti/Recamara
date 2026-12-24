# Google Play Juegos: lo que tenés que hacer en Play Console

El progreso ya se guarda en el celular. Con esto, además, queda en la cuenta de Google del jugador: si cambia de
celular o desinstala el juego, lo recupera solo. También prende los logros y la tabla de posiciones.

La parte del juego está hecha y **apagada**. Se prende cuando me pases **un número**: el **ID de proyecto** de Play
Juegos. Hasta entonces la app se arma y funciona igual que hoy.

Son unos 30 a 40 minutos, una sola vez, desde una computadora. No hace falta saber programar ni pagar nada.

---

## 1. Entrar a la configuración de Play Juegos

1. Entrá a <https://play.google.com/console> con la cuenta de WinglayGames.
2. Abrí **Cota 17**.
3. En el menú de la izquierda: **Aumentar usuarios → Servicios de Play Juegos → Configuración y administración →
   Configuración**. (En inglés: *Grow users → Play Games Services → Setup and management → Configuration*.)
4. Te pregunta si el juego ya usa las API de Google. Elegí **No, mi juego no usa las API de Google**, escribí
   `Cota 17` y tocá **Crear**.

## 2. Anotar el número (es lo que me tenés que pasar)

Arriba de todo en esa misma pantalla, debajo del nombre del juego, dice **ID de proyecto** y un número largo
(12 cifras o más). **Copialo.** No es una clave ni un secreto: es público, me lo podés mandar por el chat.

## 3. Prender las partidas guardadas (¡no te lo saltees!)

1. En la misma pantalla, en **Propiedades**, tocá **Editar propiedades**.
2. Buscá **Partidas guardadas** (*Saved Games*) y ponelo en **Activado**.
3. Completá el nombre (`Cota 17`), la descripción y la categoría, y subí el ícono y la imagen que ya usás en la ficha.
4. **Guardar**. Google dice que puede tardar hasta 24 horas en activarse.

## 4. La pantalla de permiso de Google

1. En **Credenciales**, tocá **Configurar**. Se abre Google Cloud en otra pestaña.
2. Tipo de usuario: **Externo**. Nombre de la app: `Cota 17`. Correo de asistencia y de contacto: el tuyo.
3. En los permisos (*scopes*) tienen que figurar los dos de Play Juegos, `games` y `games_lite`. Ningún otro.
4. Guardá y tocá **Publicar la app** (*Publish*). Si queda "En prueba", solo le va a andar a quien agregues a mano.
5. Volvé a la pestaña de Play Console y tocá **Listo**.

## 5. Conectar la app (la credencial de Android)

Primero, copiá la huella con la que Google firma tu app:

1. En Play Console, en otra pestaña: **Probar y publicar → Configuración → Firma de apps**
   (*Test and release → Setup → App signing*).
2. En **Certificado de la clave de firma de la app**, copiá la línea **SHA-1**: son pares de letras y números
   separados por dos puntos. Ojo: es la de **firma de la app**, no la de "clave de subida". Con la otra, no inicia sesión.

Después, creá la credencial:

1. De vuelta en **Configuración** de Play Juegos, en **Credenciales**: **Agregar credencial → Android**.
2. Nombre: `Cota 17`. **Antipiratería**: dejalo apagado.
3. Tocá **Crear cliente de OAuth** y seguí el enlace a Google Cloud. Completá:
   - Tipo de aplicación: **Android**
   - Nombre: `Cota 17`
   - Nombre del paquete: `com.cota17.app`
   - Huella SHA-1: la que copiaste recién
4. **Crear**. Volvé a Play Console, tocá **Listo**, elegí en la lista el cliente que acabás de crear y
   **Guardar cambios**.

## 6. Agregarte como probador

Mientras no esté publicado, solo le funciona a la gente de esta lista. **Agregate vos también.**

1. **Servicios de Play Juegos → Configuración y administración → Probadores** (*Testers*).
2. **Agregar probadores**: tu correo de Google (el del celular con el que probás) y los de quienes te ayudan.
3. Tarda hasta un par de horas en hacer efecto.

## 7. Logros y tabla de posiciones (opcional, lo podés hacer después)

**Tabla:** Servicios de Play Juegos → Configuración y administración → **Tablas de clasificación → Crear**.
Nombre `Experiencia total`, formato numérico sin decimales, **cuanto más alto, mejor**, e ícono de 512 × 512.

**Logros:** en el mismo menú, **Logros → Crear**. Son estos diez, todos de un solo paso. Los puntos ya suman dentro
de lo que permite Google (múltiplos de 5, hasta 200 cada uno). Cada uno pide un ícono cuadrado: si querés, te los preparo.

| Nombre | Descripción | Puntos | Renglón |
|---|---|---|---|
| Bautismo de fuego | Terminá tu primera partida. | 10 | `logro_primera` |
| Curtido | Llegá a 100 bajas. | 25 | `logro_bajas100` |
| Leyenda del valle | Llegá a 1000 bajas. | 150 | `logro_bajas1000` |
| Pulso firme | 100 bajas con tiro a la cabeza. | 75 | `logro_cabezas100` |
| Nadie queda atrás | Reanimá a 50 compañeros. | 75 | `logro_levantar50` |
| Tierra ganada | Tomá 50 posiciones. | 50 | `logro_capturas50` |
| Chatarrero | Destruí 25 vehículos. | 50 | `logro_vehiculos25` |
| La carga llega | Entregá 20 cargas de suministros. | 50 | `logro_entregas20` |
| Bandera arriba | Ganá 10 partidas. | 50 | `logro_ganar10` |
| Costumbre de ganar | Ganá 50 partidas. | 150 | `logro_ganar50` |

Al guardarlos, Play Console le da a cada uno un **ID** (empieza con `Cg`). Si los hacés, pasame también esos códigos,
diciendo cuál es cuál. Si no, el juego anda igual y muestra los logros en su propia pantalla.

## 8. Qué me pasás

- [ ] El **ID de proyecto** (paso 2). Con eso solo ya alcanza para prender el guardado.
- [ ] Opcional: el ID de la tabla y los diez de los logros (paso 7).

**No me pases** contraseñas, archivos `.json` ni nada que diga "secreto": no hacen falta.

## 9. Después

1. Yo cargo el número y sale una versión nueva para subir a la prueba, como siempre.
2. La instalás **desde Play Store** (la APK suelta de GitHub no inicia sesión: la firma otra clave).
3. Al abrir el juego aparece un cartelito de Play Juegos. En **tu rango → Guardado** tiene que decir "En Google Play
   Juegos, como …". Jugá una partida, desinstalá, volvé a instalar y fijate que el rango vuelva.
4. Cuando todo ande y vayas a publicar el juego para todos: **Servicios de Play Juegos → Configuración y
   administración → Publicación → Publicar**. Hacelo **antes** de publicar la app, o a quien no sea probador le va a
   fallar.
5. En **Contenido de la app → Seguridad de los datos** hay que declarar que se usa Play Juegos (identificador del
   jugador y progreso, para el funcionamiento del juego, sin compartir con nadie). Cuando llegues ahí, avisame y te
   digo qué marcar en cada pregunta.

Si algún nombre no coincide justo con lo que ves (Google cambia las palabras del menú cada tanto), mandame una captura.

---

### Para quien programa

- El dato va en `android/juegos/juegos.properties` (`app_id=`). Vacío = apagado: `bundle.sh` arma la app como siempre
  y ninguna clase de Google entra en ella.
- Con dato, `bundle.sh` llama a `android/juegos/armar.sh`, que la arma con Gradle y `play-services-games-v2`. El APK
  de GitHub (`build.sh`) nunca lo lleva.
- `Juegos.java` es el puente (`window.C17Nube`); del lado de la página, `src/nube.js` y `src/progreso.js`. Las copias
  se juntan en `src/perfil.js` (`fusionar`): cada equipo anota en su propia cuenta y el total es la suma.
- `bash android/juegos/armar.sh --probar` comprueba que esa parte compile sin tener el dato. GitHub lo corre en cada
  subida, sin frenar el resto si falla.
