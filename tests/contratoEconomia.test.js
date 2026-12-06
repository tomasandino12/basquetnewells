import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { STICKERS, STICKERS_NEWELLS_0085 } from '../src/data/coleccion.js';
import {
  CALIDADES_DE_SOBRE, CATALOGO, COMPENSACION_POR_RAREZA, DIAS_DE_PUNTOS_X2, ERRORES_DE_ECONOMIA, GAJOS_V2, MAX_PROTECTORES,
  NOMBRE_DE_TITULO, PRECIO_DE_ITEM, PRECIO_DE_PROTECTOR, PRECIO_DE_SOBRE, PROBABILIDADES, RAREZAS_DE_ITEM, SOBRES_CON_SUERTE,
} from '../src/data/economia.js';

/**
 * La economía vive en la base (0080: la que sortea y cobra) y su espejo en src/data/economia.js. Este test lee la
 * migración y compara el catálogo, las probabilidades, las compensaciones y el tope de protectores, y fija lo que
 * promete sobre privacidad: tablas de chicos cerradas y RPC que arrancan por mi_jugador().
 *
 * 0081 (ruleta v2 y Tienda): gajos, precios, topes, días y errores, con el mismo criterio.
 *
 * Modelo: tests/contratoColeccion.test.js.
 */

const sql = readFileSync('supabase/migrations/0080_economia_coleccion.sql', 'utf8')
  .replace(/\r\n/g, '\n')
  .replace(/--[^\n]*/g, '');

// 0082 suma stickers al catálogo: el catálogo es el insert de 0080 y después el de 0082.
const sql82 = readFileSync('supabase/migrations/0082_stickers_nba.sql', 'utf8')
  .replace(/\r\n/g, '\n')
  .replace(/--[^\n]*/g, '');

// 0084 suma más NBA y los fondos de carta con imagen.
const sql84 = readFileSync('supabase/migrations/0084_arte_definitivo.sql', 'utf8')
  .replace(/\r\n/g, '\n')
  .replace(/--[^\n]*/g, '');

// 0085 saca 6 stickers del catálogo: lo que queda es 0080 + 0082 + 0084 menos esos ids.
const sql85 = readFileSync('supabase/migrations/0085_stickers_ronda_2.sql', 'utf8')
  .replace(/\r\n/g, '\n')
  .replace(/--[^\n]*/g, '');
const DESCARTADOS = [...sql85.match(/delete from public\.coleccionable[\s\S]*?;/)[0].matchAll(/'([a-z0-9-]+)'/g)]
  .map((x) => x[1]).filter((id) => id !== 'sticker');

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

const filasDelCatalogo = (texto) => {
  const i = texto.search(/insert into (public\.)?coleccionable/);
  assert.ok(i >= 0, 'no encontré el insert en coleccionable');
  return [...texto.slice(i, texto.indexOf(';', i)).matchAll(/\('(\w+)', '([a-z0-9-]+)', '(\w+)', '(\w+)'\)/g)]
    .map(([, tipo, id, rareza, origen]) => ({ tipo, id, rareza, origen }));
};

test('contrato economía: el catálogo de 0080 + 0082 + 0084, menos lo que saca 0085 y más lo que suma, es CATALOGO, en el mismo orden', () => {
  const deLaBase = [...filasDelCatalogo(sql), ...filasDelCatalogo(sql82), ...filasDelCatalogo(sql84)]
    .filter((f) => !(f.tipo === 'sticker' && DESCARTADOS.includes(f.id)));
  deLaBase.push(...filasDelCatalogo(sql85));
  assert.deepEqual(deLaBase, CATALOGO.map((c) => ({ ...c })));
});

