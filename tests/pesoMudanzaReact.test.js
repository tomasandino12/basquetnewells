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
 * 29/11: la Vitrina real del jugador (/jugador/vitrina, ~7 kB) también es un trozo aparte (import dinámico en
 * rutas.tsx), con la carta que comparte con el prototipo: tampoco cuenta, y la prueba de abajo vigila que
 * la entrada no los importe de entrada. La tarjeta «Tu carta» de Inicio sólo suma el cálculo del OVR.
 *
 * Mide web/dist, que sólo existe después de `npm --prefix web run build`: sin
 * armar, se saltea (Vercel la arma en el deploy, no en las pruebas).
 */

const PRESUPUESTO_KB = 470;
const DIST = 'web/dist/assets';
const LECTOR_XLSX = /^xlsx-/;
// El prototipo, la Vitrina real y la carta y el escenario que comparten (el trozo común toma el nombre de uno de ellos): todo se abre con su ruta.
const VITRINA = /^(VitrinaDelJugador|JugadorVitrina|CartaDeJugador|EscenarioDeCarta)-/;

test('lo que baja el celular de /nueva entra en el presupuesto', { skip: !existsSync(DIST) && 'web/dist no está armado' }, () => {
  const peso = readdirSync(DIST).filter((a) => /\.(js|css)$/.test(a) && !LECTOR_XLSX.test(a) && !VITRINA.test(a))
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

test('la Vitrina real del jugador no se baja al abrir la app: sólo al entrar a /jugador/vitrina', { skip: !existsSync(DIST) && 'web/dist no está armado' }, () => {
  const trozos = readdirSync(DIST).filter((a) => /^JugadorVitrina-.*\.js$/.test(a));
  assert.equal(trozos.length, 1, 'la Vitrina real es un trozo aparte');
  const entrada = readdirSync(DIST).filter((a) => /^index-.*\.js$/.test(a)).map((a) => readFileSync(join(DIST, a), 'utf8')).join('\n');
  assert.ok(!/from\s*["']\.\/(JugadorVitrina|CartaDeJugador|EscenarioDeCarta)-/.test(entrada), 'la entrada no importa la Vitrina real ni su carta de entrada');
});
