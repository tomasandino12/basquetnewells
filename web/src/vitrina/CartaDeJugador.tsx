import { createElement, useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { BadgeCheck } from 'lucide-react';
import { NOMBRE_DE_EDICION } from '@datos/carta.js';
import escudoDelClub from '../../../public/escudo.png';
import type { EdicionDeCarta } from '../datos/repositorio';
import { cn } from '../lib/cn';
import type { JugadorDeCarta } from './datosDePrueba';
import {
  ADORNOS_DEL_BISEL,
  ALTO_DEL_ESCUDO,
  ANCHO_DEL_ESCUDO,
  BISEL_CANAL,
  BISEL_EXTERIOR,
  BISEL_INTERIOR,
  RECORTE_DEL_ESCUDO,
  marcasDeDivision,
} from './escudoDeCarta';
import { degradadoDeFondo, fondoDeCartaPorId, fondoPorDefecto, type IdDeFondo } from './fondos';
import { CARTA_EN_LIENZO, FOTO_EN_CARTA, OVR_EN_CARTA, STATS_EN_CARTA } from './lienzo';
import type { Rect } from './colision';
import { NOMBRE_DE_ATRIBUTO, VALIDADOS_POR_EL_PROFE, calcularOvr, type Atributo } from './ovr';
import { calidadDeOvr, nombreDeEscalon } from './rareza';
import { MS_POR_SUBIDA, SubidaDeStat } from './SubidaDeStat';
import './vitrina.css';

// Inclinación máxima, en grados: suficiente para que se sienta el volumen sin marear.
const INCLINACION = 10;

// Cada bloque se ubica con los mismos % que usa el lienzo para proteger esas zonas (lienzo.ts).
const ubicar = (r: Rect): CSSProperties => ({ left: `${r.x}%`, top: `${r.y}%`, width: `${r.ancho}%`, height: `${r.alto}%` });

// Dos columnas de tres, como las de FIFA: `88 CON │ 92 TIR`. Es una permutación de ATRIBUTOS (lo vigila el test).
export const ORDEN_DE_STATS: readonly Atributo[] = ['CON', 'TIR', 'TEC', 'FIS', 'TAC', 'ACT'];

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
  /** El fondo de adentro del escudo. Sin elegir, el de su edición especial o, si no tiene, el de su calidad. */
  fondo?: IdDeFondo;
  /** La foto del jugador (URL). Sin foto, el monograma con sus iniciales. */
  foto?: string | null;
  /** El escudo del club (URL). Por defecto, el del piloto. */
  escudo?: string | null;
  /** La stat que está mostrando su «+1» ahora (la Vitrina las sube de a una). */
  subiendo?: { stat: Atributo; cuanto: number } | null;
  msDeSubida?: number;
  className?: string;
};

/**
 * La carta del jugador, estilo FIFA/2K: un escudo con doble bisel metálico por calidad. Se dibuja en medidas
 * relativas a su ancho (cqw), así vale igual chica dentro del lienzo que sola. Las capas, de atrás para adelante:
 * fondo → foto (o iniciales) → HUD → bisel → brillo. Fondo, foto y HUD se recortan con la forma del escudo; el
 * bisel se dibuja encima, y la división (I, II, III) se ve como rombos sobre la punta.
 *
 * El OVR no viene dado: sale de los atributos y, con menos de 4 conocidos, queda «sin medir». La calidad y su
 * división (Plata II) salen sólo del OVR: no hay un campo aparte que pueda desfasarse. Cuando el OVR cruza a
 * otra división, la carta destella una vez.
 */
