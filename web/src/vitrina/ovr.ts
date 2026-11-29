export type Atributo = 'CON' | 'TEC' | 'TIR' | 'TAC' | 'FIS' | 'ACT';

// El orden es el de la grilla de la carta.
export const ATRIBUTOS: readonly Atributo[] = ['CON', 'TEC', 'TIR', 'TAC', 'FIS', 'ACT'];

// `null` es «no se sabe»: nunca se cuenta como 0 ni se muestra como 0.
export type Atributos = Record<Atributo, number | null>;

export const NOMBRE_DE_ATRIBUTO: Record<Atributo, string> = {
  CON: 'Constancia',
  TEC: 'Técnica',
  TIR: 'Tiro',
  TAC: 'Táctica',
  FIS: 'Físico',
  ACT: 'Actitud',
};

// Los otros tres los carga el propio jugador, así que van sin el sello de «validado».
export const VALIDADOS_POR_EL_PROFE: readonly Atributo[] = ['CON', 'TIR', 'FIS'];

const MINIMO_DE_CONOCIDOS = 4;
// La escala de las stats es la de `src/data/carta.js` (arranca en 40, tope 99): el OVR no puede ser más alto
// que su piso ni más bajo, o una carta recién creada diría 60 con todas las stats en 40.
const OVR_MINIMO = 40;
const OVR_MAXIMO = 99;

// Con pocos datos un promedio engaña: por debajo de 4 atributos conocidos no hay OVR.
export function calcularOvr(atributos: Atributos): number | null {
  const conocidos = ATRIBUTOS.map((a) => atributos[a]).filter((v): v is number => v !== null);
  if (conocidos.length < MINIMO_DE_CONOCIDOS) return null;
  const promedio = conocidos.reduce((suma, v) => suma + v, 0) / conocidos.length;
  return Math.min(OVR_MAXIMO, Math.max(OVR_MINIMO, Math.round(promedio)));
}
