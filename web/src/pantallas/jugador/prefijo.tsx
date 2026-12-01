import { createContext, useContext } from 'react';

/**
 * Dónde viven las pantallas del jugador: `/jugador` en la app, `/laboratorio/jugador` en el laboratorio con datos
 * inventados. Los enlaces entre pantallas (la barra, «Tu Carrera», una sesión) lo anteponen, así el laboratorio no
 * salta a la ruta real (que pide sesión). Sin proveedor vale `/jugador`: en la app no cambia nada.
 */
export const PrefijoJugador = createContext('/jugador');

/** Convierte una dirección `/jugador/...` a la del lugar donde se está. */
export function useRutaJugador(): (ruta: string) => string {
  const prefijo = useContext(PrefijoJugador);
  return (ruta) => (prefijo === '/jugador' ? ruta : ruta.replace(/^\/jugador/, prefijo));
}
