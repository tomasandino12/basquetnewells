import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { animate, motion, useMotionValue, useTransform } from 'motion/react';
import { Boton } from '../components/ui/button';
import { CartaDeJugador } from './CartaDeJugador';
import type { JugadorDeCarta } from './datosDePrueba';
import { frenarConfeti, lanzarConfeti } from './confeti';
import type { EdicionDeCarta } from '../datos/repositorio';
import type { IdDeFondo } from './fondos';
import { coloresDeConfeti, colorDeCalidad, mensajeDeSubida } from './mensajeDeSubida';
import { calcularOvr, type Atributos } from './ovr';
import { calidadDeOvr, nombreDeEscalon } from './rareza';
import { useMovimientoReducido } from './useMovimientoReducido';

/** Vueltas enteras de la carta antes de frenar de frente: 2 (720°) o 3 (1080°) si el salto de OVR es grande. */
const gradosDeGiro = (saltoDeOvr: number) => (saltoDeOvr >= 4 ? 1080 : 720);

/**
 * La escena de evolución (E11, pulida): cuando la carta cruza a otro escalón, se muestra a pantalla completa con la
 * carta real. Se acerca, gira con aceleración y frena; mientras está de canto (el punto ciego) cambia a la calidad y al
 * OVR nuevos, y al frenar de frente llega el confetti, el escalón en grande, el OVR que cuenta y un mensaje que festeja
 * el esfuerzo. Con movimiento reducido, la carta nueva aparece de entrada, sin giro ni confetti.
 */
