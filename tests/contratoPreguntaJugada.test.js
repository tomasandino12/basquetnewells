import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TOPES_PREGUNTA } from '../src/data/preguntaJugada.js';

/**
 * El repaso de jugadas (0070, spec 2026-11-29 §0070). Dos cosas:
 *
 * 1. Los topes de la pregunta viven en los checks de `pregunta_jugada` y en
 *    TOPES_PREGUNTA de src/data/preguntaJugada.js. Si se desincronizan, el
 *    editor deja escribir algo que la base rechaza al guardar.
 * 2. La frontera del jugador: la correcta no sale nunca hacia él, marcar_repaso
 *    no recibe la fecha ni deja elegir de quién, y el conteo del profe no nombra
 *    jugadores ni aciertos y respeta el piso de 3 cuentas.
 *
 * Modelo: tests/contratoJugada.test.js y tests/contratoConstancia.test.js.
 */

const sql = readFileSync('supabase/migrations/0070_repaso_jugadas.sql', 'utf8').replace(/\r\n/g, '\n');
const sinComentarios = sql.replace(/--.*$/gm, '');

function cuerpoDe(nombre) {
  const desde = sinComentarios.search(new RegExp(`create (or replace )?function ${nombre}\\(`));
  assert.ok(desde >= 0, `no encontré "create function ${nombre}(": ¿cambió la migración?`);
  const hasta = sinComentarios.indexOf('\n$fn$;', desde);
  assert.ok(hasta > desde, `no encontré el cierre de ${nombre}`);
  return sinComentarios.slice(desde, hasta);
}

test('el tope del enunciado coincide', () => {
  const m = sinComentarios.match(/enunciado text not null check \(char_length\(enunciado\) <= (\d+)\)/);
  assert.ok(m, 'no encontré el check del enunciado');
  assert.equal(Number(m[1]), TOPES_PREGUNTA.enunciado);
});

test('el tope de cada opción coincide', () => {
  const cuerpo = cuerpoDe('pregunta_opciones_validas');
  const m = cuerpo.match(/char_length\(o\) <= (\d+)/);
  assert.ok(m, 'no encontré el largo de la opción en pregunta_opciones_validas');
  assert.equal(Number(m[1]), TOPES_PREGUNTA.opcion);
  assert.match(cuerpo, /immutable/);
  assert.match(sinComentarios, /check \(public\.pregunta_opciones_validas\(opciones\)\)/);
});

test('la cantidad de opciones coincide', () => {
  const m = sinComentarios.match(/check \(array_ndims\(opciones\) = 1 and cardinality\(opciones\) between (\d+) and (\d+)\)/);
  assert.ok(m, 'no encontré el check de cantidad de opciones');
  assert.equal(Number(m[1]), TOPES_PREGUNTA.minOpciones);
  assert.equal(Number(m[2]), TOPES_PREGUNTA.maxOpciones);
  assert.match(sinComentarios, /check \(correcta >= 0 and correcta < cardinality\(opciones\)\)/);
});

test('practica_jugador sigue cerrada: los grants de tablas son sólo de pregunta_jugada', () => {
  const grants = [...sinComentarios.matchAll(/grant\s+(select|insert|update|delete|all|truncate)\b[^;]*?\bon\s+(\w+)/gi)];
  assert.ok(grants.length > 0);
  for (const g of grants) assert.equal(g[2], 'pregunta_jugada', `grant sobre ${g[2]}`);
  const policies = [...sinComentarios.matchAll(/create\s+policy\s+\w+\s+on\s+(\w+)/gi)];
  for (const p of policies) assert.equal(p[1], 'pregunta_jugada', `policy sobre ${p[1]}`);
  assert.match(sinComentarios, /revoke all on pregunta_jugada from public, anon, authenticated/);
  assert.match(sinComentarios, /alter table pregunta_jugada enable row level security/);
});

test('pregunta_jugada: sólo el autor de la jugada la escribe', () => {
  for (const p of ['pregunta_jugada_crear', 'pregunta_jugada_editar', 'pregunta_jugada_borrar']) {
    const desde = sinComentarios.indexOf(`create policy ${p} `);
    assert.ok(desde >= 0, `falta la policy ${p}`);
    const cuerpo = sinComentarios.slice(desde, sinComentarios.indexOf(';', desde));
    assert.match(cuerpo, /j\.creado_por = auth\.uid\(\)/, `${p} no mira al autor de la jugada`);
    assert.match(cuerpo, /es_entrenador_de\(pregunta_jugada\.club_id\)/, `${p} no exige ser del cuerpo técnico`);
  }
});

