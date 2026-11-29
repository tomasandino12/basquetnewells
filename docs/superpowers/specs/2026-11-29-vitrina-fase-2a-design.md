# Vitrina, fase 2a: carta que progresa, cerrar la práctica con nota rápida (IA) y puntos reales — diseño

**Fecha:** 29/11/2026 · **Estado:** decisiones de Tomás del 29/11. Sigue a la fase 1 (`2026-11-29-vitrina-fase-1-design.md`). Parte B-33 en tres: **2a** (esta), **2b** (tienda, sobres, stickers guardados, escudo de racha) y **2c** (misión colectiva `meta_plantel`). La nota rápida con IA, que era la fase 3 (B-34), entra acá; lo que quede de B-34 (preguntas y misiones sugeridas) sigue aparte.

## Qué entra y qué no

Entra: la carta que progresa durante años (cambia el cálculo de la fase 1: **va antes de pasar `pruebas` a `main`**, para que nadie vea la carta que sube de a +3); «Cerrar la práctica» en Hoy, con nota rápida escrita o dictada que una IA convierte en reconocimientos; carga manual de reconocimientos como alternativa siempre disponible; la libreta de puntos con lo que se gana (asistencia, racha, reconocimientos, marcas personales, logros); el saldo y los últimos movimientos en la Vitrina del jugador.

No entra: gastar puntos (2b), misión colectiva (2c), avisos al celular, repasar jugadas como fuente de puntos.

Reglas fijas: **la IA nunca recibe nombres de chicos** (ni audio). La IA nunca es el único camino: sin conexión o si falla, se carga a mano. El profe ve el texto que sale antes de mandarlo y confirma cada propuesta antes de guardarla. La Vitrina sigue siendo personal: sin rankings ni saldos de otros.

## Flujo del profe

1. **Hoy.** Si la asistencia del plantel ya está tomada hoy (o ayer) y ese día no está cerrado, la acción principal pasa de «Tomar asistencia» a **«Cerrar la práctica»**.
2. **Cerrar la práctica** (`/plantel/cerrar/:fecha`): arriba la pregunta «¿Viste a alguien destacado hoy?» con 3 ideas para responder («¿alguien defendió con esfuerzo?», «¿quién corrió más de lo normal?», «¿quién ayudó a un compañero?»). Un campo de texto (≤ 600 caracteres, `limites.js` y `maxlength`) donde se escribe o se dicta con el micrófono del teclado del celular. Botones: **«Ver qué sale»** y **«Cerrar sin destacar a nadie»**. Debajo, siempre: **«Cargar a mano»** (los presentes, tocar chico + tipo + mensaje opcional).
3. **Vista previa.** `anonimizar.js` cambia nombres, apellidos y apodos de los **presentes del día** por «Jugador N» (N estable dentro de la nota). Lo que se ve es exactamente lo que sale. Palabras con mayúscula que no son de un presente y no van al principio de una oración quedan resaltadas: «Revisá: “Juancito” no lo reconocí». El profe puede editar y volver a ver. Si un nombre es de alguien del plantel que **no** vino, se reemplaza igual (no sale) y se avisa que estaba ausente. Los apodos de los chicos todavía no tienen de dónde salir (la base sólo guarda los del club, que no cuentan como sospechosas): `anonimizar` ya los acepta, y mientras no existan los cubren la red de sospechosas y la vista previa del profe.
4. **Mandar.** La Edge Function `nota-rapida` devuelve propuestas `{ jugador: "Jugador N", tipo, mensaje }`. La app las traduce al chico real y las muestra con un tilde cada una (todas marcadas). El mensaje se puede editar (≤ 140). **«Guardar y cerrar»** llama a `cerrar_practica` con `origen 'ia'` en las que vinieron de la IA.
5. Error de la función, sin conexión o tope del día alcanzado: aviso con `textoDeError` y la carga manual abierta, con lo escrito intacto.

## Edge Function `nota-rapida` (primera de `supabase/functions/`)

- Entrada: `{ plantelId, texto, jugadores: ["Jugador 1", …] }`. Sólo texto ya anonimizado; rechaza si `texto` > 600 o si contiene algún nombre del plantel (doble control del lado del servidor: lee los nombres del plantel con el JWT del profe y busca coincidencias; si hay, 422 sin llamar al modelo).
- Verifica sesión y que el usuario sea del cuerpo técnico del plantel. Tope: **20 llamadas por profe y día** en `uso_ia (usuario_id, fecha, cuantas)`, contado antes de llamar al modelo.
- Proveedor: **Gemini, plan gratis** (modelo Flash-Lite o el que tenga cupo; verificar límites en AI Studio antes de la task). Clave en los secretos de Supabase. Salida JSON con esquema; la función descarta lo que no cumpla: tipo fuera de `TIPOS_DE_RECONOCIMIENTO`, jugador que no estaba en la lista, mensaje > 140. El proveedor queda detrás de una función `proponer(texto)` para poder cambiarlo.
- No guarda la nota ni la respuesta. Logs sin el texto.

