import { useEffect, useId, useRef, useState, type PointerEvent as EventoDePuntero, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Plus } from 'lucide-react';
import { Aviso } from '../components/ui/aviso';
import { Boton } from '../components/ui/button';
import { mensajeDeGuardado } from '../datos/errores';
import type { EscenarioDelJugador, MiColeccion } from '../datos/repositorio';
import { cn } from '../lib/cn';
import { FONDOS, STICKERS, fondoPorId, stickerPorId, type Fondo } from './catalogo';
import { EscenarioDeCarta } from './EscenarioDeCarta';
import { DESTINOS, SLOT_DE_CARTA, conSticker, destinoEn, soltarSticker, stickerEnSlot, type CajaDeDestino } from './escenario';
import { ImagenDeSticker } from './ImagenDeSticker';
import { PROPORCION_DEL_LIENZO } from './lienzo';
import type { Reflectores } from './reflectores';

type Props = {
  /** Lo que tiene (lo calcula la base) y el escenario de ahora, del que arranca el borrador. */
  coleccion: MiColeccion;
  reflectores?: Reflectores;
  /** La misma carta que se ve fuera de la edición: el escenario se arma alrededor de ella. */
  carta: ReactNode;
  /** Guarda el escenario elegido; si la promesa falla, el editor queda abierto y cuenta el error. */
  alGuardar: (escenario: EscenarioDelJugador) => Promise<unknown>;
  /** Al guardar bien o al cancelar. */
  alTerminar: () => void;
};

// Cuántos px tiene que moverse el dedo para que sea arrastre y no un toque.
const UMBRAL_DE_ARRASTRE = 6;
// Después de soltar llega un click: se ignora para que el arrastre no cuente también como toque.
const CLICK_DESPUES_DE_ARRASTRAR_MS = 350;

type Arrastre = { id: string; desde: string | null };

/**
 * Personalizar el escenario: se arrastran los stickers de la bandeja a los 4 lugares fijos (3 alrededor de la carta y
 * el del dorso, que mientras se edita espera en la esquina libre). Arrastrar uno puesto lo mueve o, soltado afuera, lo
 * saca. Sin arrastre también se puede todo: tocar un sticker de la bandeja y después un lugar, o tocar un lugar lleno
 * para vaciarlo, así funciona con teclado y lector de pantalla. Sólo se ofrece lo que tiene: la base rechaza igual lo
 * que no (NO_LO_TENES). Nada se guarda hasta tocar «Guardar».
 */
