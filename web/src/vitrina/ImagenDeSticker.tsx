import type { CSSProperties } from 'react';
import { cn } from '../lib/cn';
import type { Sticker } from './catalogo';

/**
 * El sticker troquelado: la imagen ya trae su silueta irregular y su borde blanco; acá sólo se le suma la sombra
 * (`vt-troquel`), que sigue el contorno porque es un drop-shadow. Ocupa todo su contenedor, que le da el tamaño.
 *
 * Con `holo`, la versión holo: encima de la misma imagen van dos capas recortadas con la imagen como máscara (así el
 * brillo cae sólo sobre el sticker, borde blanco incluido): un prisma cónico que tiñe y un barrido de luz. Se mueven
 * sólo con `transform` y con movimiento reducido quedan quietas (`.sticker-holo` en vitrina.css).
 */
export function ImagenDeSticker({ sticker, className, holo = false }: { sticker: Sticker; className?: string; holo?: boolean }) {
  const imagen = (
    <img
      src={sticker.imageUrl}
      alt={holo ? `${sticker.nombre} holo` : sticker.nombre}
      draggable={false}
      decoding="async"
      className={cn('vt-troquel pointer-events-none size-full object-contain select-none', !holo && className)}
    />
  );
  if (!holo) return imagen;
  return (
    <span
      data-holo
      className={cn('sticker-holo pointer-events-none relative block size-full', className)}
      style={{ '--sticker-mascara': `url("${sticker.imageUrl}")` } as CSSProperties}
    >
      {imagen}
      <span aria-hidden className="sticker-holo-capa sticker-holo-prisma">
        <span />
      </span>
      <span aria-hidden className="sticker-holo-capa sticker-holo-brillo">
        <span />
      </span>
    </span>
  );
}
