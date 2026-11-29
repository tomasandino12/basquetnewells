import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ESCALA_MIN,
  ESCALA_RANGO,
  CON_MIN_TOMADOS,
  TIR_OBJETIVO,
  aEscala,
  statCon,
  statTec,
  statTir,
  statTac,
  statFis,
  statAct,
  statsDeCarta,
} from '../src/data/cartaFoto.js';

const MIN = ESCALA_MIN; // 60
const MAX = ESCALA_MIN + ESCALA_RANGO; // 99

// El domingo de la semana 23–29 de noviembre de 2026. Las semanas anteriores: 16–22, 9–15 y 2–8.
const HOY = '2026-11-29';

// --- Escala ---------------------------------------------------------------------------------

test('aEscala: 0 es el piso, 1 es el techo y se acota', () => {
  assert.equal(aEscala(0), MIN);
  assert.equal(aEscala(1), MAX);
  assert.equal(aEscala(0.5), MIN + Math.round(ESCALA_RANGO * 0.5));
  assert.equal(aEscala(-3), MIN);
  assert.equal(aEscala(7), MAX);
});

// --- CON ------------------------------------------------------------------------------------

const dias = (n, vino, desde = 1) => Array.from({ length: n }, (_, i) => ({ fecha: `2026-11-${String(desde + i).padStart(2, '0')}`, vino }));

test('CON: con menos de 4 días tomados no se sabe (null), y los días sin tomar no cuentan', () => {
  assert.equal(statCon([], HOY), null);
  assert.equal(statCon(dias(CON_MIN_TOMADOS - 1, true), HOY), null);
  assert.equal(statCon([...dias(3, true), ...dias(5, null, 10)], HOY), null);
  assert.equal(statCon(null, HOY), null);
});

test('CON: sin presentes es el piso, todos presentes es el techo', () => {
  assert.equal(statCon(dias(4, false), HOY), MIN);
  assert.equal(statCon(dias(10, true), HOY), MAX);
});

test('CON: caso intermedio, 7 de 10 → 87; un día sin tomar ni suma ni resta', () => {
  const siete = [...dias(7, true), ...dias(3, false, 8)];
  assert.equal(statCon(siete, HOY), MIN + Math.round(ESCALA_RANGO * 0.7));
  assert.equal(statCon([...siete, { fecha: '2026-11-15', vino: null }], HOY), MIN + Math.round(ESCALA_RANGO * 0.7));
});

test('CON: mira sólo los últimos 10 tomados, y no los días que todavía no llegaron', () => {
  // Dos faltas viejas quedan afuera de la ventana de 10.
  const lista = [...dias(2, false), ...dias(10, true, 3)];
  assert.equal(statCon(lista, HOY), MAX);
  // Un día futuro (mal cargado) no entra.
  assert.equal(statCon([...dias(4, true), { fecha: '2026-12-05', vino: false }], HOY), MAX);
});

// --- TEC ------------------------------------------------------------------------------------

const rutina = (...fechas) => fechas.map((fecha) => ({ fecha, recursoId: 'r1' }));
const recursoPracticable = (frecuenciaSemanal = null) => ({ id: 'r1', tipo: 'fundamento', frecuenciaSemanal });

test('TEC: sin recursos practicables no se sabe (los de lectura se miran, no se practican)', () => {
  assert.equal(statTec([], [], HOY), null);
  assert.equal(statTec(rutina('2026-11-25'), [{ id: 'r', tipo: 'lectura', frecuenciaSemanal: null }], HOY), null);
  assert.equal(statTec(null, [recursoPracticable()], HOY), null);
  assert.equal(statTec([], null, HOY), null);
});

test('TEC: con recursos y ninguna práctica es el piso, no null', () => {
  assert.equal(statTec([], [recursoPracticable()], HOY), MIN);
});

