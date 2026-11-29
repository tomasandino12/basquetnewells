# Vitrina, fase 1: carta real, repaso de jugadas y reconocimientos — diseño

**Fecha:** 29/11/2026 · **Estado:** decisiones de Tomás del 29/11 (PRD §2 Jugadores y §5). Sigue al prototipo (`2026-11-28-vitrina-del-jugador-design.md`).

## Qué entra y qué no

Entra: las 6 stats y el OVR calculados con datos reales, el repaso de jugadas con pregunta opcional, la tabla y las RPC de reconocimientos del profe (sin pantalla del profe todavía) y una Vitrina real de sólo lectura para el jugador.

No entra (fases 2 y 3): puntos, tienda, sobres, escudo, insignias automáticas, stickers guardados, misión colectiva (`meta_plantel`), IA (nota rápida post-práctica, preguntas y misiones sugeridas). La IA tiene spec propia: **nunca recibe nombres de chicos**.

Reglas fijas: la Vitrina es personal (sin rankings, sin carta de compañeros, sin compartir). La falta justificada corta la racha (`asistenciaSeguida` no cambia). Todo dato vacío es «no se sabe» y se muestra «—», nunca 0.

## Base de datos (dos migraciones)

**0070 — repaso de jugadas** (reusa `practica_jugador` de 0068, mismo patrón: sin grants ni policies, todo por RPC que arranca en `mi_jugador()`):
- `practica_jugador`: tipo nuevo `'jugada'`, columnas `jugada_id uuid` (FK compuesta a `jugada`, `on delete set null (jugada_id)`) y `acerto boolean` (null = la jugada no tenía pregunta). Checks: `jugada` ⇒ sin `recurso_id`; los otros tipos ⇒ sin `jugada_id` ni `acerto`. Índice único `(jugador_id, fecha, jugada_id) where tipo = 'jugada'`: **un intento por jugada y día**, acierte o no (así no se prueban todas las opciones). `sellar_practica` deja pasar el `set null` de `jugada_id` como ya deja el de `recurso_id`. `mis_practicas()` ya filtra `tipo = 'recurso'`: no cambia.
- `pregunta_jugada` (`jugada_id` PK, `club_id`, `enunciado` ≤ 150, `opciones text[]` de 2 a 4, cada una ≤ 80, `correcta smallint` dentro del rango, sellos). La escribe y borra **sólo el autor de la jugada** (como la jugada). El jugador nunca lee `correcta`.
- RPC del jugador: `mis_preguntas_de_jugadas()` (jugada_id, enunciado, opciones, sin la correcta), `marcar_repaso(p_jugada_id, p_opcion)` (sólo jugadas asignadas a un plantel suyo vigente; pone la fecha el servidor; devuelve `{ acerto, yaHoy }`; no se desmarca) y `mis_repasos()` (12 semanas: fecha, jugadaId, acerto).
- RPC del profe: `repasos_del_plantel(p_plantel_id)`: por jugada, cuántos la repasaron esta semana y alguna vez, sin ids y null con menos de 3 cuentas (regla de `practicas_del_plantel`).

**0071 — reconocimientos y misiones del jugador:**
- `reconocimiento_entrenamiento` (`id`, `club_id`, `plantel_id`, `jugador_id`, `fecha`, `tipo` de lista cerrada, `mensaje` ≤ 140 o null, `origen` `profe`/`ia`, `creado_por`, `creado_en`). Único `(jugador_id, fecha, tipo)`. Tabla nueva con el patrón de `0026_material.sql`. Lectura del cuerpo técnico con la misma regla que `asistencia_ver` (el coordinador puro, nada).
- Tipos (`TIPOS_DE_RECONOCIMIENTO` en `src/data/reconocimientos.js`, contrato con la migración): `defensa`, `esfuerzo`, `companerismo`, `concentracion`, `liderazgo`, `mejora`. Los puntos de cada tipo (15 o 20) los fija esa lista en la fase 2, **no el modelo de IA**.
- `guardar_reconocimientos(p_plantel_id, p_fecha, p_filas jsonb)`: reemplaza los del plantel en ese día (como `guardar_asistencia`), sólo con `puede_escribir_plantel`, fecha ≤ hoy, jugadores con pertenencia en ese plantel. Es la puerta que usará la nota rápida con IA.
- `mis_reconocimientos()` (12 meses: fecha, tipo, mensaje; nunca quién lo escribió) y `mis_misiones()` (sus misiones evaluadas: fecha de la previa, estado, métrica/valor o texto; sin comentario).
- El largo de `mensaje` va en `src/data/limites.js` (`contratoLimites`). Las RPC nuevas, en `src/data/accesoJugador.js`.

