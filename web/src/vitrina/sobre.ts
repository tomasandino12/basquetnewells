export type RarezaDePremio = 'comun' | 'raro' | 'epico';

export const PROBABILIDAD: Record<RarezaDePremio, number> = { comun: 0.7, raro: 0.25, epico: 0.05 };

// De la más alta a la más baja: es el orden en que se "baja" si no hay premios de la sorteada.
const DE_MAYOR_A_MENOR: readonly RarezaDePremio[] = ['epico', 'raro', 'comun'];

// `rng` devuelve un número en [0, 1): se inyecta para poder probar cada corte.
export function sortearRareza(rng: () => number): RarezaDePremio {
  const n = rng();
  if (n < PROBABILIDAD.comun) return 'comun';
  if (n < PROBABILIDAD.comun + PROBABILIDAD.raro) return 'raro';
  return 'epico';
}

export function abrirSobre<T extends { rareza: RarezaDePremio }>(premios: T[], rng: () => number): T {
  if (premios.length === 0) throw new Error('No hay premios para sortear');
  const sorteada = sortearRareza(rng);
  const desde = DE_MAYOR_A_MENOR.indexOf(sorteada);
  // Primero hacia abajo (lo previsto); sólo si no queda nada, hacia arriba, para no dejar el sobre vacío.
  const orden = [...DE_MAYOR_A_MENOR.slice(desde), ...DE_MAYOR_A_MENOR.slice(0, desde).reverse()];
  for (const rareza of orden) {
    const candidatos = premios.filter((p) => p.rareza === rareza);
    if (candidatos.length > 0) {
      return candidatos[Math.min(candidatos.length - 1, Math.floor(rng() * candidatos.length))];
    }
  }
  throw new Error('No hay premios para sortear');
}
