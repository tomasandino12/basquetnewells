/**
 * Méritos de la carta: hazañas que se ven como una capa encima del material, sin importar la calidad.
 * Funciones puras: sin red, sin DOM. Se calculan en el cliente porque son sólo visuales y no dan nada
 * canjeable; si algún día dan puntos o premios, pasan a SQL (gamificación visual, SPEC §2).
 */
import { esMuestraChica } from './estadisticas.js';

/** Cuántas sesiones seguidas arriba del promedio propio hacen falta para que la mano esté caliente. */
export const SESIONES_DE_MANO_CALIENTE = 4;

/** Sesiones que sirven antes de una para que su promedio propio quiera decir algo. */
export const PREVIAS_PARA_PROMEDIO = 3;

/**
 * Las sesiones de tiro que sirven, de la más vieja a la más nueva. `mi_progreso` trae una fila por posición
 * (`sesionId`, `fecha`, `anotados`, `intentos`): se suman por sesión, como en `esfuerzoTir` de carta.js. Una
 * posición sin anotados o sin intentos no suma (null es «no se sabe», no 0), y una sesión de muestra chica no
 * sirve: un 80 % que sale de 4 de 5 no es una racha, es ruido.
 */
function sesionesQueSirven(filas) {
  const porSesion = new Map();
  for (const f of filas) {
    if (!porSesion.has(f.sesionId)) porSesion.set(f.sesionId, { fecha: f.fecha, anotados: 0, intentos: 0 });
    if (f.anotados == null || f.intentos == null) continue;
    const s = porSesion.get(f.sesionId);
    s.anotados += f.anotados;
    s.intentos += f.intentos;
  }
  // `sort` es estable: dos sesiones del mismo día quedan en el orden en que llegaron.
  return [...porSesion.values()]
    .filter((s) => !esMuestraChica(s.intentos))
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
}

/**
 * «Mano Caliente»: las últimas 4 sesiones de tiro que sirven superan, cada una, el % propio acumulado de las que
 * sirvieron antes que ella. Se compara sólo con el propio chico, nunca con el plantel. Una sesión necesita al
 * menos 3 previas para tener contra qué compararse: sin promedio, no suma a la racha.
 *
 * `sesiones` es la racha actual (las últimas seguidas que superaron su promedio), para poder decir «4 seguidas».
 * Las filas son `tiro` de `obtenerMiProgreso()`, tal cual: `{ sesionId, fecha, anotados, intentos }` por posición
 * (la interfaz las tipa como `unknown[]`, por eso el parámetro no promete más).
 * @param {unknown[] | null | undefined} filasDeTiro
 * @returns {{ activa: boolean, sesiones: number }}
 */
export function manoCaliente(filasDeTiro) {
  if (!Array.isArray(filasDeTiro)) return { activa: false, sesiones: 0 };
  const sesiones = sesionesQueSirven(filasDeTiro);

  const supero = [];
  let anotadosPrevios = 0;
  let intentosPrevios = 0;
  sesiones.forEach((s, i) => {
    // anotados / intentos > anotadosPrevios / intentosPrevios, en cruz: sin redondeos de coma flotante.
    supero.push(i >= PREVIAS_PARA_PROMEDIO && s.anotados * intentosPrevios > anotadosPrevios * s.intentos);
    anotadosPrevios += s.anotados;
    intentosPrevios += s.intentos;
  });

  let racha = 0;
  for (let i = supero.length - 1; i >= 0 && supero[i]; i--) racha++;
  return { activa: racha >= SESIONES_DE_MANO_CALIENTE, sesiones: racha };
}