test('el catálogo no tiene los stickers descartados', () => {
  assert.deepEqual(DESCARTADOS, ['estadio-cubierto', 'tablero-roto', 'cero-uno', 'mano-pelota', 'aro-y-red', 'basketball']);
  const ids = [
    ...CATALOGO.map((c) => c.id),
    ...STICKERS.map((s) => s.id),
    ...[...readFileSync('web/src/vitrina/catalogo.ts', 'utf8').matchAll(/^\s+'?([a-z0-9-]+)'?: \{/gm)].map((m) => m[1]),
  ];
  for (const id of DESCARTADOS) {
    assert.ok(!ids.includes(id), `${id} sigue en el catálogo`);
    assert.ok(!existsSync(`public/stickers/${id}.webp`), `${id}.webp sigue en public/stickers`);
  }
  // 0085 sólo borra (nada de grants ni de tablas nuevas) y deja prendido el trigger de sellado.
  assert.doesNotMatch(sql85, /(grant|create (table|function|policy))/);
  assert.match(sql85, /enable trigger coleccionable_sellar/);
});

test('contrato economía: 0085 suma 13 stickers ídolos de Newells (raros y épicos, de sobre) con su webp y su arte', () => {
  const nuevos = filasDelCatalogo(sql85);
  assert.equal(nuevos.length, 13);
  for (const f of nuevos) {
    assert.deepEqual([f.tipo, f.origen], ['sticker', 'sobre'], f.id);
    assert.ok(['raro', 'epico'].includes(f.rareza), f.id);
    assert.ok(existsSync(`public/stickers/${f.id}.webp`), `falta public/stickers/${f.id}.webp`);
  }
  assert.deepEqual(nuevos.map((f) => f.id), STICKERS_NEWELLS_0085.map((s) => s.id));
  // Los 13 y el id que ya existía (estrella-74, sólo cambia de dibujo): no se repite ninguno del catálogo anterior.
  const anteriores = new Set([...filasDelCatalogo(sql), ...filasDelCatalogo(sql82), ...filasDelCatalogo(sql84)].map((f) => f.id));
  for (const f of nuevos) assert.ok(!anteriores.has(f.id), `${f.id} ya estaba en el catálogo`);
  assert.ok(existsSync('public/stickers/estrella-74.webp'));
  assert.doesNotMatch(sql85.replace(/delete from[\s\S]*?;/g, ''), /(grant|create (table|function|policy))/);
});

test('contrato economía: 0084 sólo suma stickers de sobre y fondos de carta, sin grants ni funciones', () => {
  const nuevos = filasDelCatalogo(sql84);
  assert.ok(nuevos.length > 0);
  for (const f of nuevos) {
    if (f.tipo === 'sticker') assert.equal(f.origen, 'sobre', f.id);
    else assert.equal(f.tipo, 'fondo_carta', f.id);
  }
  assert.doesNotMatch(sql84, /(grant|create (table|function|policy))/);
});

test('contrato economía: 0082 sólo suma stickers de sobre (nada inicial ni de mérito) y no repite ids', () => {
  const nuevos = filasDelCatalogo(sql82);
  assert.ok(nuevos.length > 0);
  for (const f of nuevos) assert.deepEqual([f.tipo, f.origen], ['sticker', 'sobre'], f.id);
  const ids = CATALOGO.map((c) => `${c.tipo}:${c.id}`);
  assert.equal(new Set(ids).size, ids.length);
  assert.doesNotMatch(sql82, /(grant|create (table|function|policy))/);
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


/* ---------- 0081: ruleta v2 y Tienda ---------- */

const sql81 = readFileSync('supabase/migrations/0081_ruleta_v2_tienda.sql', 'utf8')
  .replace(/\r\n/g, '\n')
  .replace(/--[^\n]*/g, '');

const funcion81 = (nombre) => {
  const m = sql81.match(new RegExp(`create (or replace )?function ${nombre}\\([\\s\\S]*?\\$fn\\$([\\s\\S]*?)\\$fn\\$`));
  assert.ok(m, `no encontré la función ${nombre} en 0081`);
  return m[2];
};

const constante81 = (cuerpo, nombre) => {
  const m = cuerpo.match(new RegExp(`${nombre} constant integer := (\\d+);`));
  assert.ok(m, `no encontré ${nombre}`);
  return Number(m[1]);
};

test('contrato economía 0081: los gajos de ruleta_gajos son GAJOS_V2, en orden', () => {
  const filas = [...funcion81('ruleta_gajos').matchAll(/\((\d+), '(\w+)', (?:'([\w-]+)'|null::text)\)/g)]
    .map(([, n, tipo, id]) => ({ n: Number(n), tipo, id: id ?? null }));
  assert.deepEqual(filas.map((g) => g.n), GAJOS_V2.map((_, i) => i));
  assert.deepEqual(filas.map(({ tipo, id }) => ({ tipo, id })), GAJOS_V2.map((g) => ({ ...g })));
  assert.equal(constante81(funcion81('ruleta_girar'), 'c_total_gajos'), GAJOS_V2.length);
  // El random() de los giros de prueba también cubre los 8.
  for (const f of ['girar_ruleta', 'girar_ruleta_de_prueba']) {
    assert.match(funcion81(f), new RegExp(`floor\\(random\\(\\) \\* ${GAJOS_V2.length}\\)`), f);
  }
});

test('contrato economía 0081: precios de sobres, ítems, holo y protector', () => {
  const precio = funcion81('economia_precio');
  for (const c of CALIDADES_DE_SOBRE) assert.match(precio, new RegExp(`when '${c}' then ${PRECIO_DE_SOBRE[c]}\\b`), c);
  assert.match(precio, new RegExp(`p_tipo = 'protector' then ${PRECIO_DE_PROTECTOR}\\b`));
  assert.match(precio, /p_variante = 'holo' then public\.precio_de_rareza\('legendario'\)/);
  const porRareza = funcion81('precio_de_rareza');
  for (const r of RAREZAS_DE_ITEM) assert.match(porRareza, new RegExp(`when '${r}' then ${PRECIO_DE_ITEM[r]}\\b`), r);
});

test('contrato economía 0081: topes, días de Puntos x2 y sobres con suerte', () => {
  const girar = funcion81('ruleta_girar');
  assert.equal(constante81(girar, 'c_max_protectores'), MAX_PROTECTORES);
  assert.equal(constante81(girar, 'c_dias_de_puntos_x2'), DIAS_DE_PUNTOS_X2);
  assert.equal(constante81(girar, 'c_sobres_con_suerte'), SOBRES_CON_SUERTE);
  assert.equal(constante81(funcion81('comprar'), 'c_max_protectores'), MAX_PROTECTORES);
  assert.equal(constante81(funcion81('tienda_estado'), 'c_max_protectores'), MAX_PROTECTORES);
});

test('contrato economía 0081: los errores de comprar son los de ERRORES_DE_ECONOMIA', () => {
  const lanzados = new Set([...funcion81('comprar').matchAll(/raise exception '(\w+)'/g)].map((m) => m[1]));
  for (const e of lanzados) assert.ok(ERRORES_DE_ECONOMIA.includes(e), `${e} no está en ERRORES_DE_ECONOMIA`);
  for (const e of ['SALDO_INSUFICIENTE', 'TOPE_DE_PROTECTORES', 'FUERA_DE_ROTACION', 'YA_LO_TENES', 'NO_EXISTE']) {
    assert.ok(lanzados.has(e), `comprar no lanza ${e}`);
  }
});

test('contrato economía 0081: las RPC arrancan por mi_jugador(); la de prueba exige la cuenta de prueba', () => {
  for (const f of ['tienda_estado', 'comprar', 'girar_ruleta', 'girar_ruleta_de_prueba']) {
    assert.match(funcion81(f), /v_jugador uuid := public\.mi_jugador\(\);/, f);
    assert.match(funcion81(f), /if v_jugador is null/, f);
  }
  assert.match(funcion81('girar_ruleta_de_prueba'), /not public\.es_cuenta_de_prueba\(v_jugador\)/);
  for (const f of ['tienda_estado()', 'comprar(text, text, text)', 'girar_ruleta_de_prueba(integer)']) {
    assert.match(sql81, new RegExp(`grant execute on function ${f.replace(/[()]/g, '\\$&')}\\s+to authenticated;`), f);
  }
});

test('contrato economía 0081: la rotación sólo vende lo de origen sobre', () => {
  const rotacion = funcion81('tienda_rotacion');
  assert.doesNotMatch(rotacion, /'merito'|'inicial'/);
  assert.equal([...rotacion.matchAll(/c\.origen = 'sobre'/g)].length, 2);
});
