// Los repos de la Vitrina (0070 y 0071) devuelven objetos de dominio en camelCase y conservan los null.
// No hay red: se le pone un `rpc` y un `from` falsos al cliente compartido (que se crea sin conectar).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'http://localhost:54321';
process.env.SUPABASE_PUBLISHABLE_KEY = 'clave-de-prueba';

const { obtenerCliente } = await import('../src/data/cliente.js');
const { misPreguntasDeJugadas, marcarRepaso, misRepasos, guardarPreguntaJugada, borrarPreguntaJugada, obtenerPreguntaJugada } =
  await import('../src/data/repos/jugadas.js');
const { misMisiones, misReconocimientos } = await import('../src/data/repos/miCuenta.js');

const cliente = obtenerCliente();
let llamadas;

function responderRpc(data, error = null) {
  cliente.rpc = async (nombre, args) => {
    llamadas.push({ nombre, args });
    return { data, error };
  };
}

// Un `from` que registra la cadena (update/insert/delete/select/eq…) y contesta según la operación.
function responderTabla(porOperacion) {
  cliente.from = (tabla) => {
    const registro = { tabla, pasos: [] };
    llamadas.push(registro);
    const respuesta = (op) => porOperacion[op] ?? { data: [], error: null };
    let operacion = 'select';
    const cadena = {
      select: (...a) => { registro.pasos.push(['select', ...a]); return cadena; },
      update: (...a) => { operacion = 'update'; registro.pasos.push(['update', ...a]); return cadena; },
      insert: (...a) => { operacion = 'insert'; registro.pasos.push(['insert', ...a]); return cadena; },
      delete: (...a) => { operacion = 'delete'; registro.pasos.push(['delete', ...a]); return cadena; },
      eq: (...a) => { registro.pasos.push(['eq', ...a]); return cadena; },
      maybeSingle: async () => respuesta('maybeSingle'),
      then: (ok, mal) => Promise.resolve(respuesta(operacion)).then(ok, mal),
    };
    return cadena;
  };
}

beforeEach(() => {
  llamadas = [];
});

test('misPreguntasDeJugadas mapea las filas de la tabla a camelCase y no trae la correcta', async () => {
  responderRpc([{ jugada_id: 'j-1', enunciado: '¿Quién corta?', opciones: ['El 4', 'El 5'] }]);
  const preguntas = await misPreguntasDeJugadas();
  assert.deepEqual(preguntas, [{ jugadaId: 'j-1', enunciado: '¿Quién corta?', opciones: ['El 4', 'El 5'] }]);
  assert.equal(llamadas[0].nombre, 'mis_preguntas_de_jugadas');
  assert.equal('correcta' in preguntas[0], false);
});

test('misPreguntasDeJugadas: sin preguntas es una lista vacía', async () => {
  responderRpc([]);
  assert.deepEqual(await misPreguntasDeJugadas(), []);
  responderRpc(null);
  assert.deepEqual(await misPreguntasDeJugadas(), []);
});

test('marcarRepaso manda la jugada y la opción (nunca una fecha) y devuelve acerto y yaHoy', async () => {
  responderRpc({ acerto: true, yaHoy: false });
  assert.deepEqual(await marcarRepaso('j-1', 2), { acerto: true, yaHoy: false });
  assert.deepEqual(llamadas[0], { nombre: 'marcar_repaso', args: { p_jugada_id: 'j-1', p_opcion: 2 } });
});

test('marcarRepaso: sin pregunta manda opción null y acerto vuelve null (no false)', async () => {
  responderRpc({ acerto: null, yaHoy: false });
  assert.deepEqual(await marcarRepaso('j-1', null), { acerto: null, yaHoy: false });
  assert.equal(llamadas[0].args.p_opcion, null);
  llamadas = [];
  await marcarRepaso('j-1', undefined);
  assert.equal(llamadas[0].args.p_opcion, null);
});

test('marcarRepaso: quien no es jugador (o la jugada no es suya) recibe null', async () => {
  responderRpc(null);
  assert.equal(await marcarRepaso('j-1', null), null);
});

test('misRepasos conserva la jugada borrada (jugadaId null) y la jugada sin pregunta (acerto null)', async () => {
  responderRpc([
    { fecha: '2026-11-28', jugadaId: 'j-1', acerto: false },
    { fecha: '2026-11-27', jugadaId: null, acerto: null },
  ]);
  assert.deepEqual(await misRepasos(), [
    { fecha: '2026-11-28', jugadaId: 'j-1', acerto: false },
    { fecha: '2026-11-27', jugadaId: null, acerto: null },
  ]);
  assert.equal(llamadas[0].nombre, 'mis_repasos');
});

test('misRepasos: quien no es jugador recibe null, no una lista vacía', async () => {
  responderRpc(null);
  assert.equal(await misRepasos(), null);
});

