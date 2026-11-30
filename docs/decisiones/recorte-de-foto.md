# Recorte de fondo de la foto de la carta

Task 12 del plan `docs/superpowers/plans/2026-11-29-vitrina-fase-2a.md`, spec `docs/superpowers/specs/2026-11-29-carta-con-foto-design.md` §2. Prueba hecha el 29/11/2026, en una carpeta temporal fuera del repo. No se instaló nada en `web/` ni se commiteó código de la prueba.

## Decisión

**MediaPipe Tasks Vision (`@mediapipe/tasks-vision` 1.2.3) con el modelo `selfie_multiclass_256x256`**, en CPU (WASM), con una curva de umbral sobre la máscara. Es la única candidata que cumple todo a la vez: licencia Apache 2.0 en el código **y** en el modelo, todo servido desde nuestro dominio, unos 2 s por foto con la CPU frenada 4× y el pelo y las manos enteros en las cuatro fotos de prueba.

El **sí de Tomás** llegó el 29/11 en el chat de la sesión; lo instalado en la task 14 está al final («Lo que quedó instalado»).

## Cómo se probó

- **Fotos**: cuatro fotos de adultos, de Unsplash vía Wikimedia Commons, todas **CC0** (dominio público). Ninguna es de un chico ni de nadie del club. Se usaron achicadas a 1024 px de lado mayor, que es lo que haría el celular antes de recortar.
  1. «Curly hair and freckles man» (Jeremy Bishop): pelo enrulado oscuro sobre fondo oscuro. Fuente: commons.wikimedia.org/wiki/File:Curly_hair_and_freckles_man_(Unsplash).jpg, original unsplash.com/photos/ctAsm_deVVk.
  2. «Woman holding string of lights» (Allef Vinicius): pelo largo, dos manos, hojas delante. Fuente: commons.wikimedia.org/wiki/File:Woman_holding_string_of_lights_(Unsplash).jpg, original unsplash.com/photos/UPtYP6eM2cM.
  3. «First Shoot» (Raquel Santana): afro recogido, mano y rodilla. Fuente: commons.wikimedia.org/wiki/File:First_Shoot_(Unsplash).jpg, original unsplash.com/photos/C4xukJdGXpI.
  4. «Basketball player at lake» (Eddy Lackmann): de espaldas, camiseta de básquet, dedo índice levantado. Fuente: commons.wikimedia.org/wiki/File:Basketball_player_at_lake_(Unsplash).jpg, original unsplash.com/photos/6MmfmBJd8PE.
- **Navegador**: Chromium 158 (Playwright) en una PC con Intel i5-10400F. **No hubo celular real**: la gama media se emuló con el freno de CPU de DevTools (`Emulation.setCPUThrottlingRate`) en 4× (lo que usa Lighthouse para un celular de gama media) y 6× (pesimista). Sin WebGPU y sin hilos (la página no tiene aislamiento de origen cruzado, igual que la app hoy): es el caso conservador.
- **Dominio propio**: un servidor local servía los paquetes, los `.wasm` y los modelos. Se registró cada pedido de red de la página: **ningún pedido salió de `localhost`** en ninguna candidata (sólo `blob:` locales en img.ly).
- **Borde**: cada resultado se compuso sobre magenta (delata halos y fondo que se cuela) y se miraron recortes ampliados de pelo y manos.

## Candidatas de la spec

