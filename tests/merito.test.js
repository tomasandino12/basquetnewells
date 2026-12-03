import { test } from 'node:test';
import assert from 'node:assert/strict';
import { manoCaliente } from '../src/data/merito.js';

// Una sesión de tiro con una sola posición. 20 intentos: lejos de la muestra chica (UMBRAL_INTENTOS = 10).
const ses = (n, anotados, intentos = 20) => ({ sesionId: `s${n}`, fecha: `2026-11-${String(n).padStart(2, '0')}`, anotados, intentos });

// Tres sesiones al 50 %: el promedio propio contra el que se mide lo que sigue.
const BASE = [ses(1, 10), ses(2, 10), ses(3, 10)];

test('4 seguidas sobre el promedio propio → activa', () => {
  // 60 % > 50 %, 70 % > 52,5 %, 75 % > 56 %, 80 % > 59,2 %.
  const filas = [...BASE, ses(4, 12), ses(5, 14), ses(6, 15), ses(7, 16)];
  assert.deepEqual(manoCaliente(filas), { activa: true, sesiones: 4 });
});

test('una debajo corta la racha', () => {
  const filas = [...BASE, ses(4, 12), ses(5, 8), ses(6, 15), ses(7, 16)];
  assert.deepEqual(manoCaliente(filas), { activa: false, sesiones: 2 });
  // La última debajo: no hay racha, aunque las anteriores venían bien.
  assert.deepEqual(manoCaliente([...BASE, ses(4, 12), ses(5, 14), ses(6, 15), ses(7, 16), ses(8, 5)]), { activa: false, sesiones: 0 });
});

test('las de muestra chica no cuentan', () => {
  // Un 5 de 5 no suma a la racha…
  assert.deepEqual(manoCaliente([...BASE, ses(4, 12), ses(5, 14), ses(6, 15), ses(7, 5, 5)]), { activa: false, sesiones: 3 });
  // …ni un 0 de 4 la corta.
  assert.deepEqual(manoCaliente([...BASE, ses(4, 12), ses(5, 14), ses(6, 15), ses(7, 16), ses(8, 0, 4)]), { activa: true, sesiones: 4 });
});

test('con menos de 3 previas no hay promedio', () => {
  // Seis sesiones subiendo: las tres primeras no tienen contra qué compararse.
  const filas = [ses(1, 10), ses(2, 12), ses(3, 14), ses(4, 16), ses(5, 18), ses(6, 19)];
  assert.deepEqual(manoCaliente(filas), { activa: false, sesiones: 3 });
});

test('suma las posiciones de una misma sesión y no cuenta los pares sin dato', () => {
  // La sesión 4 tiene dos posiciones de 10 (6 + 6 = 60 %) y una sin intentos, que no suma ni la vuelve muestra chica.
  const s4 = [
    { sesionId: 's4', fecha: '2026-11-04', anotados: 6, intentos: 10 },
    { sesionId: 's4', fecha: '2026-11-04', anotados: 6, intentos: 10 },
    { sesionId: 's4', fecha: '2026-11-04', anotados: null, intentos: null },
  ];
  assert.deepEqual(manoCaliente([...BASE, ...s4, ses(5, 14), ses(6, 15), ses(7, 16)]), { activa: true, sesiones: 4 });
});

test('ordena por fecha aunque las filas lleguen desordenadas', () => {
  const filas = [ses(7, 16), ses(1, 10), ses(5, 14), ses(3, 10), ses(6, 15), ses(2, 10), ses(4, 12)];
  assert.equal(manoCaliente(filas).activa, true);
});

test('sin filas no hay mérito', () => {
  assert.deepEqual(manoCaliente(null), { activa: false, sesiones: 0 });
  assert.deepEqual(manoCaliente([]), { activa: false, sesiones: 0 });
});
