# ESQUEMA.md — Modelo de datos

**Este archivo está desactualizado.** El detalle llega hasta la migración
`0019_nombre_y_categorias.sql`, más la sección de escalones de fuerza de
`0023_escalones_fuerza.sql`, el inventario de `0026_material.sql`, la cuenta de
jugador de `0029` y `0030`, los errores del cliente de `0031_error_cliente.sql` y
las jugadas de `0035_jugadas.sql`. Además tienen sección propia las de la
Vitrina: 0070 y 0071 (fase 1) y 0072 y 0073 (fase 2a: carta semanal, puntos y
cierre de práctica), 0074–0075 (foto de la carta) y 0077 (colección y
ruleta). La última migración es `0077`.

Sin sección propia todavía (la fuente de verdad es la migración):
- plan físico, 0020–0022;
- `recurso`/`envio_recurso`/`apertura_recurso`, 0009, 0033 y 0034;
- temporada y datos de emergencia (`emergencia_jugador`), 0059, con la lista de
  afecciones de 0065;
- estado de inscripción desde Google (`conexion_google`, `estado_inscripcion`), 0060;
- destinos de formularios del portal, 0061–0063; asistencia y lesiones, 0064.

Las reglas de seguridad de 0059 y 0060 las vigilan `tests/contratoEmergencia.test.js`
y `tests/contratoEstadoInscripcion.test.js`.

- `recurso`: desde 0042, quien lo creó puede borrarlo (`recurso_borrar_lo_propio`); se lleva puesto `envio_recurso` y `apertura_recurso` por `on delete cascade`.

## Diagrama en texto

```
club (1) ──< temporada (1) ──< plantel >── (N) pertenencia >── (1) jugador
  │                                │                                  │
  │                                └──< partido                       │
  │                                        │                          │
  │                                        └──< estadistica_jugador_partido
  │                                                      │
  │                                                      └── (referencia) jugador
  │
  ├──< miembro_club >── auth.users
  │          │
  │          └──< asignacion_plantel >── plantel
  ├──< cuenta_jugador >── auth.users      (el jugador, 0029; nunca en miembro_club)
  ├──< solicitud_jugador >── plantel      (el pedido de acceso, 0029)
  └──< importacion ──(1:1)── partido

categoria (catálogo global, sin club_id) ──< plantel
```

- Un `club` tiene muchas `temporada`s, cada `temporada` tiene muchos `plantel`es (uno por categoría).
- Un `jugador` pertenece a un `club` para siempre; su relación con un `plantel` en una `temporada` puntual vive en `pertenencia`, y puede tener varias a la vez (citado a más de una categoría).
- Un `partido` pertenece a un `plantel` (la categoría que jugó) y nace de exactamente una `importacion` (relación 1:1).
- `estadistica_jugador_partido` es la fila de planilla de un jugador propio en un partido puntual — el número de camiseta y el nombre crudo de ESE partido viven acá, no en `jugador`.

## Tablas

### `club`
El club. Multi-club desde el día uno aunque el piloto sea uno solo.
- `id`, `nombre`, `apodos text[]` (0046: 1 a 3 apodos de hasta 20 caracteres, null = no tiene; para la etiqueta "Metodología <apodo>" de las guías; se cargan por SQL).

### `temporada`
Una temporada de un club (p.ej. "2026"). `unique(club_id, nombre)`.

### `plantel`
Un plantel: una categoría dentro de una temporada de un club (p.ej. "U21M 2026").
- `codigo_cabb`: mapeo sugerido desde la categoría que trae el título del parser (`U21M`, `U17M`, ...). Nunca se usa para asignar sola — si no matchea ningún plantel, el import (Etapa 2B) le pregunta al entrenador.
- `unique(club_id, temporada_id, categoria)`.
- Newell's tiene sus seis categorías en la temporada 2026 desde 0019: `U13M`, `U15M`, `U17M`, `U21M`, `MAY_M`, `MAY_F`. Las cuatro agregadas en 0019 tienen `codigo_cabb` en NULL porque no se conoce el texto exacto de sus planillas; el import pregunta a qué categoría va el partido. No hay flujo en la app para crear categorías: se hace por SQL.
- `categoria_codigo` (0016): FK a `categoria`. **Es la fuente de verdad.** `categoria` quedó como columna espejo con los mismos valores: el `unique` de arriba cuelga de ella y la UI la lee en chips, títulos y toasts, así que sacarla requiere tocar `src/ui/` y es una tarea aparte.

### `jugador`
**Decisión central del esquema:** único por `club_id` + `nombre_clave` + `desambiguador`, **nunca** por plantel/categoría.

Razón: si la unicidad fuera por plantel, un chico citado de U17 a U21 generaría dos perfiles de jugador distintos, y se rompería la trazabilidad de por vida que es la razón de existir de la app (el problema de negocio es la pérdida de memoria institucional cuando cambia el cuerpo técnico). `desambiguador` (default `''`) existe únicamente para el caso real de homónimos dentro del mismo club — lo resuelve el entrenador a mano, no el sistema.

El número de camiseta **no** vive acá — está verificado (Etapa 1) que cambia entre partidos para el mismo jugador, así que no es un dato de identidad.

### `pertenencia`
La membresía de un jugador a un plantel en una temporada, con rango `desde`/`hasta` (`hasta` NULL = vigente). Un jugador puede tener más de una pertenencia vigente a la vez (citado a dos categorías) — es el caso normal en inferiores, no una excepción.

- `cerrado_por` (0040): quién lo sacó del plantel. Mismo mecanismo que `asignacion_plantel` — el cliente manda cualquier `hasta` para pedir el cierre, y el trigger `pertenencia_sellar_cierre` lo pisa con la fecha de hoy y `auth.uid()`, sin RPC nueva (la tabla ya tenía grant de update completo desde 0006). No borra la ficha ni su historia; si el jugador vuelve, se lo suma de nuevo en vez de duplicarlo.

### `miembro_club`
`(user_id, club_id)`, PK compuesta. Dice **a qué club** pertenece una cuenta y **con qué rol**; a qué categorías dentro de ese club lo dice `asignacion_plantel`. **Es sólo del cuerpo técnico.** Los jugadores tienen cuenta propia desde 0029, pero en otra tabla (`cuenta_jugador`, abajo): un jugador nunca es staff y el check de esta tabla no se toca.

- `es_entrenador`, `es_coordinador` (0017), con `check (es_entrenador or es_coordinador)`. Una persona puede tener los dos. Son dos booleanos y no un rol de texto porque son exactamente dos roles fijos: se leen en una policy sin join, y el check hace imposible una membresía sin rol. La columna `rol` de 0016 se eliminó en 0017.
- `habilitado_por`, `habilitado_en`: quién y cuándo, cuando se habilita desde el panel. Null = a mano por SQL, o antes de 0017.

### El nombre de cada persona (0019)

**No vive en ninguna tabla de `public`:** está en los metadatos del usuario de Supabase Auth, `auth.users.raw_user_meta_data->>'nombre'`.

- Se escribe al crear la cuenta (`signUp` con `options.data`). En ese momento no hay sesión si el proyecto exige confirmar el mail, así que ninguna tabla podía recibirlo: una tabla propia sólo sumaba un trigger sobre `auth.users`, policies y una copia más.
- La persona lo edita con `auth.updateUser` desde Mi perfil. No puede tocar el de otro.
- Los demás lo leen sólo por `nombres_del_club`, `miembros_del_club` y `usuarios_pendientes`, que exigen ser del club o coordinación.
- Toda cuenta nueva sin nombre (en la práctica, la primera entrada con Google) pasa por un paso único antes de entrar. Las cuentas que existían antes de 0019 y no tenían nombre quedaron con `cuenta_anterior_al_nombre: true` y no se las frena.
- `perfil_entrenador` (0015) quedó **obsoleta**: 0019 copió sus nombres a los metadatos y la app ya no la lee ni la escribe. Se conserva para no perder datos.

### `categoria`
Catálogo global de categorías: `(codigo, nombre, orden)`. **No lleva `club_id`** y no es una tabla de dominio.

Tabla y no un `enum` de Postgres: un `enum` obliga a una migración cada vez que alguien quiere agregar una categoría, y al replicar a otros clubes cada uno tiene su propia grilla. El `codigo` es interno (`U13M`, `U15M`, `U17M`, `U21M`, `MAY_M`, `MAY_F`); el matcheo contra los títulos de la CABB lo sigue haciendo `plantel.codigo_cabb`. `orden` va de 10 en 10 para poder intercalar sin renumerar.

Lectura para cualquier autenticado, sin escritura: agregar una categoría es un acto administrativo.

### `asignacion_plantel`
Qué planteles ve y edita un entrenador: `(miembro_club_user_id, miembro_club_club_id, plantel_id)`, con historia (0017):

- `desde`, `hasta` (null = vigente). **Única vigente** por persona y plantel (índice único parcial `where hasta is null`); las cerradas pueden repetirse, así alguien que vuelve a una categoría que ya tuvo suma una fila.
- `asignado_por`, `cerrado_por`, `origen` (`panel` | `manual` | `migracion`).
- **No se borran, se cierran.** Es memoria institucional: dentro de dos años tiene que poder saberse quién estuvo a cargo de una categoría. Estructuralmente: sin policy ni grant de `delete`; `insert` sólo de `(miembro_club_user_id, miembro_club_club_id, plantel_id)`, así `desde` no se puede antedatar; `update` sólo de `hasta`, y el trigger `asignacion_sellar_cierre` pone `hasta = now()` y `cerrado_por = auth.uid()` sin importar lo que mande el cliente, y rechaza tocar una fila ya cerrada.
- Las dos FK son `on delete restrict` desde 0017 (antes cascade): borrar una membresía por SQL no puede llevarse la historia.
- Al cerrar una asignación, lo que esa persona cargó queda en el club: ninguna tabla de datos referencia a la asignación.

**Se asigna a un `plantel`, no a una `categoria`.** Un profe puede tener U15M una temporada y U17M la siguiente; asignar a categoría arrastraría el acceso entre temporadas, mientras que asignar a plantel hace que caduque con la temporada — que es el comportamiento correcto cuando se trata de datos de menores. El costo asumido es reasignar cada temporada.

Apunta a la PK compuesta de `miembro_club` porque esa tabla no tiene un `id` de una sola columna. La segunda FK, `(club_id, plantel_id)`, obliga a que el club del plantel sea el mismo de la membresía.

Sólo un coordinador escribe acá, y nunca sobre sí mismo. Ver "Policies del coordinador" abajo.

### `importacion`
Un registro de "este archivo .xlsx se procesó". Guarda:
- `hash_archivo` (SHA-256 de los bytes del archivo): defensa **principal** contra reimportar el mismo partido — sobrevive el renombrado (p.ej. un archivo reenviado por WhatsApp con otro nombre tiene el mismo hash).
- `id_partido_cabb` (nullable): refuerzo secundario, viene del nombre de archivo real de la CABB cuando matchea el patrón (ver `src/parser/PARSER.md`).
- `advertencias` (jsonb): las advertencias que devolvió el parser para este archivo. Sirven para dos cosas: detectar que la CABB cambió el formato de exportación, y (a futuro) mostrarle al entrenador qué tan confiable es una planilla.
- `unique(club_id, hash_archivo)`.

### `partido`
Un partido, siempre asociado a exactamente una `importacion` (`unique(importacion_id)`) y a un `plantel` (la categoría propia que jugó). No tiene fecha propia del archivo — el archivo de la CABB nunca trae fecha; la carga el entrenador al confirmar el import (Etapa 2B).
- `condicion_propia`: `'local'` o `'visitante'` — cuál de los dos bloques del archivo es el del club propio. Lo decide el entrenador en la pantalla de confirmación (Etapa 2B); nunca se infiere comparando nombres de club.
- `rival_nombre`, `puntos_propios`, `puntos_rival`: del bloque rival **no se guarda ningún jugador**, sólo esto. El nombre del rival es información pública de competencia; los `puntos_*` son nullable porque si el parser no pudo leer la fila `TOTALES` de ese bloque (advertencia `SIN_TOTALES`), el marcador real es "no se sabe", no `0`.

