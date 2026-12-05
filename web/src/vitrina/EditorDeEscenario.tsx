import { useId, useRef, useState, type KeyboardEvent, type PointerEvent as EventoDePuntero, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { Minus, Plus, RotateCcw, RotateCw, X } from 'lucide-react';
import { Aviso } from '../components/ui/aviso';
import { Boton } from '../components/ui/button';
import { mensajeDeGuardado } from '../datos/errores';
import type { EscenarioDelJugador, MiColeccion, StickerEnEscenario } from '../datos/repositorio';
import { cn } from '../lib/cn';
import { CajonDeStickers, type DestinoDelCajon } from './CajonDeStickers';
import { FONDOS, fondoPorId, stickerPorId, type Fondo } from './catalogo';
import { EscenarioDeCarta } from './EscenarioDeCarta';
import {
  PASO_DE_ESCALA, PASO_DE_GIRO, afueraDelEscenario, agregarSticker, alFrente, escalarSticker, girarSticker, ladoDe,
  moverSticker, normalizarCapas, quitarSticker,
} from './escenarioLibre';
import { ImagenDeSticker } from './ImagenDeSticker';
import type { Reflectores } from './reflectores';
import { useMovimientoReducido } from './useMovimientoReducido';
import './vitrina.css';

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
const UMBRAL_DE_ARRASTRE = 5;
// Lo que se mueve con las flechas del teclado, en % del escenario (con Mayúscula, más).
const PASO_DE_FLECHA = 1;
const PASO_DE_FLECHA_LARGO = 5;

// El resorte con que un sticker soltado detrás de la carta vuelve a asomar, y con que gira o cambia de tamaño.
const RESORTE = { type: 'spring', stiffness: 420, damping: 30, mass: 0.8 } as const;
const AL_TOQUE = { duration: 0 } as const;

type Gesto = { id: string; puntero: number; x0: number; y0: number; dx: number; dy: number; activo: boolean };
type Arrastre = { id: string; x: number; y: number; afuera: boolean };

/**
 * Personalizar el escenario: un lienzo libre alrededor de la carta, sin lugares fijos. Se tocan stickers del cajón
 * para pegarlos (caen en un lugar libre, apenas girados) y se arrastran con el dedo o el mouse a donde sea; todos
 * viven detrás de la carta, que mientras se edita se aclara y deja pasar el dedo para agarrar lo que asoma. Si uno
 * queda sepultado en el corazón de la carta, al soltarlo vuelve con un resorte al borde (escenarioLibre.ts). Tocar
 * uno lo elige: pasa adelante de los demás y muestra sus controles (girar, tamaño, sacar). Soltarlo fuera del
 * escenario también lo saca. Con teclado: Tab hasta el sticker, flechas para moverlo, Q/E para girarlo, +/− para el
 * tamaño y Suprimir para sacarlo. Nada se guarda hasta «Guardar diseño»; la base rechaza igual lo que no tiene.
 */
export function EditorDeEscenario({ coleccion, reflectores, carta, alGuardar, alTerminar }: Props) {
  const id = useId();
  const [borrador, setBorrador] = useState<EscenarioDelJugador>(() => ({ ...coleccion.escenario, stickers: normalizarCapas(coleccion.escenario.stickers) }));
  const [elegido, setElegido] = useState<string | null>(null);
  const [arrastre, setArrastre] = useState<Arrastre | null>(null);
  const [destino, setDestino] = useState<DestinoDelCajon>('escenario');
  const [recien, setRecien] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const escenarioRef = useRef<HTMLDivElement>(null);
  const gesto = useRef<Gesto | null>(null);
  const reducido = useMovimientoReducido();

  const fondos = FONDOS.filter((f) => coleccion.fondos.includes(f.id));
  const pegados = borrador.stickers;
  const cambiarPegados = (f: (p: StickerEnEscenario[]) => StickerEnEscenario[]) => setBorrador((b) => ({ ...b, stickers: f(b.stickers) }));
  const actual = pegados.find((p) => p.instanceId === elegido) ?? null;

  /** Un punto de la pantalla en % del escenario. */
  const enPorcentaje = (x: number, y: number) => {
    const r = escenarioRef.current!.getBoundingClientRect();
    return { x: ((x - r.left) / r.width) * 100, y: ((y - r.top) / r.height) * 100 };
  };

  const alApoyar = (e: EventoDePuntero<HTMLButtonElement>, p: StickerEnEscenario) => {
    if (e.button !== 0 || guardando) return;
    const punto = enPorcentaje(e.clientX, e.clientY);
    // El desfase entre el dedo y el centro: así el sticker no salta para centrarse bajo el dedo.
    gesto.current = { id: p.instanceId, puntero: e.pointerId, x0: e.clientX, y0: e.clientY, dx: punto.x - p.xPct, dy: punto.y - p.yPct, activo: false };
    // Con la captura, el dedo sigue arrastrando aunque salga del sticker (o del escenario, para sacarlo).
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setElegido(p.instanceId);
    cambiarPegados((l) => alFrente(l, p.instanceId));
  };

  const alMover = (e: EventoDePuntero<HTMLButtonElement>) => {
    const g = gesto.current;
    if (!g || g.puntero !== e.pointerId) return;
    if (!g.activo && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) < UMBRAL_DE_ARRASTRE) return;
    g.activo = true;
    const punto = enPorcentaje(e.clientX, e.clientY);
    setArrastre({ id: g.id, x: punto.x - g.dx, y: punto.y - g.dy, afuera: afueraDelEscenario(punto.x, punto.y) });
  };

  const alSoltar = (e: EventoDePuntero<HTMLButtonElement>, cancelado: boolean) => {
    const g = gesto.current;
    if (!g || g.puntero !== e.pointerId) return;
    gesto.current = null;
    setArrastre(null);
    if (!g.activo || cancelado) return;
    const punto = enPorcentaje(e.clientX, e.clientY);
    if (afueraDelEscenario(punto.x, punto.y)) {
      cambiarPegados((l) => quitarSticker(l, g.id));
      setElegido(null);
    } else {
      cambiarPegados((l) => moverSticker(l, g.id, punto.x - g.dx, punto.y - g.dy));
    }
  };

  const alTeclear = (e: KeyboardEvent<HTMLButtonElement>, p: StickerEnEscenario) => {
    const paso = e.shiftKey ? PASO_DE_FLECHA_LARGO : PASO_DE_FLECHA;
    const instancia = p.instanceId;
    const mover = (dx: number, dy: number) => () => cambiarPegados((l) => moverSticker(l, instancia, p.xPct + dx, p.yPct + dy));
    const girar = (g: number) => () => cambiarPegados((l) => girarSticker(l, instancia, g));
    const escalar = (d: number) => () => cambiarPegados((l) => escalarSticker(l, instancia, d));
    const acciones: Record<string, () => void> = {
      ArrowLeft: mover(-paso, 0),
      ArrowRight: mover(paso, 0),
      ArrowUp: mover(0, -paso),
      ArrowDown: mover(0, paso),
      q: girar(-PASO_DE_GIRO),
      e: girar(PASO_DE_GIRO),
      '+': escalar(PASO_DE_ESCALA),
      '=': escalar(PASO_DE_ESCALA),
      '-': escalar(-PASO_DE_ESCALA),
      Delete: () => sacar(instancia),
      Backspace: () => sacar(instancia),
    };
    const hacer = acciones[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!hacer) return;
    e.preventDefault();
    setElegido(instancia);
    hacer();
  };

  const sacar = (instancia: string) => {
    cambiarPegados((l) => quitarSticker(l, instancia));
    setElegido(null);
  };

  const elegirDelCajon = (stickerId: string, holo = false) => {
    if (destino === 'dorso') return setBorrador((b) => ({ ...b, carta: stickerId }));
    const antes = new Set(pegados.map((p) => p.instanceId));
    const lista = agregarSticker(pegados, stickerId, { holo });
    const nuevo = lista.find((p) => !antes.has(p.instanceId));
    if (!nuevo) return;
    setBorrador((b) => ({ ...b, stickers: lista }));
    setElegido(nuevo.instanceId);
    setRecien(nuevo.instanceId);
  };

  const guardar = async () => {
    if (guardando) return;
    setGuardando(true);
    setError(null);
    try {
      await alGuardar({ ...borrador, stickers: normalizarCapas(borrador.stickers) });
    } catch (e) {
      setGuardando(false);
      return setError(
        mensajeDeGuardado(e, 'No se pudo guardar tu escenario.', [
          [/NO_LO_TENES/, 'Algo de lo que elegiste todavía no es tuyo.'],
          [/NO_EXISTE|STICKERS_INVALIDOS/, 'Ese escenario no se pudo guardar: recargá la página y probá de nuevo.'],
        ]),
      );
    }
    alTerminar();
  };

  const capa = pegados.map((p) => {
    const sticker = stickerPorId(p.stickerId);
    if (!sticker) return null;
    const arrastrado = arrastre?.id === p.instanceId ? arrastre : null;
    const x = arrastrado ? arrastrado.x : p.xPct;
    const y = arrastrado ? arrastrado.y : p.yPct;
    return (
      <motion.button
        key={p.instanceId}
        type="button"
        data-sticker-pegado={p.stickerId}
        aria-label={`${sticker.nombre}${p.variante === 'holo' ? ' holo' : ''}, pegado`}
        aria-describedby={`${id}-teclas`}
        aria-pressed={elegido === p.instanceId}
        onPointerDown={(e) => alApoyar(e, p)}
        onPointerMove={alMover}
        onPointerUp={(e) => alSoltar(e, false)}
        onPointerCancel={(e) => alSoltar(e, true)}
        onKeyDown={(e) => alTeclear(e, p)}
        onFocus={() => setElegido(p.instanceId)}
        // Uno recién pegado cae como un calco: un poco más grande y se asienta.
        initial={recien === p.instanceId && !reducido ? { scale: 1.35, opacity: 0 } : false}
        animate={{ left: `${x}%`, top: `${y}%`, width: `${ladoDe(p.scale)}%`, rotate: p.rotation, scale: 1, opacity: arrastrado?.afuera ? 0.4 : 1 }}
        transition={arrastrado || reducido ? AL_TOQUE : RESORTE}
        style={{ x: '-50%', y: '-50%', zIndex: arrastrado ? 99 : p.zIndex, aspectRatio: 1 }}
        className={cn(
          'vt-pegado absolute cursor-grab touch-none rounded-[0.75rem] outline-offset-2 select-none focus-visible:outline-2 focus-visible:outline-tinta',
          elegido === p.instanceId && 'vt-pegado-elegido',
          arrastrado && 'vt-pegado-arrastrando cursor-grabbing',
        )}
      >
        <ImagenDeSticker sticker={sticker} holo={p.variante === 'holo'} />
      </motion.button>
    );
  });

  const nombreElegido = actual ? stickerPorId(actual.stickerId)?.nombre : null;

  return (
    <div className="flex flex-col gap-4">
      <EscenarioDeCarta
        ref={escenarioRef}
        reflectores={reflectores}
        fondo={borrador.fondo ? fondoPorId(borrador.fondo) : null}
        carta={carta}
        editando
        capaDeStickers={capa}
        aria-describedby={`${id}-ayuda`}
        // En edición el dedo arrastra stickers, no la página. Tocar el fondo (o la carta, que deja pasar el dedo) suelta el elegido.
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          if (!(e.target as HTMLElement).closest('[data-sticker-pegado], [data-control-de-sticker]')) setElegido(null);
        }}
      >
        {actual && !arrastre && nombreElegido && (
          <ControlesDeSticker
            pegado={actual}
            nombre={nombreElegido}
            alGirar={(g) => cambiarPegados((l) => girarSticker(l, actual.instanceId, g))}
            alEscalar={(d) => cambiarPegados((l) => escalarSticker(l, actual.instanceId, d))}
            alSacar={() => sacar(actual.instanceId)}
          />
        )}
      </EscenarioDeCarta>

      <p id={`${id}-ayuda`} className="text-center text-sm text-gris" aria-live="polite">
        {pegados.length === 0
          ? 'Tocá un sticker de tu cajón para pegarlo; después arrastralo a donde quieras alrededor de tu carta.'
          : 'Arrastrá los stickers a donde quieras: pueden asomar detrás de la carta. Soltalos fuera del escenario para sacarlos.'}
      </p>
      <p id={`${id}-teclas`} className="sr-only">Flechas para moverlo, Q y E para girarlo, más y menos para el tamaño, Suprimir para sacarlo.</p>

      {error && <Aviso tono="error" titulo={error} />}
      {/* Guardar ocupa toda la fila: en el celular, al lado de los otros dos, se partía en dos líneas. */}
      <div className="grid grid-cols-2 gap-2">
        <Boton className="col-span-2" disabled={guardando} onClick={() => void guardar()}>
          {guardando ? 'Guardando…' : 'Guardar diseño'}
        </Boton>
        <Boton
          variante="contorno"
          disabled={guardando || pegados.length === 0}
          onClick={() => {
            cambiarPegados(() => []);
            setElegido(null);
          }}
        >
          Limpiar todo
        </Boton>
        <Boton variante="contorno" disabled={guardando} onClick={alTerminar}>Cancelar</Boton>
      </div>

      <CajonDeStickers
        tiene={coleccion.stickers}
        holo={coleccion.holo}
        pegados={pegados.length}
        destino={destino}
        alCambiarDestino={setDestino}
        dorso={borrador.carta}
        alElegir={elegirDelCajon}
        alQuitarDorso={() => setBorrador((b) => ({ ...b, carta: null }))}
      />

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold">Fondo</legend>
        <div className="scroll-fino flex gap-3 overflow-x-auto pb-1">
          <Miniatura grupo={`${id}-fondo`} nombre="Sin fondo" elegida={borrador.fondo === null} alElegir={() => setBorrador({ ...borrador, fondo: null })} />
          {fondos.map((f) => (
            <Miniatura key={f.id} grupo={`${id}-fondo`} nombre={f.nombre} fondo={f} elegida={borrador.fondo === f.id} alElegir={() => setBorrador({ ...borrador, fondo: f.id })} />
          ))}
        </div>
      </fieldset>
    </div>
  );
}

