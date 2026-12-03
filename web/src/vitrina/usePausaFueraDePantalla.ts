import { useEffect, type RefObject } from 'react';

/**
 * Pone `data-pausa` en el elemento mientras no se ve (fuera de pantalla o con la pestaña oculta), así el CSS frena
 * sus bucles (`animation-play-state: paused`): una carta que nadie mira no gasta batería. Escribe el atributo
 * directo, sin estado de React, para no volver a dibujar la carta cada vez que entra o sale de la vista.
 * Inactivo (una carta sin `vivo`), no observa nada.
 */
export function usePausaFueraDePantalla(ref: RefObject<HTMLElement | null>, activo: boolean): void {
  useEffect(() => {
    const el = ref.current;
    if (!activo || !el) return;
    let enPantalla = true;
    const aplicar = () => {
      if (enPantalla && document.visibilityState !== 'hidden') el.removeAttribute('data-pausa');
      else el.setAttribute('data-pausa', '');
    };
    // Sin IntersectionObserver (navegadores muy viejos, jsdom) queda la pausa por pestaña oculta.
    const observador =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(([entrada]) => {
            enPantalla = entrada?.isIntersecting ?? true;
            aplicar();
          });
    observador?.observe(el);
    document.addEventListener('visibilitychange', aplicar);
    aplicar();
    return () => {
      observador?.disconnect();
      document.removeEventListener('visibilitychange', aplicar);
      el.removeAttribute('data-pausa');
    };
  }, [ref, activo]);
}
