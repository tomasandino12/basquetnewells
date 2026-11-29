import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ACT_META_SEMANAL, ACT_PESO_MISION, ACT_PESO_RECONOCIMIENTO, ACT_PESO_RUTINA, COSTO_BASE, COSTO_PASO,
  EDICION_RACHA, EDICION_RECONOCIMIENTOS, ESCALA_MAX, ESCALA_MIN, ESTADO_MISION_LOGRADA, FIS_META_MEJORA,
  ORDEN_DE_EDICIONES, STATS, TAC_META_SEMANAL, TAC_PESO_MISION, TEC_OBJETIVO_POR_DEFECTO, TIR_OBJETIVO,
  TOPE_POR_SEMANA, XP_DECIMALES, CORTES_DE_CALIDAD, edicionDeSemana,
} from '../src/data/carta.js';
import { asistenciaSeguida, sumarDias } from '../src/data/constancia.js';
import { UMBRAL_INTENTOS } from '../src/data/estadisticas.js';
import { G, alturaDeSalto } from '../src/data/salto.js';
import { esMarcaPersonal } from '../src/data/puntos.js';

/**
 * La carta que progresa se calcula dos veces: en src/data/carta.js (con su
 * fixture) y en la base (0072, la que manda: nadie se pone 99 desde el
 * navegador). Si una constante, un corte o el orden de las ediciones cambia en
 * un lado, tiene que cambiar en el otro. Este test lee la migración y compara.
 * Además fija lo que 0072 promete sobre privacidad (la tabla cerrada a todos) y
 * que tests/verificarCarta.sql carga el MISMO fixture que prueba carta.js.
 *
 * Modelo: tests/contratoReconocimientos.test.js y tests/contratoMaterial.test.js.
 */

const leer = (ruta) => readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n');
const sqlCompleto = leer('supabase/migrations/0072_carta_semana.sql');
const sql = sqlCompleto.replace(/--[^\n]*/g, '');
const verificacion = leer('tests/verificarCarta.sql');
const fixture = JSON.parse(leer('tests/fixtures/sintetico/carta-semanas.json'));

/** El cuerpo de `create function nombre(`, hasta el `$fn$;` que lo cierra. */
function cuerpoDe(nombre) {
  const desde = sql.indexOf(`create function ${nombre}(`);
  assert.ok(desde >= 0, `no encontré "create function ${nombre}(" en 0072: ¿cambió la migración?`);
  const hasta = sql.indexOf('\n$fn$;', desde);
  assert.ok(hasta > desde, `no encontré el cierre de ${nombre}`);
  return sql.slice(desde, hasta);
}

/** Todas las `c_xxx constant tipo := valor;` de la migración, por nombre (una función puede repetir la suya). */
function constantesSql() {
  const porNombre = new Map();
  for (const m of sql.matchAll(/\b(c_[a-z_]+)\s+constant\s+(?:integer|numeric|text)\s*:=\s*([^;]+);/g)) {
    const valor = m[2].trim();
    const numero = /^'(.*)'$/.test(valor) ? valor.slice(1, -1) : Number(valor);
    porNombre.set(m[1], [...(porNombre.get(m[1]) ?? []), numero]);
  }
  return porNombre;
}

// --- Constantes -------------------------------------------------------------------------------------

/** Cada constante de JS y su nombre en SQL (c_ + el nombre en minúsculas). */
const ESPEJADAS = {
  ESCALA_MIN, ESCALA_MAX, COSTO_BASE, COSTO_PASO, TOPE_POR_SEMANA, XP_DECIMALES, TEC_OBJETIVO_POR_DEFECTO,
  TIR_OBJETIVO, TAC_PESO_MISION, TAC_META_SEMANAL, FIS_META_MEJORA, ACT_PESO_RECONOCIMIENTO, ACT_PESO_MISION,
  ACT_PESO_RUTINA, ACT_META_SEMANAL, ESTADO_MISION_LOGRADA, EDICION_RACHA, EDICION_RECONOCIMIENTOS,
  UMBRAL_INTENTOS, G,
};

for (const [nombre, valor] of Object.entries(ESPEJADAS)) {
  const enSql = `c_${nombre.toLowerCase()}`;
  test(`la constante ${nombre} de carta.js es ${enSql} en 0072`, () => {
    const valores = constantesSql().get(enSql);
    assert.ok(valores?.length, `0072 no declara ${enSql}`);
    for (const v of valores) assert.equal(v, valor, `${enSql} = ${v} en 0072 y ${nombre} = ${valor} en JS`);
  });
}