### `estadistica_jugador_partido`
Todo lo que trae el parser para un jugador **propio** en un partido: minutos en segundos, puntos, los tres tipos de tiro con anotados/intentados/porcentaje, rebotes, asistencias, recuperos, pérdidas, tapones cometidos/recibidos, faltas cometidas/recibidas, valoración y diferencial — cada campo numérico nullable de forma independiente, igual que en el contrato del parser (`src/parser/PARSER.md`): un `NULL` significa "no se pudo leer", nunca se confunde con `0`.
- `numero`: el número de camiseta de ESE partido (nunca en `jugador`).
- `nombre_crudo`: el string exacto del archivo para esa fila, para poder auditar contra el original.
- `unique(partido_id, jugador_id)`: una sola fila de estadística por jugador por partido.

### `paso_fuerza` (0023 como `escalera_fuerza`, renombrada en 0024)
Cuánto sube o baja de peso un ejercicio de fuerza por vez —el **"escalón"** que
dice la pantalla—, **uno para todo el club**: `(club_id, clave, nombre, paso
numeric)`, único por `(club_id, clave)`.

- `clave` es `clavearNombre` del nombre de la línea del plan: una línea y su
  escalón coinciden sólo por nombre normalizado exacto. Es independiente de
  `ejercicio_fuerza` (el anexo de videos): un ejercicio sin video puede tener
  escalón y viceversa.
- `paso` en kg, mayor que cero, con decimales (2,5 kg es un escalón real). Lo
  escribe el profe en la app; ni el archivo ni la app lo proponen. **Nulo =
  todavía sin definir**: la fila existe para colgarle los movimientos, el peso de
  cada chico se escribe igual y no hay + ni −. Así es como la crea el import
  cuando siembra el peso inicial de un ejercicio nuevo (0025).
- 0024 la renombró (con su índice, su trigger, sus policies y sus constraints) y
  cambió `pesos numeric[]` por `paso`: una lista de pesos válidos resultó no ser
  cómo trabaja el profe. Se fue con ella la función `pesos_validos`. La tabla
  estaba vacía en producción y en local, y la migración se frena si no lo está.
- La lee cualquier miembro del club y la escriben los entrenadores. El update
  está otorgado sólo sobre `paso`; `actualizado_por` y `actualizado_en` los pone
  un trigger. Sin delete.

### `movimiento_escalon` (0023)
Cada vez que el profe le anota, sube o baja el peso a un chico en un ejercicio:
`(club_id, jugador_id, escalera_id, kg, creado_por, creado_en, orden)`.

- **Sólo inserts.** Sin update ni delete: un error se corrige con otro
  movimiento, y la historia queda completa.
- **El primer movimiento de cada chico lo siembra el import** (0025), con el
  número de la carga sugerida del archivo, y sólo donde todavía no hay nada: una
  progresión ya empezada no se pisa. El resto los escribe el profe desde la
  pantalla de escalones.
- `escalera_id` apunta a `paso_fuerza` y **conserva el nombre de 0023 a
  propósito** (0024): cambia la tabla a la que apunta, no la historia ya escrita.
- `kg` absolutos: si el escalón del ejercicio cambia, la historia sigue diciendo
  lo mismo. Lo único que valida la base es `kg > 0`.
- `orden` (identity) define cuál es el último; `creado_en` es para mostrar.
- El peso es del jugador y del ejercicio, no del plan ni de la categoría: se
  conserva de por vida, igual que `jugador` es del club y no de un plantel.
- RLS como `medicion_corporal`: por pertenencia vigente y plantel asignado.
  Coordinación no lo ve.

### `escalon_actual` (vista, 0023)
El último movimiento de cada `(jugador_id, escalera_id)`. Con
`security_invoker = true`: aplica la RLS de `movimiento_escalon` con los permisos
de quien consulta. Es la primera vista del esquema.

### `ejercicio_asignado.escalon_kg` (eliminada en 0023)
Guardaba un número por línea, o sea para todo el grupo, y nunca se escribió. El
peso de cada jugador vive en `movimiento_escalon`.

### `solicitud_jugador` (0029)
Un chico que se registró pide entrar a una categoría: `(id, user_id, club_id, plantel_id, estado, creado_en, resuelto_por, resuelto_en)`.

- `estado`: `pendiente` | `aprobada` | `rechazada`. Índice único parcial: **una sola pendiente por cuenta**. Las resueltas pueden repetirse (a quien le rechazaron una por error le queda pedir de nuevo).
- **No guarda el nombre.** Ya está en los metadatos de Auth (0019), y una copia más del nombre de un menor no aporta nada; `solicitudes_del_plantel()` lo lee de ahí, como `usuarios_pendientes()`.
- El chico no lee ni escribe la tabla: crea la solicitud con `crear_solicitud_jugador()` y ve la suya con `mi_solicitud_jugador()`. La leen y la resuelven los entrenadores con asignación vigente al plantel de la solicitud (`puede_escribir_plantel`).
- Update otorgado sólo sobre `estado`; un trigger sella `resuelto_por` y `resuelto_en`, y una solicitud resuelta no se vuelve a tocar. Sin insert directo ni delete.
- `fecha_nacimiento` (0041): la escribe el chico al pedir acceso — `crear_solicitud_jugador()` la exige, a diferencia del nombre acá no hay "no se sabe" razonable. El profe la ve precargada en `solicitudes_del_plantel()` y la puede corregir antes de confirmar; `aprobar_solicitud_jugador()` también la exige al crear una ficha nueva. Sin grant de select, como `codigo` (0037): sólo la leen las funciones.

### `cuenta_jugador` (0029)
Qué cuenta de Auth ve a qué jugador: `(id, user_id, club_id, jugador_id, desde, hasta, aprobado_por, revocado_por)`.

- **Con historia, como `asignacion_plantel`.** Únicos parciales `where hasta is null`: una cuenta vigente por jugador y una por cuenta. **No se borra, se cierra**: dentro de dos años tiene que poder saberse quién le dio acceso a qué chico. Sin delete; el cierre lo sella un trigger (`hasta = now()`, `revocado_por = auth.uid()`) y una fila cerrada no se toca.
- Vincular es un insert de `(user_id, club_id, jugador_id)` y la policy exige una **solicitud pendiente de esa misma cuenta** y una ficha con **pertenencia vigente al plantel al que pidió entrar**. Lo hace `aprobar_solicitud_jugador()`; el sistema nunca compara nombres para decidir qué ficha es cuál, lo decide el profe.
- La leen y la cierran los entrenadores de los planteles del chico. Ni coordinación ni el propio chico.

### La lectura del jugador (0030): funciones, no tablas
**El jugador no tiene `select` sobre ninguna tabla de dominio.** Comparte el rol `authenticated` con el cuerpo técnico, pero todas las policies de datos de jugador exigen ser miembro del club, así que consultando cualquier tabla obtiene cero filas (`categoria`, el catálogo global, es la excepción: no lleva datos de nadie). Lee por cuatro funciones `security definer` con `set search_path = ''`, todas arrancando por `mi_jugador()` (`auth.uid()` → `jugador_id` con cuenta vigente, o null; interna, no se otorga):

| Función | Devuelve |
|---|---|
| `mi_ficha()` | club, nombre propio y planteles con pertenencia vigente. Null si no hay cuenta vigente: es lo que arranca la app. |
| `mis_recursos()` | sólo los `envio_recurso` dirigidos a él. |
| `mi_plan()` | por cada plantel suyo, el plan vigente (mismo criterio que `elegirPlanVisible`) con sus sesiones y líneas, más `pesos`: **su** último peso en cada ejercicio, con la clave para unirlo a la línea en el cliente (`clavearNombre` es JS y no se reproduce en SQL). |
| `mi_progreso()` | `partidos`, `tiro`, `saltos` (0044: por sesión, `test` e `intentos` con `tiempoVueloMs`), `sprints` (0048: por sesión, `distanciaM` e `intentos` con `tiempoMs` y `origen`), `yoyos` (0049: por sesión, `idas` y `origen`) y `escalones`, todo propio. Sin medidas corporales, sin promedios ni nombres de otros. |

Con la cuenta cerrada devuelven null o cero filas, y no se borra nada. `src/data/accesoJugador.js` declara todo lo que 0029 y 0030 otorgan con `grant execute`, y `tests/contratoAccesoJugador.test.js` falla si aparece un grant que no está ahí. Sumar una función para el jugador es una RPC, una pantalla y una línea en `TABS_JUGADOR`; sacarla es `revoke execute`.

### `material` (0026)
El inventario de material del club: una fila por variante, con `cantidad` en
unidades sueltas (dos mancuernas de 10 kg son `cantidad = 2`).

- `tipo`: lista cerrada — `mancuerna`, `disco`, `barra`, `pesa_rusa`,
  `balon_medicinal` (con peso obligatorio), `pelota`, `cono`, `soga`,
  `escalerita`, `banda` (sin peso) y `otro` (peso opcional, `detalle`
  obligatorio como nombre). Sumar un tipo es una migración: el tipo decide si
  lleva peso y si se combina (sólo `disco`), y el cruce futuro con los
  ejercicios busca por tipo.
- `peso_kg`: de **una** unidad, `numeric`, como `paso_fuerza.paso`.
- `detalle`: lo que distingue dos filas del mismo tipo ("N° 7", "EZ"); `''` si
  no hace falta.
- Único por `(club_id, tipo, peso_kg, lower(detalle))` con `nulls not
  distinct`: la segunda carga de una variante es editar la primera.
- **Lo que ya no se tiene se borra**, no se archiva: la tabla dice lo que hay
  hoy, y ninguna consulta tiene que acordarse de filtrar bajas.
- `actualizado_por`/`actualizado_en` los sella un trigger; `creado_*` por
  default.
- La lee cualquier miembro del club; la escribe sólo `es_coordinador_de`, tenga
  o no además el rol de entrenador. Insert y update con grant por columna: el
  tipo y el club de una fila no cambian.

### `jugada` y `jugada_plantel` (0035)
La pizarra táctica del club (spec `docs/superpowers/specs/2026-09-21-jugadas-design.md`). No hay datos de menores.

- `jugada`: `nombre` (≤ 150), `tipo` (`ataque`, `presion`, `defensa`, `lateral`, `otro`, igual que `TIPOS_JUGADA`) y `datos jsonb` con la jugada entera (cancha, fichas, pelota y pasos). **La forma de `datos` la valida `src/data/jugadas.js`**. La base sólo impone que sea un objeto, que no pase de 65536 bytes (`TOPES.bytes`, medido sobre `datos::text`) y que ninguna `pasos[].nota` pase de 300 caracteres (`jugada_notas_validas`, inmutable). `tests/contratoJugada.test.js` compara los números con el JS.
- La ve todo el cuerpo técnico del club (`es_entrenador_de`); la crea cualquier entrenador y **sólo el autor** la edita o la borra (quien quiera otra versión la duplica). Update por columna: `nombre`, `tipo`, `datos`. Un trigger sella `creado_por`, `creado_en` y `actualizado_en`, y no deja cambiar `club_id`. Sin `actualizado_por`: siempre sería el autor.
- `jugada_plantel` (`club_id`, `jugada_id`, `plantel_id`, PK de los dos ids, FKs compuestas por club): a qué planteles se le muestra. La escribe quien tiene el plantel a cargo (`puede_escribir_plantel`), sea o no el autor: asignar no modifica la jugada. No se edita: se borra y se vuelve a crear. Borrar la jugada borra sus asignaciones (cascade).
- El jugador no tiene acceso a las tablas: lee por `mis_jugadas()` (`security definer`, arranca por `mi_jugador()`), que devuelve `jugada_id`, `nombre`, `tipo` y `datos` de lo asignado a sus planteles con pertenencia vigente. Nunca el autor. No está en `accesoJugador.js` porque ese contrato es de 0029 y 0030; lo cubre `contratoJugada.test.js`.
- Verificación contra la base: `tests/verificarJugadas.sql` en el SQL Editor.

### `variacion_ejercicio` (0052)
Cómo subirle la complejidad a un ejercicio de la biblioteca. No hay datos de menores.

