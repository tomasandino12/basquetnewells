import { nombreDeReconocimiento } from '@datos/reconocimientos.js';
import type { HitoDeCarta, ReconocimientoPropio } from '../datos/repositorio';
import type { Sticker } from './catalogo';
import { ImagenDeSticker } from './ImagenDeSticker';
import { calidadDeOvr, nombreDeEscalon } from './rareza';

// Entran los 3 hitos más nuevos: el dorso tiene el tamaño de la carta y no se desplaza.
const HITOS_A_LA_VISTA = 3;

const semanaDel = (lunes: string) =>
  new Date(`${lunes}T12:00:00Z`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Cuántas medallas de cada tipo, de la que más tiene a la que menos (a igual cantidad, por nombre). */
export function medallasPorTipo(reconocimientos: readonly ReconocimientoPropio[]): { nombre: string; cuantas: number }[] {
  const cuenta = new Map<string, number>();
  for (const r of reconocimientos) {
    const nombre = nombreDeReconocimiento(r.tipo) ?? 'Reconocimiento';
    cuenta.set(nombre, (cuenta.get(nombre) ?? 0) + 1);
  }
  return [...cuenta].map(([nombre, cuantas]) => ({ nombre, cuantas })).sort((a, b) => b.cuantas - a.cuantas || a.nombre.localeCompare(b.nombre, 'es'));
}

type Props = {
  /** El OVR que muestra el frente: el dorso no calcula otro. Null es «sin medir». */
  ovr: number | null;
  /** Días seguidos; null si no hay asistencia todavía (no se muestra un 0 inventado). */
  racha: number | null;
  puntos: number | null;
  reconocimientos: readonly ReconocimientoPropio[];
  /** La primera carta y cada cambio de escalón, del más viejo al más nuevo. Null es «no se sabe»: no se dice que no hay. */
  hitos: readonly HitoDeCarta[] | null;
  /** El sticker pegado en el dorso; sin él, el lugar vacío. */
  sticker?: Sticker | null;
};

/**
 * El dorso de la carta: la carrera del jugador en una mirada. Va dentro del escudo (lo arma `CartaDeJugador` con la
 * prop `dorso`), así que todo se mide en cqw, como el frente. Nada se inventa: sin medallas o sin hitos, lo dice.
 */
export function DorsoDeCarta({ ovr, racha, puntos, reconocimientos, hitos, sticker = null }: Props) {
  const medallas = medallasPorTipo(reconocimientos);
  const recientes = hitos ? [...hitos].reverse().slice(0, HITOS_A_LA_VISTA) : [];
  const anteriores = hitos ? hitos.length - recientes.length : 0;
  const escalon = ovr === null ? 'Sin medir' : nombreDeEscalon(calidadDeOvr(ovr));

  return (
    <div className="vt-dorso">
      <div className="vt-dorso-contenido">
        <p className="vt-acento font-titulo text-[4.6cqw] leading-none font-bold tracking-[.2em] uppercase">Tu carrera</p>

        <div data-resumen className="flex items-end gap-[3cqw]">
          <span className="vt-ovr font-mono text-[15cqw] leading-[.85] font-semibold tabular-nums">{ovr ?? '—'}</span>
          <div className="flex min-w-0 flex-col gap-[1cqw] pb-[.6cqw]">
            <span className="vt-texto truncate font-titulo text-[6.4cqw] leading-none font-bold tracking-[.06em] uppercase">
              {escalon}
            </span>
            <span className="vt-texto-sub flex flex-wrap gap-x-[3cqw] font-mono text-[4.8cqw] leading-none tabular-nums">
              {racha !== null && <span>Racha {racha}</span>}
              {puntos !== null && <span>{puntos} {puntos === 1 ? 'pt' : 'pts'}</span>}
            </span>
          </div>
        </div>

        <section aria-label="Medallas del profe" className="flex flex-col gap-[1.4cqw]">
          <h3 className="vt-dorso-titulo">Medallas del profe</h3>
          {medallas.length === 0 ? (
            <p className="vt-texto-sub text-[5cqw] leading-tight">Todavía ninguna.</p>
          ) : (
            <ul className="m-0 flex list-none flex-wrap gap-[1.4cqw] p-0">
              {medallas.map((m) => (
                <li key={m.nombre} data-medalla-del-dorso className="vt-dorso-chip">
                  {m.nombre} <span className="font-mono tabular-nums">×{m.cuantas}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {hitos && (
          <section aria-label="Hitos de tu carta" className="flex min-h-0 flex-col gap-[1.4cqw]">
            <h3 className="vt-dorso-titulo">Hitos</h3>
            {hitos.length === 0 ? (
              <p className="vt-texto-sub text-[5cqw] leading-tight">Todavía no hay: cuando tu carta cambie de escalón, queda acá.</p>
            ) : (
              <ol className="m-0 flex list-none flex-col gap-[1.2cqw] p-0">
                {recientes.map((h) => (
                  <li key={h.lunes} data-hito className="flex items-baseline justify-between gap-[2cqw] text-[5.2cqw] leading-tight">
                    <span className="vt-texto min-w-0 truncate">
                      {h === hitos[0] ? 'Arrancaste en' : 'Pasaste a'} <strong>{nombreDeEscalon(h)}</strong>
                    </span>
                    <time dateTime={h.lunes} className="vt-texto-sub shrink-0 font-mono text-[4.4cqw] uppercase">{semanaDel(h.lunes)}</time>
                  </li>
                ))}
                {anteriores > 0 && <li className="vt-texto-sub text-[4.6cqw]">y {anteriores} {anteriores === 1 ? 'anterior' : 'anteriores'}</li>}
              </ol>
            )}
          </section>
        )}
      </div>

      {/* El slot del sticker, en la punta del escudo. Vacío es sólo un círculo punteado (decorado: no se anuncia). */}
      <div data-slot-del-dorso className="vt-dorso-slot" data-vacio={sticker ? undefined : ''} aria-hidden={sticker ? undefined : true}>
        {sticker && <ImagenDeSticker sticker={sticker} />}
      </div>
    </div>
  );
}

