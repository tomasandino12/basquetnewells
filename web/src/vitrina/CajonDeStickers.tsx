import { useId, useState } from 'react';
import { Lock, Sparkles } from 'lucide-react';
import { ESCENARIO_LIBRE } from '@datos/coleccion.js';
import { ListaPestanas, PanelPestana, Pestana, Pestanas } from '../components/ui/pestanas';
import { cn } from '../lib/cn';
import { CATEGORIAS_DE_STICKER, STICKERS, type CategoriaDeSticker, type Sticker } from './catalogo';
import { ImagenDeSticker } from './ImagenDeSticker';
import './vitrina.css';

/** Dónde va el sticker que se toca: pegado en el escenario o en el dorso de la carta (uno solo). */
export type DestinoDelCajon = 'escenario' | 'dorso';

const COMO_SE_CONSIGUE: Record<Sticker['origen'], string> = {
  inicial: '',
  ruleta: 'sale en la Ruleta semanal',
  logro: 'se gana con un logro, próximamente',
  sobre: 'sale en los sobres y en la Tienda',
};

type Props = {
  /** Los ids que tiene: lo decide la base. Los demás se ven con candado. */
  tiene: readonly string[];
  /** Los que tiene en versión holo (también lo decide la base): se marcan y, al pegarlos, se elige cuál. */
  holo?: readonly string[];
  pegados: number;
  destino: DestinoDelCajon;
  alCambiarDestino: (destino: DestinoDelCajon) => void;
  /** El sticker del dorso de la carta (null, ninguno). */
  dorso: string | null;
  /** El sticker elegido; `holo`, si se eligió esa versión (sólo para pegar alrededor: el dorso va sin variante). */
  alElegir: (id: string, holo?: boolean) => void;
  alQuitarDorso: () => void;
  /** Dentro de un panel que ya scrollea (el workspace de Personalizar): la grilla crece entera, sin un scroll adentro de otro. */
  alturaLibre?: boolean;
  className?: string;
};

/**
 * El cajón de stickers: todo el catálogo por pestañas (Todos, Newell's, Básquet, NBA, Logros), primero los que tiene. Los
 * que todavía no tiene se ven como silueta con candado y dicen cómo se consiguen, para que den ganas de coleccionar.
 * Los que tiene en holo se ven con el foil y los destellos; al tocar uno para pegarlo se elige la versión normal o la
 * holo (tener la holo cuenta como tener el sticker, así que siempre puede las dos).
 */