- Columnas: `ejercicio_id` (FK compuesta por club con cascade, como `nota_ejercicio`), `nivel` (1 a 5, igual que `NIVEL` de `src/data/variaciones.js`; lo compara `tests/contratoVariacion.test.js`), `eje` (opcional, ≤ 100, **sin check**: la lista vive en `EJES`, como `tema`), `titulo` (≤ 150, no vacío) y `descripcion` (≤ 2000).
- `nivel` lo elige quien la carga, y a igual nivel se ordena por `creado_en`. No hay un orden que se pueda reordenar porque las variaciones son de varios autores.
- La lee y la suma cualquier entrenador del club (`es_entrenador_de`), sobre cualquier ejercicio; **sólo el autor** la edita o la borra. Update por columna: `nivel`, `eje`, `titulo`, `descripcion`. Un trigger sella la autoría y las fechas, y no deja cambiar `club_id` ni `ejercicio_id`.
- El jugador no la ve.

### `ejercicio.pizarra` (0053)
El dibujo del ejercicio (filas, varias pelotas, rebote, rotación). Columna `jsonb` nula; no hay datos de menores.

- La forma la valida `src/data/pizarraEjercicio.js`. La base sólo impone que sea un objeto, que no pase de 65536 bytes (el `TOPES.bytes` de la jugada) y que ninguna nota de paso pase de 300 caracteres (reusa `jugada_notas_validas`). `tests/contratoPizarraEjercicio.test.js` compara los números con el JS.
- Va en el ejercicio y no en `jugada`: un ejercicio no es una jugada de partido. La escribe **sólo quien creó el ejercicio** (la policy de update de 0015/0027); el `grant update (pizarra)` no abre el insert.

### Misiones del partido: `previa_partido`, `mision_jugador`, `mision_equipo` (0055)
Lo que el profe le pide a cada chico y al equipo antes de un partido, y cómo salió (spec `docs/superpowers/specs/2026-10-16-misiones-partido-design.md`). Hay datos de menores en las individuales.

- `previa_partido`: plantel + `fecha` + `rival` opcional. **Existe antes que el `partido`**, que nace con el import: `partido_id` queda nulo hasta que el profe evalúa o lo elige a mano (trigger: el partido tiene que ser del mismo plantel; índice único parcial, un partido tiene a lo sumo una previa). El emparejamiento por fecha y rival lo calcula `vincularPrevias` (`src/data/misiones.js`) y nunca se escribe solo. `importar_partido` no cambió.
- `mision_jugador` (hasta 2 por chico y previa) y `mision_equipo` (hasta 3 por previa): o `metrica` + `valor`, o `texto`, nunca las dos (check). **Lista cerrada de métricas, sin puntos ni tiro**: `reb_of`, `reb_def`, `reb_tot`, `ast`, `rec`, `tap`, `per`, `fal`, y `puntos_rival` sólo en equipo. El sentido (al menos / como máximo) lo fija la métrica en `misiones.js`, no la base. `tests/contratoMisiones.test.js` compara listas, estados, topes y largos con el JS.
- `estado` (`logrado` | `en_proceso` | `no_logrado`, nulo = sin evaluar) y `comentario` los pone el profe; **ningún trigger ni función los calcula**. Una misión evaluada no cambia de consigna ni se borra (`MISION_EVALUADA`); sólo su estado o comentario. `evaluado_por/en` los sella el trigger.
- RLS: escribe `puede_escribir_plantel`; lee `puede_ver_plantel`. **El coordinador puro lee la previa y `mision_equipo`** (para los logros en Panorama) y **cero filas de `mision_jugador`**, como en 0018. La cuenta de jugador no tiene acceso. Insert de `mision_jugador` exige pertenencia vigente al plantel.
- Escrituras de varias filas por RPC `security invoker`, todo o nada: `guardar_previa(payload)` (crea o reemplaza la previa y todas sus misiones; los ids los genera el cliente, así el reintento no duplica) y `evaluar_misiones(payload)` (fija el partido y escribe los estados). Las dos fallan con `SIN_PERMISO` si quien llama no escribe en el plantel (el coordinador ve la previa), y además `PREVIA_AJENA`, `PREVIA_NO_ENCONTRADA`, `MISION_EVALUADA`, `MISION_NO_ENCONTRADA`, `PARTIDO_DE_OTRO_PLANTEL`, `PARTIDO_YA_VINCULADO`.
- Un logro de equipo es una `mision_equipo` en `logrado`; el contador es de la temporada porque el plantel ya lo es. No hay conteo ni orden de misiones individuales en ninguna pantalla.
- Verificación contra la base: `tests/verificarMisiones.sql` (12 casos); deshacer en local: `tests/rollback0055.sql`.

### Salto: `medicion_salto` y pierna en `medicion_corporal` (0043)
CMJ y Abalakov medidos con video en cámara lenta (spec `docs/superpowers/specs/2026-09-23-evaluacion-salto-design.md`). El video nunca llega a la base.

- `sesion_medicion.tipo` suma `salto`, y `test_salto` (`cmj` | `abalakov`) es obligatorio sólo en ese tipo (`(tipo = 'salto') = (test_salto is not null)`). Una sesión es de un solo test.
- `medicion_salto`: `intento` (1–3), `tiempo_vuelo_ms` (`numeric(6,2)`, 100–1000) y `fps_captura` (120–960), `unique (sesion_id, jugador_id, intento)`. **Se guarda el dato crudo, nunca la altura**: `src/data/salto.js` la calcula (y la potencia), así corregir una fórmula recalcula todo el histórico. `tiempo_vuelo_ms` NULL = ausente, en una sola fila (intento 1) y sin fps.
- RLS por el plantel de la sesión, como `medicion_tiro`; el insert exige además que la sesión sea de tipo `salto`. `revoke all` + `select` + `insert` por columna, sin update ni delete. Un trigger sella `creado_por` y `creado_en`.
- `medicion_corporal` suma `pierna_cm` (L0, 60–130) y `pierna_flexionada_cm` (hpush, 30–110), `numeric(4,1)` y nullable, con la flexionada menor que la extendida. Son para la potencia de Samozino; como el peso, el jugador no las ve.
- `guardar_sesion_medicion` (0044) suma la rama `salto`: `testSalto` obligatorio (y prohibido en tiro), mediciones `{ jugadorId, intento, tiempoVueloMs, fpsCaptura }`, misma idempotencia por `sesionId` de 0038 (el reintento tiene que coincidir también en el test).
- `tests/contratoSalto.test.js` compara los rangos con `salto.js` y `antropometria.js`; `tests/contratoRpcSalto.test.js`, que 0044 no haya perdido ninguna rama de 0038 ni ninguna garantía de 0030.

### Sin velocidad (0045)
La medición de velocidad de 0009 (largo de cancha con cronómetro) se borró: daba ruido y lo cargado era de prueba (lo sembraba `tests/sembrarEntrenamientos.js`). 0045 borra `medicion_velocidad` y sus sesiones, deja `sesion_medicion.tipo` en `tiro` | `salto` y reemplaza `guardar_sesion_medicion` y `mi_progreso` sin esa rama ni esa clave. El sprint vuelve rediseñado, por video, con su propia tabla.

### Sprint: `medicion_sprint` (0048)
Sprint de 20 o 30 m con cronómetro de salida en el celular (spec `docs/superpowers/specs/2026-09-24-sprint-y-yoyo-design.md`).

- `sesion_medicion.tipo` suma `sprint`, y `distancia_sprint_m` (20 | 30) es obligatoria sólo en ese tipo (`(tipo = 'sprint') = (distancia_sprint_m is not null)`). Una sesión es de una sola distancia.
- `medicion_sprint`: `intento` (1–2), `tiempo_ms` (`integer`, 2500–12000), `origen` (`propio` | `crear`, default `propio`), `unique (sesion_id, jugador_id, intento)`. **Se guarda el tiempo crudo, nunca la velocidad**: `src/data/sprint.js` la calcula. `tiempo_ms` NULL = ausente, en una sola fila (intento 1).
- `origen = 'crear'` marca lo medido con las fotocélulas del CReAR (más exacto). La app sólo inserta `propio`: el grant de insert por columna no incluye `origen`; `crear` se carga por SQL.
- RLS por el plantel de la sesión, como `medicion_salto`; el insert exige sesión de tipo `sprint`. `revoke all` + `select` + `insert` por columna, sin update ni delete. Un trigger sella `creado_por` y `creado_en`.
- `guardar_sesion_medicion` (0048) suma la rama `sprint`: `distanciaSprintM` obligatoria (y prohibida en tiro y salto), mediciones `{ jugadorId, intento, tiempoMs }`, misma idempotencia por `sesionId` (el reintento tiene que coincidir también en la distancia).
- `tests/contratoSprint.test.js` compara los rangos con `sprint.js`; `tests/contratoRpcSprint.test.js`, que 0048 no haya perdido ninguna rama ni garantía de 0045.

### Yo-Yo: `medicion_yoyo` (0049)
Yo-Yo Endurance L1 (idas de 20 m) con pitidos de la app (spec `docs/superpowers/specs/2026-09-24-sprint-y-yoyo-design.md`, etapa B).

- `sesion_medicion.tipo` suma `yoyo`; no lleva test ni distancia (los checks de 0043 y 0048 los prohíben en los demás tipos).
- `medicion_yoyo`: una fila por jugador (`unique (sesion_id, jugador_id)`), `idas` (`smallint`, 0–223; NULL = ausente, nunca 0: 0 idas es un dato real) y `origen` como en `medicion_sprint`. **Se guardan las idas, nunca el nivel ni los metros**: `src/data/yoyo.js` los calcula.
- RLS, grants (sin `origen` en el insert) y sellado, como `medicion_sprint`; el insert exige sesión de tipo `yoyo`.
- `guardar_sesion_medicion` (0049) suma la rama `yoyo` (mediciones `{ jugadorId, idas }`); conserva todo lo de 0048.
- `tests/contratoYoyo.test.js` compara el tope de idas con `IDAS_MAX`; `tests/contratoRpcYoyo.test.js`, que 0049 no perdió nada de 0048.

### Finanzas: `rubro`, `movimiento`, `movimiento_cambio` (0054)
Ingresos y egresos del básquet, carga interna del coordinador. Spec: `docs/superpowers/specs/2026-10-16-finanzas-design.md`.

- `rubro`: `(club_id, nombre, tipo, activo)`. `tipo` es `ingreso` o `egreso` y **no tiene grant de update**: cambiarlo daría vuelta el signo de todo lo cargado. Único por `(club_id, lower(nombre))`. Sin delete: se desactiva (deja de ofrecerse al cargar, sigue sumando en los meses donde se usó). Nombres genéricos, nunca una persona.
- `movimiento`: `fecha`, `monto numeric(12,2) check (monto > 0)` (el signo sale del rubro), `descripcion`, `comprobante_url` (opcional, `https://`; la app no aloja archivos). FK compuesta `(club_id, rubro_id) → rubro(club_id, id)`. **Baja lógica**: el cliente manda cualquier `borrado_en` y `sellar_movimiento` lo pisa con `now()` y `auth.uid()` en `borrado_por`, sin dejar cambiar nada más en la misma sentencia; una fila borrada no se edita ni se desborra. Sin delete.
- `movimiento_cambio`: el rastro. `registrar_cambio_movimiento` (trigger `after update`, security definer) guarda `to_jsonb(old)` con `accion` (`edicion` o `baja`), quién y cuándo. El cliente sólo lo lee.
- RLS: las tres, sólo `es_coordinador_de(club_id)` (con o sin rol de entrenador). Un profe sin rol de coordinador y un jugador: cero filas. Verificación: `tests/verificarFinanzas.sql`. Rollback: `tests/rollback0054.sql`.
- En JS todo va en centavos enteros (`src/data/finanzas.js`); `tests/contratoFinanzas.test.js` compara tipos y tope con la migración.

### Historia del jugador: `historia_del_jugador` (0056)
Su recorrido temporada por temporada (spec `docs/superpowers/specs/2026-10-16-historia-jugador-design.md`). Una sola función `security definer` (`stable`, `search_path = ''`), sólo lectura, que devuelve un jsonb de **ese** jugador: sin promedios ni filas de otros chicos. No crea ni cambia ninguna policy y no otorga nada sobre tablas; `tests/contratoHistoria.test.js` lo verifica.

