import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MARGEN_DE_MARCA, MOTIVOS, PUNTOS_POR_MOTIVO, RACHA_CADA, esMarcaPersonal, rachasCumplidas, textoDeMovimiento } from '../src/data/puntos.js';
import { alturaDeSalto } from '../src/data/salto.js';

// Los casos de marcas son los mismos números que carga tests/verificarPuntos.sql (el jugador A), para
// que JS y SQL se prueben con lo mismo.

const dias = (desde, vinos) => vinos.map((vino, i) => ({ fecha: `2026-11-${String(desde + i).padStart(2, '0')}`, vino }));

test('puntos: los valores de la spec', () => {
  assert.deepEqual({ ...PUNTOS_POR_MOTIVO }, { presente: 5, racha: 15, reconocimiento: 10, marca_personal: 15, volvio_de_lesion: 20, ruleta: 5 });
  assert.deepEqual([...MOTIVOS], ['presente', 'racha', 'reconocimiento', 'marca_personal', 'volvio_de_lesion', 'ruleta']);
  assert.equal(RACHA_CADA, 5);
});

test('puntos: racha cada 5 presentes seguidos (5, 10, 15…)', () => {
  const r = rachasCumplidas(dias(1, Array(16).fill(true)));
  assert.deepEqual(r, [
    { fecha: '2026-11-05', racha: 5 },
    { fecha: '2026-11-10', racha: 10 },
    { fecha: '2026-11-15', racha: 15 },
  ]);
});

test('puntos: la justificada (o un ausente) corta la racha; un día sin tomar no suma ni corta', () => {
  // C de verificarPuntos.sql: 4 presentes, justificada, 5 presentes.
  assert.deepEqual(rachasCumplidas(dias(1, [true, true, true, true, false, true, true, true, true, true])),
    [{ fecha: '2026-11-10', racha: 5 }]);
  assert.deepEqual(rachasCumplidas(dias(1, [true, true, null, true, null, true, true])),
    [{ fecha: '2026-11-07', racha: 5 }]);
  assert.deepEqual(rachasCumplidas([]), []);
  assert.deepEqual(rachasCumplidas(null), []);
});

test('puntos: rachasCumplidas ordena por fecha', () => {
  const desordenados = dias(1, Array(5).fill(true)).reverse();
  assert.deepEqual(rachasCumplidas(desordenados), [{ fecha: '2026-11-05', racha: 5 }]);
});

test('marca personal en tiro: sólo si supera a la mejor anterior y es concluyente', () => {
  assert.equal(esMarcaPersonal('tiro', { anotados: 22, intentos: 40 }, [{ anotados: 20, intentos: 40 }]), false);
  assert.equal(esMarcaPersonal('tiro', { anotados: 36, intentos: 40 }, [{ anotados: 20, intentos: 40 }, { anotados: 22, intentos: 40 }]), true);
  // Más bajo, aunque la diferencia sea concluyente, no es marca.
  assert.equal(esMarcaPersonal('tiro', { anotados: 4, intentos: 40 }, [{ anotados: 36, intentos: 40 }]), false);
  // Empate de porcentaje: gana la anterior con más intentos (la que mejor se conoce).
  assert.equal(esMarcaPersonal('tiro', { anotados: 9, intentos: 10 }, [{ anotados: 7, intentos: 10 }, { anotados: 14, intentos: 20 }]), false);
});

test('marca personal en salto: +2 cm o más sobre la más alta', () => {
  const cm = (ms) => alturaDeSalto(ms / 1000);
  assert.equal(esMarcaPersonal('salto', cm(410), [cm(400)]), false);
  assert.equal(esMarcaPersonal('salto', cm(430), [cm(400), cm(410)]), true);
  assert.equal(esMarcaPersonal('salto', 22, [20]), true);
  assert.equal(esMarcaPersonal('salto', 21.99, [20]), false);
  assert.equal(MARGEN_DE_MARCA.salto, 2);
});

test('marca personal en sprint: 0,1 s o más por debajo del más rápido', () => {
  assert.equal(esMarcaPersonal('sprint', 4950, [5000]), false);
  assert.equal(esMarcaPersonal('sprint', 4840, [5000, 4950]), true);
  assert.equal(esMarcaPersonal('sprint', 4900, [5000]), true);
  assert.equal(esMarcaPersonal('sprint', 4901, [5000]), false);
});

