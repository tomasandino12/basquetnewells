# DESIGN.md — sistema de diseño de App formativa

Fuente de verdad del diseño. La Parte 1 es para entender la identidad; la Parte 2 es para aplicarla sin releer el CSS. Todo lo que dice sale de `public/css/` y de la rama `feat/identidad-visual` (spec y plan en `docs/superpowers/`, medición en `docs/decisiones/identidad-visual.md`). Si este documento y el CSS no coinciden, gana el CSS y se corrige el documento.

---

# Parte 1 — Para leer

## Qué es y a quién le habla

Una herramienta de trabajo para clubes formadores de básquet: el profe la abre en la cancha, con el celu en una mano y la pantalla al brillo que venga; el coordinador la mira en la compu. Los datos son de menores. Por eso la app es **clara, densa en datos y sin decorado**: lo que importa es leer un número a un metro de distancia y tocar el botón correcto con el pulgar.

Hay dos mundos, separados a propósito:
- **La app por dentro** (`.pant`): clara por defecto (fondo papel, tarjetas blancas, tinta casi negra: en la cancha lo claro se lee mejor) y oscura a elección. En Mi perfil, un interruptor "Tema oscuro" pone `data-tema="oscuro"` en `<html>`; la preferencia es del teléfono (`localStorage`, clave `semillero.tema`), no de la cuenta, y no hay opción "como el celular". Ver *Tema claro y oscuro*.
- **Lo público** (`.publico`: landing y autenticación) **es negro siempre**, con cualquier tema de la app: fondo casi negro con profundidad y un resplandor del color del club. Es presentación, no herramienta, y vive en su propio archivo (`publico.css`) para que nada se filtre hacia adentro.

## Carácter visual

Deportivo y sobrio. Títulos en **Barlow Condensed** en mayúsculas con aire entre letras (el lenguaje de un tablero de cancha), cuerpo en **Inter**, y todo número en **IBM Plex Mono** con dígitos de ancho fijo para que no bailen al cambiar. Un solo color de marca, el del club, usado con avaricia: botón principal, la unidad de una cifra, el cuadradito de un eyebrow, el relleno de una barra. El resto es papel, tinta y grises.

## Principios

1. **El color del club es una variable, no un valor.** La app nace multi-club: un club azul no puede tener un token que se llama "rojo". Todo sale de `--club` y `--sobre-club`.
2. **Los colores semánticos no dependen del club.** "Sube" es verde y "baja" es ámbar en cualquier club: si el primario fuera verde, "sube" se confundiría con la marca.
3. **Profundidad sin costo.** Sobre claro, sombras suaves; sobre oscuro, separación de superficies y bordes (las sombras no se ven). Lo que da vida (levantar una tarjeta, el resplandor) se hace con `transform` y `opacity`, que resuelve la GPU sin repintar.
4. **Moverse poco y rápido.** Cada animación confirma algo (apretaste, entró la pantalla, se abrió la hoja). Nada en loop, nada que demore leer.
5. **`NULL` es "no se sabe", nunca 0.** Un dato que falta se muestra como falta ("sin medir", "—", en gris e itálica con `.sin` o `.chip.sin`), nunca como una barra vacía ni un 0 %.
6. **Se mide antes de decidir.** Cada efecto de la identidad pasó por Lighthouse y por un recorrido con CPU 4x; lo que costaba, se sacó (ver Reglas duras).

---

# Parte 2 — Para usar

## Tokens

Todos viven en `public/css/tokens.css`, en `:root`. Es el único archivo con valores literales de color.

### Color del club

| Token | Valor por defecto | Cuándo usarlo |
|---|---|---|
| `--club` | `#D9122E` | Sólo en tokens y en el resplandor de la landing. En componentes usá `--primario`. |
| `--sobre-club` | `#fff` | Texto e íconos encima de `--primario` (botón, chip activo). |
| `--primario` | `var(--club)` | Acción principal, foco, unidad de la cifra, relleno de barras, filetes. |
| `--primario-osc` | `#A00D22` (respaldo) | Botón apretado y hover. |
| `--primario-cl` | `#FFEBEE` (respaldo) | Fondo suave de una opción elegida. |
| `--primario-tenue` | `#FBE5E8` (respaldo) | Fondo de una etiqueta del club. |

**Los colores del club tampoco viven en el JS:** los gráficos leen `--primario` y `--tinta` con `getComputedStyle` una vez por render (`graficos.js`), y lo que se dibuja fuera del CSS (la imagen de `exportarJugada`) recibe el color leído como parámetro. Un test escanea `src/ui` y falla ante un literal del club.

**Cómo se cambia por club:** se sobrescriben sólo `--club` y `--sobre-club` en `:root`. Los tres derivados se recalculan solos con `color-mix()` dentro de `@supports`; sin soporte (Android WebView anterior a Chrome 111) quedan los hex de respaldo del rojo por defecto. Quien carga el color elige `--sobre-club` (blanco o negro) según cuál llegue a 4.5:1; hoy nada lo carga desde la base (ver Deuda).

### Neutros y superficies

| Token | Valor | Cuándo usarlo |
|---|---|---|
| `--papel` | `#F3F1ED` | Fondo de la app y de la hoja. |
| `--blanco` | `#fff` | Fondo de tarjetas y avisos. |
| `--tinta` | `#131316` | Texto principal. |
| `--negro` | `#131316` | Fondos oscuros de la app (cabecera, toast), relleno de zona que llegó a la meta. |
| `--gris` | `#6E6B66` | Texto secundario sobre blanco. |
| `--gris-cl` | `#726E65` | Texto secundario sobre papel (4.50:1) y borde del botón secundario. |
| `--gris-osc` | `#A9A5A0` | Texto secundario sobre fondo oscuro. |
| `--linea` | `#DFDBD3` | Bordes, separadores y pista de las barras. |
| `--borde-control` | `#85817A` | Borde de campos, números de la batería, pasos y chips de elección (3.4:1 sobre papel, 3.9:1 sobre blanco): el límite de lo que se toca. `--linea` queda para separadores. |
| `--fondo-chip` | `#EFECE6` | Chips, etiquetas y fondos de ícono en reposo. |
| `--deshabilitado` | `#C9C5BE` | Íconos deshabilitados. El botón deshabilitado va con `--fondo-chip` y texto `--gris` (4.5:1): "Guardando…" tiene que leerse. |
| `--sobre-oscuro` | `#fff` | Texto sobre `--negro`, `--sup-*` y `--pub-*`. |
| `--sup-1` / `--sup-2` | `#22222A` / `#2C2C34` | Superficies sobre oscuro dentro de la app (y avisos de `.publico`). |
| `--linea-osc` | `#3A3A44` | Borde sobre fondo oscuro. |
| `--pub-fondo` | `#0D0D10` | Fondo de landing y autenticación. |
| `--pub-tarjeta` | `#17171C` | Tarjetas de la landing (`--gris-osc` encima da 7.4:1). |
| `--pub-borde` | `#2B2B34` | Borde de esas tarjetas. |
| `--dorado` | `#F2B33D` | Dorado del portal: el tipo "evento" del calendario y los ejemplos de recaudación. Sobre él va `--pub-fondo`. |
| `--club-texto` | `#E34D62` | El color del club como **texto chico** sobre fondo oscuro (`--club` solo llega a 3.8:1; éste, a 4.7:1). Los textos grandes (≥ 24 px, el título del hero) sí pueden usar `--primario`. |
| `--velo-pub-fuerte` / `-medio` / `-cero` | `rgba(13,13,16,.92 / .55 / 0)` | Velos del color de `--pub-fondo` para leer texto sobre una foto. Cada uno con su propio cero: un degradé hacia `transparent` pasa por un gris. |

### Semánticos y capas

