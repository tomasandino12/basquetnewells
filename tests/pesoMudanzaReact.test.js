import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

/**
 * Presupuesto de peso de /nueva (lo que baja el celular, comprimido, sin fuentes).
 * Medido el 04/11 con Plantel y la ficha: 268 kB de JS + 6 kB de CSS, contra ~560 kB
 * de la app vieja entera (ver docs/decisiones/mudanza-peso.md). Si crece más de
 * ~20% sin que se haya mudado nada nuevo, algo pesado entró de más.
 * 12/11: coordinación entera (7 pantallas: panorama con gráficos, profes, temporada, rubros,
 * finanzas, papeles y formularios) subió el total a 341 kB; el tope pasó de 330 a 360.
 *
 * 13/11: importar planillas y Datos (partidos, tiro, cargas y pruebas con sus gráficos) sumaron ~24 kB;
 * el tope pasó de 360 a 385. El lector de xlsx (~120 kB) no cuenta: es un trozo aparte que el celular
 * sólo baja cuando alguien sube una planilla (import dinámico), no al abrir la app. Otra prueba, abajo,
 * vigila que siga siendo así.
 *
 * 14/11: los cuatro tests de Medir (batería, salto con el marcador de cuadros, sprint con el
 * cronómetro de salida y Yo-Yo con los pitidos) dejaron de abrirse en la app de siempre: el total
 * llegó a ~400 kB y el tope pasó de 385 a 410.
 *
 * 16/11: cargar el plan de fuerza (resumen y videos) y armar la planilla de asistencia pasaron a React
 * (~5 kB); el tope pasó de 410 a 420. El lector de xlsx sigue siendo un trozo aparte.
 * 16/11: el editor de jugadas (cancha interactiva, pasos, deshacer, alta y borrado) dejó de abrirse en la
 * app de siempre: el total llegó a ~413 kB y el tope pasó de 410 a 420.
 * 16/11 (junta): cuenta y mails, planillas, ejercicios editables y editor de jugadas, todo junto, llegaron a
 * ~433 kB; el tope pasó de 420 a 440. Cada rama había medido sola.
 * 16/11 (portada): la portada de entrada con sus animaciones, el portal de familias, las guías de primer uso, el
 * reporte de errores y la edición de la ficha llegaron a ~441 kB; el tope pasó de 440 a 460.
 *
 * 28/11: la vitrina del jugador (prototipo con datos inventados, ~18 kB) suma al total, pero va en un trozo
 * aparte que se abre con la ruta /laboratorio/vitrina (import dinámico): el celular no lo baja al entrar a la
 * app, así que no cuenta, igual que el lector de xlsx. Otra prueba, abajo, vigila que siga siendo así.
 *
 * 29/11: la pregunta opcional del editor de jugadas (y «La repasé» con pregunta del jugador, de la
 * vitrina fase 1) llevaron el total a ~461 kB; el tope pasó de 460 a 470.
 *
 * 29/11: la Vitrina real del jugador (/jugador/carrera, ~7 kB) también es un trozo aparte (import dinámico en
 * rutas.tsx), con la carta que comparte con el prototipo: tampoco cuenta, y la prueba de abajo vigila que
 * la entrada no los importe de entrada. La tarjeta «Tu carta» de Inicio sólo suma el cálculo del OVR.
 *
 * 29/11 (foto de la carta): subir la foto sumó ~2 kB al cargador común (las consultas y el repositorio de la foto);
 * el tope pasó de 470 a 475. El armado de la foto (SubirFoto), el recorte (el paquete de MediaPipe, ~45 kB comprimido, y
 * su cargador del wasm, ~80 kB) y el .wasm (14,7 MB) son trozos aparte que se abren con la pantalla de subir foto (import
 * dinámico): el celular no los baja al abrir la app ni al abrir la Vitrina, así que no cuentan. El modelo (16 MB) ni
 * siquiera es JavaScript: está en /recorte y sólo se pide al elegir una foto. Otra prueba, abajo, vigila todo eso.
 *
 * 03/12 (sobre de subida): el sobre va en el trozo de la Vitrina, y `canvas-confetti` (~4 kB comprimido) es un trozo
 * aparte que el sobre baja recién al festejar (import dinámico en vitrina/confeti.ts): no cuenta, y la prueba de abajo
 * vigila que la entrada no lo traiga.
 *
 * 04/12 (créditos): la pantalla de créditos y licencias (/jugador/creditos, ~2 kB) es un trozo aparte (import dinámico
 * en rutas.tsx) que se baja sólo al abrirla desde el pie de Recursos: no cuenta. El enlace del pie sí (~0,4 kB).
 *
 * 05/12 (Tienda, E8): la Tienda semanal (/jugador/tienda, ~9 kB) es un trozo aparte (import dinámico en rutas.tsx)
 * que se baja sólo al abrirla: no cuenta. Compartir el sobre animado con la Vitrina hizo que Rollup renombrara los
 * trozos compartidos (`vitrina-` pasó a `useMovimientoReducido-`, y salieron `fondos-` y `economia-`) y la cuenta saltó
 * de 488 a 510 kB sin que la entrada creciera (+0,5 kB). Desde entonces vite.config.ts llama `vitrina-` a todo trozo
 * hecho sólo de código de la Vitrina, y la prueba de abajo vigila que la entrada nunca lo importe.
 *
 * 05/12 (ruleta v2, E9): la ruleta de Inicio abre sobres como la Tienda. Lo que comparten (el sobre animado con los
 * íconos que usan las dos) Rollup lo arma en un trozo `SobreConPremios-`, y el confetti quedó junto a dos íconos en
 * `confeti-`: no se llaman `vitrina-` porque llevan íconos de lucide. Los dos se bajan recién con la Tienda o la
 * ruleta (import dinámico): no cuentan, y la prueba de abajo vigila que la entrada no los importe.
 *
 * 05/12 (stickers NBA y holo, E10): los 29 ids nuevos viven en src/data/coleccion.js, que la entrada también usa: la
 * cuenta pasó de 488 a 489 kB. El ícono `Sparkles` del holo, compartido entre el cajón y el sobre, sacaba de su nombre
 * al trozo `vitrina-` (+5 kB a la cuenta sin que la entrada creciera): vite.config.ts lo cuenta como de la Vitrina.
 *
 * 06/12 (arte definitivo): abrir un sobre pasó a una pantalla completa propia (vitrina/PantallaDeSobre.tsx) que usan la
 * Tienda, la ruleta y la Vitrina. Rollup nombró el trozo compartido por ella (`PantallaDeSobre-`, donde quedó también el
 * import dinámico del confetti) y separó el ícono `Zap` que comparten la Tienda y la ruleta (`zap-`): los dos se bajan
 * recién con esas pantallas, no cuentan. Los 35 stickers NBA nuevos de coleccion.js sí cuentan (~0,5 kB).
 *
 * Mide web/dist, que sólo existe después de `npm --prefix web run build`: sin
 * armar, se saltea (Vercel la arma en el deploy, no en las pruebas).
 */

