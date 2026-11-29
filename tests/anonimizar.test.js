import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anonimizar, traducir, clave } from '../src/data/anonimizar.js';
import { LIMITE } from '../src/data/limites.js';

// Todo sintético: nombres inventados con sílabas, ninguno de un chico real.
const jug = (id, nombre, apodos) => ({ id, nombre, ...(apodos ? { apodos } : {}) });
const ANA = jug('a', 'Fonteza, Zondo', ['Zoro']);
const BETO = jug('b', 'Garmira, Quilvok');
const CLARA = jug('c', 'Húmdona, Vellus');
const PLANTEL = [ANA, BETO, CLARA];

test('reemplaza nombre, apellido y apodo', () => {
  const r = anonimizar('Hoy Zondo defendió bien, Garmira corrió y el Zoro ayudó.', ['a', 'b'], PLANTEL);
  assert.equal(r.texto, 'Hoy Jugador 1 defendió bien, Jugador 2 corrió y el Jugador 1 ayudó.');
  assert.deepEqual(r.mapa, { 'Jugador 1': 'a', 'Jugador 2': 'b' });
});

test('misma persona = mismo Jugador N', () => {
  const r = anonimizar('Fonteza ayudó. Después Zondo Fonteza metió dos. Y Zoro festejó. Garmira también.', ['a', 'b'], PLANTEL);
  assert.equal(r.texto, 'Jugador 1 ayudó. Después Jugador 1 metió dos. Y Jugador 1 festejó. Jugador 2 también.');
  assert.deepEqual(Object.keys(r.mapa), ['Jugador 1', 'Jugador 2']);
});

test('nombre y apellido seguidos son un solo Jugador N, también al revés', () => {
  assert.equal(anonimizar('Vino Zondo Fonteza.', ['a'], PLANTEL).texto, 'Vino Jugador 1.');
  assert.equal(anonimizar('Vino Fonteza Zondo.', ['a'], PLANTEL).texto, 'Vino Jugador 1.');
  assert.equal(anonimizar('Vino Fonteza, Zondo.', ['a'], PLANTEL).texto, 'Vino Jugador 1, Jugador 1.');
});

test('tildes y mayúsculas', () => {
  const r = anonimizar('humdona anduvo bien; VELLUS y vellús también; GARMIRA, garmirá', ['c', 'b'], PLANTEL);
  assert.equal(r.texto, 'Jugador 1 anduvo bien; Jugador 1 y Jugador 1 también; Jugador 2, Jugador 2');
  assert.equal(clave('ÁÉÍÓÚÑ'), 'aeioun');
  // Y al revés: el nombre cargado con tilde matchea el texto sin ella, y descompuesto (NFD).
  assert.equal(anonimizar('Humdona', ['c'], PLANTEL).texto, 'Jugador 1');
  assert.equal(anonimizar('Húmdona', ['c'], PLANTEL).texto, 'Jugador 1');
});

test('no corta palabras que contienen un nombre', () => {
  const plantel = [jug('i', 'Quispe, Ian'), jug('n', 'Tarvelo, Nando')];
  const r = anonimizar('Hoy vino Mariano y Fernando saludó. Ian jugó.', ['i', 'n'], plantel);
  assert.equal(r.texto, 'Hoy vino Mariano y Fernando saludó. Jugador 1 jugó.');
  assert.deepEqual(r.sospechosas, ['Mariano', 'Fernando']);
});

test('partículas de apellidos y palabras de dos letras no se reemplazan', () => {
  const plantel = [jug('d', 'De la Torvana, Ro')];
  const r = anonimizar('Fue de la mano de Torvana, ro.', ['d'], plantel);
  assert.equal(r.texto, 'Fue de la mano de Jugador 1, ro.');
});

test('ausente nombrado se reemplaza y se avisa', () => {
  const r = anonimizar('Garmira estuvo bien y Vellus también.', ['b'], PLANTEL);
  assert.equal(r.texto, 'Jugador 1 estuvo bien y Jugador 2 también.');
  assert.deepEqual(r.mapa, { 'Jugador 1': 'b' });
  assert.deepEqual(r.ausentesNombrados, [{ id: 'c', etiqueta: 'Jugador 2' }]);
  // Lo que la IA diga del ausente no se traduce.
  const t = traducir([
    { jugador: 'Jugador 1', tipo: 'defensa', mensaje: 'Gran marca' },
    { jugador: 'Jugador 2', tipo: 'defensa', mensaje: 'x' },
  ], r.mapa);
  assert.deepEqual(t, [{ jugadorId: 'b', etiqueta: 'Jugador 1', tipo: 'defensa', mensaje: 'Gran marca' }]);
});

test('un presente que no vino en el plantel igual se anonimiza', () => {
  const r = anonimizar('Vino Garmira.', [BETO], []);
  assert.equal(r.texto, 'Vino Jugador 1.');
  assert.deepEqual(r.mapa, { 'Jugador 1': 'b' });
});

test('marca mayúsculas desconocidas, sin contar el comienzo de una oración', () => {
  const r = anonimizar('Juancito corrió. ¿Viste a Juancito? Hoy Pedrito ayudó.\nTomi también. Después vino Pedrito.', [], PLANTEL);
  assert.deepEqual(r.sospechosas, ['Juancito', 'Pedrito']);
  assert.equal(r.texto.includes('Juancito'), true, 'lo no reconocido no se toca: se resalta en la vista previa');
  assert.deepEqual(anonimizar('Hoy ¿quién ayudó? Fue Zoro y el Dt.', ['a'], PLANTEL).sospechosas, ['Dt']);
});

