// Todo en % del lienzo (0–100), así el resultado no depende del ancho de la pantalla.
export type Rect = { x: number; y: number; ancho: number; alto: number };

// Estricto: dos rectángulos que sólo se tocan en el borde no chocan, así un sticker puede
// quedar pegado a la carta sin que se lo rechace.
export function seChocan(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto;
}

export function acotar(r: Rect): Rect {
  const ancho = Math.min(r.ancho, 100);
  const alto = Math.min(r.alto, 100);
  return {
    x: Math.min(Math.max(r.x, 0), 100 - ancho),
    y: Math.min(Math.max(r.y, 0), 100 - alto),
    ancho,
    alto,
  };
}

// Acota primero y chequea después: un sticker que se soltó medio afuera puede, ya adentro,
// caer sobre una zona protegida.
export function soltar(nueva: Rect, anterior: Rect, protegidas: Rect[]): Rect {
  const dentro = acotar(nueva);
  return protegidas.some((z) => seChocan(dentro, z)) ? anterior : dentro;
}

// Paso de la búsqueda, en %: un lugar libre más fino que esto no se nota en pantalla y sale más caro.
const PASO_DE_BUSQUEDA = 2;

/**
 * El primer lugar donde entra un rectángulo de `ancho` × `alto` sin pisar nada de `ocupadas`, recorriendo
 * el lienzo por filas desde arriba a la izquierda. `null` si ya no queda ninguno.
 */
export function primerLugarLibre(ancho: number, alto: number, ocupadas: Rect[]): Rect | null {
  for (let y = 0; y <= 100 - alto; y += PASO_DE_BUSQUEDA) {
    for (let x = 0; x <= 100 - ancho; x += PASO_DE_BUSQUEDA) {
      const candidato = { x, y, ancho, alto };
      if (!ocupadas.some((o) => seChocan(candidato, o))) return candidato;
    }
  }
  return null;
}
