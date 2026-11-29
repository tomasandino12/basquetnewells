// TRANSITORIO (fase 1 de la Vitrina, stats «foto» de 60 a 99): lo reemplaza `carta.js` (la carta que
// progresa, fase 2a). Queda sólo porque `useMiCarta` todavía arma las stats en el celular; la task 3
// del plan 2a lo pasa a leer `actualizar_mi_carta` y ahí se borran este archivo y su test.
//
// Las 6 stats de la carta de la Vitrina (CON TEC TIR TAC FIS ACT). Lógica pura, sin red, sin DOM y
// sin reloj: `hoy` llega de afuera como 'AAAA-MM-DD'. Spec: docs/superpowers/specs/
// 2026-11-29-vitrina-fase-1-design.md, tabla «Las 6 stats».
//
// Cada stat sale sola de datos que el chico ya genera: el profe no carga nada extra. Una stat es un
// entero de 60 a 99 o `null`. `null` es «no se sabe» (falta dato, o la fuente no cargó): nunca 0, y
// la pantalla lo muestra «—». El OVR, la rareza y la racha viven en web/src/vitrina/ y no se tocan.
//
// Todo es del propio chico y se compara con él mismo: ninguna función de acá recibe filas de otros
// ni arma un promedio del plantel. En particular FIS mide cuánto mejoró contra su primera medición.

import { esMuestraChica } from './estadisticas.js';
import { lunesDeLaSemana, recursosPracticables, semanaDePracticas, sumarDias } from './constancia.js';
import { sesionesDeSalto } from './salto.js';
import { sesionesDeSprint } from './sprint.js';
import { sesionesDeYoyo } from './yoyo.js';

/**
 * Lo que necesita `statsDeCarta`, con la forma que devuelven los mappers de `repos/miCuenta.js`
 * (camelCase). Una fuente `null` o ausente es «no se pudo leer» y deja en null las stats que la
 * necesitan: un número armado con medio dato diría algo que no se sabe. Una lista vacía `[]` sí es
 * un dato («no hizo nada»). Las filas de las RPC de 0070/0071 todavía no tienen mapper (task 4 del
 * plan): esa task tiene que devolver exactamente estas formas.
 *
 * @typedef {object} InsumosDeCarta
 * @property {{ fecha: string, vino: boolean | null }[] | null} [asistencia]
 *   `miAsistencia()`. `vino` null = no se tomó, o pausa por lesión: ni suma ni resta.
 * @property {{ fecha: string, recursoId: string | null }[] | null} [practicas]
 *   `misPracticas()`: sus marcas de rutina (tipo 'recurso').
 * @property {{ id: string, tipo: string | null, frecuenciaSemanal: number | null }[] | null} [recursos]
 *   `obtenerMisRecursos()`. `tipo` 'lectura' no se practica.
 * @property {{ tiro: object[], saltos: object[], sprints: object[], yoyos: object[] } | null} [progreso]
 *   `obtenerMiProgreso()`, tal cual: `tiro` por posición (sesionId, fecha, anotados, intentos),
 *   `saltos` y `sprints` por sesión con sus `intentos`, `yoyos` por sesión (idas).
 * @property {object[] | null} [jugadas]
 *   Las jugadas asignadas a sus planteles (las que muestra Jugadas). Acá sólo importa si hay
 *   alguna: sin jugadas, sin repasos y sin misiones, TAC no se sabe.
 * @property {{ fecha: string, jugadaId: string | null, acerto: boolean | null }[] | null} [repasos]
 *   `misRepasos()` (mis_repasos, 0070). `acerto` null = la jugada no tenía pregunta.
 * @property {{ fecha: string, estado: string, metrica: string | null, valor: number | null, texto: string | null }[] | null} [misiones]
 *   `misMisiones()` (mis_misiones, 0071): sólo las evaluadas; `fecha` es la de la previa.
 * @property {{ fecha: string, tipo: string, mensaje: string | null }[] | null} [reconocimientos]
 *   `misReconocimientos()` (mis_reconocimientos, 0071).
 */

// --- Constantes (ajustables desde acá; los tests las importan) -------------------------------

/** Escala de todas las stats: una fracción `f` de 0 a 1 va de ESCALA_MIN a ESCALA_MIN + ESCALA_RANGO. */
export const ESCALA_MIN = 60;
export const ESCALA_RANGO = 39;

