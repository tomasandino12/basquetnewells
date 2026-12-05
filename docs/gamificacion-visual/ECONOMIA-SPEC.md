# Economía de la Vitrina: sobres con premios, Tienda semanal, ruleta con buffs (spec)

**Estado:** aprobada por Tomás el 05/12/2026 (pedido de 7 bloques). Reemplaza las decisiones abiertas de
`SOBRES-V2-BORRADOR.md`. Plan: `ECONOMIA-TASKS.md`.

## Decisiones de Tomás (05/12)

- **Sobres se compran con puntos** (además de ruleta e hitos). Los puntos no son plata y se ganan entrenando; no hay
  plata real nunca. (Claude había recomendado que sólo se ganaran: decidido en contra, a sabiendas.)
- **Stickers NBA incluidos** (equipos, Jumpman, jugadores): Tomás lo decidió sabiendo que el repo es público y la app
  es de menores. Van en la pestaña «Básquet».
- 3 premios por sobre; títulos debajo del nombre en la carta y en Tu Carrera; holo sale en sobres (tier legendario).
- Los assets finales los sube Tomás. El código sólo arma rutas y un fallback neutro (ver «Assets»).

## Nombres de las calidades

Bronce, Plata, Oro, **Rojinegro** (antes «Edición Club»), Leyenda. Sólo cambia el texto visible: el slug sigue siendo
`club` (vive en `carta_calidad` de 0072, en `carta_semana` y en los cortes de OVR). Reescribirlo obliga a tocar cartas
guardadas sin ganar nada. Los sobres usan los mismos slugs.

## Cuenta admin = cuenta de prueba (0079)

No se crea un rol nuevo: la marca es la tabla `cuenta_de_prueba` (cerrada, se marca a mano como service role, nada en
`user_metadata`). Para esa cuenta las RPC: compran a costo 0 **sin escribir nada**, abren cualquier calidad de sobre
**sin guardar** (sorteo real, sin filtrar repetidos), giran sin límite y aceptan `p_forzar_buff` para probar
`suerte_epica_x2`. La UI lo detecta por `dePrueba: true` en `tienda_estado()`. Así un error en el modo admin no puede
inflar puntos ni colecciones de nadie.

## Modelo de datos (0080)

| Tabla | Para qué | Notas |
|---|---|---|
| `coleccionable` | Catálogo único: `tipo` (sticker, escenario, fondo_carta, titulo), `id`, `rareza` (comun, raro, epico, legendario), `origen` (inicial, sobre, merito) | Lectura para `authenticated` (no es dato personal). Reemplaza las listas de los dominios: los checks de `id_de_sticker`/`id_de_fondo` se validan contra la tabla. |
| `coleccion_jugador` | Lo ganado: (jugador, tipo, id, variante normal/holo, origen sobre/tienda/ruleta/merito) | Sin grants. Única por (jugador, tipo, id, variante). |
| `sobre_jugador` | Inventario: (jugador, calidad, origen tienda/ruleta/hito, referencia, abierto_en, contenido jsonb) | Única por (jugador, origen, referencia): hitos y ruleta idempotentes. |
| `compra` | Cada compra con su precio congelado | La fila negativa de `movimiento_puntos` referencia su id. |
| `buff_jugador` | `suerte_epica_x2` (próximos 2 sobres) y `puntos_x2` (7 días) | |
| `protector_racha` | Cuenta guardada (máx. 2) y días cubiertos | El uso sobre la racha es una task aparte (toca 0072/0073). |

`coleccion_de()` pasa a ser: inicial ∪ giros viejos ∪ `coleccion_jugador` ∪ (catálogo entero si es de prueba).
`escenario_jugador` suma `fondo_carta_id` y `titulo_id`; los stickers del lienzo suman `variante` (normal/holo).

**Mérito:** `origen = 'merito'` nunca entra en sobres, Tienda ni ruleta (lo filtran las funciones de sorteo y rotación,
y un check en `coleccion_jugador` exige `origen = 'merito'` para esos ids). Se otorgan por logros reales en una task
futura; 0080 sólo deja el catálogo y la regla.

