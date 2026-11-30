# Spec: carta estilo FIFA/2K y foto del jugador (Vitrina 2a, tasks 11–15)

Sigue a `2026-11-29-vitrina-fase-2a-design.md`. Decisiones de Tomás del 29/11: la carta tiene que verse como las de FIFA y NBA 2K (forma de escudo, fondos que en 2b serán consumibles, stats bien legibles); la foto la sube el propio jugador; hay autorización de uso de imagen (la piden los formularios del club y la usa la app de la CABB). Referencia visual: `docs/prototipos/carta-referencia.html` (prototipo de Tomás; **no va a git**: tiene una foto incrustada).

## 1. La carta (task 11, sin foto todavía)

Hoy es un rectángulo oscuro con un círculo de iniciales. Pasa a:

- **Forma de escudo** como la referencia (hombros arriba, punta abajo), con `clip-path` en SVG y proporción 360/514. Mismas medidas relativas (`cqw`) para que valga chica en el lienzo y grande sola.
- **Doble bisel metálico por calidad**: bronce, plata, oro, club y leyenda con sus tonos (los de la referencia, `--metal-hi/mid/dark/lip`). La división (I, II, III) se ve como marcas en el bisel, además del texto «Plata II».
- **Capas**, de atrás para adelante: fondo → foto (o iniciales) → HUD → bisel → brillo.
  - **Fondo intercambiable**: un catálogo `web/src/vitrina/fondos.ts` con `id`, nombre y trama SVG nítida (sin halos borrosos). Por defecto, uno por calidad; las ediciones especiales traen el suyo. La carta recibe `fondo?: IdDeFondo`; en 2b la tienda vende fondos sin tocar la carta.
  - **HUD**: OVR grande y categoría arriba a la izquierda, escudo del club arriba a la derecha, nombre en una placa, club o arquetipo debajo. La base no tiene dorsal ni posición: no se inventan.
  - **Stats** en dos columnas de tres (como FIFA: `88 CON │ 92 TIR`) sobre una placa propia, semi-opaca y del color oscuro de la calidad. **Legibilidad**: el texto de los stats tiene que tener contraste ≥ 4,5:1 contra la placa en todas las calidades y ediciones, sea cual sea el fondo.
- Se mantiene: etiqueta de edición, destello al cambiar de división, `+1` de `SubidaDeStat`, inclinación con el mouse (no con el dedo), `prefers-reduced-motion`.
- **Zonas protegidas** de `lienzo.ts` (OVR, foto, stats) se recalculan para la forma nueva: los stickers de 2b no pueden tapar el OVR, la foto ni los stats.

## 2. La foto (tasks 12–14)

- **Quién**: la sube el jugador desde su Vitrina. El profe del plantel la ve y puede **sacarla** (si no corresponde); no la sube ni la cambia. El coordinador puro no la ve (como el resto de lo individual). Nunca aparece en el portal público.
- **Cada cuánto**: la primera, cuando quiera. Después, **una vez cada 180 días** (la carta acompaña al chico mientras está en el club, sin volverse un juego diario). Si el profe la saca, puede subir otra en el momento. La base hace cumplir el plazo, no la interfaz.
- **Dónde se guarda: Supabase Storage**, no Drive. Drive es la carpeta de la coordinación con DNIs y fichas: servir de ahí la foto de una carta obligaría a dar permisos sobre esa carpeta o a hacerla pública, y es lento para cargar en cada apertura de la Vitrina. Storage queda al lado de la base, con RLS por fila y enlaces firmados que vencen. Lo que llega por los formularios a Drive sigue igual y no entra a Semillero.
  - Bucket privado `fotos-de-carta`, ruta `<club_id>/<jugador_id>`, tope 300 KB, `image/webp` (y desde 0076 también PNG y JPEG, para Safari: ver `docs/decisiones/recorte-de-foto.md`).
  - Tabla `foto_de_carta` (una fila por jugador: ruta, `subida_en`, quién la sacó y cuándo). Sin escritura directa: `subir_mi_foto()` y `sacar_foto_de_carta(p_jugador_id)`, security definer, con el plazo y los roles adentro. Las policies de `storage.objects` leen esa tabla.
  - Lectura: enlace firmado de 1 hora; el celular lo cachea mientras dure.
- **En el celular, antes de subir**:
  1. Elegir foto (galería o cámara).
  2. **Quitar el fondo en el teléfono** (la foto no pasa por ningún servicio externo). La herramienta sale de la task 12.
  3. Encuadrar: zoom y arrastre, con la carta de fondo como vista previa.
  4. Re-codificar con canvas a webp de 600 px de alto (PNG o JPEG donde no hay webp): así se van los metadatos (EXIF, ubicación GPS).
  5. Confirmar: «La vas a poder cambiar de nuevo el 28/05».
  - Si el recorte falla o tarda, la foto sigue sin recortar (encuadrada con un fundido hacia abajo). Nunca se pierde lo elegido.
- **Recorte (task 12, se decide antes de escribir código)**: probar las opciones en el navegador con fotos de adultos de stock con licencia (nunca fotos de chicos reales): licencia compatible con el repo público, modelo servido desde nuestro dominio, peso del modelo, tiempo en un celular de gama media, calidad del borde en pelo y manos. Candidatas: segmentador de MediaPipe (Apache 2.0), `@imgly/background-removal` (AGPL: ojo), `@unbg/browser-sdk` (MIT, el modelo con otra licencia), `rembg-webgpu`. Sale `docs/decisiones/recorte-de-foto.md` y el pedido del paquete a Tomás (nombre, versión, para qué; regla de `web/.npmrc`: dos semanas publicado, sin scripts de instalación). **Sin el sí de Tomás no se instala nada**: la task 14 espera.

## 3. Papeles (task 15)

- `PRD.md`: sacar «fotos dentro de Semillero» de «Por ahora no» y anotar la foto de la carta con la autorización de imagen; los DNIs y fotos de documento siguen fuera.
- Política de privacidad §2, §4 y §6: foto de la carta, quién la ve, que se guarda en Supabase y que se borra al irse del club o al sacarla. `VERSION_LEGAL` cambia; si la task 7 ya la cambió y todavía no llegó a `main`, los usuarios aceptan una sola vez.
- Al dejar el club, la foto deja de verse al instante (las policies piden pertenencia vigente) y el archivo se borra después: Supabase no deja borrar `storage.objects` desde SQL, así que la task 13 define la limpieza (desde el cliente del profe al dar de baja, o un paso del backup) y la anota en `docs/guias/`.

## Tests

- Carta: `cada calidad tiene su bisel y su placa`, `contraste de stats ≥ 4,5 en todos los fondos`, `sin foto muestra las iniciales`, `con foto la muestra`, `el fondo se puede cambiar`, `las zonas protegidas cubren OVR, foto y stats`.
- Base (`tests/verificarFoto.sql` + `contratoFoto`): plazo de 180 días JS = SQL; tope de tamaño y tipo; el jugador sube la suya y no la de otro; antes de 180 días, error con código; el profe la saca y el chico puede subir otra; otro profe, coordinador y anónimo no leen; al dejar el club, nadie la lee.
- Subida: `re-codifica a webp sin metadatos`, `recorte caído sigue sin recortar`, `avisa la fecha del próximo cambio`, `el profe ve y saca la foto`.
