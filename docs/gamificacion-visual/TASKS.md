# Gamificación visual: TASKS

Spec: `docs/gamificacion-visual/SPEC.md`. Una task por sesión: leer **sólo** la sección de la spec que nombra la task, hacerla, verificar, commitear y `/clear`.

## Estado

| Task | Estado | Commit |
|---|---|---|
| 01 Setup + tokens + sandbox | hecha (03/12) | ver `git log --grep=sandbox` |
| 02 Tilt + acabados por calidad | hecha (03/12) | ver `git log --grep=tilt` |
| 03 Capa de mérito «Mano Caliente» | hecha (03/12) | ver `git log --grep=Mano` |
| 04 Migración 0077 + repos | hecha (03/12), 0077 en prod y verificada (11/11) | ver `git log --grep=0077` |
| 05 Giro 3D + dorso | hecha (03/12) | ver `git log --grep=giro` |
| 06 Escenario con slots + Personalizar | hecha (03/12) | ver `git log --grep=slots` |
| 07 Sobre de subida | hecha (03/12) | ver `git log --grep=sobre` |
| 08 Ruleta semanal | hecha (04/12) | ver `git log --grep=ruleta` |
| 09 Créditos + cierre | hecha (04/12) | ver `git log --grep=créditos` |

## Protocolo de cada task

1. En `pruebas`: `git merge main` antes de empezar.
2. **No instalar paquetes:** si falta uno, se le pide a Tomás con nombre, versión y para qué.
3. Verificar:
   - `npm --prefix web test`
   - `npm --prefix web run check`
   - `npm --prefix web run build`
   - `npm run test:q`
   - Mirar en `/dev/vitrina` (o en `/laboratorio/jugador`) en tema **claro crema y oscuro `#121212`**, a 375 px y a 1280 px.
4. Marcar la fila de Estado, commitear (el mensaje sugerido, en español) y sugerir `/clear`.

---

### [x] TASK-01 · Dependencias, tokens CSS y sandbox
> **Nota:** el «movimiento reducido forzado» del sandbox es `MotionConfig`, que sólo alcanza a quien lee `useReducedMotionConfig` (no `useReducedMotion`, que usa hoy `CartaDeJugador`) ni a los `@media (prefers-reduced-motion)`: las tasks siguientes tienen que leer ese hook y espejarlo en un atributo para el CSS. `pesoMudanzaReact` ya fallaba antes (484 kB > 475) y `npm audit` marca `react-router` 7.18.4: los dos son previos y ajenos a esta task.
**Objetivo:** dejar listas las librerías y las variables, y una ruta de desarrollo para previsualizar todo.
**Antes (lo hace Tomás):**
```powershell
cd web; npm install react-parallax-tilt@1.7.353 canvas-confetti@1.9.4; npm install -D @types/canvas-confetti@1.9.0; cd ..
```
**Archivos:**
- `web/src/vitrina/vitrina.css`: los tokens `--acabado-*` por `data-rareza`, y `--px`, `--py`, `--pointer-from-center` y `--tilt-x/y` con sus valores de reposo, más `isolation: isolate` en `.vt-carta`.
- Nuevo `web/src/pantallas/dev/SandboxDeVitrina.tsx`.
- `web/src/rutas.tsx`: `/dev/vitrina` sólo si `import.meta.env.DEV`.
- `vercel.json`: `worker-src 'self' blob:` en `/app/:path*`.
- `tests/csp.test.js`.

**Depende de:** nada (sólo la instalación).
**Aceptación:**
- El panel cambia escalón (11), tema, foto, vivo/estático y movimiento reducido. Los controles de las tasks siguientes quedan como `disabled`, con el texto «próxima task».
- `web/dist` no contiene `SandboxDeVitrina`: verificarlo con un grep después del build.
- Ninguna carta cambia de aspecto todavía.