test('las seis stats de la migración van en el orden de STATS', () => {
  const m = sql.match(/c_stats constant text\[\] := array\[([^\]]+)\]/);
  assert.ok(m, 'no encontré c_stats en carta_procesar_semanas');
  assert.deepEqual([...m[1].matchAll(/'([A-Z]+)'/g)].map((x) => x[1]), [...STATS]);
});

test('la escala de las columnas de la tabla es la de ESCALA_MIN y ESCALA_MAX', () => {
  for (const stat of STATS) {
    const columna = stat.toLowerCase();
    assert.match(
      sql,
      new RegExp(`\\b${columna} smallint not null check \\(${columna} between ${ESCALA_MIN} and ${ESCALA_MAX}\\)`),
      `la columna ${columna} no está acotada a ${ESCALA_MIN}–${ESCALA_MAX}`,
    );
  }
});

// --- Cortes de calidad ---------------------------------------------------------------------------------

test('carta_calidad tiene los mismos cortes que CORTES_DE_CALIDAD', () => {
  const cuerpo = cuerpoDe('carta_calidad');
  const valores = cuerpo.slice(cuerpo.indexOf('from (values'), cuerpo.indexOf(') as c(desde'));
  const enSql = [...valores.matchAll(/\((\d+),\s*'([a-z]+)',\s*(\d+|null(?:::integer)?)\)/g)]
    .map((m) => ({ calidad: m[2], division: /^\d+$/.test(m[3]) ? Number(m[3]) : null, desde: Number(m[1]) }));
  assert.equal(enSql.length, CORTES_DE_CALIDAD.length);
  assert.deepEqual(enSql, CORTES_DE_CALIDAD.map((c) => ({ calidad: c.calidad, division: c.division, desde: c.desde })));
});

test('por debajo del primer corte, Bronce I (como calidadDeOvr)', () => {
  assert.match(cuerpoDe('carta_calidad'), /jsonb_build_object\('calidad', 'bronce', 'division', 1\)\);/);
});

// --- Ediciones ----------------------------------------------------------------------------------------

test('el check de `edicion` admite exactamente las ediciones de ORDEN_DE_EDICIONES', () => {
  const m = sql.match(/edicion text check \(edicion in \(([^)]+)\)\)/);
  assert.ok(m, 'no encontré el check de edicion');
  const enSql = [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]);
  assert.deepEqual(enSql, [...ORDEN_DE_EDICIONES]);
});

test('carta_edicion devuelve las ediciones en el orden de ORDEN_DE_EDICIONES (el «record» lo suma 0073)', () => {
  const devueltas = [...cuerpoDe('carta_edicion').matchAll(/return '([a-z_]+)';/g)].map((m) => m[1]);
  const sinRecord = ORDEN_DE_EDICIONES.filter((e) => e !== 'record');
  assert.deepEqual(devueltas, sinRecord);
  // Si el «record» dejara de ser el más común, habría que ordenarlo entre medio y esto avisa.
  assert.equal(ORDEN_DE_EDICIONES.at(-1), 'record');
});

// --- Privacidad: la tabla cerrada a todos -----------------------------------------------------------

test('carta_semana: RLS, revoke all, ningún grant ni policy', () => {
  assert.match(sql, /alter table carta_semana enable row level security;/);
  assert.match(sql, /revoke all on carta_semana from public, anon, authenticated;/);
  assert.doesNotMatch(sql, /grant\s+(select|insert|update|delete|all|truncate)\b/i);
  assert.doesNotMatch(sql, /create\s+policy/i);
  assert.match(sql, /create trigger carta_semana_sellar\s+before insert or update on carta_semana/);
});

test('el sellado: no se edita la fila (sólo la edición), no baja, no sube de a más de 1 y no es futura', () => {
  const cuerpo = cuerpoDe('sellar_carta_semana');
  assert.match(cuerpo, /raise exception 'CARTA_INMUTABLE'/);
  assert.match(cuerpo, /raise exception 'CARTA_FUERA_DE_REGLA'/);
  assert.match(cuerpo, /raise exception 'FECHA_FUTURA'/);
  assert.doesNotMatch(cuerpo.slice(cuerpo.indexOf("tg_op = 'UPDATE'"), cuerpo.indexOf('return new;')), /new\.edicion/);
  for (const stat of STATS) {
    const c = stat.toLowerCase();
    assert.match(cuerpo, new RegExp(`new\\.${c} < v_ant\\.${c} or new\\.${c} > v_ant\\.${c} \\+ v_semanas`));
  }
});

