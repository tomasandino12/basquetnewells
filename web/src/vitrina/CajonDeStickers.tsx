import { useId, useState } from 'react';
import { Lock } from 'lucide-react';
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
};

type Props = {
  /** Los ids que tiene: lo decide la base. Los demás se ven con candado. */
  tiene: readonly string[];
  pegados: number;
  destino: DestinoDelCajon;
  alCambiarDestino: (destino: DestinoDelCajon) => void;
  /** El sticker del dorso de la carta (null, ninguno). */
  dorso: string | null;
  alElegir: (id: string) => void;
  alQuitarDorso: () => void;
};

/**
 * El cajón de stickers: todo el catálogo por pestañas (Todos, Newell's, Básquet, Logros), primero los que tiene. Los
 * que todavía no tiene se ven como silueta con candado y dicen cómo se consiguen, para que den ganas de coleccionar.
 */
export function CajonDeStickers({ tiene, pegados, destino, alCambiarDestino, dorso, alElegir, alQuitarDorso }: Props) {
  const id = useId();
  const [aviso, setAviso] = useState('');
  const propios = new Set(tiene);
  const lleno = destino === 'escenario' && pegados >= ESCENARIO_LIBRE.maxStickers;
  const ordenados = [...STICKERS].sort((a, b) => Number(propios.has(b.id)) - Number(propios.has(a.id)));
  const pestanas: { id: 'todos' | CategoriaDeSticker; nombre: string; lista: Sticker[] }[] = [
    { id: 'todos', nombre: 'Todos', lista: ordenados },
    ...CATEGORIAS_DE_STICKER.map((c) => ({ ...c, lista: ordenados.filter((s) => s.categoria === c.id) })),
  ];

  const tocar = (s: Sticker) => {
    if (!propios.has(s.id)) return setAviso(`${s.nombre}: todavía no es tuyo, ${COMO_SE_CONSIGUE[s.origen]}.`);
    if (lleno) return setAviso(`Ya tenés ${ESCENARIO_LIBRE.maxStickers} stickers pegados: sacá alguno para sumar otro.`);
    setAviso(destino === 'dorso' ? `${s.nombre} va en el dorso de tu carta.` : `${s.nombre} pegado. Arrastralo a donde quieras.`);
    alElegir(s.id);
  };

  return (
    <section aria-labelledby={`${id}-titulo`} className="vt-cajon flex flex-col gap-3 rounded-[0.6875rem] border border-linea bg-sup p-3">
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
            <ul className="m-0 grid max-h-[19rem] list-none grid-cols-4 gap-2 scroll-fino overflow-y-auto overscroll-contain p-0.5 sm:grid-cols-5">
              {p.lista.map((s) => {
                const propio = propios.has(s.id);
                const enDorso = destino === 'dorso' && dorso === s.id;
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      aria-disabled={!propio || lleno}
                      aria-pressed={destino === 'dorso' ? enDorso : undefined}
                      aria-label={propio ? (destino === 'dorso' ? `Poner ${s.nombre} en el dorso` : `Pegar ${s.nombre}`) : `${s.nombre}, bloqueado: ${COMO_SE_CONSIGUE[s.origen]}`}
                      title={propio ? s.nombre : `${s.nombre} · ${COMO_SE_CONSIGUE[s.origen]}`}
                      onClick={() => tocar(s)}
                      className={cn(
                        'vt-ficha relative grid aspect-square w-full place-items-center rounded-[0.5rem] bg-sup-2 p-1.5 outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta',
                        enDorso && 'outline-3 outline-lima',
                        propio && lleno && 'opacity-50',
                      )}
                    >
                      <ImagenDeSticker sticker={s} className={cn(!propio && 'vt-bloqueado')} />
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