test('TEC: objetivo por defecto 2: cumplir 2 días en cada una de las 4 semanas es el techo', () => {
  const marcas = rutina('2026-11-24', '2026-11-26', '2026-11-17', '2026-11-19', '2026-11-10', '2026-11-12', '2026-11-03', '2026-11-05');
  assert.equal(statTec(marcas, [recursoPracticable()], HOY), MAX);
});

test('TEC: caso intermedio, 1 día en 2 de las 4 semanas con objetivo 2 → 0,25', () => {
  const marcas = rutina('2026-11-24', '2026-11-17');
  assert.equal(statTec(marcas, [recursoPracticable()], HOY), MIN + Math.round(ESCALA_RANGO * 0.25));
});

test('TEC: el objetivo es la mayor frecuencia semanal de sus recursos; dos prácticas el mismo día son un día', () => {
  const recursos = [recursoPracticable(1), { id: 'r2', tipo: 'fundamento', frecuenciaSemanal: 4 }];
  const marcas = [{ fecha: '2026-11-24', recursoId: 'r1' }, { fecha: '2026-11-24', recursoId: 'r2' }, { fecha: '2026-11-25', recursoId: 'r1' }];
  // Esta semana: 2 días de 4 = 0,5; las otras 3 semanas, 0 → promedio 0,125.
  assert.equal(statTec(marcas, recursos, HOY), MIN + Math.round(ESCALA_RANGO * 0.125));
});

test('TEC: lo de hace más de 4 semanas no cuenta', () => {
  assert.equal(statTec(rutina('2026-10-27', '2026-10-28'), [recursoPracticable()], HOY), MIN);
});

// --- TIR ------------------------------------------------------------------------------------

const tiro = (sesionId, fecha, ...pares) => pares.map(([anotados, intentos], i) => ({ sesionId, fecha, posicion: `p${i}`, anotados, intentos }));

test('TIR: sin tiro o con una fuente que no cargó no se sabe', () => {
  assert.equal(statTir({ tiro: [] }), null);
  assert.equal(statTir({}), null);
  assert.equal(statTir(null), null);
});

test('TIR: una sesión de muestra chica (menos de 10 intentos) no alcanza para decir nada', () => {
  assert.equal(statTir({ tiro: tiro('s1', '2026-11-20', [3, 5]) }), null);
});

test('TIR: 0 anotados sobre 10 intentos es el piso (es un dato real, no null)', () => {
  assert.equal(statTir({ tiro: tiro('s1', '2026-11-20', [0, 10]) }), MIN);
});

test('TIR: el 70 % o más es el techo', () => {
  assert.equal(TIR_OBJETIVO, 0.7);
  assert.equal(statTir({ tiro: tiro('s1', '2026-11-20', [7, 10]) }), MAX);
  assert.equal(statTir({ tiro: tiro('s1', '2026-11-20', [9, 10]) }), MAX);
});

test('TIR: caso intermedio, 35 % (la mitad del objetivo) suma las posiciones de la sesión', () => {
  // 3+4 de 10+10 = 7/20 = 35 %
  assert.equal(statTir({ tiro: tiro('s1', '2026-11-20', [3, 10], [4, 10]) }), MIN + Math.round(ESCALA_RANGO * 0.5));
});

test('TIR: de las últimas 3 sesiones sólo cuentan las que no son muestra chica; la 4ª más vieja no entra', () => {
  const filas = [
    ...tiro('vieja', '2026-10-01', [0, 10]), // 4ª: fuera de las últimas 3
    ...tiro('a', '2026-11-01', [7, 10]),
    ...tiro('chica', '2026-11-10', [0, 4]), // muestra chica: se descarta
    ...tiro('b', '2026-11-20', [7, 10]),
  ];
  assert.equal(statTir({ tiro: filas }), MAX);
});

test('TIR: un par sin anotados o sin intentos no suma (no se leyó)', () => {
  const filas = [...tiro('s1', '2026-11-20', [7, 10]), { sesionId: 's1', fecha: '2026-11-20', posicion: 'x', anotados: null, intentos: 30 }];
  assert.equal(statTir({ tiro: filas }), MAX);
});

