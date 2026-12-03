import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DE_LAS_POLICIES, DEL_CUERPO_TECNICO, ESCRITURA_DEL_JUGADOR, FUNCIONES_OTORGADAS, LECTURA_DEL_JUGADOR,
} from '../src/data/accesoJugador.js';

/**
 * La frontera de datos del jugador (spec 2026-09-20, sección 3): no lee ninguna
 * tabla de dominio, sólo ejecuta funciones. Este test lee las migraciones 0029,
 * 0030, 0068 (constancia: prácticas y asistencia propia), 0070 (repaso de
 * jugadas) y 0071 (reconocimientos y misiones propias) y falla si alguien
 * otorga algo que no está declarado en src/data/accesoJugador.js (o declara algo que nadie otorga), o si la lectura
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
const sql0071 = leer('supabase/migrations/0071_reconocimientos.sql');
const sql0072 = leer('supabase/migrations/0072_carta_semana.sql');
const sql0073 = leer('supabase/migrations/0073_puntos_y_cierre.sql');
const sql0074 = leer('supabase/migrations/0074_foto_de_carta.sql');
const sql0075 = leer('supabase/migrations/0075_foto_de_carta_lectura.sql');
const sql0077 = leer('supabase/migrations/0077_coleccion_y_ruleta.sql');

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

/** Dónde buscar cada función de lectura: viven en 0030, 0068, 0069, 0070, 0071, 0072, 0073, 0074, 0075 y 0077 (en ese orden). */
const sqlDeLectura = `${sql0030}\n${sql0068}\n${sql0069}\n${sql0070}\n${sql0071}\n${sql0072}\n${sql0073}\n${sql0074}\n${sql0075}\n${sql0077}`;

const todasLasOtorgadas = () => [
  ...funcionesOtorgadas(sql0029),
  ...funcionesOtorgadas(sql0030),
  ...funcionesOtorgadas(sql0068),
  ...funcionesOtorgadas(sql0070),
  ...funcionesOtorgadas(sql0071),
  ...funcionesOtorgadas(sql0072),
  ...funcionesOtorgadas(sql0073),
  ...funcionesOtorgadas(sql0074),
  ...funcionesOtorgadas(sql0075),
  ...funcionesOtorgadas(sql0077),
];

