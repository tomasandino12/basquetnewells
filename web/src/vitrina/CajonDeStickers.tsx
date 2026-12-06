import { useId, useState } from 'react';
import { Lock, Sparkles } from 'lucide-react';
import { ESCENARIO_LIBRE } from '@datos/coleccion.js';
import { ListaPestanas, PanelPestana, Pestana, Pestanas } from '../components/ui/pestanas';
import { cn } from '../lib/cn';
import { CATEGORIAS_DE_STICKER, STICKERS, type CategoriaDeSticker, type Sticker } from './catalogo';
import { ImagenDeSticker } from './ImagenDeSticker';
import { esNuevo, olvidarNuevo } from './nuevos';
import { PuntoNuevo } from './SelectoresDeVitrina';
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
  /** Los que tiene en versión holo (también lo decide la base): aparecen como una ficha aparte, con su brillo. */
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
 * El cajón de stickers: todo el catálogo por pestañas (Todos, Newell's, Básquet, NBA / Básquet, Logros), primero los que
 * tiene. Los que todavía no tiene se ven como silueta con candado y dicen cómo se consiguen, para que den ganas de
 * coleccionar. La versión normal (borde blanco, sin brillo) y la holo son dos fichas distintas: la holo aparece sólo si
 * le salió una, al lado de la normal, con el foil y el ícono de destellos. Un toque en cualquiera la pega, sin preguntas.
 * El dorso va sin variante, así que ahí sólo se ven las normales.
 */
export function CajonDeStickers({ tiene, holo = [], pegados, destino, alCambiarDestino, dorso, alElegir, alQuitarDorso, alturaLibre = false, className }: Props) {
  const id = useId();
  const [aviso, setAviso] = useState('');
  const propios = new Set(tiene);
  const holos = new Set(holo);
  const lleno = destino === 'escenario' && pegados >= ESCENARIO_LIBRE.maxStickers;
  const ordenados = [...STICKERS].sort((a, b) => Number(propios.has(b.id)) - Number(propios.has(a.id)));
  const pestanas: { id: 'todos' | CategoriaDeSticker; nombre: string; lista: Sticker[] }[] = [
    { id: 'todos', nombre: 'Todos', lista: ordenados },
    ...CATEGORIAS_DE_STICKER.map((c) => ({ ...c, lista: ordenados.filter((s) => s.categoria === c.id) })),
  ];

  const tocar = (s: Sticker, enHolo: boolean) => {
    if (!propios.has(s.id)) return setAviso(`${s.nombre}: todavía no es tuyo, ${COMO_SE_CONSIGUE[s.origen]}.`);
    if (lleno) return setAviso(`Ya tenés ${ESCENARIO_LIBRE.maxStickers} stickers pegados: sacá alguno para sumar otro.`);
    olvidarNuevo('sticker', s.id, enHolo);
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
              {p.lista
                .flatMap((s) => (destino === 'escenario' && propios.has(s.id) && holos.has(s.id) ? [{ s, esHolo: false }, { s, esHolo: true }] : [{ s, esHolo: false }]))
                .map(({ s, esHolo }) => {
                const propio = propios.has(s.id);
                const enDorso = destino === 'dorso' && dorso === s.id;
                return (
                  <li key={esHolo ? `${s.id}-holo` : s.id}>
                    <button
                      type="button"
                      aria-disabled={!propio || lleno}
                      aria-pressed={destino === 'dorso' ? enDorso : undefined}
                      aria-label={
                        propio
                          ? destino === 'dorso'
                            ? `Poner ${s.nombre} en el dorso`
                            : `Pegar ${s.nombre}${esHolo ? ' holo' : ''}`
                          : `${s.nombre}, bloqueado: ${COMO_SE_CONSIGUE[s.origen]}`
                      }
                      data-variante={esHolo ? 'holo' : 'normal'}
                      title={propio ? `${s.nombre}${esHolo ? ' · holo' : ''}` : `${s.nombre} · ${COMO_SE_CONSIGUE[s.origen]}`}
                      onClick={() => tocar(s, esHolo)}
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
                      {propio && esNuevo('sticker', s.id, esHolo) && (
                        // Arriba a la izquierda: arriba a la derecha va el ícono de holo.
                        <span className="absolute top-1 left-1">
                          <PuntoNuevo enLinea />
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

      {destino === 'dorso' && dorso && (
        <button type="button" onClick={alQuitarDorso} className="self-start text-sm font-semibold text-club-texto underline underline-offset-2">
          Dejar el dorso sin sticker
        </button>
      )}
      <p className="min-h-5 text-sm text-gris" aria-live="polite">{aviso}</p>
    </section>
  );
}
