import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DIAS_HACIA_ATRAS, ERRORES_DE_CIERRE, MARGEN_DE_MARCA, MOTIVOS, PRUEBAS_CON_MARCA, PUNTOS_POR_MOTIVO, RACHA_CADA,
} from '../src/data/puntos.js';
import { EDICION_RACHA, EDICION_RECONOCIMIENTOS, ORDEN_DE_EDICIONES } from '../src/data/carta.js';
import { Z_CONFIANZA } from '../src/data/estadisticas.js';
import { G } from '../src/data/salto.js';

/**
 * La libreta de puntos vive en la base (0073, la que manda: nadie se suma puntos desde el navegador) y su
 * espejo en src/data/puntos.js. Este test lee la migración y compara motivos, valores, márgenes y
 * códigos de error, y fija lo que 0073 promete sobre privacidad: la libreta y uso_ia cerradas, el cierre
 * sólo lectura para el cuerpo técnico, mis_puntos sin autor.
 *
 * Modelo: tests/contratoCarta.test.js.
 */

const leer = (ruta) => readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n');
const sql = leer('supabase/migrations/0073_puntos_y_cierre.sql').replace(/--[^\n]*/g, '');
const verificacion = leer('tests/verificarPuntos.sql');

// Los motivos que sumaron migraciones posteriores: 0073 no los conoce, y el contrato de cada uno vive en el test de
// su migración (`ruleta`: tests/contratoColeccion.test.js, 0077).
const SUMADOS_DESPUES = ['ruleta'];
const MOTIVOS_DE_0073 = MOTIVOS.filter((m) => !SUMADOS_DESPUES.includes(m));
const PUNTOS_DE_0073 = Object.fromEntries(MOTIVOS_DE_0073.map((m) => [m, PUNTOS_POR_MOTIVO[m]]));

/** El cuerpo de `create [or replace] function nombre(`, hasta el `$fn$;` que lo cierra. */
function cuerpoDe(nombre) {
  const m = new RegExp(`create (or replace )?function ${nombre}\\(`).exec(sql);
  assert.ok(m, `no encontré "create function ${nombre}(" en 0073: ¿cambió la migración?`);
  const hasta = sql.indexOf('\n$fn$;', m.index);
  assert.ok(hasta > m.index, `no encontré el cierre de ${nombre}`);
  return sql.slice(m.index, hasta);
}

function constante(nombre) {
  const valores = [...sql.matchAll(new RegExp(`\\b${nombre}\\s+constant\\s+(?:integer|numeric)\\s*:=\\s*([^;]+);`, 'g'))]
    .map((m) => Number(m[1].trim()));
  assert.ok(valores.length, `0073 no declara ${nombre}`);
  return valores;
}

test('los motivos del check de movimiento_puntos de 0073 son MOTIVOS (sin los sumados después), en orden', () => {
  const m = sql.match(/motivo text not null check \(motivo in \(([^)]+)\)\)/);
  assert.ok(m, 'no encontré el check de motivo');
  assert.deepEqual([...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]), MOTIVOS_DE_0073);
});

test('puntos_por_motivo da los valores de PUNTOS_POR_MOTIVO', () => {
  const cuerpo = cuerpoDe('puntos_por_motivo');
  const enSql = Object.fromEntries([...cuerpo.matchAll(/when '([a-z_]+)' then (-?\d+)/g)].map((m) => [m[1], Number(m[2])]));
  assert.deepEqual(enSql, PUNTOS_DE_0073);
});

test('el sello exige que los puntos sean los de su motivo y que una fila no se edite', () => {
  const cuerpo = cuerpoDe('sellar_movimiento_puntos');
  assert.match(cuerpo, /new\.puntos is distinct from public\.puntos_por_motivo\(new\.motivo\)/);
  assert.match(cuerpo, /'MOVIMIENTO_INMUTABLE'/);
  assert.match(sql, /unique \(jugador_id, motivo, referencia\)/);
});