- **Regla:** entrenador del club del jugador y una `pertenencia` del chico con `hasta is null` en un plantel con `puede_ver_plantel`. Si no, `42501`, con el mismo error para un jugador que no existe. **El coordinador queda afuera** (sigue con `panorama_del_club`, 0018); quien tiene los dos roles entra por el de entrenador. Un profe dado de baja, una cuenta de jugador o una cuenta sin club tampoco.
- **Por qué función y no policies de lectura:** las policies se suman con OR y cambiarían lo que devuelve cada consulta existente (por ejemplo, las categorías de la cabecera de la ficha); además habría que repetirlas en una docena de tablas. La función concentra el permiso nuevo en un archivo y se revoca con un `revoke execute`.
- **Decisión de producto (D2, Tomás, 16/10):** el profe que suma a su plantel a un chico de otra categoría ve **toda** su historia, peso y altura incluidos. La ventana de 0039 (que esconde las medidas corporales cargadas antes de la pertenencia) **no se aplica en esta función**; sigue rigiendo para leer, editar y borrar en `medicion_corporal`. Consecuencia asumida: a un profe le alcanza con sumar a un chico de su club a su plantel para ver su recorrido.
- **Qué devuelve:** `temporadas`, `planteles` (con los `profes` que los tuvieron a cargo, vigentes y cerrados, por el nombre de Auth), `pertenencias`, `planFisico` (el plan de la **categoría**: no hay asistencia, así que no dice a cuántas sesiones fue), `cargas`, `recursos`, `saltos`, `sprints`, `yoyos`, `corporales`, `tiro` y `partidos`. Las claves que no son del marco (`planteles`, `temporadas`, `pertenencias`) son las `FUENTES` de `src/data/historiaJugador.js`: sumar misiones o asistencia es `create or replace` de la función con una clave más, una línea en `FUENTES` y un bloque en `historiaTemporadas.js`.
- **Verificación:** `tests/verificarHistoria.sql` (6 casos: el profe de U17 ve 2025; no ve a un chico de U15 ajeno; ni coordinador, ni jugador, ni baja, ni un jugador inexistente). Para probar en el navegador, `tests/sembrarHistoriaLocal.sql` carga una temporada 2025 de mentira **sólo en la base local**.

### Formularios del portal: `formulario_portal` y `formularios_publicos` (0058)
Los formularios de Google que el portal público (`/`) le muestra a las familias: título, una línea de ayuda (`texto`: para qué es y qué tener a mano), `enlace`, `orden` y `activo` (spec `docs/superpowers/specs/2026-10-18-portal-v2-design.md` §3). **Sin ningún dato de personas**: los formularios y lo que suben las familias viven en Google.

- **Única excepción a 0027 ("anon no tiene nada"), aprobada por Tomás el 18/10.** anon **no** recibe nada sobre la tabla: sólo `execute` de `formularios_publicos(club)`, `security definer`, que devuelve título, texto y enlace de las filas **activas** de ese club, en orden y con un tope de 50.
- **Escribe sólo la coordinación del club** (`es_coordinador_de`): insert y update por columna; **sin delete** (se oculta con `activo = false`). La tabla completa, con las ocultas y la autoría, la lee sólo la coordinación. El club de una fila y la autoría no los toca el cliente; `sellar_formulario_portal` pone `actualizado_por/en`.
- **El enlace sólo puede ser un Google Form** (`https://docs.google.com/forms/…` o `https://forms.gle/…`, sin usuario, espacios ni comillas): el mismo patrón que `PATRON_ENLACE_FORMULARIO` de `src/data/portal.js`. Largos en `limites.js`.
- **Destino (0061):** columna `destino` (nula = común; `consultas` = "Quiero jugar en Newell's", destacado y destino de la dirección fija `/consultas` del QR; `colaboradores` = sección de sponsors), con un check y un **índice único parcial por (club, destino)**: a lo sumo un formulario por destino. `formularios_publicos` se rehizo (drop + create) y devuelve también `destino`; `anon` sigue ejecutando sólo esa función y no tiene permisos sobre la columna. Verificación: `tests/verificarDestinoFormulario.sql` (8 casos); contrato: `tests/contratoDestinoFormulario.test.js`; deshacer en local: `tests/rollback0061.sql`. **Aplicar 0061 antes de publicar el código que la usa** (el panel nuevo pide la columna).
- **Verificación:** `tests/verificarFormularioPortal.sql` (8 casos: la coordinación escribe y queda sellada; entrenador, coordinación de otro club y anon no leen ni escriben la tabla; la función devuelve sólo lo activo del club pedido; enlaces y textos inválidos rechazados; nadie borra). Contrato: `tests/contratoFormularioPortal.test.js`. Deshacer en local: `tests/rollback0058.sql`.

### Asistencia y lesiones: `entrenamiento`, `asistencia`, `lesion` (0064)
El profe toma asistencia y marca lesiones como períodos con alta; la app arma la planilla del área (spec `docs/superpowers/specs/2026-10-29-asistencia-lesiones-design.md`).

- `entrenamiento`: un día de práctica de un plantel, `unique (plantel_id, fecha)`. `hubo = false` es el `SE` de la planilla: vale para todo el plantel y **no tiene filas de asistencia** (al pasar un día a `false`, el trigger `entrenamiento_sin_practica` borra las que hubiera). Club, plantel y fecha no cambian; no acepta fechas futuras. Sellado de creador y de quien lo tocó por última vez (`actualizado_por/en`), porque el profe corrige días pasados.
- `asistencia`: PK `(entrenamiento_id, jugador_id)`, `estado` ∈ `presente | ausente | justificada`, `marcado_por/en`. **Sin fila = no se tomó** (`NULL`), nunca "ausente". El insert exige que el chico tenga una pertenencia en ese plantel que no haya terminado antes de la fecha (no mira `desde`: se pueden pasar días de la planilla en papel). La justificada cuenta como falta (`src/data/asistencia.js`).
- `lesion`: un período **del jugador** (aparece en todas sus categorías). `desde` es el primer día lesionado; `hasta`, el día del alta, que ya no cuenta (`NULL` = sigue). A lo sumo una abierta por jugador (índice único parcial). `zona`, `lado` y `tipo` de listas cerradas, las tres opcionales. **Sin texto libre ni diagnóstico**: es dato de salud de un menor (ley 25.326). Se puede borrar (una lesión marcada al chico equivocado no es memoria del club).
- **RLS:** `entrenamiento` y `asistencia` con `puede_ver_plantel` / `puede_escribir_plantel`. `lesion`: quien tiene al chico con pertenencia vigente en un plantel suyo (como `jugador_ver`). **El coordinador no lee ninguna de las tres**; familias y jugadores tampoco. Grants por columna; anon, nada.
- **`guardar_asistencia(plantel, fecha, hubo, filas)`** (`security invoker`): upsert del día y de cada fila `{ jugadorId, estado }`; `estado: null` borra esa fila, y **las filas que no vienen quedan** (corregir un día viejo no borra a un chico que ya se fue de la categoría). Con `hubo = false` ignora las filas. Devuelve el id del día.
- **`asistencia_del_club(club, desde, hasta)`** (`security definer`, sólo `es_coordinador_de`): por plantel de la temporada vigente, `(plantel_id, categoria, entrenamientos, pct)`. Ni jugadores, ni nombres, ni lesiones. Sin entrenamientos en el rango: `0` y `pct` null.
- Contrato: `tests/contratoAsistencia.test.js` (listas contra `src/data/asistencia.js`, columnas de `asistencia_del_club`, nada a anon, lesión sin texto libre, no toca policies ajenas).

### Repaso de jugadas: `pregunta_jugada` y el tipo `jugada` de `practica_jugador` (0070)
El jugador marca «repasé esta jugada»; si el profe le puso pregunta, la contesta y el repaso queda con `acerto` (spec `docs/superpowers/specs/2026-11-29-vitrina-fase-1-design.md` §0070). Reusa `practica_jugador` de 0068 con sus mismas reglas.

- `practica_jugador`: tipo nuevo `jugada` (`TIPOS_DE_PRACTICA` de `src/data/constancia.js`), columnas `jugada_id` (FK compuesta a `jugada`, `on delete set null (jugada_id)`: borrar la jugada deja el día) y `acerto` (null = la jugada no tenía pregunta). Un repaso no tiene `recurso_id`; los otros tipos no tienen `jugada_id` ni `acerto`. **Un intento por jugada y día**, acierte o no (índice único parcial `practica_jugada_por_dia`): así no se prueban todas las opciones. No se desmarca. Sigue **sin grants ni policies**; `sellar_practica` deja pasar sólo los dos `set null`. Los borrados de 0068 (sin pertenencia vigente, cuenta cerrada) alcanzan a los repasos. `mis_practicas()` y `practicas_del_plantel()` siguen sólo con recursos.
- `pregunta_jugada`: PK `jugada_id` (una por jugada, cascade al borrarla), `club_id`, `enunciado` (≤ 150), `opciones text[]` (2 a 4, cada una ≤ 80 y no vacía, por `pregunta_opciones_validas`, inmutable), `correcta smallint` (**posición desde 0**), sellos `creado_por/en` y `actualizado_en`. Topes en `src/data/preguntaJugada.js` (`TOPES_PREGUNTA`, de `LIMITE`). La lee el cuerpo técnico del club (`es_entrenador_de`); la crea, cambia y borra **sólo el autor de la jugada**. Grants por columna: insert `(jugada_id, club_id, enunciado, opciones, correcta)`, update `(enunciado, opciones, correcta)`. El jugador y el coordinador puro no leen nada.
- Del jugador (arrancan por `mi_jugador()`): `mis_preguntas_de_jugadas()` (`jugada_id`, `enunciado`, `opciones` de las jugadas de sus planteles vigentes; **nunca la correcta**); `marcar_repaso(p_jugada_id, p_opcion)` (fecha del servidor; devuelve `{ acerto, yaHoy }`, y con `yaHoy` true no anota ni reevalúa; null si la jugada no está asignada a un plantel donde está hoy; con pregunta y sin respuesta válida, `RESPUESTA_INVALIDA` sin gastar el intento); `mis_repasos()` (12 semanas: `fecha`, `jugadaId`, `acerto`).
- Del profe: `repasos_del_plantel(p_plantel_id)` (`puede_ver_plantel`): `{ conCuenta, jugadas: [{ jugadaId, estaSemana, algunaVez }] }` de las jugadas asignadas al plantel, sin ids de jugador ni aciertos, null con menos de 3 cuentas.
- Contratos: `tests/contratoPreguntaJugada.test.js`, `tests/contratoConstancia.test.js`, `tests/contratoAccesoJugador.test.js`, `tests/contratoLimites.test.js`. Verificación contra la base: `tests/verificarRepasos.sql`. Rollback local: `tests/rollback0070.sql`.

### Reconocimientos del profe: `reconocimiento_entrenamiento`, y las misiones del jugador (0071)
El profe deja reconocimientos rápidos de un entrenamiento; el jugador lee los suyos y sus misiones evaluadas, que alimentan TAC y ACT de su carta (spec `docs/superpowers/specs/2026-11-29-vitrina-fase-1-design.md` §0071).

- `reconocimiento_entrenamiento`: `id`, `club_id`, `plantel_id`, `jugador_id` (FK compuestas a `plantel` y `jugador`), `fecha` (no futura, hora de Argentina; no exige fila de `entrenamiento`), `tipo` ∈ `defensa | esfuerzo | companerismo | concentracion | liderazgo | mejora` (`TIPOS_DE_RECONOCIMIENTO` de `src/data/reconocimientos.js`), `mensaje` (≤ 140 o null, nunca en blanco; `LIMITE.mensajeReconocimiento`), `origen` ∈ `profe | ia` (procedencia, no permiso; por defecto `profe`), sellos `creado_por/en`. **Único `(jugador_id, fecha, tipo)`**, aunque el chico esté en dos planteles. Una fila no se edita (`RECONOCIMIENTO_INMUTABLE`): corregir es volver a guardar el día. Es del profe, como la asistencia: **no se borra al cerrarse la cuenta del chico**.
- **RLS:** lee `puede_ver_plantel(plantel_id)`, la regla de `asistencia_ver`: el coordinador puro, el jugador y la familia no ven filas. Inserta quien escribe el plantel, con el chico en ese plantel ese día (como `asistencia_crear`); borra quien escribe el plantel. Grants: `select`, `delete` e `insert (club_id, plantel_id, jugador_id, fecha, tipo, mensaje, origen)`; sin update; anon, nada.
- **`guardar_reconocimientos(p_plantel_id, p_fecha, p_filas)`** (`security invoker`, como `guardar_asistencia`): **reemplaza** los del plantel en ese día por `[{ jugadorId, tipo, mensaje?, origen? }]` en una transacción (`[]` vacía el día). Recorta el mensaje (en blanco → null). Antes de tocar nada: `SIN_PERMISO`, `FECHA_INVALIDA`, `FECHA_FUTURA`, `FILAS_INVALIDAS`, `JUGADOR_FUERA_DEL_PLANTEL`; tipo, origen y largo los frenan los checks. Si el chico ya tiene ese tipo ese día por otro plantel, queda el primero. Devuelve cuántos guardó. Es la puerta que usará la nota rápida con IA.
- Del jugador (arrancan por `mi_jugador()`, null sin cuenta vigente): `mis_reconocimientos()` → `[{ fecha, tipo, mensaje }]` de 12 meses, más nuevos primero; **nunca autor, plantel ni origen**. `mis_misiones()` → `[{ fecha, estado, metrica, valor, texto }]` de sus `mision_jugador` **evaluadas** (estado no null) de 12 meses; `fecha` es la de la previa; número (`metrica` + `valor`) o `texto`, lo otro null; **sin comentario ni evaluador**.
- Contratos: `tests/contratoReconocimientos.test.js`, `tests/contratoAccesoJugador.test.js`, `tests/contratoLimites.test.js`; lógica pura en `tests/reconocimientos.test.js`. Verificación contra la base: `tests/verificarReconocimientos.sql`. Rollback local: `tests/rollback0071.sql`.

