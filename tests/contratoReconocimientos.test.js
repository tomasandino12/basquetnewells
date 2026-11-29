import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ORIGENES_DE_RECONOCIMIENTO, TIPOS_DE_RECONOCIMIENTO, NOMBRES_DE_RECONOCIMIENTO } from '../src/data/reconocimientos.js';

/**
 * Las listas de `tipo` y `origen` viven en los check de 0071 (los hace cumplir
 * la base) y en src/data/reconocimientos.js (lo que ofrece la pantalla y lo que
 * aceptará la nota rápida con IA). Si se desincronizan, la pantalla ofrece algo
 * que la base rechaza o al revés. Además fija lo que la migración promete
 * sobre privacidad: el coordinador puro no lee ninguna fila.
 *
 * Modelo: tests/contratoAsistencia.test.js.
 */

const sql = readFileSync('supabase/migrations/0071_reconocimientos.sql', 'utf8')
  .replace(/\r\n/g, '\n')
  .replace(/--[^\n]*/g, '');
const ordenados = (xs) => [...xs].sort();

/** El texto entre el paréntesis que abre en `ancla` y el que lo cierra. */
function parentesisDe(texto, ancla) {
  const desde = texto.indexOf(ancla);
  assert.ok(desde >= 0, `no encontré "${ancla}" en 0071_reconocimientos.sql: ¿cambió la migración?`);
  let i = texto.indexOf('(', desde);
  const inicio = i + 1;
  for (let nivel = 0; i < texto.length; i++) {
    if (texto[i] === '(') nivel++;
    if (texto[i] === ')' && --nivel === 0) return texto.slice(inicio, i);
  }
  throw new Error(`paréntesis sin cerrar después de "${ancla}"`);
}

const lista = (ancla) => [...parentesisDe(sql, ancla).matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);

test('los tipos de la migración son los de src/data/reconocimientos.js', () => {
  assert.deepEqual(ordenados(lista('check (tipo in')), ordenados(TIPOS_DE_RECONOCIMIENTO));
});

test('los orígenes de la migración son los de src/data/reconocimientos.js', () => {
  assert.deepEqual(ordenados(lista('check (origen in')), ordenados(ORIGENES_DE_RECONOCIMIENTO));
});

test('cada tipo tiene su nombre para mostrar, y no sobra ninguno', () => {
  assert.deepEqual(ordenados(Object.keys(NOMBRES_DE_RECONOCIMIENTO)), ordenados(TIPOS_DE_RECONOCIMIENTO));
});

test('un reconocimiento por chico, día y tipo', () => {
  assert.match(sql, /unique \(jugador_id, fecha, tipo\)/);
});

test('la lectura es la de asistencia_ver: puede_ver_plantel, sin rama del coordinador', () => {
  const policy = sql.slice(sql.indexOf('create policy reconocimiento_ver'), sql.indexOf(';', sql.indexOf('create policy reconocimiento_ver')));
  assert.match(policy, /for select using \(puede_ver_plantel\(plantel_id\)\)/);
  assert.doesNotMatch(sql, /es_coordinador_de/);
});

test('tabla nueva con el patrón de 0026: RLS, revoke all y grants por columna, sin update', () => {
  assert.match(sql, /alter table reconocimiento_entrenamiento enable row level security;/);
  assert.match(sql, /revoke all on reconocimiento_entrenamiento from public, anon, authenticated;/);
  assert.match(sql, /grant insert \(club_id, plantel_id, jugador_id, fecha, tipo, mensaje, origen\)\s+on reconocimiento_entrenamiento to authenticated;/);
  assert.doesNotMatch(sql, /grant update[^;]*reconocimiento_entrenamiento/);
  assert.match(sql, /create trigger reconocimiento_sellar/);
});

test('nada se le otorga a anon', () => {
  assert.doesNotMatch(sql, /grant[^;]*\bto\s+[^;]*\banon\b/i);
});