## Puntos: libreta escrita sólo por la base

Tabla `movimiento_puntos (club_id, jugador_id, fecha, motivo, referencia, puntos, sellos)`, **única por `(jugador_id, motivo, referencia)`**: reintentar o recalcular nunca suma dos veces. Sin grants de escritura: la llenan las RPC. En la 2b los gastos entran como filas negativas. El saldo es la suma.

Valores en `src/data/puntos.js` (`PUNTOS_POR_MOTIVO`), espejados en la migración y comparados por test de contrato:

| Motivo | Puntos | Referencia (lo que lo hace único) |
|---|---|---|
| `presente` | 5 | día de asistencia |
| `racha` | 15 | cada 5 presentes seguidos (5, 10, 15…; la justificada corta, como en la fase 1) |
| `reconocimiento` | 10 | id del reconocimiento |
| `marca_personal` | 15 | id de la sesión de salto, sprint, Yo-Yo o batería de tiro, sólo si supera la mejor anterior **por más que el margen de error**: tiro, `compararPorcentajes` concluyente; salto, +2 cm; sprint, −0,1 s; Yo-Yo, una ida más (valores propuestos, en `puntos.js`) |
| `volvio_de_lesion` | 20 | id de la lesión: primer presente después de su `hasta` |

Si se borra un reconocimiento, se borra su movimiento (mismo cierre). Las marcas personales y la vuelta de lesión se revisan al cerrar, mirando hacia atrás hasta 7 días.

## Carta que progresa (reemplaza las stats «foto» de la fase 1)

Problema: en la fase 1 cada stat es una foto de las últimas semanas (un repaso = +3 en TAC; 12 repasos = 99; deja de repasar y baja sola). Tiene que durar **años**, costar y, aun así, que se sienta crecer.

- **Escala 40–99. Todos arrancan en 40** en las seis stats.
- **Esfuerzo semanal.** Las fórmulas de `carta.js` dejan de dar el valor de la stat y dan el **esfuerzo de la semana**, de 0 a 1, con la misma idea de cada stat (CON: presentes sobre días tomados esa semana; TAC: `min((repasos que cuentan + 2 · misiones) / 3, 1)`; etc.; las metas semanales en `carta.js`).
- **Experiencia con costo creciente.** El esfuerzo se acumula como experiencia de la stat. Subir un punto desde `v` cuesta `1 + (v − 40) / 15` semanas de esfuerzo completo. **Como mucho +1 por stat y por semana. Nunca baja**: la forma del momento la cuentan la racha y «Del profe».
- **Calidades con divisiones** (por OVR, el promedio de las seis), para que siempre haya un escalón cerca. Tiempos estimados con esfuerzo completo y con un chico constante (60 %):

| Calidad | OVR | Perfecto | Constante |
|---|---|---|---|
| Bronce I · II · III | 40 · 45 · 50 | — · 1 · 3 meses | — · 2 · 5 meses |
| Plata I · II · III | 55 · 59 · 63 | 5 · 7 · 9 meses | 8 · 12 · 15 meses |
| Oro I · II · III | 67 · 71 · 75 | 12 · 14 · 17 meses | 19 · 24 · 29 meses |
| Edición Club | 80 | 21 meses | 3 años |
| Leyenda | 90 | 2 años y medio | 4 años |

  `rarezaDeOvr` pasa a devolver calidad y división (`{ calidad: 'plata', division: 2 }`); los cortes viven en un solo lugar.
