const GENERO: Record<string, string> = { masculino: 'MASC', femenino: 'FEM', mixto: 'MIX' };

// La carta tiene un renglón angosto para esto: «Sub-21 Masculino» no entra y no
// queremos «…», así que las categorías se abrevian y lo demás sólo se pasa a mayúsculas.
export function categoriaCompacta(texto: string): string {
  const limpio = texto.trim().replace(/\s+/g, ' ');
  const m = /^sub[\s-]?(\d{1,2})(?:\s+(\S+))?$/i.exec(limpio);
  if (!m) return limpio.toUpperCase();
  const base = `U${m[1]}`;
  if (!m[2]) return base;
  return `${base} ${GENERO[m[2].toLowerCase()] ?? m[2].toUpperCase()}`;
}
