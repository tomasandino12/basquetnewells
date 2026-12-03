import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ENTRENAMIENTOS_PARA_GIRAR, ERRORES_DE_ESCENARIO, ERRORES_DE_RULETA, FONDOS_DE_ESCENARIO, FONDOS_INICIALES,
  GAJOS_DE_LA_RULETA, SLOTS_DEL_ESCENARIO, STICKERS, STICKERS_INICIALES, STICKERS_RESERVADOS,
} from '../src/data/coleccion.js';
import { MOTIVOS, PUNTOS_POR_MOTIVO } from '../src/data/puntos.js';

/**
 * La colección, el escenario y la ruleta viven en la base (0077, la que manda: nadie se da un sticker desde el
 * navegador) y su espejo en src/data/coleccion.js. Este test lee la migración y compara los ids, los gajos, la
 * meta, los códigos de error y el motivo `ruleta` de la libreta, y fija lo que 0077 promete sobre privacidad:
 * tablas cerradas, RPC que arrancan por mi_jugador() y nada otorgado al profe ni al coordinador.
 *
 * Modelo: tests/contratoPuntos.test.js.
 */

const leer = (ruta) => readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n');
const sql = leer('supabase/migrations/0077_coleccion_y_ruleta.sql').replace(/--[^\n]*/g, '');
const verificacion = leer('tests/verificarColeccion.sql');

/** El cuerpo de `create [or replace] function nombre(`, hasta el `$fn$;` que lo cierra. */
function cuerpoDe(nombre) {
  const m = new RegExp(`create (or replace )?function ${nombre}\\(`).exec(sql);
  assert.ok(m, `no encontré "create function ${nombre}(" en 0077: ¿cambió la migración?`);
  const hasta = sql.indexOf('\n$fn$;', m.index);
  assert.ok(hasta > m.index, `no encontré el cierre de ${nombre}`);
  return sql.slice(m.index, hasta);
}

const idsDelDominio = (dominio) => {
  const m = new RegExp(`create domain ${dominio} as text check \\(value in \\(([^)]+)\\)\\);`).exec(sql);
  assert.ok(m, `no encontré el dominio ${dominio}`);
  return [...m[1].matchAll(/'([a-z-]+)'/g)].map((x) => x[1]);
};

const constante = (cuerpo, nombre) => {
  const m = new RegExp(`\\b${nombre}\\s+constant\\s+integer\\s*:=\\s*(\\d+);`).exec(cuerpo);
  assert.ok(m, `no encontré ${nombre}`);
  return Number(m[1]);
};

test('ids de SQL = coleccion.js: los dominios de stickers y fondos, en orden', () => {
  assert.deepEqual(idsDelDominio('id_de_sticker'), STICKERS.map((s) => s.id));
  assert.deepEqual(idsDelDominio('id_de_fondo'), FONDOS_DE_ESCENARIO.map((f) => f.id));
});