| Token | Valor | Cuándo usarlo |
|---|---|---|
| `--sube` / `--sube-fondo` | `#15794F` / `#E1F0E9` | Mejora, "llegó", estado bien (`.chip.sube`, `.al.ok`). |
| `--sube-osc` | `#4FD69C` | El "sube" sobre fondo oscuro (chip `+4 cm` de la landing). Sobre `--pub-tarjeta` llega a 4.5:1. |
| `--baja` / `--baja-fondo` | `#985E0C` / `#F6ECD9` | Empeora, requiere refuerzo (`.chip.baja`). |
| `--aviso` / `--aviso-fondo` | `#7A4E00` / `#FFE9A8` | Franja de "datos de ejemplo" (8.4:1). |
| `--velo` | `rgba(19,19,22,.5)` | Fondo detrás de la hoja. |
| `--toque-claro` | `rgba(19,19,22,.06)` | Hover de un secundario sobre papel. |
| `--toque-osc` / `--presion-osc` | `rgba(255,255,255,.08)` / `.12` | Hover y apretado sobre fondo oscuro. |

`--negro-puro`, `--placeholder-osc`, `--google-texto` y `--google-hover` son de uso único (video, campos oscuros, botón de Google según su guía de marca): no los reuses para otra cosa.

### Tipografía

| Token | Valor | Cuándo usarlo |
|---|---|---|
| `--ff-titulo` | `'Barlow Condensed'` | Títulos, botones, eyebrows, etiquetas en mayúsculas. |
| `--ff-cuerpo` | `'Inter'` | Texto corrido y campos. |
| `--ff-mono` | `'IBM Plex Mono'` | Todo número: cifras, fracciones, porcentajes, chips. |
| `--fs-cifra` | `clamp(2.5rem,2rem + 2.4vw,3.5rem)` | Sólo la cifra héroe. |
| `--fs-titulo` | `clamp(1.5rem,1.25rem + 1.2vw,2rem)` | `h1`. |
| `--fs-titulo-chico` | `clamp(1.5rem,1.3rem + 1vw,2rem)` | `h2` y `.h2` (título de sección; `.h2` lleva una barra roja debajo). Los `.eyebrow` (subtítulos) van en `--fs-190`, en `--tinta`, nunca en gris. |
| `--fs-100` … `--fs-300` | `0.75rem` … `1.875rem` | Escala fija con piso de 12px (`--fs-100` y `--fs-115` valen lo mismo; lo exige `estilosTokens.test.js`); el número es el px del prototipo ×10 (`--fs-160` = 1rem). |

Los usados con más frecuencia: `--fs-115` (ayudas, chips, meta), `--fs-125` (eyebrow, etiquetas en mayúsculas), `--fs-135` (texto de tarjeta y avisos), `--fs-145` (texto de fila), `--fs-160` (cuerpo), `--fs-190` (botón). Pesos cargados: Barlow 400–700, Inter 400–700 (variable, un archivo), Plex Mono 500 y 600.

### Espaciado, radios, sombras y layout

| Token | Valor | Cuándo usarlo |
|---|---|---|
| `--sp-1` … `--sp-6` | `0.25rem` … `1.5rem` (pasos de 0.25) | Todo margen, padding y gap. `--sp-4` es el padding de tarjeta y de `.pad`. |
| `--sp-8` | `2rem` | Separación grande (landing, secciones). No hay `--sp-7`. |
| `--r` | `0.6875rem` | Tarjetas, botones, avisos, toast. |
| `--r-btn` | `0.125rem` | Botones: casi rectos, como el sitio del club. |
| `--r-m` | `0.5625rem` | Campos y píldoras de categoría. |
| `--r-s` | `0.3125rem` | Chips y etiquetas. |
| `--r-full` | `999px` | Píldoras. |
| `--sombra` | dos capas suaves | Tarjeta en reposo, botón secundario. Sólo sobre claro. |
| `--sombra-alta` | dos capas más marcadas | Avisos y tarjeta tocable en hover. |
| `--tap` | `2.75rem` (44 px) | Alto mínimo de todo lo que se toca. |
| `--max-ancho` | `52rem` | Ancho máximo de la columna de contenido. |
| `--lateral-w` | `14rem` | Navegación lateral desde 64rem. |

### Movimiento

| Token | Valor | Cuándo usarlo |
|---|---|---|
| `--dur-1` | `120ms` | Feedback al apretar (`scale`). |
| `--dur-2` | `200ms` | Entrada de pantalla, toast, velo, sombra de la tarjeta tocable. |
| `--dur-3` | `280ms` | Hoja y relleno de barras. |
| `--dur-demo` | `1400ms` | Demos de la landing: corren al entrar en pantalla y se repiten al pasar el mouse o tocar la tarjeta. |
| `--dur-giro` | `25s` | Una vuelta del anillo del escudo de la landing (animación continua, la primera). |
| `--dur-cinta` | `38s` | Mitad de la pista de la cinta de fechas del portal (animación continua, la segunda; `portal.js` la ajusta por cantidad de eventos). |
| `--dur-rise` / `--dur-linea` | `700ms` / `900ms` | Portal: lo que sube al entrar (texto, botones, secciones) y cada línea del título desde su máscara. |
| `--paso-entrada` / `--retardo-entrada` | `90ms` / `150ms` | Portal: escalón entre elementos del hero (`style="--i:N"`) y espera antes del primero. |
| `--ease-salida` | `cubic-bezier(.16,1,.3,1)` | Lo que entra o responde: frena al llegar. Es el default. |
| `--ease-entrada` | `cubic-bezier(.3,0,.8,.15)` | Lo que se va: acelera al irse (hoy, el velo al cerrarse). |

## Reglas duras

**Las verifica `tests/estilosTokens.test.js`** (si las rompés, `npm run test:q` falla):
- Ningún color literal (hex, `rgb`, etc.) fuera de `tokens.css`. Todo `var(--x)` usado tiene que estar definido.
- `transition` y `@keyframes` sólo tocan `transform` u `opacity`. Nunca `transition: all`.
- Los `@keyframes` sólo definen `from`: con `prefers-reduced-motion` (que en `base.css` apaga toda animación) el elemento queda en su estado final, nunca invisible.
- Nadie usa el nombre viejo `--rojo`. `--sobre-club` sobre `--club` llega a 4.5:1, y el texto de la landing a 4.5:1 sobre su tarjeta y su fondo.

**Las cumple el código, sin test que las ate:**
- Ninguna duración ni easing suelto: siempre `--dur-*` y `--ease-*`.
- Media queries de ancho sólo en `layout.css` (cortes en `40rem` y `64rem`); el resto del CSS es mobile-first sin media queries de ancho. El hover va siempre dentro de `@media (hover:hover)`: en táctil no es señal de nada.
- Una sombra que aparece no se anima: vive en un `::after` y lo que cambia es su `opacity` (modelo: `.tarj.tocable`).

**Para código nuevo** (el código viejo no la cumple del todo, ver Deuda): márgenes, paddings, gaps y radios con `--sp-*` y `--r*`, no en `px`. Un borde de `1px` sí va en px.