test('misMisiones mapea sin comentario ni autor, y convierte el valor numeric', async () => {
  responderRpc([
    { fecha: '2026-11-20', estado: 'logrado', metrica: 'rebotes', valor: '6', texto: null, comentario: 'secreto', evaluadaPor: 'u-1' },
    { fecha: '2026-11-13', estado: 'no_logrado', metrica: null, valor: null, texto: 'Hablar en defensa' },
  ]);
  const misiones = await misMisiones();
  assert.deepEqual(misiones, [
    { fecha: '2026-11-20', estado: 'logrado', metrica: 'rebotes', valor: 6, texto: null },
    { fecha: '2026-11-13', estado: 'no_logrado', metrica: null, valor: null, texto: 'Hablar en defensa' },
  ]);
  assert.equal(llamadas[0].nombre, 'mis_misiones');
});

test('misMisiones y misReconocimientos: quien no es jugador recibe null', async () => {
  responderRpc(null);
  assert.equal(await misMisiones(), null);
  assert.equal(await misReconocimientos(), null);
});

test('misReconocimientos mapea fecha, tipo y mensaje; sin mensaje queda null', async () => {
  responderRpc([
    { fecha: '2026-11-25', tipo: 'defensa', mensaje: 'Gran defensa' },
    { fecha: '2026-11-24', tipo: 'esfuerzo' },
  ]);
  assert.deepEqual(await misReconocimientos(), [
    { fecha: '2026-11-25', tipo: 'defensa', mensaje: 'Gran defensa' },
    { fecha: '2026-11-24', tipo: 'esfuerzo', mensaje: null },
  ]);
  assert.equal(llamadas[0].nombre, 'mis_reconocimientos');
});

test('un error de la base se lanza, para que la pantalla lo cuente con sus helpers', async () => {
  const falla = new Error('sin conexión');
  responderRpc(null, falla);
  await assert.rejects(misPreguntasDeJugadas(), falla);
  await assert.rejects(marcarRepaso('j-1', null), falla);
  await assert.rejects(misRepasos(), falla);
  await assert.rejects(misMisiones(), falla);
  await assert.rejects(misReconocimientos(), falla);
});

test('obtenerPreguntaJugada devuelve la pregunta con la correcta, o null si la jugada no tiene', async () => {
  responderTabla({ maybeSingle: { data: { jugada_id: 'j-1', enunciado: '¿?', opciones: ['a', 'b'], correcta: 1 }, error: null } });
  assert.deepEqual(await obtenerPreguntaJugada('c-1', 'j-1'), { jugadaId: 'j-1', enunciado: '¿?', opciones: ['a', 'b'], correcta: 1 });
  assert.equal(llamadas[0].tabla, 'pregunta_jugada');
  responderTabla({ maybeSingle: { data: null, error: null } });
  assert.equal(await obtenerPreguntaJugada('c-1', 'j-1'), null);
});

test('guardarPreguntaJugada actualiza la que ya existe y no inserta', async () => {
  responderTabla({ update: { data: [{ jugada_id: 'j-1' }], error: null } });
  await guardarPreguntaJugada('c-1', 'j-1', { enunciado: '¿?', opciones: ['a', 'b'], correcta: 0 });
  assert.equal(llamadas.length, 1);
  const [paso] = llamadas[0].pasos;
  assert.deepEqual(paso, ['update', { enunciado: '¿?', opciones: ['a', 'b'], correcta: 0 }]);
});

test('guardarPreguntaJugada inserta si no había, con el club y la jugada', async () => {
  responderTabla({ update: { data: [], error: null }, insert: { data: null, error: null } });
  await guardarPreguntaJugada('c-1', 'j-1', { enunciado: '¿?', opciones: ['a', 'b'], correcta: 1 });
  assert.equal(llamadas.length, 2);
  assert.deepEqual(llamadas[1].pasos[0], ['insert', { club_id: 'c-1', jugada_id: 'j-1', enunciado: '¿?', opciones: ['a', 'b'], correcta: 1 }]);
});

test('guardarPreguntaJugada: si la jugada es de otro lanza NO_ES_TUYA; otro error se lanza tal cual', async () => {
  responderTabla({ update: { data: [], error: null }, insert: { data: null, error: { code: '42501', message: 'rls' } } });
  await assert.rejects(guardarPreguntaJugada('c-1', 'j-1', { enunciado: '¿?', opciones: ['a', 'b'], correcta: 0 }), /NO_ES_TUYA/);
  const otra = { code: '23514', message: 'check' };
  responderTabla({ update: { data: [], error: null }, insert: { data: null, error: otra } });
  await assert.rejects(guardarPreguntaJugada('c-1', 'j-1', { enunciado: '', opciones: ['a'], correcta: 0 }), otra);
});

test('borrarPreguntaJugada borra por club y jugada', async () => {
  responderTabla({ delete: { data: null, error: null } });
  await borrarPreguntaJugada('c-1', 'j-1');
  assert.deepEqual(llamadas[0].pasos.map((p) => p[0]), ['delete', 'eq', 'eq']);
  responderTabla({ delete: { data: null, error: new Error('sin conexión') } });
  await assert.rejects(borrarPreguntaJugada('c-1', 'j-1'), /sin conexión/);
});