| | MediaPipe multiclase | `@imgly/background-removal` | `@unbg/browser-sdk` | `rembg-webgpu` |
|---|---|---|---|---|
| Versión probada (npm `latest`) | 1.2.3 | 1.7.0 | 1.0.0 | 0.2.1 |
| Publicada | 11/11/2026 (18 días) | 18/07/2025 | 12/02/2026 | 11/11/2025 |
| Licencia del código | Apache-2.0 | **AGPL-3.0** (o licencia comercial de IMG.LY) | MIT | «RemBG Attribution License»: exige mostrar «Background Removal Library provided by www.rembg.com» en la interfaz |
| Modelo | `selfie_multiclass_256x256` | ISNet (paquete `-data`, AGPL) | `briaai/RMBG-1.4` | `briaai/RMBG-1.4` (fijo en el código) |
| Licencia del modelo | Apache-2.0 | AGPL-3.0 | **bria-rmbg-1.4: no comercial**; uso comercial con acuerdo con BRIA | ídem |
| Desde nuestro dominio | Sí (`wasm` y `.tflite` por URL propia) | Sí, con `publicPath` (por defecto baja de `staticimgly.com`) | Sí, con `runtime.remoteHost` (por defecto Hugging Face) | No sin parche: pone `allowLocalModels = false` y baja de Hugging Face |
| Scripts de instalación | No | No | Arrastra `@huggingface/transformers` 3.8.1 → `onnxruntime-node` y `sharp`, que sí traen | No (pero pide `@huggingface/transformers` como par) |
| Descarga la 1.ª vez (brotli) | ~2,9 MB runtime + 15,6 MB modelo ≈ **18,5 MB** | 42 MB (quint8) u 84 MB (fp16) + runtime ONNX | ~4 MB runtime + 42 MB modelo | ídem |
| Tiempo por foto, CPU 4× | **1,8–2,3 s** (carga 1,2 s) | 44–46 s (quint8) | 37 s (RMBG-1.4 q8) | ídem |
| Tiempo por foto, CPU 6× | 2,8–3,6 s (carga 2,1 s) | no medido | no medido | no medido |
| Tiempo por foto, sin freno | 0,35–0,47 s | 8,8–9,2 s (quint8); 13,7–13,9 s (fp16) | 7,8–8,0 s | ídem |
| Pelo | Bien en los tres (enrulado, largo, afro); borde algo blando | **Pierde el pelo oscuro** (foto 1) y vuelve traslúcido el pelo largo | El mejor detalle del pelo | ídem |
| Manos | Enteras; la punta del dedo se redondea un poco (máscara de 256 px) | **Borra la mano** de la foto 3; quint8 deja manchas del fondo en la 4 | Bien, pero se queda con hojas del fondo (foto 2) | ídem |

`@unbg/browser-sdk` y `rembg-webgpu` corren el mismo modelo (RMBG-1.4), así que se midieron juntos con ese modelo sobre `transformers.js`. Los dos quedan **descartados por la licencia del modelo**: la app se va a cobrar a los clubes (acuerdo de servicio aparte), y además `rembg-webgpu` obliga a poner un crédito visible. `@imgly/background-removal` queda **descartado** por AGPL (obligaría a licenciar la app entera bajo AGPL o a comprar la licencia comercial), por el tiempo (más de 40 s en gama media) y porque en dos de cuatro fotos rompió el pelo o la mano.

## Otras opciones que se miraron

- **MediaPipe `selfie_segmenter`** (Apache-2.0, 0,25 MB, 0,08 s por foto con 4×): rapidísimo y casi sin descarga, pero deja pasar mucho fondo alrededor del pelo y en la foto 2 se lleva la mitad de las hojas. Sirve como respaldo si los 15,6 MB resultan un problema, no como primera opción.
- **MODNet (`Xenova/modnet`, Apache-2.0** en Hugging Face y en el repo original): 6,3 MB (q8) o 12,4 MB (fp16), sobre `transformers.js`. Con q8 la máscara salió rota; con fp16 corta la mano de la foto 3 y el pelo largo de la 2, y tarda 7–12 s con 4×. Descartado.
- `transformers.js` por defecto baja los `.wasm` de ONNX de `cdn.jsdelivr.net` si no se le configura `wasmPaths`: otro motivo para no sumarlo.

## Lo que pide la candidata elegida

