// De la confianza de «fondo» que da el segmentador a la transparencia de cada punto de la foto. Lógica pura, sin
// canvas y sin MediaPipe: se prueba sola. Decisión: docs/decisiones/recorte-de-foto.md («Curva de umbral»).

/** Debajo de esto el punto se considera fondo del todo (transparente); arriba de UMBRAL_ALTO, persona del todo. */
export const UMBRAL_BAJO = 0.3;
export const UMBRAL_ALTO = 0.7;

/**
 * Menos que esta proporción de puntos de persona y se da el recorte por fallido: casi seguro no hay nadie en la
 * foto (o el modelo no la encontró) y recortar dejaría una carta casi vacía. Con una foto de cerca (la cara
 * ocupa todo) la proporción es alta: no hay tope de arriba.
 */
export const PROPORCION_MINIMA_DE_PERSONA = 0.03;

/** Curva suave de 0 a 1 entre `desde` y `hasta` (0 antes de `desde`, 1 después de `hasta`). */
export function suavizar(x: number, desde = UMBRAL_BAJO, hasta = UMBRAL_ALTO): number {
  const t = Math.min(Math.max((x - desde) / (hasta - desde), 0), 1);
  return t * t * (3 - 2 * t);
}

/**
 * La transparencia (0 a 255) de cada punto a partir de la confianza de fondo (0 a 1). El modelo multiclase deja una
 * neblina de fondo de 0,1 a 0,2 donde sí hay persona: la curva la limpia sin comerse el pelo ni los bordes.
 */
export function alfaDeLaMascara(confianzaDeFondo: ArrayLike<number>): Uint8ClampedArray {
  const alfa = new Uint8ClampedArray(confianzaDeFondo.length);
  for (let i = 0; i < confianzaDeFondo.length; i++) alfa[i] = Math.round(suavizar(1 - confianzaDeFondo[i]) * 255);
  return alfa;
}

/** Qué parte de la foto quedó como persona (puntos con más de la mitad de opacidad), de 0 a 1. */
export function proporcionDePersona(alfa: ArrayLike<number>): number {
  if (alfa.length === 0) return 0;
  let persona = 0;
  for (let i = 0; i < alfa.length; i++) if (alfa[i] > 127) persona++;
  return persona / alfa.length;
}