export function CartaDeJugador({ jugador, edicion = null, fondo, foto = null, escudo = escudoDelClub, subiendo = null, msDeSubida = MS_POR_SUBIDA, className }: Props) {
  const reducido = useReducedMotion();
  const ovr = calcularOvr(jugador.atributos);
  const escalon = ovr === null ? null : calidadDeOvr(ovr);
  const claveDeEscalon = escalon ? `${escalon.calidad}-${escalon.division ?? 0}` : null;
  const arte = fondoDeCartaPorId(fondo ?? fondoPorDefecto(escalon?.calidad ?? null, edicion));

  // Los ids de las defs tienen que ser únicos por carta (en el lienzo y en la Vitrina puede haber varias).
  const id = useId().replace(/:/g, '');
  const recorte = `url(#${id}-recorte)`;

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

  const valores = ORDEN_DE_STATS.map((a) => jugador.atributos[a]).filter((v): v is number => v !== null);
  const maximo = valores.length ? Math.max(...valores) : null;
  const marcas = marcasDeDivision(escalon?.division ?? null);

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
        data-fondo={arte.id}
        className="vt-carta"
        style={reducido ? undefined : { rotateX, rotateY }}
      >
        {/* El recorte del escudo, en coordenadas normalizadas: lo comparten las capas de adentro y el brillo. */}
        <svg width="0" height="0" aria-hidden className="pointer-events-none absolute">
          <defs>
            <clipPath id={`${id}-recorte`} clipPathUnits="objectBoundingBox">
              <path d={RECORTE_DEL_ESCUDO} />
            </clipPath>
          </defs>
        </svg>

        <div className="vt-escudo" style={{ clipPath: recorte }}>
          {/* 1 · Fondo: el degradado, la trama nítida y el fundido hacia la placa de abajo. */}
          <div aria-hidden data-fondo-de-carta={arte.id} className="vt-arte" style={{ background: degradadoDeFondo(arte) }}>
            <svg viewBox={`0 0 ${ANCHO_DEL_ESCUDO} ${ALTO_DEL_ESCUDO}`} preserveAspectRatio="none" fill="none" className="absolute inset-0 size-full">
              {arte.formas.map((forma, i) => createElement(forma.tipo, { key: i, ...forma.atributos }))}
            </svg>
            <div className="vt-arte-fundido" />
          </div>

          {/* 2 · Foto del jugador o, sin foto, el monograma con sus iniciales. */}
          <div data-zona="foto" className="absolute flex items-center justify-center" style={ubicar(FOTO_EN_CARTA)}>
            {foto ? (
              <img src={foto} alt="" data-foto draggable={false} decoding="async" referrerPolicy="no-referrer" className="vt-foto" />
            ) : (
              <div data-monograma className="relative grid aspect-square w-[62%] place-items-center">
                <svg aria-hidden viewBox="0 0 180 180" fill="none" className="absolute inset-0 size-full">
                  <polygon points="90,8 160,48 160,132 90,172 20,132 20,48" className="vt-monograma-fondo" strokeWidth={2.5} />
                  <polygon points="90,18 150,53 150,127 90,162 30,127 30,53" fill="none" stroke="#fff" strokeOpacity={0.24} strokeWidth={1} />
                </svg>
                <span aria-hidden className="vt-monograma relative font-titulo text-[18cqw] leading-none font-bold tracking-[.04em]">{iniciales(jugador.nombre)}</span>
              </div>
            )}
          </div>

          {/* 3 · HUD: etiqueta de edición, OVR, escudo del club, nombre, y la placa de stats. */}
          {edicion && (
            <p data-etiqueta-de-edicion className="vt-etiqueta absolute left-1/2 -translate-x-1/2 rounded-[1.2cqw] px-[3cqw] py-[.8cqw] font-titulo text-[3.8cqw] leading-none font-bold tracking-[.14em] whitespace-nowrap uppercase" style={{ top: '4.2%' }}>
              {NOMBRE_DE_EDICION[edicion]}
            </p>
          )}

          <div data-zona="ovr" className="vt-riel absolute flex flex-col items-center text-center" style={ubicar(OVR_EN_CARTA)}>
            <div role="group" aria-label={ovr === null ? 'OVR sin medir' : `OVR ${ovr}`} className="flex flex-col items-center">
              {ovr === null ? (
                <span aria-hidden className="vt-ovr font-mono text-[13cqw] leading-none font-semibold tabular-nums">—</span>
              ) : (
                <span className="vt-ovr font-mono text-[15cqw] leading-none font-semibold tabular-nums">{ovr}</span>
              )}
              <span aria-hidden className="vt-acento font-titulo text-[3.8cqw] leading-none font-bold tracking-[.22em] uppercase">OVR</span>
            </div>
            <i aria-hidden className="vt-hilo my-[1.2cqw] h-[.5cqw] w-[10cqw]" />
            <span className="vt-texto w-full truncate font-titulo text-[4cqw] leading-none font-bold tracking-[.08em] uppercase">{jugador.posicion}</span>
            <i aria-hidden className="my-[1.2cqw] h-px w-[7cqw] bg-white/30" />
            <span className="vt-acento w-full truncate font-titulo text-[3.4cqw] leading-none font-semibold tracking-[.1em] uppercase">
              {escalon ? nombreDeEscalon(escalon) : 'Sin medir'}
            </span>
          </div>

          <div aria-hidden className="vt-escudo-del-club absolute flex items-center justify-center" style={{ right: '6%', top: '9.5%', width: '14%', aspectRatio: '1' }}>
            {escudo && <img src={escudo} alt="" draggable={false} decoding="async" className="size-[78%] object-contain" />}
          </div>

          <p className="vt-texto absolute truncate text-center font-titulo text-[8.2cqw] leading-none font-bold tracking-[.07em] uppercase" style={{ left: '8%', width: '84%', top: '56%' }}>
            {jugador.nombre}
          </p>
          {jugador.arquetipo && (
            <p className="vt-cinta absolute left-1/2 max-w-[84%] -translate-x-1/2 truncate px-[4cqw] py-[1cqw] text-center font-titulo text-[3.6cqw] leading-none font-bold tracking-[.2em] uppercase" style={{ top: '63%' }}>
              <span className="vt-acento">{jugador.arquetipo}</span>
            </p>
          )}

          <dl data-placa-de-stats data-zona="stats" className="vt-placa absolute m-0 grid grid-cols-2 grid-rows-3 content-center gap-x-[3cqw]" style={ubicar(STATS_EN_CARTA)}>
            {ORDEN_DE_STATS.map((a) => {
              const valor = jugador.atributos[a];
              return (
                <div key={a} data-stat={a} className="vt-stat relative flex flex-row-reverse items-center justify-center gap-[2cqw]" data-maximo={valor !== null && valor === maximo ? '' : undefined}>
                  <dt className="vt-texto-sub flex items-center gap-[.8cqw] font-titulo text-[4.4cqw] leading-none font-bold tracking-[.14em] uppercase">
                    <span aria-hidden>{a}</span>
                    <span className="sr-only">{NOMBRE_DE_ATRIBUTO[a]}</span>
                    {VALIDADOS_POR_EL_PROFE.includes(a) && (
                      <BadgeCheck role="img" aria-label="Validado por el profe" className="vt-acento size-[4cqw] shrink-0" strokeWidth={2.5} />
                    )}
                  </dt>
                  <dd className="vt-stat-valor m-0 min-w-[2ch] text-right font-mono text-[9cqw] leading-none font-semibold tabular-nums">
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
        </div>

        {/* 4 · Bisel: el doble borde metálico de la calidad, sus adornos y las marcas de la división. */}
        <svg data-bisel viewBox={`0 0 ${ANCHO_DEL_ESCUDO} ${ALTO_DEL_ESCUDO}`} fill="none" aria-hidden className="vt-bisel">
          <defs>
            <linearGradient id={`${id}-ext`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style={{ stopColor: 'var(--metal-hi)' }} />
              <stop offset="28%" style={{ stopColor: 'var(--metal-mid)' }} />
              <stop offset="52%" style={{ stopColor: 'var(--metal-hi)' }} />
              <stop offset="78%" style={{ stopColor: 'var(--metal-dark)' }} />
              <stop offset="100%" style={{ stopColor: 'var(--metal-mid)' }} />
            </linearGradient>
            <linearGradient id={`${id}-int`} x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" style={{ stopColor: 'var(--metal-hi)', stopOpacity: 0.95 }} />
              <stop offset="50%" style={{ stopColor: 'var(--metal-mid)', stopOpacity: 0.45 }} />
              <stop offset="100%" style={{ stopColor: 'var(--metal-hi)', stopOpacity: 0.88 }} />
            </linearGradient>
          </defs>
          <path d={BISEL_EXTERIOR} className="vt-bisel-ext" stroke={`url(#${id}-ext)`} strokeWidth={6.5} strokeLinejoin="miter" />
          <path d={BISEL_CANAL} stroke="#070608" strokeWidth={2.4} />
          <path d={BISEL_INTERIOR} stroke={`url(#${id}-int)`} strokeWidth={1.4} />
          {edicion && <path d={BISEL_INTERIOR} data-bisel-de-edicion className="vt-bisel-ed" strokeWidth={3.2} />}
          {ADORNOS_DEL_BISEL.map((a) => (
            <path key={a.d} d={a.d} strokeWidth={a.ancho} opacity={a.opacidad} strokeLinecap="square" style={{ stroke: a.fuerte ? 'var(--metal-hi)' : 'var(--metal-mid)' }} />
          ))}
          {marcas.map((puntos) => (
            <polygon key={puntos} points={puntos} data-marca-de-division strokeWidth={0.9} style={{ fill: 'var(--metal-hi)', stroke: 'var(--metal-lip)' }} />
          ))}
        </svg>

        {/* 5 · Brillo: el reflejo fijo y, al cambiar de división, el destello. Con la forma del escudo. */}
        <div aria-hidden className="vt-capa-de-brillo" style={{ clipPath: recorte }}>
          <div className="vt-brillo" />
          {destellos > 0 && <div key={destellos} data-destello className="vt-destello" />}
        </div>
      </motion.article>
    </div>
  );
}

