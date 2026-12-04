import { useEffect, useRef, useState, type ReactNode } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useReducedMotionConfig } from 'motion/react';
import { ChevronsRight } from 'lucide-react';
import escudoDelClub from '../../../public/escudo.png';
import { Boton } from '../components/ui/button';
import { Hoja } from '../components/ui/sheet';
import { frenarConfeti, lanzarConfeti } from './confeti';
import { calidadDeOvr, nombreDeEscalon } from './rareza';
import './vitrina.css';

/** El sobre tiene cuatro pieles: Edición Club y Leyenda comparten la de élite (SPEC §4). */
export type VarianteDeSobre = 'bronce' | 'plata' | 'oro' | 'elite';

/** La piel sale del escalón al que llegó (el OVR nuevo), con los mismos cortes que la carta: nunca una cuenta propia. */
export function varianteDeSobre(ovr: number): VarianteDeSobre {
  const { calidad } = calidadDeOvr(ovr);
  return calidad === 'club' || calidad === 'leyenda' ? 'elite' : calidad;
}

// Los colores del confetti, los del metal de cada piel. Son decorado (como los metales de vitrina.css): la élite
// usa el rojo del club leído de la página, así un club con otro color tiene su confetti.
const CONFETI: Record<VarianteDeSobre, string[]> = {
  // Tonos medios: tienen que verse sobre la hoja crema y sobre la oscura.
  bronce: ['#C9824A', '#9A5A2C', '#E0A36B'],
  plata: ['#A9B1BA', '#7D8690', '#4E565F'],
  oro: ['#D9A521', '#B07A0B', '#F2C14E'],
  elite: ['club', '#F2C14E', '#111111', '#FFF6DA'],
};
const coloresDeConfeti = (variante: VarianteDeSobre): string[] => {
  const club = getComputedStyle(document.documentElement).getPropertyValue('--club').trim() || '#E30613';
  return CONFETI[variante].map((c) => (c === 'club' ? club : c));
};

// Pasado este tanto del ancho, soltar la tira la rasga; antes, vuelve con resorte.
const UMBRAL_DE_RASGADO = 0.7;
// Lo que tarda la tira en irse y la línea de luz en cruzar, antes de que suba la carta.
const MS_DE_RASGADO = 450;

type Fase = 'cerrado' | 'rasgando' | 'revelado';

/**
 * El sobre de subida de nivel: sale cuando la carta cruzó un corte real de calidad (`cambios.nuevoEscalon`). Se abre
 * arrastrando la tira de arriba hacia la derecha o con «Abrir» (siempre está, y es lo único con movimiento reducido).
 * Al abrirse sube la carta nueva girando, el OVR cuenta de `desde` a `hasta` y recién ahí sale el confetti, una sola
 * vez por apertura. Con movimiento reducido: revelado directo, sin conteo ni confetti. La carta la pasa quien llama,
 * ya con los valores nuevos.
 */
