// La carta de la Vitrina que progresa durante años (CON TEC TIR TAC FIS ACT). Lógica pura, sin red, sin
// DOM y sin reloj. Spec: docs/superpowers/specs/2026-11-29-vitrina-fase-2a-design.md, «Carta que progresa».
//
// Cómo funciona: cada semana cerrada (lunes a domingo) las fuentes del chico dan, por stat, un
// **esfuerzo** de 0 a 1 (`esfuerzoCon` … `esfuerzoAct`). El esfuerzo se acumula como experiencia (xp) de
// la stat y subir un punto desde `v` cuesta `1 + (v − 40) / 15` semanas de esfuerzo completo
// (`costoDePunto`). Como mucho +1 por stat y por semana, y **nunca baja** (`avanzarSemana`). Todos
// arrancan en 40 (`cartaInicial`). La calidad (Bronce … Leyenda, con divisiones) sale del OVR y vive en
// `calidad.js`, que se reexporta acá.
//
// Esta cuenta se repite en SQL (`actualizar_mi_carta`, migración 0072, la que manda: la hace la base para
// que nadie se ponga 99 desde el navegador). Las constantes se espejan con un test de contrato, y por eso
// la xp se redondea a XP_DECIMALES en cada paso: JS y SQL tienen que dar lo mismo semana a semana.
//
// Una fuente `null` o que no es una lista es «no se pudo leer»: su esfuerzo es `null` y `avanzarSemana` lo
// trata como 0 (la stat no avanza esa semana, tampoco baja). Una fuente vacía `[]` sí es un dato: 0.
// Todo es del propio chico y se compara con él mismo: ninguna función de acá mira a otros ni arma un
// promedio del plantel.

import { esMuestraChica } from './estadisticas.js';
import { recursosPracticables, sumarDias } from './constancia.js';
import { sesionesDeSalto } from './salto.js';
import { sesionesDeSprint } from './sprint.js';
import { sesionesDeYoyo } from './yoyo.js';

export {
  CORTES_DE_CALIDAD,
  NOMBRE_DE_CALIDAD,
  calidadDeOvr,
  nombreDeEscalon,
  proximoEscalon,
} from './calidad.js';

/**
 * Lo que necesitan las funciones de esfuerzo, con la forma que devuelven los mappers de
 * `repos/miCuenta.js` (camelCase). Cada fuente trae TODA la historia del chico: la función filtra la semana.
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
 * @property {{ fecha: string, jugadaId: string | null, acerto: boolean | null }[] | null} [repasos]
 *   `misRepasos()` (mis_repasos, 0070). `acerto` null = la jugada no tenía pregunta.
 * @property {{ fecha: string, estado: string, metrica: string | null, valor: number | null, texto: string | null }[] | null} [misiones]
 *   `misMisiones()` (mis_misiones, 0071): sólo las evaluadas; `fecha` es la de la previa.
 * @property {{ fecha: string, tipo: string, mensaje: string | null }[] | null} [reconocimientos]
 *   `misReconocimientos()` (mis_reconocimientos, 0071).
 */

/** @typedef {'CON' | 'TEC' | 'TIR' | 'TAC' | 'FIS' | 'ACT'} Stat */
/** @typedef {Record<Stat, number>} StatsNumericas */
/** @typedef {Record<Stat, number | null>} Esfuerzos */
/** @typedef {{ stats: StatsNumericas, xp: StatsNumericas }} CartaProgresiva */

// --- Constantes (ajustables desde acá; los tests las importan y el contrato las compara con 0072) ---

/** El orden de la carta. */
export const STATS = /** @type {readonly Stat[]} */ (['CON', 'TEC', 'TIR', 'TAC', 'FIS', 'ACT']);

/** Todos arrancan en el piso; el techo es 99. */
export const ESCALA_MIN = 40;
export const ESCALA_MAX = 99;

/** Subir un punto desde `v` cuesta `COSTO_BASE + (v − ESCALA_MIN) / COSTO_PASO` semanas de esfuerzo completo. */
export const COSTO_BASE = 1;
export const COSTO_PASO = 15;

