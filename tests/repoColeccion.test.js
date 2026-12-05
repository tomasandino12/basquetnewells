// Los repos de la colección (0077 y 0078) devuelven objetos de dominio en camelCase, conservan el null de «no es un jugador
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

const PEGADO = { instanceId: 'p-1', stickerId: 'bandera', xPct: 12.5, yPct: 80.25, rotation: -7, scale: 1.1, zIndex: 1 };

test('mapea a camelCase y conserva null', async () => {
  responderRpc({
    stickers: ['bandera', 'tapon'],
    fondos: ['parquet'],
    escenario: { fondo: null, carta: 'tapon', stickers: [{ ...PEGADO, xPct: '12.5', extra: 1 }], jugador_id: 'j-1', cambiado_en: 'x' },
    club_id: 'c-1',
  });
  assert.deepEqual(await miColeccion(), {
    stickers: ['bandera', 'tapon'],
    fondos: ['parquet'],
    fondosCarta: [], titulos: [], holo: [],
    escenario: { fondo: null, carta: 'tapon', stickers: [{ ...PEGADO, xPct: 12.5 }], titulo: null, fondoCarta: null },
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
  assert.equal('dePrueba' in (await estadoDeRuleta()), false, 'a una cuenta normal no se le agrega dePrueba');

  responderRpc({ disponible: true, entrenamientos: 0, meta: 3, lunes: '2026-11-30', resultado: null, dePrueba: true });
  assert.equal((await estadoDeRuleta()).dePrueba, true);

  responderRpc({ gajo: 4, premio: { tipo: 'puntos', id: null }, yaGirada: true });
  assert.deepEqual(await girarRuleta(), { gajo: 4, premio: { tipo: 'puntos', id: null }, yaGirada: true });
  responderRpc({ gajo: 5, premio: { tipo: 'puntos', id: '15' }, yaGirada: false, dePrueba: true });
  assert.deepEqual(await girarRuleta(), { gajo: 5, premio: { tipo: 'puntos', id: '15' }, yaGirada: false, dePrueba: true });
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

test('un escenario sin guardar llega con stickers [] (nunca undefined) y uno roto se deja afuera', async () => {
  responderRpc({ stickers: ['bandera'], fondos: [], escenario: { fondo: null, carta: null, stickers: null } });
  assert.deepEqual((await miColeccion()).escenario, { fondo: null, carta: null, stickers: [], titulo: null, fondoCarta: null });
  responderRpc({ stickers: [], fondos: [] });
  assert.deepEqual(await miColeccion(), { stickers: [], fondos: [], fondosCarta: [], titulos: [], holo: [], escenario: { fondo: null, carta: null, stickers: [], titulo: null, fondoCarta: null } });
  responderRpc({ stickers: [], fondos: [], escenario: { fondo: null, carta: null, stickers: [PEGADO, { ...PEGADO, instanceId: 'p-2', xPct: 'x' }, null] } });
  assert.deepEqual((await miColeccion()).escenario.stickers, [PEGADO]);
});

test('guardarMiEscenario manda fondo, carta y los stickers pegados (sólo sus 7 claves) y devuelve la colección', async () => {
  responderRpc({ stickers: ['bandera'], fondos: ['parquet'], escenario: { fondo: 'parquet', carta: null, stickers: [PEGADO] } });
  const r = await guardarMiEscenario({ fondo: 'parquet', carta: undefined, stickers: [{ ...PEGADO, arrastrando: true }] });
  assert.deepEqual(llamadas[0], {
    nombre: 'guardar_mi_escenario',
    args: { p_fondo: 'parquet', p_carta: null, p_stickers: [PEGADO] },
  });
  assert.deepEqual(r.escenario, { fondo: 'parquet', carta: null, stickers: [PEGADO], titulo: null, fondoCarta: null });
});

test('un pegado holo conserva su variante al leer y al guardar; la normal no manda la clave', async () => {
  const holo = { ...PEGADO, instanceId: 'p-2', variante: 'holo' };
  responderRpc({ stickers: ['bandera'], fondos: [], escenario: { fondo: null, carta: null, stickers: [holo, { ...PEGADO, variante: 'normal' }] } });
  assert.deepEqual((await miColeccion()).escenario.stickers, [holo, PEGADO]);
  responderRpc({ stickers: ['bandera'], fondos: [], escenario: { fondo: null, carta: null, stickers: [holo] } });
  await guardarMiEscenario({ fondo: null, carta: null, stickers: [holo, { ...PEGADO, variante: 'normal' }] });
  assert.deepEqual(llamadas.at(-1).args.p_stickers, [holo, PEGADO]);
});

test('null si no es jugador', async () => {
  responderRpc(null);
  assert.equal(await miColeccion(), null);
  assert.equal(await guardarMiEscenario({ fondo: null, carta: null, stickers: [] }), null);
  assert.equal(await estadoDeRuleta(), null);
  assert.equal(await girarRuleta(), null);
  assert.equal(await misHitosDeCarta(), null);
});

test('un error de la base se propaga con su código', async () => {
  responderRpc(null, new Error('FALTAN_ENTRENAMIENTOS'));
  await assert.rejects(girarRuleta(), /FALTAN_ENTRENAMIENTOS/);
  responderRpc(null, new Error('NO_LO_TENES'));
  await assert.rejects(guardarMiEscenario({ fondo: 'vestuario', carta: null, stickers: [] }), /NO_LO_TENES/);
});