test('los grant execute de 0029, 0030, 0068, 0070, 0071, 0072, 0073, 0074, 0075 y 0077 son exactamente los declarados', () => {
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

test('0071 sólo otorga permisos sobre reconocimiento_entrenamiento, sin update ni autoría', () => {
  const sql = sinComentarios(sql0071);
  const tablas = [...sql.matchAll(/grant\s+(?:select|insert|update|delete|all|truncate)\b[^;]*?\bon\s+(\w+)/gi)].map((m) => m[1]);
  assert.ok(tablas.length > 0);
  assert.deepEqual([...new Set(tablas)], ['reconocimiento_entrenamiento']);
  assert.doesNotMatch(sql, /grant\s+(?:update|all)\b[^;]*\bon\s+reconocimiento_entrenamiento/i);
  assert.doesNotMatch(sql, /grant\s+insert\s*\([^)]*creado_(por|en)/i);
  assert.doesNotMatch(sql, /on\s+(mision_jugador|previa_partido)\s+to/i);
});

test('0072 no otorga permisos sobre ninguna tabla (carta_semana queda cerrada) y sólo otorga las dos funciones de la carta', () => {
  const sql = sinComentarios(sql0072);
  assert.doesNotMatch(sql, /grant\s+(select|insert|update|delete|all|truncate)\b/i);
  assert.doesNotMatch(sql, /create\s+policy/i);
  assert.deepEqual(funcionesOtorgadas(sql0072), ['actualizar_mi_carta', 'carta_de_mis_jugadores']);
  assert.ok(ESCRITURA_DEL_JUGADOR.includes('actualizar_mi_carta'));
  assert.ok(DEL_CUERPO_TECNICO.includes('carta_de_mis_jugadores'));
});

test('0073 no otorga a authenticated nada sobre la libreta ni uso_ia, y sólo las tres funciones de puntos', () => {
  const sql = sinComentarios(sql0073);
  assert.doesNotMatch(sql, /grant\s+(select|insert|update|delete|all|truncate)\b[^;]*\bon\s+(movimiento_puntos|uso_ia)\b/i);
  const tablas = [...sql.matchAll(/grant\s+(?:select|insert|update|delete|all|truncate)\b[^;]*?\bon\s+(\w+)/gi)].map((m) => m[1]);
  assert.deepEqual([...new Set(tablas)], ['cierre_practica']);
  assert.doesNotMatch(sql, /grant\s+(?:insert|update|delete|all)\b[^;]*\bon\s+cierre_practica/i);
  assert.deepEqual(funcionesOtorgadas(sql0073).sort(), ['cerrar_practica', 'mis_puntos', 'puntos_del_plantel']);
  assert.ok(LECTURA_DEL_JUGADOR.includes('mis_puntos'));
  assert.ok(DEL_CUERPO_TECNICO.includes('cerrar_practica') && DEL_CUERPO_TECNICO.includes('puntos_del_plantel'));
});

test('0074 no otorga nada sobre tablas y sólo otorga subir, sacar y los dos helpers de las policies', () => {
  const sql = sinComentarios(sql0074);
  assert.doesNotMatch(sql, /grant\s+(select|insert|update|delete|all|truncate)\b/i);
  assert.deepEqual(funcionesOtorgadas(sql0074).sort(), [
    'foto_de_carta_puede_subir', 'foto_de_carta_puede_ver', 'sacar_foto_de_carta', 'subir_mi_foto',
  ]);
  assert.ok(ESCRITURA_DEL_JUGADOR.includes('subir_mi_foto'));
  assert.ok(DEL_CUERPO_TECNICO.includes('sacar_foto_de_carta'));
  assert.deepEqual([...DE_LAS_POLICIES].sort(), ['foto_de_carta_puede_subir', 'foto_de_carta_puede_ver']);
  // Las policies nuevas son sólo de storage.objects, de authenticated y del bucket de fotos.
  const policies = [...sql.matchAll(/create\s+policy\s+(\w+)\s+on\s+([\w.]+)([^;]*);/gi)];
  assert.equal(policies.length, 3);
  for (const [, nombre, tabla, cuerpo] of policies) {
    assert.equal(tabla, 'storage.objects', nombre);
    assert.match(cuerpo, /\bto authenticated\b/, nombre);
    assert.match(cuerpo, /bucket_id = 'fotos-de-carta'/, nombre);
  }
  assert.doesNotMatch(sql, /for\s+(delete|all)\b/i);
});

test('0075 no otorga nada sobre tablas ni crea policies, y sólo otorga mi_foto_de_carta y fotos_del_plantel', () => {
  const sql = sinComentarios(sql0075);
  assert.doesNotMatch(sql, /grant\s+(select|insert|update|delete|all|truncate)\b/i);
  assert.doesNotMatch(sql, /create\s+policy/i);
  assert.deepEqual(funcionesOtorgadas(sql0075).sort(), ['fotos_del_plantel', 'mi_foto_de_carta']);
  assert.ok(LECTURA_DEL_JUGADOR.includes('mi_foto_de_carta'));
  assert.ok(DEL_CUERPO_TECNICO.includes('fotos_del_plantel'));
  // La interna que cuenta "tiene foto" no se otorga a nadie.
  assert.match(sql, /revoke execute on function foto_de_carta_vigente\(uuid\)\s+from public, anon, authenticated;/);
});

test('0077 no otorga nada sobre tablas ni crea policies, y sólo otorga las cinco funciones del jugador', () => {
  const sql = sinComentarios(sql0077);
  assert.doesNotMatch(sql, /grant\s+(select|insert|update|delete|all|truncate)\b/i);
  assert.doesNotMatch(sql, /create\s+policy/i);
  const otorgadas = funcionesOtorgadas(sql0077).sort();
  assert.deepEqual(otorgadas, ['girar_ruleta', 'guardar_mi_escenario', 'mi_coleccion', 'mis_hitos_de_carta', 'ruleta_estado']);
  for (const f of otorgadas) {
    assert.ok(LECTURA_DEL_JUGADOR.includes(f) || ESCRITURA_DEL_JUGADOR.includes(f), f);
    assert.match(cuerpoDe(sql0077, f), /v_jugador uuid := public\.mi_jugador\(\);/, `${f} no arranca por mi_jugador()`);
  }
});

test('fotos_del_plantel chequea el plantel antes de leer y no devuelve la ruta', () => {
  const cuerpo = cuerpoDe(sql0075, 'fotos_del_plantel');
  assert.match(cuerpo, /security definer/);
  assert.match(cuerpo, /if not public\.puede_ver_plantel\(p_plantel_id\) then\s+return null;/);
  assert.doesNotMatch(cuerpo.slice(cuerpo.indexOf('jsonb_build_object')), /ruta/);
});

test('sacar_foto_de_carta chequea que quien llama escriba en un plantel del chico antes de tocar nada', () => {
  const cuerpo = cuerpoDe(sql0074, 'sacar_foto_de_carta');
  assert.match(cuerpo, /security definer/);
  assert.match(cuerpo, /public\.puede_escribir_plantel\(pe\.plantel_id\)[\s\S]*?raise exception 'SIN_PERMISO'/);
  assert.ok(cuerpo.indexOf("raise exception 'SIN_PERMISO'") < cuerpo.indexOf('update public.foto_de_carta'));
});

test('los helpers de las policies corren como dueño, con search_path vacío, y sólo devuelven un booleano', () => {
  for (const nombre of DE_LAS_POLICIES) {
    const cuerpo = cuerpoDe(sql0074, nombre);
    assert.match(cuerpo, /returns boolean/, nombre);
    assert.match(cuerpo, /security definer/, nombre);
    assert.match(cuerpo, /set search_path = ''/, nombre);
    assert.match(cuerpo, /pe\.hasta is null/, `${nombre}: sin pertenencia vigente nadie la ve ni la sube`);
  }
});

test('cerrar_practica y puntos_del_plantel chequean el plantel antes de hacer nada', () => {
  assert.match(cuerpoDe(sql0073, 'cerrar_practica'), /if not public\.puede_escribir_plantel\(p_plantel_id\) then\s+raise exception 'SIN_PERMISO'/);
  assert.match(cuerpoDe(sql0073, 'puntos_del_plantel'), /if not public\.puede_ver_plantel\(p_plantel_id\) then\s+return null;/);
});

test('actualizar_mi_carta no recibe nada del cliente; carta_de_mis_jugadores chequea el plantel antes de leer', () => {
  assert.match(cuerpoDe(sql0072, 'actualizar_mi_carta'), /actualizar_mi_carta\(\)\s+returns jsonb/);
  const cuerpo = cuerpoDe(sql0072, 'carta_de_mis_jugadores');
  assert.match(cuerpo, /if not public\.puede_ver_plantel\(p_plantel_id\) then\s+return null;/);
  assert.match(cuerpo, /security definer/);
});

test('mis_reconocimientos no devuelve autor, plantel ni origen; mis_misiones, ni comentario ni evaluador', () => {
  const salida = (cuerpo) => cuerpo.slice(cuerpo.indexOf('jsonb_build_object'), cuerpo.indexOf('from public.'));
  assert.doesNotMatch(salida(cuerpoDe(sql0071, 'mis_reconocimientos')), /creado_por|plantel_id|origen/);
  assert.doesNotMatch(salida(cuerpoDe(sql0071, 'mis_misiones')), /comentario|evaluado_por|creado_por/);
});

test('guardar_reconocimientos corre con los permisos de quien llama y chequea el plantel primero', () => {
  const cuerpo = cuerpoDe(sql0071, 'guardar_reconocimientos');
  assert.match(cuerpo, /security invoker/);
  assert.doesNotMatch(cuerpo, /security definer/);
  assert.match(cuerpo, /if not public\.puede_escribir_plantel\(p_plantel_id\) then\s+raise exception 'SIN_PERMISO'/);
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