test('los apodos del club no son sospechosas, con tildes y mayúsculas distintas', () => {
  const sin = anonimizar('Jugamos con el Leproso y la Máquina del NOB.', [], PLANTEL);
  assert.deepEqual(sin.sospechosas, ['Leproso', 'Máquina', 'NOB']);
  const con = anonimizar('Jugamos con el Leproso y la Máquina del NOB.', [], PLANTEL, ['Leprosa', 'Leproso', 'nob', 'MAQUINA']);
  assert.deepEqual(con.sospechosas, []);
  assert.equal(con.texto, 'Jugamos con el Leproso y la Máquina del NOB.');
});

test('un apodo del club que es también el apellido de un chico se reemplaza igual', () => {
  const plantel = [jug('k', 'Nobrasco, Kevlin')];
  assert.equal(anonimizar('Vino Nobrasco.', ['k'], plantel, ['Nobrasco']).texto, 'Vino Jugador 1.');
});

test('una palabra que llevan dos chicos se reemplaza sin adivinar de quién es', () => {
  const plantel = [jug('x', 'Torvela, Zondo'), jug('y', 'Kelmira, Zondo')];
  const r = anonimizar('Zondo corrió. Zondo Torvela metió. Kelmira ayudó.', ['x', 'y'], plantel);
  assert.equal(r.texto, 'Jugador ? corrió. Jugador 1 metió. Jugador 2 ayudó.');
  assert.deepEqual(r.ambiguas, ['Zondo']);
  assert.deepEqual(r.mapa, { 'Jugador 1': 'x', 'Jugador 2': 'y' });
  assert.deepEqual(traducir([{ jugador: 'Jugador ?', tipo: 'defensa' }], r.mapa), []);
});

test('traducir descarta lo inventado y no se deja engañar por claves heredadas', () => {
  const mapa = { 'Jugador 1': 'a' };
  const t = traducir([
    { jugador: 'Jugador 1', tipo: 'esfuerzo' },
    { jugador: 'Jugador 9', tipo: 'esfuerzo' },
    { jugador: 'constructor', tipo: 'esfuerzo' },
    null,
  ], mapa);
  assert.deepEqual(t, [{ jugadorId: 'a', etiqueta: 'Jugador 1', tipo: 'esfuerzo', mensaje: '' }]);
  assert.deepEqual(traducir(undefined, mapa), []);
});

test('entradas raras no rompen nada', () => {
  assert.deepEqual(anonimizar(undefined, undefined, undefined), { texto: '', mapa: {}, sospechosas: [], ausentesNombrados: [], ambiguas: [] });
  assert.equal(anonimizar('Hola', [], [{ id: 'z', nombre: null }]).texto, 'Hola');
});

test('ningún nombre del plantel queda en la salida (plantel sintético de 40)', () => {
  const NOMBRES = ['Zo', 'Qui', 'Vel', 'Tra', 'Mur', 'Kar', 'Bel', 'Dru'].flatMap((a) => ['ndo', 'xel', 'rin', 'vok', 'lus'].map((b) => a + b));
  const APELLIDOS = ['Fon', 'Gar', 'Hum', 'Jul', 'Lav', 'Nar', 'Pel', 'Sab'].flatMap((a) => ['teza', 'mira', 'dona', 'lero', 'sana'].map((b) => a + b));
  const plantel = NOMBRES.map((n, i) => jug(`j${i}`, `${APELLIDOS[i]}, ${n}`, i % 4 === 0 ? [`Apo${APELLIDOS[i]}`] : undefined));
  assert.equal(plantel.length, 40);
  assert.equal(new Set(plantel.map((j) => j.nombre)).size, 40);
  const presentes = plantel.filter((_, i) => i % 3 !== 0).map((j) => j.id);

  const formas = (j) => {
    const [ap, no] = j.nombre.split(', ');
    return [j.nombre, `${no} ${ap}`, no.toUpperCase(), ap.toLowerCase(), `${no}.`, `${ap}-${no}`, `(${no})`, `${ap}'s`, ...(j.apodos ?? [])];
  };
  const texto = plantel.map((j) => `Hoy ${formas(j).join(' / ')} anduvo bien.`).join('\n');
  const r = anonimizar(texto, presentes, plantel);

  const palabrasSalida = new Set((r.texto.match(/[\p{L}\p{M}]+/gu) ?? []).map(clave));
  for (const j of plantel) {
    const prohibidas = [...j.nombre.split(/[\s,]+/), ...(j.apodos ?? [])].map(clave);
    for (const p of prohibidas) assert.equal(palabrasSalida.has(p), false, `quedó "${p}" de ${j.id}`);
  }
  // Los presentes se mapean; los ausentes se reemplazaron pero no se mapean.
  assert.equal(Object.keys(r.mapa).length, presentes.length);
  assert.deepEqual(new Set(Object.values(r.mapa)), new Set(presentes));
  assert.equal(r.ausentesNombrados.length, 40 - presentes.length);
  assert.deepEqual(r.ambiguas, []);
});

test('el largo máximo de la nota rápida es 600 y es un límite sólo de interfaz', () => {
  assert.equal(LIMITE.notaRapida, 600);
});