### La carta semanal: `carta_semana` (0072)
La carta de la Vitrina progresa durante años y la calcula la base (spec `docs/superpowers/specs/2026-11-29-vitrina-fase-2a-design.md`, «Carta que progresa»). Cada semana cerrada (lunes a domingo) las fuentes del chico dan por stat un esfuerzo de 0 a 1 que se acumula como experiencia (`xp`); subir un punto desde `v` cuesta `1 + (v − 40) / 15` semanas de esfuerzo completo; como mucho +1 por stat y semana; **nunca baja**; todos arrancan en 40. Es la misma cuenta que `src/data/carta.js` (la que manda es SQL: nadie se pone 99 desde el navegador).

- `carta_semana`: PK `(jugador_id, lunes)` (`lunes` es siempre lunes), `club_id` (FK compuesta a `jugador`), `con tec tir tac fis act` (smallint de 40 a 99), `xp` (jsonb `{CON,TEC,TIR,TAC,FIS,ACT}`: la experiencia que sobra hacia el próximo punto, 6 decimales), `edicion` ∈ `destacado | en_llamas | volvio | record` o null (`ORDEN_DE_EDICIONES` de `carta.js`), `calculado_en`. **Sin grants ni policies** (patrón de `practica_jugador`): la escribe sólo `carta_procesar_semanas` (interna). `sellar_carta_semana` frena aunque escriba el service role: una fila no se edita (sólo `edicion`, que completa 0073), no baja, no sube más de 1 por stat y semana respecto de la fila anterior, no arranca en el futuro.
- **`actualizar_mi_carta()`** (la llama la Vitrina al abrir): arranca por `mi_jugador()` (null a profe, coordinador y familia), no recibe nada, procesa las semanas cerradas que faltan (desde la `pertenencia.desde` más vieja del chico, con tope de 520 semanas; una por vez por chico, con lock) y devuelve `{ actual, anterior }`, cada una `{ lunes, stats, xp, edicion, ovr, calidad, division }`. Sin ninguna semana cerrada: la carta inicial (todo 40, `lunes` null) y `anterior` null. **`carta_de_mis_jugadores(p_plantel_id)`**: el entrenador del plantel lee la carta actual (sin `xp`) de los chicos con pertenencia vigente que ya tienen alguna semana guardada; null a quien no es entrenador del plantel (el coordinador puro no ve datos individuales). **Grants:** esas dos son las únicas con `execute` (a `authenticated`, revocado a `public` y `anon`); las demás funciones de la migración (los sellos y las internas) no se otorgan a nadie.
- Fuentes (las de la fase 1, leídas de las tablas y de todo el historial): asistencia por día (`carta_asistencia_dias`: la regla de `mi_asistencia`, 0069), `practica_jugador` recursos y jugadas, `envio_recurso` + `recurso`, `medicion_tiro/salto/sprint/yoyo`, `mision_jugador` logradas, `reconocimiento_entrenamiento`. Edición: `destacado` (3 reconocimientos en la semana), `en_llamas` (racha de 10), `volvio` (primer presente tras el alta de una lesión); **`record` lo suma 0073** (necesita los márgenes de las marcas personales). Internas (sin permiso de ejecución para nadie): `carta_esfuerzos`, `carta_edicion`, `carta_calidad` (los cortes de calidad), `carta_en_json`, `carta_inicial`, `carta_vista`, `carta_procesar_semanas`.
- **No se borra sola** cuando el chico se queda sin pertenencia o sin cuenta (a diferencia de `practica_jugador`: un cambio de categoría cierra una pertenencia antes de abrir la otra y borraría años de carta). Decidir si debe borrarse al irse del club es una migración aparte.
- Contratos: `tests/contratoCarta.test.js` (constantes y cortes de `carta.js` = SQL, privacidad de la tabla, y que `verificarCarta.sql` carga el mismo fixture), `tests/contratoAccesoJugador.test.js`. Verificación contra la base: `tests/verificarCarta.sql` (el fixture `tests/fixtures/sintetico/carta-semanas.json`, 12 semanas, comparado semana a semana; con 0073 aplicada espera también los «record»). Rollback local: `tests/rollback0072.sql`.

### Puntos y cierre de práctica: `cierre_practica`, `movimiento_puntos`, `uso_ia` (0073)
El profe cierra la práctica del día y la base acredita los puntos del chico en una libreta que sólo escribe ella (spec `docs/superpowers/specs/2026-11-29-vitrina-fase-2a-design.md`, «Puntos» y «Base de datos»). Valores y márgenes: `src/data/puntos.js`.

- `cierre_practica`: PK `(plantel_id, fecha)`, `club_id` (FK compuesta a `plantel`), sellos `cerrado_por/en` (los pone el servidor; no se edita: `CIERRE_INMUTABLE`; no futura). **RLS:** lee `puede_ver_plantel` (sin coordinador puro). Grant sólo `select (plantel_id, fecha, cerrado_en)`; se escribe por `cerrar_practica`.
- `movimiento_puntos`: `id`, `club_id`, `jugador_id` (FK compuesta a `jugador`), `fecha` (el día del logro), `motivo` ∈ `presente (5) | racha (15) | reconocimiento (10) | marca_personal (15) | volvio_de_lesion (20)` (`PUNTOS_POR_MOTIVO`), `referencia` (texto: el día para presente y racha; el id del reconocimiento, de la sesión de medición o de la lesión), `puntos`, sellos `creado_por/en`. **Única `(jugador_id, motivo, referencia)`**: cerrar dos veces no suma dos veces. **Sin grants ni policies.** El sello frena aunque escriba el service role: no se edita (`MOVIMIENTO_INMUTABLE`), los puntos son los de su motivo (`PUNTOS_FUERA_DE_REGLA`, `puntos_por_motivo`), no futura. Borrar un reconocimiento borra su movimiento (trigger `reconocimiento_quitar_puntos`). El saldo es la suma; la 2b sumará gastos negativos.
- `uso_ia (usuario_id, fecha, cuantas)`: el tope de la nota rápida por profe y día. Sin grants para anon ni authenticated; `sumar_uso_ia(usuario)` (sólo `service_role`) suma uno en una sentencia y devuelve cuántos lleva.
- **`cerrar_practica(p_plantel_id, p_fecha, p_reconocimientos)`** (`security definer`): `SIN_PERMISO` (no escribe el plantel), `FECHA_INVALIDA`, `FECHA_FUERA_DE_PLAZO` (no es hoy ni ayer en Argentina), `SIN_ASISTENCIA` (sin entrenamiento con `hubo` y alguna fila de asistencia), antes de tocar nada. Con una lista llama a `guardar_reconocimientos` (0071; null deja los del día como están), marca el día cerrado y acredita (`puntos_acreditar`, interna): el día y los días con práctica de los 7 anteriores que el plantel no cerró (presente, racha cada 5 seguidos con la regla de `carta_asistencia_dias`, reconocimientos), y hacia atrás 7 días la vuelta de lesión (primer presente desde `lesion.hasta`) y las marcas personales (`puntos_marcas`: contra la mejor anterior de la misma prueba; salto +2 cm, sprint −100 ms, Yo-Yo +1 ida, tiro mayor y concluyente con Agresti-Caffo). Los días acreditados no se marcan cerrados. Recalcula la `edicion` de las semanas del período que ya tienen fila en `carta_semana`. Devuelve `{ reconocimientos, movimientos }`.
- `carta_edicion` (0072) se reemplaza con el **`record`** (una marca personal esa semana), último en el orden de rareza.
- Del jugador: **`mis_puntos()`** (arranca por `mi_jugador()`, null sin cuenta vigente) → `{ saldo, movimientos }`, los últimos 30 `{ fecha, motivo, puntos, tipo, prueba, racha }` (tipo de reconocimiento, prueba de la marca, a cuántos llegó la racha; lo que no aplica, null); **sin autor, plantel ni qué lesión**. Del profe: **`puntos_del_plantel(p_plantel_id)`** → `[{ jugadorId, saldo }]` de los chicos con pertenencia vigente; null a quien no es entrenador del plantel (el coordinador puro no ve nada).
- Internas (sin permiso de ejecución para nadie): `puntos_por_motivo`, `puntos_rachas`, `puntos_marcas`, `puntos_acreditar`, y los sellos `sellar_cierre_practica`, `sellar_movimiento_puntos` y `puntos_quitar_reconocimiento` (`security definer`: nadie tiene permiso de borrar en la libreta).
- **Grants de 0073:** `execute` a `authenticated` sólo en `cerrar_practica`, `mis_puntos` y `puntos_del_plantel` (revocado a `public` y `anon`); `sumar_uso_ia` sólo a `service_role`. `cierre_practica` tiene `select` por columna `(plantel_id, fecha, cerrado_en)`; las otras tres tablas, nada. Límites: `movimiento_puntos.referencia` de 1 a 64 caracteres; `uso_ia.cuantas ≥ 0`, con `on delete cascade` si se borra el usuario. 0073 necesita 0072 aplicada antes o en la misma tanda.
- Contratos: `tests/contratoPuntos.test.js` (motivos, valores, márgenes y códigos JS = SQL; tablas cerradas; `mis_puntos` sin autor), `tests/contratoAccesoJugador.test.js`; lógica pura en `tests/puntos.test.js`. Verificación contra la base: `tests/verificarPuntos.sql` (14 casos). Rollback local: `tests/rollback0073.sql`.

### La foto de la carta: `foto_de_carta` y el bucket `fotos-de-carta` (0074)
La foto de la carta de la Vitrina la sube el propio jugador; el profe del plantel la ve y la puede sacar (spec `docs/superpowers/specs/2026-11-29-carta-con-foto-design.md` §2). Es la foto de un menor: **la primera tabla que se apoya en Storage**. Constantes: `src/data/fotoDeCarta.js`.

