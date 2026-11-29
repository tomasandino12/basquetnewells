// La calidad de la carta (Bronce … Leyenda, con divisiones) sale sólo del OVR: no se guarda aparte, así no
// puede quedar desfasada de los atributos. Los cortes viven en un solo lugar, `src/data/calidad.js`
// (spec 2a, «Calidades con divisiones»); acá sólo se tipan y se nombran para la interfaz.
import { calidadDeOvr, CORTES_DE_CALIDAD, NOMBRE_DE_CALIDAD, nombreDeEscalon, proximoEscalon } from '@datos/calidad.js';

export type Rareza = 'bronce' | 'plata' | 'oro' | 'club' | 'leyenda';
export type Division = 1 | 2 | 3 | null;
export type CalidadConDivision = { calidad: Rareza; division: Division };

export const NOMBRE_DE_RAREZA: Record<Rareza, string> = NOMBRE_DE_CALIDAD;

export { calidadDeOvr, CORTES_DE_CALIDAD, nombreDeEscalon, proximoEscalon };

/**
 * Sólo la calidad, sin la división: lo que usan hoy el acabado de la carta (`data-rareza`) y la tarjeta
 * «Tu carta». La task 4 del plan 2a pasa la carta a `calidadDeOvr` (con división) y esto se va.
 */
export function rarezaDeOvr(ovr: number): Rareza {
  return calidadDeOvr(ovr).calidad;
}