export function CajonDeStickers({ tiene, holo = [], pegados, destino, alCambiarDestino, dorso, alElegir, alQuitarDorso, alturaLibre = false, className }: Props) {
  const id = useId();
  const [aviso, setAviso] = useState('');
  const [eligiendo, setEligiendo] = useState<Sticker | null>(null);
  const propios = new Set(tiene);
  const holos = new Set(holo);
  const lleno = destino === 'escenario' && pegados >= ESCENARIO_LIBRE.maxStickers;
  const ordenados = [...STICKERS].sort((a, b) => Number(propios.has(b.id)) - Number(propios.has(a.id)));
  const pestanas: { id: 'todos' | CategoriaDeSticker; nombre: string; lista: Sticker[] }[] = [
    { id: 'todos', nombre: 'Todos', lista: ordenados },
    ...CATEGORIAS_DE_STICKER.map((c) => ({ ...c, lista: ordenados.filter((s) => s.categoria === c.id) })),
  ];

  const tocar = (s: Sticker) => {
    if (!propios.has(s.id)) return setAviso(`${s.nombre}: todavía no es tuyo, ${COMO_SE_CONSIGUE[s.origen]}.`);
    if (lleno) return setAviso(`Ya tenés ${ESCENARIO_LIBRE.maxStickers} stickers pegados: sacá alguno para sumar otro.`);
    if (destino === 'escenario' && holos.has(s.id)) {
      setAviso('');
      return setEligiendo(s);
    }
    pegar(s, false);
  };

  const pegar = (s: Sticker, enHolo: boolean) => {
    setEligiendo(null);
    const nombre = enHolo ? `${s.nombre} holo` : s.nombre;
    setAviso(destino === 'dorso' ? `${nombre} va en el dorso de tu carta.` : `${nombre} pegado. Arrastralo a donde quieras.`);
    if (enHolo) alElegir(s.id, true);
    else alElegir(s.id);
  };

  return (
    <section aria-labelledby={`${id}-titulo`} className={cn('vt-cajon flex flex-col gap-3 rounded-[0.6875rem] border border-linea bg-sup p-3', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`${id}-titulo`} className="font-titulo text-xl leading-none font-semibold uppercase">Tus stickers</h3>
        <p className="font-mono text-xs text-gris" aria-live="polite">
          {tiene.length}/{STICKERS.length} · pegados {pegados}/{ESCENARIO_LIBRE.maxStickers}
        </p>
      </div>

      <div role="radiogroup" aria-label="Dónde va el sticker" className="grid grid-cols-2 gap-1 rounded-full bg-sup-2 p-1 text-sm font-semibold">
        {(['escenario', 'dorso'] as const).map((d) => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={destino === d}
            onClick={() => alCambiarDestino(d)}
            className={cn('min-h-10 rounded-full px-3 outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta', destino === d ? 'bg-tinta text-fondo' : 'text-gris')}
          >
            {d === 'escenario' ? 'Pegar alrededor' : 'Dorso de la carta'}
          </button>
        ))}
      </div>

      <Pestanas defaultValue="todos">
        <ListaPestanas aria-label="Categorías de stickers" className="scroll-fino overflow-x-auto">
          {pestanas.map((p) => (
            <Pestana key={p.id} value={p.id} className="min-w-fit px-1.5 text-[0.9375rem]">
              {p.nombre}
            </Pestana>
          ))}
        </ListaPestanas>
        {pestanas.map((p) => (
          <PanelPestana key={p.id} value={p.id} className="pt-3">
            <ul
              className={cn(
                'm-0 grid list-none grid-cols-4 gap-2 p-0.5 sm:grid-cols-5',
                !alturaLibre && 'scroll-fino max-h-[19rem] overflow-y-auto overscroll-contain',
              )}
            >
              {p.lista.map((s) => {
                const propio = propios.has(s.id);
                const esHolo = propio && holos.has(s.id);
                const enDorso = destino === 'dorso' && dorso === s.id;
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      aria-disabled={!propio || lleno}
                      aria-pressed={destino === 'dorso' ? enDorso : undefined}
                      aria-label={
                        propio
                          ? `${destino === 'dorso' ? `Poner ${s.nombre} en el dorso` : `Pegar ${s.nombre}`}${esHolo ? ', lo tenés en holo' : ''}`
                          : `${s.nombre}, bloqueado: ${COMO_SE_CONSIGUE[s.origen]}`
                      }
                      aria-expanded={esHolo && destino === 'escenario' ? eligiendo?.id === s.id : undefined}
                      title={propio ? `${s.nombre}${esHolo ? ' · holo' : ''}` : `${s.nombre} · ${COMO_SE_CONSIGUE[s.origen]}`}
                      onClick={() => tocar(s)}
                      className={cn(
                        'vt-ficha relative block aspect-square w-full rounded-[0.5rem] bg-sup-2 outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta',
                        enDorso && 'outline-3 outline-lima',
                        propio && lleno && 'opacity-50',
                      )}
                    >
                      {/* Absoluta: así un sticker alto (la pelota en la mano) entra en el cuadrado en vez de estirarlo. */}
                      <span className="absolute inset-1.5">
                        <ImagenDeSticker sticker={s} holo={esHolo} className={cn(!propio && 'vt-bloqueado')} />
                      </span>
                      {esHolo && (
                        // Holo con el ícono de destellos de lucide: el portal del jugador no lleva emojis (sinEmojis.test.ts).
                        <span aria-hidden data-holo className="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-tinta text-fondo">
                          <Sparkles className="size-3" strokeWidth={2.5} />
                        </span>
                      )}
                      {!propio && (
                        <span aria-hidden className="absolute right-1 bottom-1 grid size-5 place-items-center rounded-full bg-tinta text-fondo">
                          <Lock className="size-3" strokeWidth={2.5} />
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </PanelPestana>
        ))}
      </Pestanas>

      {eligiendo && destino === 'escenario' && (
        <div role="group" aria-label={`Qué versión de ${eligiendo.nombre} pegás`} className="flex flex-wrap items-center gap-2 rounded-[0.5rem] bg-sup-2 p-2">
          <p className="m-0 mr-auto text-sm font-semibold">{eligiendo.nombre}: ¿cuál pegás?</p>
          <button
            type="button"
            onClick={() => pegar(eligiendo, false)}
            className="min-h-10 rounded-full border border-linea bg-sup px-3 text-sm font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta"
          >
            Normal
          </button>
          <button
            type="button"
            onClick={() => pegar(eligiendo, true)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-tinta px-3 text-sm font-semibold text-fondo outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta"
          >
            <Sparkles aria-hidden className="size-4" />
            Holo
          </button>
        </div>
      )}

      {destino === 'dorso' && dorso && (
        <button type="button" onClick={alQuitarDorso} className="self-start text-sm font-semibold text-club-texto underline underline-offset-2">
          Dejar el dorso sin sticker
        </button>
      )}
      <p className="min-h-5 text-sm text-gris" aria-live="polite">{aviso}</p>
    </section>
  );
}
