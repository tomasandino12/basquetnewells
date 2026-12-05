// Los repos de la economía (0080 y 0081) devuelven objetos de dominio en camelCase, conservan el null de «no es un
// jugador con cuenta», no dejan pasar nada de más y tiran los errores con su código. Sin red: `rpc` falso sobre el
// cliente compartido. Modelo: tests/repoColeccion.test.js.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'http://localhost:54321';
process.env.SUPABASE_PUBLISHABLE_KEY = 'clave-de-prueba';

const { obtenerCliente } = await import('../src/data/cliente.js');
const { misSobres, abrirSobre, abrirSobreDePrueba, estadoDeTienda, comprar, usarProtector } = await import('../src/data/repos/economia.js');
const { girarRuletaDePrueba, guardarMiVitrina } = await import('../src/data/repos/coleccion.js');
const { ERRORES_DE_ECONOMIA } = await import('../src/data/economia.js');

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

test('mapea tienda_estado', async () => {
  responderRpc({
    saldo: '120', protectores: 1, maxProtectores: 2, jugador_id: 'j-1', faltasCubribles: ['2026-12-01'],
    buffs: [{ tipo: 'puntos_x2', hasta: '2026-12-11', sobresRestantes: null }, { tipo: 'suerte_epica_x2', hasta: null, sobresRestantes: '2' }],
    sobresSinAbrir: 3,
    rotacion: [{ tipo: 'sticker', id: 'tapon', variante: 'holo', rareza: 'epico', precio: '96', loTenes: false, lugar: 1 }],
    sobres: [{ calidad: 'bronce', precio: 40 }],
    protector: { precio: 60, max: 2 },
    lunes: '2026-11-30', cierraEn: '2026-12-07T03:00:00+00:00', dePrueba: false,
  });
  assert.deepEqual(await estadoDeTienda(), {
    saldo: 120, protectores: 1, maxProtectores: 2, faltasCubribles: ['2026-12-01'],
    buffs: [{ tipo: 'puntos_x2', hasta: '2026-12-11', sobresRestantes: null }, { tipo: 'suerte_epica_x2', hasta: null, sobresRestantes: 2 }],
    sobresSinAbrir: 3,
    rotacion: [{ tipo: 'sticker', id: 'tapon', variante: 'holo', rareza: 'epico', precio: 96, loTenes: false }],
    sobres: [{ calidad: 'bronce', precio: 40 }],
    protector: { precio: 60, max: 2 },
    lunes: '2026-11-30', cierraEn: '2026-12-07T03:00:00+00:00', dePrueba: false,
  });
  assert.deepEqual(llamadas[0], { nombre: 'tienda_estado', args: undefined });

  responderRpc({ saldo: 0, protectores: 0, maxProtectores: 2, buffs: null, sobresSinAbrir: 0, rotacion: null, sobres: null, protector: { precio: 60, max: 2 }, lunes: '2026-11-30', cierraEn: 'x' });
  const vacia = await estadoDeTienda();
  assert.deepEqual([vacia.buffs, vacia.rotacion, vacia.sobres, vacia.faltasCubribles, vacia.dePrueba], [[], [], [], [], false]);
});

test('mapea abrir_sobre y mis_sobres', async () => {
  responderRpc({
    id: 's-1', calidad: 'oro', conSuerte: true, yaAbierto: false,
    premios: [
      { tipo: 'sticker', id: 'tapon', variante: 'holo', rareza: 'epico', repetido: false, puntos: 0 },
      { tipo: 'titulo', id: 'capitan', variante: 'normal', rareza: 'raro', repetido: true, puntos: '10', extra: 1 },
    ],
  });
  assert.deepEqual(await abrirSobre('s-1'), {
    id: 's-1', calidad: 'oro', conSuerte: true, yaAbierto: false,
    premios: [
      { tipo: 'sticker', id: 'tapon', variante: 'holo', rareza: 'epico', repetido: false, puntos: 0 },
      { tipo: 'titulo', id: 'capitan', variante: 'normal', rareza: 'raro', repetido: true, puntos: 10 },
    ],
  });
  assert.deepEqual(llamadas[0], { nombre: 'abrir_sobre', args: { p_sobre: 's-1' } });

  responderRpc({ id: null, calidad: 'leyenda', premios: [], conSuerte: true, yaAbierto: false, dePrueba: true });
  assert.deepEqual(await abrirSobreDePrueba('leyenda', true), { id: null, calidad: 'leyenda', premios: [], conSuerte: true, yaAbierto: false, dePrueba: true });
  assert.deepEqual(llamadas.at(-1).args, { p_calidad: 'leyenda', p_suerte: true });

  responderRpc({ sinAbrir: [{ id: 's-2', calidad: 'bronce', origen: 'hito', creadoEn: '2026-12-01T10:00:00Z', jugador_id: 'j' }], suerte: 1 });
  assert.deepEqual(await misSobres(), { sinAbrir: [{ id: 's-2', calidad: 'bronce', origen: 'hito', creadoEn: '2026-12-01T10:00:00Z' }], suerte: 1 });
});