test('lo inicial de SQL = STICKERS_INICIALES y FONDOS_INICIALES (y son de rareza común)', () => {
  const pares = [...cuerpoDe('coleccion_inicial').matchAll(/\('(sticker|fondo)', '([a-z-]+)'\)/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(pares.filter(([t]) => t === 'sticker').map(([, id]) => id), [...STICKERS_INICIALES]);
  assert.deepEqual(pares.filter(([t]) => t === 'fondo').map(([, id]) => id), [...FONDOS_INICIALES]);
  for (const id of FONDOS_INICIALES) assert.equal(FONDOS_DE_ESCENARIO.find((f) => f.id === id)?.rareza, 'comun', id);
});

test('gajos iguales en los dos lados', () => {
  const cuerpo = cuerpoDe('ruleta_gajos');
  const gajos = [...cuerpo.matchAll(/\((\d+), '(puntos|sticker|fondo)', (?:'([a-z-]+)'|null::text)\)/g)]
    .map((m) => ({ n: Number(m[1]), tipo: m[2], id: m[3] ?? null }));
  assert.deepEqual(gajos.map((g) => g.n), GAJOS_DE_LA_RULETA.map((_, i) => i));
  assert.deepEqual(gajos.map(({ tipo, id }) => ({ tipo, id })), GAJOS_DE_LA_RULETA.map((g) => ({ ...g })));
  assert.equal(constante(cuerpoDe('ruleta_girar'), 'c_total_gajos'), GAJOS_DE_LA_RULETA.length);
  assert.match(sql, new RegExp(`gajo smallint not null check \\(gajo between 0 and ${GAJOS_DE_LA_RULETA.length - 1}\\)`));
});

test('los gajos son del catálogo, sin repetir premio y sin los reservados', () => {
  const premios = GAJOS_DE_LA_RULETA.filter((g) => g.tipo !== 'puntos');
  assert.equal(new Set(premios.map((g) => `${g.tipo}:${g.id}`)).size, premios.length);
  for (const g of premios) {
    const lista = g.tipo === 'sticker' ? STICKERS : FONDOS_DE_ESCENARIO;
    assert.ok(lista.some((x) => x.id === g.id), `${g.id} no está en el catálogo`);
    assert.ok(!STICKERS_RESERVADOS.includes(g.id), `${g.id} está reservado`);
    assert.ok(!STICKERS_INICIALES.includes(g.id) && !FONDOS_INICIALES.includes(g.id), `${g.id} ya se tiene desde el arranque`);
  }
});

test('la meta de entrenamientos es la misma en las dos funciones de la ruleta', () => {
  for (const f of ['ruleta_estado_de', 'ruleta_girar']) assert.equal(constante(cuerpoDe(f), 'c_meta'), ENTRENAMIENTOS_PARA_GIRAR, f);
});

test('los slots del escenario son las columnas de escenario_jugador y el orden de p_slots', () => {
  const columnas = SLOTS_DEL_ESCENARIO.map((s) => `slot_${s.replace('-', '_')}`);
  for (const c of columnas) assert.match(sql, new RegExp(`\\b${c} id_de_sticker,`), c);
  const cuerpo = cuerpoDe('guardar_mi_escenario');
  assert.match(cuerpo, new RegExp(`\\(jugador_id, club_id, fondo_id, sticker_carta, ${columnas.join(', ')}\\)`));
  assert.match(cuerpo, /p_slots\[1\], p_slots\[2\], p_slots\[3\]\)/);
  assert.match(cuerpoDe('mi_coleccion'), new RegExp(`jsonb_build_array\\(${columnas.map((c) => `e\\.${c}`).join(', ')}\\)`));
});

test('los errores con código de coleccion.js son los que levanta la base, y antes de escribir', () => {
  const levantados = (f) => [...cuerpoDe(f).matchAll(/raise exception '([A-Z_]+)'/g)].map((m) => m[1]);
  assert.deepEqual(levantados('ruleta_girar'), [...ERRORES_DE_RULETA]);
  assert.deepEqual(levantados('guardar_mi_escenario'), [...ERRORES_DE_ESCENARIO]);
  const cuerpo = cuerpoDe('guardar_mi_escenario');
  assert.ok(cuerpo.lastIndexOf('raise exception') < cuerpo.indexOf('insert into'), 'un chequeo quedó después de escribir');
  const girar = cuerpoDe('ruleta_girar');
  assert.ok(girar.indexOf("'FALTAN_ENTRENAMIENTOS'") < girar.indexOf('insert into'), 'se gira antes de chequear la meta');
});

test('motivo ruleta en puntos.js y en la migración', () => {
  const m = sql.match(/add constraint movimiento_puntos_motivo_check check \(motivo in \(([^)]+)\)\)/);
  assert.ok(m, 'no encontré el check nuevo de motivo');
  assert.deepEqual([...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]), [...MOTIVOS]);
  const enSql = Object.fromEntries([...cuerpoDe('puntos_por_motivo').matchAll(/when '([a-z_]+)' then (-?\d+)/g)].map((x) => [x[1], Number(x[2])]));
  assert.deepEqual(enSql, { ...PUNTOS_POR_MOTIVO });
  assert.ok(MOTIVOS.includes('ruleta'));
  // Uno por semana: la referencia es el lunes, y la libreta es única por (jugador, motivo, referencia).
  assert.match(cuerpoDe('ruleta_girar'), /'ruleta', to_char\(v_lunes, 'YYYY-MM-DD'\), public\.puntos_por_motivo\('ruleta'\)\)\s+on conflict \(jugador_id, motivo, referencia\) do nothing/);
});