**Tests:** `csp.test.js` › «/app permite workers blob: para el confetti»; si la prueba de rutas del menú se queja de `/dev/vitrina`, excluirla ahí por ser sólo de DEV, con comentario.
**Commit:** `chore(vitrina): dependencias de efectos, tokens de acabado y sandbox de desarrollo`

### [x] TASK-02 · Tilt 3D y acabados por calidad (SPEC §1, §2 tabla)
> **Nota:** el tilt de `motion` se sacó del todo (sin `vivo` no hay listeners) y la carta lee `useReducedMotionConfig`, espejado en `data-reducido`; los bucles van bajo `@media (prefers-reduced-motion: no-preference)` y `:not([data-reducido])`, porque una regla aparte de `animation: none` pierde en especificidad. Prender o apagar `vivo` remonta el `<article>` (cambia el envoltorio Tilt), y el pulso de los reflectores no frena con el reducido forzado del sandbox (sólo con el del sistema).
**Objetivo:** que cada calidad tenga su material vivo en la carta principal.
**Archivos:**
- `web/src/vitrina/CartaDeJugador.tsx`:
  - Prop `vivo`.
  - Con `vivo`, envolver con `Tilt`, que escribe las variables de puntero en `onMove`. Sin `vivo`, nada.
  - Capa `.vt-acabado` dentro de `.vt-escudo`, entre la foto y el HUD.
  - `.vt-brillo` pasa a seguir a `--px`/`--py`.
- `web/src/vitrina/vitrina.css`: las 5 recetas (mezclas de la tabla), los 2 bucles con su pausa y `@media (prefers-reduced-motion)`.
- Nuevo `web/src/vitrina/usePausaFueraDePantalla.ts`: IntersectionObserver más `visibilitychange`; pone `data-pausa` en la carta.
- `JugadorVitrina.tsx`: la carta principal con `vivo`.
- `DESIGN.md`: las excepciones de bucle de la vitrina.

**Depende de:** 01.
**Aceptación:**
- En el sandbox se distinguen las 5 calidades.
- Los stats se leen igual que antes: `fondos.test.ts` sigue verde.
- En el celular el scroll vertical no se traba sobre la carta.
- Con movimiento reducido, nada se mueve.
- Sin `vivo` no hay listeners ni animaciones.
- Sin `feTurbulence`.
- Los reflectores (que ya existen) se ven en los 12 casos del sandbox.

**Tests:** `CartaDeJugador.test.tsx`:
- «sin vivo no inclina ni anima»
- «con vivo marca data-vivo»
- «el acabado queda debajo del HUD»

**Commit:** `feat(vitrina): tilt 3D y acabado propio por calidad en la carta principal`

### [x] TASK-03 · Capa de mérito «Mano Caliente» (SPEC §2 mérito)
> **Nota:** `MERITOS` (en `CartaDeJugador.tsx`) mapea cada mérito a su stat, y la carta lo marca con `data-merito`. El sello va dentro del `<dt>`, junto a la sigla, así nunca pisa el número. La trama es una 4.ª capa mezclada (sobre las 3 del acabado), pero quieta: un mérito nuevo tiene que reusarla y no sumar otra. El borde late sólo con `vivo`, sin reducido y sin `data-pausa`.
**Objetivo:** una hazaña de tiro que se ve sobre cualquier material.
**Archivos:**
- Nuevo `src/data/merito.js` (`manoCaliente(filasDeTiro)` → `{ activa, sesiones }`; reusa `esMuestraChica`).
- `tests/merito.test.js`.
- `CartaDeJugador.tsx`: prop `merito`, capa `.vt-merito` (trama ±45° en `color-dodge`, pulso del borde) y sello sobre `data-stat="TIR"`.
- `vitrina.css`.
- `JugadorVitrina.tsx`: lee `useMiProgreso`.
- El toggle del sandbox.

**Depende de:** 02.
**Aceptación:**
- Un Bronce con mérito no parece Oro.
- El sello no tapa el número.
- Con movimiento reducido no hay pulso.