**Lo que NO se hace, y por qué (medido):**
- **`color-mix()` adentro de un `radial-gradient`**: costó ~+450 ms de FCP y ~+900 ms de LCP en Lighthouse mobile. El resplandor del club va en un `::before` con `var(--club)` puro e intensidad por `opacity`.
- **Entrada de las tarjetas de la landing con `opacity`**: sumaba ~+316 ms de LCP (+2,6 %), porque un párrafo de `.ben` es el LCP y no cuenta hasta que se ve. Hoy entran subiendo con `translateY` y sin `opacity` (no ocultan nada, así que se pintan desde el primer frame).
- **`translateY` en la entrada de pantalla**: el navegador arma una capa del tamaño de la pantalla (más frames largos con CPU 4x) y un ancestro transformado re-ancla a los hijos `position:fixed` (el teclado de MEDIR). La entrada es sólo fade.
- **Animar `width`, `height`, `top`/`left`, `box-shadow`, `background`, `filter` o `backdrop-filter`**: repintan cada frame. Una barra crece con `scaleX` desde el ancho final, no animando el ancho.
- **Animaciones infinitas, parallax, marquee, blur de fondo, marcas de agua**: decorado de sitio institucional; el blur cuesta en Android gama baja y una marca de agua no escala a multi-club. **Excepciones** (`publico.css`, verificadas por test: tres `infinite`, sólo ahí): el giro del anillo de texto del escudo en la landing, la cinta de fechas del portal y el sticker de sponsor del hero del portal. Condiciones: anima sólo `transform` (keyframe con `from` solo), es lineal en `--dur-giro`, se pausa cuando el escudo sale de pantalla (IntersectionObserver) y con `prefers-reduced-motion` queda quieto y legible. Las demos de la landing no hacen loop.
- **Una fuente más** (Oswald, Chakra Petch): ~20–30 KB para una diferencia que casi no se nota. **Sacar pesos de Inter**: es variable, no ahorra un byte.
- **Tema "como el celular"** (seguir `prefers-color-scheme`): se descartó a propósito; el tema se elige a mano y el claro es el de la cancha.

### Tema claro y oscuro

Las pantallas piden el **rol** de un color y no el de la paleta; el tema oscuro redefine sólo los roles (`:root[data-tema="oscuro"]` en `tokens.css`, con valores de las superficies `--pub-*`) y toda la app cambia sin tocar un selector.

| Rol | Claro → Oscuro | Para qué |
|---|---|---|
| `--fondo-app` | `--papel` → `--pub-fondo` | Fondo de las pantallas, la hoja y lo que las tapa (cronómetro, visor). |
| `--sup` | `--blanco` → `--pub-tarjeta` | Tarjetas, filas y campos. |
| `--sup-hundida` | `--papel` → `#202027` | Un nivel hundido dentro de una tarjeta. |
| `--texto` / `--texto-2` | `--tinta` / `--gris` → `--sobre-oscuro` / `--gris-osc` | Texto principal y secundario. |
| `--borde` / `--pista` | `--linea` → `--pub-borde` / `#2A2A33` | Separadores y el carril vacío de una barra. |
| `--fondo-chip-t` | `--fondo-chip` → `#24242C` | Chips y etiquetas en reposo. |
| `--marca-texto` / `--marca-texto-tinte` | `--primario-osc` → `--club-texto` | El color del club como **texto chico**: el rojo puro llega a 3.8:1 sobre oscuro y a 4.2:1 sobre el fondo con patrón. |
| `--btn-sec-fondo` / `--btn-sec-borde` | `--negro` → `--sup-2` / `--linea-osc` | El `.btn.sec`: negro macizo en claro; en oscuro se perdería, así que sube un escalón y lleva borde. |
| `--graf-*` | texto, eje, rejilla y piso de la cancha de tiro | Los gráficos de `graficos.js`, que pintan con `var(--…)`. |
| `--sombra`, `--sombra-alta` | sombra suave → anillo de `--pub-borde` | Sobre oscuro las sombras no se ven: la tarjeta se separa con un borde fino dentro de la propia sombra. |

En oscuro también cambian `--sube`, `--baja`, `--sube-fondo`, `--baja-fondo`, `--primario-cl` y `--primario-tenue`.