// --- TAC ------------------------------------------------------------------------------------

const repaso = (fecha, acerto = null) => ({ fecha, jugadaId: 'j1', acerto });
const mision = (fecha, estado = 'logrado') => ({ fecha, estado, metrica: null, valor: null, texto: 'Marcar al 7' });

test('TAC: sin jugadas asignadas, sin repasos y sin misiones no se sabe; si una fuente no cargó, tampoco', () => {
  assert.equal(statTac([], [], [], HOY), null);
  assert.equal(statTac(null, [], [], HOY), null);
  assert.equal(statTac([{ id: 'j1' }], null, [], HOY), null);
  assert.equal(statTac([{ id: 'j1' }], [], undefined, HOY), null);
});

test('TAC: con jugadas asignadas y ningún repaso es el piso, no null', () => {
  assert.equal(statTac([{ id: 'j1' }], [], [], HOY), MIN);
});

test('TAC: 12 repasos que cuentan es el techo; con 2 misiones logradas bastan 8 repasos', () => {
  const doce = Array.from({ length: 12 }, () => repaso('2026-11-25', true));
  assert.equal(statTac([{ id: 'j1' }], doce, [], HOY), MAX);
  const ocho = doce.slice(0, 8);
  assert.equal(statTac([{ id: 'j1' }], ocho, [mision('2026-11-20'), mision('2026-11-13')], HOY), MAX);
});

test('TAC: caso intermedio, 6 repasos → 0,5', () => {
  const seis = Array.from({ length: 6 }, () => repaso('2026-11-25', true));
  assert.equal(statTac([{ id: 'j1' }], seis, [], HOY), MIN + Math.round(ESCALA_RANGO * 0.5));
});

test('TAC: cuenta un repaso con acerto null (sin pregunta) y no cuenta uno con acerto false', () => {
  const sinPregunta = Array.from({ length: 6 }, () => repaso('2026-11-25', null));
  assert.equal(statTac([{ id: 'j1' }], sinPregunta, [], HOY), MIN + Math.round(ESCALA_RANGO * 0.5));
  const errados = Array.from({ length: 6 }, () => repaso('2026-11-25', false));
  assert.equal(statTac([{ id: 'j1' }], errados, [], HOY), MIN);
});

test('TAC: una misión lograda vale por 2; las no logradas y lo de hace más de 8 semanas no cuentan', () => {
  assert.equal(statTac([], [], [mision('2026-11-20'), mision('2026-11-13')], HOY), MIN + Math.round(ESCALA_RANGO * (4 / 12)));
  assert.equal(statTac([], [], [mision('2026-11-20', 'no_logrado')], HOY), MIN);
  assert.equal(statTac([{ id: 'j1' }], [repaso('2026-09-01', true)], [mision('2026-09-01')], HOY), MIN);
});

test('TAC: repasos sin jugada (se borró) siguen siendo repasos', () => {
  const r = { fecha: '2026-11-25', jugadaId: null, acerto: null };
  assert.equal(statTac([], [r, r, r, r, r, r], [], HOY), MIN + Math.round(ESCALA_RANGO * 0.5));
});

// --- FIS ------------------------------------------------------------------------------------

const salto = (sesionId, fecha, tiempoVueloMs, test = 'cmj') => ({ sesionId, fecha, test, intentos: [{ intento: 1, tiempoVueloMs }] });
const sprint = (sesionId, fecha, tiempoMs, distanciaM = 30) => ({ sesionId, fecha, distanciaM, intentos: [{ intento: 1, tiempoMs, parcialMs: null, origen: 'propio' }] });
const yoyo = (sesionId, fecha, idas) => ({ sesionId, fecha, idas, origen: 'propio' });
const prog = (parcial) => ({ tiro: [], saltos: [], sprints: [], yoyos: [], ...parcial });

