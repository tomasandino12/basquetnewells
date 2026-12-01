import { HelpCircle } from 'lucide-react';
import { Popover } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

/**
 * Un «?» que abre una explicación corta al tocarlo (y se cierra con Escape o tocando afuera). Es para lo que el
 * usuario no se pregunta a primera vista pero tiene derecho a saber (quién ve su foto, qué le llega al profe): la
 * pantalla queda limpia y la respuesta está a un toque. Radix resuelve el foco, Escape y el cierre al tocar afuera.
 */
export function AyudaContextual({ tema, children, className }: { tema: string; children: ReactNode; className?: string }) {
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={`Ayuda: ${tema}`}
        className={cn(
          'inline-flex size-8 shrink-0 items-center justify-center rounded-full text-gris outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta [@media(hover:hover)]:hover:text-tinta',
          className,
        )}
      >
        <HelpCircle aria-hidden className="size-5" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 max-w-[min(20rem,calc(100vw-1.5rem))] rounded-tarjeta border border-linea bg-sup px-3 py-2 text-sm text-tinta shadow-sm outline-none"
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
