import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BUCKET_DE_FOTOS, DIAS_ENTRE_CAMBIOS, ERRORES_DE_SACAR, ERRORES_DE_SUBIDA, MINUTOS_PARA_SUBIR, TIPO_DE_FOTO, TIPOS_DE_FOTO,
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
// 0076 cambia los tipos del bucket y la ruta (sin extensión): manda sobre lo que dice 0074.
const sql76 = leer('supabase/migrations/0076_foto_de_carta_formatos.sql').replace(/--[^\n]*/g, '');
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

// 0075 (mi_foto_de_carta) cuenta el próximo cambio con la misma regla que subir_mi_foto: misma
// constante, mismo intervalo y la misma fecha (hora de Argentina, AAAA-MM-DD) que el detail de FOTO_EN_PLAZO.
const sql0075 = leer('supabase/migrations/0075_foto_de_carta_lectura.sql').replace(/--[^\n]*/g, '');

function cuerpoDe0075(nombre) {
  const m = new RegExp(`create (or replace )?function ${nombre}\\(`).exec(sql0075);
  assert.ok(m, `no encontré "create function ${nombre}(" en 0075`);
  return sql0075.slice(m.index, sql0075.indexOf('\n$fn$;', m.index));
}

test('contratoFoto: mi_foto_de_carta (0075) usa el mismo plazo y la misma fecha que subir_mi_foto', () => {
  const valores = [...sql0075.matchAll(/\bc_dias_entre_cambios\s+constant\s+integer\s*:=\s*(\d+);/g)].map((m) => Number(m[1]));
  assert.deepEqual(valores, [DIAS_ENTRE_CAMBIOS]);
  const cuerpo = cuerpoDe0075('mi_foto_de_carta');
  assert.doesNotMatch(cuerpo, /interval '\d+ days'/, 'el plazo tiene que salir de la constante');
  const fecha = /to_char\(\(v_foto\.subida_en \+ make_interval\(days => c_dias_entre_cambios\)\)\s+at time zone 'America\/Argentina\/Buenos_Aires', 'YYYY-MM-DD'\)/;
  assert.match(cuerpo, fecha);
  assert.match(cuerpoDe('subir_mi_foto'), fecha);
  assert.match(cuerpo, /v_foto\.subida_en \+ make_interval\(days => c_dias_entre_cambios\) > now\(\)/);
  assert.match(cuerpoDe('subir_mi_foto'), /v_foto\.subida_en \+ make_interval\(days => c_dias_entre_cambios\) > now\(\)/);
  // Sin cuenta de jugador, null como las otras del jugador.
  assert.match(cuerpo, /if v_jugador is null then\s+return null;/);
});

test('contratoFoto: "tiene foto" (0075) pide lo mismo que ver el archivo en 0074', () => {
  const cuerpo = cuerpoDe0075('foto_de_carta_vigente');
  assert.match(cuerpo, /f\.sacada_en is null/);
  assert.match(cuerpo, /pe\.club_id = f\.club_id and pe\.hasta is null/);
  assert.match(cuerpo, /coalesce\(o\.updated_at, o\.created_at\) >= f\.subida_en/);
  assert.match(cuerpo, new RegExp(`o\\.bucket_id = '${BUCKET_DE_FOTOS}'`));
});

test('contratoFoto: el bucket es privado, con el tope de TOPE_KB (300); 0074 lo abrió sólo a TIPO_DE_FOTO', () => {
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

const listaSql = (tipos) => `array[${tipos.map((t) => `'${t}'`).join(', ')}]`;

test('contratoFoto: 0076 deja el bucket en TIPOS_DE_FOTO (webp primero) sin tocar el tope ni la privacidad', () => {
  assert.equal(TIPOS_DE_FOTO[0], TIPO_DE_FOTO);
  assert.deepEqual([...TIPOS_DE_FOTO].sort(), ['image/jpeg', 'image/png', 'image/webp']);
  const m = sql76.match(/update storage\.buckets\s+set allowed_mime_types = (array\[[^\]]+\])\s+where id = '([^']+)';/);
  assert.ok(m, 'no encontré el update del bucket en 0076');
  assert.equal(m[1], listaSql(TIPOS_DE_FOTO));
  assert.equal(m[2], BUCKET_DE_FOTOS);
  assert.doesNotMatch(sql76, /file_size_limit|public\s*=/);
  assert.doesNotMatch(sql76, /create\s+policy|grant\s/i);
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

test('contratoFoto: la ruta generada (sin extensión desde 0076) es la de rutaDeFoto', () => {
  assert.match(sql, /ruta text generated always as \(club_id::text \|\| '\/' \|\| jugador_id::text \|\| '\.webp'\) stored/);
  assert.match(sql76, /alter column ruta set expression as \(club_id::text \|\| '\/' \|\| jugador_id::text\);/);
  assert.equal(rutaDeFoto('C', 'J'), 'C/J');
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
  assert.ok(verificacion.includes(listaSql(TIPOS_DE_FOTO)), 'verificarFoto.sql no espera los tipos de TIPOS_DE_FOTO');
  assert.doesNotMatch(verificacion, /\|\| '\.webp'\s*;/, 'verificarFoto.sql todavía arma rutas con .webp');
});