test('FIS: sin ninguna prueba medida no se sabe (los ausentes no son dato)', () => {
  assert.equal(statFis(null), null);
  assert.equal(statFis(prog({})), null);
  assert.equal(statFis(prog({ saltos: [salto('s1', '2026-09-01', null)], yoyos: [yoyo('y1', '2026-09-01', null)] })), null);
});

test('FIS: con una sola medición vale 75, en cada tipo de prueba', () => {
  assert.equal(statFis(prog({ saltos: [salto('s1', '2026-09-01', 400)] })), 75);
  assert.equal(statFis(prog({ sprints: [sprint('p1', '2026-09-01', 5000)] })), 75);
  assert.equal(statFis(prog({ yoyos: [yoyo('y1', '2026-09-01', 20)] })), 75);
});

test('FIS: caso intermedio, 5 % de mejora → 85, en salto, sprint (menos tiempo) y Yo-Yo', () => {
  // La altura sube con el cuadrado del tiempo de vuelo: 410²/400² ≈ +5,06 %.
  assert.equal(statFis(prog({ saltos: [salto('s1', '2026-09-01', 400), salto('s2', '2026-10-01', 410)] })), 85);
  assert.equal(statFis(prog({ sprints: [sprint('p1', '2026-09-01', 5000), sprint('p2', '2026-10-01', 4750)] })), 85);
  assert.equal(statFis(prog({ yoyos: [yoyo('y1', '2026-09-01', 20), yoyo('y2', '2026-10-01', 21)] })), 85);
});

test('FIS: en sprint, menos tiempo es mejora y más tiempo es retroceso (máximo y mínimo)', () => {
  // 20 % menos de tiempo: 75 + 40 → tope 99.
  assert.equal(statFis(prog({ sprints: [sprint('p1', '2026-09-01', 5000), sprint('p2', '2026-10-01', 4000)] })), MAX);
  // La mejor de las 2 últimas (5200) contra la primera (5000): −4 % → 75 − 8 = 67.
  assert.equal(statFis(prog({ sprints: [sprint('p1', '2026-09-01', 5000), sprint('p2', '2026-10-01', 5200), sprint('p3', '2026-11-01', 5300)] })), 67);
  // −20 %: 75 − 40 = 35 → piso 60.
  assert.equal(statFis(prog({ sprints: [sprint('p1', '2026-09-01', 5000), sprint('p2', '2026-10-01', 6000), sprint('p3', '2026-11-01', 6000)] })), MIN);
});

test('FIS: salto y Yo-Yo con mucha mejora llegan al techo', () => {
  assert.equal(statFis(prog({ saltos: [salto('s1', '2026-09-01', 400), salto('s2', '2026-10-01', 500)] })), MAX);
  assert.equal(statFis(prog({ yoyos: [yoyo('y1', '2026-09-01', 20), yoyo('y2', '2026-10-01', 40)] })), MAX);
});

test('FIS: compara con la primera medición aunque lleguen desordenadas, y separa cada test y cada distancia', () => {
  const desordenado = prog({ sprints: [sprint('p2', '2026-10-01', 4750), sprint('p1', '2026-09-01', 5000)] });
  assert.equal(statFis(desordenado), 85);
  // Sprint de 20 m con una sola medición (75) y el de 30 m con 5 % (85): promedio 80.
  const dosDistancias = prog({ sprints: [sprint('a', '2026-09-01', 5000), sprint('b', '2026-10-01', 4750), sprint('c', '2026-10-01', 3500, 20)] });
  assert.equal(statFis(dosDistancias), 80);
});

test('FIS: el promedio de las pruebas medidas, redondeado', () => {
  // Salto +5 % (85) y Yo-Yo con una sola medición (75): 80.
  const p = prog({ saltos: [salto('s1', '2026-09-01', 400), salto('s2', '2026-10-01', 410)], yoyos: [yoyo('y1', '2026-09-01', 20)] });
  assert.equal(statFis(p), 80);
});

// --- ACT ------------------------------------------------------------------------------------