/** CON: de los últimos `CON_VENTANA` días con asistencia tomada; con menos de `CON_MIN_TOMADOS`, no se sabe. */
export const CON_VENTANA = 10;
export const CON_MIN_TOMADOS = 4;

/** TEC: semanas (lunes a domingo, la actual incluida) y objetivo semanal si ningún recurso trae el suyo. */
export const TEC_SEMANAS = 4;
export const TEC_OBJETIVO_POR_DEFECTO = 2;

/** TIR: últimas sesiones de tiro que se miran y porcentaje de acierto que vale el máximo (70 %). */
export const TIR_SESIONES = 3;
export const TIR_OBJETIVO = 0.7;

/** TAC: semanas, peso de una misión lograda frente a un repaso, y lo que hace falta para el máximo. */
export const TAC_SEMANAS = 8;
export const TAC_PESO_MISION = 2;
export const TAC_META = 12;

/** FIS: el punto de partida (una sola medición, o sin mejora), cuánto vale cada 1 % de mejora, y los topes. */
export const FIS_BASE = 75;
export const FIS_PUNTOS_POR_PORCENTAJE = 2;
export const FIS_MIN = 60;
export const FIS_MAX = 99;

/** ACT: semanas, peso de cada cosa y lo que hace falta para el máximo. */
export const ACT_SEMANAS = 8;
export const ACT_PESO_RECONOCIMIENTO = 3;
export const ACT_PESO_MISION = 2;
export const ACT_META = 12;

/** El estado de una misión cumplida (check de mision_jugador, 0055). */
export const ESTADO_MISION_LOGRADA = 'logrado';

// --- Ayudas ---------------------------------------------------------------------------------

/** Una fracción (se acota a 0–1) a la escala de la carta. */
export function aEscala(fraccion) {
  const f = Math.min(Math.max(fraccion, 0), 1);
  return ESCALA_MIN + Math.round(ESCALA_RANGO * f);
}

const esLista = (x) => Array.isArray(x);

/** Los lunes de las `semanas` semanas que terminan en la de `hoy` (la actual primero). */
function lunesDeLasUltimas(hoy, semanas) {
  const actual = lunesDeLaSemana(hoy);
  return Array.from({ length: semanas }, (_, k) => sumarDias(actual, -7 * k));
}

/** ¿`fecha` cae en una de esas semanas y no es de un día que todavía no llegó? */
function enLasSemanas(fecha, lunes, hoy) {
  return fecha <= hoy && lunes.includes(lunesDeLaSemana(fecha));
}

// --- Las seis stats -------------------------------------------------------------------------

/**
 * CON, constancia: presentes sobre días tomados, de los últimos 10 días con asistencia tomada.
 * Null con menos de 4 días tomados (pocos datos para decir algo).
 */
export function statCon(asistencia, hoy) {
  if (!esLista(asistencia)) return null;
  const tomados = asistencia
    .filter((d) => d.fecha <= hoy && d.vino != null)
    .sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0))
    .slice(-CON_VENTANA);
  if (tomados.length < CON_MIN_TOMADOS) return null;
  return aEscala(tomados.filter((d) => d.vino === true).length / tomados.length);
}

/**
 * TEC, técnica: cuánto cumple su rutina. Por cada una de las últimas 4 semanas,
 * `min(días con alguna práctica / objetivo, 1)`; la stat es el promedio. El objetivo es la mayor
 * `frecuenciaSemanal` de sus recursos practicables, o 2 si ninguno la trae. Null si no tiene
 * recursos practicables (los de lectura de juego se miran, no se practican).
 */
export function statTec(practicas, recursos, hoy) {
  if (!esLista(practicas) || !esLista(recursos)) return null;
  const practicables = recursosPracticables(recursos);
  if (!practicables.length) return null;
  const frecuencias = practicables.map((r) => r.frecuenciaSemanal).filter((n) => Number.isFinite(n) && n > 0);
  const objetivo = frecuencias.length ? Math.max(...frecuencias) : TEC_OBJETIVO_POR_DEFECTO;

  const fracciones = Array.from({ length: TEC_SEMANAS }, (_, k) => {
    const dias = semanaDePracticas(practicas, sumarDias(hoy, -7 * k)).filter((d) => d.hecho && d.fecha <= hoy).length;
    return Math.min(dias / objetivo, 1);
  });
  return aEscala(fracciones.reduce((a, b) => a + b, 0) / TEC_SEMANAS);
}