- **Bucket** `fotos-de-carta`: **privado** (sin URL pública; se lee con enlaces firmados), `file_size_limit` 300 × 1024 bytes, sólo `image/webp` (los hace cumplir la API de Storage). Ruta `<club_id>/<jugador_id>.webp`.
- `foto_de_carta`: PK `jugador_id`, `club_id` (FK compuesta a `jugador`), `ruta` (**columna generada**, única), `subida_en` (desde cuándo cuenta el último cambio), `ventana_hasta` (hasta cuándo puede escribir el archivo; null fuera de una subida), `sacada_por/en`. **Sin grants ni policies**. El sello `sellar_foto_de_carta` frena aunque escriba el service role: los tiempos y la autoría los pone el servidor; chico, club, ventana y autoría no se tocan a mano (`FOTO_INMUTABLE`); una subida nueva (cambio de `subida_en` o `sacada_en` a null) abre la ventana de 15 minutos y deja sin efecto la sacada; sacarla la cierra.
- **Policies de `storage.objects`** (sólo `to authenticated`, sólo ese bucket; **sin delete**): `fotos_de_carta_ver` (select: `foto_de_carta_puede_ver(name, updated_at)` o, durante su ventana, `foto_de_carta_puede_subir(name)`, que el upsert necesita), `fotos_de_carta_subir` (insert) y `fotos_de_carta_reemplazar` (update) con `foto_de_carta_puede_subir(name)`. Los dos helpers son `security definer` y sólo devuelven un booleano sobre una ruta para quien llama. **Ver**: foto no sacada, archivo posterior a la última `subida_en`, chico con pertenencia vigente, y quien llama es el chico (`mi_jugador()`) o el entrenador vigente de uno de esos planteles (`puede_ver_plantel`): **ni el coordinador puro, ni otro profe, ni familia, ni anon**; sin pertenencia vigente, nadie. **Escribir**: sólo el chico, en su ruta, con pertenencia vigente y la ventana abierta.
- **`subir_mi_foto()`** (el chico; arranca por `mi_jugador()`, no recibe nada): `SIN_CUENTA`, `FUERA_DEL_CLUB` (sin pertenencia vigente), `FOTO_EN_PLAZO` (no pasaron 180 días desde el último cambio que llegó a tener archivo; `detail` = la fecha del próximo cambio). Si no, abre la ventana y devuelve `{ ruta, subidaEn, ventanaHasta, proximoCambio }`; dentro de la ventana devuelve la misma. La primera, o después de que el profe la sacó, en el momento. Una ventana que se cerró sin archivo nuevo no cuenta.
- **`sacar_foto_de_carta(p_jugador_id)`** (el entrenador que escribe en un plantel donde el chico tiene pertenencia vigente; si no, `SIN_PERMISO`): la marca sacada (nadie la ve desde ese momento) y devuelve si había una vigente.
- **Limpieza**: `fotos_de_carta_para_borrar()` (sólo `service_role`) lista los archivos que ya no ve nadie (`sacada`, `fuera_del_club`, `reemplazada`, `sin_ficha`); se borran a mano desde el panel de Storage, una vez por semana después del backup: `docs/guias/FOTOS-DE-CARTA.md`. El backup no guarda los archivos, a propósito. Un enlace firmado ya emitido sigue andando hasta que vence (1 hora).
- **Grants de 0074:** `execute` a `authenticated` en `subir_mi_foto`, `sacar_foto_de_carta`, `foto_de_carta_puede_ver` y `foto_de_carta_puede_subir` (revocado a `public` y `anon`); `fotos_de_carta_para_borrar` sólo a `service_role`; el sello, a nadie. Ninguno sobre tablas.
- **Lecturas de 0075** (se aplica con 0074, en el mismo `db push`): **«tiene foto»** = no sacada, chico con pertenencia vigente en el club de la foto y archivo posterior a la última `subida_en` (lo mismo que deja ver las policies); lo cuenta la interna `foto_de_carta_vigente(p_jugador_id)` (sin grant). **`mi_foto_de_carta()`** (el chico; arranca por `mi_jugador()`, null sin cuenta; no abre ni escribe nada): `{ tieneFoto, subidaEn, proximoCambio }`; `proximoCambio` es la misma fecha que el `detail` de `FOTO_EN_PLAZO` y null cuando la puede cambiar ya (sin foto, pasados los 180 días o con la ventana abierta). **`fotos_del_plantel(p_plantel_id)`** (entrenador vigente del plantel; null a coordinador puro, otro profe y jugador, como `puntos_del_plantel`): `[{ jugadorId, tieneFoto }]` de los chicos con pertenencia vigente, **sin la ruta**: para verla se pide el enlace firmado. Grants: `execute` a `authenticated` en las dos (revocado a `public` y `anon`); ninguno sobre tablas.
- Contratos: `tests/contratoFoto.test.js` (plazo, tope, tipo, bucket, ventana, ruta y códigos JS = SQL, también el plazo y la fecha de `mi_foto_de_carta`; tabla cerrada; sin delete), `tests/contratoAccesoJugador.test.js`; lógica pura en `tests/fotoDeCarta.test.js`. Verificación contra la base: `tests/verificarFoto.sql` (13 casos; el 12 y el 13 son de 0075). Rollback local: `tests/rollback0075.sql` y después `tests/rollback0074.sql`.

### Colección, escenario y ruleta semanal: `giro_semanal`, `escenario_jugador` (0077)
Los stickers y fondos de escenario que tiene cada jugador, lo que eligió para su Vitrina, la ruleta de la semana y los cambios de escalón de su carta (spec `docs/gamificacion-visual/SPEC.md` §3 y §4). Ids, gajos y meta: `src/data/coleccion.js`; el arte, `web/src/vitrina/catalogo.ts`.

- Catálogo: dominios **`id_de_sticker`** (10 ids) e **`id_de_fondo`** (4); `coleccion_inicial()` (los 4 stickers comunes, `parquet` y `cancha-nocturna`) y `ruleta_gajos()` (8 gajos fijos: 2 de puntos, los 3 stickers raros, `estadio`, `corona`, `vestuario`; `aro-en-llamas` y `copa` reservados).
- `giro_semanal`: `id`, `club_id`, `jugador_id` (FK compuesta a `jugador`), `lunes` (Argentina; siempre lunes), `gajo` 0–7, `premio_tipo` ∈ `puntos | sticker | fondo`, `premio_id` (null en puntos), `creado_en`. **Única `(jugador_id, lunes)`** y **única `(jugador_id, premio_tipo, premio_id)`** (nunca el mismo premio dos veces). **Sin grants ni policies.** El sello `sellar_giro_semanal`: no se edita (`GIRO_INMUTABLE`), no futuro, el premio es el de su gajo (`PREMIO_FUERA_DE_REGLA`).
- `escenario_jugador`: PK `jugador_id`, `club_id`, `fondo_id` (`id_de_fondo`, null = sólo reflectores), `sticker_carta` (el slot del dorso) y `slot_alto_izq / slot_alto_der / slot_bajo_der` (`id_de_sticker`), `cambiado_en`. **Sin grants ni policies.** El sello: no cambia de dueño (`ESCENARIO_DE_OTRO`) y sólo lleva lo que el jugador tiene (`NO_LO_TENES`).
- La colección **no se guarda**: `coleccion_de(jugador)` = lo inicial más los premios de sus giros.
- Del jugador (todas arrancan por `mi_jugador()`, null sin cuenta vigente; el profe y el coordinador no leen nada): **`mi_coleccion()`** → `{ stickers, fondos, escenario: { fondo, carta, slots[3] } }`; **`guardar_mi_escenario(p_fondo, p_carta, p_slots)`** (`SLOTS_INVALIDOS`, `NO_EXISTE`, `NO_LO_TENES` antes de escribir; devuelve `mi_coleccion()`); **`ruleta_estado()`** → `{ disponible, entrenamientos, meta: 3, lunes, resultado }` (días con `vino = true` de la semana, por `carta_asistencia_dias`); **`girar_ruleta()`** → `{ gajo, premio: { tipo, id }, yaGirada }`: sortea con `random()`, idempotente por semana, `FALTAN_ENTRENAMIENTOS` con menos de 3; si el premio ya lo tiene elige otro gajo con uno nuevo, y con todo, puntos; **`mis_hitos_de_carta()`** → hasta 20 `{ lunes, ovr, calidad, division }` (la primera semana de `carta_semana` y cada cambio de escalón).
- Libreta: motivo nuevo **`ruleta` (+5)**, referencia el lunes (uno por semana); 0077 reemplaza `puntos_por_motivo` y el check `movimiento_puntos_motivo_check`.
- Internas (sin permiso para nadie): `coleccion_inicial`, `ruleta_gajos`, `coleccion_de`, `coleccion_tiene`, `ruleta_entrenamientos`, `ruleta_resultado`, `ruleta_estado_de` y `ruleta_girar` (reciben la fecha, para probarlas), y los sellos. **Grants de 0077:** `execute` a `authenticated` sólo en las cinco del jugador; ninguno sobre tablas.
- Contratos: `tests/contratoColeccion.test.js` (ids, inicial, gajos, meta, errores y motivo JS = SQL; tablas cerradas; RPC por `mi_jugador()`), `tests/contratoAccesoJugador.test.js`, `tests/contratoPuntos.test.js`; repo en `tests/repoColeccion.test.js`. Verificación contra la base: `tests/verificarColeccion.sql` (11 casos).

### Cuenta de prueba: `cuenta_de_prueba` (0079)

- `jugador_id` (PK), `club_id` (FK compuesta a `jugador`, `on delete cascade`), `creado_en`. **Sin grants ni policies**: se marca a mano como service role (nunca desde la app ni en una migración: el repo es público). El sello `sellar_cuenta_de_prueba` la deja inmutable (`CUENTA_DE_PRUEBA_INMUTABLE`); para desmarcar, se borra la fila.
- Efecto: `coleccion_de` le suma `coleccion_completa()` (los valores de los dominios `id_de_sticker` e `id_de_fondo`), así que tiene todo y puede ponerlo en el escenario. `ruleta_estado` le dice `disponible` siempre, sin resultado y con `dePrueba: true` (a los demás no les cambia ninguna clave). `girar_ruleta` le sortea un gajo sin escribir `giro_semanal` ni la libreta.
- Verificación: `tests/verificarCuentaDePrueba.sql`. Rollback: `tests/rollback0079.sql`.

## Políticas RLS

Hasta 0015 la autorización era sólo por club: quien tenía una fila en `miembro_club` veía **todos los planteles**. Desde 0016 pasa por la asignación, y **lectura y escritura son ejes separados**. Desde 0018 el coordinador no lee datos individuales, con una excepción deliberada: las fichas de emergencia (`emergencia_jugador`, policy `emergencia_ver` de 0059), que ve en sólo lectura.

| | Entrenador | Coordinador (sólo) | Los dos roles |
|---|---|---|---|
| `plantel` (nombre de la categoría) | sus asignadas vigentes | todos los de su club | la unión |
| `jugador`, `pertenencia`, `partido`, `estadistica_*`, `sesion_medicion`, `medicion_*`, `medicion_corporal`, `envio_recurso`, `meta_zona`, `mision_jugador` (0055) | sus asignadas vigentes | **nada** | sus asignadas vigentes |
| `previa_partido`, `mision_equipo` (0055) | sus asignadas vigentes | **lee** (sólo lectura), para los logros en Panorama | sus asignadas vigentes |
| `jugadores_del_club_para_dedup` | sí | **rechaza** | sí |
| `ejercicio`, `nota_ejercicio`, `recurso`, `perfil_entrenador` | todo el club | todo el club (la UI de coordinación no lo muestra) | todo el club |
| `variacion_ejercicio` (0052), `jugada` (0035) | todo el club | **nada** (`es_entrenador_de`) | todo el club |
| `material` (inventario) | lee todo el club | lee y **escribe** todo el club | lee y escribe |
| `rubro`, `movimiento`, `movimiento_cambio` (0054, finanzas) | **nada** | lee y escribe su club (sin delete; el rastro sólo se lee) | lee y escribe |
| Panel: pendientes, miembros, asignaciones, panorama | **rechaza** | su club | su club |
| Habilitar, asignar, cerrar | **nunca** | a otros, en su club | a otros, en su club |
| `solicitud_jugador`, `cuenta_jugador` (0029) | sus planteles asignados | **nada** | sus planteles asignados |
| `cierre_practica` (0073) | lee las de sus asignadas vigentes (`puede_ver_plantel`); escribe sólo por `cerrar_practica` | **nada** | sus asignadas vigentes |
| `carta_semana`, `movimiento_puntos` (0072, 0073) | **nada directo**: sin grants ni policies; el profe lee la carta por `carta_de_mis_jugadores` y el saldo por `puntos_del_plantel` | **nada** | igual que el entrenador |
| `uso_ia` (0073) | **nada**: sólo service role (la Edge Function `nota-rapida`) | **nada** | **nada** |

**El jugador** (cuenta en `cuenta_jugador`, no en `miembro_club`) no aparece en ninguna columna de la tabla de arriba: **cero filas en todas las tablas**. Lee sólo por `mi_ficha`, `mis_recursos`, `mi_plan` y `mi_progreso` (0030), y sólo lo suyo.

El coordinador ve el panorama agregado (`panorama_del_club`), que devuelve sólo conteos y sumas, nunca una fila de jugador. Menos gente con acceso a datos de menores, y la coordinación no lo necesita para su función.

Las funciones, todas `security definer` con `set search_path = ''`:

