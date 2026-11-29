// La última carta que vio ESTE celular, sólo para decidir si hay que animar «Se actualizó tu carta». No es un
// dato del jugador ni se manda a ningún lado: la carta de verdad la guarda la base (`carta_semana`, 0072). Si el
// navegador no deja guardar (ventana privada, datos bloqueados), la pantalla anda igual: sin nada que comparar
// no anima. Se guarda por jugador, no por celular: dos hermanos pueden compartir el mismo aparato.
import { ATRIBUTOS, NOMBRE_DE_ATRIBUTO, calcularOvr, type Atributo } from './ovr';
import { calidadDeOvr, nombreDeEscalon } from './rareza';

export type StatsVistas = Record<Atributo, number>;

export interface UltimaCartaVista {
  lunes: string | null;
  stats: StatsVistas;
}

export const claveDeUltimaCarta = (jugadorId: string) => `semillero.vitrina.ultimaCarta.${jugadorId}`;

const esStat = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Lo guardado, o null si no hay nada, no se puede leer o no tiene la forma esperada (se ignora, no se arregla). */
export function leerUltimaCartaVista(jugadorId: string): UltimaCartaVista | null {
  try {
    const crudo = localStorage.getItem(claveDeUltimaCarta(jugadorId));
    if (!crudo) return null;
    const dato = JSON.parse(crudo) as { lunes?: unknown; stats?: Record<string, unknown> } | null;
    if (!dato?.stats || !ATRIBUTOS.every((a) => esStat(dato.stats?.[a]))) return null;
    const stats = Object.fromEntries(ATRIBUTOS.map((a) => [a, dato.stats![a] as number])) as StatsVistas;
    return { lunes: typeof dato.lunes === 'string' ? dato.lunes : null, stats };
  } catch {
    return null;
  }
}

export function guardarUltimaCartaVista(jugadorId: string, carta: { lunes: string | null; stats: StatsVistas }): void {
  try {
    localStorage.setItem(claveDeUltimaCarta(jugadorId), JSON.stringify({ lunes: carta.lunes, stats: carta.stats }));
  } catch {
    // Sin dónde guardar, la próxima vez no hay con qué comparar y no se anima: no pasa nada más.
  }
}

export interface CambiosDeCarta {
  /** Las stats que subieron desde la última vista, en el orden de la carta, con cuánto subió cada una. */
  subieron: { stat: Atributo; cuanto: number }[];
  /** Cómo se veía cada stat en la última vista: el punto de partida de la animación. */
  desde: StatsVistas;
  /** El nombre del escalón nuevo («Plata II») si cambió de calidad o de división; null si no. */
  nuevoEscalon: string | null;
}

/**
 * Qué cambió entre la última carta vista y la de hoy, o null si no cambió nada (o no hay con qué comparar:
 * la primera vez que se abre en este celular no se anima nada, no se inventa un «subiste»). La carta nunca
 * baja, así que una stat que no subió no cuenta.
 */
export function cambiosDeCarta(vista: UltimaCartaVista | null, actual: { stats: StatsVistas }): CambiosDeCarta | null {
  if (!vista) return null;
  const subieron = ATRIBUTOS.map((stat) => ({ stat, cuanto: actual.stats[stat] - vista.stats[stat] })).filter((s) => s.cuanto > 0);
  if (subieron.length === 0) return null;
  const antes = calcularOvr(vista.stats);
  const ahora = calcularOvr(actual.stats);
  const escalonAntes = antes === null ? null : nombreDeEscalon(calidadDeOvr(antes));
  const escalonAhora = ahora === null ? null : nombreDeEscalon(calidadDeOvr(ahora));
  return { subieron, desde: vista.stats, nuevoEscalon: escalonAhora !== null && escalonAhora !== escalonAntes ? escalonAhora : null };
}

/** «Constancia +1, Tiro +2»: lo mismo que se anima, dicho con palabras (y lo único que se ve con «reducir movimiento»). */
export function resumenDeCambios(cambios: CambiosDeCarta): string {
  return cambios.subieron.map((s) => `${NOMBRE_DE_ATRIBUTO[s.stat]} +${s.cuanto}`).join(', ');
}
