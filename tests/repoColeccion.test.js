// Los repos de la colección (0077) devuelven objetos de dominio en camelCase, conservan el null de «no es un jugador
// con cuenta» y no dejan pasar nada de más. No hay red: se le pone un `rpc` falso al cliente compartido (que se crea
// sin conectar). Modelo: tests/repoPuntos.test.js.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'http://localhost:54321';
process.env.SUPABASE_PUBLISHABLE_KEY = 'clave-de-prueba';

const { obtenerCliente } = await import('../src/data/cliente.js');
const { miColeccion, guardarMiEscenario, estadoDeRuleta, girarRuleta, misHitosDeCarta } = await import('../src/data/repos/coleccion.js');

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

test('mapea a camelCase y conserva null', async () => {
  responderRpc({
    stickers: ['escudo', 'figura'],
    fondos: ['parquet'],
    escenario: { fondo: null, carta: 'figura', slots: ['escudo', null, null], jugador_id: 'j-1', cambiado_en: 'x' },
    club_id: 'c-1',
  });
  assert.deepEqual(await miColeccion(), {
    stickers: ['escudo', 'figura'],
    fondos: ['parquet'],
    escenario: { fondo: null, carta: 'figura', slots: ['escudo', null, null] },
  });
  assert.equal(llamadas[0].nombre, 'mi_coleccion');
  assert.equal(llamadas[0].args, undefined);

  responderRpc({
    disponible: false, entrenamientos: '3', meta: 3, lunes: '2026-11-30',
    resultado: { gajo: 2, premio: { tipo: 'fondo', id: 'estadio' } }, jugador_id: 'j-1',
  });
  assert.deepEqual(await estadoDeRuleta(), {
    disponible: false, entrenamientos: 3, meta: 3, lunes: '2026-11-30',
    resultado: { gajo: 2, premio: { tipo: 'fondo', id: 'estadio' } },
  });

  responderRpc({ disponible: true, entrenamientos: 3, meta: 3, lunes: '2026-11-30', resultado: null });
  assert.equal((await estadoDeRuleta()).resultado, null);

  responderRpc({ gajo: 4, premio: { tipo: 'puntos', id: null }, yaGirada: true });
  assert.deepEqual(await girarRuleta(), { gajo: 4, premio: { tipo: 'puntos', id: null }, yaGirada: true });
  assert.equal(llamadas.at(-1).nombre, 'girar_ruleta');
  assert.equal(llamadas.at(-1).args, undefined);

  responderRpc([
    { lunes: '2026-09-07', ovr: 40, calidad: 'bronce', division: 1 },
    { lunes: '2027-03-01', ovr: '80', calidad: 'club', division: null, xp: { CON: 0 } },
  ]);
  assert.deepEqual(await misHitosDeCarta(), [
    { lunes: '2026-09-07', ovr: 40, calidad: 'bronce', division: 1 },
    { lunes: '2027-03-01', ovr: 80, calidad: 'club', division: null },
  ]);
});

test('un escenario sin guardar o incompleto llega con sus 3 slots en null (nunca undefined)', async () => {
  responderRpc({ stickers: ['escudo'], fondos: [], escenario: { fondo: null, carta: null, slots: [] } });
  assert.deepEqual((await miColeccion()).escenario, { fondo: null, carta: null, slots: [null, null, null] });
  responderRpc({ stickers: [], fondos: [] });
  assert.deepEqual(await miColeccion(), { stickers: [], fondos: [], escenario: { fondo: null, carta: null, slots: [null, null, null] } });
});

test('guardarMiEscenario manda fondo, carta y los 3 slots (vacío es null) y devuelve la colección', async () => {
  responderRpc({ stickers: ['escudo'], fondos: ['parquet'], escenario: { fondo: 'parquet', carta: null, slots: [null, 'escudo', null] } });
  const r = await guardarMiEscenario({ fondo: 'parquet', carta: null, slots: [undefined, 'escudo', null] });
  assert.deepEqual(llamadas[0], {
    nombre: 'guardar_mi_escenario',
    args: { p_fondo: 'parquet', p_carta: null, p_slots: [null, 'escudo', null] },
  });
  assert.deepEqual(r.escenario, { fondo: 'parquet', carta: null, slots: [null, 'escudo', null] });
});

test('null si no es jugador', async () => {
  responderRpc(null);
  assert.equal(await miColeccion(), null);
  assert.equal(await guardarMiEscenario({ fondo: null, carta: null, slots: [null, null, null] }), null);
  assert.equal(await estadoDeRuleta(), null);
  assert.equal(await girarRuleta(), null);
  assert.equal(await misHitosDeCarta(), null);
});

test('un error de la base se propaga con su código', async () => {
  responderRpc(null, new Error('FALTAN_ENTRENAMIENTOS'));
  await assert.rejects(girarRuleta(), /FALTAN_ENTRENAMIENTOS/);
  responderRpc(null, new Error('NO_LO_TENES'));
  await assert.rejects(guardarMiEscenario({ fondo: 'vestuario', carta: null, slots: [null, null, null] }), /NO_LO_TENES/);
});
