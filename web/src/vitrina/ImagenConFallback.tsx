import { useState } from 'react';
import { cn } from '../lib/cn';

type Props = {
  src: string;
  /** El nombre del ítem: es el alt de la imagen y el texto de la superficie si no carga. */
  nombre: string;
  /** El tamaño y el aspecto los pone el padre (ej. `aspect-[3/4.2] w-full`); el fallback ocupa lo mismo. */
  className?: string;
};

/**
 * Un webp de la Vitrina que puede no estar subido todavía. Si falla, queda una superficie neutra con el nombre:
 * nada de sobres ni escenarios dibujados con CSS (el arte lo pone Tomás, ECONOMIA-SPEC.md «Assets»).
 */
export function ImagenConFallback({ src, nombre, className }: Props) {
  // Guarda qué src falló: si el padre cambia de imagen, se vuelve a intentar sin un efecto que lo resetee.
  const [fallida, setFallida] = useState<string | null>(null);

  if (fallida === src) {
    return (
      <div role="img" aria-label={nombre} className={cn('flex items-center justify-center rounded-tarjeta border border-linea bg-sup-2 p-2', className)}>
        <span aria-hidden="true" className="text-center text-xs text-gris">
          {nombre}
        </span>
      </div>
    );
  }

  return <img src={src} alt={nombre} loading="lazy" decoding="async" onError={() => setFallida(src)} className={cn('object-cover', className)} />;
}
