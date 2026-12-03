import { useId, useState } from 'react';
import { Aviso } from '../components/ui/aviso';
import { Boton } from '../components/ui/button';
import { Hoja } from '../components/ui/sheet';
import { mensajeDeGuardado } from '../datos/errores';
import type { EscenarioDelJugador, MiColeccion } from '../datos/repositorio';
import { cn } from '../lib/cn';
import { FONDOS, STICKERS, type Fondo } from './catalogo';
import { NOMBRE_DEL_SLOT_DE_CARTA, SLOTS_DEL_ESCENARIO } from './escenario';

type Props = {
  abierta: boolean;
  alCambiar: (abierta: boolean) => void;
  /** Lo que tiene (lo calcula la base) y el escenario de ahora, del que arranca la hoja. */
  coleccion: MiColeccion;
  /** Guarda el escenario elegido; si la promesa falla, la hoja se queda abierta y cuenta el error. */
  alGuardar: (escenario: EscenarioDelJugador) => Promise<unknown>;
};

const TITULO = 'Personalizar escenario';

/**
 * «Personalizar escenario»: el fondo (miniaturas quietas) y un selector «vacío / sticker» por slot (los 3 de
 * alrededor y el del dorso). Sólo se ofrece lo que tiene: la base rechaza igual lo que no (NO_LO_TENES). Se guarda
 * con un botón; no hay arrastre, así todo se recorre con teclado y cada slot tiene su etiqueta.
 */
export function PersonalizarEscenario({ abierta, alCambiar, coleccion, alGuardar }: Props) {
  return (
    <Hoja abierta={abierta} alCambiar={alCambiar} titulo={TITULO} descripcion="Elegí el fondo y los stickers de tu carta." etiquetaCerrar="Cerrar">
      {/* La hoja desmonta su contenido al cerrarse: cada vez que se abre, el borrador arranca del escenario guardado. */}
      <Formulario coleccion={coleccion} alGuardar={alGuardar} alTerminar={() => alCambiar(false)} />
    </Hoja>
  );
}

function Formulario({ coleccion, alGuardar, alTerminar }: { coleccion: MiColeccion; alGuardar: Props['alGuardar']; alTerminar: () => void }) {
  const id = useId();
  const [borrador, setBorrador] = useState<EscenarioDelJugador>(coleccion.escenario);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fondos = FONDOS.filter((f) => coleccion.fondos.includes(f.id));
  const stickers = STICKERS.filter((s) => coleccion.stickers.includes(s.id));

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

  const selectores = [
    ...SLOTS_DEL_ESCENARIO.map((slot, i) => ({
      clave: slot.id,
      nombre: slot.nombre,
      valor: borrador.slots[i] ?? null,
      cambiar: (v: string | null) => {
        const slots = [...borrador.slots] as EscenarioDelJugador['slots'];
        slots[i] = v;
        setBorrador({ ...borrador, slots });
      },
    })),
    { clave: 'carta', nombre: NOMBRE_DEL_SLOT_DE_CARTA, valor: borrador.carta, cambiar: (v: string | null) => setBorrador({ ...borrador, carta: v }) },
  ];

  return (
    <div className="flex flex-col gap-5 p-5 pt-12">
      <h2 className="font-titulo text-3xl leading-none font-semibold uppercase">{TITULO}</h2>

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold">Fondo</legend>
        <div className="flex gap-3 overflow-x-auto pb-1">
          <Miniatura grupo={`${id}-fondo`} nombre="Sin fondo" elegida={borrador.fondo === null} alElegir={() => setBorrador({ ...borrador, fondo: null })} />
          {fondos.map((f) => (
            <Miniatura key={f.id} grupo={`${id}-fondo`} nombre={f.nombre} fondo={f} elegida={borrador.fondo === f.id} alElegir={() => setBorrador({ ...borrador, fondo: f.id })} />
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-semibold">Stickers</legend>
        {selectores.map(({ clave, nombre, valor, cambiar }) => (
          <div key={clave} className="flex flex-col gap-1">
            <label htmlFor={`${id}-${clave}`} className="text-sm">{nombre}</label>
            <select
              id={`${id}-${clave}`}
              value={valor ?? ''}
              onChange={(e) => cambiar(e.target.value || null)}
              className="h-11 w-full rounded-campo border border-borde-control bg-sup px-3 text-base outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta"
            >
              <option value="">Vacío</option>
              {stickers.map((s) => (
                <option key={s.id} value={s.id}>{s.nombre}</option>
              ))}
            </select>
          </div>
        ))}
      </fieldset>

      {error && <Aviso tono="error" titulo={error} />}
      <Boton disabled={guardando} onClick={() => void guardar()}>
        {guardando ? 'Guardando…' : 'Guardar escenario'}
      </Boton>
    </div>
  );
}

/** Una opción de fondo: la miniatura es el mismo degradado del escenario, quieta (sin reflectores ni brillos). */
function Miniatura({ grupo, nombre, fondo, elegida, alElegir }: { grupo: string; nombre: string; fondo?: Fondo; elegida: boolean; alElegir: () => void }) {
  return (
    <label className="flex w-20 shrink-0 cursor-pointer flex-col items-center gap-1 text-center text-xs">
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