const PRESUPUESTO_KB = 475;
const DIST = 'web/dist/assets';
const LECTOR_XLSX = /^xlsx-/;
// El portal del jugador de laboratorio (datos inventados) también se abre con su ruta. El prototipo, la Vitrina real y la carta y el escenario que comparten (el trozo común toma el nombre de uno de ellos): todo se abre con su ruta.
// `vitrina-` es lo que la Vitrina y la ruleta comparten (catálogo de stickers, vitrina.css): el armado lo separa y sólo lo piden ellas.
const VITRINA = /^(VitrinaDelJugador|JugadorVitrina|CartaDeJugador|EscenarioDeCarta|LaboratorioJugador|vitrina)-/;
// Subir la foto: la pantalla, el recorte (MediaPipe) y el cargador de su wasm. Se bajan recién al tocar «Subir mi foto» y elegir una foto.
const FOTO = /^(SubirFoto|recorte|vision_wasm_internal|fotoDeCarta)-/;
// El confetti del sobre (y de la ruleta): se baja recién cuando hay algo que festejar.
const CONFETI = /^(confetti\.module|confeti)-/;
// La ruleta de la semana (Inicio del jugador, 04/12): la rueda animada se baja aparte, recién al abrir Inicio con cuenta de jugador.
const RULETA = /^RuletaDeLaSemana-/;
// Créditos y licencias: se baja recién al abrirla desde el pie de Recursos.
const CREDITOS = /^JugadorCreditos-/;
// La Tienda semanal del jugador: se baja recién al abrirla desde su pestaña. `SobreConPremios-` es lo que comparte con la
// ruleta (el sobre animado y sus íconos).
const TIENDA = /^(JugadorTienda|SobreConPremios|PantallaDeSobre|zap)-/;