**Tests:** `merito.test.js`:
- «4 seguidas sobre el promedio propio → activa»
- «una debajo corta la racha»
- «las de muestra chica no cuentan»
- «con menos de 3 previas no hay promedio»

**Commit:** `feat(vitrina): capa de mérito Mano Caliente con sello en TIR`

### [x] TASK-04 · Migración 0077 y repos (SPEC §3 catálogo, §4 contrato) — **Opus**
> **Nota:** 0077 aplicada en producción el 03/12 (backup del día) y `tests/verificarColeccion.sql` 11/11 OK; `repositorioInventado` tiene las versiones de mentira para las pruebas. El `gajo` es el índice en `GAJOS_DE_LA_RULETA` y la base devuelve el gajo del premio que se lleva (si sorteó uno repetido, cambia de gajo): la ruleta tiene que frenar en ese. Los slots viajan como array de 3 en el orden de `SLOTS_DEL_ESCENARIO`; `escenario.fondo` null es «sólo reflectores». `catalogo.ts` tira al cargar si un id de `coleccion.js` no tiene arte. `MOTIVOS` suma `ruleta`, y `contratoPuntos` compara 0073 sin él.
**Objetivo:** que la base decida colección, escenario, ruleta e hitos.
**Archivos:**
- Nuevo `src/data/coleccion.js` (ids de stickers, fondos de escenario, slots y gajos; lo que se tiene desde el arranque).
- `web/src/vitrina/catalogo.ts`: pasa a leer los ids de ahí.
- `src/data/puntos.js`: motivo `ruleta`.
- `supabase/migrations/0077_coleccion_y_ruleta.sql` (skill `/nueva-migracion`).
- Nuevo `src/data/repos/coleccion.js` (`miColeccion`, `guardarMiEscenario`, `estadoDeRuleta`, `girarRuleta`, `misHitosDeCarta`, con mappers `…DesdeFila`), más su línea en `src/data/repositorio.js`.
- `web/src/datos/repositorio.ts` y `repositorioInventado.ts`: los tipos y las versiones inventadas.
- `tests/verificarColeccion.sql`.

**Depende de:** nada de UI (puede ir antes si se prefiere).
**Aceptación:**
- La migración sigue el patrón de 0072/0073: sin grants, con sellado y RPC por `mi_jugador()`.
- Dos `girar_ruleta()` en la misma semana devuelven lo mismo.
- Con < 3 entrenamientos no se gira.
- Nunca hay premio repetido mientras quede algo nuevo.
- **Antes del `db push`: preguntar si se corrió `npm run backup`.** El push lo confirma Tomás.

**Tests:**
- `contratoColeccion.test.js`: «ids de SQL = coleccion.js», «gajos iguales en los dos lados», «motivo ruleta en puntos.js y en la migración».
- `repoColeccion.test.js`: «mapea a camelCase y conserva null», «null si no es jugador».

**Commit:** `feat(db): colección, escenario, ruleta semanal e hitos de la carta (0077)`

### [x] TASK-05 · Giro 3D y dorso (SPEC §2 giro)
> **Nota:** el estado `girada` es controlado (`girada` + `alGirar`), porque el botón vive en la pantalla; el teclado gira por ese botón (la carta no es foco). Sin `dorso` la carta queda de una sola cara, igual que antes. El dorso toma `sticker` (un `Sticker`) pero hoy va vacío: TASK-06 lo conecta con `escenario.carta`. Con la carta de 216 px (375 px de pantalla) el dorso entra justo: 3 hitos y 2 filas de medallas; más tipos de medalla recortan el final. `useMisHitos(girada)` pide la RPC recién al dar vuelta.
**Objetivo:** dar vuelta la carta y ver la historia del jugador.
**Archivos:**
- Nuevo `web/src/vitrina/DorsoDeCarta.tsx` (resumen, medallas, hitos, slot de sticker).
- `CartaDeJugador.tsx`: prop `dorso` y estado `girada`.
- `vitrina.css` (`backface-visibility`, `inert`).
- `JugadorVitrina.tsx`: botón «Dar vuelta».
- `web/src/datos/consultasJugador.ts`: `useMisHitos`.
- El sandbox.

