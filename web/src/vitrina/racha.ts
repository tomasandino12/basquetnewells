export const RACHA_EN_FUEGO = 3;

export type EstadoDeRacha = { seguidos: number; enFuego: boolean; protegida: boolean };

// El escudo y el fuego son independientes: el escudo avisa que una falta no corta la racha,
// el fuego sólo depende de cuántos entrenamientos seguidos lleva.
export function estadoDeRacha(seguidos: number, escudo: boolean): EstadoDeRacha {
  return { seguidos, enFuego: seguidos >= RACHA_EN_FUEGO, protegida: escudo };
}