/**
 * Los dos controles flotantes del sticker elegido: una pastilla con girar y tamaño debajo (o arriba, si está abajo de
 * todo) y la cruz para sacarlo en su esquina. Van encima de la carta (z-30) para que se alcancen siempre.
 */
function ControlesDeSticker({ pegado, nombre, alGirar, alEscalar, alSacar }: {
  pegado: StickerEnEscenario;
  nombre: string;
  alGirar: (grados: number) => void;
  alEscalar: (delta: number) => void;
  alSacar: () => void;
}) {
  const medio = ladoDe(pegado.scale) / 2;
  const abajo = pegado.yPct + medio < 80;
  const boton = 'grid size-9 place-items-center rounded-full outline-offset-1 focus-visible:outline-2 focus-visible:outline-tinta [@media(hover:hover)]:hover:bg-sup-2';
  return (
    <>
      <div
        role="toolbar"
        aria-label={`Ajustar ${nombre}`}
        data-control-de-sticker
        className="vt-controles absolute flex items-center gap-0.5 rounded-full border border-linea bg-sup p-0.5 text-tinta"
        style={{
          left: `clamp(5.25rem, ${pegado.xPct}%, calc(100% - 5.25rem))`,
          top: `${abajo ? pegado.yPct + medio + 1.5 : pegado.yPct - medio - 1.5}%`,
          transform: `translate(-50%, ${abajo ? '0' : '-100%'})`,
        }}
      >
        <button type="button" aria-label="Girar a la izquierda" className={boton} onClick={() => alGirar(-PASO_DE_GIRO)}>
          <RotateCcw aria-hidden className="size-4" />
        </button>
        <button type="button" aria-label="Girar a la derecha" className={boton} onClick={() => alGirar(PASO_DE_GIRO)}>
          <RotateCw aria-hidden className="size-4" />
        </button>
        <span aria-hidden className="mx-0.5 h-5 w-px bg-linea" />
        <button type="button" aria-label="Más chico" className={boton} onClick={() => alEscalar(-PASO_DE_ESCALA)}>
          <Minus aria-hidden className="size-4" />
        </button>
        <button type="button" aria-label="Más grande" className={boton} onClick={() => alEscalar(PASO_DE_ESCALA)}>
          <Plus aria-hidden className="size-4" />
        </button>
      </div>
      <button
        type="button"
        data-control-de-sticker
        aria-label={`Sacar ${nombre}`}
        onClick={alSacar}
        className="vt-controles absolute grid size-8 place-items-center rounded-full bg-negro text-sobre-negro outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta"
        style={{
          left: `clamp(1rem, ${pegado.xPct + medio * 0.8}%, calc(100% - 1rem))`,
          top: `clamp(1rem, ${pegado.yPct - medio * 0.8}%, calc(100% - 1rem))`,
          transform: 'translate(-50%, -50%)',
        }}
      >
        <X aria-hidden className="size-4" strokeWidth={2.5} />
      </button>
    </>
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
