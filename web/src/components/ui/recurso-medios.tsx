import { FileText, Play } from 'lucide-react';
import { useState } from 'react';
import { claseDeEnlace } from '@datos/recursos.js';
import { idDeYoutube, urlDeMiniatura, urlDeReproductor } from '@datos/youtube.js';
import { cn } from '../../lib/cn';
import { Hoja } from './sheet';

/**
 * Lo que comparten la tarjeta de recurso del profe y la del jugador: la imagen de arriba y el reproductor. Así las dos
 * se ven igual (la misma miniatura, el mismo play) y un cambio de cara se hace en un solo lugar.
 */

const ETIQUETA_SIN_MINIATURA: Record<string, string> = { drive: 'Drive', pdf: 'PDF', otro: 'Link', youtube: 'Video' };

/** La imagen de arriba: miniatura de YouTube con su play (abre el video) o un cuadro con el tipo de link. */
export function Miniatura({ enlace, titulo, alTocar }: { enlace: string | null; titulo: string; alTocar?: () => void }) {
  const src = urlDeMiniatura(enlace ?? '') as string | null;
  const [rota, setRota] = useState(false);
  const clase = claseDeEnlace(enlace) as string | null;
  const cuerpo = (
    <>
      {src && !rota && (
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setRota(true)} className="absolute inset-0 size-full object-cover" />
      )}
      {alTocar ? (
        <span aria-hidden className="relative grid size-14 place-items-center rounded-full bg-negro/80 text-sobre-negro transition-transform duration-[var(--dur-2)] [@media(hover:hover)]:group-hover:scale-110">
          <Play className="size-6 translate-x-0.5 fill-current" />
        </span>
      ) : (
        <span className="relative flex flex-col items-center gap-1 text-gris">
          <FileText aria-hidden className="size-7" />
          <span className="font-mono text-xs tracking-wide uppercase">{clase ? ETIQUETA_SIN_MINIATURA[clase] : 'Instrucciones'}</span>
        </span>
      )}
    </>
  );
  const base = 'relative grid aspect-video w-full place-items-center overflow-hidden bg-sup-2';
  if (!alTocar) return <div className={base}>{cuerpo}</div>;
  return (
    <button
      type="button"
      onClick={alTocar}
      aria-label={`Ver video: ${titulo}`}
      className={cn(base, 'group outline-offset-[-3px] focus-visible:outline-3 focus-visible:outline-tinta')}
    >
      {cuerpo}
    </button>
  );
}

/** El reproductor se arma recién al abrir (una página de YouTube por tarjeta traba un celular) y ocupa el ancho que da el aparato. */
export function Reproductor({ enlace, titulo, descripcion, abierto, alCambiar }: {
  enlace: string;
  titulo: string;
  descripcion: string | null;
  abierto: boolean;
  alCambiar: (a: boolean) => void;
}) {
  const id = idDeYoutube(enlace) as string;
  return (
    <Hoja abierta={abierto} alCambiar={alCambiar} titulo={titulo} descripcion="Video del recurso." etiquetaCerrar="Cerrar el video" ancha>
      <div className="flex flex-col gap-3 p-5 pt-12">
        <h2 className="font-titulo text-2xl font-semibold">{titulo}</h2>
        {abierto && (
          <div className="aspect-video w-full overflow-hidden rounded-tarjeta bg-sup-2">
            <iframe
              src={urlDeReproductor(enlace, { autoplay: true }) as string}
              title={`Video: ${titulo}`}
              allow="autoplay; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="size-full"
            />
          </div>
        )}
        {descripcion && <p className="text-sm text-gris">{descripcion}</p>}
        {/* El link se arma con el ID ya validado, nunca con el texto guardado. */}
        <a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline">
          Abrir en YouTube
        </a>
      </div>
    </Hoja>
  );
}
