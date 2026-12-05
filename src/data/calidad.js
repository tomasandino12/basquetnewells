// La calidad de la carta (Bronce … Leyenda, con divisiones) sale sólo del OVR: no se guarda aparte, así
// no puede quedar desfasada de las stats. Es el único lugar con los cortes. Vive separada de `carta.js`
// para que quien sólo necesita la calidad (la tarjeta «Tu carta» de Inicio) no arrastre las fórmulas de
// las stats. `carta.js` la reexporta. Lógica pura, sin red ni DOM.
// Spec: docs/superpowers/specs/2026-11-29-vitrina-fase-2a-design.md, tabla «Calidades con divisiones».

/** @typedef {'bronce' | 'plata' | 'oro' | 'club' | 'leyenda'} Calidad */
/** @typedef {{ calidad: Calidad, division: 1 | 2 | 3 | null }} CalidadConDivision */

/** Cada escalón empieza en `desde` de OVR. Club y Leyenda no tienen divisiones (`division: null`). */
export const CORTES_DE_CALIDAD = Object.freeze([
  { calidad: 'bronce', division: 1, desde: 40 },
  { calidad: 'bronce', division: 2, desde: 45 },
  { calidad: 'bronce', division: 3, desde: 50 },
  { calidad: 'plata', division: 1, desde: 55 },
  { calidad: 'plata', division: 2, desde: 59 },
  { calidad: 'plata', division: 3, desde: 63 },
  { calidad: 'oro', division: 1, desde: 67 },
  { calidad: 'oro', division: 2, desde: 71 },
  { calidad: 'oro', division: 3, desde: 75 },
  { calidad: 'club', division: null, desde: 80 },
  { calidad: 'leyenda', division: null, desde: 90 },
]);

/** @type {Record<Calidad, string>} */
export const NOMBRE_DE_CALIDAD = Object.freeze({
  bronce: 'Bronce',
  plata: 'Plata',
  oro: 'Oro',
  // El slug sigue siendo `club` (vive en SQL desde 0072 y en las cartas guardadas): sólo cambia el texto.
  club: 'Rojinegro',
  leyenda: 'Leyenda',
});

const ROMANOS = { 1: 'I', 2: 'II', 3: 'III' };

/**
 * «Plata II», «Rojinegro».
 * @param {CalidadConDivision} escalon
 */
export function nombreDeEscalon({ calidad, division }) {
  return division ? `${NOMBRE_DE_CALIDAD[calidad]} ${ROMANOS[division]}` : NOMBRE_DE_CALIDAD[calidad];
}

/**
 * La calidad y la división de un OVR. Por debajo del primer corte (no debería pasar: la escala arranca
 * en 40) queda Bronce I.
 * @param {number} ovr
 * @returns {CalidadConDivision}
 */
export function calidadDeOvr(ovr) {
  let actual = CORTES_DE_CALIDAD[0];
  for (const corte of CORTES_DE_CALIDAD) if (ovr >= corte.desde) actual = corte;
  return { calidad: /** @type {Calidad} */ (actual.calidad), division: /** @type {1 | 2 | 3 | null} */ (actual.division) };
}

/**
 * El próximo escalón y cuántos puntos de OVR faltan para llegar. Null si ya está en el último (Leyenda).
 * @param {number} ovr
 * @returns {{ nombre: string, faltan: number } | null}
 */
export function proximoEscalon(ovr) {
  const siguiente = CORTES_DE_CALIDAD.find((c) => c.desde > ovr);
  if (!siguiente) return null;
  return {
    nombre: nombreDeEscalon({ calidad: /** @type {Calidad} */ (siguiente.calidad), division: /** @type {1 | 2 | 3 | null} */ (siguiente.division) }),
    faltan: Math.ceil(siguiente.desde - ovr),
  };
}