**Puntos:** el sello de 0073 exige `puntos = puntos_por_motivo(motivo)`. Pasa a `puntos_validos(motivo, referencia,
puntos)`: los motivos viejos siguen fijos; `compra` exige `-compra.precio`; `ruleta` acepta 5, 10 o 15 (según el gajo);
`duplicado` exige la compensación de su rareza; `bonus_x2` exige lo mismo que el movimiento que duplica. El x2 lo pone
un trigger `after insert` en `movimiento_puntos` (y lo borra el `after delete`), sin reescribir `puntos_acreditar`.

## Sobres

- **Probabilidades** (`sobre_probabilidades(calidad)` en SQL, espejo en `src/data/economia.js`, test de contrato):

  | Calidad | Común | Raro | Épico | Legendario |
  |---|---|---|---|---|
  | Bronce | 75 | 20 | 4 | 1 |
  | Plata | 60 | 28 | 10 | 2 |
  | Oro | 45 | 35 | 16 | 4 |
  | Rojinegro | 30 | 38 | 24 | 8 |
  | Leyenda | 10 | 35 | 35 | 20 |

  Con `suerte_epica_x2`, épico y legendario se duplican y la diferencia sale de común.
- **Legendario** = ítems de rareza legendaria + la variante holo de cualquier sticker no-mérito que ya se tenga o no.
- **Repetidos:** se re-sortea dentro de la misma rareza entre lo que falta; si no queda nada, compensación en puntos
  (5 / 10 / 20 / 40 según rareza, motivo `duplicado`).
- **Hitos:** al cambiar de calidad, un sobre de la calidad nueva; al cambiar de división, uno de Bronce. Sólo hitos
  posteriores a 0080 (sin retroactivos). Se acreditan al leer `mis_sobres()` (idempotente por lunes).
- Subir de OVR ya **no** abre un sobre: es una celebración propia en Tu Carrera.

## Tienda semanal

`tienda_estado()`: saldo, protectores, buffs activos, sobres sin abrir, rotación de la semana (1 escenario o fondo,
1 título, 1 sticker y 1 sticker holo, elegidos con `hashtext(lunes || id)` entre los no-mérito que no tenga), precios
y `cierraEn` (próximo lunes 00:00 Argentina). `comprar(p_tipo, p_id)` con lock por jugador y saldo suficiente.
Precios (en `economia_precio()`): sobres 40 / 80 / 150 / 260 / 450; protector 60 (máx. 2); rotación 30–120 según
rareza. Leyenda siempre visible al precio alto.

## Ruleta v2

8 gajos: `suerte_epica_x2`, `puntos_x2`, `protector`, sobre Bronce, sobre Plata, +10, +15, ítem de la rotación. El
gajo de protector con 2 guardados pasa a +10. Sigue: 3 entrenamientos, una por semana, la sortea la base.
`giro_semanal` cambia su check de tipos y su `unique (premio_tipo, premio_id)` pasa a parcial (sticker/fondo).

## Assets

`web/src/vitrina/assets.ts`: `assetUrl(tipo, id)` → `/packs/sobre-{calidad}.webp`, `/escenarios/{id}.webp`,
`/fondos-carta/{id}.webp`, `/stickers/{id}.webp`. Si la imagen no carga, `<ImagenConFallback>` muestra una superficie
neutra (`bg-sup-2` + nombre). Nada de dibujos CSS de sobres ni escenarios.

## UI (resumen; cada pieza es una task)

Apertura de sobre con la misma imagen partida por `clip-path` (18 % tira / 82 % cuerpo, `aspect-[3/4.2]`), drag x o
botón ABRIR, flash por calidad, 3 cartas boca abajo. Tienda en el nav del jugador (sidebar y bottom nav). Ruleta en
Inicio como card de progreso `X / 3` que se despliega. Stickers holo con foil animado por CSS sobre el mismo webp
(quieto con movimiento reducido). Tu Carrera en modo «Personalizar»: workspace de 2 columnas en desktop, drawer en
mobile; scrollbars finos oscuros en todo el panel. Verde lima sólo en CTAs (Guardar diseño, Abrir, Comprar).