- **Curva de umbral**: la máscara multiclase deja una neblina de fondo (confianza 0,1–0,2). Se limpia con `smoothstep(0,3; 0,7)` sobre `1 − confianza_de_fondo`. La task 14 ajusta esos dos números con más fotos.
- **Dónde se sirve**: el `.wasm` y el `.js` de MediaPipe salen del propio paquete con `import … ?url` de Vite (los exporta su `package.json`), así que Vite los publica junto a la app. El modelo va en `web/public/recorte/selfie_multiclass_256x256.tflite` con su licencia al lado; se sirve desde nuestro dominio (Vercel) y nunca desde Google ni Hugging Face.
- **Peso**: ~18,5 MB la primera vez. Se baja sólo cuando el jugador toca «Subir foto», con barra de progreso, y queda en caché (archivo inmutable). En un 4G de ~10 Mbit/s son unos 15 s. Si tarda o falla, la foto sigue sin recortar, como dice la spec.
- **Privacidad**: la foto no sale del teléfono. Para que eso lo garantice el navegador y no sólo el código, la task 14 debería sumar (o comprobar) `connect-src 'self'` en la política de contenido de la app.

## Qué no se verificó

- **Celular real**: los tiempos son de una PC con la CPU frenada, no de un teléfono. Falta probar en un Android de gama media y en un iPhone (Safari), donde el WASM rinde distinto.
- **Fotos de chicos**: la tarjeta del modelo mide por género y tono de piel, pero no dice nada de edad. Con fotos de adultos no se puede asegurar cómo anda con chicos de 10 a 17 años. Se va a ver con las primeras fotos reales, siempre en el celular de cada jugador.
- **Descarga real**: el peso se midió y la red no se frenó; los 15 s son una cuenta, no una medición.
- **WebGPU y la delegación a GPU de MediaPipe**: no se probaron. Pueden bajar el tiempo, pero no hacen falta.
- **Aviso de privacidad de MediaPipe**: el `package.json` remite a un aviso de privacidad cuya página no lo muestra. En esta prueba la librería no hizo ningún pedido fuera de nuestro servidor, pero la task 14 encontró por qué: ver «Lo que quedó instalado», más abajo (el registro de uso del paquete).

## Pedido a Tomás

Para la task 14 hace falta instalar **un** paquete en `web/` (dependencia de producción). Sin tu sí no se instala.

- **Nombre**: `@mediapipe/tasks-vision`
- **Versión exacta**: `1.2.3` (etiqueta `latest` en npm)
- **Publicada**: 11/11/2026, 22:49 UTC (18 días antes de hoy: cumple las dos semanas)
- **Licencia del código**: Apache-2.0 (npm y repo `google-ai-edge/mediapipe`)
- **Modelo**: `selfie_multiclass_256x256.tflite` (15,6 MB), de `huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Multiclass`. Licencia **Apache-2.0** (etiqueta de la tarjeta y tarjeta original). No es un paquete de npm: se baja una vez y se versiona en el repo.
- **Instalación**: sin dependencias y sin scripts de instalación. Es código de navegador, sin `engines`, así que no depende de la versión de Node (22.14 incluida).
- **Para qué lo usa la app**: sacarle el fondo a la foto que sube el jugador para su carta, **dentro del teléfono**, antes de encuadrarla y subirla. La foto no pasa por ningún servicio externo.
- **Dónde se serviría**: el modelo en `web/public/recorte/` y el `.wasm` empaquetado por Vite, los dos desde nuestro dominio (Vercel). Nada desde CDN de Google ni de Hugging Face.
- **Además hay que decidir**: si el `.tflite` de 15,6 MB se commitea al repo (el público también lo recibe con `publicar`; la licencia Apache lo permite si va con su aviso de licencia) o se baja en el build. Recomendación: commitearlo, porque bajarlo en el build es otro paso que puede fallar.

## Lo que quedó instalado (task 14, 29/11/2026)

Con el sí de Tomás (dado en el chat de la sesión del 29/11):