- **Siempre una barra.** Debajo de la carta: «Plata II · te faltan 2 de OVR para Plata III», y en cada stat una barrita con lo que lleva hacia su próximo +1. Así una semana sin +1 igual muestra avance.
- **Actualización de los lunes.** Tabla `carta_semana (jugador_id, lunes, con, tec, tir, tac, fis, act, xp jsonb, edicion)`, única por `(jugador_id, lunes)`, sin escritura directa. `actualizar_mi_carta()` (la llama la Vitrina al abrir) procesa en orden las semanas cerradas que falten desde la última guardada (desde el alta del jugador en el club) y devuelve la carta y la anterior. Lo calcula la base: nadie se pone 99 desde el navegador y es la misma carta en cualquier celular. Las constantes (escala, costo, metas semanales, cortes) se espejan en JS con test de contrato, y un test compara la cuenta de JS con la de SQL sobre las mismas semanas sintéticas.
- **El +1 en verde.** Si la carta cambió desde la última que vio ese celular (`localStorage`, sólo para animar), aparece «Se actualizó tu carta» y cada stat que subió muestra un «+1» verde que sube despacio, de a una stat, y el número cambia al terminar. Un cambio de división tiene su propio momento (el marco cambia de color). Con «reducir movimiento», sin animación: sólo el texto.
- **Ediciones especiales por logros** (una semana, guardada en `carta_semana.edicion`): «En llamas» (racha de 10), «Récord» (marca personal), «Volvió» (vuelta de lesión) y «Destacado» (3 reconocimientos en la semana). Cambian el marco y llevan su etiqueta arriba; las stats son las mismas. Si coinciden, gana la más rara (orden fijo en `carta.js`).
- **Escenario.** La carta va sobre el escenario del prototipo (la cancha de fondo, con los reflectores) con el fondo por defecto. Elegir fondos y pegar stickers sigue en la 2b.

## Base de datos (migración 0072, `/nueva-migracion`)

- `cierre_practica (plantel_id, fecha, cerrado_por, cerrado_en)`, PK `(plantel_id, fecha)`. Lo lee el cuerpo técnico del plantel.
- `movimiento_puntos` (arriba) y `uso_ia` (sólo la Edge Function con service role).
- `cerrar_practica(p_plantel_id, p_fecha, p_reconocimientos jsonb)`: sólo cuerpo técnico del plantel; `p_fecha` hoy o ayer (hora de Argentina); requiere asistencia tomada ese día. Guarda los reconocimientos con la lógica de `guardar_reconocimientos`, marca el cierre y acredita los movimientos de ese día y de los días sin cerrar de los 7 anteriores. Idempotente.
- `mis_puntos()`: el jugador ve su saldo y los últimos 30 movimientos (fecha, motivo, puntos, tipo de reconocimiento si aplica), **sin autor**. `puntos_del_plantel(p_plantel_id)`: el profe ve el saldo de cada chico de su plantel. La coordinación pura no ve nada.
- `carta_semana` y `actualizar_mi_carta()` (arriba); el profe del plantel lee la carta actual de sus chicos, la coordinación pura no.
- Backup antes del `db push`. Verificación: `tests/verificarPuntos.sql` y `tests/verificarCarta.sql` (arranca en 40, +1 como máximo por semana, no baja, idempotente) (idempotencia, motivo y referencia únicos, coordinador sin acceso, jugador sólo lo suyo).

## Jugador

En `/jugador/vitrina`: el saldo grande («120 pts») y la lista «Cómo los ganaste» (`+10 · Defensa · 28/11`, `+15 · Racha de 5 · 27/11`, `+15 · Marca personal en sprint · 20/11`, `+20 · Volviste · 18/11`). La vuelta de lesión no dice qué lesión. Sin datos: «Todavía no ganaste puntos: venir a entrenar ya suma».

## Privacidad (en la misma tarea que la Edge Function)

Aviso de privacidad: §2 (puntos y su motivo), §4 (quién ve los puntos), §6 (**Google Gemini, plan gratis**: qué sale, que va sin nombres, que en ese plan Google puede usarlo para mejorar sus productos y que no se guarda en la app). Sube `VERSION_LEGAL`.

## Pruebas

`node --test`: `anonimizar.js` (nombres, apellidos, apodos, tildes y mayúsculas, ausentes, palabras sospechosas, y **ningún nombre del plantel queda en la salida** con un plantel sintético grande), `carta.js` (esfuerzo semanal, costo creciente, tope +1, nunca baja, calidad y división, edición que gana), `puntos.js` (racha, marca personal contra el margen) y los contratos (`PUNTOS_POR_MOTIVO` y motivos contra 0072, límite de la nota). Vitest: el +1 animado sólo cuando cambió la carta (y sin animación con «reducir movimiento»), la barra hacia la próxima división, Hoy cambia la acción, vista previa, propuestas con tilde, carga manual cuando la función falla, saldo y movimientos en la Vitrina. La validación de la Edge Function (rechazar nombres, descartar tipos y jugadores inventados, largo) vive en `supabase/functions/nota-rapida/validar.js`, JS plano probado con `node --test`; la función sólo verifica sesión y tope y llama al modelo. `tests/verificarPuntos.sql` en el SQL Editor.

## Orden

Primero la carta que progresa (es un arreglo de la fase 1 y destraba pasar `pruebas` a `main`); después puntos, «Cerrar la práctica» y la Edge Function. Puede ir en dos migraciones (0072 carta, 0073 puntos y cierre) para aplicar la primera antes.