test('marca personal en Yo-Yo: una ida más o más', () => {
  assert.equal(esMarcaPersonal('yoyo', 20, [20]), false);
  assert.equal(esMarcaPersonal('yoyo', 21, [20]), true);
  assert.equal(esMarcaPersonal('yoyo', 22, [20]), true);
});

test('marca personal: la primera medición no es marca y un valor que falta tampoco', () => {
  for (const prueba of ['salto', 'sprint', 'yoyo']) {
    assert.equal(esMarcaPersonal(prueba, 30, []), false);
    assert.equal(esMarcaPersonal(prueba, null, [10]), false);
  }
  assert.equal(esMarcaPersonal('tiro', { anotados: 10, intentos: 10 }, []), false);
  assert.equal(esMarcaPersonal('sprint', 4000, [null]), false);
  assert.throws(() => esMarcaPersonal('natacion', 1, [0]));
});

test('textoDeMovimiento: las líneas de «Cómo los ganaste» de la spec', () => {
  const m = (motivo, extra = {}) => ({ motivo, puntos: PUNTOS_POR_MOTIVO[motivo], tipo: null, prueba: null, racha: null, ...extra });
  assert.equal(textoDeMovimiento(m('reconocimiento', { fecha: '2026-11-28', tipo: 'defensa' })), '+10 · Defensa · 28/11');
  assert.equal(textoDeMovimiento(m('racha', { fecha: '2026-11-27', racha: 5 })), '+15 · Racha de 5 · 27/11');
  assert.equal(textoDeMovimiento(m('marca_personal', { fecha: '2026-11-20', prueba: 'sprint' })), '+15 · Marca personal en sprint · 20/11');
  assert.equal(textoDeMovimiento(m('volvio_de_lesion', { fecha: '2026-11-18' })), '+20 · Volviste · 18/11');
  assert.equal(textoDeMovimiento(m('presente', { fecha: '2026-11-05' })), '+5 · Viniste a entrenar · 05/11');
  assert.equal(textoDeMovimiento(m('ruleta', { fecha: '2026-12-03' })), '+5 · Ruleta de la semana · 03/12');
});

test('textoDeMovimiento: la vuelta de lesión no dice qué lesión fue, aunque llegue de más', () => {
  const texto = textoDeMovimiento({ fecha: '2026-11-18', motivo: 'volvio_de_lesion', puntos: 20, zona: 'rodilla', tipo: 'esguince' });
  assert.equal(texto, '+20 · Volviste · 18/11');
});

test('textoDeMovimiento: lo que no llegó no se inventa', () => {
  assert.equal(textoDeMovimiento({ fecha: '2026-11-28', motivo: 'reconocimiento', puntos: 10, tipo: null }), '+10 · Reconocimiento · 28/11');
  assert.equal(textoDeMovimiento({ fecha: '2026-11-28', motivo: 'reconocimiento', puntos: 10, tipo: 'inventado' }), '+10 · Reconocimiento · 28/11');
  assert.equal(textoDeMovimiento({ fecha: '2026-11-20', motivo: 'marca_personal', puntos: 15, prueba: null }), '+15 · Marca personal · 20/11');
  assert.equal(textoDeMovimiento({ fecha: '2026-11-20', motivo: 'marca_personal', puntos: 15, prueba: 'yoyo' }), '+15 · Marca personal en Yo-Yo · 20/11');
  assert.equal(textoDeMovimiento({ fecha: '2026-11-27', motivo: 'racha', puntos: 15, racha: null }), '+15 · Racha · 27/11');
});

test('puntos: un día cubierto no corta la racha ni suma (protector, 0083)', () => {
  const lista = dias(1, [true, true, true, false, true, true, true]);
  // Sin cubrir, la falta del 4 corta: 3 y 3, ninguna llega a 5.
  assert.deepEqual(rachasCumplidas(lista), []);
  // Cubierta, no corta, pero tampoco suma: el 7 es el sexto presente, el 6 llega a 5.
  lista[3].cubierto = true;
  assert.deepEqual(rachasCumplidas(lista), [{ fecha: '2026-11-06', racha: 5 }]);
  // Un presente marcado como cubierto (no debería llegar así) sigue sin sumar ni cortar.
  assert.deepEqual(rachasCumplidas(dias(1, [true, true, true, true]).map((d, i) => ({ ...d, cubierto: i === 0 }))), []);
});
