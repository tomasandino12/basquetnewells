// Los repos de la foto de la carta (0074 y 0075) devuelven objetos de dominio en camelCase, conservan el null de
// «no sos jugador / no sos del cuerpo técnico», traducen los errores con código de la base y nunca mandan la
// foto a otro lado que no sea Storage. No hay red: se le pone un `rpc` y un `storage` falsos al cliente compartido
// (que se crea sin conectar) y un `fetch` falso.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'http://localhost:54321';
process.env.SUPABASE_PUBLISHABLE_KEY = 'clave-de-prueba';

const { obtenerCliente } = await import('../src/data/cliente.js');
const { bajarFoto, fotosDelPlantel, miFotoDeCarta, sacarFotoDeJugador, subirMiFoto, urlDeFoto } = await import('../src/data/repos/fotos.js');
const { TOPE_BYTES } = await import('../src/data/fotoDeCarta.js');

const cliente = obtenerCliente();
const fetchOriginal = globalThis.fetch;
let llamadas;

function responderRpc(respuestas) {
  cliente.rpc = async (nombre, args) => {
    llamadas.push({ nombre, args });
    const r = respuestas[nombre];
    return typeof r === 'function' ? r(args) : r;
  };
}

function ponerStorage({ upload = { error: null }, firmar = { data: { signedUrl: 'https://storage.ejemplo.test/firmada' }, error: null } } = {}) {
  Object.defineProperty(cliente, 'storage', {
    configurable: true,
    value: {
      from(bucket) {
        return {
          async upload(ruta, archivo, opciones) {
            llamadas.push({ nombre: 'storage.upload', bucket, ruta, archivo, opciones });
            return upload;
          },
          async createSignedUrl(ruta, segundos) {
            llamadas.push({ nombre: 'storage.createSignedUrl', bucket, ruta, segundos });
            return firmar;
          },
        };
      },
    },
  });
}

const webp = (bytes = 1000) => new Blob([new Uint8Array(bytes)], { type: 'image/webp' });

beforeEach(() => {
  llamadas = [];
});
afterEach(() => {
  globalThis.fetch = fetchOriginal;
});

test('miFotoDeCarta no manda nada (el chico sale de la base) y devuelve tieneFoto, subidaEn y proximoCambio', async () => {
  responderRpc({ mi_foto_de_carta: { data: { tieneFoto: true, subidaEn: '2026-11-29T15:00:00Z', proximoCambio: '2027-05-28', ruta: 'c/j' }, error: null } });
  const r = await miFotoDeCarta();
  assert.equal(llamadas[0].nombre, 'mi_foto_de_carta');
  assert.equal(llamadas[0].args, undefined);
  // Sólo esas tres cosas, aunque la base mandara más.
  assert.deepEqual(r, { tieneFoto: true, subidaEn: '2026-11-29T15:00:00Z', proximoCambio: '2027-05-28' });
});

test('miFotoDeCarta: sin foto, lo que no llegó queda null (no undefined) y tieneFoto es un booleano', async () => {
  responderRpc({ mi_foto_de_carta: { data: { tieneFoto: false }, error: null } });
  assert.deepEqual(await miFotoDeCarta(), { tieneFoto: false, subidaEn: null, proximoCambio: null });
});

test('miFotoDeCarta: quien no es jugador con cuenta recibe null y un error de la base se propaga', async () => {
  responderRpc({ mi_foto_de_carta: { data: null, error: null } });
  assert.equal(await miFotoDeCarta(), null);
  responderRpc({ mi_foto_de_carta: { data: null, error: new Error('falló') } });
  await assert.rejects(miFotoDeCarta(), /falló/);
});

test('fotosDelPlantel manda el plantel y devuelve sólo jugadorId y tieneFoto', async () => {
  responderRpc({ fotos_del_plantel: { data: [{ jugadorId: 'j-1', tieneFoto: true, ruta: 'c/j-1' }, { jugadorId: 'j-2', tieneFoto: false }], error: null } });
  const r = await fotosDelPlantel('p-1');
  assert.deepEqual(llamadas[0], { nombre: 'fotos_del_plantel', args: { p_plantel_id: 'p-1' } });
  assert.deepEqual(r, [{ jugadorId: 'j-1', tieneFoto: true }, { jugadorId: 'j-2', tieneFoto: false }]);
});

