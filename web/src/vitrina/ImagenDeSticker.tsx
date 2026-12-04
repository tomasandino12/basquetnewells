import { cn } from '../lib/cn';
import type { Sticker } from './catalogo';

/**
 * El sticker troquelado: la imagen ya trae su silueta irregular y su borde blanco; acá sólo se le suma la sombra
 * (`vt-troquel`), que sigue el contorno porque es un drop-shadow. Ocupa todo su contenedor, que le da el tamaño.
 */
export function ImagenDeSticker({ sticker, className }: { sticker: Sticker; className?: string }) {
  return (
    <img
      src={sticker.imageUrl}
      alt={sticker.nombre}
      draggable={false}
      decoding="async"
      className={cn('vt-troquel pointer-events-none size-full object-contain select-none', className)}
    />
  );
}
