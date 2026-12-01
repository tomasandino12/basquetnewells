// Los reflectores del escenario de «Tu Carrera»: de qué color es la luz según la calidad de la carta y cuántos
// haces lleva según la división. Es sólo presentación: lee la calidad que ya calculó `rareza.ts`, no la cambia.
import type { Division, Rareza } from './rareza';

export type Reflectores = {
  /** El color principal de los haces. */
  color: string;
  /** Un segundo color (el dorado de la Élite): si hay, el segundo haz va en él. */
  colorSecundario: string | null;
  /** 1 haz suave, o 2 cruzados. */
  haces: 1 | 2;
  /** Fuerza de la luz, de 0 a 1 (la CSS la multiplica por el tema: más en oscuro). */
  intensidad: number;
  /** Halo detrás de la carta (división III). */
  halo: boolean;
  /** El halo respira muy sutil (división III; con movimiento reducido no se anima). */
  pulso: boolean;
};

const COLOR_DE_TIER: Record<'bronce' | 'plata' | 'oro' | 'elite', string> = {
  bronce: '#CD7F32',
  plata: '#B4C4D8', // plata azulada: el gris puro se pierde contra el fondo
  oro: '#FFD700',
  elite: '#E30613',
};
const DORADO = '#FFD700';

/** La división manda: I = un haz suave, II = dos cruzados con más fuerza, III = dos intensos con halo y pulso. */
export function reflectoresDeEscalon(calidad: Rareza, division: Division): Reflectores {
  // Edición Club y Leyenda no tienen divisiones: son la Élite, siempre al máximo.
  const elite = calidad === 'club' || calidad === 'leyenda';
  const nivel = elite ? 3 : (division ?? 1);
  const color = elite ? COLOR_DE_TIER.elite : COLOR_DE_TIER[calidad as 'bronce' | 'plata' | 'oro'];
  return {
    color,
    colorSecundario: elite ? DORADO : null,
    haces: nivel === 1 ? 1 : 2,
    intensidad: nivel === 1 ? 0.45 : nivel === 2 ? 0.7 : 1,
    halo: nivel === 3,
    pulso: nivel === 3,
  };
}