- **Pantalla nueva: usá roles, no paleta.** `--papel`, `--blanco`, `--tinta`, `--gris` y `--linea` quedan para lo que es siempre igual, con cualquier tema: la pizarra de jugadas y el PNG que se exporta (son un "papel"), la hoja de impresión, la barra de navegación y la cabecera (negras). `tests/contratoTokens.test.js` lo vigila y lista las excepciones.
- `.publico` lleva los roles pegados a sus valores claros (`:root,.publico`): lo que comparte con la app (botones, campos, chips) se ve igual en los dos temas.
- `public/tema.js` aplica el tema antes de pintar (script clásico en el `<head>, sin `defer`; es un archivo porque la CSP sólo acepta scripts de `'self'`). `src/data/tema.js` tiene la regla pura y `src/ui/preferenciaTema.js` el cambio en vivo.
- **La pizarra de jugadas es siempre un papel claro**, y con ella el PNG que se exporta. Los trazos de la cancha usan los valores oscuros de `--trazo-*`; los íconos de la barra del editor (`.jed-herr-btn`), que van sobre la interfaz, llevan en el tema oscuro la versión clara. El sistema operativo en oscuro ya no cambia los trazos: sólo el interruptor.
- Una imagen con fondo blanco (un escudo rival, por ejemplo) va sobre una placa clara, no suelta sobre el fondo oscuro.
- `node scripts/verificacion-visual/herramienta.mjs contraste` (con `TEMA=oscuro` para el otro tema) mide el contraste de cada texto, los desbordes y los toques < 44 px de la galería.

### Fondo con patrón

Detrás de las pantallas de la app hay un patrón: el escudo en un tono, la pelota y "1903", girado −12° como las diagonales de la camiseta. Es **una capa fija** (`.app::before` en `layout.css`) recortada con la baldosa `public/img/patron.png` (480 px) y pintada con `--patron-color` (tinta al 8 % en claro, blanco al 4 % en oscuro): una sola imagen sirve para los dos temas.

- **Dónde va:** sólo detrás de las tarjetas, nunca sobre texto. Por eso en claro `--fondo-app` es `#E9E7E2` y `--texto-2` `#58554F`: `--gris` sobre el fondo con patrón no llega a 4.5:1, y la herramienta `contraste` mide el peor caso (con y sin patrón).
- **Dónde no va:** el portal y el ingreso (`.publico`) son negro liso: el patrón cuelga de `.app` y no de `body` justamente para eso (lo vigila `tests/contratoTokens.test.js`). Tampoco en la pizarra ni en lo que se imprime o exporta.
- **Se apaga solo** sin soporte de `mask` y con `prefers-reduced-transparency`.
- **No cuesta scroll:** al ser fija se compone una vez; `herramienta.mjs recorrido` da los mismos frames largos con y sin patrón.
- **Rehacer la baldosa:** `docs/prototipos/patron/generar.html` (se abre servido, en `localhost:5173`) genera el PNG.

## Componentes

El marcado nuevo se escribe con `html\`...\`` de `src/ui/html.js`: escapa todo lo interpolado y convierte `null` en vacío, así que el caso "no se sabe" se resuelve con un condicional, no con un 0.

**Cifra héroe** — el número que el profe se lleva de una tarjeta, lo más grande de la pantalla; la unidad va en el color del club. Clase `.cifra` (con `.u` para la unidad).
```js
html`<div class="cifra">${pct}<span class="u">%</span></div>`
```

**Barra con meta** — cuánto se hizo y dónde está la meta del cuerpo técnico, sin texto extra. Clases `.zona-barra`, `.pista`, `.relleno` (`.llego` cuando alcanzó la meta: pasa a negro), `.meta`, `.pct`. El relleno se dibuja con el ancho final en línea y entra con `scaleX`; sin dato, no hay relleno; sin meta, no hay marca.
```js
html`<div class="zona-barra">
  <div class="pista">
    ${pct != null && html`<div class="relleno ${llego ? 'llego' : ''}" style="width:${pct}%"></div>`}
    ${meta != null && html`<div class="meta" style="left:${meta}%" title="Meta del cuerpo técnico: ${meta}%"></div>`}
  </div>
  <span class="pct">${pct == null ? '—' : `${pct}%`}</span>
</div>`
```
Para barras comparativas simples (sin meta) está `.barras` > `.barra` con `.et`, `.pista`, `.relleno`, `.val` (`src/ui/componentes/barras.js`).

**Escudo con anillo y demos de la landing** — el hero de `#v-landing` lleva el escudo con el nombre del club girando alrededor (`.escudo-anillo`, SVG con `textPath` y `textLength` igual a la circunferencia, así cualquier nombre llena el círculo), y 4 de las 6 tarjetas `.ben` traen una demo (`data-demo`: plantel, temporadas, tiro —con el salto adentro—, jugadas). Reglas: el anillo es decorativo (`aria-hidden`) y el nombre del club está también como texto; las demos no llevan rótulo (se entienden solas) y usan datos inventados, nunca de jugadores reales; la de jugadas anima la pizarra de la app con una jugada fija (`jugadaDemoLanding.js`) por `requestAnimationFrame`, una sola pasada; corren **una sola vez** al entrar en pantalla (`landingAnimada.js` le pone `.en-vista` a la tarjeta, y hasta entonces quedan pausadas en el primer cuadro); sólo se animan los gráficos, **el texto de la tarjeta nunca arranca oculto** (es el LCP); con `prefers-reduced-motion` todo queda en su estado final. Medición en `docs/decisiones/landing-animada.md`.

**Tarjeta con acento** — algo que pide atención. En la app es el aviso `.al`: tarjeta blanca con filete de 3 px en `--primario` a la izquierda (`.al.ok` lo pasa a `--sube`; `.al.error` es el error: fondo `--primario-cl`, filete de 5 px y un "!" para que no dependa del color); `avisoDeError` devuelve el aviso de una pantalla que no cargó y `avisoInline`/`mostrarAviso` (`errores.js`) el de un error dentro de una pantalla en pie: llevan `role="alert"`, y `mostrarAviso` además hace scroll al aviso y marca el campo con `aria-invalid` (el CSS le pone borde del club) hasta que la persona lo toca. En la landing, `.ben` (ver abajo). La variante `.tarj.acento` del spec no existe (ver Deuda).
```js
html`<div class="al"><div class="tx">${texto}<div class="mt">${detalle}</div></div></div>`
```

**Tarjeta tocable** — una tarjeta que abre algo. `.tarj.tocable`: se achica al apretar y, con mouse, sube 2 px y aparece `--sombra-alta` en su `::after`. Como no es un `<button>`, necesita `role` y `tabindex` para el teclado. La tarjeta común, sin interacción, es `.tarj`.
```js
html`<div class="tarj tocable" data-id="${item.id}" role="button" tabindex="0">…</div>`
```

**Hoja** — detalle o formulario encima de la pantalla actual: sube desde abajo en el celu, centrada en escritorio. Se abre con `abrirHoja({ titulo, cuerpo, alCerrar })` de `src/ui/componentes/hoja.js` (que arma `.hoja` con `.asa`, `h2` y `.pad`, y prende `.velo`); se cierra con `cerrarHoja()`. El título lo escapa la función; el cuerpo va con `html`. Mientras hay una hoja abierta, Atrás del sistema (el gesto o botón del celular) la cierra en vez de salir de la pantalla: ver "Atrás del sistema".
```js
abrirHoja({ titulo: jugador.nombre, cuerpo: html`<div class="tarj">…</div>` })
```

**Confirmación** — todo lo que borra o corta algo que la persona cargó pasa por `confirmarEnHoja({ titulo, texto, verbo, alConfirmar })` de `src/ui/componentes/confirmar.js`, nunca por un toque suelto (descartar una sesión, borrar una nota, una variación o una medición, terminar el Yo-Yo). El botón lleva el verbo ("Terminar", "Descartar"), no "Sí"; Cancelar va primero y siempre está; el texto dice qué se pierde y cuánto ("quedan 3 en carrera"); el botón se deshabilita mientras corre `alConfirmar`, así un doble toque no lo repite. Una pantalla con algo en curso que no se puede retomar declara `confirmarSalida` en `registrarPantalla`, y salir (volver, cambiar de categoría, Atrás del sistema) pide la misma confirmación.

**Atrás del sistema** — `historial.js` espeja en el historial del navegador la pila interna de `main.js` (`ir(…, { push: true })`) y la hoja abierta: una entrada por cada paso hacia atrás. Con `popstate`, Atrás cierra la hoja o vuelve una pantalla; en la pantalla inicial del modo no hay entradas propias y Atrás sale de la app. La pila interna sigue siendo la fuente de verdad: el historial sólo la copia. Una pantalla nueva que se abre encima de otra usa `push: true`; no toca `history` a mano.

**Landing** — la cara pública, dentro de `.publico` (fondo `--pub-fondo`, resplandor del club en `.publico::before`). Bloques: `.marca`, `.hero` (con `.r` para la palabra en color y `.bajada`), `.acciones-landing` y `.beneficios` > `.ben` (tarjeta `--pub-tarjeta`, filete de 3 px en `--primario`, título `.t` y texto `.d`). Es marcado estático de `public/index.html`; los campos oscuros son `.campo-osc`.
```html
<div class="beneficios"><div class="ben"><div class="t">Título</div><div class="d">Texto.</div></div></div>
```

**Portal de familias** (`public/portal.html`, `.publico.portal-d`; rediseño de octubre de 2026, plan en `docs/superpowers/plans/2026-10-25-rediseno-portal-campana.md`). Es la cara pública para los padres, desde el celular: oscura, con fotos y Barlow Condensed grande. Lo que hay que respetar al tocarla:
- **Base: la propuesta de v0 "newell-s-youth-basketball-landing-page"** (la otra quedaba muy de caricatura). Orden: hero, cinta, Lo que viene, categorías, calendario, recaudación, Sumate, sede.
- **Un solo bloque rojo dominante por pantalla** (el botón principal del hero). Recaudación es una franja a todo el ancho en `--pub-oro-fondo` con el botón dorado, sin foto; Sumate lleva el botón con borde (`btn sec`) y, como imagen, el afiche de sponsors del club. El duotono suave (grises + `--club` al 35 % en `multiply`) es de las tarjetas de categorías (`.portal-card`).
- **Categorías**: la sección no es una caja. Adentro, una caja con el año (− y + redondos) y otra con la categoría (nombre grande en `--primario`, un renglón por turno con reloj y lugar). Abajo, una tarjeta-botón con foto por categoría: tocarla lleva el buscador a su año, y la del año elegido lleva aro y "Su categoría".
- **Hero**: foto en `<picture>` (vertical en celular), `fetchpriority="high"` (es el LCP), título escrito a mano en el HTML. El título usa `--fs-hero`, que se achica con el ancho **y el alto**: los dos botones tienen que verse sin scrollear en 360×640, 390×844 y 1366×768 (`min-height` de cada botón: 3.5rem). Su corte diagonal es de 2.5rem.
- **Botones**: el principal es "Inscribirme" (inscripción abierta) o "Anotarse para probar" (cerrada); "Pagar" **nunca se apaga** y abre la hoja con el alias y, si hay, el comprobante. La barra fija de abajo (`.portal-dock`, `inert` cuando está oculta) repite los mismos dos.
- **Entrada**: `public/js/anim.js` (script externo: la CSP no deja inline) prende `.js-anim` en `<html>` sólo sin movimiento reducido y se apaga solo si `animaciones.js` no avisó en 3 s. Lo que arranca oculto (`.rise`, la entrada del hero) vive **sólo bajo `.js-anim`**: sin JS o con movimiento reducido todo está ya en su lugar. `revelar(raiz)` observa lo que se arma después de cargar.
- **El tipo de evento no se dice sólo con el color**: forma en el mes y la leyenda (círculo, rombo, cuadrado, triángulo) e ícono en el detalle y la cinta.
- **Lo que viene**: el próximo evento en grande (`#lo-que-viene`, oculta si no hay): tarjeta con foto a la izquierda y datos a la derecha en compu, apilada en el celu. La foto es **la del tipo de evento** (`fotoDeEvento` en `src/data/portal.js`, en duotono como las categorías), porque los eventos de Google no traen foto; de Google tampoco se toma la descripción (puede traer nombres). Suma el atajo "Agenda".
- **Sticker de sponsor**: círculo dorado en el hero (`.portal-sponsor`, a `#colaborar`) con "¿Tenés una empresa?" en un anillo y "Sumate" fijo al centro. Es el único elemento del portal que gira (reusa el keyframe `giro` y `--dur-giro` del escudo de la landing; se pausa fuera de pantalla y con `prefers-reduced-motion` queda quieto). En el celu va arriba a la izquierda, sin tapar título ni botones; en compu, abajo a la derecha de la foto.
- **Cinta**: sólo las próximas fechas, recta (pedir sponsors es del sticker del hero); sin fechas muestra frases que invitan a venir (`PORTAL.cintaSinFechas`, cada una con ícono y ancla; la que apunta a una sección oculta no va) y, si ninguna aplica, no se muestra. Corre siempre que haya al menos una fecha (la lista se repite hasta llenar el ancho; las repeticiones no son accesibles), se pausa con el mouse y con un botón de 44 px, y no corre con movimiento reducido (ahí se desliza a mano, sin repeticiones).
- **Borde rasgado**: uno solo, arriba del pie. Más lo vuelve ruido.
- **Pie**: escudo con "Básquet Newell's", los links (Entrar a Semillero, privacidad, términos) y la firma "Hecho por <nombre>" con link a LinkedIn. El nombre y la URL salen de `PORTAL.creador` (`src/data/portal.js`); sin nombre la firma no se ve y un link que no sea `https://www.linkedin.com/…` no se pinta.
- **Fotos**: de `public/img/fotos/` (provisorias, del Instagram del básquet), con su `-640.webp` para el celular, `width`/`height` y `loading="lazy"` salvo la del hero. Se asignan en `src/data/portal.js` (`FOTOS`); una ruta o nombre raro se descarta. **Cada archivo se usa una sola vez** en la página (lo verifica `tests/portal.test.js`): una foto repetida con otro recorte se nota. Única excepción: las de "Lo que viene", que reusan cuatro de `FOTOS` y se ven sólo si hay un evento de ese tipo.
- **Límite conocido**: a 320 px las celdas del calendario miden 37×44 (siete columnas no entran a 44 de ancho); a 360 px o más entran.

**Guías** — hoja de explicación con cabecera y pasos (`guiaSalto.js`, `protocoloCorporal.js`, `protocoloSalto.js` en `src/ui/componentes/`). `.guia-cab` (ícono, título y `.tag-metodo`, más un `.sub`), `.guia-paso` (tarjeta numerada, número en mono, con `.dibujo` para un SVG y su `.chip-rango`), `.guia-clave` (bloque destacado con el filete del club, como `.al`), `.chip-rango` (un rango en mono, siempre leído de las constantes de `antropometria.js`) y `.cifra-clave` (la cifra héroe de la ficha, con `.u` para la unidad y un `.etq` debajo). `.tag-metodo` es la etiqueta "Metodología <apodo>": la arma `etiquetaMetodologia(club)` con los apodos de `club.apodos` (0046), o `club.nombre` si no hay. Los SVG de pierna viven en `iconos.js` (`ICONO.piernaExtendida`, `ICONO.piernaFlexionada`) con `currentColor`.

**Cronómetro de salida y tarjeta de sprint** — `cronometroSalida.js` es una hoja a pantalla completa (`.crono-salida`, fondo `--papel`: claro, como el resto de la app, aunque la referencia de Stitch era oscura) con el nombre y la distancia (`.crono-quien`), el tiempo en mono enorme (`.crono-tiempo`, unidad en `--primario`) y un botón `.crono-llego` que ocupa casi media pantalla (primero *¡Giró!*, después *¡Llegó!*, con la ida en `.crono-parcial`; el resultado muestra `.crono-desglose` con ida y vuelta). El reloj en vivo se repinta con `requestAnimationFrame` sobre el texto, sin animaciones CSS. La pantalla `medirSprint.js` usa `.segmentado` (selector 30/20 m, `aria-pressed`), y una `.tarj.sprint-tarj` por jugador con dos `.sprint-celda` (botón *Correr* o el tiempo en `.sprint-tiempo`, con el chip "Mejor" y `.sprint-desglose` con ida y vuelta). La sección de la ficha y del progreso es `seccionSprint.js`: `.tarj.salto-tarj` con `.cifra-clave`, chip de variación (`.chip.sube` si el tiempo bajó) y `.tabla-ev` con las sesiones anteriores.

**Yo-Yo** — `medirYoyo.js` tiene tres fases en la misma sección: *quién corre* (`.yoyo-elegir`, un botón por jugador con `aria-pressed`), *en curso* y *resumen*. En curso, `.yoyo-cab` muestra "Nivel n · Ida m" en grande (`.yoyo-nivel`), los km/h y el tiempo al próximo pitido, y `.yoyo-grilla` una tarjeta `.yoyo-jug` por corredor: el primer toque la deja en aviso (`.aviso`, ámbar con los tokens `--baja*`), con un botón *Llegó* que la limpia; el segundo la saca (`.out`, gris). *Deshacer* y *Terminar test* van en `.yoyo-pie`, separados (no mitad y mitad pegados), y *Terminar* pide confirmación diciendo cuántos quedan en carrera. El texto se repinta desde `requestAnimationFrame` sin animaciones CSS. El resumen usa `.yoyo-res` con `.cifra-clave.chica` para nivel y metros; la sección de la ficha y el progreso es `seccionYoyo.js` (mismas piezas que `seccionSprint.js`).

**Guía de primer uso y pistas** — dos piezas distintas, no confundirlas con las guías de método de arriba. La *intro de un modo* (`componentes/guia.js`, pasos en `src/data/guias.js`) se abre sola la primera vez que alguien entra a entrenar, coordinar o jugar, y se repite desde Mi perfil con "Ver la guía": va en la hoja, como mucho **3 pasos**, cada uno con el ícono de la pestaña de la que habla, contador, Anterior / Siguiente (Empezar en el último) y Saltar. Cerrarla de cualquier forma cuenta como vista. La *pista de una vez* (`componentes/pista.js`, textos en `PISTAS`, ≤ 160 caracteres) es un `.al.pista` arriba de una pantalla puntual, con "Entendido"; no bloquea ni encadena pasos. Usá la intro para orientar en un modo entero y la pista para una pantalla que no se entiende sola; si la pantalla se puede arreglar para que se entienda sin pista, eso va primero. Las dos se recuerdan en el celular por usuario (`guiaVista.js`); subir `version` en `GUIAS` vuelve a mostrar una intro a todos.

**Piezas chicas que ya existen** (usalas antes de crear otra): `.btn` / `.btn.sec` / `.btn.chico`, `.eyebrow` (con `.der` para un dato a la derecha), `.h2` y `.p`, `.chip` (`.sube`, `.baja`, `.sin`), `.campo` (con `.ayuda`), `.sin` para un dato que falta, `.mono`, `.sr` para texto sólo para lectores de pantalla, y el toast con `toast()` de `src/ui/nav.js`. Un `.btn:disabled` se lee como apagado y no sólo por color (fondo `--fondo-chip`, texto `--gris` ≥ 4.5:1, sin animación de apretado). Los gráficos de `graficos.js` salen con `role="img"` y un `aria-label` que cuenta el resumen en texto; los glifos decorativos (`.ic`) llevan `aria-hidden="true"`.

**Papeles y pagos (coordinación)** — pestaña de Familias (`coordPapeles.js`): `.tarj` de contadores con `.papel-linea.apilada` (concepto arriba, tres `.chip` mono abajo), filtros con `.chips-tema` / `.chip-tema` (`aria-pressed`), y una `.profe.papel` por chico cuyo `.papel-cab` (botón, `aria-expanded`) abre `.papel-detalle` con documentos, pagos y `.papel-links` (Ver en el tablero, Ver pagos, Carpeta en Drive). Estados: `.chip.sube` verificado / completo, `.chip.baja` falta / debe, `.chip` por verificar, `.chip.sin` sin datos. Los chicos que no emparejan van en bloques aparte, con su contador y una ayuda.

**Pestañas internas** — `.pestanas` (`role="tablist"`) con un `.pest` por pestaña (`role="tab"`, `aria-selected`, `.on` con el filete del club abajo): partir una pantalla larga sin sumar ítems a la barra de abajo. Las usan RECURSOS y la ficha del jugador (Físico, Tiro, Partidos, Historia; reparto en `src/data/pestanasFicha.js`). Con `.fija` quedan pegadas arriba al bajar (`position:sticky` dentro de `.cuerpo`). No confundir con `.segmentado`, que elige una opción dentro de un formulario.

**Piezas base en React (`web/`)** — la mudanza lleva estos tokens al tema de Tailwind en `web/src/estilos.css` (claro y `[data-tema='oscuro']`; `web/src/estilos.test.ts` los compara con este documento) y arma las piezas al estilo shadcn en `web/src/components/ui/`: `Boton` (principal, secundario, contorno), `Card`/`CardBoton`, `Hoja`, `Pestanas`, `Campo` (etiqueta, ayuda y error enlazados), `Aviso` (fondo teñido parejo + ícono, sin filete al costado ni sombra; el error es `role="alert"`), `Vacio`, `Cargando` (formas del alto de una tarjeta con un brillo finito: 4 pasadas y quedan quietas, sin loop) y `FilaJugador`. Se ven todas en `web/index.html#piezas`, en los dos temas, con datos inventados.

**Estados de pantalla en React** — vacío, error y sesión vencida tienen una sola forma: `EstadoDePantalla` (`web/src/components/ui/estados.tsx`), centrada, con ícono en un círculo (gris en un vacío, teñido del club en un error), título grande en Barlow, una explicación que dice qué hacer y la acción debajo. Sin caja ni filete: el estado es la pantalla, no un aviso pegado encima. Tres tamaños: `pantalla` (lo único que hay: ocupa el alto y va centrado), `bloque` (el contenido de una pestaña o una hoja) y `seccion` (una parte de una pantalla que sigue en pie). `Vacio` lo usa (`llena` = `pantalla`) y `Consulta` arma con él el error de carga (`ErrorDeCarga`): sin red → «Sin conexión» y Reintentar; cualquier otra falla → el título de la pantalla y Reintentar; token vencido → «Tu sesión venció» y Volver a entrar. En una pantalla el reintento es la acción principal (lima); en una sección va en contorno, porque la pantalla tiene la suya. `Aviso` queda para lo que pasa dentro de una pantalla en pie (un guardado que falló, un campo mal escrito), nunca para reemplazarla.

**Sesión vencida** — el proveedor de sesión (`web/src/datos/contexto.tsx`) mira todas las consultas y guardados: si la base contesta que el token no sirve (`esSesionVencida`, `web/src/datos/errores.ts`), intenta un refresco una vez (la compu dormida se pudo saltear el automático) y, si no alcanza, cierra la sesión. La puerta de sesión manda a Entrar, que abre directo el formulario con «Tu sesión venció» y después vuelve a la misma pantalla. Nunca se muestra un «no pudimos cargar» con un Reintentar que va a fallar igual.

**Carga sin saltos (17/11/2026).** Lo que se ve al recargar no se mueve: (1) cada tipografía propia tiene una de respaldo con sus medidas (Arial escalada con `size-adjust` y el ascenso y descenso de la fuente real; `public/css/tokens.css` para el portal y `web/src/estilos.css` para Semillero), así que el cambio de letra no reacomoda el texto; los pesos de la primera pantalla se precargan (`<link rel="preload">` en `public/portal.html`; en `web/` los inyecta `precargarFuentes` de `vite.config.ts` con las direcciones con hash). (2) Lo que llega después de pedir datos nace en su lugar con un esqueleto del mismo alto: la cinta del portal (`.cinta-esqueleto`, 49 px) y los chips de categoría de Semillero (`ReservaDeCategorias`, `min-h-11`, con la cantidad que se vio la última vez). (3) Los brillos de espera son finitos (4 o 5 pasadas) y sólo mueven `transform`: el portal sigue con sus tres `infinite`. (4) La entrada del hero espera a las tipografías (`.fuentes` en `<html>`, que pone `public/js/anim.js`; a los 1,2 s sigue igual). Verificación: observador de `layout-shift` en el navegador (portal en celular: de 0,085 a 0; en compu: de 0,009 a 0) y pruebas de texto (`tests/cargaSuavePortal.test.js`, `web/src/cargaSuave.test.ts`).
- **Fila de jugador (asistencia)**: se toca la fila entera y se pinta de `--club` (una capa con `opacity`, no se repinta la fila). Al ausente se le pregunta *Avisó / No avisó* y se le puede marcar *Lesión*. El número de camiseta es chico y de ancho fijo: el nombre manda, porque la camiseta cambia. Nunca lleva datos de coordinación (cuota al día, apto médico).
- **Aspecto**: sin cajas dentro de cajas, sin etiquetas técnicas y sin decorado; lo que identifica es el nombre, el rojo del club y el filete. Un solo color de marca.

## Checklist para una pantalla o función nueva

1. `npm run test:q` en verde: nada de colores literales, `var(--x)` inexistentes ni transiciones prohibidas.
2. Espacios, radios, tamaños de letra y sombras salen de tokens; ningún `px` nuevo salvo bordes de 1 px.
3. Si algo se mueve: sólo `transform`/`opacity`, con `--dur-*` y `--ease-*`, keyframes con `from` solo; y nada que pueda ser el LCP entra animado.
4. Con `prefers-reduced-motion: reduce` emulado, todo queda visible y en su estado final.
5. A 375 px no hay scroll horizontal y todo lo tocable mide al menos `--tap` (se agranda el área de toque, el ícono puede quedar chico; los bordes de los controles usan `--borde-control`); a 1280 px el contenido respeta `--max-ancho` y la navegación lateral. Única excepción: `.pant.ancha`, sólo para herramientas-lienzo (hoy, el editor de jugadas), no para formularios ni listas.
6. Texto secundario con el gris de su fondo (`--gris` sobre blanco, `--gris-cl` sobre papel, `--gris-osc` sobre oscuro): así llega a 4.5:1. Nada de color como única señal.
7. Números en `--ff-mono`; el dato principal, si hay uno, como `.cifra`.
8. Tres estados resueltos: cargando (`<div class="p" role="status">Cargando…</div>` en `.pad`, un solo carácter `…` y anunciado), error (`avisoDeError`), y vacío con un texto que diga qué falta y qué hacer. Un `NULL` se muestra como `.sin`/"—", nunca como 0.
9. Textos en español rioplatense con voseo ("Revisá", "Tocá"); el texto de error de red sale de `ui/errores.js`, no se reescribe.
10. Marcado con `html\`...\``, reusando las clases de Componentes antes de inventar otra.
11. Ningún borrado de datos cargados por la persona ocurre de un toque (`confirmarEnHoja`), y un error de guardado se anuncia con `avisoInline`/`mostrarAviso` (`role="alert"`), no con un toast que se va.
12. ¿Necesita una pista? Sólo si no se entiende sin ella (ver *Guía de primer uso y pistas*).
13. Colores por **rol** (`--texto`, `--texto-2`, `--sup`, `--borde`...), no de paleta, y probada en los dos temas: `TEMA=oscuro node scripts/verificacion-visual/herramienta.mjs contraste` (ver *Tema claro y oscuro*).

## Rendimiento

Presupuesto de la rama: ninguna regresión contra la medición previa, con tolerancia de ±5 % en LCP y TBT, CLS igual o menor, y cero frames nuevos de más de 50 ms atribuibles a animaciones en el recorrido con CPU 4x a 375 px. Se mide con Lighthouse mobile sobre la landing (mediana de 3 corridas), el peso de CSS y fuentes, y el recorrido con `long-animation-frame`. El procedimiento, los comandos y los resultados están en [`docs/decisiones/identidad-visual.md`](docs/decisiones/identidad-visual.md); un cambio visual grande (una fuente, un efecto en la landing, una animación nueva) se mide igual antes de mergear.

## Deuda y decisiones abiertas

- **El jugador que entra con su cuenta no trae `club.apodos`** (`main.js`, camino del jugador): la etiqueta "Metodología" cae en `club.nombre`. Es aceptable porque las guías son para los profes; si llegan a la vista del jugador hay que traerlos.
- **IBM Plex Mono se pide en 500 y 600, pero ningún CSS declara 500.** Los textos mono sin peso explícito (400) caen en el archivo 500. Pedir 400 en lugar de 500 los aliviaría: es decisión de diseño, no de rendimiento.
- **El color del club desde la base** (`clubes.color_primario`, `check` de hex, función pura que valide el contraste y elija `--sobre-club`): lleva migración y RLS, queda para otro spec. Hoy ningún JS sobrescribe `--club`: todos los clubes se ven rojos.
- **`.tarj.acento` no existe.** El spec la definía como variante con filete; el filete sólo está en `.al` (aviso) y `.ben` (landing). Si una pantalla necesita una tarjeta con acento que no sea un aviso, hay que crearla.
- **`.var.sube` usa `--primario`**, no `--sube`: contradice el principio de que los semánticos no dependen del club (con un club verde se confundiría). Lo mismo, en nombre, `.tag.rojo`.
- **`.chip.primario` no existe**, aunque el spec la listaba entre las variantes de `.chip`.
- **`px` sueltos en espaciado y radios**: el reemplazo de T3 fue parcial. Quedan, entre otros, gaps de `6px`/`10px`/`14px`, márgenes de `18px` y radios de `7px`/`8px`/`10px`/`20px` en `componentes.css` (barras, metas, zonas, `.chip-tema`). No hay test que lo impida.
- **Tokens que el spec prometía y no están**: `--sp-10` y `--sp-12` (la landing usa `--sp-8` como máximo) y `--primario-brillo` del plan (el resplandor terminó usando `var(--club)` con `opacity`).
- **Valores que difieren del spec**: `--r-s` es `0.3125rem` (el spec decía .375 rem); `--primario-osc` y `--primario-tenue` se mezclan en `srgb` y sólo `--primario-cl` en `oklab` (el spec decía todo en oklab); la hoja usa `1rem` de radio y el `h1` del hero un `clamp` propio, fuera de la escala.
- **Las pantallas que muestran la cifra y la meta (`hoy.js`) todavía escriben HTML con `escaparHtml` a mano**: los fragmentos de este documento son el estilo al que migrar, no copia literal de esa pantalla.
- **No hay componente de estado vacío ni de carga**: cada pantalla usa `.p` con su texto, y `.vacio` sólo existe dentro de `.fuente`.

## Botones y títulos (segunda vuelta de la identidad)

- **Botón principal `.btn`**: rojo del club, letras blancas, casi recto (`--r-btn`), mayúsculas con `letter-spacing:.14em`. **Secundario `.btn.sec`**: negro macizo con letras blancas; con mouse pasa a rojo. Los dos suben 2 px y muestran el brillo del club en el `::after` al pasar el mouse. Sobre fondo oscuro (`.publico`) el secundario sigue siendo contorno.
- **Títulos**: `.h2` grande, en `--tinta` y con barra roja debajo; `.eyebrow` en `--fs-190`, `--tinta`, negrita. `--gris-osc` es para fondo oscuro: no usarlo sobre papel.
- **Acción de un bloque**: `.seccion-cab` pone el botón (`.btn.chico`) a la derecha del título del bloque que afecta (ej. "Cargar partido" en DATOS), en vez de una barra fija abajo.

---

# Sistema de la app nueva (`web/`)

Desde el 08/11/2026 la app en React (`web/`, publicada en `/nueva`) tiene su propia paleta: la pidió Tomás porque con
solo rojo, negro y blanco la app se veía plana y genérica. Punto de partida: el prototipo de Manus y tres paletas de
«2 colores tranquilos y 1 fuerte» (spec: `docs/superpowers/specs/2026-11-08-rediseno-y-mudanza-design.md`). La app
vieja (`public/css/`) sigue con lo de arriba hasta que se mude. Los valores viven solo en `web/src/estilos.css`;
`web/src/estilos.test.ts` compara esa hoja con esta tabla y `web/src/contraste.test.ts` mide cada par texto/fondo
(4,5:1) y cada borde de lo que se toca (3:1) en los dos temas.

**Criterio (Tomás):** llamar la atención con pocas cosas. Un solo momento destacado por pantalla; los detalles que
hacen la diferencia son chicos: un botón con una interacción, cómo aparecen las cosas, cómo se ven los textos, una
textura. Nada de scroll infinito ni de animaciones por todos lados.

| Token web | Claro | Oscuro | Rol |
|---|---|---|---|
| `--fondo` | `#F5F0E6` | `#121011` | Crema / negro cálido: fondo de la app |
| `--sup` | `#FCFAF5` | `#1C191A` | Hueso: tarjetas y paneles |
| `--sup-2` | `#EDE5D6` | `#282324` | Arena: lo hundido dentro de una tarjeta, chips |
| `--linea` | `#E2D8C6` | `#3A3334` | Separadores |
| `--tinta` | `#241A17` | `#F3EAE0` | Texto principal |
| `--gris` | `#6B5D52` | `#B5AAA4` | Texto secundario (marrón, no gris frío) |
| `--borde-control` | `#8C7B6B` | `#85787A` | Borde de lo que se toca |
| `--club` | `#D9122E` | `#D9122E` | Rojo vivo: escudo y acentos grandes |
| `--club-texto` | `#A80519` | `#EE7C80` | Rojo profundo: texto y bordes rojos chicos |
| `--club-cl` | `#F8E1DC` | `#3F1418` | Fondo suave de una opción elegida |
| `--cereza` | `#6D0317` | `#6D0317` | Piezas fuertes secundarias |
| `--negro` | `#161213` | `#0A0809` | El negro del club: menú y pieza fuerte de la pantalla (entrenamiento de hoy). Rojo y negro son la identidad: nada de bordó ni marrón |
| `--tomate` | `#E13A26` | `#E13A26` | Gráficos y etiquetas |
| `--quemado` | `#C2410C` | `#C2410C` | Gráficos y etiquetas |
| `--caramelo` | `#B5713A` | `#B5713A` | Gráficos y etiquetas |
| `--cuero` | `#7A4B32` | `#7A4B32` | Gráficos y etiquetas |
| `--ambar` | `#F2B33D` | `#F2B33D` | Dato destacado: récord, mejor marca, objetivo cumplido |
| `--sol` | `#FEED65` | `#FEED65` | Dato destacado sobre fondo oscuro |
| `--lima` | `#CDF73D` | `#CDF73D` | **Solo** la acción principal de la pantalla, con letra `--sobre-lima` (`#161213`). Nunca texto suelto ni el mapa de calor |
| `--sube` / `--sube-fondo` | `#126B45` / `#E6EFE2` | `#7BCB98` / `#1C2B21` | Mejoró |
| `--baja` / `--baja-fondo` | `#8A5409` / `#F7EAD5` | `#E0A94F` / `#33230F` | A reforzar |

Letras: Barlow Condensed para títulos y cifras grandes, DM Sans para el texto (reemplaza a Inter en `web/`; sus archivos están en `web/src/fuentes/`, fuera de `public/fonts` para que el service worker de `/app` no los guarde), IBM Plex
Mono para tablas de números. Las reglas duras de movimiento y velocidad de arriba valen igual para `web/`.

## Portal del jugador (`/jugador/*`)

Estética deportiva (carta tipo EA FC / NBA 2K), mobile-first, en claro y oscuro. Vive en `web/src/estilos.css` como `.portal-jugador` (lo pone `MarcoJugador`): redefine los mismos roles de la tabla de arriba, así que las piezas existentes la heredan y el resto de la app no cambia. En claro es **crema cálida** (decidido el 01/12: el gris frío con blanco puro se veía estéril); sin grano.

- Oscuro: fondo `#121212`, tarjeta `#1A1A1A`, hundido `#1E1E1E`, línea `#2E2E2E` (≈ `white/10`), texto `#F5F5F5`, secundario `#A3A3A3`, rojo de texto `#FF5A63`.
- Claro: fondo crema arena `#F4EFE6`, tarjeta y menú marfil `#FBF8F3` (nunca blanco puro) con sombra cálida suave (`0 2px 8px rgba(45,35,20,.05)`), hundido y controles inactivos `#EAE2D3`, línea `#E2D9C8`, texto `#1C1917`, secundario `#57534E`, borde de control `#78716C`, rojo de texto `#C4050F`.
- **Rachas** (decidido el 01/12: nadie, y menos los más chicos, practica básquet todos los días, y no es de vago): el **fuego** (`Fueguito`, SVG propio de tres capas con chispas) es sólo de los **entrenamientos seguidos sin faltar** y se prende desde 3 (`RACHA_EN_FUEGO`); crece a los 5 y a los 10. La racha de la **rutina** cuenta **semanas** (`rachaSemanal` de `src/data/constancia.js`): alcanza con una rutina por semana, la semana en curso suma pero no corta, y sólo una semana entera en blanco la corta. No se muestra racha diaria de rutina ni mensajes de reproche.
- **El fuego es la única animación en loop** del portal (excepción a la regla 4 de movimiento, pedida por Tomás): sólo `transform`/`opacity`, y con `prefers-reduced-motion` queda quieto.
- **Sin emojis** en el portal del jugador: si hace falta un símbolo, ícono de `lucide-react`. `src/sinEmojis.test.ts` lo vigila.
- Inicio en compu (`lg`): dos columnas (lo que sigue y Tu Carrera arriba; Tu Semana y Tu Asistencia abajo); el marco sigue en `max-w-5xl`.
- Acento en los dos: `--club` `#E30613` (botón rojo apretado `--club-osc` `#B80010`, fondo suave `--club-cl` `#FDE8EA` / `#3A1014`).
- Reflectores de «Tu Carrera» (`vitrina/reflectores.ts`, estilos `.vt-luz-*` en `vitrina.css`): luz por tier Bronce `#CD7F32`, Plata `#B4C4D8`, Oro `#FFD700`, Élite (Club y Leyenda) rojo `#E30613` con dorado. Nivel I = un haz suave, II = dos cruzados, III = dos intensos con halo y pulso (sólo `transform`/`opacity`, apagado con movimiento reducido). Más fuerte en oscuro (`--luz-tema`), sobrio en claro. Son decorado, no texto: no entran en `contraste.test.ts`.
- Acabado de la carta viva (`CartaDeJugador` con `vivo`, sólo la carta principal de «Tu Carrera»; `.vt-acabado-*` en `vitrina.css`): se inclina con `react-parallax-tilt` (sin giroscopio; con el dedo, sólo apoyado sobre la carta y con `touch-action: pan-y`) y cada calidad tiene su material, debajo del HUD. **Excepciones de bucle** (como el pulso de los reflectores): el barrido de Plata (cruza una vez cada 6 s), el borde cónico de Leyenda (gira en 8 s) y el pulso del borde de un mérito como «Mano Caliente» (`.vt-merito-borde`, 2,4 s, sólo `opacity`). Condiciones: sólo `transform` u `opacity`, sólo con `vivo`, se pausan fuera de pantalla y con la pestaña oculta (`usePausaFueraDePantalla`), y con movimiento reducido no hay tilt ni bucles: el material queda quieto. Sin `vivo` (miniaturas, Inicio, lienzo) no hay listeners ni animaciones.
- Giro de la carta (`CartaDeJugador` con `dorso`; `.vt-giro`/`.vt-cara` en `vitrina.css`): 180° en Y con `--dur-vuelta` (560 ms, sólo `transform`) y `backface-visibility`; la cara que no se ve es `inert`. Lo dispara el botón «Dar vuelta» (`aria-pressed`, el camino del teclado) o tocar la carta viva. Con movimiento reducido no gira: las caras se funden con `opacity` en `--dur-2`.
- **La vitrina en conjunto** (cierre del plan de gamificación visual, 04/12): los únicos bucles permitidos son el pulso de los reflectores de nivel III y, en la carta, el barrido de Plata, el borde de Leyenda y el pulso de un mérito; todos animan sólo `transform`/`opacity` y con movimiento reducido no corren, y los de la carta existen sólo con `vivo` y se pausan fuera de pantalla y con la pestaña oculta. Nada más da vueltas solo: el sobre y la ruleta se mueven una vez, cuando el jugador los toca. El **sobre de subida** (`SobreDeSubida`) se abre una sola vez por corte real de OVR: arrastrar la tira menos del 70 % la devuelve, pasarlo rasga, y «Abrir» siempre está (es el único camino con movimiento reducido); el OVR cuenta de A a B y recién ahí sale el confetti. La **ruleta semanal** (`RuletaSemanal`, SVG de 8 gajos) frena en el gajo que decidió la base, nunca en uno elegido por el cliente, y sin estética de casino (sin luces que titilan ni sonido); el gajo ganador se marca con un borde dorado, una vez. Todo lo que se anima desde JS (giro, sobre, ruleta, editor de escenario) lee `useMovimientoReducido()`, que junta el `MotionConfig` y el `prefers-reduced-motion` del sistema: con él no hay tilt, ni giro, ni conteo, ni confetti; el resultado aparece quieto. `canvas-confetti` se baja con `import()` sólo al festejar. Las librerías y archivos de terceros se acreditan en `vitrina/creditos.ts` (pantalla «Créditos», al pie de Recursos del jugador); nada de código ni texturas de `pokemon-cards-css` (GPL).
- **Sticker holo** (`ImagenDeSticker` con `holo`, `.sticker-holo` en `vitrina.css`, E10 de la economía, 05/12): sobre el mismo webp, dos capas con la imagen como máscara: un prisma cónico (multiply, tiñe también el borde blanco) que gira en 7 s y una franja de luz (screen) que cruza cada 3,6 s. Otra excepción de bucle: sólo `transform`, y con movimiento reducido el foil queda quieto. En el cajón, el holo lleva el ícono `Sparkles` (nunca un emoji) y al pegarlo se elige la versión normal o la holo.
- `contraste.test.ts` mide estos pares (4,5:1 texto, 3:1 borde de control) en los dos temas.