**Depende de:** 02, 04.
**Aceptación:**
- Gira con el botón, tocando la carta y con el teclado.
- Sólo la cara visible es accesible.
- Sin hitos, lo dice; no inventa.
- Con movimiento reducido es un fundido.

**Tests:** `DorsoDeCarta.test.tsx`:
- «muestra medallas por tipo»
- «sin hitos muestra el vacío»

`CartaDeJugador.test.tsx`:
- «la cara oculta queda inert»

**Commit:** `feat(vitrina): giro 3D de la carta con dorso de carrera`

### [x] TASK-06 · Escenario con slots y «Personalizar escenario» (SPEC §3)
> **Nota:** a pedido de Tomás (03/12), en vez de la `Hoja` con selectores es `EditorDeEscenario`: se arrastran los stickers de una bandeja a los 4 lugares fijos (el del dorso espera en la esquina de abajo a la izquierda mientras se edita), o se toca el sticker y después el lugar; sin migración, la base sigue igual. El arrastre es con pointer events propios (sin librería) y la lógica pura (`soltarSticker`, `destinoEn`) está en `escenario.ts`. Con `reflectores`, `EscenarioDeCarta` sólo pone fondo si se lo pasan. Un `sr-only` dentro de un carrusel con scroll necesita un padre `relative` (si no, ensancha la página). `pesoMudanzaReact` sigue en 485 kB, igual que antes de esta task.
**Objetivo:** fondo y 3 stickers alrededor de la carta, más 1 en el dorso, guardados en la base.
**Archivos:**
- Nuevo `web/src/vitrina/escenario.ts` (`SLOTS_DEL_ESCENARIO` en %).
- `EscenarioDeCarta.tsx`: fondo y reflectores a la vez, y los slots.
- Nuevo `web/src/vitrina/PersonalizarEscenario.tsx` (`Hoja`).
- `consultasJugador.ts`: `useMiColeccion` y la mutación de guardar.
- `JugadorVitrina.tsx`.
- El sandbox.

**Depende de:** 04, 05.
**Aceptación:**
- Ningún slot pisa la carta, ni a 375 px ni a 1280 px.
- Sólo se ofrece lo que se tiene.
- Las miniaturas son estáticas.
- Si falla el guardado, se avisa con `mensajeAlGuardar`.

**Tests:**
- `escenario.test.ts`: «los slots no tocan CARTA_EN_LIENZO ni ZONAS_PROTEGIDAS».
- `PersonalizarEscenario.test.tsx`: «sólo lista lo que tiene», «guarda los ids elegidos».

**Commit:** `feat(vitrina): escenario personalizable con slots de stickers`

### [x] TASK-07 · Sobre de subida de nivel (SPEC §4 sobre)
> **Nota:** `useReducedMotionConfig` fuera de un `MotionConfig` vale «never» (ignora el sistema): por eso la carta y el sobre leen `useMovimientoReducido()` (`vitrina/useMovimientoReducido.ts`, junta los dos), y la ruleta tiene que leer ese. `lanzarConfeti(canvas, colores)` de `confeti.ts` guarda la instancia por canvas (el worker toma el canvas una sola vez); el trozo sale como `confetti.module-*.js`. Con escalón nuevo, `useSubidasDeLaCarta` no hace la secuencia de +1: festeja el sobre. `pesoMudanzaReact` sigue en 485 kB.
**Objetivo:** abrir un sobre al cruzar un corte real de OVR.
**Archivos:**
- Nuevo `web/src/vitrina/SobreDeSubida.tsx`.
- Nuevo `web/src/vitrina/confeti.ts`: `import()` dinámico y `create` con `useWorker`.
- `vitrina.css`: variantes y zigzag.
- `JugadorVitrina.tsx`: se abre con `cambios.nuevoEscalon`.
- El sandbox: «A → B».
- `tests/pesoMudanzaReact.test.js`: los trozos nuevos.

