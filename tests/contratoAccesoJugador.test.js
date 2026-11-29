import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ESCRITURA_DEL_JUGADOR, FUNCIONES_OTORGADAS, LECTURA_DEL_JUGADOR } from '../src/data/accesoJugador.js';

/**
 * La frontera de datos del jugador (spec 2026-09-20, sección 3): no lee ninguna
 * tabla de dominio, sólo ejecuta funciones. Este test lee las migraciones 0029,
 * 0030, 0068 (constancia: prácticas y asistencia propia) y 0070 (repaso de
 * jugadas) y falla si alguien otorga algo que no está declarado en
 * src/data/accesoJugador.js (o declara algo que nadie otorga), o si la lectura
 * del jugador deja de pasar por mi_jugador().
 *
 * Modelo: tests/contratoMaterial.test.js.
 */

const leer = (ruta) => readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n');
const sql0029 = leer('supabase/migrations/0029_cuenta_jugador.sql');
const sql0030 = leer('supabase/migrations/0030_lectura_jugador.sql');
const sql0068 = leer('supabase/migrations/0068_constancia_jugador.sql');
// 0069 recrea mis_recursos y reemplaza mi_asistencia: sus cuerpos valen desde ahí.
const sql0069 = leer('supabase/migrations/0069_constancia_ajustes.sql');
const sql0070 = leer('supabase/migrations/0070_repaso_jugadas.sql');

/** Sin los comentarios de línea: un `grant` dentro de un comentario no otorga nada. */
const sinComentarios = (sql) => sql.replace(/--.*$/gm, '');

/** Nombres de las funciones con `grant execute on function nombre(...) to authenticated`. */
function funcionesOtorgadas(sql) {
  return [...sinComentarios(sql).matchAll(/grant\s+execute\s+on\s+function\s+([a-z_]+)\s*\([^)]*\)\s+to\s+([^;]+);/gi)]
    .filter((m) => /\bauthenticated\b/.test(m[2]))
    .map((m) => m[1]);
}

/**
 * El cuerpo de la ÚLTIMA definición de `nombre` (`create function` o `create or
 * replace function`), hasta el `$fn$;` que la cierra: la que queda en la base.
 */
function cuerpoDe(sql, nombre) {
  const definiciones = [...sql.matchAll(new RegExp(`create (or replace )?function ${nombre}\\(`, 'g'))];
  assert.ok(definiciones.length > 0, `no encontré "create function ${nombre}(": ¿cambió la migración?`);
  const desde = definiciones[definiciones.length - 1].index;
  const hasta = sql.indexOf('\n$fn$;', desde);
  assert.ok(hasta > desde, `no encontré el cierre de ${nombre}`);
  return sql.slice(desde, hasta);
}

const ordenados = (xs) => [...xs].sort();

/** Dónde buscar cada función de lectura: viven en 0030, 0068, 0069 y 0070 (en ese orden). */
const sqlDeLectura = `${sql0030}\n${sql0068}\n${sql0069}\n${sql0070}`;

const todasLasOtorgadas = () => [
  ...funcionesOtorgadas(sql0029),
  ...funcionesOtorgadas(sql0030),
  ...funcionesOtorgadas(sql0068),
  ...funcionesOtorgadas(sql0070),
];

test('los grant execute de 0029, 0030, 0068 y 0070 son exactamente los declarados', () => {
  assert.deepEqual(ordenados(todasLasOtorgadas()), ordenados(FUNCIONES_OTORGADAS));
});

test('0069 sólo vuelve a otorgar lo que recrea, y ya estaba declarado', () => {
  const otorgadas = funcionesOtorgadas(sql0069);
  assert.deepEqual(otorgadas, ['mis_recursos']);
  assert.ok(LECTURA_DEL_JUGADOR.includes('mis_recursos'));
  assert.match(sinComentarios(sql0069), /drop function mis_recursos\(\);/);
});

test('ninguna función se otorga dos veces', () => {
  const otorgadas = todasLasOtorgadas();
  assert.equal(new Set(otorgadas).size, otorgadas.length);
});

test('0068 no otorga ningún permiso sobre tablas ni crea policies', () => {
  const sql = sinComentarios(sql0068);
  assert.doesNotMatch(sql, /grant\s+(select|insert|update|delete|all|truncate)\b/i);
  assert.doesNotMatch(sql, /create\s+policy/i);
});

test('0070 sólo otorga permisos sobre pregunta_jugada (la del profe), nunca sobre practica_jugador', () => {
  const sql = sinComentarios(sql0070);
  const tablas = [...sql.matchAll(/grant\s+(?:select|insert|update|delete|all|truncate)\b[^;]*?\bon\s+(\w+)/gi)].map((m) => m[1]);
  assert.ok(tablas.length > 0);
  assert.deepEqual([...new Set(tablas)], ['pregunta_jugada']);
  assert.doesNotMatch(sql, /on\s+practica_jugador\s+to/i);
});

test('0030 no otorga ningún permiso sobre tablas ni crea policies', () => {
  const sql = sinComentarios(sql0030);
  assert.doesNotMatch(sql, /grant\s+(select|insert|update|delete|all|truncate)\b/i);
  assert.doesNotMatch(sql, /create\s+policy/i);
  assert.doesNotMatch(sql, /alter\s+table/i);
});

test('mi_jugador() no se otorga a nadie', () => {
  assert.ok(!funcionesOtorgadas(sql0030).includes('mi_jugador'));
  assert.match(sinComentarios(sql0030), /revoke\s+execute\s+on\s+function\s+mi_jugador\(\)\s+from\s+public,\s*anon,\s*authenticated/i);
});

for (const nombre of [...LECTURA_DEL_JUGADOR, ...ESCRITURA_DEL_JUGADOR]) {
  test(`${nombre}() corre como dueño, con search_path vacío, y arranca por mi_jugador()`, () => {
    const cuerpo = cuerpoDe(sqlDeLectura, nombre);
    assert.match(cuerpo, /security definer/);
    assert.match(cuerpo, /set search_path = ''/);
    assert.match(cuerpo, /v_jugador uuid := public\.mi_jugador\(\)/);
    assert.match(cuerpo, /if v_jugador is null then/);
  });
}

test('la lectura del jugador no toca las medidas corporales ni de otros chicos', () => {
  const lectura = LECTURA_DEL_JUGADOR.map((n) => cuerpoDe(sqlDeLectura, n)).join('\n');
  assert.doesNotMatch(lectura, /medicion_corporal/);
  // Todo lo que sale de una tabla con jugador_id se filtra por el propio.
  assert.doesNotMatch(lectura, /jugador_id\s*(<>|!=|in\s*\()/i);
});
