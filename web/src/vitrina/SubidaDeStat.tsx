import { useEffect, useState, type CSSProperties } from 'react';
import type { CartaDelJugador } from '../datos/repositorio';
import type { Atributos } from './ovr';
import { cambiosDeCarta, guardarUltimaCartaVista, leerUltimaCartaVista, type CambiosDeCarta } from './ultimaCartaVista';

/**
 * Cuánto dura el «+1» de cada stat. Es el único lugar con la cifra: el CSS la lee de `--dur-subida` (la pone el
 * componente) y la secuencia espera lo mismo antes de pasar a la stat que sigue. Es más lenta que las `--dur-*`
 * de DESIGN.md a propósito: «sube despacio» es lo que hace que se sienta crecer.
 */
export const MS_POR_SUBIDA = 1100;

/**
 * El «+1» verde que sube sobre el número de una stat. Decorativo (`aria-hidden`): lo que se anuncia es el aviso
 * «Se actualizó tu carta». Sólo anima `transform` y `opacity`, una sola pasada y queda quieto.
 */
export function SubidaDeStat({ cuanto, ms = MS_POR_SUBIDA }: { cuanto: number; ms?: number }) {
  return (
    <span aria-hidden data-subida className="pointer-events-none absolute inset-x-0 top-0 flex justify-center">
      <span className="vt-mas-uno" style={{ '--dur-subida': `${ms}ms` } as CSSProperties}>+{cuanto}</span>
    </span>
  );
}

type Mirada = { cambios: CambiosDeCarta | null };

/**
 * Lo que la Vitrina muestra mientras anima la carta: qué números se ven y qué stat está subiendo ahora.
 *
 * - Mira **una sola vez** (cuando ya se sabe quién es el jugador y llegó la carta) qué cambió desde la última
 *   carta que vio este celular, y guarda la de hoy para la próxima. Si cambió, las stats que subieron se ven con
 *   su número viejo y suben **de a una**, en el orden de la carta: aparece el +1, y al terminar el número cambia.
 * - Con `reducido` (movimiento reducido) o con escalón nuevo (lo festeja el sobre) no hay secuencia: se ven los números nuevos de entrada, y el aviso en
 *   texto lo da quien llama con `cambios`.
 * - Sin jugador (ficha que no cargó) no hay con qué comparar ni dónde guardar: se ve la carta tal cual.
 */
export function useSubidasDeLaCarta({
  jugadorId,
  listo,
  actual,
  reducido,
  ms = MS_POR_SUBIDA,
}: {
  jugadorId: string | null;
  /** La ficha ya terminó de cargar (con o sin jugador): antes de eso no se sabe con qué clave comparar. */
  listo: boolean;
  actual: CartaDelJugador | null;
  reducido: boolean;
  ms?: number;
}): { mostradas: Atributos | null; subiendo: { stat: keyof Atributos; cuanto: number } | null; cambios: CambiosDeCarta | null } {
  const [mirada, setMirada] = useState<Mirada | null>(null);
  const [paso, setPaso] = useState(0);

  // Se decide durante el render (no en un efecto) para que no haya un cuadro con los números nuevos antes de
  // volver a los viejos: el efecto de guardar corre después de esta lectura, nunca antes.
  if (mirada === null && listo && actual) {
    setMirada({ cambios: jugadorId ? cambiosDeCarta(leerUltimaCartaVista(jugadorId), actual) : null });
  }

  useEffect(() => {
    if (listo && jugadorId && actual) guardarUltimaCartaVista(jugadorId, actual);
  }, [listo, jugadorId, actual]);

  const cambios = mirada?.cambios ?? null;
  // Si cruzó un corte de calidad, el festejo es la celebración (`CelebracionDeSubida`, que cuenta el OVR): los +1 no
  // se repiten detrás de ella, y al cerrarla la carta ya está con los valores nuevos.
  const secuencia = !reducido && cambios && !cambios.nuevoEscalon ? cambios.subieron : [];

  useEffect(() => {
    if (paso >= secuencia.length) return;
    const espera = setTimeout(() => setPaso((p) => p + 1), ms);
    return () => clearTimeout(espera);
  }, [paso, secuencia.length, ms]);

  if (!actual) return { mostradas: null, subiendo: null, cambios };
  const pendientes = secuencia.slice(paso);
  const mostradas: Atributos = { ...actual.stats };
  for (const { stat } of pendientes) mostradas[stat] = cambios!.desde[stat];
  return { mostradas, subiendo: pendientes[0] ?? null, cambios };
}