test('las funciones internas no se otorgan a nadie; sólo las dos de la cuenta se otorgan a authenticated', () => {
  const internas = [
    'sellar_carta_semana()', 'carta_calidad(integer)', 'carta_asistencia_dias(uuid, date, date)',
    'carta_esfuerzos(uuid, date)', 'carta_edicion(uuid, date)', 'carta_inicial()', 'carta_en_json(uuid, date)',
    'carta_vista(uuid)', 'carta_procesar_semanas(uuid, date)',
  ];
  for (const firma of internas) {
    const patron = new RegExp(`revoke execute on function ${firma.replace(/[()]/g, '\\$&')}\\s+from public, anon, authenticated;`);
    assert.match(sql, patron, `${firma} tiene que quedar sin permiso de ejecución`);
  }
  const otorgadas = [...sql.matchAll(/grant execute on function ([a-z_]+)\s*\([^)]*\)\s+to\s+([^;]+);/g)]
    .filter((m) => /\bauthenticated\b/.test(m[2])).map((m) => m[1]);
  assert.deepEqual(otorgadas, ['actualizar_mi_carta', 'carta_de_mis_jugadores']);
  assert.doesNotMatch(sql, /grant execute[^;]*\bto\s+(public|anon)\b/i);
});

test('actualizar_mi_carta: como dueño, search_path vacío, no recibe nada y arranca por mi_jugador()', () => {
  const cuerpo = cuerpoDe('actualizar_mi_carta');
  assert.match(cuerpo, /actualizar_mi_carta\(\)\s+returns jsonb/);
  assert.match(cuerpo, /security definer/);
  assert.match(cuerpo, /set search_path = ''/);
  assert.match(cuerpo, /v_jugador uuid := public\.mi_jugador\(\)/);
  assert.match(cuerpo, /if v_jugador is null then\s+return null;/);
  // Procesa SÓLO al chico de la sesión.
  assert.match(cuerpo, /carta_procesar_semanas\(v_jugador, v_hoy\)/);
});

test('carta_de_mis_jugadores: chequea el plantel primero, sólo pertenencias vigentes y sin la xp', () => {
  const cuerpo = cuerpoDe('carta_de_mis_jugadores');
  assert.match(cuerpo, /security definer/);
  assert.match(cuerpo, /set search_path = ''/);
  assert.match(cuerpo, /if not public\.puede_ver_plantel\(p_plantel_id\) then\s+return null;/);
  assert.match(cuerpo, /pe\.hasta is null/);
  assert.match(cuerpo, /- 'xp'/);
  assert.doesNotMatch(cuerpo, /es_coordinador/);
});

