export const TOPE_DIARIO = 60;

export type Billetera = { saldo: number; ganadosHoy: number; x2: boolean };

// Con la ficha x2 cada punto vale doble y el tope del día también: si no, la ficha
// sólo serviría para llegar antes al mismo techo.
export function ganar(b: Billetera, puntos: number): Billetera {
  if (puntos <= 0) return b;
  const factor = b.x2 ? 2 : 1;
  const tope = TOPE_DIARIO * factor;
  const entran = Math.min(puntos * factor, Math.max(0, tope - b.ganadosHoy));
  return { ...b, saldo: b.saldo + entran, ganadosHoy: b.ganadosHoy + entran };
}

// Gastar no devuelve cupo: el tope cuenta lo ganado en el día, no lo que queda en la billetera.
export function comprar(b: Billetera, costo: number): Billetera | null {
  if (costo > b.saldo) return null;
  return { ...b, saldo: b.saldo - costo };
}
