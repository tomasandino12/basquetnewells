import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Package } from 'lucide-react';
import { Boton } from '../components/ui/button';
import { Hoja } from '../components/ui/sheet';
import { cn } from '../lib/cn';
import type { Premio } from './catalogo';
import { ImagenDeSticker } from './ImagenDeSticker';
import type { RarezaDePremio } from './sobre';
import './vitrina.css';

const NOMBRE_DE_RAREZA_DE_PREMIO: Record<RarezaDePremio, string> = { comun: 'Común', raro: 'Raro', epico: 'Épico' };

// Cuánto dura cada tramo, en ms. Sumados dan ~2 s: lo justo para que haya suspenso sin hacer esperar.
const SACUDIDA = 800;
const RASGADO = 500;

type Fase = 'sacude' | 'rasga' | 'voltea';

// El borde dentado del rasgado: dos mitades que comparten el mismo zigzag, así encajan al cerrarse.
const MITAD_DE_ARRIBA = 'polygon(0 0, 100% 0, 100% 48%, 88% 54%, 74% 47%, 60% 54%, 46% 47%, 32% 54%, 18% 47%, 0 54%)';
const MITAD_DE_ABAJO = 'polygon(0 54%, 18% 47%, 32% 54%, 46% 47%, 60% 54%, 74% 47%, 88% 54%, 100% 48%, 100% 100%, 0 100%)';

function Sobre({ className }: { className?: string }) {
  return (
    <div className={cn('grid size-full place-items-center rounded-tarjeta bg-gradient-to-br from-club to-club-osc text-sobre-club', className)}>
      <Package aria-hidden className="size-1/3" strokeWidth={1.5} />
    </div>
  );
}

/**
 * La apertura del sobre: sacudida, rasgado y volteo, y recién ahí el premio con el brillo de su rareza.
 * El premio no se dibuja hasta el final (sin spoilers en el DOM). Con movimiento reducido no hay secuencia:
 * se muestra el premio directo. El sorteo y el inventario son de quien la usa: acá sólo se cuenta lo que salió.
 */
export function AperturaDeSobre({
  abierta,
  premio,
  repetido = false,
  alCerrar,
}: {
  abierta: boolean;
  premio: Premio | null;
  repetido?: boolean;
  alCerrar: () => void;
}) {
  const reducido = useReducedMotion();
  const [fase, setFase] = useState<Fase>('sacude');

  // Cada apertura arranca de cero; los tramos se encadenan con timeouts que se limpian si se cierra a medias.
  useEffect(() => {
    if (!abierta) return;
    setFase('sacude');
    const t1 = setTimeout(() => setFase('rasga'), SACUDIDA);
    const t2 = setTimeout(() => setFase('voltea'), SACUDIDA + RASGADO);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [abierta, premio]);

  const revelado = reducido || fase === 'voltea';
  const rareza = premio?.item.rareza;

  return (
    <Hoja
      abierta={abierta && premio !== null}
      alCambiar={(a) => !a && alCerrar()}
      titulo="Apertura de sobre"
      descripcion="Se abre un sobre y aparece el premio que te tocó."
      etiquetaCerrar="Cerrar el sobre"
    >
      <div className="flex flex-col items-center gap-4 px-6 pt-12 pb-6">
        {!revelado && (
          <div role="status" aria-label="Abriendo el sobre" className="relative aspect-[3/4] w-40">
            <motion.div
              className="absolute inset-0"
              animate={fase === 'sacude' ? { rotate: [0, -7, 7, -7, 7, -4, 4, 0], scale: [1, 1.04, 1] } : { rotate: 0 }}
              transition={{ duration: SACUDIDA / 1000, ease: 'easeInOut' }}
            >
              {/* En el rasgado cada mitad se va hacia su lado y se apaga: sólo transform y opacity. */}
              <motion.div
                className="absolute inset-0"
                style={{ clipPath: MITAD_DE_ARRIBA }}
                animate={fase === 'sacude' ? { y: 0, rotate: 0, opacity: 1 } : { y: -36, rotate: -8, opacity: 0 }}
                transition={{ duration: RASGADO / 1000, ease: 'easeOut' }}
              >
                <Sobre />
              </motion.div>
              <motion.div
                className="absolute inset-0"
                style={{ clipPath: MITAD_DE_ABAJO }}
                animate={fase === 'sacude' ? { y: 0, rotate: 0, opacity: 1 } : { y: 36, rotate: 6, opacity: 0 }}
                transition={{ duration: RASGADO / 1000, ease: 'easeOut' }}
              >
                <Sobre />
              </motion.div>
            </motion.div>
          </div>
        )}

        {revelado && premio && rareza && (
          <>
            <motion.div
              // Volteo: arranca de canto y se abre; con movimiento reducido ya entra abierto.
              initial={reducido ? false : { rotateY: 90, opacity: 0 }}
              animate={{ rotateY: 0, opacity: 1 }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
              className="flex flex-col items-center gap-3"
              style={{ perspective: 600 }}
            >
              <div className={cn('vt-premio grid size-40 place-items-center rounded-tarjeta', `vt-premio-${rareza}`)}>
                {premio.tipo === 'sticker' ? (
                  <div className="size-28">
                    <ImagenDeSticker sticker={premio.item} />
                  </div>
                ) : (
                  <div className={cn('h-28 w-32 rounded-btn border-2 border-white/70', premio.item.clase)} aria-hidden />
                )}
              </div>
              <div role="status" className="text-center">
                <p className={cn('font-titulo text-sm font-semibold tracking-[.16em] uppercase', `vt-premio-texto-${rareza}`)}>
                  {NOMBRE_DE_RAREZA_DE_PREMIO[rareza]}
                </p>
                <p className="font-titulo text-3xl leading-none font-bold uppercase">{premio.item.nombre}</p>
                <p className="mt-1 text-sm text-gris">
                  {repetido ? 'Ya lo tenías: no se suma otra vez.' : premio.tipo === 'fondo' ? 'Nuevo fondo para tu lienzo.' : 'Nuevo sticker en tu inventario.'}
                </p>
              </div>
            </motion.div>
            <Boton variante="secundario" onClick={alCerrar}>
              Listo
            </Boton>
          </>
        )}
      </div>
    </Hoja>
  );
}