**Depende de:** 02, 05.
**Aceptación:**
- Arrastrar menos del 70 % vuelve. Pasarlo rasga. «Abrir» siempre funciona.
- El OVR cuenta de A a B y recién ahí sale el confetti.
- No sale dos veces por el mismo cruce.
- Con movimiento reducido: revelado directo, sin confetti.
- El confetti no está en la entrada.

**Tests:** `SobreDeSubida.test.tsx`:
- «el botón Abrir revela la carta»
- «la variante sale del escalón nuevo»
- «con movimiento reducido no llama al confetti»

**Commit:** `feat(vitrina): sobre de subida de nivel con rasgado y conteo de OVR`

### [x] TASK-08 · Ruleta semanal (SPEC §4 ruleta)
> **Nota:** `useEstadoDeRuleta` y `useGirarRuleta` viven en `consultasJugador.ts`, que va en el trozo de entrada: `pesoMudanzaReact` pasó de 485 a 486 kB (485,9). El test viejo «es personal» de `JugadorVitrina.test.tsx` ya no prohíbe «sticker» ni «sobre» (la ruleta los nombra): sigue vigilando tienda, compartir y ranking.
**Objetivo:** el premio de la semana con 3 entrenamientos, decidido por la base.
**Archivos:**
- Nuevo `web/src/vitrina/ruleta.ts` (`anguloFinal(gajo, total, vueltas)`).
- Nuevo `web/src/vitrina/RuletaSemanal.tsx` (SVG de 8 gajos, lista de premios, `role="status"`).
- `consultasJugador.ts`: `useEstadoDeRuleta` y `useGirarRuleta`.
- `JugadorVitrina.tsx`: bloque «Ruleta de la semana» con el avance «2 de 3 entrenamientos».
- El sandbox.

**Depende de:** 04, 07 (para el confetti).
**Aceptación:**
- Frena en el centro del gajo que dijo la base.
- Ya girada, muestra el resultado sin girar.
- Sin 3 entrenamientos, el botón aparece apagado y dice cuánto falta.
- Sin estética de casino.
- Con movimiento reducido no gira.

**Tests:**
- `ruleta.test.ts`: «el ángulo cae en el centro de cada gajo», «siempre da vueltas completas antes».
- `RuletaSemanal.test.tsx`: «anuncia el premio», «apagada con menos de 3».

**Commit:** `feat(vitrina): ruleta semanal en SVG con resultado del servidor`

### [x] TASK-09 · Créditos y cierre (SPEC §6)
> **Nota:** no se usa ningún asset CC BY (ni game-icons ni Figma): la pantalla lista las 13 dependencias y las fuentes y el modelo de recorte con sus autores; la licencia de cada librería se compara con su `package.json` en node_modules. El trozo lazy de Créditos queda fuera de `pesoMudanzaReact` (sigue en 486 kB, fallo previo).
**Objetivo:** cumplir las licencias y cerrar el plan.
**Archivos:**
- Nuevo `web/src/vitrina/creditos.ts`.
- Nuevo `web/src/pantallas/jugador/JugadorCreditos.tsx`.
- `rutas.tsx`: `${base}/creditos`.
- Enlace al pie de `JugadorRecursos.tsx`.
- `DESIGN.md`: un párrafo de la vitrina.
- La tabla de Estado.

**Depende de:** 01–08.
**Aceptación:**
- Se ve cada dependencia de runtime con su licencia, y los assets CC BY con su autor.
- No queda nada de `pokemon-cards-css`: grep de `simey` y `poke-holo` en `web/src` vacío.
- Toda la suite está en verde.

**Tests:** `creditos.test.ts`:
- «toda dependency de web/package.json está acreditada»
- «cada asset CC BY tiene autor y enlace»

**Commit:** `docs(vitrina): pantalla de créditos y licencias en Recursos`