/** Como mucho este tanto de puntos por stat y por semana, sobre la experiencia que sobre. */
export const TOPE_POR_SEMANA = 1;

/** La xp se redondea a estos decimales en cada paso, para que la cuenta de JS y la de SQL coincidan. */
export const XP_DECIMALES = 6;

/** TEC: objetivo semanal (días con práctica) si ningún recurso trae el suyo (`frecuenciaSemanal`). */
export const TEC_OBJETIVO_POR_DEFECTO = 2;

/** TIR: porcentaje de acierto de la semana que vale el esfuerzo completo (70 %). */
export const TIR_OBJETIVO = 0.7;

/** TAC: repasos que cuentan + 2 por misión lograda; con 3 es una semana completa. */
export const TAC_PESO_MISION = 2;
export const TAC_META_SEMANAL = 3;

/** FIS: la mejora (en %) contra la primera medición que vale el esfuerzo completo en una prueba. */
export const FIS_META_MEJORA = 12;

/** ACT: 3 por reconocimiento, 2 por misión lograda, 1 si hizo alguna rutina; con 3 es una semana completa. */
export const ACT_PESO_RECONOCIMIENTO = 3;
export const ACT_PESO_MISION = 2;
export const ACT_PESO_RUTINA = 1;
export const ACT_META_SEMANAL = 3;

/** El estado de una misión cumplida (check de mision_jugador, 0055). */
export const ESTADO_MISION_LOGRADA = 'logrado';

/** Ediciones especiales de una semana: de la más rara a la más común (si coinciden, gana la primera). */
export const ORDEN_DE_EDICIONES = Object.freeze(['destacado', 'en_llamas', 'volvio', 'record']);
export const NOMBRE_DE_EDICION = Object.freeze({
  destacado: 'Destacado',
  en_llamas: 'En llamas',
  volvio: 'Volvió',
  record: 'Récord',
});
/** «En llamas»: racha de presentes de 10 o más. «Destacado»: 3 reconocimientos o más en la semana. */
export const EDICION_RACHA = 10;
export const EDICION_RECONOCIMIENTOS = 3;

// --- Ayudas ---------------------------------------------------------------------------------

const esLista = (x) => Array.isArray(x);
const acotar01 = (n) => Math.min(Math.max(n, 0), 1);
const redondearXp = (n) => Math.round(n * 10 ** XP_DECIMALES) / 10 ** XP_DECIMALES;

/** ¿`fecha` cae de lunes a domingo de la semana que arranca en `lunes`? */
function enLaSemana(fecha, lunes) {
  return fecha >= lunes && fecha <= sumarDias(lunes, 6);
}

// --- Esfuerzo de la semana (una función por stat) --------------------------------------------

/**
 * CON, constancia: presentes sobre días con asistencia tomada esa semana. Sin días tomados, 0.
 * @param {InsumosDeCarta} insumos
 * @param {string} lunes 'AAAA-MM-DD' del lunes de la semana
 * @returns {number | null}
 */
export function esfuerzoCon(insumos, lunes) {
  const asistencia = insumos?.asistencia;
  if (!esLista(asistencia)) return null;
  const tomados = asistencia.filter((d) => d.vino != null && enLaSemana(d.fecha, lunes));
  if (!tomados.length) return 0;
  return tomados.filter((d) => d.vino === true).length / tomados.length;
}

/**
 * TEC, técnica: `min(días con alguna práctica / objetivo, 1)`. El objetivo es la mayor `frecuenciaSemanal`
 * de sus recursos practicables, o 2 si ninguno la trae. Dos prácticas el mismo día son un día. Sin recursos
 * practicables (los de lectura de juego se miran, no se practican), 0.
 * @param {InsumosDeCarta} insumos
 * @param {string} lunes
 * @returns {number | null}
 */
