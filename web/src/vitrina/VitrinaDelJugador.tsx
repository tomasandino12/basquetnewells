import { useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { cn } from '../lib/cn';
import { ListaPestanas, PanelPestana, Pestana, Pestanas } from '../components/ui/pestanas';
import { Pagina } from '../components/ui/pagina';
import { BannerDeRacha } from './BannerDeRacha';
import { FONDOS, fondoPorId, stickerPorId } from './catalogo';
import { primerLugarLibre } from './colision';
import {
  BILLETERA_INICIAL,
  FONDO_INICIAL,
  HOLO_INICIAL,
  INVENTARIO_INICIAL,
  JUGADOR_DE_PRUEBA,
  MISION_DEL_PLANTEL,
  RACHA_DE_PRUEBA,
  TAREAS_DEL_DIA,
  type Tarea,
} from './datosDePrueba';
import { ImagenDeSticker } from './ImagenDeSticker';
import { LienzoDeStickers, rectDeSticker, type StickerPegado } from './LienzoDeStickers';
import { PROPORCION_DEL_LIENZO, TAMANIO_DE_STICKER, ZONAS_PROTEGIDAS } from './lienzo';
import { ganar, type Billetera } from './puntos';

const TITULO_DE_BLOQUE = 'font-titulo text-lg leading-none font-semibold tracking-[.12em] text-gris uppercase';

// Los fondos comunes ya son del jugador. Sin tienda en el prototipo, el inventario no cambia.
const FONDOS_DEL_JUGADOR = FONDOS.filter((f) => f.rareza === 'comun').map((f) => f.id);

/**
 * El prototipo de la vitrina del jugador. Es dueño de todo el estado (billetera, stickers pegados, fondo, tareas
 * hechas) y los hijos sólo reciben lo que muestran. La tienda de este prototipo se fue: comprar vive en la Tienda
 * semanal del portal del jugador (`/jugador/tienda`, ECONOMIA-SPEC.md). Todo vive en memoria de
 * React: recargar vuelve al inicio y no queda nada guardado (ver la spec).
 */
export function VitrinaDelJugador() {
  const [billetera, setBilletera] = useState<Billetera>(BILLETERA_INICIAL);
  const [hechas, setHechas] = useState<ReadonlySet<string>>(new Set());
  const inventario = INVENTARIO_INICIAL;
  const fondosDelJugador = FONDOS_DEL_JUGADOR;
  const [fondoId, setFondoId] = useState(FONDO_INICIAL.id);
  const [pegados, setPegados] = useState<StickerPegado[]>([]);
  const [aviso, setAviso] = useState('');
  const proximoUid = useRef(0);

  const fondo = fondoPorId(fondoId) ?? FONDO_INICIAL;

  function hacerTarea(t: Tarea) {
    // Una vez hecha no vuelve a sumar: marcar y desmarcar no puede ser una máquina de puntos.
    if (hechas.has(t.id)) return;
    setHechas(new Set([...hechas, t.id]));
    setBilletera(ganar(billetera, t.puntos));
  }

  function pegar(stickerId: string, holo = false) {
    const alto = TAMANIO_DE_STICKER * PROPORCION_DEL_LIENZO;
    const lugar = primerLugarLibre(TAMANIO_DE_STICKER, alto, [...ZONAS_PROTEGIDAS, ...pegados.map(rectDeSticker)]);
    if (!lugar) {
      setAviso('No queda lugar libre en el lienzo: quitá algún sticker.');
      return;
    }
    setAviso('');
    proximoUid.current += 1;
    const nuevo: StickerPegado = { uid: `pegado-${proximoUid.current}`, stickerId, x: lugar.x, y: lugar.y, giro: 0 };
    setPegados([...pegados, holo ? { ...nuevo, variante: 'holo' } : nuevo]);
  }

  const faltan = Math.max(MISION_DEL_PLANTEL.meta - MISION_DEL_PLANTEL.actual, 0);

  return (
    <Pagina>
      <div className="flex flex-col gap-4">
        <header className="flex flex-col gap-1">
          <p className="font-mono text-xs tracking-wide text-gris uppercase">Laboratorio · datos inventados</p>
          <h1 className="font-titulo text-4xl leading-none font-bold uppercase">Vitrina del jugador</h1>
          <p className="max-w-prose text-sm text-gris">
            Prototipo de la gamificación: nada se guarda ni se manda, y al recargar vuelve todo al principio.
          </p>
          <p className="mt-1 text-sm">
            Puntos: <span className="cifra font-mono font-semibold">{billetera.saldo}</span>
          </p>
        </header>

        <Pestanas defaultValue="inicio">
          <ListaPestanas aria-label="Secciones de la vitrina">
            <Pestana value="inicio">Inicio / Racha</Pestana>
            <Pestana value="espacio">Mi espacio</Pestana>
          </ListaPestanas>

          <PanelPestana value="inicio" className="flex max-w-xl flex-col gap-4">
            <BannerDeRacha seguidos={RACHA_DE_PRUEBA.seguidos} escudo={RACHA_DE_PRUEBA.escudo} />

            <section aria-label="Misión del plantel" className="rounded-tarjeta border border-linea bg-sup p-4">
              <p className={TITULO_DE_BLOQUE}>Misión del plantel</p>
              <p className="mt-2 text-sm">
                {MISION_DEL_PLANTEL.titulo}: <span className="cifra font-mono">{MISION_DEL_PLANTEL.actual} %</span> de{' '}
                <span className="cifra font-mono">{MISION_DEL_PLANTEL.meta} %</span>
              </p>
              <div
                role="progressbar"
                aria-label={MISION_DEL_PLANTEL.titulo}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={MISION_DEL_PLANTEL.actual}
                className="relative mt-2 h-3 rounded-full bg-sup-2"
              >
                <span className="block h-full rounded-full bg-club" style={{ width: `${MISION_DEL_PLANTEL.actual}%` }} />
                {/* La marca de la meta: sin ella la barra no dice cuánto falta, sólo cuánto hay. */}
                <span aria-hidden className="absolute -top-1 -bottom-1 w-0.5 bg-tinta" style={{ left: `${MISION_DEL_PLANTEL.meta}%` }} />
              </div>
              <p className="mt-2 text-sm text-gris">
                Faltan {faltan} puntos porcentuales para: {MISION_DEL_PLANTEL.premio}.
              </p>
            </section>

            <section aria-label="Tareas del día" className="rounded-tarjeta border border-linea bg-sup p-4">
              <p className={TITULO_DE_BLOQUE}>Tareas del día</p>
              <ul className="mt-2 flex flex-col">
                {TAREAS_DEL_DIA.map((t) => {
                  const hecha = hechas.has(t.id);
                  return (
                    <li key={t.id}>
                      <label className={cn('flex min-h-11 items-center gap-3', hecha ? 'text-gris' : 'cursor-pointer')}>
                        <input type="checkbox" checked={hecha} disabled={hecha} onChange={() => hacerTarea(t)} className="size-5 shrink-0 accent-club" />
                        <span className="min-w-0 flex-1">{t.titulo}</span>
                        <span className="cifra font-mono text-sm">+{t.puntos}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          </PanelPestana>

          <PanelPestana value="espacio" className="flex max-w-xl flex-col gap-4">
            <LienzoDeStickers fondo={fondo} pegados={pegados} alCambiar={setPegados} jugador={JUGADOR_DE_PRUEBA} />

            <section aria-label="Fondo" className="flex flex-col gap-2">
              <p className={TITULO_DE_BLOQUE}>Fondo</p>
              <div className="flex flex-wrap gap-2">
                {fondosDelJugador.map((id) => {
                  const f = fondoPorId(id);
                  if (!f) return null;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={f.id === fondoId}
                      onClick={() => setFondoId(f.id)}
                      className={cn(
                        'min-h-11 rounded-btn border px-3 text-sm outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta',
                        f.id === fondoId ? 'border-tinta bg-sup-2 font-semibold' : 'border-linea bg-sup',
                      )}
                    >
                      {f.nombre}
                    </button>
                  );
                })}
              </div>
            </section>

            <section aria-label="Inventario" className="flex flex-col gap-2">
              <p className={TITULO_DE_BLOQUE}>Mis stickers</p>
              <ul className="flex flex-wrap gap-2">
                {inventario.flatMap((id) => {
                  const s = stickerPorId(id);
                  if (!s) return [];
                  // Uno que también tiene en holo aparece dos veces: la normal y la holo.
                  return [false, ...(HOLO_INICIAL.includes(id) ? [true] : [])].map((holo) => (
                    <li key={`${id}${holo ? '-holo' : ''}`}>
                      <button
                        type="button"
                        aria-label={`Pegar ${s.nombre}${holo ? ' holo' : ''} en el lienzo`}
                        onClick={() => pegar(id, holo)}
                        className="relative size-14 rounded-full outline-offset-2 transition-transform duration-[var(--dur-1)] focus-visible:outline-2 focus-visible:outline-tinta active:scale-90"
                      >
                        <span aria-hidden className="block size-full">
                          <ImagenDeSticker sticker={s} holo={holo} />
                        </span>
                        {holo && (
                          <span aria-hidden data-holo className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-tinta text-fondo">
                            <Sparkles className="size-3" strokeWidth={2.5} />
                          </span>
                        )}
                      </button>
                    </li>
                  ));
                })}
              </ul>
              <p role="status" className="min-h-5 text-sm text-gris">
                {aviso || 'Tocá un sticker para pegarlo; después arrastralo a donde quieras.'}
              </p>
            </section>
          </PanelPestana>
        </Pestanas>
      </div>
    </Pagina>
  );
}
