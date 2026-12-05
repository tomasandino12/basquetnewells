import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STICKERS } from '../src/data/coleccion.js';
import {
  CALIDADES_DE_SOBRE, CATALOGO, COMPENSACION_POR_RAREZA, MAX_PROTECTORES, NOMBRE_DE_TITULO, PROBABILIDADES, RAREZAS_DE_ITEM,
} from '../src/data/economia.js';

/**
 * La economía vive en la base (0080: la que sortea y cobra) y su espejo en src/data/economia.js. Este test lee la
 * migración y compara el catálogo, las probabilidades, las compensaciones y el tope de protectores, y fija lo que
 * promete sobre privacidad: tablas de chicos cerradas y RPC que arrancan por mi_jugador().
 *
 * Modelo: tests/contratoColeccion.test.js.
 */

const sql = readFileSync('supabase/migrations/0080_economia_coleccion.sql', 'utf8')
  .replace(/\r\n/g, '\n')
  .replace(/--[^\n]*/g, '');

const bloque = (desde, hasta) => {
  const i = sql.indexOf(desde);
  assert.ok(i >= 0, `no encontré «${desde}»`);
  return sql.slice(i, sql.indexOf(hasta, i));
};

const funcion = (nombre) => {
  const m = sql.match(new RegExp(`create (or replace )?function ${nombre}\\([\\s\\S]*?\\$fn\\$([\\s\\S]*?)\\$fn\\$`));
  assert.ok(m, `no encontré la función ${nombre}`);
  return m[2];
};

test('contrato economía: el catálogo de 0080 es CATALOGO, en el mismo orden', () => {
  const seed = bloque('insert into coleccionable', ';');
  const filas = [...seed.matchAll(/\('(\w+)', '([a-z0-9-]+)', '(\w+)', '(\w+)'\)/g)]
    .map(([, tipo, id, rareza, origen]) => ({ tipo, id, rareza, origen }));
  assert.deepEqual(filas, CATALOGO.map((c) => ({ ...c })));
});

test('contrato economía: los stickers de coleccion.js son los del catálogo, con la misma rareza', () => {
  const delCatalogo = new Map(CATALOGO.filter((c) => c.tipo === 'sticker').map((c) => [c.id, c.rareza]));
  assert.equal(delCatalogo.size, STICKERS.length);
  for (const s of STICKERS) assert.equal(delCatalogo.get(s.id), s.rareza, s.id);
});

test('contrato economía: cada título tiene su nombre', () => {
  const titulos = CATALOGO.filter((c) => c.tipo === 'titulo').map((c) => c.id).sort();
  assert.deepEqual(Object.keys(NOMBRE_DE_TITULO).sort(), titulos);
});

test('contrato economía: probabilidades por calidad y compensaciones', () => {
  const cuerpo = funcion('sobre_probabilidades');
  for (const c of CALIDADES_DE_SOBRE) {
    const m = cuerpo.match(new RegExp(`when '${c}' then array\\[(\\d+), (\\d+), (\\d+), (\\d+)\\]`));
    assert.ok(m, c);
    assert.deepEqual(m.slice(1).map(Number), RAREZAS_DE_ITEM.map((r) => PROBABILIDADES[c][r]), c);
  }
  const comp = funcion('sobre_compensacion');
  for (const r of RAREZAS_DE_ITEM) {
    assert.match(comp, new RegExp(`when '${r}' then ${COMPENSACION_POR_RAREZA[r]}\\b`), r);
  }
  assert.match(funcion('puntos_validos'), new RegExp(`'duplicado' then p_puntos in \\(${RAREZAS_DE_ITEM.map((r) => COMPENSACION_POR_RAREZA[r]).join(', ')}\\)`));
});

test('contrato economía: tope de protectores', () => {
  assert.match(funcion('sellar_protector_racha'), new RegExp(`c_max constant integer := ${MAX_PROTECTORES};`));
});

test('contrato economía: las tablas de chicos quedan cerradas y sin policies', () => {
  for (const t of ['coleccion_jugador', 'sobre_jugador', 'compra', 'buff_jugador', 'protector_racha']) {
    assert.match(sql, new RegExp(`alter table ${t} enable row level security;`), t);
    assert.match(sql, new RegExp(`revoke all on ${t} from public, anon, authenticated;`), t);
    assert.doesNotMatch(sql, new RegExp(`grant [^;]* on ${t}\\b`), t);
    assert.doesNotMatch(sql, new RegExp(`create policy \\w+ on ${t}\\b`), t);
  }
});

test('contrato economía: las RPC arrancan por mi_jugador() y la de prueba exige la cuenta de prueba', () => {
  for (const f of ['mis_sobres', 'abrir_sobre', 'abrir_sobre_de_prueba', 'guardar_mi_vitrina', 'mi_coleccion']) {
    const cuerpo = funcion(f);
    assert.match(cuerpo, /v_jugador uuid := public\.mi_jugador\(\);/, f);
    assert.match(cuerpo, /security definer|if v_jugador is null/, f);
  }
  assert.match(funcion('abrir_sobre_de_prueba'), /not public\.es_cuenta_de_prueba\(v_jugador\)/);
});

test('contrato economía: lo de mérito no entra al sorteo', () => {
  const pool = funcion('sobre_pool');
  assert.match(pool, /c\.origen = 'sobre'/);
  assert.match(pool, /c\.origen <> 'merito'/);
});
