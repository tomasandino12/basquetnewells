import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BUCKET_DE_FOTOS, DIAS_ENTRE_CAMBIOS, ERRORES_DE_SACAR, ERRORES_DE_SUBIDA, MINUTOS_PARA_SUBIR, TIPO_DE_FOTO,
  TOPE_BYTES, TOPE_KB, rutaDeFoto,
} from '../src/data/fotoDeCarta.js';

/**
 * La foto de la carta la gobierna la base (0074: el plazo, el tope y quién ve qué) y su espejo vive en
 * src/data/fotoDeCarta.js. Este test lee la migración y compara el plazo, el tope, el tipo, el bucket, la
 * ventana, la ruta y los códigos de error, y fija lo que 0074 promete sobre privacidad: bucket privado,
 * foto_de_carta cerrada, sin policy de borrado.
 *
 * Modelo: tests/contratoPuntos.test.js.
 */

const leer = (ruta) => readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n');
const sql = leer('supabase/migrations/0074_foto_de_carta.sql').replace(/--[^\n]*/g, '');
const verificacion = leer('tests/verificarFoto.sql');

/** El cuerpo de `create [or replace] function nombre(`, hasta el `$fn$;` que lo cierra. */
function cuerpoDe(nombre) {
  const m = new RegExp(`create (or replace )?function ${nombre}\\(`).exec(sql);
  assert.ok(m, `no encontré "create function ${nombre}(" en 0074: ¿cambió la migración?`);
  const hasta = sql.indexOf('\n$fn$;', m.index);
  assert.ok(hasta > m.index, `no encontré el cierre de ${nombre}`);
  return sql.slice(m.index, hasta);
}

function constante(nombre) {
  const valores = [...sql.matchAll(new RegExp(`\\b${nombre}\\s+constant\\s+integer\\s*:=\\s*(\\d+);`, 'g'))]
    .map((m) => Number(m[1]));
  assert.ok(valores.length, `0074 no declara ${nombre}`);
  return valores;
}

const insertDelBucket = () => {
  const m = sql.match(/insert into storage\.buckets \(([^)]+)\)\s*values \(([^;]+)\);/);
  assert.ok(m, 'no encontré el insert del bucket');
  const columnas = m[1].split(',').map((c) => c.trim());
  // Los valores, sin cortar por la coma de adentro del array.
  const valores = m[2].replace(/\)$/, '').match(/array\[[^\]]*\]|'[^']*'|[^,]+/g).map((v) => v.trim());
  assert.equal(valores.length, columnas.length);
  return Object.fromEntries(columnas.map((c, i) => [c, valores[i]]));
};

test('contratoFoto: el plazo de subir_mi_foto es DIAS_ENTRE_CAMBIOS (180)', () => {
  assert.equal(DIAS_ENTRE_CAMBIOS, 180);
  assert.deepEqual(constante('c_dias_entre_cambios'), [DIAS_ENTRE_CAMBIOS]);
  const cuerpo = cuerpoDe('subir_mi_foto');
  assert.match(cuerpo, /make_interval\(days => c_dias_entre_cambios\)/);
  assert.doesNotMatch(cuerpo, /interval '\d+ days'/, 'el plazo tiene que salir de la constante');
});

test('contratoFoto: el bucket es privado, con el tope de TOPE_KB (300) y sólo TIPO_DE_FOTO', () => {
  assert.equal(TOPE_KB, 300);
  const bucket = insertDelBucket();
  assert.equal(bucket.id, `'${BUCKET_DE_FOTOS}'`);
  assert.equal(bucket.name, `'${BUCKET_DE_FOTOS}'`);
  assert.equal(bucket.public, 'false');
  const tope = bucket.file_size_limit.match(/^(\d+) \* 1024$/);
  assert.ok(tope, `file_size_limit es "${bucket.file_size_limit}"`);
  assert.equal(Number(tope[1]), TOPE_KB);
  assert.equal(Number(tope[1]) * 1024, TOPE_BYTES);
  assert.equal(bucket.allowed_mime_types, `array['${TIPO_DE_FOTO}']`);
});