test('fotosDelPlantel: el coordinador puro recibe null, no una lista vacía', async () => {
  responderRpc({ fotos_del_plantel: { data: null, error: null } });
  assert.equal(await fotosDelPlantel('p-1'), null);
  responderRpc({ fotos_del_plantel: { data: [], error: null } });
  assert.deepEqual(await fotosDelPlantel('p-1'), []);
});

test('subirMiFoto abre la subida en la base y después sube el archivo a SU ruta, como webp y con upsert', async () => {
  responderRpc({ subir_mi_foto: { data: { ruta: 'c-1/j-1', subidaEn: '2026-11-29T15:00:00Z', ventanaHasta: '2026-11-29T15:15:00Z', proximoCambio: '2027-05-28' }, error: null } });
  ponerStorage();
  const archivo = webp();
  const r = await subirMiFoto(archivo);
  assert.deepEqual(llamadas.map((l) => l.nombre), ['subir_mi_foto', 'storage.upload']);
  // No manda nada a la base: el chico, el club y la ruta salen de ella.
  assert.equal(llamadas[0].args, undefined);
  assert.equal(llamadas[1].bucket, 'fotos-de-carta');
  assert.equal(llamadas[1].ruta, 'c-1/j-1');
  assert.equal(llamadas[1].archivo, archivo);
  assert.deepEqual(llamadas[1].opciones, { contentType: 'image/webp', upsert: true });
  assert.deepEqual(r, { subidaEn: '2026-11-29T15:00:00Z', proximoCambio: '2027-05-28' });
});

test('subirMiFoto sube PNG y JPEG (Safari no sabe webp) con su propio content-type', async () => {
  for (const tipo of ['image/png', 'image/jpeg']) {
    llamadas.length = 0;
    responderRpc({ subir_mi_foto: { data: { ruta: 'c-1/j-1', subidaEn: 'x', proximoCambio: 'y' }, error: null } });
    ponerStorage();
    await subirMiFoto(new Blob([new Uint8Array(1000)], { type: tipo }));
    assert.deepEqual(llamadas[1].opciones, { contentType: tipo, upsert: true });
  }
});

test('subirMiFoto: un archivo de otro tipo, vacío o que pasa el tope no llega ni a la base', async () => {
  responderRpc({ subir_mi_foto: { data: { ruta: 'c/j' }, error: null } });
  ponerStorage();
  await assert.rejects(subirMiFoto(new Blob(['x'], { type: 'image/heic' })), /^Error: TIPO$/);
  await assert.rejects(subirMiFoto(new Blob([], { type: 'image/webp' })), /^Error: VACIA$/);
  await assert.rejects(subirMiFoto(webp(TOPE_BYTES + 1)), /^Error: PESADA$/);
  await assert.rejects(subirMiFoto(null), /^Error: TIPO$/);
  assert.deepEqual(llamadas, []);
});

test('subirMiFoto: antes de los 180 días el error trae la fecha del próximo cambio y no se sube nada', async () => {
  responderRpc({ subir_mi_foto: { data: null, error: { message: 'FOTO_EN_PLAZO', details: '2027-05-28', code: 'P0001' } } });
  ponerStorage();
  await assert.rejects(subirMiFoto(webp()), (e) => e instanceof Error && e.message === 'FOTO_EN_PLAZO' && e.proximoCambio === '2027-05-28');
  assert.deepEqual(llamadas.map((l) => l.nombre), ['subir_mi_foto']);
});

test('subirMiFoto: SIN_CUENTA y FUERA_DEL_CLUB llegan como errores con su código; un detail raro no se toma por fecha', async () => {
  responderRpc({ subir_mi_foto: { data: null, error: { message: 'FUERA_DEL_CLUB', details: null, code: 'P0001' } } });
  await assert.rejects(subirMiFoto(webp()), (e) => e.message === 'FUERA_DEL_CLUB' && e.proximoCambio === undefined);
  responderRpc({ subir_mi_foto: { data: null, error: { message: 'FOTO_EN_PLAZO', details: 'cualquier cosa', code: 'P0001' } } });
  await assert.rejects(subirMiFoto(webp()), (e) => e.message === 'FOTO_EN_PLAZO' && e.proximoCambio === undefined);
});

