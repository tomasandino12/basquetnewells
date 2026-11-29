// La libreta de puntos de la Vitrina (fase 2a). Lógica pura, sin red, sin DOM y sin reloj. Spec:
// docs/superpowers/specs/2026-11-29-vitrina-fase-2a-design.md, «Puntos: libreta escrita sólo por la base».
//
// Los puntos los acredita la base al cerrar la práctica (cerrar_practica, migración 0073): nadie se suma
// puntos desde el navegador. Esto es el espejo: los valores, los motivos, la racha y los márgenes de una
// marca personal. tests/contratoPuntos.test.js compara cada constante con la migración, y
// tests/verificarPuntos.sql prueba la cuenta de SQL con los mismos casos que tests/puntos.test.js.

import { compararPorcentajes, porcentaje } from './estadisticas.js';

/** Lo que vale cada motivo. La 2b sumará los gastos como filas negativas, con su propio motivo. */
export const PUNTOS_POR_MOTIVO = Object.freeze({
  presente: 5,
  racha: 15,
  reconocimiento: 10,
  marca_personal: 15,
  volvio_de_lesion: 20,
});

/** Los motivos, en el orden del check de `movimiento_puntos.motivo`. */
export const MOTIVOS = Object.freeze(Object.keys(PUNTOS_POR_MOTIVO));

/** Cada cuántos presentes seguidos hay puntos de racha (5, 10, 15…). */
export const RACHA_CADA = 5;

/** Cuántos días hacia atrás mira el cierre (los días sin cerrar, las marcas y la vuelta de lesión). */
export const DIAS_HACIA_ATRAS = 7;

/**
 * Lo que una medición tiene que superar a la mejor anterior para ser marca personal: más que el error de
 * medir. Valores propuestos en la spec. El tiro no tiene un número fijo: tiene que ser concluyente con
 * `compararPorcentajes` (el margen depende de cuántos tiros hubo en cada batería).
 */
export const MARGEN_DE_MARCA = Object.freeze({
  /** cm de altura (h = g·tv²/8): +2 cm o más. */
  salto: 2,
  /** ms de tiempo total, en la misma distancia: 0,1 s más rápido o más. */
  sprint: 100,
  /** idas: una más o más. */
  yoyo: 1,
});

/** Las pruebas que pueden dar una marca personal (los `tipo` de `sesion_medicion`). */
export const PRUEBAS_CON_MARCA = Object.freeze(['tiro', 'salto', 'sprint', 'yoyo']);

/**
 * Los errores con código de cerrar_practica (P0001), para que la pantalla los traduzca. SIN_PERMISO: no es
 * del cuerpo técnico del plantel. FECHA_INVALIDA: sin fecha. FECHA_FUERA_DE_PLAZO: no es hoy ni ayer (hora
 * de Argentina). SIN_ASISTENCIA: ese día no se tomó asistencia. Los de guardar_reconocimientos
 * (FILAS_INVALIDAS, JUGADOR_FUERA_DEL_PLANTEL) también pueden llegar.
 */
export const ERRORES_DE_CIERRE = Object.freeze(['SIN_PERMISO', 'FECHA_INVALIDA', 'FECHA_FUERA_DE_PLAZO', 'SIN_ASISTENCIA']);

/**
 * Los días en que una racha llegó a un múltiplo de RACHA_CADA: `[{ fecha, racha }]`, en orden. Misma regla
 * que la fase 1 (`asistenciaSeguida`): `vino` null (no se tomó, o pausa por lesión) no suma ni corta; un
 * ausente o una justificada (`false`) corta.
 * @param {{ fecha: string, vino: boolean | null }[]} dias
 * @returns {{ fecha: string, racha: number }[]}
 */
export function rachasCumplidas(dias) {
  const ordenados = [...(dias ?? [])].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  const cumplidas = [];
  let racha = 0;
  for (const d of ordenados) {
    if (d.vino == null) continue;
    if (!d.vino) {
      racha = 0;
      continue;
    }
    racha++;
    if (racha % RACHA_CADA === 0) cumplidas.push({ fecha: d.fecha, racha });
  }
  return cumplidas;
}

/**
 * La mejor batería de tiro de una lista: la de mayor porcentaje; si empatan, la de más intentos (la que
 * mejor se conoce). La base usa el mismo desempate.
 */
function mejorBateria(baterias) {
  let mejor = null;
  for (const b of baterias) {
    const p = porcentaje(b?.anotados, b?.intentos);
    if (!p) continue;
    if (!mejor || p.pct > mejor.pct || (p.pct === mejor.pct && p.intentos > mejor.intentos)) mejor = p;
  }
  return mejor;
}

/**
 * Si `actual` es marca personal contra `anteriores` (las mediciones del chico de antes, de la misma prueba:
 * el mismo test de salto, la misma distancia de sprint). Sin anteriores no hay marca: la primera medición
 * no tiene contra qué compararse.
 *   * tiro: `{ anotados, intentos }` de la batería; tiene que superar a la mejor anterior y la diferencia
 *     ser concluyente (`compararPorcentajes`).
 *   * salto: altura en cm; +MARGEN_DE_MARCA.salto o más sobre la más alta.
 *   * sprint: tiempo en ms; MARGEN_DE_MARCA.sprint o más por debajo del más rápido.
 *   * yoyo: idas; MARGEN_DE_MARCA.yoyo o más sobre las más.
 * Un valor que falta (null) nunca es marca, ni cuenta como anterior.
 * @param {'tiro' | 'salto' | 'sprint' | 'yoyo'} prueba
 */
export function esMarcaPersonal(prueba, actual, anteriores) {
  if (actual == null) return false;
  const previas = (anteriores ?? []).filter((v) => v != null);
  if (prueba === 'tiro') {
    const hoy = porcentaje(actual.anotados, actual.intentos);
    const mejor = mejorBateria(previas);
    if (!hoy || !mejor) return false;
    const c = compararPorcentajes(hoy, mejor);
    return c.pp > 0 && c.concluyente;
  }
  if (!previas.length) return false;
  if (prueba === 'salto') return actual - Math.max(...previas) >= MARGEN_DE_MARCA.salto;
  if (prueba === 'sprint') return Math.min(...previas) - actual >= MARGEN_DE_MARCA.sprint;
  if (prueba === 'yoyo') return actual - Math.max(...previas) >= MARGEN_DE_MARCA.yoyo;
  throw new Error(`prueba desconocida: ${prueba}`);
}
