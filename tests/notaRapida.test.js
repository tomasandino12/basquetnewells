import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  TIPOS, LARGO_MAX_TEXTO, LARGO_MAX_MENSAJE,
  revisarEntrada, cuantosNombresEnTexto, filtrarPropuestas, esquemaDeRespuesta,
} from '../supabase/functions/nota-rapida/validar.js';
import { TIPOS_DE_RECONOCIMIENTO } from '../src/data/reconocimientos.js';
import { LIMITE } from '../src/data/limites.js';
import { anonimizar } from '../src/data/anonimizar.js';

// Todo sintético: nombres inventados con sílabas, ninguno de un chico real.
const PLANTEL_BASE = [
  { nombres: ['FONTEZA ZONDO', 'Zondo Fonteza'] },
  { nombres: ['GARMIRA QUILVOK', 'Quilvok Garmira'] },
  { nombres: ['HUMDONA VELLUS', 'Véllus Húmdona'] },
];
const PLANTEL_ID = '0b9c8f0e-1d2c-4a5b-8c7d-6e5f4a3b2c1d';
const pedido = (extra = {}) => ({ plantelId: PLANTEL_ID, texto: 'Jugador 1 defendió muy bien.', jugadores: ['Jugador 1'], ...extra });

test('contrato: los tipos de validar.js = TIPOS_DE_RECONOCIMIENTO', () => {
  assert.deepEqual([...TIPOS].sort(), [...TIPOS_DE_RECONOCIMIENTO].sort());
});

test('contrato: los largos de validar.js = LIMITE de limites.js', () => {
  assert.equal(LARGO_MAX_TEXTO, LIMITE.notaRapida);
  assert.equal(LARGO_MAX_MENSAJE, LIMITE.mensajeReconocimiento);
});

test('rechaza texto con un nombre del plantel', () => {
  assert.equal(cuantosNombresEnTexto('Hoy Zondo defendió bien.', PLANTEL_BASE), 1);
  // Al principio de la oración y en minúscula también: el control es estricto.
  assert.equal(cuantosNombresEnTexto('Garmira corrió. y vellus ayudó', PLANTEL_BASE), 2);
  assert.equal(cuantosNombresEnTexto('Húmdona, Vellus y Humdona otra vez.', PLANTEL_BASE), 2);
  assert.equal(cuantosNombresEnTexto('Jugador 1 defendió y Jugador 2 corrió.', PLANTEL_BASE), 0);
});

test('rechaza un apodo del plantel cuando la base lo tenga', () => {
  assert.equal(cuantosNombresEnTexto('El Zoro ayudó.', [{ nombres: ['Fonteza Zondo'], apodos: ['Zoro'] }]), 1);
});

test('no corta palabras que contienen un nombre', () => {
  assert.equal(cuantosNombresEnTexto('Garmiradas y fontezanos', PLANTEL_BASE), 0);
});

test('lo que deja anonimizar pasa el control del servidor (plantel sintético de 40)', () => {
  const silabas = ['ka', 'zu', 'mel', 'tor', 'vi', 'ran', 'qui', 'lo', 'fen', 'dra'];
  const plantel = [];
  for (let i = 0; i < 40; i++) {
    const s = (k) => silabas[(i * 7 + k) % 10] + silabas[(i * 3 + k + 1) % 10] + silabas[(i + k * 5) % 10];
    plantel.push({ id: `j${i}`, nombre: `${s(1)}, ${s(2)}`.replace(/\b\p{L}/gu, (c) => c.toUpperCase()) });
  }
  const texto = plantel.slice(0, 15).map((j) => `${j.nombre.split(', ')[1]} ${j.nombre.split(', ')[0]} defendió.`).join(' ');
  const servidor = plantel.map((j) => ({ nombres: [j.nombre] }));
  assert.ok(cuantosNombresEnTexto(texto, servidor) > 0);
  const { texto: limpio } = anonimizar(texto, plantel.map((j) => j.id), plantel);
  assert.equal(cuantosNombresEnTexto(limpio, servidor), 0);
});

test('revisarEntrada: texto largo, vacío, jugadores y plantel', () => {
  assert.equal(revisarEntrada(pedido()).ok, true);
  assert.equal(revisarEntrada(pedido({ texto: 'a'.repeat(LIMITE.notaRapida) })).ok, true);
  assert.equal(revisarEntrada(pedido({ texto: 'a'.repeat(LIMITE.notaRapida + 1) })).codigo, 'TEXTO_LARGO');
  assert.equal(revisarEntrada(pedido({ texto: '   ' })).codigo, 'TEXTO_VACIO');
  assert.equal(revisarEntrada(pedido({ jugadores: [] })).codigo, 'JUGADORES_INVALIDOS');
  assert.equal(revisarEntrada(pedido({ jugadores: ['Zondo'] })).codigo, 'JUGADORES_INVALIDOS');
  assert.equal(revisarEntrada(pedido({ jugadores: ['Jugador 1', 'Jugador 1'] })).codigo, 'JUGADORES_INVALIDOS');
  assert.equal(revisarEntrada(pedido({ plantelId: 'x' })).codigo, 'PLANTEL_INVALIDO');
  assert.equal(revisarEntrada(null).codigo, 'PEDIDO_INVALIDO');
});

