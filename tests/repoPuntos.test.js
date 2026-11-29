// Los repos de los puntos (0073) devuelven objetos de dominio en camelCase, conservan el null de «no es un jugador
// con cuenta» / «no sos del cuerpo técnico» y no dejan pasar nada de más. No hay red: se le pone un `rpc` falso al
// cliente compartido (que se crea sin conectar).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'http://localhost:54321';
process.env.SUPABASE_PUBLISHABLE_KEY = 'clave-de-prueba';

const { obtenerCliente } = await import('../src/data/cliente.js');
const { misPuntos } = await import('../src/data/repos/miCuenta.js');
const { puntosDelPlantel } = await import('../src/data/repos/jugadores.js');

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

test('misPuntos no manda nada (el chico sale de la base) y devuelve saldo y movimientos en camelCase', async () => {
  responderRpc({
    saldo: 120,
    movimientos: [
      { fecha: '2026-11-28', motivo: 'reconocimiento', puntos: 10, tipo: 'defensa', prueba: null, racha: null },
      { fecha: '2026-11-27', motivo: 'racha', puntos: 15, tipo: null, prueba: null, racha: 5 },
      { fecha: '2026-11-20', motivo: 'marca_personal', puntos: 15, tipo: null, prueba: 'sprint', racha: null },
      { fecha: '2026-11-18', motivo: 'volvio_de_lesion', puntos: 20 },
    ],
  });
  const r = await misPuntos();
  assert.equal(llamadas[0].nombre, 'mis_puntos');
  assert.equal(llamadas[0].args, undefined);
  assert.equal(r.saldo, 120);
  assert.deepEqual(r.movimientos[0], { fecha: '2026-11-28', motivo: 'reconocimiento', puntos: 10, tipo: 'defensa', prueba: null, racha: null });
  assert.equal(r.movimientos[1].racha, 5);
  assert.equal(r.movimientos[2].prueba, 'sprint');
  // Lo que no llegó queda null: nunca undefined ni inventado.
  assert.deepEqual(r.movimientos[3], { fecha: '2026-11-18', motivo: 'volvio_de_lesion', puntos: 20, tipo: null, prueba: null, racha: null });
});

test('misPuntos: no deja pasar autor, plantel ni lesión aunque la base los mandara', async () => {
  responderRpc({
    saldo: 20,
    movimientos: [{ fecha: '2026-11-18', motivo: 'volvio_de_lesion', puntos: 20, creado_por: 'u-1', plantel_id: 'p-1', zona: 'rodilla', referencia: 'l-1' }],
  });
  const r = await misPuntos();
  assert.deepEqual(Object.keys(r.movimientos[0]).sort(), ['fecha', 'motivo', 'prueba', 'puntos', 'racha', 'tipo']);
});

test('misPuntos: saldo y puntos numéricos aunque lleguen como texto, y sin movimientos es una lista vacía', async () => {
  responderRpc({ saldo: '35', movimientos: [{ fecha: '2026-11-18', motivo: 'presente', puntos: '5' }] });
  assert.deepEqual(await misPuntos(), {
    saldo: 35,
    movimientos: [{ fecha: '2026-11-18', motivo: 'presente', puntos: 5, tipo: null, prueba: null, racha: null }],
  });
  responderRpc({ saldo: 0 });
  assert.deepEqual(await misPuntos(), { saldo: 0, movimientos: [] });
});

test('misPuntos: quien no es jugador con cuenta recibe null (no un saldo de 0)', async () => {
  responderRpc(null);
  assert.equal(await misPuntos(), null);
});

test('misPuntos: un error de la base se propaga', async () => {
  responderRpc(null, new Error('falló'));
  await assert.rejects(misPuntos(), /falló/);
});

test('puntosDelPlantel manda el plantel y devuelve sólo jugadorId y saldo', async () => {
  responderRpc([{ jugadorId: 'j-1', saldo: 45, movimientos: [{ puntos: 5 }] }, { jugadorId: 'j-2', saldo: '0' }]);
  const r = await puntosDelPlantel('p-1');
  assert.deepEqual(llamadas[0], { nombre: 'puntos_del_plantel', args: { p_plantel_id: 'p-1' } });
  assert.deepEqual(r, [{ jugadorId: 'j-1', saldo: 45 }, { jugadorId: 'j-2', saldo: 0 }]);
});

test('puntosDelPlantel: el coordinador puro recibe null, no una lista vacía', async () => {
  responderRpc(null);
  assert.equal(await puntosDelPlantel('p-1'), null);
  responderRpc([]);
  assert.deepEqual(await puntosDelPlantel('p-1'), []);
});