test('subirMiFoto: si Storage rechaza el archivo, el error se propaga', async () => {
  responderRpc({ subir_mi_foto: { data: { ruta: 'c/j', subidaEn: 'x', proximoCambio: 'y' }, error: null } });
  ponerStorage({ upload: { error: new Error('new row violates row-level security policy') } });
  await assert.rejects(subirMiFoto(webp()), /row-level security/);
});

test('urlDeFoto pide el enlace de 1 hora de la ruta <club>/<jugador> del bucket privado', async () => {
  ponerStorage();
  assert.equal(await urlDeFoto('c-1', 'j-1'), 'https://storage.ejemplo.test/firmada');
  assert.deepEqual(llamadas[0], { nombre: 'storage.createSignedUrl', bucket: 'fotos-de-carta', ruta: 'c-1/j-1', segundos: 3600 });
});

test('urlDeFoto: sin foto (o sin permiso) Storage dice «no existe» y se vuelve null; otro error se propaga', async () => {
  ponerStorage({ firmar: { data: null, error: { message: 'Object not found', statusCode: '404' } } });
  assert.equal(await urlDeFoto('c-1', 'j-1'), null);
  ponerStorage({ firmar: { data: null, error: { message: 'algo se rompió', statusCode: '500' } } });
  await assert.rejects(urlDeFoto('c-1', 'j-1'), (e) => e.message === 'algo se rompió');
});

test('bajarFoto baja el enlace firmado sin guardarlo en el caché del navegador y sin credenciales', async () => {
  ponerStorage();
  const pedidos = [];
  globalThis.fetch = async (url, opciones) => {
    pedidos.push({ url, opciones });
    return new Response(webp(10), { status: 200, headers: { 'content-type': 'image/webp' } });
  };
  const blob = await bajarFoto('c-1', 'j-1');
  assert.equal(blob.type, 'image/webp');
  assert.deepEqual(pedidos, [{ url: 'https://storage.ejemplo.test/firmada', opciones: { cache: 'no-store', credentials: 'omit' } }]);
});

test('bajarFoto: sin foto es null y no llama a fetch; un 404 también; un corte se propaga', async () => {
  let llamado = false;
  globalThis.fetch = async () => {
    llamado = true;
    return new Response('', { status: 404 });
  };
  ponerStorage({ firmar: { data: null, error: { message: 'Object not found', statusCode: '404' } } });
  assert.equal(await bajarFoto('c-1', 'j-1'), null);
  assert.equal(llamado, false);
  ponerStorage();
  assert.equal(await bajarFoto('c-1', 'j-1'), null);
  globalThis.fetch = async () => new Response('', { status: 500 });
  await assert.rejects(bajarFoto('c-1', 'j-1'), /500/);
  globalThis.fetch = async () => {
    throw new TypeError('Failed to fetch');
  };
  await assert.rejects(bajarFoto('c-1', 'j-1'), TypeError);
});

test('sacarFotoDeJugador manda el chico y devuelve si había una foto vigente para sacar', async () => {
  responderRpc({ sacar_foto_de_carta: { data: true, error: null } });
  assert.equal(await sacarFotoDeJugador('j-1'), true);
  assert.deepEqual(llamadas[0], { nombre: 'sacar_foto_de_carta', args: { p_jugador_id: 'j-1' } });
  responderRpc({ sacar_foto_de_carta: { data: false, error: null } });
  assert.equal(await sacarFotoDeJugador('j-1'), false);
});

test('sacarFotoDeJugador: otro profe o coordinación pura reciben SIN_PERMISO', async () => {
  responderRpc({ sacar_foto_de_carta: { data: null, error: { message: 'SIN_PERMISO', code: 'P0001' } } });
  await assert.rejects(sacarFotoDeJugador('j-1'), (e) => e.message === 'SIN_PERMISO');
});
