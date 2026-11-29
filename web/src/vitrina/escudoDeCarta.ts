// La forma de la carta: un escudo de 360 × 514 (63:90, como `CARTA_EN_LIENZO`), con hombros arriba, cintura
// escalonada y punta abajo. Es geometría pura: la usan el recorte de las capas y el bisel.

export const ANCHO_DEL_ESCUDO = 360;
export const ALTO_DEL_ESCUDO = 514;

/** El contorno en coordenadas normalizadas (0–1): es lo que recorta fondo, foto y HUD (`clipPathUnits`). */
export const RECORTE_DEL_ESCUDO =
  'M 0.50000 0.00389 C 0.55000 0.02140, 0.62222 0.03502, 0.70556 0.03502 L 0.75556 0.01946 L 0.88333 0.03113 L 0.96111 0.07004 L 0.99444 0.10895 L 0.99444 0.51362 L 0.96111 0.54475 L 0.96111 0.59533 L 0.98333 0.62257 L 0.98333 0.82101 L 0.92778 0.87938 C 0.82222 0.92607, 0.64444 0.95720, 0.50000 0.99611 C 0.35556 0.95720, 0.17778 0.92607, 0.07222 0.87938 L 0.01667 0.82101 L 0.01667 0.62257 L 0.03889 0.59533 L 0.03889 0.54475 L 0.00556 0.51362 L 0.00556 0.10895 L 0.03889 0.07004 L 0.11667 0.03113 L 0.24444 0.01946 L 0.29444 0.03502 C 0.37778 0.03502, 0.45000 0.02140, 0.50000 0.00389 Z';

// Los tres trazos del doble bisel, de afuera hacia adentro, en el espacio de 360 × 514.
export const BISEL_EXTERIOR =
  'M 180 2 C 198 11, 224 18, 254 18 L 272 10 L 318 16 L 346 36 L 358 56 L 358 264 L 346 280 L 346 306 L 354 320 L 354 422 L 334 452 C 296 476, 232 492, 180 512 C 128 492, 64 476, 26 452 L 6 422 L 6 320 L 14 306 L 14 280 L 2 264 L 2 56 L 14 36 L 42 16 L 88 10 L 106 18 C 136 18, 162 11, 180 2 Z';
export const BISEL_CANAL =
  'M 180 7 C 197 15.5, 223 22.5, 253 22.5 L 270 15 L 315 20.5 L 341.5 39.5 L 353 58 L 353 262.5 L 341 278.5 L 341 307.5 L 349 321.5 L 349 420 L 330 448 C 293 471, 230 487, 180 506.5 C 130 487, 67 471, 30 448 L 11 420 L 11 321.5 L 19 307.5 L 19 278.5 L 7 262.5 L 7 58 L 18.5 39.5 L 45 20.5 L 90 15 L 107 22.5 C 137 22.5, 163 15.5, 180 7 Z';
export const BISEL_INTERIOR =
  'M 180 10 C 197 18.5, 223 25, 253 25 L 269 18 L 313 23.2 L 338.5 41.5 L 349.5 59.5 L 349.5 261 L 337.5 277.5 L 337.5 308.5 L 345.5 322.5 L 345.5 418.5 L 327.5 445.5 C 291 468, 229 483.5, 180 502.5 C 131 483.5, 69 468, 32.5 445.5 L 14.5 418.5 L 14.5 322.5 L 22.5 308.5 L 22.5 277.5 L 10.5 261 L 10.5 59.5 L 21.5 41.5 L 47 23.2 L 91 18 L 107 25 C 137 25, 163 18.5, 180 10 Z';

// Los adornos del bisel: acanaladuras laterales, cheurones de la cintura, y las puntas de arriba y de abajo.
export const ADORNOS_DEL_BISEL: ReadonlyArray<{ d: string; ancho: number; fuerte: boolean; opacidad: number }> = [
  { d: 'M 10.5 76 L 10.5 256', ancho: 2.2, fuerte: true, opacidad: 0.72 },
  { d: 'M 349.5 76 L 349.5 256', ancho: 2.2, fuerte: true, opacidad: 0.72 },
  { d: 'M 16 112 L 16 244', ancho: 1, fuerte: false, opacidad: 0.6 },
  { d: 'M 344 112 L 344 244', ancho: 1, fuerte: false, opacidad: 0.6 },
  { d: 'M 6 266 L 17 280 L 17 306 L 9 319', ancho: 2.6, fuerte: true, opacidad: 1 },
  { d: 'M 354 266 L 343 280 L 343 306 L 351 319', ancho: 2.6, fuerte: true, opacidad: 1 },
  { d: 'M 156 12 L 180 3 L 204 12', ancho: 2.5, fuerte: true, opacidad: 1 },
  { d: 'M 148 495 L 180 509 L 212 495', ancho: 2.4, fuerte: true, opacidad: 1 },
];

/**
 * Las marcas de la división (I, II, III) sobre el bisel de abajo: un rombo por escalón, centrado sobre la
 * punta. Devuelve los puntos de cada rombo; sin división (Club, Leyenda, sin medir) no hay marcas.
 */
export function marcasDeDivision(division: 1 | 2 | 3 | null): string[] {
  if (!division) return [];
  const centroY = 479;
  const paso = 17;
  return Array.from({ length: division }, (_, i) => {
    const x = 180 + (i - (division - 1) / 2) * paso;
    return `${x},${centroY - 6} ${x + 5},${centroY} ${x},${centroY + 6} ${x - 5},${centroY}`;
  });
}