/**
 * TIR, tiro: el porcentaje de acierto de las últimas 3 sesiones de tiro, descartando las de
 * muestra chica (la regla de siempre, `esMuestraChica` de estadisticas.js: ningún porcentaje sin
 * intentos suficientes). Se mira siempre contra el objetivo, no contra nadie: `f = min(pct / 0,7, 1)`.
 * Null si ninguna de esas sesiones sirve. Un par sin `anotados` o sin `intentos` no suma (no se leyó).
 */
export function statTir(progreso) {
  const filas = progreso?.tiro;
  if (!esLista(filas)) return null;

  const porSesion = new Map();
  for (const f of filas) {
    if (!porSesion.has(f.sesionId)) porSesion.set(f.sesionId, { fecha: f.fecha, anotados: 0, intentos: 0 });
    if (f.anotados == null || f.intentos == null) continue;
    const s = porSesion.get(f.sesionId);
    s.anotados += f.anotados;
    s.intentos += f.intentos;
  }
  const ultimas = [...porSesion.values()]
    .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0))
    .slice(0, TIR_SESIONES)
    .filter((s) => !esMuestraChica(s.intentos));
  if (!ultimas.length) return null;

  const anotados = ultimas.reduce((a, s) => a + s.anotados, 0);
  const intentos = ultimas.reduce((a, s) => a + s.intentos, 0);
  return aEscala(anotados / intentos / TIR_OBJETIVO);
}

/**
 * TAC, táctica: repasar jugadas y cumplir misiones del partido, en las últimas 8 semanas:
 * `min((repasos que cuentan + 2 · misiones logradas) / 12, 1)`. Un repaso cuenta si acertó o si la
 * jugada no tenía pregunta (`acerto` null); uno errado no suma, pero tampoco resta. Null si no tiene
 * jugadas asignadas, ni repasos, ni misiones. Si tiene jugadas pero todavía no repasó, es el piso (60),
 * no «—»: hay algo para hacer. (Se suman los repasos al chequeo de vacío: una jugada desasignada
 * después de repasarla no borra lo que ya hizo.)
 */
export function statTac(jugadas, repasos, misiones, hoy) {
  if (!esLista(jugadas) || !esLista(repasos) || !esLista(misiones)) return null;
  if (!jugadas.length && !repasos.length && !misiones.length) return null;
  const lunes = lunesDeLasUltimas(hoy, TAC_SEMANAS);
  const cuentan = repasos.filter((r) => enLasSemanas(r.fecha, lunes, hoy) && r.acerto !== false).length;
  const logradas = misiones.filter((m) => m.estado === ESTADO_MISION_LOGRADA && enLasSemanas(m.fecha, lunes, hoy)).length;
  return aEscala((cuentan + TAC_PESO_MISION * logradas) / TAC_META);
}

// La mejora de una prueba, en %, según sus sesiones de la más vieja a la más nueva: la mejor de las
// dos últimas contra la primera. `menosEsMejor` es el sprint (bajar el tiempo es mejorar). Con una sola
// medición, o si la primera vale 0 (no hay contra qué dividir), no hay mejora que medir: devuelve 0.
function mejoraPorcentual(valores, menosEsMejor) {
  if (valores.length < 2) return 0;
  const primera = valores[0];
  if (!(primera > 0)) return 0;
  const ultimas = valores.slice(-2);
  const mejor = menosEsMejor ? Math.min(...ultimas) : Math.max(...ultimas);
  return (menosEsMejor ? primera - mejor : mejor - primera) / primera * 100;
}

