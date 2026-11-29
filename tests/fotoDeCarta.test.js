import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIAS_ENTRE_CAMBIOS, TOPE_BYTES, TOPE_KB, proximoCambio, puedeCambiar, rutaDeFoto,
} from '../src/data/fotoDeCarta.js';

const subida = '2026-11-29T15:00:00.000Z';

test('fotoDeCarta: el plazo es de 180 días y el tope de 300 KB', () => {
  assert.equal(DIAS_ENTRE_CAMBIOS, 180);
  assert.equal(TOPE_KB, 300);
  assert.equal(TOPE_BYTES, 307200);
});

test('fotoDeCarta: el próximo cambio es 180 días justos después de la subida', () => {
  assert.equal(proximoCambio(subida).toISOString(), '2027-05-28T15:00:00.000Z');
  assert.equal(proximoCambio(new Date(subida)).toISOString(), '2027-05-28T15:00:00.000Z');
});

test('fotoDeCarta: sin subida no hay próximo cambio', () => {
  assert.equal(proximoCambio(null), null);
  assert.equal(proximoCambio(undefined), null);
  assert.equal(proximoCambio('no es una fecha'), null);
});

test('fotoDeCarta: no muta la fecha que recibe', () => {
  const fecha = new Date(subida);
  proximoCambio(fecha);
  assert.equal(fecha.toISOString(), subida);
});

test('fotoDeCarta: plazo: antes de 180 días no, justo a los 180 sí', () => {
  const foto = { subidaEn: subida, sacada: false };
  assert.equal(puedeCambiar(foto, '2026-11-30T15:00:00.000Z'), false);
  assert.equal(puedeCambiar(foto, '2027-05-28T14:59:59.999Z'), false);
  assert.equal(puedeCambiar(foto, '2027-05-28T15:00:00.000Z'), true);
  assert.equal(puedeCambiar(foto, '2028-01-01T00:00:00.000Z'), true);
});

test('fotoDeCarta: plazo: la primera y la que sacó el profe, en el momento', () => {
  assert.equal(puedeCambiar(null, '2026-11-29T15:00:01.000Z'), true);
  assert.equal(puedeCambiar({ subidaEn: subida, sacada: true }, '2026-11-29T15:00:01.000Z'), true);
});

test('fotoDeCarta: plazo: sin la hora actual no adivina', () => {
  assert.throws(() => puedeCambiar({ subidaEn: subida, sacada: false }, null), TypeError);
});

test('fotoDeCarta: la ruta es <club>/<jugador>.webp', () => {
  assert.equal(rutaDeFoto('c1', 'j1'), 'c1/j1.webp');
});