- **Paquete**: `@mediapipe/tasks-vision` **1.2.3**, versión exacta en `web/package.json` (sin `^`), instalado con `web/.npmrc` (sin scripts de instalación). El lockfile cambió sólo por este paquete (7 líneas).
- **Modelo**: `web/public/recorte/selfie_multiclass_256x256.tflite`, **16.371.837 bytes** (15,6 MiB), **SHA-256 `c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0`**. Bajado de `https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Multiclass/resolve/c7b7e9e0f1e73c10a12114379077b5257e60c25c/selfie_multiclass_256x256.tflite` (revisión `c7b7e9e0f1e73c10a12114379077b5257e60c25c` del 19/11/2026; la tarjeta de la revisión anota el mismo tamaño y el mismo hash). Al lado van el `LICENSE` (texto de Apache 2.0, de apache.org) y un `AVISO.txt` con el origen. `tests/contratoRecorte.test.js` compara tamaño y hash.
- **El .wasm y su cargador** salen del propio paquete con `?url` de Vite (el .wasm pesa 14,7 MB; ~4,2 MB comprimido) y se publican junto a la app, en `/nueva/assets/`.
- **Todo desde nuestro dominio**: probado con un armado de Vite servido con la política de contenido de `/app` (`connect-src 'self' …`): los únicos pedidos fueron el modelo y el .wasm, de `localhost`.

### Dos cosas que la prueba de la task 12 no vio

1. **El paquete trae un registro de uso.** Al cerrar el segmentador (y cada 60 segundos mientras está abierto) manda un POST con métricas (tipo de tarea, versión, sistema operativo y tiempos; no la imagen) a `https://odml.pa.googleapis.com/v1/log`. No tiene opción para apagarlo. En la task 12 no apareció porque la prueba no cerró el segmentador ni esperó. Se verificó con un navegador: sin ninguna defensa, al `close()` el paquete hace ese `fetch` (la política de contenido de la app lo frena y deja una violación de `connect-src`). Defensa en dos capas: `web/src/vitrina/sinTelemetria.ts` envuelve `fetch` y rechaza ese host antes de que salga (la app no lo ve ni como violación), y la política `connect-src` de `/app` tampoco lo deja pasar. `tests/contratoRecorte.test.js` falla si una versión nueva del paquete nombra otro servidor.
2. **La política de contenido de `/app` bloqueaba el .wasm.** Sin `'wasm-unsafe-eval'` en `script-src`, el navegador no deja compilar WebAssembly («CompileError … 'unsafe-eval' or 'wasm-unsafe-eval' is not an allowed source»); medido en Chromium 158. Se agregó `'wasm-unsafe-eval'` **sólo** a la política de `/app` (no al portal, ni a la app de siempre, ni al service worker): permite WebAssembly, no `eval()` ni `new Function()`. `img-src` no se tocó: la foto se baja con el enlace firmado, se muestra desde un `blob:` en memoria y no se guarda en el caché del navegador.

### Lo que sigue sin verificarse

- Celular real (Android de gama media y iPhone): sin cambios respecto de arriba. En esta prueba, con una figura dibujada y no una persona, el modelo cargó en 0,4 s y segmentó en 0,5 s en la PC, y contestó «no hay persona» (el camino de «sigue sin recortar»).
- **Safari y WebP**: Safari no codifica WebP en un canvas (`toBlob('image/webp')` devuelve PNG en silencio). Decidido el 30/11 (task 16, migración 0076): el bucket acepta también PNG y JPEG, con el mismo tope de 300 KB, y la ruta queda sin extensión. Donde no hay webp, el celular usa PNG si la foto tiene el fondo quitado (JPEG no tiene transparencia: el fondo saldría negro) y JPEG si no; PNG no tiene calidad, así que para entrar en el tope sólo baja la altura (600, 480, 360). Los tres salen de un canvas, sin metadatos. Se descartó un codificador de WebP en WebAssembly: otro paquete y más peso para un caso que PNG/JPEG ya cubren. No se pudo probar en un iPhone.