export function esfuerzoTec(insumos, lunes) {
  const practicas = insumos?.practicas;
  const recursos = insumos?.recursos;
  if (!esLista(practicas) || !esLista(recursos)) return null;
  const practicables = recursosPracticables(recursos);
  if (!practicables.length) return 0;
  const frecuencias = practicables.map((r) => r.frecuenciaSemanal).filter((n) => Number.isFinite(n) && n > 0);
  const objetivo = frecuencias.length ? Math.max(...frecuencias) : TEC_OBJETIVO_POR_DEFECTO;
  const dias = new Set(practicas.filter((p) => enLaSemana(p.fecha, lunes)).map((p) => p.fecha));
  return acotar01(dias.size / objetivo);
}

/**
 * TIR, tiro: el porcentaje de acierto de las sesiones de tiro de la semana, descartando las de muestra
 * chica (`esMuestraChica`: ningún porcentaje sin intentos suficientes), contra el objetivo:
 * `min(pct / 0,7, 1)`. Sin sesiones que sirvan esa semana, 0. Un par sin `anotados` o sin `intentos` no suma.
 * @param {InsumosDeCarta} insumos
 * @param {string} lunes
 * @returns {number | null}
 */
export function esfuerzoTir(insumos, lunes) {
  const filas = insumos?.progreso?.tiro;
  if (!esLista(filas)) return null;
  const porSesion = new Map();
  for (const f of filas) {
    if (!enLaSemana(f.fecha, lunes)) continue;
    if (!porSesion.has(f.sesionId)) porSesion.set(f.sesionId, { anotados: 0, intentos: 0 });
    if (f.anotados == null || f.intentos == null) continue;
    const s = porSesion.get(f.sesionId);
    s.anotados += f.anotados;
    s.intentos += f.intentos;
  }
  const sirven = [...porSesion.values()].filter((s) => !esMuestraChica(s.intentos));
  if (!sirven.length) return 0;
  const anotados = sirven.reduce((a, s) => a + s.anotados, 0);
  const intentos = sirven.reduce((a, s) => a + s.intentos, 0);
  return acotar01(anotados / intentos / TIR_OBJETIVO);
}

/**
 * TAC, táctica: `min((repasos que cuentan + 2 · misiones logradas) / 3, 1)`. Un repaso cuenta si acertó o
 * si la jugada no tenía pregunta (`acerto` null); uno errado no suma, pero tampoco resta.
 * @param {InsumosDeCarta} insumos
 * @param {string} lunes
 * @returns {number | null}
 */
export function esfuerzoTac(insumos, lunes) {
  const repasos = insumos?.repasos;
  const misiones = insumos?.misiones;
  if (!esLista(repasos) || !esLista(misiones)) return null;
  const cuentan = repasos.filter((r) => enLaSemana(r.fecha, lunes) && r.acerto !== false).length;
  const logradas = misiones.filter((m) => m.estado === ESTADO_MISION_LOGRADA && enLaSemana(m.fecha, lunes)).length;
  return acotar01((cuentan + TAC_PESO_MISION * logradas) / TAC_META_SEMANAL);
}

// Las pruebas medidas, cada una como sus sesiones `{ fecha, valor }` de la más vieja a la más nueva.
// `menosEsMejor` es el sprint (bajar el tiempo es mejorar).
function pruebasDeFisico(progreso) {
  const pruebas = [];

  const intentosSalto = (progreso.saltos ?? []).flatMap((s) => (s.intentos ?? []).map((i) => ({
    sesionId: s.sesionId, fecha: s.fecha, testSalto: s.test, intento: i.intento, tiempoVueloMs: i.tiempoVueloMs,
  })));
  const saltos = sesionesDeSalto(intentosSalto, null).filter((s) => s.mejor).reverse();
  for (const test of new Set(saltos.map((s) => s.testSalto))) {
    pruebas.push({ sesiones: saltos.filter((s) => s.testSalto === test).map((s) => ({ fecha: s.fecha, valor: s.mejor.alturaCm })), menosEsMejor: false });
  }

  const intentosSprint = (progreso.sprints ?? []).flatMap((s) => (s.intentos ?? []).map((i) => ({
    sesionId: s.sesionId, fecha: s.fecha, distanciaM: s.distanciaM, intento: i.intento, tiempoMs: i.tiempoMs,
    parcialMs: i.parcialMs, origen: i.origen,
  })));
  const sprints = sesionesDeSprint(intentosSprint).filter((s) => s.mejor).reverse();
  for (const distancia of new Set(sprints.map((s) => s.distanciaM))) {
    pruebas.push({ sesiones: sprints.filter((s) => s.distanciaM === distancia).map((s) => ({ fecha: s.fecha, valor: s.mejor.tiempoMs })), menosEsMejor: true });
  }

  // Más idas es mejorar; las ausencias (idas null) no son dato.
  const yoyos = sesionesDeYoyo(progreso.yoyos ?? []).filter((s) => s.idas != null).reverse();
  if (yoyos.length) pruebas.push({ sesiones: yoyos.map((s) => ({ fecha: s.fecha, valor: s.idas })), menosEsMejor: false });

  return pruebas;
}

