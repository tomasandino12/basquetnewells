import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ENTRENAMIENTOS_PARA_GIRAR, ERRORES_DE_ESCENARIO, ERRORES_DE_RULETA, ESCENARIO_LIBRE, FONDOS_DE_ESCENARIO, FONDOS_INICIALES,
  GAJOS_DE_LA_RULETA, IDS_DEL_DOMINIO_DE_STICKER, STICKERS, STICKERS_INICIALES, STICKERS_RESERVADOS, stickersDeEscenarioValidos,
} from '../src/data/coleccion.js';
import { MOTIVOS, PUNTOS_POR_MOTIVO } from '../src/data/puntos.js';

/**
 * La colección, el escenario y la ruleta viven en la base (0077, y el escenario libre de 0078: la que manda; nadie se
 * da un sticker desde el navegador) y su espejo en src/data/coleccion.js. Este test lee las migraciones y compara
 * los ids, los gajos, la meta, los topes del escenario, los códigos de error y el motivo `ruleta` de la libreta, y
 * fija lo que prometen sobre privacidad: tablas cerradas, RPC que arrancan por mi_jugador() y nada otorgado al profe
 * ni al coordinador. De cada función vale la última definición (0078 reemplaza varias de 0077).
 *
 * Modelo: tests/contratoPuntos.test.js.
 */

const leer = (ruta) => readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n');
const sinComentarios = (ruta) => leer(ruta).replace(/--[^\n]*/g, '');
const sql = [
  sinComentarios('supabase/migrations/0077_coleccion_y_ruleta.sql'),
  sinComentarios('supabase/migrations/0078_escenario_libre.sql'),
  sinComentarios('supabase/migrations/0079_cuenta_de_prueba.sql'),
].join('\n');
const verificacion = leer('tests/verificarColeccion.sql');

/** Los stickers que 0085 sacó del catálogo: ya no están en coleccion.js, pero el dominio de 0078 los lista. */
const DESCARTADOS_EN_0085 = [...sinComentarios('supabase/migrations/0085_stickers_descartados.sql')
  .match(/delete from public\.coleccionable[\s\S]*?;/)[0].matchAll(/'([a-z0-9-]+)'/g)].map((x) => x[1])
  .filter((id) => id !== 'sticker');

/** El cuerpo de la última `create [or replace] function nombre(`, hasta el `$fn$;` que lo cierra. */
function cuerpoDe(nombre) {
  const todas = [...sql.matchAll(new RegExp(`create (or replace )?function ${nombre}\\(`, 'g'))];
  const m = todas.at(-1);
  assert.ok(m, `no encontré "create function ${nombre}(" en 0077, 0078 ni 0079: ¿cambió la migración?`);
  const hasta = sql.indexOf('\n$fn$;', m.index);
  assert.ok(hasta > m.index, `no encontré el cierre de ${nombre}`);
  return sql.slice(m.index, hasta);
}

/** Los ids del dominio: los del último `add constraint` (0078) o, si no hay, los del `create domain` (0077). */
const idsDelDominio = (dominio) => {
  const reemplazos = [...sql.matchAll(new RegExp(`alter domain ${dominio} add constraint ${dominio}_check check \\(value in \\(([^)]+)\\)\\);`, 'g'))];
  const m = reemplazos.at(-1) ?? new RegExp(`create domain ${dominio} as text check \\(value in \\(([^)]+)\\)\\);`).exec(sql);
  assert.ok(m, `no encontré el dominio ${dominio}`);
  return [...m[1].matchAll(/'([a-z0-9-]+)'/g)].map((x) => x[1]);
};

const constante = (cuerpo, nombre) => {
  const m = new RegExp(`\\b${nombre}\\s+constant\\s+(?:integer|numeric)\\s*:=\\s*(\\d+(?:\\.\\d+)?);`).exec(cuerpo);
  assert.ok(m, `no encontré ${nombre}`);
  return Number(m[1]);
};

test('ids de SQL = coleccion.js: los dominios de stickers y fondos, en orden', () => {
  // 0085 sacó 6 del catálogo (el dominio ya no lleva lista desde 0080, así que el de 0078 los sigue nombrando).
  assert.deepEqual(idsDelDominio('id_de_sticker').filter((id) => !DESCARTADOS_EN_0085.includes(id)), [...IDS_DEL_DOMINIO_DE_STICKER]);
  // Después de 0078 el catálogo crece por inserts (0082): el dominio de 0078 es el principio de STICKERS.
  assert.deepEqual(STICKERS.slice(0, IDS_DEL_DOMINIO_DE_STICKER.length).map((s) => s.id), [...IDS_DEL_DOMINIO_DE_STICKER]);
  assert.deepEqual(idsDelDominio('id_de_fondo'), FONDOS_DE_ESCENARIO.map((f) => f.id));
});

