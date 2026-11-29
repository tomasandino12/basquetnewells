import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOPES_PREGUNTA, armarPregunta } from '../src/data/preguntaJugada.js';

test('arma la pregunta con las respuestas recortadas y la correcta en su lugar', () => {
  const r = armarPregunta({ enunciado: '  ¿A quién le pasa el 1?  ', opciones: [' Al 2 ', 'Al 3'], correcta: 1 });
  assert.deepEqual(r, { ok: true, pregunta: { enunciado: '¿A quién le pasa el 1?', opciones: ['Al 2', 'Al 3'], correcta: 1 } });
});

test('descarta las respuestas en blanco y corre la correcta', () => {
  const r = armarPregunta({ enunciado: 'P', opciones: ['', 'A', '  ', 'B'], correcta: 3 });
  assert.deepEqual(r.pregunta, { enunciado: 'P', opciones: ['A', 'B'], correcta: 1 });
});

test('sin pregunta o con menos de 2 respuestas no se arma', () => {
  assert.equal(armarPregunta({ enunciado: ' ', opciones: ['A', 'B'], correcta: 0 }).ok, false);
  const una = armarPregunta({ enunciado: 'P', opciones: ['A', ' '], correcta: 0 });
  assert.equal(una.ok, false);
  assert.match(una.error, /al menos 2/);
});

test('hay que marcar la correcta, y no puede ser una respuesta en blanco', () => {
  assert.match(armarPregunta({ enunciado: 'P', opciones: ['A', 'B'], correcta: null }).error, /correcta/);
  assert.match(armarPregunta({ enunciado: 'P', opciones: ['A', 'B', ''], correcta: 2 }).error, /correcta/);
});

test('respeta los topes de largo y de cantidad', () => {
  const largo = 'x'.repeat(TOPES_PREGUNTA.enunciado + 1);
  assert.equal(armarPregunta({ enunciado: largo, opciones: ['A', 'B'], correcta: 0 }).ok, false);
  const opcionLarga = 'x'.repeat(TOPES_PREGUNTA.opcion + 1);
  assert.equal(armarPregunta({ enunciado: 'P', opciones: ['A', opcionLarga], correcta: 0 }).ok, false);
  assert.equal(armarPregunta({ enunciado: 'P', opciones: ['A', 'B', 'C', 'D', 'E'], correcta: 0 }).ok, false);
  const justo = 'x'.repeat(TOPES_PREGUNTA.enunciado);
  assert.equal(armarPregunta({ enunciado: justo, opciones: ['A', 'B', 'C', 'D'], correcta: 3 }).ok, true);
});