test('las constantes de puntos.js son las de 0073', () => {
  const pares = [
    ['c_racha_cada', RACHA_CADA],
    ['c_dias_hacia_atras', DIAS_HACIA_ATRAS],
    ['c_margen_salto', MARGEN_DE_MARCA.salto],
    ['c_margen_sprint', MARGEN_DE_MARCA.sprint],
    ['c_margen_yoyo', MARGEN_DE_MARCA.yoyo],
    ['c_z_confianza', Z_CONFIANZA],
    ['c_g', G],
    ['c_edicion_racha', EDICION_RACHA],
    ['c_edicion_reconocimientos', EDICION_RECONOCIMIENTOS],
  ];
  for (const [nombre, valor] of pares) {
    for (const v of constante(nombre)) assert.equal(v, valor, `${nombre} = ${v} en 0073 y ${valor} en JS`);
  }
});

test('puntos_marcas mira las pruebas de PRUEBAS_CON_MARCA', () => {
  const cuerpo = cuerpoDe('puntos_marcas');
  const pruebas = [...cuerpo.matchAll(/when '([a-z]+)' then s\.valor|when '([a-z]+)' then m\.valor/g)].map((m) => m[1] ?? m[2]);
  assert.deepEqual([...pruebas].sort(), [...PRUEBAS_CON_MARCA].sort());
});

test('carta_edicion de 0073 devuelve las ediciones en el orden de ORDEN_DE_EDICIONES, con el «record»', () => {
  const devueltas = [...cuerpoDe('carta_edicion').matchAll(/return '([a-z_]+)';/g)].map((m) => m[1]);
  assert.deepEqual(devueltas, [...ORDEN_DE_EDICIONES]);
  assert.match(cuerpoDe('carta_edicion'), /public\.puntos_marcas\(p_jugador, p_lunes, v_fin\)/);
});

test('cerrar_practica levanta cada código de ERRORES_DE_CIERRE y los chequea antes de escribir', () => {
  const cuerpo = cuerpoDe('cerrar_practica');
  const levantados = [...cuerpo.matchAll(/raise exception '([A-Z_]+)'/g)].map((m) => m[1]);
  assert.deepEqual(levantados, [...ERRORES_DE_CIERRE]);
  const primeraEscritura = Math.min(cuerpo.indexOf('guardar_reconocimientos'), cuerpo.indexOf('insert into'));
  assert.ok(cuerpo.lastIndexOf('raise exception') < primeraEscritura, 'un chequeo quedó después de escribir');
  assert.match(cuerpo, /security definer/);
  assert.match(cuerpo, /if not public\.puede_escribir_plantel\(p_plantel_id\) then\s+raise exception 'SIN_PERMISO'/);
  // Reusa guardar_reconocimientos (0071), no copia su lógica.
  assert.match(cuerpo, /perform public\.guardar_reconocimientos\(p_plantel_id, p_fecha, p_reconocimientos\)/);
  assert.doesNotMatch(cuerpo, /insert into public\.reconocimiento_entrenamiento/);
});

test('la libreta y uso_ia no tienen grants ni policies; el cierre, sólo select por columna y su policy', () => {
  const grantsSobre = (tabla) => [...sql.matchAll(new RegExp(`grant [^;]*\\bon ${tabla}\\b[^;]*;`, 'g'))].map((m) => m[0]);
  assert.deepEqual(grantsSobre('movimiento_puntos'), []);
  assert.deepEqual(grantsSobre('uso_ia'), []);
  assert.deepEqual(grantsSobre('cierre_practica'), ['grant select (plantel_id, fecha, cerrado_en) on cierre_practica to authenticated;']);
  assert.deepEqual([...sql.matchAll(/create policy (\w+) on (\w+)/g)].map((m) => `${m[2]}.${m[1]}`), ['cierre_practica.cierre_practica_ver']);
  assert.match(sql, /create policy cierre_practica_ver on cierre_practica\s+for select using \(puede_ver_plantel\(plantel_id\)\);/);
  for (const t of ['cierre_practica', 'movimiento_puntos', 'uso_ia']) {
    assert.match(sql, new RegExp(`alter table ${t} enable row level security;`));
    assert.match(sql, new RegExp(`revoke all on ${t} from public, anon, authenticated;`));
  }
});

