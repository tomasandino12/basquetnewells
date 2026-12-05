import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DIAS_PARA_CUBRIR, ERRORES_DE_PROTECTOR, MAX_PROTECTORES } from '../src/data/economia.js';
import { RACHA_CADA } from '../src/data/puntos.js';

/**
 * El protector de racha (0083) vive en la base y su regla de racha también en JS: un día cubierto no corta ni suma
 * (racha_dias en SQL; presenciaDeRacha de constancia.js y rachasCumplidas de puntos.js). Este test lee la migración
 * y fija que las cuentas de racha lean racha_dias, que la asistencia exponga `cubierto` sin dejar de ser falta, y
 * compara la ventana, los errores y el candado con su espejo. Los casos de la regla los prueban constancia.test.js,
 * puntos.test.js y tests/verificarProtector.sql.
 */

const sql = readFileSync('supabase/migrations/0083_protector_de_racha.sql', 'utf8')
  .replace(/\r\n/g, '\n')
  .replace(/--[^\n]*/g, '');

const funcion = (nombre) => {
  const m = sql.match(new RegExp(`create (or replace )?function ${nombre}\\([\\s\\S]*?\\$fn\\$([\\s\\S]*?)\\$fn\\$`));
  assert.ok(m, `no encontré la función ${nombre}`);
  return m[2];
};

const constante = (cuerpo, nombre) => {
  const m = cuerpo.match(new RegExp(`${nombre} constant integer := (\\d+);`));
  assert.ok(m, `no encontré ${nombre}`);
  return Number(m[1]);
};

test('contrato protector 0083: un día cubierto es null para la racha (sólo si era falta)', () => {
  const r = funcion('racha_dias');
  assert.match(r, /when d\.vino is false and exists \(/);
  assert.match(r, /p\.usado_en = d\.fecha\) then null/);
  assert.match(r, /from public\.carta_asistencia_dias\(/);
});

test('contrato protector 0083: las cuentas de racha leen racha_dias; la CON y la vuelta de lesión no', () => {
  assert.match(funcion('puntos_rachas'), /public\.racha_dias\(p_jugador, date '1900-01-01', p_hasta\)/);
  assert.doesNotMatch(funcion('puntos_rachas'), /carta_asistencia_dias/);
  const edicion = funcion('carta_edicion');
  assert.match(edicion, /from public\.racha_dias\(p_jugador, date '1900-01-01', v_fin\) d\s+where d\.vino is not null/);
  // «Volvió» mira el primer presente: un día cubierto no es presente, así que sigue leyendo la asistencia.
  assert.match(edicion, /from public\.carta_asistencia_dias\(p_jugador, l\.hasta, v_fin\) d/);
  assert.doesNotMatch(sql, /create or replace function carta_asistencia_dias/);
  assert.doesNotMatch(sql, /create or replace function carta_esfuerzos/);
});

test('contrato protector 0083: mi_asistencia expone `cubierto` y `vino` sigue siendo el de la asistencia', () => {
  const m = funcion('mi_asistencia');
  assert.match(m, /'cubierto', d\.vino is false and exists \(/);
  assert.match(m, /'vino', d\.vino,/);
});

test('contrato protector 0083: ventana, puntos de racha y errores con su espejo', () => {
  const usar = funcion('usar_protector');
  assert.equal(constante(usar, 'c_dias_para_cubrir'), DIAS_PARA_CUBRIR);
  assert.equal(constante(usar, 'c_racha_cada'), RACHA_CADA);
  assert.match(funcion('protector_faltas_cubribles'), new RegExp(`p_hoy - ${DIAS_PARA_CUBRIR - 1}, p_hoy`));
  assert.equal(constante(funcion('tienda_estado'), 'c_max_protectores'), MAX_PROTECTORES);
  const lanzados = new Set([...usar.matchAll(/raise exception '(\w+)'/g)].map((m) => m[1]));
  assert.deepEqual([...lanzados].sort(), [...ERRORES_DE_PROTECTOR].sort());
});

test('contrato protector 0083: usar_protector arranca por mi_jugador(), no recibe jugador y la prueba no escribe', () => {
  const usar = funcion('usar_protector');
  assert.match(sql, /create function usar_protector\(p_fecha date\)\s+returns jsonb[\s\S]*?security definer\s+set search_path = ''/);
  assert.match(usar, /v_jugador uuid := public\.mi_jugador\(\);/);
  assert.match(usar, /if v_jugador is null then\s+return null;/);
  assert.match(usar, /pg_advisory_xact_lock\(hashtextextended\('economia:' \|\| v_jugador::text, 0\)\)/);
  const prueba = usar.indexOf('if v_prueba then');
  assert.ok(prueba > 0 && prueba < usar.indexOf('update public.protector_racha'), 'la cuenta de prueba sale antes de escribir');
  assert.ok(prueba < usar.indexOf('insert into public.movimiento_puntos'));
  assert.match(sql, /revoke execute on function racha_dias\(uuid, date, date\)\s+from public, anon, authenticated;/);
  assert.match(sql, /revoke execute on function protector_faltas_cubribles\(uuid, date\)\s+from public, anon, authenticated;/);
  assert.match(sql, /grant execute on function usar_protector\(date\)\s+to authenticated;/);
  assert.match(sql, /create unique index protector_racha_dia_cubierto\s+on protector_racha \(jugador_id, usado_en\) where usado_en is not null;/);
});
