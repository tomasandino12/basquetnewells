# Economía de la Vitrina: tasks

Spec: `ECONOMIA-SPEC.md`. Una task por commit, en `pruebas`. Antes de cada una: leer esta tabla y `git log`.
Migraciones con Opus; el resto, Sonnet. Ninguna migración se aplica sin `npm run backup` y el sí de Tomás.

## Estado

| # | Task | Estado |
|---|---|---|
| E1 | Lógica pura `src/data/economia.js` | [x] 88837d7 |
| E2 | Migración 0080 (catálogo, colección, sobres, compras, buffs, puntos) | [x] f96a952, en prod 05/12 |
| E3 | Migración 0081 (ruleta v2, tienda) | [x] ecec981, en prod 05/12 (verificarTienda 10/10) |
| E4 | Repo `src/data/repos/economia.js` + fachada | [x] ec40929 |
| E5 | Calidad «Rojinegro» (texto visible) | [x] 69bc298 |
| E6 | `assetUrl` + `ImagenConFallback` + scrollbars | [x] 02381e8 |
| E7 | Componente `SobreConPremios` (apertura sobre imagen real) | [x] 767b313 |
| E8 | Pantalla Tienda + nav | [x] 0782d44 (+ e68fcee, sale TiendaDelVestuario) |
| E9 | Ruleta v2 en Inicio | [x] 1b1a781 |
| E10 | Stickers NBA + variante holo | [x] adcc573, 0082 en prod 05/12 (4 verificaciones OK). recortes rehechos en 9d3cf7d (warriors-festejo al límite de resolución) |
| E11 | Tu Carrera: workspace de personalización + títulos + celebración de subida | [x] 73c4569 |
| E12 | Protector de racha aplicado a la racha | [x] f530e88, 0083 en prod 05/12 (verificarProtector 8/8) |

Notas de E2: no hubo base local (Docker apagado), así que la 0080 no se ejecutó nunca: el primer chequeo real es
`verificarEconomia.sql` después del push. `verificarCuentaDePrueba.sql` ya espera 8 escenarios. Los sobres por hito
no tienen caso SQL (necesitan semanas de carta): probarlos a mano.

## E1 — Lógica pura
- Archivos: `src/data/economia.js`, `tests/economia.test.js`.
- Contiene: `CALIDADES_DE_SOBRE`, `PROBABILIDADES` (tabla de la spec), `probabilidadesConSuerte`, `sortearRareza(p, rng)`,
  `COMPENSACION_POR_RAREZA`, `PRECIOS`, `MAX_PROTECTORES`, `GAJOS_V2`, `ERRORES_DE_ECONOMIA`, `cierreDeSemana(hoy)`.
- Acepta: cada fila suma 100; con suerte épico+legendario se duplican y la fila sigue sumando 100; `sortearRareza`
  respeta los cortes con rng inyectado.
- Tests: `probabilidades suman 100`, `suerte duplica épico y legendario`, `sortearRareza corta en los bordes`,
  `cierreDeSemana da el próximo lunes`.

## E2 — Migración 0080 (Opus)
- Archivos: `supabase/migrations/0080_economia_coleccion.sql`, `tests/verificarEconomia.sql`,
  `tests/contratoEconomia.test.js`.
- Tablas de la spec con `revoke all` + RLS + sello; `coleccionable` con `grant select` a authenticated.
  Seed del catálogo actual (38 stickers, 4 escenarios) + títulos iniciales + fondos de carta.
  `coleccion_de`, `coleccion_completa`, `mi_coleccion`, `guardar_mi_escenario` (con título, fondo de carta y variante).
  `puntos_validos` + nuevo sello; triggers de `bonus_x2`. `mis_sobres()`, `abrir_sobre(p_sobre)`,
  `abrir_sobre_de_prueba(p_calidad, p_suerte)`.
- Acepta: un no-jugador recibe null; nadie lee las tablas directo; un mérito no sale en sobre; repetidos
  re-sortean o compensan; prueba no escribe nada.
- Tests: `contratoEconomia` (probabilidades, precios, motivos y gajos SQL = JS); `verificarEconomia.sql` (casos de arriba).