export function EvolucionDeCarta({ abierta, jugador, desde, hasta, foto, fondo, escudo, edicion, titulo, alCerrar }: {
  abierta: boolean;
  /** Quién es: nombre, posición y arquetipo. Los atributos van aparte (`desde` y `hasta`). */
  jugador: Omit<JugadorDeCarta, 'atributos'>;
  /** Los atributos de la última carta vista: de ahí arranca la escena. */
  desde: Atributos;
  /** Los atributos de ahora, los que cruzaron el corte. */
  hasta: Atributos;
  foto?: string | null;
  fondo?: IdDeFondo;
  escudo?: string | null;
  edicion?: EdicionDeCarta | null;
  titulo?: string | null;
  alCerrar: () => void;
}) {
  const reducido = useMovimientoReducido();
  const ovrDesde = calcularOvr(desde) ?? 0;
  const ovrHasta = calcularOvr(hasta) ?? 0;
  const calidadAntes = calidadDeOvr(ovrDesde).calidad;
  const calidadAhora = calidadDeOvr(ovrHasta).calidad;
  const escalon = nombreDeEscalon(calidadDeOvr(ovrHasta));

  // `nueva`: ya se cambió a la carta nueva (el punto ciego); `final`: frenó de frente y salen los textos.
  const [nueva, setNueva] = useState(reducido);
  const [final, setFinal] = useState(reducido);
  const [ovrVisto, setOvrVisto] = useState(reducido ? ovrHasta : ovrDesde);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const giro = useMotionValue(0);
  const escala = useMotionValue(reducido ? 1 : 0.85);
  // La carga de energía (fase 2): una vibración corta al arrancar el impulso y un glow atado al progreso del giro.
  const temblorX = useMotionValue(0);
  const temblorZ = useMotionValue(0);
  const total = gradosDeGiro(ovrHasta - ovrDesde);
  const puntoCiego = total - 90;
  const brilloOpacidad = useTransform(giro, [0, puntoCiego], [0.15, 0.95], { clamp: true });
  const brilloEscala = useTransform(giro, [0, puntoCiego], [0.7, 1.25], { clamp: true });

  // Sin scroll del fondo mientras está abierta; al cerrar vuelve lo que había.
  useEffect(() => {
    if (!abierta) return;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = anterior;
    };
  }, [abierta]);

  useEffect(() => {
    if (!abierta) return;
    const cerrarConEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      frenarConfeti(lienzo.current);
      alCerrar();
    };
    window.addEventListener('keydown', cerrarConEscape);
    return () => window.removeEventListener('keydown', cerrarConEscape);
  }, [abierta, alCerrar]);

  useEffect(() => {
    if (!abierta) return;
    if (reducido) {
      setNueva(true);
      setFinal(true);
      setOvrVisto(ovrHasta);
      escala.set(1);
      giro.set(0);
      return;
    }
    setNueva(false);
    setFinal(false);
    setOvrVisto(ovrDesde);
    giro.set(0);
    escala.set(0.85);
    temblorX.set(0);
    temblorZ.set(0);
    // El último canto antes de frenar (`puntoCiego`): pasado ese ángulo, la carta que se ve ya es la nueva.
    let cambiada = false;
    let conteo: ReturnType<typeof animate> | null = null;
    // 1 · Acercamiento (0–0,6 s). Después, el impulso: un solo giro sobre Y, lento al arrancar y al frenar.
    const acercar = animate(escala, 1.18, { duration: 0.6, ease: 'easeOut' });
    // Entre 0,6 s y 1,0 s la carta vibra y se apaga sola, justo antes de que el giro tome velocidad.
    const vibrarX = animate(temblorX, [0, -3, 3, -2.5, 2.5, -1.5, 1.5, 0], { delay: 0.6, duration: 0.4, ease: 'linear' });
    const vibrarZ = animate(temblorZ, [0, 1.2, -1.2, 1, -1, 0.5, -0.5, 0], { delay: 0.6, duration: 0.4, ease: 'linear' });
    const girar = animate(giro, total, {
      delay: 0.6,
      duration: 1.3,
      ease: 'easeInOut',
      onUpdate: (grados) => {
        if (!cambiada && grados >= puntoCiego) {
          cambiada = true;
          setNueva(true);
        }
      },
      onComplete: () => {
        setNueva(true);
        setFinal(true);
        if (lienzo.current) void lanzarConfeti(lienzo.current, coloresDeConfeti(calidadAhora));
        conteo = animate(ovrDesde, ovrHasta, {
          duration: Math.min(0.4 + (ovrHasta - ovrDesde) * 0.15, 1.2),
          ease: 'easeOut',
          onUpdate: (v) => setOvrVisto(Math.round(v)),
          onComplete: () => setOvrVisto(ovrHasta),
        });
      },
    });
    return () => {
      acercar.stop();
      vibrarX.stop();
      vibrarZ.stop();
      girar.stop();
      conteo?.stop();
    };
  }, [abierta, reducido, ovrDesde, ovrHasta, calidadAhora, escala, giro, temblorX, temblorZ, total, puntoCiego]);

  // El foco va al botón cuando termina (o de entrada, con movimiento reducido).
  useEffect(() => {
    if (abierta && final) boton.current?.focus();
  }, [abierta, final]);

  if (!abierta) return null;

  const cerrar = () => {
    frenarConfeti(lienzo.current);
    alCerrar();
  };
  const carta = (atributos: Atributos) => (
    <CartaDeJugador jugador={{ ...jugador, atributos }} foto={foto} fondo={fondo} escudo={escudo ?? undefined} edicion={edicion} titulo={titulo} className="h-full" />
  );
  const mostrados = nueva ? hasta : desde;
  const claseHalo = 'pointer-events-none absolute top-1/2 left-1/2 size-[140%] -translate-x-1/2 -translate-y-1/2 rounded-full';
  const degradado = (calidad: typeof calidadAhora) => `radial-gradient(circle, ${colorDeCalidad(calidad)} 0%, transparent 62%)`;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tu carta subió de escalón"
      data-evolucion={calidadAhora}
      className="fixed inset-0 z-50 flex flex-col items-center justify-between overflow-hidden bg-black/90 px-6 py-8 text-white backdrop-blur-md"
    >
      {/* Arriba: la felicitación, que sale al frenar. El espacio queda reservado para que nada salte. */}
      <div className="relative z-10 flex min-h-[5.5rem] flex-col items-center gap-1 text-center">
        {final && (
          <>
            <p className="font-mono text-sm font-semibold tracking-[.18em] uppercase">¡Nuevo escalón alcanzado!</p>
            <p data-escalon className="font-titulo text-5xl leading-none font-bold uppercase">{escalon}</p>
          </>
        )}
      </div>

      <div className="relative flex w-[min(66vw,17rem,38svh)] items-center justify-center">
        {/* El glow crece con el giro hasta el punto ciego; con la carta nueva pasa al color de la calidad nueva. */}
        {!nueva && !reducido && <motion.div aria-hidden data-halo={calidadAntes} className={claseHalo} style={{ opacity: brilloOpacidad, scale: brilloEscala, background: degradado(calidadAntes) }} />}
        {(nueva || reducido) && <div aria-hidden data-halo={calidadAhora} className={claseHalo} style={{ opacity: 0.55, background: degradado(calidadAhora) }} />}
        <motion.div className="relative w-full" style={{ scale: escala, x: reducido ? 0 : temblorX, rotateZ: reducido ? 0 : temblorZ, perspective: 1200 }}>
          <motion.div className="relative w-full" style={{ rotateY: giro, transformStyle: 'preserve-3d' }}>
            {/* De frente, la carta. Su copia, girada 180°, tapa el dorso: así nunca se ve al revés. */}
            <div data-cara="frente" style={{ backfaceVisibility: 'hidden' }}>{carta(mostrados)}</div>
            <div data-cara="copia" aria-hidden inert style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)', position: 'absolute', inset: 0 }}>
              {carta(mostrados)}
            </div>
          </motion.div>
        </motion.div>
        {final && !reducido && (
          <motion.div
            aria-hidden
            data-flash
            className="pointer-events-none absolute top-1/2 left-1/2 size-[160%] -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ background: 'radial-gradient(closest-side, rgba(255,255,255,.85) 0%, rgba(255,255,255,.4) 35%, rgba(255,255,255,.1) 70%, transparent 100%)' }}
            initial={{ opacity: 0.9 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
          />
        )}
      </div>

      <div className="relative z-10 flex w-full max-w-sm flex-col items-center gap-3 text-center">
        <div className="flex min-h-[7.5rem] flex-col items-center gap-2">
          {final && (
            <>
              {/* El número cuenta en pantalla; el lector de pantalla oye sólo el resultado, una vez. */}
              <p aria-hidden className="flex items-baseline gap-2 font-titulo leading-none font-bold tabular-nums">
                <span className="text-xl text-white/70">OVR</span>
                <span className="text-5xl">{ovrVisto}</span>
                {ovrVisto === ovrHasta && ovrHasta > ovrDesde && <span className="font-mono text-lg font-semibold text-sube">+{ovrHasta - ovrDesde}</span>}
              </p>
              <p className="text-sm text-white/85">{mensajeDeSubida(ovrHasta)}</p>
            </>
          )}
        </div>
        <p role="status" className="sr-only">
          {final && `Tu carta ya es ${escalon}, con OVR ${ovrHasta}. ${mensajeDeSubida(ovrHasta)}`}
        </p>
        <Boton ref={boton} onClick={cerrar} className="w-full">
          SEGUIR ENTRENANDO
        </Boton>
      </div>

      {/* El confetti cae sobre toda la escena, sin tapar los toques. */}
      <canvas ref={lienzo} aria-hidden className="pointer-events-none absolute inset-0 z-20 size-full" />
    </div>,
    document.body,
  );
}
