import { useEffect, type ReactNode } from 'react';
import { Dialog } from 'radix-ui';
import { X } from 'lucide-react';

/**
 * La pantalla de abrir un sobre: ocupa toda la ventana, siempre en oscuro (#121212), y no deja que nada asome barras
 * de scroll. Antes vivía en una `Hoja` con `overflow-y-auto`: el vuelo de la tira (que se traslada 1,4 veces el ancho
 * del sobre), el destello escalado y el confeti la desbordaban y Windows dibujaba las dos barras nativas en medio de la
 * animación. Acá el velo es `fixed inset-0 overflow-hidden` y, mientras está abierta, la página de atrás tampoco
 * scrollea (radix ya lo bloquea; se fija también en <html> porque en Windows la barra es la del documento).
 *
 * Si en un celular muy bajo el contenido no entra, el centro scrollea en vertical pero sin barra visible.
 */
export function PantallaDeSobre({
  abierta,
  alCerrar,
  children,
}: {
  abierta: boolean;
  alCerrar: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!abierta) return;
    const html = document.documentElement;
    const antes = { html: html.style.overflow, body: document.body.style.overflow };
    html.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = antes.html;
      document.body.style.overflow = antes.body;
    };
  }, [abierta]);

  return (
    <Dialog.Root open={abierta} onOpenChange={(a) => !a && alCerrar()}>
      <Dialog.Portal>
        <Dialog.Content
          data-tema="oscuro"
          data-apertura-de-sobre
          className="hoja-velo fixed inset-0 z-50 overflow-hidden bg-[#121212] text-tinta outline-none"
        >
          <Dialog.Title className="sr-only">Abrir sobre</Dialog.Title>
          <Dialog.Description className="sr-only">Un sobre con 3 premios.</Dialog.Description>
          <Dialog.Close
            aria-label="Cerrar el sobre"
            className="absolute top-2 right-2 z-30 grid size-11 place-items-center rounded-full text-gris outline-offset-[-4px] focus-visible:outline-2 focus-visible:outline-tinta"
          >
            <X aria-hidden className="size-5" />
          </Dialog.Close>
          <div className="sin-barra flex size-full flex-col items-center overflow-x-hidden overflow-y-auto px-4 py-14">
            <div className="my-auto w-full max-w-md">{children}</div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