## E3 — Migración 0081 (Opus)
- Archivos: `supabase/migrations/0081_ruleta_v2_tienda.sql`, ampliar `verificarEconomia.sql` y `contratoEconomia`.
- `ruleta_gajos` v2, check/unique de `giro_semanal`, `ruleta_girar` v2 (buffs, protector, sobres, puntos variables),
  prueba con `p_forzar`. `tienda_estado()`, `comprar(p_tipo, p_id)`, rotación determinista por lunes.
- Acepta: sin saldo → `SALDO_INSUFICIENTE`; tercer protector → `TOPE_DE_PROTECTORES`; ítem fuera de rotación →
  `FUERA_DE_ROTACION`; prueba compra a 0 sin escribir.
- Hecho: verificación en `tests/verificarTienda.sql` (10 casos, OK en local); `verificarColeccion` y
  `verificarCuentaDePrueba` validan los giros con `ruleta_premio_valido`. Firma final: `comprar(p_tipo, p_id, p_variante
  default 'normal')` y `girar_ruleta_de_prueba(p_forzar)` aparte (girar_ruleta no cambia de firma).

## E4 — Repo
- `src/data/repos/economia.js` (mappers camelCase), línea en `repositorio.js`, `tests/repoEconomia.test.js`.
- Tests: `mapea tienda_estado`, `traduce errores con código`.

## E5 — Rojinegro
- `src/data/calidad.js` (`NOMBRE_DE_CALIDAD.club = 'Rojinegro'`) y textos que digan «Edición Club». Slug `club` intacto.
- Tests: ajustar los que esperan «Edición Club».

## E6 — Assets y scrollbars
- `web/src/vitrina/assets.ts`, `ImagenConFallback.tsx`, utilidad `.scroll-fino` en `vitrina.css` (4 px, oscura).
- Tests: `assetUrl arma cada ruta`, `fallback aparece al fallar la imagen`.

## E7 — Sobre con premios
- `web/src/vitrina/SobreConPremios.tsx` (+test) reemplaza `SobreDeSubida`/`AperturaDeSobre` en los flujos.
  `clip-path` 18/82 de la misma imagen, `drag="x"` o botón ABRIR, flash por calidad, 3 cartas que se dan vuelta,
  «Revelar todas», efecto extra en épico/holo, movimiento reducido = fundido.
- Tests: `abre con el botón`, `revela las 3`, `movimiento reducido sin vuelo`.

Notas de E7: los webp los arma `scripts/packs/preparar.py` desde `public/packs/raw/` (fuera de git). La tira medida
es 8,1 % del alto (`FRACCION_DE_TIRA` en `premiosDeSobre.ts`), no 18 %; el contenedor usa el aspecto real del recorte
(600 × 984). Al rojinegro se le suma la silueta del oro: su mitad negra se confunde con el fondo en el dentado. Holo
con el ícono `Sparkles` de lucide en vez de `✨` (`sinEmojis.test.ts`). En el sandbox: «Abrir sobre con premios».

## E8 — Tienda
- `web/src/pantallas/jugador/JugadorTienda.tsx` (+test), ruta y entrada en `MarcoJugador` (sidebar y bottom nav, 6
  íconos). Header de billetera y buffs, rotación con contador, utilidades, sobres con `?` de probabilidades, botón
  admin visible sólo con `dePrueba`. Reemplaza `TiendaDelVestuario`.

Notas de E8: la Tienda es lazy (chunk propio, ~9 kB gzip). Con 6 destinos la barra entra en 375 px sin achicar nada
(62,5 px por pestaña; «Tu Carrera», la más ancha, mide 53 px). La tabla de probabilidades muestra también la columna
con Suerte Épica x2 (`probabilidadesConSuerte`), resaltada si el buff está activo. El laboratorio del jugador
(`/laboratorio/jugador/tienda`, `?prueba=1` para el modo prueba) trae una economía inventada que vive en memoria.

