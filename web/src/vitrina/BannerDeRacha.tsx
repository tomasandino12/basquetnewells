import { ShieldCheck } from 'lucide-react';
import { Fueguito } from '../interacciones/ManoCaliente';
import { cn } from '../lib/cn';
import { estadoDeRacha } from './racha';

/**
 * Los entrenamientos seguidos. Desde 3 entra en ON FIRE (borde cálido y el fueguito que flamea tres veces
 * y queda encendido); con escudo equipado avisa que una falta no corta la racha. Es un resumen, no un juego.
 */
export function BannerDeRacha({ seguidos, escudo }: { seguidos: number; escudo: boolean }) {
  const { enFuego, protegida } = estadoDeRacha(seguidos, escudo);
  return (
    <section
      aria-label="Tu racha"
      className={cn(
        'flex flex-wrap items-center gap-3 rounded-tarjeta px-4 py-3',
        enFuego ? 'border-2 border-quemado bg-negro text-sobre-negro' : 'border border-linea bg-sup',
      )}
    >
      {enFuego && <Fueguito racha={seguidos} />}
      <p className="min-w-0">
        <span className={cn('block font-titulo text-sm font-semibold tracking-[.16em] uppercase', enFuego ? 'text-lima' : 'text-gris')}>
          {enFuego ? 'ON FIRE' : 'Tu racha'}
        </span>
        <span className="flex items-baseline gap-2">
          <span className="cifra font-titulo text-4xl leading-none font-bold">{seguidos}</span>
          <span className={cn('text-sm', enFuego ? 'text-sobre-negro/70' : 'text-gris')}>entrenamientos seguidos</span>
        </span>
      </p>
      {protegida && (
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-current px-3 py-1 text-sm font-semibold">
          <ShieldCheck aria-hidden className="size-4" />
          Escudo equipado
        </span>
      )}
    </section>
  );
}