test('las tablas no tienen grants ni policies', () => {
  assert.doesNotMatch(sql, /grant [^;]*\bon (giro_semanal|escenario_jugador)\b/);
  assert.doesNotMatch(sql, /create policy/);
  for (const t of ['giro_semanal', 'escenario_jugador']) {
    assert.match(sql, new RegExp(`alter table ${t} enable row level security;`));
    assert.match(sql, new RegExp(`revoke all on ${t} from public, anon, authenticated;`));
    assert.match(sql, new RegExp(`create trigger ${t}_sellar\\s+before insert or update on ${t}`));
  }
  assert.match(sql, /unique \(jugador_id, lunes\)/);
  assert.match(sql, /unique \(jugador_id, premio_tipo, premio_id\)/);
});

test('las RPC arrancan por mi_jugador() y devuelven null a quien no es jugador; sólo ellas se otorgan', () => {
  const rpc = ['ruleta_estado', 'girar_ruleta', 'mi_coleccion', 'guardar_mi_escenario', 'mis_hitos_de_carta'];
  for (const f of rpc) {
    const cuerpo = cuerpoDe(f);
    assert.match(cuerpo, /security definer/, f);
    assert.match(cuerpo, /v_jugador uuid := public\.mi_jugador\(\);/, f);
    assert.match(cuerpo, /if v_jugador is null then\s+return null;/, f);
    assert.doesNotMatch(cuerpo.slice(0, cuerpo.indexOf(')')), /p_jugador/, `${f} no puede recibir un jugador`);
  }
  const otorgadas = [...sql.matchAll(/grant execute on function (\w+)\([^)]*\)\s+to (\w+);/g)].map((m) => `${m[1]}:${m[2]}`);
  assert.deepEqual(otorgadas.sort(), rpc.map((f) => `${f}:authenticated`).sort());
  for (const f of ['sellar_giro_semanal()', 'sellar_escenario_jugador()', 'coleccion_inicial()', 'ruleta_gajos()',
    'coleccion_de(uuid)', 'coleccion_tiene(uuid, text, text)', 'ruleta_entrenamientos(uuid, date, date)',
    'ruleta_resultado(giro_semanal)', 'ruleta_estado_de(uuid, date)', 'ruleta_girar(uuid, date)']) {
    const nombre = f.replace(/[()[\]]/g, (c) => `\\${c}`);
    assert.match(sql, new RegExp(`revoke execute on function ${nombre}\\s+from public, anon, authenticated;`), f);
  }
});

test('todas las funciones de 0077 tienen search_path vacío', () => {
  const definiciones = [...sql.matchAll(/create (?:or replace )?function (\w+)\(/g)].map((m) => m[1]);
  assert.ok(definiciones.length >= 15);
  for (const nombre of definiciones) assert.match(cuerpoDe(nombre), /set search_path = ''/, nombre);
});

test('verificarColeccion.sql no deja nada y usa sólo datos sintéticos', () => {
  assert.match(verificacion, /errcode = 'ZY001'/);
  assert.match(verificacion, /when sqlstate 'ZY001' then/);
  assert.match(verificacion, /@verificacion\.invalid/);
  for (const m of verificacion.matchAll(/nombre_clave, nombre_limpio\) values([\s\S]*?);/g)) {
    for (const nombre of m[1].matchAll(/'([^']*)'/g)) assert.match(nombre[1], /^ZZTEST/);
  }
});
