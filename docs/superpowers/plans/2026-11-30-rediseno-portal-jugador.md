# Rediseño del portal del jugador (estética deportiva, mobile-first)

Pedido de Tomás del 30/11. Todo en `web/` (React): `web/src/pantallas/jugador/*`, `web/src/vitrina/*`, `web/src/rutas.tsx`.
Rama `pruebas`. **Una task = un commit**, con `npm --prefix web test`, `npm --prefix web run check` y `npm --prefix web run build` en verde antes de commitear. No se pushea.

## Reglas para toda la sesión
- No tocar bindings de datos, hooks, consultas (`web/src/datos/*`), lógica de `vitrina/*.ts` puras (ovr, puntos, racha, rareza, sobre) ni llamadas al backend. Sólo presentación.
- Si un test existente busca un texto que se borra o renombra, se actualiza el test (no se borra la cobertura del comportamiento).
- Tokens nuevos de color van a `DESIGN.md` (sección "Portal del jugador") y a variables CSS; nada de hex sueltos repetidos en componentes. `web/src/contraste.test.ts` tiene que seguir pasando (agregar los pares nuevos texto/fondo).
- Paleta oscura: fondo `#121212`, tarjetas `#1A1A1A`/`#1E1E1E`, borde `white/10`, acento `#E30613`. Clara: fondo `#F5F6F8`, tarjetas `#FFFFFF` con `shadow-sm` y borde `zinc-200`, acentos rojo y negro. **Sin crema/beige** en el portal del jugador.
- UI en español rioplatense. Animaciones con `motion` o CSS, respetando `prefers-reduced-motion`.
- Paquetes: no instalar nada. Si falta algo, pedirlo.

## Tasks

### 1. Tokens y tema del portal
Archivos: `web/src/estilos.css` (o un css del marco), `DESIGN.md`, `web/src/contraste.test.ts`.
Aceptación: las pantallas bajo `/jugador/*` usan las paletas de arriba en claro y oscuro; el resto de la app no cambia.
Tests: pares de contraste nuevos en `contraste.test.ts`.

### 2. Navegación: barra inferior en mobile, sidebar en desktop
Archivos: `MarcoJugador.tsx` (+ su test en `Jugador.test.tsx`).
Aceptación: < 768px barra fija abajo con Inicio, Físico, Tu Carrera, Jugadas, Recursos (íconos lucide, activo en rojo, `safe-area-inset-bottom`), y `padding-bottom` del contenido para que no tape nada. ≥ 768px sidebar lateral con el tema y contenido centrado con ancho máximo. "Tu Carrera" apunta a la vista de la carta (decidir entre `/jugador/vitrina` y `/jugador/progreso` leyendo qué muestra cada una; si quedan las dos, la otra sale de la barra pero su ruta sigue viva).
Tests: "la barra muestra los cinco destinos y marca el activo".

### 3. Tu Carrera: renombre, header gamificado y limpieza de textos
Archivos: `JugadorVitrina.tsx`, `VitrinaDelJugador.tsx`, `FotoDeTuCarta.tsx`, `SubirFoto.tsx` (sólo presentación).
Aceptación: título "Tu Carrera" en UI y navegación; puntos (`X pts`) y racha (`🔥 X`) como badges arriba a la derecha; se borran los párrafos explicativos bajo cada stat y el bloque "Tu foto ya está en la carta…"; ayudas breves (≤ 10 palabras) detrás de un botón `?` accesible (popover al tocar, `aria-label`); foto: ícono de cámara si se puede cambiar, badge con la fecha si está bloqueada.
Tests: "muestra puntos y racha en el header", "la ayuda de una stat se abre con el ?".

### 4. Hero con reflectores por tier y subnivel
Archivos: `EscenarioDeCarta.tsx`, `vitrina.css`, `rareza.ts` sólo si hace falta leer el tier (no cambiar su lógica).
Aceptación: sin recuadro marrón; la carta flota al centro. Reflectores con gradientes cónicos/radiales + blur: color por tier (Bronce `#CD7F32`, Plata `#C0C0C0` azulado, Oro `#FFD700`, Élite rojo `#E30613` + dorado); nivel I = 1 haz suave, II = 2 haces cruzados + sombra, III = 2 haces intensos + halo + glow con pulso sutil (sólo `transform`/`opacity`, apagado con reduced-motion). Más dramático en oscuro, visible pero sobrio en claro. Debajo, barra compacta "Faltan N OVR para <siguiente>".
Tests: "el escenario elige color y cantidad de haces según tier y nivel" (función pura de mapeo, con test propio).

