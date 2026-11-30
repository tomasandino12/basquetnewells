import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIAS_ENTRE_CAMBIOS, TOPE_BYTES, TOPE_KB, diaDelProximoCambioSiSubeAhora, diaEnArgentina, diaYMes, motivoDeRechazoDelArchivo,
  proximoCambio, puedeCambiar, rutaDeFoto,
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

test('fotoDeCarta: la ruta es <club>/<jugador>, sin extensión', () => {
  assert.equal(rutaDeFoto('c1', 'j1'), 'c1/j1');
});

test('fotoDeCarta: el día de Argentina de un instante (la base lo cuenta en esa zona)', () => {
  // 02:30 UTC del 29/11 todavía es el 28 a la noche en Buenos Aires (UTC−3).
  assert.equal(diaEnArgentina('2026-11-29T02:30:00.000Z'), '2026-11-28');
  assert.equal(diaEnArgentina(new Date('2026-11-29T15:00:00.000Z')), '2026-11-29');
  assert.equal(diaEnArgentina(null), null);
  assert.equal(diaEnArgentina('no es una fecha'), null);
});

test('fotoDeCarta: «28/05» desde AAAA-MM-DD, y null si no es un día', () => {
  assert.equal(diaYMes('2027-05-28'), '28/05');
  assert.equal(diaYMes('2027-5-28'), null);
  assert.equal(diaYMes(null), null);
  assert.equal(diaYMes(undefined), null);
});

test('fotoDeCarta: si sube hoy, la próxima vez es dentro de 180 días (en fecha argentina)', () => {
  assert.equal(diaDelProximoCambioSiSubeAhora('2026-11-29T15:00:00.000Z'), '2027-05-28');
  // A las 01:00 UTC es todavía el día anterior en Argentina: el aviso cuenta con el día de acá.
  assert.equal(diaDelProximoCambioSiSubeAhora('2026-11-29T01:00:00.000Z'), '2027-05-27');
  assert.equal(diaYMes(diaDelProximoCambioSiSubeAhora('2026-11-29T15:00:00.000Z')), '28/05');
});

test('fotoDeCarta: el archivo tiene que ser webp, PNG o JPEG, no vacío y de hasta 300 KB', () => {
  const ok = { type: 'image/webp', size: TOPE_BYTES };
  assert.equal(motivoDeRechazoDelArchivo(ok), null);
  assert.equal(motivoDeRechazoDelArchivo({ ...ok, size: TOPE_BYTES + 1 }), 'PESADA');
  assert.equal(motivoDeRechazoDelArchivo({ ...ok, size: 0 }), 'VACIA');
  assert.equal(motivoDeRechazoDelArchivo({ ...ok, type: 'image/jpeg' }), null);
  assert.equal(motivoDeRechazoDelArchivo({ ...ok, type: 'image/png' }), null);
  assert.equal(motivoDeRechazoDelArchivo({ ...ok, type: 'image/heic' }), 'TIPO');
  assert.equal(motivoDeRechazoDelArchivo({ ...ok, type: 'image/gif' }), 'TIPO');
  assert.equal(motivoDeRechazoDelArchivo({ ...ok, type: '' }), 'TIPO');
  assert.equal(motivoDeRechazoDelArchivo(null), 'TIPO');
});
