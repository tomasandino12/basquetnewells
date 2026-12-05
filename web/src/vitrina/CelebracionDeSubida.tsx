import { useEffect, useRef, useState } from 'react';
import { animate } from 'motion/react';
import { TrendingUp } from 'lucide-react';
import { Boton } from '../components/ui/button';
import { Hoja } from '../components/ui/sheet';
import { frenarConfeti, lanzarConfeti } from './confeti';
import { calidadDeOvr, nombreDeEscalon, type Rareza } from './rareza';
import { useMovimientoReducido } from './useMovimientoReducido';

// Los colores del confetti, los del metal de cada calidad (decorado, como los metales de vitrina.css). Rojinegro usa
// el rojo del club leído de la página: otro club, otro rojo. Tonos medios: se ven sobre la hoja crema y la oscura.
const CONFETI: Record<Rareza, string[]> = {
  bronce: ['#C9824A', '#9A5A2C', '#E0A36B'],
  plata: ['#A9B1BA', '#7D8690', '#4E565F'],
  oro: ['#D9A521', '#B07A0B', '#F2C14E'],
  club: ['club', '#F2C14E', '#111111'],
  leyenda: ['#C9B8FF', '#F2C14E', '#111111'],
};
const coloresDeConfeti = (calidad: Rareza): string[] => {
  const club = getComputedStyle(document.documentElement).getPropertyValue('--club').trim() || '#E30613';
  return CONFETI[calidad].map((c) => (c === 'club' ? club : c));
};

/**
 * El festejo de subir de escalón (E11): una hoja limpia con el escalón nuevo y el OVR que cuenta de `desde` a `hasta`,
 * y el confetti al llegar. Ya no hay sobre que rasgar: el sobre de hito, si la base lo dio, se ofrece aparte en Tu
 * Carrera («Ganaste un Sobre…»), con los premios de verdad. Con movimiento reducido, el número nuevo de entrada y sin
 * confetti.
 */
export function CelebracionDeSubida({ abierta, desde, hasta, alCerrar }: {
  abierta: boolean;
  /** El OVR de la última carta vista: de ahí arranca el conteo. */
  desde: number;
  /** El OVR de ahora, el que cruzó el corte. */
  hasta: number;
  alCerrar: () => void;
}) {
  const reducido = useMovimientoReducido();
  const { calidad } = calidadDeOvr(hasta);
  const escalon = nombreDeEscalon(calidadDeOvr(hasta));
  const [ovrVisto, setOvrVisto] = useState(reducido ? hasta : desde);
  const [contado, setContado] = useState(reducido);
  const lienzo = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!abierta) return;
    if (reducido) {
      setOvrVisto(hasta);
      setContado(true);
      return;
    }
    setOvrVisto(desde);
    setContado(false);
    // Un respiro para que la hoja termine de subir antes de contar.
    const pasos = Math.max(1, hasta - desde);
    const control = animate(desde, hasta, {
      delay: 0.35,
      duration: Math.min(0.5 + pasos * 0.18, 1.6),
      ease: 'easeOut',
      onUpdate: (v) => setOvrVisto(Math.round(v)),
      onComplete: () => {
        setOvrVisto(hasta);
        setContado(true);
        if (lienzo.current) void lanzarConfeti(lienzo.current, coloresDeConfeti(calidad));
      },
    });
    return () => control.stop();
  }, [abierta, desde, hasta, reducido, calidad]);

  const cerrar = () => {
    frenarConfeti(lienzo.current);
    alCerrar();
  };

  return (
    <Hoja abierta={abierta} alCambiar={(a) => !a && cerrar()} titulo="Subiste de escalón" descripcion={`Tu carta pasó a ${escalon}.`} etiquetaCerrar="Cerrar">
      <div data-celebracion={calidad} className="relative flex flex-col items-center gap-3 overflow-hidden px-6 pt-10 pb-6 text-center">
        <span aria-hidden className="grid size-14 place-items-center rounded-full bg-sube-fondo text-sube">
          <TrendingUp className="size-7" strokeWidth={2.4} />
        </span>
        <p className="font-mono text-xs tracking-wide text-gris uppercase">Subiste de escalón</p>
        <p className="font-titulo text-5xl leading-none font-bold uppercase">{escalon}</p>
        {/* El número cuenta en pantalla; el lector de pantalla oye sólo el resultado, una vez. */}
        <p aria-hidden className="flex items-baseline gap-2 font-titulo leading-none font-bold tabular-nums">
          <span className="text-2xl text-gris">OVR</span>
          <span className="text-6xl">{ovrVisto}</span>
          {contado && hasta > desde && <span className="font-mono text-lg font-semibold text-sube">+{hasta - desde}</span>}
        </p>
        <p role="status" className="min-h-6 text-sm text-gris">
          {contado && `Tu carta ya es ${escalon}, con OVR ${hasta}. Seguí sumando para el próximo.`}
        </p>
        <Boton onClick={cerrar} className="mt-2 w-full">
          Seguir
        </Boton>
        {/* El confetti cae sobre toda la hoja, sin tapar los toques. */}
        <canvas ref={lienzo} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
      </div>
    </Hoja>
  );
}
