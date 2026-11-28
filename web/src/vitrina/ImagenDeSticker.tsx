import { cn } from '../lib/cn';
import type { Sticker } from './catalogo';

/**
 * El sticker troquelado: con `imageUrl`, la imagen con un contorno blanco (drop-shadows apilados en las
 * cuatro direcciones, como el borde de un sticker de verdad); sin ella, el ícono de lucide en una insignia
 * blanca. Ocupa todo su contenedor, que es el que le da el tamaño.
 */
export function ImagenDeSticker({ sticker, className }: { sticker: Sticker; className?: string }) {
  if (sticker.imageUrl) {
    return <img src={sticker.imageUrl} alt={sticker.nombre} draggable={false} className={cn('vt-troquel size-full object-contain select-none', className)} />;
  }
  const Icono = sticker.icono;
  return (
    <span role="img" aria-label={sticker.nombre} className={cn('vt-insignia grid size-full place-items-center rounded-full bg-white text-negro', className)}>
      <Icono aria-hidden className="size-1/2" strokeWidth={2.25} />
    </span>
  );
}
