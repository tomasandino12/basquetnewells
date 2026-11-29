import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { BadgeCheck } from 'lucide-react';
import { NOMBRE_DE_EDICION } from '@datos/carta.js';
import type { EdicionDeCarta } from '../datos/repositorio';
import { cn } from '../lib/cn';
import type { JugadorDeCarta } from './datosDePrueba';
import { AVATAR_EN_CARTA, CARTA_EN_LIENZO, OVR_EN_CARTA, STATS_EN_CARTA } from './lienzo';
import type { Rect } from './colision';
import { ATRIBUTOS, NOMBRE_DE_ATRIBUTO, VALIDADOS_POR_EL_PROFE, calcularOvr, type Atributo } from './ovr';
import { calidadDeOvr, nombreDeEscalon } from './rareza';
import { MS_POR_SUBIDA, SubidaDeStat } from './SubidaDeStat';
import './vitrina.css';

// Inclinación máxima, en grados: suficiente para que se sienta el volumen sin marear.
const INCLINACION = 10;

// Cada bloque se ubica con los mismos % que usa el lienzo para proteger esas zonas (lienzo.ts).
const ubicar = (r: Rect): CSSProperties => ({ left: `${r.x}%`, top: `${r.y}%`, width: `${r.ancho}%`, height: `${r.alto}%` });

const iniciales = (nombre: string): string =>
  nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

type Props = {
  jugador: JugadorDeCarta;
  /** Edición especial de la semana (marco y etiqueta propios). Las stats son las mismas. */
  edicion?: EdicionDeCarta | null;
  /** La stat que está mostrando su «+1» ahora (la Vitrina las sube de a una). */
  subiendo?: { stat: Atributo; cuanto: number } | null;
  msDeSubida?: number;
  className?: string;
};

/**
 * La carta del jugador, estilo FIFA/2K. Se dibuja en medidas relativas a su ancho (cqw), así vale igual
 * chica dentro del lienzo que sola. El OVR no viene dado: sale de los atributos y, con menos de 4 conocidos,
 * queda «sin medir». La calidad y su división (Plata II) y el acabado salen sólo del OVR: no hay un campo
 * aparte que pueda desfasarse. Cuando el OVR cruza a otra división, el marco destella una vez. Sin foto del
 * menor: avatar con iniciales.
 */