| Función | Qué decide |
|---|---|
| `puede_ver_plantel(uuid)` | entrenador con asignación vigente a ese plantel (0018; en 0017 también el coordinador) |
| `puede_escribir_plantel(uuid)` | entrenador con asignación vigente a ese plantel |
| `es_coordinador_de(club)`, `es_entrenador_de(club)` | el rol de quien llama en ese club |
| `usuarios_pendientes()` | cuentas con mail confirmado y sin club, con su nombre; sólo coordinación |
| `miembros_del_club(club)` | membresías con mail y nombre; sólo coordinación de ese club |
| `nombres_del_club(club)` | el nombre de cada miembro, para la autoría de ejercicios y notas; cualquier miembro de ese club (0019) |
| `clubes_para_solicitar()` | el catálogo de clubes y categorías vigentes (los de la temporada de nombre más alto) para el formulario "Soy jugador de un club"; sólo cuentas sin club (0029) |
| `crear_solicitud_jugador(club, plantel)`, `mi_solicitud_jugador()` | quien no es staff ni tiene cuenta, con mail confirmado y una sola pendiente; el plantel debe ser de la temporada vigente (0029) |
| `solicitudes_del_plantel(plantel)` | el entrenador de ese plantel; el nombre que escribió el chico sale de los metadatos de Auth (0029) |
| `panorama_del_club(club)` | por plantel: jugadores, partidos, última medición; tiro de batería sumado por (sesión, posición); y desde 0022, tiro en partidos sumado por partido (triples y libres, anotados e intentados de a pares, con el rival). Sin porcentajes: los calcula `estadisticas.js` |
| `historia_del_jugador(jugador)` (0056) | el recorrido completo de un chico para el entrenador que lo tiene hoy en un plantel que puede ver; sin coordinador (ver abajo) |

**Límite conocido:** `usuarios_pendientes()` muestra a cualquier coordinador todas las cuentas sin club de la plataforma. Con un solo club (hoy) es exacto. Desde 0029 no lista a quien ya tiene una cuenta de jugador vigente: sin ese filtro, un chico figuraría entre los "pendientes de habilitar", a un toque de quedar como entrenador con acceso a datos de otros menores. `clubes_para_solicitar()` tiene el límite equivalente. Ver `docs/guias/COORDINACION.md`.

Las funciones invoker de 0029 (`aprobar_solicitud_jugador(payload)`, `rechazar_solicitud_jugador(id)`, `revocar_cuenta_jugador(jugador)`) quedan sujetas a RLS: un entrenador sin asignación al plantel de la solicitud ni siquiera la ve. `aprobar_solicitud_jugador` hace en **una transacción** los dos caminos —`{solicitudId, jugadorId}` vincula a una ficha del plantel; `{solicitudId, nombreClave, nombreLimpio}` crea la ficha, su pertenencia vigente y vincula— y falla con `JUGADOR_YA_EXISTE`, `JUGADOR_YA_TIENE_CUENTA`, `FICHA_FUERA_DEL_PLANTEL` o `SOLICITUD_NO_ENCONTRADA`, sin dejar nada a medias.

Son `security definer` por obligación, no por comodidad: se llaman desde las policies de las tablas de dominio y consultan `plantel`, así que como `invoker` la consulta a `plantel` quedaría sujeta a la policy de `plantel`, que llama a esta función — recursión infinita.

**Cómo llega cada tabla a su plantel:**

| Camino | Tablas |
|---|---|
| `plantel_id` directo | `plantel`, `pertenencia`, `partido`, `sesion_medicion`, `meta_zona`, `previa_partido` |
| vía `partido_id` | `estadistica_jugador_partido` |
| vía `sesion_id` | `medicion_tiro`, `medicion_salto`, `medicion_sprint`, `medicion_yoyo` |
| vía `previa_id` | `mision_jugador`, `mision_equipo` |
| vía `pertenencia` del jugador | `jugador`, `medicion_corporal`, `envio_recurso` |

Un chico citado en dos categorías tiene dos pertenencias vigentes: con que **alguna** dé acceso alcanza.

**Siguen siendo a nivel club, a propósito:** `club`, `temporada`, `importacion`, `recurso`, `ejercicio`, `nota_ejercicio`, `perfil_entrenador`, `material`. `importacion` porque se inserta **antes** que el partido y en ese momento no hay plantel contra el cual chequear (y no contiene datos de menores: hash, nombre de archivo y advertencias). La biblioteca de ejercicios porque el beneficio que justifica que un profe se tome el trabajo de cargar es que quede para todos: scoparla por plantel la vacía de sentido. `material` porque el inventario es del club entero, no de una categoría ni de un turno.

**Dos formas que no siguen el patrón, y por qué:**

- **`jugador` no chequea plantel en el `insert`**, sólo que quien inserta sea `entrenador` del club. No es una concesión sino una imposibilidad: en `importar_partido` el insert de `jugador` va **antes** que el de `pertenencia`, así que todavía no existe un plantel contra el cual chequear (`alta_jugador_manual` hace lo mismo). Queda expuesto crear filas huérfanas en el club propio; **no** colgarlas de un plantel ajeno —lo bloquea la policy de `pertenencia`— ni volver a leerlas.
- **`jugadores_del_club_para_dedup(club_id)`** es la única excepción a que `jugador` esté scopeado. Con `jugador` por pertenencia, el dedup del import dejaría de ver a un chico citado desde otra categoría y crearía un **duplicado**, rompiendo la trazabilidad de por vida que es la razón de ser de la app. La función devuelve cuatro campos y nada más, rechaza clubes de los que quien llama no es miembro, y devuelve los planteles del jugador **filtrados** a los que puede ver: se aprende que el chico existe en el club y si está en una categoría propia, no en cuáles otras. Desde 0018 exige `es_entrenador`: un coordinador no importa partidos ni da de alta jugadores, y la función expone nombres de chicos.

### Policies del coordinador (0017)

Quién entra a un club, y a qué categorías, lo decide el coordinador. **Un entrenador no tiene ninguna vía**: no hay policy de escritura que lo incluya.

- `plantel_coordinador_ver`: ve los planteles de su club.
- `miembro_club`: además de la fila propia, ve las de su club. **Insert** sólo de entrenadores (`es_entrenador and not es_coordinador`), nunca de sí mismo. Sin update ni delete. Grant de insert sólo por columna `(user_id, club_id, es_entrenador)`.
- `asignacion_plantel`: ve las de su club. **Insert** a otro entrenador del club, nunca a sí mismo. **Update** sólo para cerrar una vigente de otro.

Que el coordinador no pueda asignarse a sí mismo es a propósito: si pudiera, "el coordinador no accede a datos individuales" se saltearía con dos toques. Crear un coordinador, o darle además el rol de entrenador, es SQL (`docs/guias/COORDINACION.md`).

### RPC `asignar_planteles(user, club, plantel_ids[])`

`security invoker`. En una sola transacción: si la persona no tiene membresía en el club, la crea como entrenador (habilitar); si es un coordinador puro, falla con `NO_ES_ENTRENADOR`; asigna cada plantel que no tenga ya vigente. Sin categorías, `SIN_CATEGORIAS`. Si algo falla —RLS, un plantel de otro club— no queda nada, tampoco la membresía. Verificado en `tests/verificarCoordinacion.sql`, caso 8.

Cerrar una asignación es un update de una fila y va directo, sin RPC.

## Límites de largo (0028)

Todo texto que escribe un usuario tiene un `check (char_length(col) <= N)`
(`not valid`, con límites holgados): sin él, un usuario habilitado podía guardar
megabytes en un título o una nota, que se le manda a todo el club en cada
lectura. Los números están en `src/data/limites.js` y
`tests/contratoLimites.test.js` los compara con la migración. Los checks no
revisan lo que ya estaba guardado; para revisarlo:
`alter table <t> validate constraint <c>;`. 0028 también quita a `anon` el
permiso de ejecutar los RPC de escritura.

## Errores del cliente (0031)

`error_cliente` guarda lo que se rompió en el teléfono de un profe y nadie
atrapó: `mensaje`, `stack`, `pantalla`, `agente` (userAgent), `creado_por` y
`creado_en`, más un `club_id` **opcional** (la app puede romperse antes de
saber a qué club pertenece la cuenta).

No es una tabla de datos del club, es diagnóstico, y se comporta distinto a
todas las demás:

- **Sólo insert.** No hay policy de update ni de delete: un log que el que lo
  genera puede editar no sirve. Se limpia desde el dashboard.
- **No la lee nadie desde la app.** Sin policy de select y sin `grant select`:
  se lee con la service role desde el dashboard de Supabase. Es lo más fácil
  de filtrar sin querer —Postgres mete el valor adentro del texto del error,
  `Key (nombre_clave)=(Juan Perez) already exists`—, así que el cliente lo
  depura antes de mandarlo (`src/data/errorDeCliente.js`) y además lo lee la
  menor cantidad de gente posible.
- **Sólo `authenticated`.** Un error en la landing, sin sesión, queda en la
  consola: dejar escribir a `anon` sería un endpoint abierto a internet.
- La policy `error_cliente_propio_agrega` exige `creado_por = auth.uid()` (lo
  pone el trigger de sellado, la columna no se concede) y que el `club_id`, si
  viene, sea uno propio.

Los largos de las columnas de texto son los de `LARGO` en
`src/data/errorDeCliente.js` y los compara `tests/contratoErrorCliente.test.js`
(no van en `limites.js`, que es el espejo exacto de 0028).

### Helper `pertenece_al_club(club_id)` (0031)

`stable security definer`, otorgado a `authenticated`. Verdadero si quien llama
está en `miembro_club` de ese club **o** tiene una `cuenta_jugador` vigente.
Tiene que ser `security definer` porque un jugador no puede leer su propia fila
de `cuenta_jugador` (`cuenta_jugador_ver` es para el staff que ve el plantel).
Devuelve un booleano sobre quien llama, nada más.

## Aceptación de Términos y Privacidad (0051)

`aceptacion_legal (version date, usuario, aceptado_en)`, `unique (usuario, version)`.
Es una constancia, no un permiso: ninguna policy de otra tabla la consulta. La
app no deja entrar a quien no aceptó la versión vigente (`VERSION_LEGAL` en
`src/data/legal.js`). El cliente sólo concede `insert (version)` y
`select (version, aceptado_en)`, y únicamente sobre las filas propias. El
trigger sella `usuario` y `aceptado_en`. No hay update ni delete; si se borra
la cuenta, sus filas se borran en cascada. Verificación:
`tests/verificarAceptacionLegal.sql`.

## Cuentas de familia (0057)

Spec: `docs/superpowers/specs/2026-10-18-cuentas-familia-design.md`.

- `responsable_jugador (id, club_id, jugador_id, email, cargado_por, cargado_en)`:
  el mail verificado del adulto que inscribió al chico, en minúsculas
  (`check`), único por `(jugador_id, email)`. Lo lee, carga y quita el
  entrenador de un plantel donde el chico está vigente; coordinación no lo
  lee. Sin update.
- `vinculo_familia (id, user_id, club_id, jugador_id, via, desde, hasta,
  cerrado_por)`: qué cuenta de familia ve a qué chico. **Sin policies ni
  grants**: sólo se toca por funciones. Se cierra, no se borra; el trigger
  sella `hasta` y `cerrado_por`; un vínculo cerrado no se reabre solo.
  `via` vale `'mail'`; existe para que un módulo con contenido sensible
  (asistencia, aranceles) pueda exigir otra vía.
- La familia **no tiene `select` sobre ninguna tabla**: `vincular_por_mail()`
  (crea los vínculos del mail de quien llama, sólo con el mail confirmado y
  sin ser staff ni jugador) y `mis_chicos()` (nombre y categoría). Para el
  entrenador, `importar_inscriptos(payload)` (`security invoker`, una
  transacción); para el coordinador, `vinculos_familia_del_club(club)` y
  `cerrar_vinculo_familia(id)`. Contrato de grants:
  `tests/contratoAccesoFamilia.test.js`. Verificación:
  `tests/verificarCuentasFamilia.sql` (12 casos); deshacer: `tests/rollback0057.sql`.

## Papeles y pagos desde Google (0060)

Spec: `docs/superpowers/specs/2026-10-19-panel-docs-pagos-design.md`. **Lo
primero de afuera que escribe en la base**: el Apps Script del club, con la
clave anon y un token del club.