## E9 — Ruleta en Inicio
- `RuletaDeLaSemana.tsx`: card `X / 3` que se despliega; premios como chips con ícono. Admin: siempre disponible.
- Hecho: el sobre que sale se abre en una hoja ahí mismo (busca en `mis_sobres` el de origen ruleta); la cuenta de prueba
  usa siempre `girar_ruleta_de_prueba` con un selector «Forzar gajo». Laboratorio: `?ruleta=0|1|2|3|girada`
  (`?prueba=1` para la cuenta de prueba). Rollup armó `SobreConPremios-` y `confeti-` compartidos con la Tienda
  (llevan íconos de lucide, no son `vitrina-`): `pesoMudanzaReact` los cuenta como diferidos y vigila que la entrada
  no los importe; el peso quedó en 488 kB (antes 489; el tope de 475 sigue fallando de antes).

## E10 — NBA + holo
- Recortar la plancha NBA con `scripts/stickers/recortar.py` (entradas en `stickers.json`), sumar ids a
  `coleccion.js`, `catalogo.ts` y una migración que amplíe el catálogo. `.sticker-holo` (foil animado) en lienzo e
  inventario con el ícono `Sparkles` (el portal del jugador no lleva emojis).

## E11 — Tu Carrera
- Modo Personalizar: grid 2 columnas en `lg` (escenario + acciones / panel con pestañas Stickers, Escenario, Fondo de
  carta, Subtítulo); drawer inferior en mobile. Selector de escenarios con miniaturas 16:9. Título bajo el nombre.
  Celebración de subida de OVR sin sobre.
- Hecho (05/12): `EditorDeEscenario` es el workspace (grid 2 col en `lg`, panel 22rem y 27rem desde `xl`; en el celular
  el panel es un cajón debajo del escenario con su scroll fino). `SelectoresDeVitrina.tsx`: Escenario, Fondo de carta y
  Subtítulo salen de `CATALOGO` (todo el catálogo, con candado). `CelebracionDeSubida` reemplaza a `SobreDeSubida`
  (borrados, con `sobre.ts` y su CSS; `RarezaDePremio` pasó a `catalogo.ts`); el sobre de hito (`origen` 'hito') se
  ofrece en Tu Carrera con `SobreConPremios`. `useGuardarMiVitrina` reemplaza a `useGuardarMiEscenario`.
- Fuera de la spec: el título va en la cinta debajo del nombre en lugar del club (el escudo ya está en la carta). Un
  escenario elegido se dibuja sólo con su webp sobre superficie neutra: el degradado de `vt-fondo-*` ya no se usa en Tu
  Carrera (sigue en el lienzo del prototipo). Las imágenes que subió Tomás a public/escenarios son `.jpg`: `assetUrl`
  pide `.webp`, hay que convertirlas. Capturas en docs/prototipos/capturas/e11 (sin versionar). Peso: 489 kB, igual.

## E12 — Protector aplicado
- Investigar `carta_asistencia_dias` y `puntos_rachas`; un día cubierto cuenta para la racha y no para los puntos.
- Hecho (05/12): 0083 aplicada en local (falta producción). `racha_dias` = `carta_asistencia_dias` con el día cubierto
  en null; la leen `puntos_rachas` y «En llamas» de `carta_edicion`. `usar_protector(fecha)` (últimos 7 días, uno por
  día, el guardado más viejo; FECHA_INVALIDA, YA_CUBIERTO, NO_HAY_FALTA, SIN_PROTECTOR; la de prueba no escribe).
  `mi_asistencia` suma `cubierto` y `tienda_estado`, `faltasCubribles`. Espejo JS: `presenciaDeRacha` y
  `rachasCumplidas`; contrato en `tests/contratoProtector.test.js`. UI: «Usar protector» con confirmación en
  Utilidades de la Tienda. `verificarProtector.sql` 8/8 y Economia, Tienda, Coleccion, CuentaDePrueba, Puntos y Carta OK.
- Fuera de la spec: la falta sigue siendo falta para la CON de la carta (presentes sobre tomados) y para la
  asistencia; sólo deja de cortar. Al cubrir, se acreditan en el momento los puntos de racha (cada 5) que la cobertura
  destraba en los presentes de después (mismo motivo y referencia que `puntos_acreditar`: no se duplican). El
  `BannerDeRacha` sigue con `escudo={false}`: no se tocó. El Inicio (tira de los últimos 10) cuenta la racha con
  `presenciaDeRacha`.