export function SobreDeSubida({
  abierto,
  desde,
  hasta,
  carta,
  alCerrar,
}: {
  abierto: boolean;
  /** El OVR de la última carta vista: de ahí arranca el conteo. */
  desde: number;
  /** El OVR de ahora, el que cruzó el corte. */
  hasta: number;
  carta: ReactNode;
  alCerrar: () => void;
}) {
  // Los dos: el del sistema (fuera de un MotionConfig, `useReducedMotionConfig` vale «never» y no lo ve) y el forzado
  // del sandbox (`MotionConfig reducedMotion="always"`, que el del sistema no ve).
  const delSistema = useReducedMotion() ?? false;
  const forzado = useReducedMotionConfig() ?? false;
  const reducido = delSistema || forzado;
  const variante = varianteDeSobre(hasta);
  const escalon = nombreDeEscalon(calidadDeOvr(hasta));
  const [fase, setFase] = useState<Fase>('cerrado');
  const [ovrVisto, setOvrVisto] = useState(desde);
  const [contado, setContado] = useState(false);
  const x = useMotionValue(0);
  const sobre = useRef<HTMLDivElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const lanzado = useRef(false);

  // Cada apertura arranca de cero (en el sandbox se abre varias veces seguidas).
  useEffect(() => {
    if (!abierto) return;
    setFase('cerrado');
    setOvrVisto(desde);
    setContado(false);
    x.set(0);
    lanzado.current = false;
  }, [abierto, desde, hasta, x]);

  useEffect(() => {
    if (fase !== 'rasgando') return;
    const espera = setTimeout(() => setFase('revelado'), MS_DE_RASGADO);
    return () => clearTimeout(espera);
  }, [fase]);

  // Con movimiento reducido no hay conteo: el número nuevo de entrada.
  useEffect(() => {
    if (fase === 'revelado' && reducido) {
      setOvrVisto(hasta);
      setContado(true);
    }
  }, [fase, reducido, hasta]);

  const rasgar = () => {
    if (fase !== 'cerrado') return;
    if (reducido) {
      setFase('revelado');
      return;
    }
    const ancho = sobre.current?.offsetWidth ?? 200;
    void animate(x, ancho * 1.25, { duration: MS_DE_RASGADO / 1000, ease: 'easeIn' });
    setFase('rasgando');
  };

  const alSoltar = () => {
    const ancho = sobre.current?.offsetWidth ?? 0;
    if (ancho > 0 && x.get() >= ancho * UMBRAL_DE_RASGADO) rasgar();
    else void animate(x, 0, { type: 'spring', stiffness: 520, damping: 32 });
  };

  // El conteo arranca cuando la carta terminó de subir; al llegar, el confetti (una vez por apertura).
  const contar = () => {
    if (reducido || contado) return;
    const pasos = Math.max(1, hasta - desde);
    void animate(desde, hasta, {
      duration: Math.min(0.5 + pasos * 0.18, 1.6),
      ease: 'easeOut',
      onUpdate: (v) => setOvrVisto(Math.round(v)),
      onComplete: () => {
        setOvrVisto(hasta);
        setContado(true);
        if (!lanzado.current && lienzo.current) {
          lanzado.current = true;
          void lanzarConfeti(lienzo.current, coloresDeConfeti(variante));
        }
      },
    });
  };

  const cerrar = () => {
    frenarConfeti(lienzo.current);
    alCerrar();
  };

  return (
    <Hoja
      abierta={abierto}
      alCambiar={(a) => !a && cerrar()}
      titulo="Subiste de escalón"
      descripcion="Abrí el sobre para ver tu carta nueva."
      etiquetaCerrar="Cerrar el sobre"
    >
      <div className="relative flex flex-col items-center gap-4 px-6 pt-12 pb-6">
        {fase !== 'revelado' ? (
          <>
            <p className="font-titulo text-2xl leading-none font-semibold">Tenés un sobre nuevo</p>
            <div
              ref={sobre}
              data-variante={variante}
              data-reducido={reducido || undefined}
              className="vt-sobre relative aspect-[3/4] w-48 select-none"
            >
              {/* El cuerpo queda quieto; la tira de arriba se arrastra. Comparten el mismo zigzag, así encajan. */}
              <div aria-hidden className="vt-sobre-cuerpo absolute inset-0">
                <img src={escudoDelClub} alt="" className="vt-sobre-escudo" draggable={false} />
                <span className="vt-sobre-rotulo">{escalon}</span>
              </div>
              <motion.div
                aria-hidden
                className="vt-sobre-tira absolute inset-0"
                style={{ x }}
                drag={fase === 'cerrado' && !reducido ? 'x' : false}
                dragConstraints={{ left: 0 }}
                dragElastic={0}
                dragMomentum={false}
                onDragEnd={alSoltar}
              >
                {!reducido && (
                  <span className="vt-sobre-pista">
                    Deslizá
                    <ChevronsRight className="size-4" />
                  </span>
                )}
              </motion.div>
              {fase === 'rasgando' && <span aria-hidden className="vt-sobre-luz" />}
            </div>
            <Boton onClick={rasgar} disabled={fase !== 'cerrado'}>
              Abrir
            </Boton>
          </>
        ) : (
          <>
            <motion.div
              data-revelada
              className="w-52"
              // Sube de canto y se da vuelta hasta quedar de frente; con movimiento reducido ya entra quieta.
              initial={reducido ? false : { y: 90, rotateY: -180, opacity: 0 }}
              animate={{ y: 0, rotateY: 0, opacity: 1 }}
              transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
              style={{ transformPerspective: 1000 }}
              onAnimationComplete={contar}
            >
              {carta}
            </motion.div>
            {/* El número cuenta en pantalla; el lector de pantalla oye sólo el resultado, una vez. */}
            <p aria-hidden className="font-titulo text-5xl leading-none font-bold tabular-nums">
              <span className="text-gris text-2xl align-middle">OVR </span>
              {ovrVisto}
            </p>
            <p role="status" className="text-center">
              {contado && (
                <>
                  <span className="font-titulo block text-2xl leading-none font-semibold">Pasaste a {escalon}</span>
                  <span className="sr-only">{`OVR ${hasta}`}</span>
                </>
              )}
            </p>
            <Boton variante="secundario" onClick={cerrar}>
              Listo
            </Boton>
          </>
        )}
        {/* El confetti cae sobre toda la hoja, sin tapar los toques. */}
        <canvas ref={lienzo} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
      </div>
    </Hoja>
  );
}
