import type { HTMLAttributes, ReactNode, Ref } from 'react';
import { cn } from '../lib/cn';
import { FONDO_POR_DEFECTO, type Fondo } from './catalogo';
import { CARTA_EN_LIENZO, PROPORCION_DEL_LIENZO } from './lienzo';

type Props = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** El fondo del escenario. Sin elegir, la cancha de parquet. */
  fondo?: Fondo;
  /** La carta: se ubica con las medidas de `lienzo.ts`, las mismas que usan las zonas protegidas de los stickers. */
  carta: ReactNode;
  /** Lo que va encima (los stickers del lienzo). La Vitrina del jugador de la fase 2a no lleva nada. */
  children?: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

/**
 * El escenario de la carta: el fondo y la carta ubicada en él, sin stickers ni gestos. Lo comparten la Vitrina
 * del jugador (que sólo lo muestra) y el lienzo del laboratorio (que le suma los stickers por encima), así el
 * lugar de la carta no puede desfasarse de las zonas protegidas.
 */
export function EscenarioDeCarta({ fondo = FONDO_POR_DEFECTO, carta, children, className, style, ref, ...resto }: Props) {
  return (
    <div
      ref={ref}
      className={cn('relative w-full overflow-hidden rounded-[0.6875rem] border border-linea', fondo.clase, className)}
      style={{ aspectRatio: PROPORCION_DEL_LIENZO, ...style }}
      {...resto}
    >
      <div
        className="absolute"
        style={{ left: `${CARTA_EN_LIENZO.x}%`, top: `${CARTA_EN_LIENZO.y}%`, width: `${CARTA_EN_LIENZO.ancho}%`, height: `${CARTA_EN_LIENZO.alto}%` }}
      >
        {carta}
      </div>
      {children}
    </div>
  );
}