test('todas las funciones fijan search_path vacío', () => {
  const funciones = [...sql.matchAll(/create function ([a-z_]+)\(/g)].map((m) => m[1]);
  assert.ok(funciones.length >= 11);
  for (const nombre of funciones) assert.match(cuerpoDe(nombre), /set search_path = ''/, `${nombre} sin search_path vacío`);
});

test('las fuentes de la carta son sólo las del propio chico: ninguna consulta filtra por otros jugadores', () => {
  const lectura = ['carta_esfuerzos', 'carta_edicion', 'carta_asistencia_dias'].map(cuerpoDe).join('\n');
  assert.doesNotMatch(lectura, /jugador_id\s*(<>|!=|in\s*\()/i);
  assert.doesNotMatch(lectura, /medicion_corporal/);
});

// --- tests/verificarCarta.sql carga el MISMO fixture ---------------------------------------------------

/** El JSON literal entre `$json$ … $json$` que sigue a `nombre jsonb :=`. */
function jsonDeVerificacion(nombre) {
  const m = verificacion.match(new RegExp(`${nombre} jsonb := \\$json\\$(.*?)\\$json\\$::jsonb;`, 's'));
  assert.ok(m, `tests/verificarCarta.sql no trae ${nombre} entre $json$`);
  return JSON.parse(m[1]);
}

test('verificarCarta.sql: los insumos son los del fixture', () => {
  assert.deepEqual(jsonDeVerificacion('v_insumos'), fixture.insumos);
});

test('verificarCarta.sql: los esperados (esfuerzos, stats, xp y subieron de cada semana) son los del fixture', () => {
  assert.deepEqual(jsonDeVerificacion('v_semanas'), fixture.semanas);
});

/**
 * Las sesiones de medición del fixture con su valor, como las compara puntos_marcas (0073): el tiro por
 * batería entera, el sprint por distancia (el menor tiempo), el Yo-Yo por idas, el salto por test (la
 * altura del mejor intento). En el fixture no hay dos sesiones de la misma prueba el mismo día.
 */
function sesionesDelFixture() {
  const { tiro, saltos, sprints, yoyos } = fixture.insumos.progreso;
  const baterias = new Map();
  for (const t of tiro) {
    if (t.anotados == null) continue;
    const b = baterias.get(t.sesionId) ?? { fecha: t.fecha, anotados: 0, intentos: 0 };
    b.anotados += t.anotados;
    b.intentos += t.intentos;
    baterias.set(t.sesionId, b);
  }
  const conTiempo = (intentos, campo) => intentos.map((i) => i[campo]).filter((v) => v != null);
  return [
    ...[...baterias.values()].map((b) => ({ prueba: 'tiro', grupo: 'tiro', fecha: b.fecha, valor: { anotados: b.anotados, intentos: b.intentos } })),
    ...saltos.filter((s) => conTiempo(s.intentos ?? [], 'tiempoVueloMs').length).map((s) => ({
      prueba: 'salto', grupo: `salto:${s.test}`, fecha: s.fecha,
      valor: alturaDeSalto(Math.max(...conTiempo(s.intentos, 'tiempoVueloMs')) / 1000),
    })),
    ...sprints.filter((s) => conTiempo(s.intentos, 'tiempoMs').length).map((s) => ({
      prueba: 'sprint', grupo: `sprint:${s.distanciaM}`, fecha: s.fecha, valor: Math.min(...conTiempo(s.intentos, 'tiempoMs')),
    })),
    ...yoyos.filter((y) => y.idas != null).map((y) => ({ prueba: 'yoyo', grupo: 'yoyo', fecha: y.fecha, valor: y.idas })),
  ];
}

test('verificarCarta.sql: las ediciones esperadas son las que dan edicionDeSemana, asistenciaSeguida y esMarcaPersonal sobre el fixture', () => {
  const m = verificacion.match(/v_ediciones jsonb := '(\{[^']*\})'::jsonb;/);
  assert.ok(m, 'tests/verificarCarta.sql no trae v_ediciones');
  const esperadas = JSON.parse(m[1]);

  const dias = [...fixture.insumos.asistencia].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const deJs = {};
  for (const semana of fixture.semanas) {
    const fin = sumarDias(semana.lunes, 6);
    const racha = asistenciaSeguida(dias.filter((d) => d.fecha <= fin).map((d) => d.vino));
    const reconocimientos = fixture.insumos.reconocimientos.filter((r) => r.fecha >= semana.lunes && r.fecha <= fin).length;
    // El «record» (0073): alguna sesión de la semana es marca personal contra las anteriores de su prueba.
    const marcaPersonal = sesionesDelFixture().some(
      (s) => s.fecha >= semana.lunes && s.fecha <= fin
        && esMarcaPersonal(s.prueba, s.valor, sesionesDelFixture()
          .filter((p) => p.grupo === s.grupo && p.fecha < s.fecha).map((p) => p.valor)),
    );
    const edicion = edicionDeSemana({ racha, reconocimientos, marcaPersonal });
    if (edicion) deJs[semana.lunes] = edicion;
  }
  assert.deepEqual(esperadas, deJs);
  // El fixture tiene que ejercitar al menos una edición, o el caso 1 no prueba el cálculo de la racha.
  assert.ok(Object.keys(esperadas).length >= 1);
});

test('verificarCarta.sql: corre las 12 semanas con hoy = el lunes que cierra la última', () => {
  const ultimo = fixture.semanas.at(-1).lunes;
  assert.match(verificacion, new RegExp(`c_fin date := date '${sumarDias(ultimo, 7)}'`));
  assert.equal(fixture.semanas.length, 12);
});

test('verificarCarta.sql no deja nada: todo adentro de un sub-bloque que se deshace', () => {
  assert.match(verificacion, /errcode = 'ZY001'/);
  assert.match(verificacion, /when sqlstate 'ZY001' then/);
});