test('descarta tipo inventado', () => {
  const r = filtrarPropuestas({ propuestas: [
    { jugador: 'Jugador 1', tipo: 'defensa', mensaje: 'Gran defensa.' },
    { jugador: 'Jugador 1', tipo: 'goleador', mensaje: 'Metiste 20.' },
  ] }, ['Jugador 1']);
  assert.deepEqual(r.propuestas, [{ jugador: 'Jugador 1', tipo: 'defensa', mensaje: 'Gran defensa.' }]);
  assert.equal(r.descartadas, 1);
});

test('descarta Jugador N que no se mandó', () => {
  const r = filtrarPropuestas({ propuestas: [
    { jugador: 'Jugador 2', tipo: 'esfuerzo', mensaje: 'Bien.' },
    { jugador: 'Jugador 7', tipo: 'esfuerzo', mensaje: 'Bien.' },
    { jugador: 'Jugador ?', tipo: 'mejora', mensaje: 'Bien.' },
  ] }, ['Jugador 1', 'Jugador 2']);
  assert.deepEqual(r.propuestas.map((p) => p.jugador), ['Jugador 2']);
  assert.equal(r.descartadas, 2);
});

test('descarta mensaje de más de 140', () => {
  const r = filtrarPropuestas({ propuestas: [
    { jugador: 'Jugador 1', tipo: 'mejora', mensaje: 'x'.repeat(LIMITE.mensajeReconocimiento) },
    { jugador: 'Jugador 2', tipo: 'mejora', mensaje: 'x'.repeat(LIMITE.mensajeReconocimiento + 1) },
    { jugador: 'Jugador 3', tipo: 'mejora', mensaje: 42 },
  ] }, ['Jugador 1', 'Jugador 2', 'Jugador 3']);
  assert.deepEqual(r.propuestas.map((p) => p.jugador), ['Jugador 1']);
});

test('filtrarPropuestas: repetidos y respuestas rotas', () => {
  const r = filtrarPropuestas({ propuestas: [
    { jugador: 'Jugador 1', tipo: 'defensa' },
    { jugador: 'Jugador 1', tipo: 'defensa', mensaje: 'Otra vez.' },
  ] }, ['Jugador 1']);
  assert.deepEqual(r.propuestas, [{ jugador: 'Jugador 1', tipo: 'defensa', mensaje: '' }]);
  assert.deepEqual(filtrarPropuestas('basura', ['Jugador 1']).propuestas, []);
  assert.deepEqual(filtrarPropuestas({ propuestas: [null, 3] }, ['Jugador 1']).descartadas, 2);
});

test('el esquema que se le pide al modelo usa las mismas listas cerradas', () => {
  const e = esquemaDeRespuesta(['Jugador 1', 'Jugador 2']);
  const item = e.properties.propuestas.items.properties;
  assert.deepEqual(item.jugador.enum, ['Jugador 1', 'Jugador 2']);
  assert.deepEqual(item.tipo.enum, TIPOS);
  assert.equal(item.mensaje.maxLength, LIMITE.mensajeReconocimiento);
});

test('index.ts: tope de 20, sin guardar ni loguear el texto, sin clave en el repo', () => {
  const ts = readFileSync(new URL('../supabase/functions/nota-rapida/index.ts', import.meta.url), 'utf8');
  assert.match(ts, /const TOPE_POR_DIA = 20;/);
  assert.match(ts, /rpc\('sumar_uso_ia'/);
  assert.match(ts, /rpc\('puede_escribir_plantel'/);
  assert.match(ts, /Deno\.env\.get\('GEMINI_API_KEY'\)/);
  assert.doesNotMatch(ts, /AIza[0-9A-Za-z_-]{20,}/, 'una clave de Google pegada en el código');
  // Nada se escribe en tablas desde la función (sólo el contador por RPC).
  assert.doesNotMatch(ts, /\.(insert|upsert|update)\(/);
  // Los logs pasan sólo por registrar(), que recibe un código y números.
  const logs = [...ts.matchAll(/console\.\w+\(([^)]*)\)/g)].map((m) => m[1]);
  assert.deepEqual(logs, ['JSON.stringify({ funcion: \'nota-rapida\', codigo, ...extra }']);
  assert.doesNotMatch(ts, /registrar\([^)]*texto/);
});