export function CartaDeJugador({ jugador, edicion = null, subiendo = null, msDeSubida = MS_POR_SUBIDA, className }: Props) {
  const reducido = useReducedMotion();
  const ovr = calcularOvr(jugador.atributos);
  const escalon = ovr === null ? null : calidadDeOvr(ovr);
  const claveDeEscalon = escalon ? `${escalon.calidad}-${escalon.division ?? 0}` : null;

  // El destello del cambio de división: arranca sólo cuando la clave cambia (no en el primer cuadro) y, con
  // movimiento reducido, no hay: sólo cambia el marco.
  const claveAnterior = useRef(claveDeEscalon);
  const [destellos, setDestellos] = useState(0);
  useEffect(() => {
    if (claveAnterior.current === claveDeEscalon) return;
    claveAnterior.current = claveDeEscalon;
    if (!reducido && claveDeEscalon) setDestellos((n) => n + 1);
  }, [claveDeEscalon, reducido]);

  const inclinX = useMotionValue(0);
  const inclinY = useMotionValue(0);
  const rotateX = useSpring(inclinX, { stiffness: 220, damping: 22 });
  const rotateY = useSpring(inclinY, { stiffness: 220, damping: 22 });

  // Con el dedo la carta no se inclina: el gesto es de desplazar la pantalla.
  function alMover(e: PointerEvent<HTMLDivElement>) {
    if (reducido || e.pointerType === 'touch') return;
    const caja = e.currentTarget.getBoundingClientRect();
    if (caja.width === 0 || caja.height === 0) return;
    inclinY.set(((e.clientX - caja.left) / caja.width - 0.5) * 2 * INCLINACION);
    inclinX.set(-((e.clientY - caja.top) / caja.height - 0.5) * 2 * INCLINACION);
  }
  function alSalir() {
    inclinX.set(0);
    inclinY.set(0);
  }

  return (
    <div
      className={cn('vt-marco', className)}
      style={{ aspectRatio: `${CARTA_EN_LIENZO.ancho} / ${CARTA_EN_LIENZO.alto}`, perspective: 900 }}
      onPointerMove={alMover}
      onPointerLeave={alSalir}
    >
      <motion.article
        aria-label={`Carta de ${jugador.nombre}`}
        data-rareza={escalon?.calidad ?? 'sin-medir'}
        data-division={escalon?.division ?? undefined}
        data-edicion={edicion ?? undefined}
        className="vt-carta"
        style={reducido ? undefined : { rotateX, rotateY }}
      >
        <div aria-hidden className="vt-brillo" />
        {destellos > 0 && <div key={destellos} aria-hidden data-destello className="vt-destello" />}
        {edicion && (
          <p data-etiqueta-de-edicion className="vt-etiqueta absolute top-0 left-1/2 z-10 -translate-x-1/2 rounded-b-[1.6cqw] px-[3cqw] py-[.8cqw] font-titulo text-[3.8cqw] leading-none font-bold tracking-[.14em] whitespace-nowrap uppercase">
            {NOMBRE_DE_EDICION[edicion]}
          </p>
        )}

        <div role="group" aria-label={ovr === null ? 'OVR sin medir' : `OVR ${ovr}`} className="absolute flex flex-col items-center justify-center" style={ubicar(OVR_EN_CARTA)}>
          {ovr === null ? (
            <span aria-hidden className="font-mono text-[13cqw] leading-none font-semibold tabular-nums">—</span>
          ) : (
            <span className="font-mono text-[15cqw] leading-none font-semibold tabular-nums">{ovr}</span>
          )}
          <span aria-hidden className="font-titulo text-[4.4cqw] leading-none font-bold tracking-[.2em] uppercase">OVR</span>
        </div>

        <div className="absolute flex flex-col items-center gap-[1cqw] text-center" style={{ left: `${OVR_EN_CARTA.x}%`, top: `${OVR_EN_CARTA.y + OVR_EN_CARTA.alto + 1}%`, width: `${OVR_EN_CARTA.ancho}%` }}>
          <span className="w-full truncate font-titulo text-[5cqw] leading-none font-bold tracking-[.12em] uppercase">{jugador.posicion}</span>
          <span className="w-full truncate font-titulo text-[3.4cqw] leading-none font-semibold tracking-[.1em] uppercase" style={{ color: 'var(--rz-acento)' }}>
            {escalon ? nombreDeEscalon(escalon) : 'Sin medir'}
          </span>
        </div>

        <div className="absolute flex items-center justify-center" style={ubicar(AVATAR_EN_CARTA)}>
          <div className="vt-avatar grid aspect-square h-full place-items-center">
            <span aria-hidden className="font-titulo text-[17cqw] leading-none font-bold tracking-[.04em]">{iniciales(jugador.nombre)}</span>
          </div>
        </div>

        <p className="absolute truncate text-center font-titulo text-[8.4cqw] leading-none font-bold tracking-[.06em] uppercase" style={{ left: '6%', width: '88%', top: '48.5%' }}>
          {jugador.nombre}
        </p>
        <p className="absolute truncate text-center font-titulo text-[4.2cqw] leading-none font-semibold tracking-[.18em] uppercase" style={{ left: '6%', width: '88%', top: '58.5%', color: 'var(--rz-acento)' }}>
          {jugador.arquetipo}
        </p>
        <div aria-hidden className="vt-linea absolute h-px" style={{ left: '8%', width: '84%', top: '64.5%' }} />

        <dl className="absolute m-0 grid grid-cols-3 grid-rows-2 gap-x-[2cqw]" style={ubicar(STATS_EN_CARTA)}>
          {ATRIBUTOS.map((a) => {
            const valor = jugador.atributos[a];
            return (
              <div key={a} className="relative flex flex-col-reverse items-center justify-center gap-[.6cqw]">
                <dt className="flex items-center gap-[.8cqw] font-titulo text-[4.2cqw] leading-none font-bold tracking-[.14em] uppercase">
                  <span aria-hidden>{a}</span>
                  <span className="sr-only">{NOMBRE_DE_ATRIBUTO[a]}</span>
                  {VALIDADOS_POR_EL_PROFE.includes(a) && (
                    <BadgeCheck role="img" aria-label="Validado por el profe" className="size-[4cqw] shrink-0" style={{ color: 'var(--rz-acento)' }} strokeWidth={2.5} />
                  )}
                </dt>
                <dd className="m-0 font-mono text-[8.6cqw] leading-none font-semibold tabular-nums">
                  {valor ?? (
                    <>
                      <span aria-hidden>—</span>
                      <span className="sr-only">sin medir</span>
                    </>
                  )}
                </dd>
                {subiendo?.stat === a && <SubidaDeStat cuanto={subiendo.cuanto} ms={msDeSubida} />}
              </div>
            );
          })}
        </dl>
      </motion.article>
    </div>
  );
}
