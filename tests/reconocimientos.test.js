import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nombreDeReconocimiento, validarFilasDeReconocimiento } from '../src/data/reconocimientos.js';
import { LIMITE } from '../src/data/limites.js';

const J1 = '11111111-1111-1111-1111-111111111111';
const J2 = '22222222-2222-2222-2222-222222222222';

test('filas bien formadas pasan, con o sin mensaje y origen', () => {
  const r = validarFilasDeReconocimiento([
    { jugadorId: J1, tipo: 'defensa', mensaje: 'Gran defensa' },
    { jugadorId: J1, tipo: 'esfuerzo' },
    { jugadorId: J2, tipo: 'companerismo', mensaje: null, origen: 'ia' },
  ]);
  assert.deepEqual(r, { ok: true, errores: [] });
});

test('la lista vacía es válida: vacía el día', () => {
  assert.deepEqual(validarFilasDeReconocimiento([]), { ok: true, errores: [] });
});

test('lo que no es una lista no pasa', () => {
  assert.equal(validarFilasDeReconocimiento(null).ok, false);
  assert.equal(validarFilasDeReconocimiento({ jugadorId: J1 }).ok, false);
});

test('sin jugador, tipo fuera de la lista u origen desconocido no pasan', () => {
  assert.equal(validarFilasDeReconocimiento([{ tipo: 'defensa' }]).ok, false);
  assert.equal(validarFilasDeReconocimiento([{ jugadorId: '  ', tipo: 'defensa' }]).ok, false);
  assert.equal(validarFilasDeReconocimiento([{ jugadorId: J1, tipo: 'goleador' }]).ok, false);
  assert.equal(validarFilasDeReconocimiento([{ jugadorId: J1, tipo: 'defensa', origen: 'modelo' }]).ok, false);
});

test('el mensaje: hasta el límite pasa (recortado), uno más no, y tiene que ser texto', () => {
  const justo = 'a'.repeat(LIMITE.mensajeReconocimiento);
  assert.equal(validarFilasDeReconocimiento([{ jugadorId: J1, tipo: 'mejora', mensaje: `  ${justo}  ` }]).ok, true);
  assert.equal(validarFilasDeReconocimiento([{ jugadorId: J1, tipo: 'mejora', mensaje: `${justo}a` }]).ok, false);
  assert.equal(validarFilasDeReconocimiento([{ jugadorId: J1, tipo: 'mejora', mensaje: 5 }]).ok, false);
});

test('cuenta caracteres como la base: un emoji es uno', () => {
  const emojis = '🏀'.repeat(LIMITE.mensajeReconocimiento);
  assert.equal(validarFilasDeReconocimiento([{ jugadorId: J1, tipo: 'mejora', mensaje: emojis }]).ok, true);
});

test('el mismo tipo dos veces al mismo chico es un error; a otro chico, no', () => {
  const r = validarFilasDeReconocimiento([
    { jugadorId: J1, tipo: 'defensa' },
    { jugadorId: J1, tipo: 'defensa', mensaje: 'otra' },
  ]);
  assert.equal(r.ok, false);
  assert.equal(r.errores.length, 1);
  assert.equal(validarFilasDeReconocimiento([{ jugadorId: J1, tipo: 'defensa' }, { jugadorId: J2, tipo: 'defensa' }]).ok, true);
});

test('los errores no se repiten', () => {
  const r = validarFilasDeReconocimiento([{ jugadorId: J1, tipo: 'x' }, { jugadorId: J2, tipo: 'y' }]);
  assert.deepEqual(r.errores, ['Ese tipo de reconocimiento no existe.']);
});

test('nombreDeReconocimiento: el de la lista, o null', () => {
  assert.equal(nombreDeReconocimiento('companerismo'), 'Compañerismo');
  assert.equal(nombreDeReconocimiento('concentracion'), 'Concentración');
  assert.equal(nombreDeReconocimiento('toString'), null);
  assert.equal(nombreDeReconocimiento(undefined), null);
});