test('lo que baja el celular de /nueva entra en el presupuesto', { skip: !existsSync(DIST) && 'web/dist no está armado' }, () => {
  const peso = readdirSync(DIST).filter((a) => /\.(js|css)$/.test(a) && !LECTOR_XLSX.test(a) && !VITRINA.test(a) && !FOTO.test(a) && !CONFETI.test(a) && !RULETA.test(a) && !CREDITOS.test(a) && !TIENDA.test(a))
    .reduce((suma, a) => suma + gzipSync(readFileSync(join(DIST, a)), { level: 9 }).length, 0);
  assert.ok(peso <= PRESUPUESTO_KB * 1024, `/nueva pesa ${(peso / 1024).toFixed(0)} kB comprimida (tope ${PRESUPUESTO_KB})`);
});

test('el lector de xlsx no se baja al abrir la app: sólo al subir una planilla', { skip: !existsSync(DIST) && 'web/dist no está armado' }, () => {
  const html = readFileSync('web/dist/index.html', 'utf8');
  assert.ok(!/xlsx/i.test(html), 'index.html no carga el lector de xlsx');
  const trozos = readdirSync(DIST).filter((a) => LECTOR_XLSX.test(a));
  assert.equal(trozos.length, 1, 'el lector de xlsx es un trozo aparte');
  const entrada = readdirSync(DIST).filter((a) => /^index-.*\.js$/.test(a)).map((a) => readFileSync(join(DIST, a), 'utf8')).join('\n');
  // Un import estático empezaría con «from"./xlsx-»; el dinámico sólo lo nombra dentro de la lista de precarga.
  assert.ok(!/from\s*["']\.\/xlsx-/.test(entrada), 'la entrada no importa el lector de xlsx de entrada');
});

test('la vitrina del jugador (prototipo) no se baja al abrir la app: sólo al entrar a su ruta', { skip: !existsSync(DIST) && 'web/dist no está armado' }, () => {
  const trozos = readdirSync(DIST).filter((a) => VITRINA.test(a));
  assert.ok(trozos.length >= 1, 'la vitrina es un trozo aparte');
  const entrada = readdirSync(DIST).filter((a) => /^index-.*\.js$/.test(a)).map((a) => readFileSync(join(DIST, a), 'utf8')).join('\n');
  assert.ok(!/from\s*["']\.\/VitrinaDelJugador-/.test(entrada), 'la entrada no importa la vitrina de entrada');
});

test('la Vitrina real del jugador no se baja al abrir la app: sólo al entrar a /jugador/carrera', { skip: !existsSync(DIST) && 'web/dist no está armado' }, () => {
  const trozos = readdirSync(DIST).filter((a) => /^JugadorVitrina-.*\.js$/.test(a));
  assert.equal(trozos.length, 1, 'la Vitrina real es un trozo aparte');
  const entrada = readdirSync(DIST).filter((a) => /^index-.*\.js$/.test(a)).map((a) => readFileSync(join(DIST, a), 'utf8')).join('\n');
  assert.ok(!/from\s*["']\.\/(JugadorVitrina|CartaDeJugador|EscenarioDeCarta)-/.test(entrada), 'la entrada no importa la Vitrina real ni su carta de entrada');
});

test('el recorte de la foto (MediaPipe, su wasm y el modelo) sólo se baja al elegir una foto, nunca al abrir la app ni la Vitrina', { skip: !existsSync(DIST) && 'web/dist no está armado' }, () => {
  const archivos = readdirSync(DIST);
  const leer = (patron) => archivos.filter((a) => patron.test(a)).map((a) => readFileSync(join(DIST, a), 'utf8')).join('\n');
  assert.equal(archivos.filter((a) => /^SubirFoto-.*\.js$/.test(a)).length, 1, 'subir foto es un trozo aparte');
  assert.equal(archivos.filter((a) => /^recorte-.*\.js$/.test(a)).length, 1, 'el recorte es un trozo aparte');
  const html = readFileSync('web/dist/index.html', 'utf8');
  assert.ok(!/recorte|vision_wasm|SubirFoto|tflite/i.test(html), 'index.html no precarga nada de la foto');
  const entrada = leer(/^index-.*\.js$/);
  assert.ok(!/ImageSegmenter|vision_wasm_internal|selfie_multiclass/.test(entrada), 'la entrada no trae MediaPipe ni nombra su wasm o el modelo');
  assert.ok(!/from\s*["']\.\/(SubirFoto|recorte|vision_wasm_internal)-/.test(entrada), 'la entrada no importa la foto de entrada');
  // (el armado deja el import dinámico entre comillas simples, dobles o invertidas)
  // La Vitrina sólo nombra a SubirFoto en un import dinámico; SubirFoto, sólo al recorte.
  const vitrina = leer(/^JugadorVitrina-.*\.js$/);
  assert.ok(!/from\s*["']\.\/(SubirFoto|recorte)-/.test(vitrina), 'la Vitrina no importa SubirFoto ni el recorte de entrada');
  assert.ok(/import\(["'`]\.\/SubirFoto-/.test(vitrina), 'la Vitrina abre SubirFoto con un import dinámico');
  const subir = leer(/^SubirFoto-.*\.js$/);
  assert.ok(!/from\s*["']\.\/recorte-/.test(subir), 'SubirFoto no importa el recorte de entrada');
  assert.ok(/import\(["'`]\.\/recorte-/.test(subir), 'SubirFoto baja el recorte recién al elegir una foto');
  // El paquete sólo está en el trozo del recorte; el .wasm y el modelo se publican con la app y se piden a nuestro dominio.
  assert.ok(/ImageSegmenter/.test(leer(/^recorte-.*\.js$/)));
  assert.ok(existsSync('web/dist/recorte/selfie_multiclass_256x256.tflite'), 'el modelo se publica junto a la app');
  assert.ok(archivos.some((a) => /^vision_wasm_internal-.*\.wasm$/.test(a)), 'el .wasm se publica junto a la app');
});

test('el confetti no está en la entrada: la Vitrina lo baja recién al festejar', { skip: !existsSync(DIST) && 'web/dist no está armado' }, () => {
  const archivos = readdirSync(DIST);
  const leer = (patron) => archivos.filter((a) => patron.test(a)).map((a) => readFileSync(join(DIST, a), 'utf8')).join('\n');
  assert.equal(archivos.filter((a) => /^confetti\.module-.*\.js$/.test(a)).length, 1, 'el confetti es un trozo aparte');
  assert.ok(!/confetti/i.test(readFileSync('web/dist/index.html', 'utf8')), 'index.html no precarga el confetti');
  const entrada = leer(/^index-.*\.js$/);
  assert.ok(!/confetti\.module-/.test(entrada), 'la entrada no nombra el trozo del confetti');
  assert.ok(!/transferControlToOffscreen/.test(entrada), 'la entrada no trae el código de canvas-confetti');
  // La Vitrina, la ruleta y la Tienda comparten vitrina/confeti.ts: el armado lo deja en un trozo `vitrina-` (vite.config.ts),
  // y el import dinámico vive ahí.
  const quienesLoUsan = leer(/^(JugadorVitrina|RuletaDeLaSemana|JugadorTienda|SobreConPremios|PantallaDeSobre|vitrina|confeti)-.*\.js$/);
  assert.ok(!/from\s*["']\.\/confetti\.module-/.test(quienesLoUsan), 'ni la Vitrina ni la ruleta importan el confetti de entrada');
  assert.ok(/import\(["'`]\.\/confetti\.module-/.test(quienesLoUsan), 'el confetti se abre con un import dinámico');
});

test('la Tienda y los trozos de la Vitrina no se bajan al abrir la app: ni index.html ni la entrada los importan', { skip: !existsSync(DIST) && 'web/dist no está armado' }, () => {
  const archivos = readdirSync(DIST);
  assert.equal(archivos.filter((a) => /^JugadorTienda-.*\.js$/.test(a)).length, 1, 'la Tienda es un trozo aparte');
  assert.ok(!/(JugadorTienda|SobreConPremios|PantallaDeSobre|confeti|vitrina)-[^"']*\.js/.test(readFileSync('web/dist/index.html', 'utf8')), 'index.html no precarga la Tienda ni un trozo de la Vitrina');
  // Lo que la entrada importa de entrada, y lo que eso importa: nada de eso puede ser un `vitrina-` (se descontaría del peso).
  const vistos = new Set();
  const pendientes = archivos.filter((a) => /^index-.*\.js$/.test(a));
  while (pendientes.length) {
    const a = pendientes.pop();
    if (vistos.has(a)) continue;
    vistos.add(a);
    for (const [, hijo] of readFileSync(join(DIST, a), 'utf8').matchAll(/from\s*["']\.\/([^"']+\.js)["']/g)) pendientes.push(hijo);
  }
  const malos = [...vistos].filter((a) => VITRINA.test(a) || TIENDA.test(a) || CONFETI.test(a));
  assert.deepEqual(malos, [], 'la entrada no importa de entrada la Tienda ni un trozo de la Vitrina');
});