// Las pruebas medidas, cada una como la lista de sus valores de la sesión más vieja a la más nueva.
function pruebasDeFisico(progreso) {
  const pruebas = [];

  const intentosSalto = (progreso.saltos ?? []).flatMap((s) => (s.intentos ?? []).map((i) => ({
    sesionId: s.sesionId, fecha: s.fecha, testSalto: s.test, intento: i.intento, tiempoVueloMs: i.tiempoVueloMs,
  })));
  const saltos = sesionesDeSalto(intentosSalto, null).filter((s) => s.mejor).reverse();
  for (const test of new Set(saltos.map((s) => s.testSalto))) {
    pruebas.push({ valores: saltos.filter((s) => s.testSalto === test).map((s) => s.mejor.alturaCm), menosEsMejor: false });
  }

  const intentosSprint = (progreso.sprints ?? []).flatMap((s) => (s.intentos ?? []).map((i) => ({
    sesionId: s.sesionId, fecha: s.fecha, distanciaM: s.distanciaM, intento: i.intento, tiempoMs: i.tiempoMs,
    parcialMs: i.parcialMs, origen: i.origen,
  })));
  const sprints = sesionesDeSprint(intentosSprint).filter((s) => s.mejor).reverse();
  for (const distancia of new Set(sprints.map((s) => s.distanciaM))) {
    pruebas.push({ valores: sprints.filter((s) => s.distanciaM === distancia).map((s) => s.mejor.tiempoMs), menosEsMejor: true });
  }

  // Más idas es mejorar; las ausencias (idas null) no son dato.
  const yoyos = sesionesDeYoyo(progreso.yoyos ?? []).filter((s) => s.idas != null).reverse();
  if (yoyos.length) pruebas.push({ valores: yoyos.map((s) => s.idas), menosEsMejor: false });

  return pruebas;
}

/**
 * FIS, físico: contra sí mismo, nunca contra compañeros. Por cada prueba medida (cada test de salto,
 * cada distancia de sprint, el Yo-Yo): `clamp(75 + 2 · mejora %, 60, 99)`, con la mejora de la mejor
 * de sus dos últimas mediciones contra la primera (en sprint, menos tiempo es mejora). Una sola
 * medición vale 75. La stat es el promedio de las pruebas; null si no tiene ninguna.
 */
export function statFis(progreso) {
  if (!progreso || typeof progreso !== 'object') return null;
  const pruebas = pruebasDeFisico(progreso);
  if (!pruebas.length) return null;
  const puntos = pruebas.map((p) => Math.min(Math.max(
    FIS_BASE + FIS_PUNTOS_POR_PORCENTAJE * mejoraPorcentual(p.valores, p.menosEsMejor), FIS_MIN), FIS_MAX));
  return Math.round(puntos.reduce((a, b) => a + b, 0) / puntos.length);
}

/**
 * ACT, actitud: lo que el profe nota y lo que el chico hace solo, en las últimas 8 semanas:
 * `min((3 · reconocimientos + 2 · misiones logradas + semanas con alguna rutina) / 12, 1)`. Null si
 * no tiene recursos practicables, ni misiones, ni reconocimientos.
 */
export function statAct(reconocimientos, misiones, practicas, recursos, hoy) {
  if (!esLista(reconocimientos) || !esLista(misiones) || !esLista(practicas) || !esLista(recursos)) return null;
  if (!recursosPracticables(recursos).length && !misiones.length && !reconocimientos.length) return null;
  const lunes = lunesDeLasUltimas(hoy, ACT_SEMANAS);
  const dePeriodo = (lista) => lista.filter((x) => enLasSemanas(x.fecha, lunes, hoy));
  const logradas = dePeriodo(misiones).filter((m) => m.estado === ESTADO_MISION_LOGRADA).length;
  const semanasConRutina = new Set(dePeriodo(practicas).map((p) => lunesDeLaSemana(p.fecha))).size;
  return aEscala((ACT_PESO_RECONOCIMIENTO * dePeriodo(reconocimientos).length + ACT_PESO_MISION * logradas + semanasConRutina) / ACT_META);
}

/**
 * Las seis stats de la carta. Cada una es un entero de 60 a 99 o `null` (no se sabe, o su fuente no
 * cargó). Se calculan por separado: una que no se sabe no tapa a las demás.
 * @param {InsumosDeCarta} insumos
 * @param {string} hoy 'AAAA-MM-DD' del día argentino
 * @returns {{ CON: number | null, TEC: number | null, TIR: number | null, TAC: number | null, FIS: number | null, ACT: number | null }}
 */
export function statsDeCarta(insumos, hoy) {
  const i = insumos ?? {};
  return {
    CON: statCon(i.asistencia, hoy),
    TEC: statTec(i.practicas, i.recursos, hoy),
    TIR: statTir(i.progreso),
    TAC: statTac(i.jugadas, i.repasos, i.misiones, hoy),
    FIS: statFis(i.progreso),
    ACT: statAct(i.reconocimientos, i.misiones, i.practicas, i.recursos, hoy),
  };
}