test('lo inicial de SQL = STICKERS_INICIALES y FONDOS_INICIALES (y son de rareza común)', () => {
  const pares = [...cuerpoDe('coleccion_inicial').matchAll(/\('(sticker|fondo)', '([a-z0-9-]+)'\)/g)].map((m) => [m[1], m[2]]);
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

test('lo inicial son todos los stickers comunes de 0078, y los reservados son los no comunes que no da la ruleta', () => {
  const de0078 = STICKERS.filter((s) => IDS_DEL_DOMINIO_DE_STICKER.includes(s.id));
  assert.deepEqual([...STICKERS_INICIALES], de0078.filter((s) => s.rareza === 'comun').map((s) => s.id));
  const enLaRuleta = GAJOS_DE_LA_RULETA.filter((g) => g.tipo === 'sticker').map((g) => g.id);
  // Los reservados son de los de 0078: lo que sumó 0082 sale de sobres, no espera un logro.
  assert.deepEqual([...STICKERS_RESERVADOS], de0078.filter((s) => s.rareza !== 'comun' && !enLaRuleta.includes(s.id)).map((s) => s.id));
});

test('escenario libre: los topes de stickers_de_escenario_validos = ESCENARIO_LIBRE, y la tabla lo exige', () => {
  const cuerpo = cuerpoDe('stickers_de_escenario_validos');
  assert.equal(constante(cuerpo, 'c_max_stickers'), ESCENARIO_LIBRE.maxStickers);
  assert.equal(constante(cuerpo, 'c_max_largo_de_instancia'), ESCENARIO_LIBRE.maxLargoDeInstancia);
  assert.equal(constante(cuerpo, 'c_giro_maximo'), ESCENARIO_LIBRE.giroMaximo);
  assert.equal(constante(cuerpo, 'c_escala_minima'), ESCENARIO_LIBRE.escalaMinima);
  assert.equal(constante(cuerpo, 'c_escala_maxima'), ESCENARIO_LIBRE.escalaMaxima);
  const claves = /array\[('instanceId'[^\]]+)\]/.exec(cuerpo);
  assert.ok(claves, 'no encontré la lista de claves');
  const pegado = { instanceId: 'a', stickerId: 'bandera', xPct: 10, yPct: 10, rotation: 0, scale: 1, zIndex: 1 };
  assert.deepEqual([...claves[1].matchAll(/'(\w+)'/g)].map((m) => m[1]), Object.keys(pegado).sort());
  assert.ok(stickersDeEscenarioValidos([pegado]));
  assert.match(sql, /add column stickers jsonb not null default '\[\]'::jsonb\s+constraint escenario_jugador_stickers_check check \(public\.stickers_de_escenario_validos\(stickers\)\)/);
  assert.match(sql, /drop column slot_alto_izq,\s+drop column slot_alto_der,\s+drop column slot_bajo_der,/);
  assert.match(cuerpoDe('guardar_mi_escenario'), /insert into public\.escenario_jugador \(jugador_id, club_id, fondo_id, sticker_carta, stickers\)/);
  assert.match(cuerpoDe('mi_coleccion'), /'stickers', e\.stickers/);
  assert.match(cuerpoDe('sellar_escenario_jugador'), /jsonb_array_elements\(new\.stickers\)/);
});

test('stickersDeEscenarioValidos rechaza lo mismo que la base', () => {
  const ok = { instanceId: 'a', stickerId: 'bandera', xPct: 0, yPct: 100, rotation: -45, scale: 1.3, zIndex: 12 };
  assert.ok(stickersDeEscenarioValidos([]));
  assert.ok(stickersDeEscenarioValidos([ok]));
  const malos = [
    { ...ok, xPct: 100.5 }, { ...ok, yPct: -1 }, { ...ok, rotation: 46 }, { ...ok, scale: 0.7 }, { ...ok, zIndex: 0 },
    { ...ok, zIndex: 1.5 }, { ...ok, instanceId: '' }, { ...ok, instanceId: 'x'.repeat(41) }, { ...ok, stickerId: 3 },
    { ...ok, xPct: '10' }, { ...ok, extra: 1 }, (({ zIndex: _, ...resto }) => resto)(ok),
  ];
  for (const m of malos) assert.equal(stickersDeEscenarioValidos([m]), false, JSON.stringify(m));
  assert.equal(stickersDeEscenarioValidos([ok, ok]), false, 'instanceId repetido');
  assert.equal(stickersDeEscenarioValidos(Array.from({ length: 13 }, (_, i) => ({ ...ok, instanceId: `i${i}` }))), false, 'más de 12');
  assert.equal(stickersDeEscenarioValidos(null), false);
  // 0080: `variante` opcional, normal u holo (y nada más).
  assert.ok(stickersDeEscenarioValidos([{ ...ok, variante: 'holo' }]));
  assert.ok(stickersDeEscenarioValidos([{ ...ok, variante: 'normal' }]));
  assert.equal(stickersDeEscenarioValidos([{ ...ok, variante: 'dorado' }]), false);
  assert.equal(stickersDeEscenarioValidos([{ ...ok, variante: 1 }]), false);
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
  assert.doesNotMatch(sql, /grant [^;]*\bon (giro_semanal|escenario_jugador|cuenta_de_prueba)\b/);
  assert.doesNotMatch(sql, /create policy/);
  for (const t of ['giro_semanal', 'escenario_jugador', 'cuenta_de_prueba']) {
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
  const otorgadas = new Set([...sql.matchAll(/grant execute on function (\w+)\([^)]*\)\s+to (\w+);/g)].map((m) => `${m[1]}:${m[2]}`));
  assert.deepEqual([...otorgadas].sort(), rpc.map((f) => `${f}:authenticated`).sort());
  // La firma vieja se borra antes de crear la nueva: si no, quedaría otorgada una guardar_mi_escenario con slots.
  assert.match(sql, /drop function guardar_mi_escenario\(text, text, text\[\]\);/);
  assert.match(sql, /grant execute on function guardar_mi_escenario\(text, text, jsonb\)\s+to authenticated;/);
  for (const f of ['sellar_giro_semanal()', 'sellar_escenario_jugador()', 'coleccion_inicial()', 'ruleta_gajos()',
    'coleccion_de(uuid)', 'coleccion_tiene(uuid, text, text)', 'ruleta_entrenamientos(uuid, date, date)',
    'ruleta_resultado(giro_semanal)', 'ruleta_estado_de(uuid, date)', 'ruleta_girar(uuid, date)',
    'stickers_de_escenario_validos(jsonb)', 'sellar_cuenta_de_prueba()', 'es_cuenta_de_prueba(uuid)', 'coleccion_completa()']) {
    const nombre = f.replace(/[()[\]]/g, (c) => `\\${c}`);
    assert.match(sql, new RegExp(`revoke execute on function ${nombre}\\s+from public, anon, authenticated;`), f);
  }
});

test('cuenta de prueba (0079): todo el catálogo, ruleta sin meta y sin escribir; el resto no cambia', () => {
  // La colección entera sale de los dos dominios, no de una lista copiada.
  assert.match(cuerpoDe('coleccion_completa'), /'public\.id_de_sticker'::regtype::oid, 'public\.id_de_fondo'::regtype::oid/);
  assert.match(cuerpoDe('coleccion_de'), /from public\.coleccion_completa\(\) c\s+where public\.es_cuenta_de_prueba\(p_jugador\)/);
  // El giro de prueba sale antes de ruleta_girar y no escribe nada.
  const girar = cuerpoDe('girar_ruleta');
  const prueba = girar.slice(girar.indexOf('es_cuenta_de_prueba'), girar.indexOf('public.ruleta_girar('));
  assert.ok(prueba.length > 0, 'el desvío de prueba tiene que ir antes de ruleta_girar');
  assert.doesNotMatch(prueba, /insert|update|delete/i);
  assert.match(prueba, /from public\.ruleta_gajos\(\) g\s+order by random\(\)/);
  // ruleta_estado sólo le agrega dePrueba al de prueba: a los demás no les cambia las claves.
  assert.match(cuerpoDe('ruleta_estado'), /if public\.es_cuenta_de_prueba\(v_jugador\) then\s+return v_estado \|\| jsonb_build_object\('disponible', true, 'resultado', null, 'dePrueba', true\);\s+end if;\s+return v_estado;/);
  // Quién es de prueba no está en el repo (es público): ningún insert en la migración.
  assert.doesNotMatch(sinComentarios('supabase/migrations/0079_cuenta_de_prueba.sql'), /insert into (public\.)?cuenta_de_prueba/);
});

test('todas las funciones de 0077 y 0078 tienen search_path vacío', () => {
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
