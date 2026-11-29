// Los repos de la carta (0072) devuelven objetos de dominio en camelCase, conservan los null y no dejan pasar
// filas crudas. No hay red: se le pone un `rpc` falso al cliente compartido (que se crea sin conectar).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'http://localhost:54321';
process.env.SUPABASE_PUBLISHABLE_KEY = 'clave-de-prueba';

const { obtenerCliente } = await import('../src/data/cliente.js');
const { actualizarMiCarta } = await import('../src/data/repos/miCuenta.js');
const { cartaDeMisJugadores } = await import('../src/data/repos/jugadores.js');

const cliente = obtenerCliente();
let llamadas;

function responderRpc(data, error = null) {
  cliente.rpc = async (nombre, args) => {
    llamadas.push({ nombre, args });
    return { data, error };
  };
}

beforeEach(() => {
  llamadas = [];
});

// Inventada, con la forma que arma carta_en_json (0072).
const filaDeCarta = (cambios = {}) => ({
  lunes: '2026-11-23',
  stats: { CON: 41, TEC: 40, TIR: 40, TAC: 42, FIS: 40, ACT: 40 },
  xp: { CON: 0.5, TEC: 0, TIR: 0.25, TAC: 0, FIS: 0, ACT: 0 },
  edicion: null,
  ovr: 41,
  calidad: 'bronce',
  division: 1,
  ...cambios,
});

test('actualizarMiCarta no manda nada (el chico y la fecha salen de la base) y devuelve actual y anterior', async () => {
  responderRpc({ actual: filaDeCarta(), anterior: filaDeCarta({ lunes: '2026-11-16', xp: { CON: 0, TEC: 0, TIR: 0, TAC: 0, FIS: 0, ACT: 0 } }) });
  const carta = await actualizarMiCarta();
  assert.equal(llamadas[0].nombre, 'actualizar_mi_carta');
  assert.equal(llamadas[0].args, undefined);
  assert.deepEqual(carta.actual, {
    lunes: '2026-11-23',
    stats: { CON: 41, TEC: 40, TIR: 40, TAC: 42, FIS: 40, ACT: 40 },
    xp: { CON: 0.5, TEC: 0, TIR: 0.25, TAC: 0, FIS: 0, ACT: 0 },
    edicion: null,
    ovr: 41,
    calidad: 'bronce',
    division: 1,
  });
  assert.equal(carta.anterior.lunes, '2026-11-16');
});

test('actualizarMiCarta: sin semanas cerradas la carta es la inicial (lunes null) y la anterior es null', async () => {
  responderRpc({ actual: filaDeCarta({ lunes: null, stats: { CON: 40, TEC: 40, TIR: 40, TAC: 40, FIS: 40, ACT: 40 }, ovr: 40 }), anterior: null });
  const carta = await actualizarMiCarta();
  assert.equal(carta.actual.lunes, null);
  assert.equal(carta.anterior, null);
});

test('actualizarMiCarta conserva la edición y la división null de Edición Club y Leyenda', async () => {
  responderRpc({ actual: filaDeCarta({ edicion: 'en_llamas', calidad: 'club', division: null, ovr: 82 }), anterior: null });
  const { actual } = await actualizarMiCarta();
  assert.equal(actual.edicion, 'en_llamas');
  assert.equal(actual.calidad, 'club');
  assert.equal(actual.division, null);
});

test('actualizarMiCarta: quien no es jugador con cuenta recibe null, no una carta', async () => {
  responderRpc(null);
  assert.equal(await actualizarMiCarta(), null);
});

test('actualizarMiCarta no deja pasar campos que la base agregue (nada de filas crudas)', async () => {
  responderRpc({ actual: { ...filaDeCarta(), calculado_en: '2026-11-30', jugador_id: 'j-1' }, anterior: null });
  const { actual } = await actualizarMiCarta();
  assert.deepEqual(Object.keys(actual).sort(), ['calidad', 'division', 'edicion', 'lunes', 'ovr', 'stats', 'xp']);
});

test('cartaDeMisJugadores manda el plantel, devuelve jugadorId y la carta sin experiencia', async () => {
  const { xp, ...sinXp } = filaDeCarta();
  responderRpc([{ ...sinXp, jugadorId: 'j-1' }, { ...sinXp, jugadorId: 'j-2', edicion: 'destacado' }]);
  const cartas = await cartaDeMisJugadores('p-1');
  assert.deepEqual(llamadas[0], { nombre: 'carta_de_mis_jugadores', args: { p_plantel_id: 'p-1' } });
  assert.equal(cartas.length, 2);
  assert.equal(cartas[0].jugadorId, 'j-1');
  assert.equal(cartas[0].xp, null);
  assert.equal(cartas[1].edicion, 'destacado');
  assert.deepEqual(cartas[0].stats, { CON: 41, TEC: 40, TIR: 40, TAC: 42, FIS: 40, ACT: 40 });
});

test('cartaDeMisJugadores: plantel sin cartas es [], y quien no es entrenador del plantel recibe null', async () => {
  responderRpc([]);
  assert.deepEqual(await cartaDeMisJugadores('p-1'), []);
  responderRpc(null);
  assert.equal(await cartaDeMisJugadores('p-1'), null);
});

test('un error de la base se lanza, para que la pantalla lo cuente con sus helpers', async () => {
  responderRpc(null, new Error('PGRST301'));
  await assert.rejects(actualizarMiCarta(), /PGRST301/);
  await assert.rejects(cartaDeMisJugadores('p-1'), /PGRST301/);
});
