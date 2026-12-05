import type { CSSProperties, HTMLAttributes, ReactNode, Ref } from 'react';
import type { StickerEnEscenario } from '../datos/repositorio';
import { cn } from '../lib/cn';
import { FONDO_POR_DEFECTO, stickerPorId, type Fondo } from './catalogo';
import { ladoDe } from './escenarioLibre';
import { ImagenDeSticker } from './ImagenDeSticker';
import { CARTA_EN_LIENZO, PROPORCION_DEL_LIENZO } from './lienzo';
import type { Reflectores } from './reflectores';

type Props = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /**
   * El fondo del escenario. Sin reflectores, si no se elige es la cancha de parquet (el lienzo del laboratorio). Con
   * reflectores, null o sin pasar es «sin fondo»: la carta flota y sólo la alumbran ellos, como antes de poder elegir.
   */
  fondo?: Fondo | null;
  /** Los haces de luz del escalón (Tu Carrera). Van encima del fondo, si lo hay. */
  reflectores?: Reflectores;
  /** La carta: se ubica con las medidas de `lienzo.ts`, las mismas que usan las zonas protegidas de los stickers. */
  carta: ReactNode;
  /** Los stickers pegados, quietos y sin eventos: siempre detrás de la carta. Un id que el catálogo no conoce no se dibuja. */
  stickers?: readonly StickerEnEscenario[];
  /** En vez de `stickers`: la capa que arma el editor (los mismos stickers, pero que se arrastran). */
  capaDeStickers?: ReactNode;
  /** Personalizando: la carta baja su opacidad y deja pasar el dedo, así se ve y se agarra lo que asoma detrás. */
  editando?: boolean;
  /** Lo que va encima de todo, también de la carta (los controles del sticker elegido, el lienzo del laboratorio). */
  children?: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

/**
 * El escenario de la carta, por capas: el fondo y los reflectores; los stickers (z-10), que viven siempre por debajo
 * de la carta y pueden asomar detrás del borde del escudo sin tapar nunca la foto, el nombre, el OVR ni los stats; la
 * carta (z-20); y lo que va encima (z-30). Lo comparten la Vitrina del jugador, el editor y el lienzo del laboratorio,
 * así el lugar de la carta no puede desfasarse.
 */
export function EscenarioDeCarta({ fondo, reflectores, carta, stickers = [], capaDeStickers, editando = false, children, className, style, ref, ...resto }: Props) {
  const elegido = reflectores ? (fondo ?? null) : (fondo ?? FONDO_POR_DEFECTO);
  return (
    <div
      ref={ref}
      data-fondo-de-escenario={elegido?.id}
      className={cn(
        'relative isolate w-full overflow-hidden',
        reflectores && 'vt-escenario-luz',
        elegido && cn('rounded-[0.6875rem] border border-linea', elegido.clase),
        className,
      )}
      style={{ aspectRatio: PROPORCION_DEL_LIENZO, ...style }}
      {...resto}
    >
      {reflectores && <LucesDelEscenario reflectores={reflectores} />}
      <div className="absolute inset-0 z-10 isolate">
        {capaDeStickers ??
          stickers.map((p) => {
            const sticker = stickerPorId(p.stickerId);
            // Quietos a propósito: el escenario rodea una carta que ya brilla y se inclina; otro movimiento compite con ella.
            return sticker ? (
              <div key={p.instanceId} data-sticker-pegado={p.stickerId} className="pointer-events-none absolute" style={estiloDePegado(p)}>
                <ImagenDeSticker sticker={sticker} holo={p.variante === 'holo'} />
              </div>
            ) : null;
          })}
      </div>
      <div
        className={cn('vt-carta-en-escenario absolute z-20', editando && 'vt-carta-editando')}
        style={{ left: `${CARTA_EN_LIENZO.x}%`, top: `${CARTA_EN_LIENZO.y}%`, width: `${CARTA_EN_LIENZO.ancho}%`, height: `${CARTA_EN_LIENZO.alto}%` }}
      >
        {carta}
      </div>
      {children && <div className="pointer-events-none absolute inset-0 z-30 *:pointer-events-auto">{children}</div>}
    </div>
  );
}

/** Dónde y cómo va un sticker pegado: su centro en % del escenario, girado y a su escala, en su capa. */
export function estiloDePegado(p: Pick<StickerEnEscenario, 'xPct' | 'yPct' | 'rotation' | 'scale' | 'zIndex'>): CSSProperties {
  return {
    left: `${p.xPct}%`,
    top: `${p.yPct}%`,
    width: `${ladoDe(p.scale)}%`,
    aspectRatio: 1,
    zIndex: p.zIndex,
    transform: `translate(-50%, -50%) rotate(${p.rotation}deg)`,
  };
}

/** Los haces y el halo, detrás de la carta. Decorado puro: `aria-hidden`, sin eventos. */
function LucesDelEscenario({ reflectores }: { reflectores: Reflectores }) {
  const { color, colorSecundario, haces, intensidad, halo, pulso } = reflectores;
  const estilo = { '--luz': color, '--luz-2': colorSecundario ?? color, '--luz-fuerza': intensidad } as CSSProperties;
  return (
    <div aria-hidden className="vt-luces pointer-events-none absolute inset-0" style={estilo}>
      {halo && <span className={cn('vt-luz-halo', pulso && 'vt-luz-pulso')} />}
      <span className="vt-luz-haz vt-luz-haz-izq" />
      {haces === 2 && <span className="vt-luz-haz vt-luz-haz-der" />}
    </div>
  );
}
