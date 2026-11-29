import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ACT_META_SEMANAL,
  CORTES_DE_CALIDAD,
  COSTO_BASE,
  COSTO_PASO,
  ESCALA_MAX,
  ESCALA_MIN,
  FIS_META_MEJORA,
  ORDEN_DE_EDICIONES,
  STATS,
  TAC_META_SEMANAL,
  TIR_OBJETIVO,
  TOPE_POR_SEMANA,
  avanzarSemana,
  calidadDeOvr,
  cartaInicial,
  costoDePunto,
  edicionDeSemana,
  esfuerzoAct,
  esfuerzoCon,
  esfuerzoFis,
  esfuerzoTac,
  esfuerzoTec,
  esfuerzoTir,
  esfuerzosDeSemana,
  nombreDeEscalon,
  proximoEscalon,
} from '../src/data/carta.js';

// La semana 23–29 de noviembre de 2026 (lunes a domingo); la anterior arranca el 16.
const LUNES = '2026-11-23';
const cerca = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} no está cerca de ${b}`);

// --- Constantes -------------------------------------------------------------------------------

test('las constantes son las de la spec', () => {
  assert.equal(ESCALA_MIN, 40);
  assert.equal(ESCALA_MAX, 99);
  assert.equal(COSTO_BASE, 1);
  assert.equal(COSTO_PASO, 15);
  assert.equal(TOPE_POR_SEMANA, 1);
  assert.deepEqual(STATS, ['CON', 'TEC', 'TIR', 'TAC', 'FIS', 'ACT']);
});

// --- Experiencia y subida ---------------------------------------------------------------------

const todas = (n) => Object.fromEntries(STATS.map((s) => [s, n]));

test('carta: arranca en 40 en las seis stats y sin experiencia', () => {
  const c = cartaInicial();
  assert.deepEqual(c.stats, todas(40));
  assert.deepEqual(c.xp, todas(0));
});

test('costo de un punto: crece con 1 + (v − 40) / 15', () => {
  cerca(costoDePunto(40), 1);
  cerca(costoDePunto(55), 2, 1e-6);
  cerca(costoDePunto(70), 3, 1e-6);
  cerca(costoDePunto(98), 1 + 58 / 15, 1e-6);
  for (let v = 40; v < 98; v++) assert.ok(costoDePunto(v + 1) > costoDePunto(v), `el costo no crece en ${v}`);
});

test('una semana perfecta sube 1 (desde 40, que cuesta 1)', () => {
  const r = avanzarSemana(cartaInicial(), todas(1));
  assert.deepEqual(r.stats, todas(41));
  assert.deepEqual(r.xp, todas(0));
  assert.deepEqual(r.subieron, STATS);
});

test('media semana no sube pero acumula; la siguiente completa el punto', () => {
  const a = avanzarSemana(cartaInicial(), todas(0.5));
  assert.deepEqual(a.stats, todas(40));
  assert.deepEqual(a.xp, todas(0.5));
  assert.deepEqual(a.subieron, []);
  const b = avanzarSemana(a, todas(0.5));
  assert.deepEqual(b.stats, todas(41));
  assert.deepEqual(b.subieron, STATS);
});

test('no baja con semanas en 0 ni con esfuerzos null, y no pierde lo acumulado', () => {
  const alta = { stats: { ...todas(70), CON: 99 }, xp: todas(0.4) };
  const a = avanzarSemana(alta, todas(0));
  assert.deepEqual(a.stats, alta.stats);
  assert.deepEqual(a.xp, alta.xp);
  assert.deepEqual(a.subieron, []);
  // Una fuente que no se pudo leer (null) no suma ni resta.
  const b = avanzarSemana(alta, { CON: null, TEC: null, TIR: null, TAC: null, FIS: null, ACT: null });
  assert.deepEqual(b.stats, alta.stats);
  assert.deepEqual(b.xp, alta.xp);
});

test('el tope de +1 aunque sobre experiencia: lo que sobra queda para la semana que sigue', () => {
  const rica = { stats: todas(40), xp: todas(5) };
  const a = avanzarSemana(rica, todas(1));
  assert.deepEqual(a.stats, todas(41)); // no 45
  cerca(a.xp.CON, 5); // 5 + 1 − 1
  const b = avanzarSemana(a, todas(0)); // sin esfuerzo, igual sube con lo guardado
  assert.deepEqual(b.stats, todas(42));
  cerca(b.xp.CON, 5 - costoDePunto(41), 1e-6);
});

test('un esfuerzo fuera de 0–1 se acota; en 99 no sube más', () => {
  const a = avanzarSemana(cartaInicial(), todas(7));
  assert.deepEqual(a.stats, todas(41));
  const tope = avanzarSemana({ stats: todas(99), xp: todas(0) }, todas(1));
  assert.deepEqual(tope.stats, todas(99));
  assert.deepEqual(tope.subieron, []);
});

test('avanzarSemana no toca lo que recibe', () => {
  const carta = cartaInicial();
  avanzarSemana(carta, todas(1));
  assert.deepEqual(carta, cartaInicial());
});

test('cada stat avanza sola con su propio esfuerzo', () => {
  const r = avanzarSemana(cartaInicial(), { CON: 1, TEC: 0.5, TIR: 0, TAC: null, FIS: 1, ACT: 0.25 });
  assert.deepEqual(r.stats, { CON: 41, TEC: 40, TIR: 40, TAC: 40, FIS: 41, ACT: 40 });
  assert.deepEqual(r.subieron, ['CON', 'FIS']);
  cerca(r.xp.TEC, 0.5);
  cerca(r.xp.ACT, 0.25);
});

// Semanas de esfuerzo completo hasta que TODAS las stats llegan a `objetivo`.
const semanasHasta = (objetivo, esfuerzo = 1) => {
  let c = cartaInicial();
  for (let semana = 1; semana < 1000; semana++) {
    c = avanzarSemana(c, todas(esfuerzo));
    if (c.stats.CON >= objetivo) return semana;
  }
  throw new Error('no llegó');
};

test('los tiempos de la spec con esfuerzo completo: Plata I en ~5 meses, Leyenda en ~2 años y medio', () => {
  // 40 → 55 cuesta 15 + (0 + 1 + … + 14) / 15 = 22 semanas; 40 → 90, 50 + 1225 / 15 ≈ 131,7.
  assert.ok([22, 23].includes(semanasHasta(55)), `Plata I en ${semanasHasta(55)} semanas`);
  assert.ok([131, 132, 133].includes(semanasHasta(90)), `Leyenda en ${semanasHasta(90)} semanas`);
  // Un chico constante (60 %) tarda más: ~3 años a Edición Club (80), 156 semanas, según la tabla de la spec.
  assert.ok(semanasHasta(80, 0.6) > semanasHasta(80));
});

// --- Esfuerzo de la semana: CON ---------------------------------------------------------------

const asis = (...pares) => ({ asistencia: pares.map(([fecha, vino]) => ({ fecha, vino })) });

test('CON: presentes sobre días tomados de la semana; sin días tomados es 0, no null', () => {
  assert.equal(esfuerzoCon(asis(['2026-11-24', true], ['2026-11-26', true]), LUNES), 1);
  assert.equal(esfuerzoCon(asis(['2026-11-24', true], ['2026-11-26', false]), LUNES), 0.5);
  assert.equal(esfuerzoCon(asis(['2026-11-24', false]), LUNES), 0);
  assert.equal(esfuerzoCon(asis(), LUNES), 0);
});

test('CON: un día sin tomar (null) ni suma ni resta, y se cuenta del lunes al domingo, ni un día más', () => {
  assert.equal(esfuerzoCon(asis(['2026-11-24', true], ['2026-11-25', null]), LUNES), 1);
  assert.equal(esfuerzoCon(asis(['2026-11-25', null]), LUNES), 0);
  assert.equal(esfuerzoCon(asis(['2026-11-23', true], ['2026-11-29', true], ['2026-11-22', false], ['2026-11-30', false]), LUNES), 1);
});

test('CON: una fuente que no se pudo leer es null', () => {
  assert.equal(esfuerzoCon({ asistencia: null }, LUNES), null);
  assert.equal(esfuerzoCon({}, LUNES), null);
  assert.equal(esfuerzoCon(undefined, LUNES), null);
});

// --- TEC --------------------------------------------------------------------------------------

const rutina = (...fechas) => fechas.map((fecha) => ({ fecha, recursoId: 'r1' }));
const practicable = (frecuenciaSemanal = null) => ({ id: 'r1', tipo: 'fundamento', frecuenciaSemanal });

test('TEC: días con práctica sobre el objetivo (2 por defecto); dos prácticas el mismo día son un día', () => {
  const recursos = [practicable()];
  assert.equal(esfuerzoTec({ practicas: rutina('2026-11-24', '2026-11-26'), recursos }, LUNES), 1);
  assert.equal(esfuerzoTec({ practicas: rutina('2026-11-24'), recursos }, LUNES), 0.5);
  assert.equal(esfuerzoTec({ practicas: rutina('2026-11-24', '2026-11-24'), recursos }, LUNES), 0.5);
  assert.equal(esfuerzoTec({ practicas: rutina('2026-11-24', '2026-11-25', '2026-11-26'), recursos }, LUNES), 1);
  assert.equal(esfuerzoTec({ practicas: [], recursos }, LUNES), 0);
});

test('TEC: el objetivo es la mayor frecuencia de sus recursos practicables; lo de otra semana no cuenta', () => {
  const recursos = [practicable(1), { id: 'r2', tipo: 'fundamento', frecuenciaSemanal: 4 }, { id: 'l', tipo: 'lectura', frecuenciaSemanal: 9 }];
  assert.equal(esfuerzoTec({ practicas: rutina('2026-11-24', '2026-11-25'), recursos }, LUNES), 0.5);
  assert.equal(esfuerzoTec({ practicas: rutina('2026-11-22', '2026-11-30'), recursos }, LUNES), 0);
});

test('TEC: sin recursos practicables es 0 (los de lectura se miran, no se practican); sin leer, null', () => {
  assert.equal(esfuerzoTec({ practicas: rutina('2026-11-24'), recursos: [] }, LUNES), 0);
  assert.equal(esfuerzoTec({ practicas: rutina('2026-11-24'), recursos: [{ id: 'l', tipo: 'lectura' }] }, LUNES), 0);
  assert.equal(esfuerzoTec({ practicas: null, recursos: [practicable()] }, LUNES), null);
  assert.equal(esfuerzoTec({ practicas: [], recursos: null }, LUNES), null);
});

// --- TIR --------------------------------------------------------------------------------------

const tiro = (sesionId, fecha, ...pares) => pares.map(([anotados, intentos], i) => ({ sesionId, fecha, posicion: `p${i}`, anotados, intentos }));
const conTiro = (filas) => ({ progreso: { tiro: filas } });

test('TIR: el 70 % o más de la semana es el esfuerzo completo; el 35 %, la mitad', () => {
  assert.equal(TIR_OBJETIVO, 0.7);
  assert.equal(esfuerzoTir(conTiro(tiro('s1', '2026-11-25', [7, 10])), LUNES), 1);
  assert.equal(esfuerzoTir(conTiro(tiro('s1', '2026-11-25', [9, 10])), LUNES), 1);
  cerca(esfuerzoTir(conTiro(tiro('s1', '2026-11-25', [3, 10], [4, 10])), LUNES), 0.5);
});

test('TIR: sin sesiones esa semana, o sólo de muestra chica, es 0 (un dato, no null); lo de otra semana no cuenta', () => {
  assert.equal(esfuerzoTir(conTiro([]), LUNES), 0);
  assert.equal(esfuerzoTir(conTiro(tiro('s1', '2026-11-25', [3, 5])), LUNES), 0);
  assert.equal(esfuerzoTir(conTiro(tiro('s1', '2026-11-20', [10, 10])), LUNES), 0);
  assert.equal(esfuerzoTir(conTiro(tiro('s1', '2026-11-25', [0, 10])), LUNES), 0);
});

test('TIR: una sesión chica no se mezcla con una que sirve; un par sin anotados no suma', () => {
  const filas = [...tiro('chica', '2026-11-24', [0, 4]), ...tiro('buena', '2026-11-26', [7, 10])];
  assert.equal(esfuerzoTir(conTiro(filas), LUNES), 1);
  const raro = [...tiro('s1', '2026-11-25', [7, 10]), { sesionId: 's1', fecha: '2026-11-25', posicion: 'x', anotados: null, intentos: 30 }];
  assert.equal(esfuerzoTir(conTiro(raro), LUNES), 1);
});

test('TIR: una fuente que no se pudo leer es null', () => {
  assert.equal(esfuerzoTir({ progreso: null }, LUNES), null);
  assert.equal(esfuerzoTir({ progreso: {} }, LUNES), null);
  assert.equal(esfuerzoTir({}, LUNES), null);
});

// --- TAC --------------------------------------------------------------------------------------

const repaso = (fecha, acerto = null) => ({ fecha, jugadaId: 'j1', acerto });
const mision = (fecha, estado = 'logrado') => ({ fecha, estado, metrica: null, valor: null, texto: 'Marcar al 7' });

test('TAC: repasos que cuentan + 2 por misión lograda, sobre 3', () => {
  assert.equal(TAC_META_SEMANAL, 3);
  const tres = ['2026-11-24', '2026-11-25', '2026-11-26'].map((f) => repaso(f, true));
  assert.equal(esfuerzoTac({ repasos: tres, misiones: [] }, LUNES), 1);
  cerca(esfuerzoTac({ repasos: tres.slice(0, 1), misiones: [] }, LUNES), 1 / 3);
  cerca(esfuerzoTac({ repasos: [], misiones: [mision('2026-11-27')] }, LUNES), 2 / 3);
  assert.equal(esfuerzoTac({ repasos: tres, misiones: [mision('2026-11-27'), mision('2026-11-28')] }, LUNES), 1); // tope
});

test('TAC: cuenta un repaso sin pregunta, no uno errado; misión no lograda y otras semanas no cuentan; vacío es 0', () => {
  cerca(esfuerzoTac({ repasos: [repaso('2026-11-24', null)], misiones: [] }, LUNES), 1 / 3);
  assert.equal(esfuerzoTac({ repasos: [repaso('2026-11-24', false)], misiones: [] }, LUNES), 0);
  assert.equal(esfuerzoTac({ repasos: [], misiones: [mision('2026-11-24', 'no_logrado')] }, LUNES), 0);
  assert.equal(esfuerzoTac({ repasos: [repaso('2026-11-20', true)], misiones: [mision('2026-11-30')] }, LUNES), 0);
  assert.equal(esfuerzoTac({ repasos: [], misiones: [] }, LUNES), 0);
});

test('TAC: una fuente que no se pudo leer es null', () => {
  assert.equal(esfuerzoTac({ repasos: null, misiones: [] }, LUNES), null);
  assert.equal(esfuerzoTac({ repasos: [] }, LUNES), null);
});

// --- FIS --------------------------------------------------------------------------------------

const sprint = (sesionId, fecha, tiempoMs, distanciaM = 30) => ({ sesionId, fecha, distanciaM, intentos: [{ intento: 1, tiempoMs, parcialMs: null, origen: 'propio' }] });
const yoyo = (sesionId, fecha, idas) => ({ sesionId, fecha, idas, origen: 'propio' });
const salto = (sesionId, fecha, tiempoVueloMs, test = 'cmj') => ({ sesionId, fecha, test, intentos: [{ intento: 1, tiempoVueloMs }] });
const prog = (parcial) => ({ progreso: { tiro: [], saltos: [], sprints: [], yoyos: [], ...parcial } });

test('FIS: sin pruebas esa semana es 0; la primera medición de una prueba también (no hay contra qué comparar)', () => {
  assert.equal(esfuerzoFis(prog({}), LUNES), 0);
  assert.equal(esfuerzoFis(prog({ sprints: [sprint('p1', '2026-09-01', 5000)] }), LUNES), 0);
  assert.equal(esfuerzoFis(prog({ sprints: [sprint('p1', '2026-11-24', 5000)] }), LUNES), 0);
});

test('FIS: la mejora contra la primera medición sobre la meta (12 %), en sprint, salto y Yo-Yo', () => {
  assert.equal(FIS_META_MEJORA, 12);
  // Sprint: 6 % menos de tiempo → la mitad de la meta.
  cerca(esfuerzoFis(prog({ sprints: [sprint('p1', '2026-09-01', 5000), sprint('p2', '2026-11-24', 4700)] }), LUNES), 0.5);
  // Yo-Yo: 20 → 22 idas (+10 %).
  cerca(esfuerzoFis(prog({ yoyos: [yoyo('y1', '2026-09-01', 20), yoyo('y2', '2026-11-24', 22)] }), LUNES), 10 / 12);
  // Salto: la altura sube con el cuadrado del tiempo de vuelo; con 500 contra 400 pasa la meta.
  assert.equal(esfuerzoFis(prog({ saltos: [salto('s1', '2026-09-01', 400), salto('s2', '2026-11-24', 500)] }), LUNES), 1);
});

test('FIS: un retroceso no resta (0); con varias pruebas esa semana, el promedio; se mira la mejor de la semana', () => {
  assert.equal(esfuerzoFis(prog({ sprints: [sprint('p1', '2026-09-01', 5000), sprint('p2', '2026-11-24', 5600)] }), LUNES), 0);
  const dos = prog({
    sprints: [sprint('p1', '2026-09-01', 5000), sprint('p2', '2026-11-24', 4400)], // 12 % → 1
    yoyos: [yoyo('y1', '2026-09-01', 20), yoyo('y2', '2026-11-25', 20)], // 0 % → 0
  });
  cerca(esfuerzoFis(dos, LUNES), 0.5);
  const mejorDeLaSemana = prog({ sprints: [sprint('p1', '2026-09-01', 5000), sprint('p2', '2026-11-24', 5400), sprint('p3', '2026-11-27', 4400)] });
  assert.equal(esfuerzoFis(mejorDeLaSemana, LUNES), 1);
});

test('FIS: una fuente que no se pudo leer es null', () => {
  assert.equal(esfuerzoFis({ progreso: null }, LUNES), null);
  assert.equal(esfuerzoFis({}, LUNES), null);
});

// --- ACT --------------------------------------------------------------------------------------

const reco = (fecha) => ({ fecha, tipo: 'esfuerzo', mensaje: null });
const sinNada = { reconocimientos: [], misiones: [], practicas: [] };

test('ACT: 3 por reconocimiento, 2 por misión lograda y 1 si hizo alguna rutina, sobre 3', () => {
  assert.equal(ACT_META_SEMANAL, 3);
  assert.equal(esfuerzoAct(sinNada, LUNES), 0);
  cerca(esfuerzoAct({ ...sinNada, practicas: rutina('2026-11-24', '2026-11-25') }, LUNES), 1 / 3); // dos días de rutina, sólo 1
  cerca(esfuerzoAct({ ...sinNada, misiones: [mision('2026-11-24')] }, LUNES), 2 / 3);
  assert.equal(esfuerzoAct({ ...sinNada, reconocimientos: [reco('2026-11-24')] }, LUNES), 1);
  assert.equal(esfuerzoAct({ reconocimientos: [reco('2026-11-24')], misiones: [mision('2026-11-24')], practicas: rutina('2026-11-24') }, LUNES), 1); // tope
});

test('ACT: misión no lograda y lo de otras semanas no cuentan; una fuente que no se pudo leer es null', () => {
  assert.equal(esfuerzoAct({ reconocimientos: [reco('2026-11-20')], misiones: [mision('2026-11-24', 'no_logrado')], practicas: rutina('2026-11-30') }, LUNES), 0);
  assert.equal(esfuerzoAct({ ...sinNada, reconocimientos: null }, LUNES), null);
  assert.equal(esfuerzoAct({ ...sinNada, practicas: null }, LUNES), null);
});

test('esfuerzosDeSemana: sin ningún insumo todos son null; cada fuente que falla deja en null sólo las stats que la usan', () => {
  assert.deepEqual(esfuerzosDeSemana({}, LUNES), { CON: null, TEC: null, TIR: null, TAC: null, FIS: null, ACT: null });
  const e = esfuerzosDeSemana({
    asistencia: [], practicas: [], recursos: [practicable()], progreso: prog({}).progreso,
    repasos: null, misiones: [], reconocimientos: [],
  }, LUNES);
  assert.deepEqual(e, { CON: 0, TEC: 0, TIR: 0, TAC: null, FIS: 0, ACT: 0 });
});

// --- Fixture de 12 semanas ------------------------------------------------------------------------

test('fixture de 12 semanas: esfuerzos, stats y experiencia semana a semana', () => {
  const { insumos, semanas } = JSON.parse(readFileSync(new URL('./fixtures/sintetico/carta-semanas.json', import.meta.url), 'utf8'));
  assert.equal(semanas.length, 12);
  let carta = cartaInicial();
  for (const esperada of semanas) {
    const esfuerzos = esfuerzosDeSemana(insumos, esperada.lunes);
    for (const stat of STATS) cerca(esfuerzos[stat], esperada.esfuerzos[stat], 1e-6);
    const paso = avanzarSemana(carta, esfuerzos);
    assert.deepEqual(paso.stats, esperada.stats, `stats de la semana del ${esperada.lunes}`);
    for (const stat of STATS) cerca(paso.xp[stat], esperada.xp[stat], 1e-6);
    assert.deepEqual(paso.subieron, esperada.subieron, `subieron en la semana del ${esperada.lunes}`);
    carta = { stats: paso.stats, xp: paso.xp };
  }
  // Nunca bajó y ninguna stat pasó de un punto por semana: lo dicen las semanas, esto lo deja explícito.
  assert.deepEqual(carta.stats, { CON: 47, TEC: 46, TIR: 44, TAC: 45, FIS: 41, ACT: 45 });
});

// --- Ediciones -------------------------------------------------------------------------------------

test('edición: cada logro da la suya y sin logros es null', () => {
  assert.equal(edicionDeSemana({}), null);
  assert.equal(edicionDeSemana(undefined), null);
  assert.equal(edicionDeSemana({ racha: 9, reconocimientos: 2 }), null);
  assert.equal(edicionDeSemana({ racha: 10 }), 'en_llamas');
  assert.equal(edicionDeSemana({ marcaPersonal: true }), 'record');
  assert.equal(edicionDeSemana({ volvioDeLesion: true }), 'volvio');
  assert.equal(edicionDeSemana({ reconocimientos: 3 }), 'destacado');
});

test('edición: si coinciden gana la más rara, por el orden fijo', () => {
  assert.deepEqual(ORDEN_DE_EDICIONES, ['destacado', 'en_llamas', 'volvio', 'record']);
  assert.equal(edicionDeSemana({ racha: 12, marcaPersonal: true }), 'en_llamas');
  assert.equal(edicionDeSemana({ marcaPersonal: true, volvioDeLesion: true }), 'volvio');
  assert.equal(edicionDeSemana({ racha: 10, marcaPersonal: true, volvioDeLesion: true, reconocimientos: 3 }), 'destacado');
});

// --- Calidad y división ------------------------------------------------------------------------------

test('calidadDeOvr: cada corte y el OVR de abajo', () => {
  const casos = [
    [40, 'bronce', 1], [44, 'bronce', 1], [45, 'bronce', 2], [49, 'bronce', 2], [50, 'bronce', 3], [54, 'bronce', 3],
    [55, 'plata', 1], [58, 'plata', 1], [59, 'plata', 2], [62, 'plata', 2], [63, 'plata', 3], [66, 'plata', 3],
    [67, 'oro', 1], [70, 'oro', 1], [71, 'oro', 2], [74, 'oro', 2], [75, 'oro', 3], [79, 'oro', 3],
    [80, 'club', null], [89, 'club', null], [90, 'leyenda', null], [99, 'leyenda', null],
  ];
  for (const [ovr, calidad, division] of casos) assert.deepEqual(calidadDeOvr(ovr), { calidad, division }, `OVR ${ovr}`);
  // Por debajo del piso (no debería pasar) queda en el primer escalón.
  assert.deepEqual(calidadDeOvr(39), { calidad: 'bronce', division: 1 });
});

test('los cortes de calidad son los de la spec y van de menor a mayor', () => {
  assert.deepEqual(CORTES_DE_CALIDAD.map((c) => c.desde), [40, 45, 50, 55, 59, 63, 67, 71, 75, 80, 90]);
  assert.equal(CORTES_DE_CALIDAD[0].desde, ESCALA_MIN);
});

test('nombreDeEscalon: con división en romanos, sin división el nombre solo', () => {
  assert.equal(nombreDeEscalon({ calidad: 'plata', division: 2 }), 'Plata II');
  assert.equal(nombreDeEscalon({ calidad: 'bronce', division: 1 }), 'Bronce I');
  assert.equal(nombreDeEscalon({ calidad: 'oro', division: 3 }), 'Oro III');
  assert.equal(nombreDeEscalon({ calidad: 'club', division: null }), 'Edición Club');
  assert.equal(nombreDeEscalon({ calidad: 'leyenda', division: null }), 'Leyenda');
});

test('proximoEscalon: en 54 falta 1 para Plata I; en el último (90) es null', () => {
  assert.deepEqual(proximoEscalon(54), { nombre: 'Plata I', faltan: 1 });
  assert.deepEqual(proximoEscalon(61), { nombre: 'Plata III', faltan: 2 });
  assert.deepEqual(proximoEscalon(40), { nombre: 'Bronce II', faltan: 5 });
  assert.deepEqual(proximoEscalon(79), { nombre: 'Edición Club', faltan: 1 });
  assert.deepEqual(proximoEscalon(85), { nombre: 'Leyenda', faltan: 5 });
  assert.equal(proximoEscalon(90), null);
  assert.equal(proximoEscalon(99), null);
});