/**
 * FIS, físico: contra sí mismo, nunca contra compañeros. Por cada prueba que midió esa semana (cada test
 * de salto, cada distancia de sprint, el Yo-Yo): la mejora de su mejor valor de la semana contra su
 * primera medición, en %, sobre la meta (12 %), acotada de 0 a 1 (un retroceso no resta). La primera
 * medición vale 0 (no hay contra qué comparar). El esfuerzo es el promedio de las pruebas medidas esa
 * semana; sin ninguna, 0.
 * @param {InsumosDeCarta} insumos
 * @param {string} lunes
 * @returns {number | null}
 */
export function esfuerzoFis(insumos, lunes) {
  const progreso = insumos?.progreso;
  if (!progreso || typeof progreso !== 'object') return null;
  const fracciones = [];
  for (const { sesiones, menosEsMejor } of pruebasDeFisico(progreso)) {
    const deLaSemana = sesiones.filter((s) => enLaSemana(s.fecha, lunes)).map((s) => s.valor);
    if (!deLaSemana.length) continue;
    const primera = sesiones[0].valor;
    if (!(primera > 0)) { fracciones.push(0); continue; }
    const mejor = menosEsMejor ? Math.min(...deLaSemana) : Math.max(...deLaSemana);
    const mejoraPct = ((menosEsMejor ? primera - mejor : mejor - primera) / primera) * 100;
    fracciones.push(acotar01(mejoraPct / FIS_META_MEJORA));
  }
  if (!fracciones.length) return 0;
  return fracciones.reduce((a, b) => a + b, 0) / fracciones.length;
}

/**
 * ACT, actitud: lo que el profe nota y lo que el chico hace solo:
 * `min((3 · reconocimientos + 2 · misiones logradas + 1 si hizo alguna rutina) / 3, 1)`.
 * @param {InsumosDeCarta} insumos
 * @param {string} lunes
 * @returns {number | null}
 */
export function esfuerzoAct(insumos, lunes) {
  const reconocimientos = insumos?.reconocimientos;
  const misiones = insumos?.misiones;
  const practicas = insumos?.practicas;
  if (!esLista(reconocimientos) || !esLista(misiones) || !esLista(practicas)) return null;
  const reconocidos = reconocimientos.filter((r) => enLaSemana(r.fecha, lunes)).length;
  const logradas = misiones.filter((m) => m.estado === ESTADO_MISION_LOGRADA && enLaSemana(m.fecha, lunes)).length;
  const hizoRutina = practicas.some((p) => enLaSemana(p.fecha, lunes));
  return acotar01(
    (ACT_PESO_RECONOCIMIENTO * reconocidos + ACT_PESO_MISION * logradas + (hizoRutina ? ACT_PESO_RUTINA : 0)) / ACT_META_SEMANAL,
  );
}

/**
 * Los seis esfuerzos de una semana. Cada uno es 0–1 o `null` (su fuente no se pudo leer); se calculan por
 * separado: una fuente que falla no tapa a las demás.
 * @param {InsumosDeCarta} insumos
 * @param {string} lunes
 * @returns {Esfuerzos}
 */
