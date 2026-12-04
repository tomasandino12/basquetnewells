// La cuenta de la ruleta semanal (SPEC §4): pura, sin DOM. El premio lo decide la base (`girar_ruleta`, 0077); acá
// sólo se calcula a qué ángulo tiene que llegar la rueda para que la aguja quede en el gajo que dijo.
//
// Convención: la aguja está arriba (0°), los gajos van en sentido horario desde ahí (el gajo 0 ocupa de 0° a 45° con
// 8 gajos) y la rueda gira en sentido horario, como `rotate()` de CSS.

/** El centro de un gajo, en grados desde arriba y en sentido horario, sobre la rueda quieta. */
export function centroDelGajo(gajo: number, total: number): number {
  return (gajo + 0.5) * (360 / total);
}

/**
 * Cuánto girar la rueda (en grados, sentido horario, desde 0) para que la aguja quede en el **centro** de `gajo`
 * después de `vueltas` vueltas enteras. Siempre cae en el centro: frenar al borde de un gajo es el «casi» de las
 * tragamonedas, y acá el resultado ya está decidido. Con 0 vueltas es la posición quieta del resultado (ya girada o
 * movimiento reducido).
 */
export function anguloFinal(gajo: number, total: number, vueltas: number): number {
  if (!Number.isInteger(total) || total < 1) throw new RangeError(`Total de gajos inválido: ${total}`);
  if (!Number.isInteger(gajo) || gajo < 0 || gajo >= total) throw new RangeError(`Gajo fuera de la ruleta: ${gajo}`);
  if (!Number.isInteger(vueltas) || vueltas < 0) throw new RangeError(`Vueltas inválidas: ${vueltas}`);
  // Llevar el centro del gajo hasta 0°: girar lo que le falta para completar la vuelta.
  const resto = (360 - centroDelGajo(gajo, total)) % 360;
  return vueltas * 360 + resto;
}
