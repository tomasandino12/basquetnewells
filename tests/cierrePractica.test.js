import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  asistenciaTomada,
  diaParaCerrar,
  esFechaCerrable,
  filasDeCierre,
  mensajeConEtiqueta,
  partirConResaltado,
  prepararNota,
  presentesDelDia,
} from '../src/data/cierrePractica.js';

const HOY = '2026-11-30';
const AYER = '2026-11-29';
const tomado = (fecha) => ({ fecha, hubo: true, filas: [{ jugadorId: 'j1', estado: 'presente' }] });

// Nombres inventados: nunca datos de chicos reales.
const PLANTEL = [
  { id: 'j1', nombreLimpio: 'Acosta, Bruno', nombreClave: 'acosta bruno' },
  { id: 'j2', nombreLimpio: 'Benítez, Tomás', nombreClave: 'benitez tomas' },
  { id: 'j3', nombreLimpio: 'Cabrera, Luis', nombreClave: 'cabrera luis' },
];

test('esFechaCerrable: sólo hoy y ayer', () => {
  assert.equal(esFechaCerrable(HOY, HOY), true);
  assert.equal(esFechaCerrable(AYER, HOY), true);
  assert.equal(esFechaCerrable('2026-11-28', HOY), false);
  assert.equal(esFechaCerrable('2026-12-01', HOY), false);
  assert.equal(esFechaCerrable('', HOY), false);
  assert.equal(esFechaCerrable(undefined, HOY), false);
});

test('asistenciaTomada: hace falta que hubo entrenamiento y al menos una fila', () => {
  assert.equal(asistenciaTomada(tomado(HOY)), true);
  assert.equal(asistenciaTomada({ fecha: HOY, hubo: false, filas: [] }), false);
  assert.equal(asistenciaTomada({ fecha: HOY, hubo: true, filas: [] }), false);
  assert.equal(asistenciaTomada(null), false);
});

test('diaParaCerrar: hoy con asistencia y sin cerrar', () => {
  assert.deepEqual(diaParaCerrar([tomado(HOY)], [], HOY), { fecha: HOY, esHoy: true });
});

test('diaParaCerrar: sin asistencia hoy pero con la de ayer sin cerrar, ofrece ayer', () => {
  assert.deepEqual(diaParaCerrar([tomado(AYER)], [], HOY), { fecha: AYER, esHoy: false });
});

test('diaParaCerrar: lo cerrado no se vuelve a ofrecer, y sin asistencia no hay nada', () => {
  assert.equal(diaParaCerrar([tomado(HOY)], [{ fecha: HOY }], HOY), null);
  assert.equal(diaParaCerrar([], [], HOY), null);
  assert.equal(diaParaCerrar([{ fecha: HOY, hubo: false, filas: [] }], [], HOY), null);
});

test('diaParaCerrar: hoy cerrado y ayer sin cerrar ofrece ayer; el más nuevo gana si están los dos', () => {
  assert.deepEqual(diaParaCerrar([tomado(HOY), tomado(AYER)], [{ fecha: HOY }], HOY), { fecha: AYER, esHoy: false });
  assert.deepEqual(diaParaCerrar([tomado(HOY), tomado(AYER)], [], HOY), { fecha: HOY, esHoy: true });
});

test('presentesDelDia: sólo los presentes, no los que faltaron ni los justificados', () => {
  const dia = { fecha: HOY, hubo: true, filas: [
    { jugadorId: 'j1', estado: 'presente' }, { jugadorId: 'j2', estado: 'ausente' }, { jugadorId: 'j3', estado: 'justificada' },
  ] };
  assert.deepEqual(presentesDelDia(dia), ['j1']);
  assert.deepEqual(presentesDelDia(null), []);
});

test('prepararNota: la salida no tiene nombres ni apellidos, y las etiquetas son las de los presentes', () => {
  const nota = prepararNota('Bruno defendió muy bien. Benítez no vino pero Cabrera corrió mucho.', PLANTEL, ['j1', 'j3']);
  for (const palabra of ['Bruno', 'Acosta', 'Benítez', 'Benitez', 'Tomás', 'Cabrera', 'Luis']) {
    assert.ok(!nota.texto.includes(palabra), `quedó ${palabra} en: ${nota.texto}`);
  }
  assert.equal(nota.texto, 'Jugador 1 defendió muy bien. Jugador 2 no vino pero Jugador 3 corrió mucho.');
  assert.deepEqual(nota.etiquetas, ['Jugador 1', 'Jugador 3']);
  assert.deepEqual(nota.ausentesNombrados.map((a) => a.id), ['j2']);
});

test('prepararNota: sin nombres, no hay etiquetas para mandar', () => {
  assert.deepEqual(prepararNota('Hoy se trabajó muy bien en equipo.', PLANTEL, ['j1']).etiquetas, []);
});

test('prepararNota: marca la palabra con mayúscula que no reconoce (un apodo)', () => {
  const nota = prepararNota('Hoy Juancito corrió y Bruno defendió.', PLANTEL, ['j1']);
  assert.deepEqual(nota.sospechosas, ['Juancito']);
  assert.ok(nota.texto.includes('Juancito'));
});

test('partirConResaltado: los pedazos juntos son el mismo texto y marcan cada aparición', () => {
  const texto = 'Hoy Juancito corrió. Juancito defendió, juancito ayudó.';
  const pedazos = partirConResaltado(texto, ['Juancito']);
  assert.equal(pedazos.map((p) => p.texto).join(''), texto);
  assert.deepEqual(pedazos.filter((p) => p.sospechosa).map((p) => p.texto), ['Juancito', 'Juancito', 'juancito']);
  assert.deepEqual(partirConResaltado('sin marcas', []), [{ texto: 'sin marcas', sospechosa: false }]);
  assert.deepEqual(partirConResaltado('', ['x']), []);
});

test('mensajeConEtiqueta: detecta «Jugador N» y «Jugador ?» en un mensaje para el chico', () => {
  assert.equal(mensajeConEtiqueta('Bien ahí, Jugador 2'), true);
  assert.equal(mensajeConEtiqueta('Jugador ? corrió'), true);
  assert.equal(mensajeConEtiqueta('Muy buena defensa hoy'), false);
  assert.equal(mensajeConEtiqueta(''), false);
});

test('filasDeCierre: origen ia / profe, mensaje vacío como null y el del profe pisa al de la IA', () => {
  const { filas, ok } = filasDeCierre(
    [{ jugadorId: 'j1', tipo: 'defensa', mensaje: ' Gran defensa ' }, { jugadorId: 'j2', tipo: 'esfuerzo', mensaje: '' }],
    [{ jugadorId: 'j1', tipo: 'defensa', mensaje: 'A mano' }, { jugadorId: 'j3', tipo: 'liderazgo', mensaje: '' }],
  );
  assert.equal(ok, true);
  assert.deepEqual(filas, [
    { jugadorId: 'j2', tipo: 'esfuerzo', mensaje: null, origen: 'ia' },
    { jugadorId: 'j1', tipo: 'defensa', mensaje: 'A mano', origen: 'profe' },
    { jugadorId: 'j3', tipo: 'liderazgo', mensaje: null, origen: 'profe' },
  ]);
});

test('filasDeCierre: devuelve los errores de validarFilasDeReconocimiento (mensaje largo)', () => {
  const r = filasDeCierre([{ jugadorId: 'j1', tipo: 'defensa', mensaje: 'x'.repeat(141) }], []);
  assert.equal(r.ok, false);
  assert.match(r.errores[0], /140/);
});