test('las internas no se otorgan a nadie y sumar_uso_ia sólo al service role', () => {
  for (const f of ['sellar_cierre_practica()', 'sellar_movimiento_puntos()', 'puntos_quitar_reconocimiento()',
    'puntos_por_motivo(text)', 'puntos_rachas(uuid, date)', 'puntos_marcas(uuid, date, date)', 'puntos_acreditar(uuid, date)',
    'sumar_uso_ia(uuid)']) {
    const nombre = f.replace(/[()]/g, (c) => `\\${c}`);
    assert.match(sql, new RegExp(`revoke execute on function ${nombre}\\s+from public, anon, authenticated;`), f);
  }
  const otorgadas = [...sql.matchAll(/grant execute on function (\w+)\([^)]*\)\s+to (\w+);/g)].map((m) => `${m[1]}:${m[2]}`);
  assert.deepEqual(otorgadas.sort(), [
    'cerrar_practica:authenticated', 'mis_puntos:authenticated', 'puntos_del_plantel:authenticated', 'sumar_uso_ia:service_role',
  ]);
});

test('todas las funciones de 0073 tienen search_path vacío', () => {
  const definiciones = [...sql.matchAll(/create (?:or replace )?function (\w+)\(/g)].map((m) => m[1]);
  assert.ok(definiciones.length >= 12);
  for (const nombre of definiciones) assert.match(cuerpoDe(nombre), /set search_path = ''/, nombre);
});

test('mis_puntos no devuelve autor, plantel, referencia ni nada de la lesión', () => {
  const cuerpo = cuerpoDe('mis_puntos');
  const salida = cuerpo.slice(cuerpo.indexOf('jsonb_agg(jsonb_build_object('), cuerpo.indexOf('from ('));
  assert.deepEqual([...salida.matchAll(/'([a-z]+)', /g)].map((m) => m[1]), ['fecha', 'motivo', 'puntos', 'tipo', 'prueba', 'racha']);
  assert.doesNotMatch(cuerpo, /creado_por|plantel_id|origen|public\.lesion|zona/);
  assert.match(cuerpo, /c_ultimos constant integer := 30;/);
});

test('puntos_del_plantel chequea el plantel antes de leer y sólo da el saldo', () => {
  const cuerpo = cuerpoDe('puntos_del_plantel');
  assert.match(cuerpo, /if not public\.puede_ver_plantel\(p_plantel_id\) then\s+return null;/);
  assert.match(cuerpo, /jsonb_build_object\('jugadorId', k\.jugador_id, 'saldo', s\.saldo\)/);
});

test('borrar un reconocimiento borra su movimiento (trigger after delete)', () => {
  assert.match(sql, /create trigger reconocimiento_quitar_puntos\s+after delete on reconocimiento_entrenamiento/);
  assert.match(cuerpoDe('puntos_quitar_reconocimiento'), /m\.motivo = 'reconocimiento' and m\.referencia = old\.id::text/);
});

test('verificarPuntos.sql no deja nada y usa sólo datos sintéticos', () => {
  assert.match(verificacion, /errcode = 'ZY001'/);
  assert.match(verificacion, /when sqlstate 'ZY001' then/);
  assert.match(verificacion, /@verificacion\.invalid/);
  for (const m of verificacion.matchAll(/nombre_clave, nombre_limpio\) values([\s\S]*?);/g)) {
    for (const nombre of m[1].matchAll(/'([^']*)'/g)) assert.match(nombre[1], /^ZZTEST/);
  }
});