## Las 6 stats (`src/data/carta.js`, puro)

Escala: una fracción `f` de 0 a 1 se pasa a `60 + round(39·f)`. Las constantes van exportadas para poder ajustarlas.

| Stat | Fuente | Regla | Vacía si |
|---|---|---|---|
| CON | `mi_asistencia` | presentes / días tomados de los últimos 10 tomados | menos de 4 días tomados |
| TEC | `mis_practicas` + `mis_recursos` | últimas 4 semanas (lunes a domingo, la actual incluida): por semana `min(días con práctica / objetivo, 1)`, promedio; objetivo = mayor `frecuencia_semanal` de sus recursos practicables, o 2 | no tiene recursos practicables |
| TIR | `mi_progreso().tiro` | % de las últimas 3 sesiones que no son muestra chica (la regla de siempre); `f = min(pct / 0,7, 1)` | ninguna sesión válida |
| TAC | `mis_repasos` + `mis_misiones` | 8 semanas: `min((repasos que cuentan + 2·misiones logradas) / 12, 1)`; cuenta un repaso con `acerto` true o null | sin jugadas asignadas y sin misiones |
| FIS | salto, sprint, Yo-Yo | **contra sí mismo**: por prueba medida, `clamp(75 + 2·mejora %, 60, 99)` (mejora = mejor de las 2 últimas contra la primera; en sprint, menos tiempo es mejora); con una sola medición, 75; promedio de las pruebas | ninguna prueba medida |
| ACT | reconocimientos + misiones + rutina | 8 semanas: `min((3·reconocimientos + 2·misiones logradas + semanas con alguna rutina) / 12, 1)` | sin recursos, sin misiones y sin reconocimientos |

OVR, rareza y racha: los de `web/src/vitrina/` (`ovr.ts`, `rareza.ts`, `racha.ts`), sin cambios.

## Pantallas (sólo `web/`)

- **Jugador → Jugadas:** botón «La repasé». Si la jugada tiene pregunta, primero la pregunta (`Dialog`); acierto o error se muestran y el día queda marcado. Ya marcada hoy: «Repasada hoy».
- **Profe → editor de jugada:** bloque opcional «Pregunta para los chicos» (enunciado, 2 a 4 opciones, cuál es la correcta). Sin pregunta, la jugada anda como siempre.
- **Jugador → Vitrina** (`/jugador/vitrina`, se entra desde una tarjeta «Tu carta» en Inicio; la barra de abajo no cambia): `CartaDeJugador` con las stats reales (iniciales, sin foto), `BannerDeRacha` con `asistenciaSeguida`, «Del profe» (reconocimientos) y «Cómo sube cada stat». Sin tienda, sobres ni stickers (siguen en `/laboratorio/vitrina`). Cada fuente falla sola: si una consulta no carga, su stat queda «—».

## Pruebas

`node --test` para `carta.js`, `reconocimientos.js` y los contratos (`TIPOS_DE_PRACTICA`, tipos de reconocimiento, límites, `accesoJugador`); Vitest para las pantallas; `tests/verificarRepasos.sql` y `tests/verificarReconocimientos.sql` para correr en el SQL Editor después del `db push` (lo hace Tomás, con backup).