test('contratoFoto: todas las referencias al bucket son BUCKET_DE_FOTOS', () => {
  const nombres = [...sql.matchAll(/bucket_id = '([^']+)'/g)].map((m) => m[1]);
  assert.ok(nombres.length >= 5);
  assert.deepEqual([...new Set(nombres)], [BUCKET_DE_FOTOS]);
});

test('contratoFoto: la ventana para subir es MINUTOS_PARA_SUBIR', () => {
  assert.deepEqual(constante('c_minutos_para_subir'), [MINUTOS_PARA_SUBIR]);
  assert.match(cuerpoDe('sellar_foto_de_carta'), /make_interval\(mins => c_minutos_para_subir\)/);
});

test('contratoFoto: la ruta generada es la de rutaDeFoto', () => {
  assert.match(sql, /ruta text generated always as \(club_id::text \|\| '\/' \|\| jugador_id::text \|\| '\.webp'\) stored/);
  assert.equal(rutaDeFoto('C', 'J'), 'C/J.webp');
});

test('contratoFoto: subir_mi_foto y sacar_foto_de_carta levantan los códigos de fotoDeCarta.js', () => {
  const codigos = (cuerpo) => [...cuerpo.matchAll(/raise exception '([A-Z_]+)'/g)].map((m) => m[1]);
  assert.deepEqual(codigos(cuerpoDe('subir_mi_foto')), [...ERRORES_DE_SUBIDA]);
  assert.deepEqual(codigos(cuerpoDe('sacar_foto_de_carta')), [...ERRORES_DE_SACAR]);
  assert.match(cuerpoDe('subir_mi_foto'), /'FOTO_EN_PLAZO' using errcode = 'P0001',\s+detail = /);
});

test('contratoFoto: foto_de_carta queda cerrada (sin grants ni policies) y con su sello', () => {
  assert.match(sql, /alter table foto_de_carta enable row level security;/);
  assert.match(sql, /revoke all on foto_de_carta from public, anon, authenticated;/);
  assert.doesNotMatch(sql, /grant\s+[^;]*\bon\s+(table\s+)?foto_de_carta\b/i);
  assert.doesNotMatch(sql, /create\s+policy\s+\w+\s+on\s+foto_de_carta\b/i);
  assert.match(sql, /before insert or update on foto_de_carta\s+for each row execute function sellar_foto_de_carta\(\)/);
});

test('contratoFoto: nadie borra archivos desde la app y la limpieza es sólo del service role', () => {
  assert.doesNotMatch(sql, /for\s+(delete|all)\b/i);
  assert.match(sql, /revoke execute on function fotos_de_carta_para_borrar\(\)\s+from public, anon, authenticated;/);
  assert.match(sql, /grant execute on function fotos_de_carta_para_borrar\(\)\s+to service_role;/);
});

test('contratoFoto: las funciones corren como dueño con search_path vacío', () => {
  for (const nombre of ['subir_mi_foto', 'sacar_foto_de_carta', 'foto_de_carta_puede_ver', 'foto_de_carta_puede_subir',
    'fotos_de_carta_para_borrar']) {
    const cuerpo = cuerpoDe(nombre);
    assert.match(cuerpo, /security definer/, nombre);
    assert.match(cuerpo, /set search_path = ''/, nombre);
  }
  assert.match(cuerpoDe('sellar_foto_de_carta'), /set search_path = ''/);
});

test('contratoFoto: verificarFoto.sql espera el mismo tope, plazo y ventana', () => {
  assert.match(verificacion, new RegExp(`file_size_limit is distinct from ${TOPE_BYTES}\\b`));
  assert.match(verificacion, new RegExp(`now\\(\\) \\+ interval '${DIAS_ENTRE_CAMBIOS} days'`));
  assert.match(verificacion, new RegExp(`now\\(\\) \\+ interval '${MINUTOS_PARA_SUBIR} minutes'`));
  assert.match(verificacion, new RegExp(`array\\['${TIPO_DE_FOTO}'\\]`));
});
