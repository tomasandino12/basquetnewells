import { calidadDeOvr, proximoEscalon, type Rareza } from './rareza';

// Los colores del metal de cada calidad (decorado, como los metales de vitrina.css). Rojinegro usa el rojo del club
// leído de la página: otro club, otro rojo. Tonos medios: se ven sobre la hoja crema y la oscura. Los usan el
// confetti y el halo de la escena de evolución.
export const CONFETI: Record<Rareza, string[]> = {
  bronce: ['#C9824A', '#9A5A2C', '#E0A36B'],
  plata: ['#A9B1BA', '#7D8690', '#4E565F'],
  oro: ['#D9A521', '#B07A0B', '#F2C14E'],
  club: ['club', '#F2C14E', '#111111'],
  leyenda: ['#C9B8FF', '#F2C14E', '#111111'],
};

export const coloresDeConfeti = (calidad: Rareza): string[] => {
  const club = getComputedStyle(document.documentElement).getPropertyValue('--club').trim() || '#E30613';
  return CONFETI[calidad].map((c) => (c === 'club' ? club : c));
};

/** El color principal de la calidad, para el halo de la carta. */
export const colorDeCalidad = (calidad: Rareza): string => coloresDeConfeti(calidad)[0];

// Qué se le dice a quien acaba de subir, según la calidad que alcanzó: se festeja el esfuerzo, no el número.
const FELICITACION: Record<Rareza, string> = {
  bronce: 'Cada entrenamiento suma, y esto recién empieza.',
  plata: 'Se nota el trabajo de todas las semanas.',
  oro: 'Esto es constancia pura: tu esfuerzo ya se ve en la cancha.',
  club: 'Ya jugás con los colores del club. Lo ganaste entrenando.',
  leyenda: 'Llegaste a lo más alto. Pocos entrenan como vos: tu carta es de Leyenda.',
};

/** El mensaje de la escena de evolución: felicita y, si hay, nombra el próximo objetivo («Te faltan 4 de OVR para Oro III»). */
export function mensajeDeSubida(ovr: number): string {
  const { calidad } = calidadDeOvr(ovr);
  const proximo = proximoEscalon(ovr);
  if (!proximo) return FELICITACION[calidad];
  return `${FELICITACION[calidad]} Te faltan ${proximo.faltan} de OVR para ${proximo.nombre}.`;
}