export function esfuerzosDeSemana(insumos, lunes) {
  return {
    CON: esfuerzoCon(insumos, lunes),
    TEC: esfuerzoTec(insumos, lunes),
    TIR: esfuerzoTir(insumos, lunes),
    TAC: esfuerzoTac(insumos, lunes),
    FIS: esfuerzoFis(insumos, lunes),
    ACT: esfuerzoAct(insumos, lunes),
  };
}

// --- Experiencia y subida --------------------------------------------------------------------

/** La carta de un chico nuevo: las seis stats en 40 y sin experiencia. @returns {CartaProgresiva} */
export function cartaInicial() {
  return {
    stats: /** @type {StatsNumericas} */ (Object.fromEntries(STATS.map((s) => [s, ESCALA_MIN]))),
    xp: /** @type {StatsNumericas} */ (Object.fromEntries(STATS.map((s) => [s, 0]))),
  };
}

/**
 * Semanas de esfuerzo completo que cuesta subir un punto desde `valor`: `1 + (valor − 40) / 15`.
 * @param {number} valor
 */
export function costoDePunto(valor) {
  return redondearXp(COSTO_BASE + (valor - ESCALA_MIN) / COSTO_PASO);
}

/**
 * Pasa una semana: suma el esfuerzo a la experiencia de cada stat y, si alcanza, sube hasta
 * `TOPE_POR_SEMANA` puntos (la experiencia que sobra queda para las semanas que siguen). Nunca baja.
 * Un esfuerzo `null` o ausente no suma. No toca lo que recibe.
 * @param {CartaProgresiva} carta lo que había al cerrar la semana anterior (`cartaInicial()` la primera vez)
 * @param {Esfuerzos | Partial<Esfuerzos>} esfuerzos
 * @returns {{ stats: StatsNumericas, xp: StatsNumericas, subieron: Stat[] }}
 */
export function avanzarSemana(carta, esfuerzos) {
  const stats = { ...cartaInicial().stats, ...carta?.stats };
  const xp = { ...cartaInicial().xp, ...carta?.xp };
  /** @type {Stat[]} */
  const subieron = [];
  for (const stat of STATS) {
    if (stats[stat] >= ESCALA_MAX) continue;
    const esfuerzo = Number.isFinite(esfuerzos?.[stat]) ? acotar01(/** @type {number} */ (esfuerzos[stat])) : 0;
    xp[stat] = redondearXp(xp[stat] + esfuerzo);
    for (let n = 0; n < TOPE_POR_SEMANA && stats[stat] < ESCALA_MAX && xp[stat] >= costoDePunto(stats[stat]); n++) {
      xp[stat] = redondearXp(xp[stat] - costoDePunto(stats[stat]));
      stats[stat] += 1;
      if (!subieron.includes(stat)) subieron.push(stat);
    }
  }
  return { stats, xp, subieron };
}

// --- Ediciones especiales --------------------------------------------------------------------

/**
 * La edición especial de una semana, según sus logros, o null. Si coinciden varias, gana la más rara
 * (`ORDEN_DE_EDICIONES`). Las stats son las mismas: sólo cambia el marco y la etiqueta.
 * @param {{ racha?: number | null, marcaPersonal?: boolean, volvioDeLesion?: boolean, reconocimientos?: number | null }} [logros]
 *   `racha`: los presentes seguidos vigentes al cerrar la semana.
 * @returns {'destacado' | 'en_llamas' | 'volvio' | 'record' | null}
 */
export function edicionDeSemana(logros) {
  const cumple = {
    destacado: (logros?.reconocimientos ?? 0) >= EDICION_RECONOCIMIENTOS,
    en_llamas: (logros?.racha ?? 0) >= EDICION_RACHA,
    volvio: logros?.volvioDeLesion === true,
    record: logros?.marcaPersonal === true,
  };
  return /** @type {any} */ (ORDEN_DE_EDICIONES.find((e) => cumple[e]) ?? null);
}
