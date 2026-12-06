import { useId, useRef, useState, type KeyboardEvent, type PointerEvent as EventoDePuntero, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { Minus, Plus, RotateCcw, RotateCw, X } from 'lucide-react';
import { Aviso } from '../components/ui/aviso';
import { Boton } from '../components/ui/button';
import { mensajeDeGuardado } from '../datos/errores';
import { ListaPestanas, PanelPestana, Pestana, Pestanas } from '../components/ui/pestanas';
import type { MiColeccion, StickerEnEscenario, VitrinaDelJugador } from '../datos/repositorio';
import { cn } from '../lib/cn';
import { CajonDeStickers, type DestinoDelCajon } from './CajonDeStickers';
import { stickerPorId } from './catalogo';
import { EscenarioDeCarta } from './EscenarioDeCarta';
import {
  PASO_DE_ESCALA, PASO_DE_GIRO, afueraDelEscenario, agregarSticker, alFrente, escalarSticker, girarSticker, ladoDe,
  moverSticker, normalizarCapas, quitarSticker,
} from './escenarioLibre';
import { ImagenDeSticker } from './ImagenDeSticker';
import type { Reflectores } from './reflectores';
import { SelectorDeEscenario, SelectorDeFondoDeCarta, SelectorDeTitulo } from './SelectoresDeVitrina';
import type { PestanaDePersonalizar } from './nuevos';
import { useMovimientoReducido } from './useMovimientoReducido';
import './vitrina.css';

type Props = {
  /** Lo que tiene (lo calcula la base) y el escenario de ahora, del que arranca el borrador. */
  coleccion: MiColeccion;
  reflectores?: Reflectores;
  /**
   * La misma carta que se ve fuera de la edición: el escenario se arma alrededor de ella. Como función, recibe el
   * borrador, así el título y el fondo de carta que se van eligiendo se ven en la carta antes de guardar.
   */
  carta: ReactNode | ((borrador: VitrinaDelJugador) => ReactNode);
  /** Guarda todo junto (escenario, stickers, título y fondo de carta); si la promesa falla, queda abierto y cuenta el error. */
  alGuardar: (vitrina: VitrinaDelJugador) => Promise<unknown>;
  /** Al guardar bien o al cancelar. */
  alTerminar: () => void;
  /** La pestaña con la que abre (desde «Equipar ahora» de la Tienda); por defecto, Stickers. */
  pestanaInicial?: PestanaDePersonalizar;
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
export function EditorDeEscenario({ coleccion, reflectores, carta, alGuardar, alTerminar, pestanaInicial = 'stickers' }: Props) {
  const id = useId();
  const [borrador, setBorrador] = useState<VitrinaDelJugador>(() => ({
    ...coleccion.escenario,
    titulo: coleccion.escenario.titulo ?? null,
    fondoCarta: coleccion.escenario.fondoCarta ?? null,
    stickers: normalizarCapas(coleccion.escenario.stickers),
  }));
  const [elegido, setElegido] = useState<string | null>(null);
  const [arrastre, setArrastre] = useState<Arrastre | null>(null);
  const [destino, setDestino] = useState<DestinoDelCajon>('escenario');
  const [recien, setRecien] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const escenarioRef = useRef<HTMLDivElement>(null);
  const gesto = useRef<Gesto | null>(null);
  const reducido = useMovimientoReducido();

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
    // El workspace: en `lg`, el escenario con sus acciones a la izquierda y el panel de pestañas a la derecha, cada uno
    // con su alto (el panel scrollea solo); en el celular, el escenario arriba y el panel como un cajón que sube debajo.
    <div data-workspace className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)] lg:items-start lg:gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(22rem,27rem)]">
      <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-4">
        {/* El escenario es cuadrado: en compu se achica para entrar entero en la ventana con las acciones debajo. */}
        <div className="mx-auto w-full" style={{ maxWidth: 'max(18rem, min(100%, calc(100svh - 13rem)))' }}>
          <EscenarioDeCarta
            ref={escenarioRef}
            reflectores={reflectores}
            idDeEscenario={borrador.fondo}
            carta={typeof carta === 'function' ? carta(borrador) : carta}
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
        </div>

        <p id={`${id}-ayuda`} className="text-center text-sm text-gris" aria-live="polite">
          {pegados.length === 0
            ? 'Tocá un sticker del panel para pegarlo; después arrastralo a donde quieras alrededor de tu carta.'
            : 'Arrastrá los stickers a donde quieras: pueden asomar detrás de la carta. Soltalos fuera del escenario para sacarlos.'}
        </p>
        <p id={`${id}-teclas`} className="sr-only">Flechas para moverlo, Q y E para girarlo, más y menos para el tamaño, Suprimir para sacarlo.</p>

        {error && <Aviso tono="error" titulo={error} />}
        {/* Guardar ocupa toda la fila: al lado de los otros dos se partía en dos líneas en las columnas angostas. */}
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
            Limpiar
          </Boton>
          <Boton variante="contorno" disabled={guardando} onClick={alTerminar}>Cancelar</Boton>
        </div>
      </div>

      <section
        aria-label="Qué personalizar"
        data-panel-de-personalizar
        className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-t-[1.125rem] border border-linea bg-sup shadow-sm lg:sticky lg:top-4 lg:max-h-[calc(100svh-2rem)] lg:rounded-[0.875rem]"
      >
        {/* El asa del cajón: sólo dice «esto es un panel que sube» en el celular. */}
        <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-linea lg:hidden" />
        <Pestanas defaultValue={pestanaInicial} className="flex min-h-0 flex-1 flex-col">
          <ListaPestanas aria-label="Qué personalizar" className="scroll-fino shrink-0 overflow-x-auto px-2">
            {(
              [
                ['stickers', 'Stickers'],
                ['escenario', 'Escenario'],
                ['fondo-carta', 'Fondo de carta'],
                ['subtitulo', 'Subtítulo'],
              ] as const
            ).map(([valor, nombre]) => (
              // Chicas y con corte de línea: las cuatro entran en el panel angosto sin scroll de costado.
              <Pestana key={valor} value={valor} className="px-1 py-1 text-sm leading-tight tracking-normal">
                {nombre}
              </Pestana>
            ))}
          </ListaPestanas>
          <div data-scroll-del-panel className="scroll-fino max-h-[60svh] min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 lg:max-h-none">
            <PanelPestana value="stickers" className="pt-0">
              <CajonDeStickers
                className="border-0 bg-transparent p-0"
                alturaLibre
                tiene={coleccion.stickers}
                holo={coleccion.holo}
                pegados={pegados.length}
                destino={destino}
                alCambiarDestino={setDestino}
                dorso={borrador.carta}
                alElegir={elegirDelCajon}
                alQuitarDorso={() => setBorrador((b) => ({ ...b, carta: null }))}
              />
            </PanelPestana>
            <PanelPestana value="escenario" className="pt-0">
              <SelectorDeEscenario tiene={coleccion.fondos} elegido={borrador.fondo} alElegir={(fondo) => setBorrador((b) => ({ ...b, fondo }))} />
            </PanelPestana>
            <PanelPestana value="fondo-carta" className="pt-0">
              <SelectorDeFondoDeCarta
                tiene={coleccion.fondosCarta ?? []}
                elegido={borrador.fondoCarta ?? null}
                alElegir={(fondoCarta) => setBorrador((b) => ({ ...b, fondoCarta }))}
              />
            </PanelPestana>
            <PanelPestana value="subtitulo" className="pt-0">
              <SelectorDeTitulo tiene={coleccion.titulos ?? []} elegido={borrador.titulo ?? null} alElegir={(titulo) => setBorrador((b) => ({ ...b, titulo }))} />
            </PanelPestana>
          </div>
        </Pestanas>
      </section>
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
