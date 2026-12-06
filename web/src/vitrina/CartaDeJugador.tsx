import { createElement, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import Tilt, { type OnMoveParams } from 'react-parallax-tilt';
import { BadgeCheck, Flame } from 'lucide-react';
import { NOMBRE_DE_EDICION } from '@datos/carta.js';
import escudoDelClub from '../../../public/escudo.png';
import type { EdicionDeCarta } from '../datos/repositorio';
import { cn } from '../lib/cn';
import { assetUrl } from './assets';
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
import { useMovimientoReducido } from './useMovimientoReducido';
import { usePausaFueraDePantalla } from './usePausaFueraDePantalla';
import './vitrina.css';

// Inclinación máxima, en grados: suficiente para que se sienta el volumen sin marear.
const INCLINACION = 10;

// Las variables de reposo: las mismas que fija vitrina.css, así al soltar la carta el material vuelve a su lugar.
const REPOSO = { '--px': '50%', '--py': '50%', '--pointer-from-center': '0', '--tilt-x': '0deg', '--tilt-y': '0deg' } as const;

/**
 * Pasa la inclinación de Tilt a las variables del material. Tilt da cada eje en % de su máximo (−100 a 100):
 * X sale de la altura del puntero y Y, invertido, de su posición horizontal. Escribe directo en el estilo de la carta,
 * sin estado de React: se llama en cada movimiento.
 */
function escribirPuntero(el: HTMLElement | null, { tiltAngleX, tiltAngleY, tiltAngleXPercentage, tiltAngleYPercentage }: OnMoveParams) {
  if (!el) return;
  const dx = -tiltAngleYPercentage / 100;
  const dy = tiltAngleXPercentage / 100;
  el.style.setProperty('--px', `${50 + dx * 50}%`);
  el.style.setProperty('--py', `${50 + dy * 50}%`);
  el.style.setProperty('--pointer-from-center', String(Math.min(1, Math.hypot(dx, dy))));
  el.style.setProperty('--tilt-x', `${tiltAngleX}deg`);
  el.style.setProperty('--tilt-y', `${tiltAngleY}deg`);
}
function volverAlReposo(el: HTMLElement | null) {
  if (!el) return;
  for (const [clave, valor] of Object.entries(REPOSO)) el.style.setProperty(clave, valor);
}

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

/** Con `activa`, la carta va dentro de Tilt; si no, tal cual: ni un listener de puntero. */
function Inclinacion({ activa, tilt, carta, children }: { activa: boolean; tilt: RefObject<Tilt | null>; carta: RefObject<HTMLElement | null>; children: ReactNode }) {
  if (!activa) return children;
  return (
    <Tilt
      ref={tilt}
      className="vt-tilt"
      tiltMaxAngleX={INCLINACION}
      tiltMaxAngleY={INCLINACION}
      perspective={900}
      transitionSpeed={600}
      gyroscope={false}
      reset
      onMove={(p) => escribirPuntero(carta.current, p)}
    >
      {children}
    </Tilt>
  );
}

/**
 * Los méritos: hazañas que van encima del material, sin importar la calidad (SPEC §2). Cada uno sella la stat que lo
 * ganó. Hay como mucho uno activo a la vez. La cuenta es de `src/data/merito.js`; acá sólo cómo se ve.
 */
export const MERITOS = {
  'mano-caliente': { stat: 'TIR', nombre: 'Mano Caliente', detalle: '4 sesiones de tiro seguidas arriba de tu promedio' },
} as const satisfies Record<string, { stat: Atributo; nombre: string; detalle: string }>;
export type Merito = keyof typeof MERITOS;

type Props = {
  jugador: JugadorDeCarta;
  /** Edición especial de la semana (marco y etiqueta propios). Las stats son las mismas. */
  edicion?: EdicionDeCarta | null;
  /**
   * El fondo de adentro del escudo. Sin elegir, el de su edición especial o, si no tiene, el de su calidad. Uno elegido
   * se dibuja con su webp de public/fondos-carta (lo sube Tomás) y, mientras no esté, con el de `fondos.ts`.
   */
  fondo?: IdDeFondo;
  /** El subtítulo elegido (ya en palabras, «Clutch»): va en la cinta debajo del nombre, en lugar del club. */
  titulo?: string | null;
  /** La foto del jugador (URL). Sin foto, el monograma con sus iniciales. */
  foto?: string | null;
  /** El escudo del club (URL). Por defecto, el del piloto. */
  escudo?: string | null;
  /** La stat que está mostrando su «+1» ahora (la Vitrina las sube de a una). */
  subiendo?: { stat: Atributo; cuanto: number } | null;
  msDeSubida?: number;
  /**
   * La carta principal: se inclina con el puntero (o con el dedo apoyado sobre ella), su material sigue la luz y
   * los bucles de su calidad andan. Sin `vivo` (miniaturas, Inicio, lienzo) no escucha el puntero ni anima nada.
   */
  vivo?: boolean;
  /** Un mérito activo: suma su trama, el pulso del borde (sólo en la carta viva) y el sello sobre su stat. */
  merito?: Merito | null;
  /**
   * El dorso (`DorsoDeCarta`). Con él, la carta tiene dos caras y gira 180° con `girada`; sin él, es una sola cara,
   * como siempre. La cara que no se ve queda `inert`: ni el foco ni el lector de pantalla llegan a ella.
   */
  dorso?: ReactNode;
  girada?: boolean;
  /** Tocar la carta viva la da vuelta. El teclado usa el botón «Dar vuelta la carta» de la pantalla (visible con el foco). */
  alGirar?: () => void;
  className?: string;
};

/**
 * La carta del jugador, estilo FIFA/2K: un escudo con doble bisel metálico por calidad. Se dibuja en medidas
 * relativas a su ancho (cqw), así vale igual chica dentro del lienzo que sola. Las capas, de atrás para adelante:
 * fondo → acabado y mérito → foto (o iniciales) → HUD → bisel → brillo. Fondo, foto, acabado y HUD se recortan con la forma del escudo; el
 * bisel se dibuja encima, y la división (I, II, III) se ve como rombos sobre la punta.
 *
 * El OVR no viene dado: sale de los atributos y, con menos de 4 conocidos, queda «sin medir». La calidad y su
 * división (Plata II) salen sólo del OVR: no hay un campo aparte que pueda desfasarse. Cuando el OVR cruza a
 * otra división, la carta destella una vez.
 */
export function CartaDeJugador({ jugador, edicion = null, fondo, titulo = null, foto = null, escudo = escudoDelClub, subiendo = null, msDeSubida = MS_POR_SUBIDA, vivo = false, merito = null, dorso, girada = false, alGirar, className }: Props) {
  // El del sistema y el que fuerza el sandbox (MotionConfig): cualquiera de los dos frena el tilt, el giro y el destello.
  const reducido = useMovimientoReducido();
  const animada = vivo && !reducido;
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

  const carta = useRef<HTMLElement>(null);
  const tilt = useRef<Tilt>(null);
  usePausaFueraDePantalla(carta, animada);

  // Si el navegador se queda con el gesto (el dedo empezó a desplazar la pantalla), Tilt no recibe el touchend y la
  // carta quedaría torcida: se la devuelve al reposo a mano.
  function alCancelarToque() {
    tilt.current?.mainLoop(new CustomEvent('autoreset'));
    volverAlReposo(carta.current);
  }

  const valores = ORDEN_DE_STATS.map((a) => jugador.atributos[a]).filter((v): v is number => v !== null);
  const maximo = valores.length ? Math.max(...valores) : null;
  const marcas = marcasDeDivision(escalon?.division ?? null);
  const hazana = merito ? MERITOS[merito] : null;

  const frente = (
    <Inclinacion activa={animada} tilt={tilt} carta={carta}>
      <article
        ref={carta}
        aria-label={`Carta de ${jugador.nombre}`}
        data-rareza={escalon?.calidad ?? 'sin-medir'}
        data-division={escalon?.division ?? undefined}
        data-edicion={edicion ?? undefined}
        data-fondo={arte.id}
        data-vivo={vivo || undefined}
        data-reducido={reducido || undefined}
        data-merito={merito ?? undefined}
        className="vt-carta"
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
            {(fondo || arte.imagen) && <ImagenDeFondo id={arte.id} />}
            <div className="vt-arte-fundido" />
          </div>

          {/* 2 · El acabado de la calidad: textura, reflejo que sigue al puntero y una capa propia de cada calidad
              (el barrido de Plata, los destellos opuestos del Oro…). Va debajo de la foto (z-index 2 contra 3): nada de
              esto se ve a través del jugador. Las recetas están en vitrina.css. */}
          <div aria-hidden data-acabado className="vt-acabado">
            <div className="vt-acabado-textura" />
            <div className="vt-acabado-reflejo" />
            <div className="vt-acabado-extra" />
          </div>

          {/* 2b · El mérito: una trama cruzada, también debajo de la foto. No cambia
              el material: un Bronce con mérito sigue siendo Bronce. */}
          {hazana && <div aria-hidden data-capa-de-merito className="vt-merito" />}

          {/* 3 · Foto del jugador o, sin foto, el monograma con sus iniciales. */}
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

          {/* 4 · HUD, encima de todo lo de adentro (z-index 4): ni el acabado ni la foto lo tocan. */}
          <div className="vt-hud">
          {/* Etiqueta de edición, OVR, escudo del club, nombre, y la placa de stats. */}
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
            <span
              data-posicion
              className="vt-texto w-full font-titulo leading-none font-bold tracking-[.08em] whitespace-nowrap uppercase"
              style={{ fontSize: jugador.posicion.length > 9 ? '3.2cqw' : jugador.posicion.length > 7 ? '3.6cqw' : '4cqw' }}
            >
              {jugador.posicion}
            </span>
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
          {(titulo || jugador.arquetipo) && (
            <p data-cinta={titulo ? 'titulo' : 'club'} className="vt-cinta absolute left-1/2 max-w-[84%] -translate-x-1/2 truncate px-[4cqw] py-[1cqw] text-center font-titulo text-[3.6cqw] leading-none font-bold tracking-[.2em] uppercase" style={{ top: '63%' }}>
              <span className="vt-acento">{titulo || jugador.arquetipo}</span>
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
                    {/* El sello va junto a la sigla y no sobre el número: el valor se sigue leyendo entero. */}
                    {hazana?.stat === a && (
                      <span data-sello-de-merito className="vt-sello">
                        <Flame role="img" aria-label={`${hazana.nombre}: ${hazana.detalle}`} className="size-[3.4cqw]" strokeWidth={2.75} />
                      </span>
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
        </div>

        {/* 5 · Bisel: el doble borde metálico de la calidad, sus adornos y las marcas de la división. */}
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
          {hazana && <path d={BISEL_INTERIOR} data-borde-de-merito className="vt-merito-borde" strokeWidth={2.2} />}
          {ADORNOS_DEL_BISEL.map((a) => (
            <path key={a.d} d={a.d} strokeWidth={a.ancho} opacity={a.opacidad} strokeLinecap="square" style={{ stroke: a.fuerte ? 'var(--metal-hi)' : 'var(--metal-mid)' }} />
          ))}
          {marcas.map((puntos) => (
            <polygon key={puntos} points={puntos} data-marca-de-division strokeWidth={0.9} style={{ fill: 'var(--metal-hi)', stroke: 'var(--metal-lip)' }} />
          ))}
        </svg>

        {/* 6 · Brillo: el reflejo fijo y, al cambiar de división, el destello. Con la forma del escudo. */}
        <div aria-hidden className="vt-capa-de-brillo" style={{ clipPath: recorte }}>
          <div className="vt-brillo" />
          {destellos > 0 && <div key={destellos} data-destello className="vt-destello" />}
        </div>
      </article>
    </Inclinacion>
  );

  const marco = {
    style: { aspectRatio: `${CARTA_EN_LIENZO.ancho} / ${CARTA_EN_LIENZO.alto}` },
    onTouchCancel: animada ? alCancelarToque : undefined,
  };
  if (dorso === undefined) {
    return (
      <div className={cn('vt-marco', className)} {...marco}>
        {frente}
      </div>
    );
  }

  // Las dos caras comparten el lugar y gira el conjunto (`.vt-giro`); con movimiento reducido no gira: se funden.
  // El dorso usa el mismo recorte del escudo (sus defs viven en el frente, que sigue en el documento aunque no se vea).
  return (
    <div className={cn('vt-marco vt-marco-con-dorso', className)} {...marco}>
      <div
        data-giro
        data-girada={girada || undefined}
        data-reducido={reducido || undefined}
        className={cn('vt-giro', vivo && alGirar && 'cursor-pointer')}
        onClick={vivo ? alGirar : undefined}
      >
        <div data-cara="frente" className="vt-cara vt-cara-frente" inert={girada}>
          {frente}
        </div>
        <div data-cara="dorso" className="vt-cara vt-cara-dorso" inert={!girada}>
          <div role="group" aria-label={`Dorso de la carta de ${jugador.nombre}`} data-rareza={escalon?.calidad ?? 'sin-medir'} className="vt-carta">
            <div className="vt-escudo" style={{ clipPath: recorte }}>
              {dorso}
            </div>
            <svg viewBox={`0 0 ${ANCHO_DEL_ESCUDO} ${ALTO_DEL_ESCUDO}`} fill="none" aria-hidden className="vt-bisel">
              <path d={BISEL_EXTERIOR} stroke="var(--metal-mid)" strokeWidth={6.5} strokeLinejoin="miter" />
              <path d={BISEL_CANAL} stroke="#070608" strokeWidth={2.4} />
              <path d={BISEL_INTERIOR} stroke="var(--metal-hi)" strokeOpacity={0.7} strokeWidth={1.4} />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}

/** El webp del fondo de carta (elegido o con arte propio), sobre el degradado de `fondos.ts`; si no carga, se esconde y queda el degradado. */
function ImagenDeFondo({ id }: { id: IdDeFondo }) {
  const [fallida, setFallida] = useState<string | null>(null);
  if (fallida === id) return null;
  return (
    <img
      src={assetUrl('fondo_carta', id)}
      alt=""
      data-imagen-de-fondo
      draggable={false}
      decoding="async"
      onError={() => setFallida(id)}
      className="absolute inset-0 size-full object-cover"
    />
  );
}
