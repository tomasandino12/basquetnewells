import { ATRIBUTOS, type Atributos } from './ovr';

// Suman 0: el promedio (el OVR) queda justo en el elegido. Debajo de 45 van planos, para no caer bajo el piso de 40.
const DESVIOS = [3, -2, 2, -3, 1, -1];

/** Unos atributos inventados cuyo OVR es `ovr`: para las pruebas de la subida (sandbox y cuenta de prueba), nunca datos reales. */
export function atributosDeOvr(ovr: number): Atributos {
  return Object.fromEntries(ATRIBUTOS.map((a, i) => [a, Math.min(99, ovr + (ovr >= 45 ? DESVIOS[i]! : 0))])) as Atributos;
}