- `conexion_google (club_id pk, token_hash, rotado_por, rotado_en,
  ultimo_envio_en, tablero_url, gid_tablero, gid_pagos, documentos_orden,
  conceptos_orden)`: un token por club, guardado como sha256. Lo genera
  `rotar_conexion_google(club)` (coordinación; devuelve el token una sola vez y
  deja sin efecto el anterior); `desconectar_google(club)` borra el token y
  todo el estado. El trigger sella `club_id` y quién rotó.
- `estado_inscripcion (id, club_id, apellido, nombre, clave, fecha_nacimiento,
  categoria_texto, rama, fila, documentos jsonb, completo, pagos jsonb,
  creado_en, cambio_en)`: una fila por chico del tablero, única por
  `(club_id, clave, fecha_nacimiento)` con `nulls not distinct`. `documentos`
  = `{título: bool}`; `pagos` = `{concepto: 'falta'|'subido'|'verificado'}`.
  `cambio_en` se mueve sólo si cambió el estado. Sin DNI ni archivos.
- **Ninguna de las dos tiene policies ni grants.** `empujar_estado_google(token,
  envío)` es la única función que puede llamar `anon`: valida el token, un
  envío por minuto, ≤ 1 MB, ≤ 1500 filas, ≤ 25 documentos y conceptos, y
  rechaza el envío entero si un texto tiene 7 dígitos seguidos (`PARECE_DNI`).
  Reemplaza el estado del club (lo que no vino se borra).
- Coordinación lee con `estado_inscripcion_del_club(club)` (empareja con las
  fichas por `clave_inscripcion` + fecha, como `cruzarConPadron`: `ok`,
  `homonimo`, `sin_ficha`, `sin_tablero`; nunca devuelve la fecha) y
  `conexion_google_del_club(club)`. Contrato: `tests/contratoEstadoInscripcion.test.js`.
  Verificación: `tests/verificarEstadoInscripcion.sql`; deshacer: `tests/rollback0060.sql`.


## Cambio de temporada y emergencias (0059)

Spec: `docs/superpowers/specs/2026-10-19-datos-conectados-design.md`.

- `abrir_temporada(club, nombre)`, `pases_de_temporada(club)` y
  `confirmar_pases(club, filas)`: `security definer` con `es_coordinador_de`.
  Abrir copia los planteles de la vigente; los pases devuelven el **año** de
  nacimiento (no la fecha) y los códigos de categoría; confirmar inserta la
  pertenencia nueva y después cierra las viejas (el trigger de 0040 sella
  `hasta` y `cerrado_por`). Una excepción acotada a 0018: armar quién está en
  qué plantel es estructura, como asignar profes.
- `emergencia_jugador (jugador_id, club_id, telefono_adulto,
  contacto_urgencia, alertas[], alergias, medicacion, indicacion, obra_social,
  actualizado_por, actualizado_en)`: salud de menores. `alertas` es una lista
  cerrada (check; la espeja `AFECCIONES` en `src/data/emergencias.js`). La ve
  el profe con el chico vigente en un plantel suyo y el coordinador del club;
  nunca el jugador ni la familia. Escribe sólo `importar_emergencias(payload)`
  (`security invoker`, `puede_escribir_plantel`). **Sin delete**: un trigger
  en `pertenencia` la borra cuando el chico queda sin pertenencia vigente.
  `emergencias_del_plantel(plantel)` devuelve la lista con nombre (el
  coordinador no lee `jugador`); también trae a los chicos sin datos.
- Verificación: `tests/verificar0059.sql` (9 casos); deshacer:
  `tests/rollback0059.sql`; contratos: `tests/contratoEmergencia.test.js`.
- Texto legal que hay que publicar con esta migración: `docs/privado/LEGAL-EMERGENCIAS.md`.

## Economía de la Vitrina (0080)

Spec: `docs/gamificacion-visual/ECONOMIA-SPEC.md`. Todo de un jugador, cerrado: sin grants ni policies, se entra sólo por RPC que arrancan por `mi_jugador()`.

- `coleccionable` (tipo, id, rareza, origen): el catálogo único. `tipo` sticker, fondo (escenario), fondo_carta o titulo; `origen` inicial, sobre o merito (este nunca se sortea ni se vende). La única tabla de la economía que `authenticated` lee. 0082 le suma 29 stickers de NBA (origen sobre).
- `coleccion_jugador`: lo ganado, con variante normal u holo. `coleccion_de()` = inicial + giros + esto (+ todo para la cuenta de prueba).
- `sobre_jugador`: sobres de Tienda, ruleta o hitos de la carta; se abren una vez y guardan sus 3 premios.
- `compra`: cada compra con su precio; la fila `compra` (negativa) de `movimiento_puntos` lo copia.
- `buff_jugador`: Suerte Épica x2 (por sobres) y Puntos x2 (7 días, por trigger `bonus_x2`).
- `protector_racha`: hasta 2 guardados; `usado_en` es la falta que cubrió (0083).
- `escenario_jugador` suma `titulo_id` y `fondo_carta_id`; los stickers pegados aceptan `variante`.
- RPC: `mi_coleccion`, `guardar_mi_vitrina`, `mis_sobres`, `abrir_sobre`, `abrir_sobre_de_prueba`. Verificación: `tests/verificarEconomia.sql`.

### Ruleta v2 y Tienda semanal (0081)

Sin tablas nuevas: escribe en las de 0080.

- `ruleta_gajos()` v2 (8 gajos, `GAJOS_V2`): Suerte Épica x2, +10, sobre Bronce, protector, Puntos x2, +15, sobre Plata, ítem de la rotación. `ruleta_girar` otorga en `buff_jugador`, `protector_racha`, `sobre_jugador`, `movimiento_puntos` (motivo `ruleta`) o `coleccion_jugador` (origen `ruleta`), todo con referencia el lunes. Protector con 2 guardados o rotación sin nada nuevo: +10.
- `giro_semanal`: `premio_tipo` suma fondo_carta, titulo, buff, sobre y protector; los puntos v2 guardan el monto en `premio_id` ('10', '15'; los de 0077 quedan null). El unique de premios es el índice parcial `giro_semanal_item_unico` (sólo ítems). El sello valida con `ruleta_premio_valido(gajo, tipo, id)`.
- Rotación (`tienda_rotacion(jugador, lunes)`, interna): 1 escenario o fondo de carta, 1 título, 1 sticker y 1 sticker holo de origen `sobre`, por `hashtext(lunes || id)`, sin lo que el jugador tenía al arrancar la semana (estable aunque compre). Precios: `economia_precio(tipo, id, variante)`; el holo, al de legendario.
- RPC: `tienda_estado()` (saldo, protectores, buffs, sobres sin abrir, rotación con `loTenes`, precios, `cierraEn`, `dePrueba`), `comprar(tipo, id, variante)` (compra + movimiento `compra` negativo + lo comprado; errores `NO_EXISTE`, `YA_LO_TENES`, `FUERA_DE_ROTACION`, `TOPE_DE_PROTECTORES`, `SALDO_INSUFICIENTE`) y `girar_ruleta_de_prueba(gajo)`. La cuenta de prueba compra a 0 y gira sin escribir nada.
- Verificación: `tests/verificarTienda.sql` (10 casos); `verificarColeccion.sql` y `verificarCuentaDePrueba.sql` validan los giros con `ruleta_premio_valido`.

### Protector de racha aplicado (0083)

Sin tablas nuevas. Un protector cubre una falta (ausente o justificada) de los últimos 7 días: ese día no corta la racha, pero sigue siendo falta (no suma presente, ni puntos de presente, ni CON de la carta).

- Índice único `protector_racha_dia_cubierto` (jugador_id, usado_en): un día se cubre una vez, aunque se haya tomado en varios planteles.
- `racha_dias(jugador, desde, hasta)` (interna): `carta_asistencia_dias` con los días cubiertos en null. La leen sólo las cuentas de racha: `puntos_rachas` (puntos cada 5) y «En llamas» de `carta_edicion`. `carta_asistencia_dias` no cambia. Espejo JS: `presenciaDeRacha` (constancia.js) y `rachasCumplidas` (puntos.js); `tests/contratoProtector.test.js` compara.
- `protector_faltas_cubribles(jugador, hoy)` (interna): las faltas sin cubrir de hoy-6 a hoy.
- `mi_asistencia()` suma `cubierto` a cada día (`vino` sigue false). `tienda_estado()` suma `faltasCubribles` (fechas).
- RPC `usar_protector(fecha)`: gasta el protector guardado más viejo y acredita al momento los puntos de racha que la cobertura destrabe (mismo motivo y referencia que `puntos_acreditar`: no se duplican). Devuelve `{ fecha, protectores, puntos, dePrueba }`. Errores: `FECHA_INVALIDA`, `YA_CUBIERTO`, `NO_HAY_FALTA`, `SIN_PROTECTOR`. La cuenta de prueba valida y no escribe.
- Verificación: `tests/verificarProtector.sql` (8 casos).

## Orden de persistencia de una importación

`src/data/repositorio.js` expone una función por operación de base de datos, sin transacción que las envuelva. Persistir un partido importado requiere, en este orden:

1. Resolver el `jugadorId` de cada jugador propio: `obtenerJugadoresDelClub` + la clasificación de `mapearImportacion` (creando `jugador`/`pertenencia` nuevos donde corresponda, vía `crearJugador`/`crearPertenencia`, para cualquier `jugadoresNuevos`/`sugerencias` confirmadas por el entrenador). Desde 0016, `obtenerJugadoresDelClub` no lee la tabla: llama a `jugadores_del_club_para_dedup` (ver arriba). Su forma de retorno no cambió.
2. `crearImportacion`.
3. `crearPartido`.
4. `crearEstadisticas` al final — requiere que **todos** los `jugadorId` ya estén resueltos (ver la guarda en `repositorio.js`; `estadistica_jugador_partido.jugador_id` es `not null`).

**El gap de atomicidad está cerrado desde 0005.** Los cuatro pasos de arriba describen el orden lógico, pero la escritura ocurre en una sola llamada a la RPC `importar_partido` (`security invoker`, sujeta a RLS como cualquier cliente): o se guarda todo, o no se guarda nada. Antes eran llamadas sueltas y un fallo a mitad dejaba una `importacion` sin partido que, por el `unique(club_id, hash_archivo)`, hacía fallar el reintento como "duplicado" con los datos incompletos.

## Cómo probar localmente

1. `supabase/migrations/0003_seed_dev.sql` no crea ninguna fila de `miembro_club` porque requiere un `auth.users.id` real.
2. Levantar Supabase local (`npx supabase start`, requiere Docker corriendo) y aplicar todas las migraciones en orden.
3. Crear un usuario de prueba (signup por la Auth API o el Studio local).
4. Darle el club:
   ```sql
   insert into miembro_club (user_id, club_id, es_entrenador)
   values ('<uuid del usuario>', '00000000-0000-0000-0000-000000000001', true);
   ```
5. **Y darle al menos una categoría**, o no va a ver nada — que es el comportamiento correcto desde 0016, no un error:
   ```sql
   insert into asignacion_plantel (miembro_club_user_id, miembro_club_club_id, plantel_id)
   select '<uuid del usuario>', club_id, id from plantel
   where club_id = '00000000-0000-0000-0000-000000000001' and categoria = 'U17M';
   ```
6. Con ese usuario autenticado, confirmar que ve U17M del "Club de Prueba" y **no** ve U21M.
7. Para probar coordinación, crear otro usuario con `es_coordinador = true` (y `es_entrenador = false`): tiene que entrar al Panorama y a Profes, poder habilitar al primero, y leer cero filas en las tablas de jugador.
8. La verificación completa, con usuarios sintéticos, es `tests/verificarCoordinacion.sql`.
9. Para probar a mano la cuenta de jugador sin pasar por el flujo de solicitud, con un usuario sin fila en `miembro_club` y una ficha existente:
   ```sql
   insert into cuenta_jugador (user_id, club_id, jugador_id, aprobado_por)
   values ('<uuid del usuario>', '<club>', '<uuid de la ficha>', '<uuid de un entrenador>');
   ```
   Ese usuario entra directo al shell del jugador (Recursos, Físico, Mi progreso). La verificación completa es `tests/verificarCuentaJugador.sql`: se pega en el SQL Editor después de aplicar 0029 y otra vez después de 0030.
