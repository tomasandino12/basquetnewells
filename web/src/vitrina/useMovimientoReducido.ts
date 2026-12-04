import { useReducedMotion, useReducedMotionConfig } from 'motion/react';

/**
 * Si hay que reducir el movimiento: lo pide el sistema o lo fuerza un `MotionConfig reducedMotion="always"` (el sandbox).
 * Hacen falta los dos hooks de motion: `useReducedMotionConfig` fuera de un `MotionConfig` vale «never» y no ve el del
 * sistema, y `useReducedMotion` no ve el forzado. Toda pieza de la vitrina que anime con JS lee este.
 */
export function useMovimientoReducido(): boolean {
  const delSistema = useReducedMotion() ?? false;
  const forzado = useReducedMotionConfig() ?? false;
  return delSistema || forzado;
}
