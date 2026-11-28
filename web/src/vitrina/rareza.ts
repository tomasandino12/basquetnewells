// La rareza de la carta sale sólo del OVR: no se guarda aparte, así no puede quedar
// desfasada de los atributos.
export type Rareza = 'bronce' | 'plata' | 'oro' | 'club' | 'leyenda';

export const NOMBRE_DE_RAREZA: Record<Rareza, string> = {
  bronce: 'Bronce',
  plata: 'Plata',
  oro: 'Oro',
  club: 'Edición Club',
  leyenda: 'Leyenda',
};

export function rarezaDeOvr(ovr: number): Rareza {
  if (ovr >= 91) return 'leyenda';
  if (ovr >= 85) return 'club';
  if (ovr >= 78) return 'oro';
  if (ovr >= 70) return 'plata';
  return 'bronce';
}
