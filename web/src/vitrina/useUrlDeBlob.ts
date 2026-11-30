import { useEffect, useState } from 'react';

/**
 * Una dirección `blob:` para mostrar un Blob en un `<img>`, y su limpieza: la dirección se suelta cuando el Blob
 * cambia o la pantalla se va. Con `blob:` la política de contenido de la app no tiene que abrir `img-src` a ningún
 * servidor, y la foto de un menor no pasa por el caché del navegador.
 */
export function useUrlDeBlob(blob: Blob | null | undefined): string | null {
  const [direccion, setDireccion] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setDireccion(null);
      return;
    }
    const nueva = URL.createObjectURL(blob);
    setDireccion(nueva);
    return () => URL.revokeObjectURL(nueva);
  }, [blob]);
  return direccion;
}