const reco = (fecha, tipo = 'esfuerzo') => ({ fecha, tipo, mensaje: null });
const recursos = [recursoPracticable()];

test('ACT: sin recursos practicables, sin misiones y sin reconocimientos no se sabe; si una fuente no cargó, tampoco', () => {
  assert.equal(statAct([], [], [], [], HOY), null);
  assert.equal(statAct([], [], [], [{ id: 'l', tipo: 'lectura', frecuenciaSemanal: null }], HOY), null);
  assert.equal(statAct(null, [], [], recursos, HOY), null);
  assert.equal(statAct([], [], null, recursos, HOY), null);
});

test('ACT: con algo de qué hablar pero sin nada hecho es el piso', () => {
  assert.equal(statAct([], [], [], recursos, HOY), MIN);
});

test('ACT: 4 reconocimientos del profe son el techo', () => {
  const cuatro = ['2026-11-25', '2026-11-18', '2026-11-11', '2026-11-04'].map((f) => reco(f));
  assert.equal(statAct(cuatro, [], [], [], HOY), MAX);
});

test('ACT: caso intermedio, 1 reconocimiento + 1 misión lograda + 3 semanas con rutina → 8/12', () => {
  const marcas = rutina('2026-11-25', '2026-11-26', '2026-11-18', '2026-11-04'); // 3 semanas distintas
  assert.equal(
    statAct([reco('2026-11-25')], [mision('2026-11-20')], marcas, recursos, HOY),
    MIN + Math.round(ESCALA_RANGO * (8 / 12)),
  );
});

test('ACT: una misión no lograda y lo de hace más de 8 semanas no cuentan', () => {
  const viejo = [reco('2026-09-01')];
  assert.equal(statAct(viejo, [mision('2026-11-20', 'no_logrado'), mision('2026-09-01')], rutina('2026-09-02'), recursos, HOY), MIN);
});

// --- statsDeCarta ---------------------------------------------------------------------------

test('statsDeCarta: sin ningún insumo todas las stats son null, nunca 0', () => {
  assert.deepEqual(statsDeCarta({}, HOY), { CON: null, TEC: null, TIR: null, TAC: null, FIS: null, ACT: null });
  assert.deepEqual(statsDeCarta(undefined, HOY), { CON: null, TEC: null, TIR: null, TAC: null, FIS: null, ACT: null });
});

test('statsDeCarta: cada fuente que falla deja en null sólo las stats que la usan', () => {
  const insumos = {
    asistencia: dias(10, true),
    practicas: [],
    recursos,
    progreso: prog({ yoyos: [yoyo('y1', '2026-09-01', 20)] }),
    jugadas: [{ id: 'j1' }],
    repasos: null, // falló mis_repasos
    misiones: [],
    reconocimientos: [reco('2026-11-25')],
  };
  const stats = statsDeCarta(insumos, HOY);
  assert.equal(stats.CON, MAX);
  assert.equal(stats.TEC, MIN);
  assert.equal(stats.TIR, null); // sin tiro
  assert.equal(stats.TAC, null); // le falta repasos
  assert.equal(stats.FIS, 75);
  assert.equal(stats.ACT, MIN + Math.round(ESCALA_RANGO * (3 / 12)));
});

test('statsDeCarta: todas las stats son enteros de 60 a 99 o null', () => {
  const insumos = {
    asistencia: dias(10, true),
    practicas: rutina('2026-11-25'),
    recursos,
    progreso: prog({ tiro: tiro('s1', '2026-11-20', [5, 10]), sprints: [sprint('p1', '2026-09-01', 5000)] }),
    jugadas: [{ id: 'j1' }],
    repasos: [repaso('2026-11-25')],
    misiones: [mision('2026-11-20')],
    reconocimientos: [reco('2026-11-25')],
  };
  for (const v of Object.values(statsDeCarta(insumos, HOY))) {
    assert.ok(Number.isInteger(v) && v >= MIN && v <= MAX, `fuera de rango: ${v}`);
  }
});