test('comprar manda tipo, id y variante, y mapea la compra', async () => {
  responderRpc({ tipo: 'sobre', id: 'plata', variante: 'normal', precio: 80, sobre: 's-9', saldo: '40', dePrueba: false });
  assert.deepEqual(await comprar({ tipo: 'sobre', id: 'plata' }), { tipo: 'sobre', id: 'plata', variante: 'normal', precio: 80, sobre: 's-9', saldo: 40, dePrueba: false });
  assert.deepEqual(llamadas[0], { nombre: 'comprar', args: { p_tipo: 'sobre', p_id: 'plata', p_variante: 'normal' } });

  responderRpc({ tipo: 'protector', id: null, variante: 'normal', precio: 60, sobre: null, saldo: 0, dePrueba: false });
  assert.equal((await comprar({ tipo: 'protector' })).id, null);
  assert.deepEqual(llamadas.at(-1).args, { p_tipo: 'protector', p_id: null, p_variante: 'normal' });
});

test('ruleta de prueba y guardar la vitrina, en repos/coleccion.js', async () => {
  responderRpc({ gajo: 1, premio: { tipo: 'puntos', id: '10' }, yaGirada: false, dePrueba: true });
  assert.deepEqual(await girarRuletaDePrueba(1), { gajo: 1, premio: { tipo: 'puntos', id: '10' }, yaGirada: false, dePrueba: true });
  assert.deepEqual(llamadas[0], { nombre: 'girar_ruleta_de_prueba', args: { p_forzar: 1 } });
  await girarRuletaDePrueba();
  assert.deepEqual(llamadas.at(-1).args, { p_forzar: null });

  responderRpc({ stickers: [], fondos: [], fondosCarta: ['rojinegro'], titulos: ['capitan'], holo: [], escenario: { fondo: null, carta: null, stickers: [], titulo: 'capitan', fondoCarta: 'rojinegro' } });
  const c = await guardarMiVitrina({ fondo: null, carta: null, stickers: [], titulo: 'capitan', fondoCarta: 'rojinegro' });
  assert.deepEqual(llamadas.at(-1), {
    nombre: 'guardar_mi_vitrina',
    args: { p_fondo: null, p_carta: null, p_stickers: [], p_titulo: 'capitan', p_fondo_carta: 'rojinegro' },
  });
  assert.deepEqual([c.fondosCarta, c.titulos, c.escenario.titulo, c.escenario.fondoCarta], [['rojinegro'], ['capitan'], 'capitan', 'rojinegro']);
});

test('traduce errores con código: llegan con su código en message', async () => {
  for (const codigo of ERRORES_DE_ECONOMIA) {
    responderRpc(null, { message: codigo, code: 'P0001' });
    await assert.rejects(comprar({ tipo: 'sobre', id: 'oro' }), (e) => e.message === codigo && e.code === 'P0001');
  }
  responderRpc(null, new Error('NO_EXISTE'));
  await assert.rejects(abrirSobre('ajeno'), /NO_EXISTE/);
});

test('null sin jugador', async () => {
  responderRpc(null);
  assert.equal(await misSobres(), null);
  assert.equal(await abrirSobre('s-1'), null);
  assert.equal(await abrirSobreDePrueba('oro'), null);
  assert.equal(await estadoDeTienda(), null);
  assert.equal(await comprar({ tipo: 'protector' }), null);
  assert.equal(await usarProtector('2026-12-01'), null);
  assert.equal(await girarRuletaDePrueba(), null);
  assert.equal(await guardarMiVitrina({ fondo: null, carta: null, stickers: [], titulo: null, fondoCarta: null }), null);
});

test('usarProtector llama a usar_protector con la fecha y mapea la respuesta', async () => {
  responderRpc({ fecha: '2026-12-01', protectores: '1', puntos: 15, dePrueba: false, jugador_id: 'j-1' });
  assert.deepEqual(await usarProtector('2026-12-01'), { fecha: '2026-12-01', protectores: 1, puntos: 15, dePrueba: false });
  assert.deepEqual(llamadas.at(-1), { nombre: 'usar_protector', args: { p_fecha: '2026-12-01' } });
  for (const codigo of ['SIN_PROTECTOR', 'FECHA_INVALIDA', 'NO_HAY_FALTA', 'YA_CUBIERTO']) {
    responderRpc(null, { message: codigo, code: 'P0001' });
    await assert.rejects(usarProtector('2026-12-01'), (e) => e.message === codigo);
  }
});