export function EditorDeEscenario({ coleccion, reflectores, carta, alGuardar, alTerminar }: Props) {
  const id = useId();
  const [borrador, setBorrador] = useState<EscenarioDelJugador>(coleccion.escenario);
  const [elegido, setElegido] = useState<string | null>(null);
  const [arrastre, setArrastre] = useState<Arrastre | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const escenarioRef = useRef<HTMLDivElement>(null);
  const fantasma = useRef<HTMLDivElement | null>(null);
  const posicion = useRef({ x: 0, y: 0 });
  const soltadoEn = useRef(0);
  const limpiarArrastre = useRef<() => void>(() => {});
  useEffect(() => () => limpiarArrastre.current(), []);

  const fondos = FONDOS.filter((f) => coleccion.fondos.includes(f.id));
  const stickers = STICKERS.filter((s) => coleccion.stickers.includes(s.id));
  const elegidoNombre = elegido ? stickerPorId(elegido)?.nombre : null;

  const cajas = (): CajaDeDestino[] =>
    [...(escenarioRef.current?.querySelectorAll<HTMLElement>('[data-destino]') ?? [])].map((n) => {
      const r = n.getBoundingClientRect();
      return { slot: n.dataset.destino!, left: r.left, top: r.top, width: r.width, height: r.height };
    });

  const moverFantasma = () => {
    const n = fantasma.current;
    if (n) n.style.transform = `translate(${posicion.current.x}px, ${posicion.current.y}px) translate(-50%, -50%)`;
  };

  // El lugar que va a recibir el sticker se marca tocando el DOM, sin re-render en cada movimiento del dedo.
  const marcarDestino = (slot: string | null) => {
    escenarioRef.current?.querySelectorAll<HTMLElement>('[data-destino]').forEach((n) => n.toggleAttribute('data-encima', n.dataset.destino === slot));
  };

  const empezarArrastre = (e: EventoDePuntero, stickerId: string, desde: string | null) => {
    if (e.button !== 0 || guardando) return;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let activo = false;
    const mover = (ev: PointerEvent) => {
      if (!activo && Math.hypot(ev.clientX - x0, ev.clientY - y0) < UMBRAL_DE_ARRASTRE) return;
      if (!activo) {
        activo = true;
        setElegido(null);
        setArrastre({ id: stickerId, desde });
      }
      ev.preventDefault();
      posicion.current = { x: ev.clientX, y: ev.clientY };
      moverFantasma();
      marcarDestino(destinoEn(ev.clientX, ev.clientY, cajas()));
    };
    const terminar = (ev: PointerEvent, cancelado: boolean) => {
      limpiar();
      if (!activo) return;
      soltadoEn.current = Date.now();
      marcarDestino(null);
      setArrastre(null);
      if (!cancelado) setBorrador((b) => soltarSticker(b, stickerId, desde, destinoEn(ev.clientX, ev.clientY, cajas())));
    };
    const alSoltar = (ev: PointerEvent) => terminar(ev, false);
    const alCancelar = (ev: PointerEvent) => terminar(ev, true);
    const limpiar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', alSoltar);
      window.removeEventListener('pointercancel', alCancelar);
    };
    limpiarArrastre.current();
    limpiarArrastre.current = limpiar;
    window.addEventListener('pointermove', mover, { passive: false });
    window.addEventListener('pointerup', alSoltar);
    window.addEventListener('pointercancel', alCancelar);
  };

  const recienArrastrado = () => Date.now() - soltadoEn.current < CLICK_DESPUES_DE_ARRASTRAR_MS;

  const tocarBandeja = (stickerId: string) => {
    if (recienArrastrado()) return;
    setElegido(elegido === stickerId ? null : stickerId);
  };

  const tocarDestino = (slot: string) => {
    if (recienArrastrado()) return;
    if (elegido) {
      setBorrador(conSticker(borrador, slot, elegido));
      setElegido(null);
    } else if (stickerEnSlot(borrador, slot)) {
      setBorrador(conSticker(borrador, slot, null));
    }
  };

  const guardar = async () => {
    if (guardando) return;
    setGuardando(true);
    setError(null);
    try {
      await alGuardar(borrador);
    } catch (e) {
      setGuardando(false);
      return setError(
        mensajeDeGuardado(e, 'No se pudo guardar tu escenario.', [
          [/NO_LO_TENES/, 'Algo de lo que elegiste todavía no es tuyo.'],
          [/NO_EXISTE|SLOTS_INVALIDOS/, 'Ese escenario no se pudo guardar: recargá la página y probá de nuevo.'],
        ]),
      );
    }
    alTerminar();
  };

  const stickerArrastrado = arrastre ? stickerPorId(arrastre.id) : null;

  return (
    <div className="flex flex-col gap-4">
      <EscenarioDeCarta
        ref={escenarioRef}
        reflectores={reflectores}
        fondo={borrador.fondo ? fondoPorId(borrador.fondo) : null}
        carta={carta}
        aria-describedby={`${id}-ayuda`}
      >
        {DESTINOS.map((destino) => {
          const puesto = stickerEnSlot(borrador, destino.id);
          const sticker = puesto ? stickerPorId(puesto) : undefined;
          const esDorso = destino.id === SLOT_DE_CARTA;
          const etiqueta = sticker
            ? elegidoNombre
              ? `${destino.nombre}: ${sticker.nombre}. Cambiar por ${elegidoNombre}`
              : `${destino.nombre}: ${sticker.nombre}. Sacar`
            : elegidoNombre
              ? `Poner ${elegidoNombre} en ${destino.nombre}`
              : `${destino.nombre}: vacío`;
          return (
            <button
              key={destino.id}
              type="button"
              data-destino={destino.id}
              aria-label={etiqueta}
              onClick={() => tocarDestino(destino.id)}
              onPointerDown={sticker ? (e) => empezarArrastre(e, sticker.id, destino.id) : undefined}
              className={cn(
                'vt-destino absolute grid touch-none place-items-center rounded-full select-none',
                (elegido || arrastre) && 'vt-destino-activo',
                arrastre?.desde === destino.id && 'opacity-30',
              )}
              style={{ left: `${destino.rect.x}%`, top: `${destino.rect.y}%`, width: `${destino.rect.ancho}%`, height: `${destino.rect.alto / PROPORCION_DEL_LIENZO}%` }}
            >
              {sticker ? <ImagenDeSticker sticker={sticker} /> : <Plus aria-hidden className="size-1/3" />}
              {esDorso && <span aria-hidden className="vt-destino-rotulo">Dorso</span>}
            </button>
          );
        })}
      </EscenarioDeCarta>

      <p id={`${id}-ayuda`} className="text-center text-sm text-gris" aria-live="polite">
        {elegidoNombre ? `Tocá un lugar para poner ${elegidoNombre}.` : 'Arrastrá un sticker a un lugar, o tocalo y después tocá el lugar. Tocá un lugar lleno para vaciarlo.'}
      </p>

      <section aria-labelledby={`${id}-stickers`} className="flex flex-col gap-2">
        <h3 id={`${id}-stickers`} className="text-sm font-semibold">Tus stickers</h3>
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {stickers.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                aria-pressed={elegido === s.id}
                aria-label={s.nombre}
                onClick={() => tocarBandeja(s.id)}
                onPointerDown={(e) => empezarArrastre(e, s.id, null)}
                className={cn(
                  'grid size-14 touch-none place-items-center rounded-full border border-linea bg-sup-2 p-1.5 outline-offset-2 select-none focus-visible:outline-2 focus-visible:outline-tinta',
                  elegido === s.id && 'outline-3 outline-tinta',
                )}
              >
                <ImagenDeSticker sticker={s} />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold">Fondo</legend>
        <div className="flex gap-3 overflow-x-auto pb-1">
          <Miniatura grupo={`${id}-fondo`} nombre="Sin fondo" elegida={borrador.fondo === null} alElegir={() => setBorrador({ ...borrador, fondo: null })} />
          {fondos.map((f) => (
            <Miniatura key={f.id} grupo={`${id}-fondo`} nombre={f.nombre} fondo={f} elegida={borrador.fondo === f.id} alElegir={() => setBorrador({ ...borrador, fondo: f.id })} />
          ))}
        </div>
      </fieldset>

      {error && <Aviso tono="error" titulo={error} />}
      <div className="flex flex-wrap gap-2">
        <Boton className="flex-1" disabled={guardando} onClick={() => void guardar()}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </Boton>
        <Boton variante="contorno" disabled={guardando} onClick={alTerminar}>Cancelar</Boton>
      </div>

      {/* El sticker que va con el dedo. Sigue al puntero sin transición: es manipulación directa, también con movimiento reducido. */}
      {stickerArrastrado &&
        createPortal(
        <div
          ref={(n) => {
            fantasma.current = n;
            moverFantasma();
          }}
          aria-hidden
          className="pointer-events-none fixed top-0 left-0 z-50 size-16 drop-shadow-lg"
        >
          <ImagenDeSticker sticker={stickerArrastrado} />
        </div>,
          document.body,
        )}
    </div>
  );
}

/** Una opción de fondo: la miniatura es el mismo degradado del escenario, quieta (sin reflectores ni brillos). */
function Miniatura({ grupo, nombre, fondo, elegida, alElegir }: { grupo: string; nombre: string; fondo?: Fondo; elegida: boolean; alElegir: () => void }) {
  return (
    // `relative`: el input sr-only es absoluto y, sin esto, se escapa del carrusel con scroll y ensancha la página.
    <label className="relative flex w-20 shrink-0 cursor-pointer flex-col items-center gap-1 text-center text-xs">
      <input type="radio" name={grupo} checked={elegida} onChange={alElegir} className="peer sr-only" />
      <span
        aria-hidden
        className={cn(
          'block aspect-square w-full rounded-[0.375rem] border border-linea outline-offset-2 peer-checked:outline-3 peer-checked:outline-tinta peer-focus-visible:outline-2 peer-focus-visible:outline-tinta',
          fondo ? fondo.clase : 'bg-sup-2',
        )}
      />
      <span className={cn('leading-tight', elegida && 'font-semibold')}>{nombre}</span>
    </label>
  );
}