test('mis_preguntas_de_jugadas: nunca la correcta ni el autor', () => {
  assert.match(sinComentarios, /create function mis_preguntas_de_jugadas\(\)\nreturns table \(jugada_id uuid, enunciado text, opciones text\[\]\)/);
  const cuerpo = cuerpoDe('mis_preguntas_de_jugadas');
  assert.match(cuerpo, /v_jugador uuid := public\.mi_jugador\(\)/);
  assert.match(cuerpo, /select q\.jugada_id, q\.enunciado, q\.opciones\n/);
  assert.doesNotMatch(cuerpo, /correcta|creado_por/);
  assert.match(cuerpo, /pe\.jugador_id = v_jugador\s+and pe\.hasta is null/);
});

test('marcar_repaso: la fecha la pone el servidor y es un intento por día', () => {
  assert.match(sinComentarios, /create function marcar_repaso\(p_jugada_id uuid, p_opcion integer\)/);
  const cuerpo = cuerpoDe('marcar_repaso');
  assert.doesNotMatch(cuerpo, /p_fecha|p_dia|p_jugador\b/, 'no puede recibir la fecha ni de quién');
  assert.match(cuerpo, /v_hoy date := \(now\(\) at time zone 'America\/Argentina\/Buenos_Aires'\)::date;/);
  assert.match(cuerpo, /values \(v_jugador, v_club, v_hoy, 'jugada', p_jugada_id, v_acerto\)/);
  // Sólo jugadas asignadas a un plantel donde está hoy.
  assert.match(cuerpo, /pe\.jugador_id = v_jugador\s+and pe\.hasta is null/);
  // Ya repasada hoy: devuelve lo guardado antes de mirar la pregunta.
  assert.ok(cuerpo.indexOf("'yaHoy', true") < cuerpo.indexOf('from public.pregunta_jugada q'));
  // La correcta sólo se usa para comparar: no sale en la respuesta.
  const salidas = [...cuerpo.matchAll(/jsonb_build_object\(([^)]*)\)/g)].map((m) => m[1]).join('\n');
  assert.doesNotMatch(salidas, /correcta|opciones/);
  assert.match(sinComentarios, /create unique index practica_jugada_por_dia\s+on practica_jugador \(jugador_id, fecha, jugada_id\) where tipo = 'jugada'/);
});

test('mis_repasos: lo suyo, 12 semanas, sin mezclar con la rutina', () => {
  const cuerpo = cuerpoDe('mis_repasos');
  assert.match(cuerpo, /jsonb_build_object\('fecha', p\.fecha, 'jugadaId', p\.jugada_id, 'acerto', p\.acerto\)/);
  assert.match(cuerpo, /p\.jugador_id = v_jugador\s+and p\.tipo = 'jugada'\s+and p\.fecha > v_hoy - 84/);
});

test('repasos_del_plantel: sin ids ni aciertos y con mínimo 3', () => {
  const cuerpo = cuerpoDe('repasos_del_plantel');
  assert.match(cuerpo, /if not public\.puede_ver_plantel\(p_plantel_id\) then\s+return null;/);
  assert.match(cuerpo, /c_minimo constant integer := 3;/);
  const salida = cuerpo.slice(cuerpo.indexOf('select jsonb_build_object'));
  assert.doesNotMatch(salida, /jugador|nombre|user_id|acert/i, 'la salida no puede nombrar jugadores ni aciertos');
  for (const clave of ['estaSemana', 'algunaVez']) {
    assert.match(cuerpo, new RegExp(`'${clave}',[^\\n]*>= c_minimo`), `${clave} sin el piso de cuentas`);
  }
});

test('si se borra la jugada, el día repasado queda', () => {
  assert.match(sinComentarios, /references jugada \(club_id, id\) on delete set null \(jugada_id\)/);
  const sello = cuerpoDe('sellar_practica');
  assert.match(sello, /or new\.jugada_id is not null/);
  assert.match(sello, /new\.acerto\)\s+is distinct from/);
});