### 5. Grilla de stats, medalla del profe y feed de puntos
Archivos: `VitrinaDelJugador.tsx` / `JugadorVitrina.tsx`, `SubidaDeStat.tsx`.
Aceptación: 6 stats en `grid-cols-2` en mobile; en desktop la grilla al costado derecho de la carta (2 columnas de layout). Cada tarjeta: nombre, valor grande, barra gruesa, % al +1, `?`. Más de 60% → badge "¡Cerca!". El reconocimiento "Del profe" como tarjeta medalla; "Cómo ganaste puntos" como feed compacto de actividad.
Tests: "marca ¡Cerca! arriba de 60%", "el reconocimiento del profe se ve como medalla".

### 6. Inicio
Archivos: `JugadorInicio.tsx` (+ test).
Aceptación: tarjeta "Tu Carrera" con mini escudo del OVR en el color del tier, cuánto falta y flecha. "Tu Semana": "Hice mi rutina de hoy" como botón/toggle prominente sin el subtítulo largo; 7 días como pills que se encienden en rojo; racha con 🔥. "Tu Asistencia": filtros Últimos 10 / Mes / Año como segmented pills, barra y badge de mejor racha destacados.
Tests: los existentes de Inicio actualizados + "la tarjeta de Tu Carrera lleva al jugador a su carta".

### 7. Jugadas y contenedores: centrado y desbordes
Archivos: `JugadorJugadas.tsx`, `RepasoDeJugada.tsx`, `MarcoJugador.tsx`.
Aceptación: sin margen/padding heredado del sidebar en mobile, sin `<ul>` con padding por defecto, `min-w-0` en hijos flex/grid, `overflow-x-hidden` donde corresponde; pizarras/SVG/imágenes/videos `w-full max-w-full` con aspect ratio y centrados. Sin scroll horizontal a 360px.
Tests: "Jugadas no desborda" no es testeable en jsdom: verificar en navegador (task 8).

### 8. Verificación visual y ajustes
Levantar `web` en el panel de navegador, recorrer `/jugador/*` (con datos de prueba / laboratorio si no hay sesión) a 375px y 1280px, en claro y oscuro. Corregir contraste, desbordes y solapes que aparezcan. Capturas a `docs/prototipos/capturas/` sólo si sirven; nada con datos reales de menores.
Commit con los ajustes (si no hubo, no se commitea).

### 9. Laboratorio del jugador (sin sesión)
Archivos: `web/src/rutas.tsx`, `web/src/pantallas/jugador/laboratorio/*`, `prefijo.tsx` (+ `datos/repositorioInventado.ts`, sacado de `renderDePrueba.tsx`).
Aceptación: `/laboratorio/jugador/{inicio,fisico,vitrina,jugadas,recursos,progreso}` monta `MarcoJugador` con un repositorio inventado inyectado por el contexto de siempre (sin red ni Supabase; en producción nada cambia). La barra y los enlaces se quedan en `/laboratorio/jugador` (`PrefijoJugador`). Selector Tier/Nivel arriba a la derecha o `?tier=oro&nivel=3` (bronce, plata, oro, elite; nivel 1–3) para ver los 12 reflectores. Se baja sólo al abrirlo (import dinámico).
Tests: "el laboratorio del jugador monta Inicio sin sesión" y "la barra se queda dentro del laboratorio y el selector cambia el escalón".

## Estado
| Task | Commit |
|---|---|
| 1 | 3d967ac |
| 2 | 5736249 |
| 3 | 1e99564 |
| 4 | 2fbb29d |
| 5 | b4695d7 |
| 6 | 9d9a173 |
| 7 | 775c4a8 |
| 8 | repetida con el laboratorio (task 9): 6 pantallas a 360/375/1280 px, claro y oscuro, sin desbordes ni solapes; luz de reflectores subida en claro (ver commit) |
| 9 | 6f45902 |
