import { Plus, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { TOPES_PREGUNTA, armarPregunta } from '@datos/preguntaJugada.js';
import { Aviso } from '../components/ui/aviso';
import { Boton } from '../components/ui/button';
import { Campo } from '../components/ui/campo';
import { Consulta } from '../components/ui/consulta';
import { useBorrarPreguntaDeJugada, useGuardarPreguntaDeJugada, usePreguntaDeJugada } from '../datos/consultasRecursos';
import { mensajeDeGuardado } from '../datos/errores';
import type { PreguntaDeJugadaCompleta } from '../datos/repositorio';

interface Borrador {
  enunciado: string;
  opciones: string[];
  correcta: number | null;
}

type Armada = { ok: true; pregunta: { enunciado: string; opciones: string[]; correcta: number } } | { ok: false; error: string };

const VACIO: Borrador = { enunciado: '', opciones: ['', ''], correcta: null };

const desdeGuardada = (p: PreguntaDeJugadaCompleta | null): Borrador =>
  p ? { enunciado: p.enunciado, opciones: [...p.opciones], correcta: p.correcta } : VACIO;

/**
 * Bloque opcional «Pregunta para los chicos» del editor de una jugada. Sólo lo monta el editor, que ya
 * es del autor (la base lo vuelve a exigir). Sin pregunta, es un botón discreto y la jugada anda como
 * siempre; si falla la carga, el bloque lo cuenta y el resto del editor sigue.
 */
export function PreguntaDeJugada({ clubId, jugadaId }: { clubId: string; jugadaId: string }) {
  const consulta = usePreguntaDeJugada(clubId, jugadaId);
  return (
    <section aria-label="Pregunta para los chicos" className="flex min-w-0 flex-col gap-3 border-t border-linea pt-4">
      <Consulta consulta={consulta} errorGenerico="No pudimos cargar la pregunta de la jugada" filas={1}>
        {(guardada) => <Formulario clubId={clubId} jugadaId={jugadaId} guardada={guardada} />}
      </Consulta>
    </section>
  );
}

function Formulario({ clubId, jugadaId, guardada }: { clubId: string; jugadaId: string; guardada: PreguntaDeJugadaCompleta | null }) {
  const grupo = useId();
  const guardar = useGuardarPreguntaDeJugada(clubId, jugadaId);
  const borrar = useBorrarPreguntaDeJugada(clubId, jugadaId);
  const [abierto, setAbierto] = useState(guardada !== null);
  const [borrador, setBorrador] = useState<Borrador>(() => desdeGuardada(guardada));
  const [aviso, setAviso] = useState<{ tono: 'ok' | 'error'; texto: string } | null>(null);

  const cambiar = (parte: Partial<Borrador>) => {
    setBorrador((b) => ({ ...b, ...parte }));
    setAviso(null);
  };
  const cambiarOpcion = (i: number, texto: string) => cambiar({ opciones: borrador.opciones.map((o, k) => (k === i ? texto : o)) });
  const sumarOpcion = () => cambiar({ opciones: [...borrador.opciones, ''] });
  const sacarOpcion = (i: number) =>
    cambiar({
      opciones: borrador.opciones.filter((_, k) => k !== i),
      // La correcta sigue siendo la misma respuesta: si era la que se saca, hay que volver a marcarla.
      correcta: borrador.correcta === null || borrador.correcta === i ? null : borrador.correcta > i ? borrador.correcta - 1 : borrador.correcta,
    });

  const alGuardar = () => {
    const r = armarPregunta(borrador) as Armada;
    if (!r.ok) return setAviso({ tono: 'error', texto: r.error });
    guardar.mutate(r.pregunta, {
      onSuccess: () => {
        setBorrador({ ...r.pregunta });
        setAviso({ tono: 'ok', texto: 'Pregunta guardada' });
      },
      onError: (e) =>
        setAviso({
          tono: 'error',
          texto: mensajeDeGuardado(e, 'No se pudo guardar la pregunta.', [[/NO_ES_TUYA/, 'Esta jugada ya no es tuya: no se puede guardar la pregunta.']]),
        }),
    });
  };

  const alBorrar = () =>
    borrar.mutate(undefined, {
      onSuccess: () => {
        setBorrador(VACIO);
        setAbierto(false);
        setAviso(null);
      },
      onError: (e) => setAviso({ tono: 'error', texto: mensajeDeGuardado(e, 'No se pudo borrar la pregunta.') }),
    });

  const ocupado = guardar.isPending || borrar.isPending;

  if (!abierto) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-gris">Opcional: una pregunta que el jugador contesta al marcar «La repasé».</p>
        <Boton variante="contorno" tamano="chico" onClick={() => setAbierto(true)}>
          <Plus aria-hidden className="size-4" />
          Sumar una pregunta
        </Boton>
      </div>
    );
  }

  return (
    <form
      className="flex max-w-2xl flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        alGuardar();
      }}
    >
      <h2 className="font-mono text-[0.6875rem] tracking-wide text-gris uppercase">Pregunta para los chicos</h2>
      <Campo etiqueta="Pregunta" value={borrador.enunciado} maxLength={TOPES_PREGUNTA.enunciado} autoComplete="off" onChange={(e) => cambiar({ enunciado: e.target.value })} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Respuestas posibles: marcá la correcta</legend>
        {borrador.opciones.map((texto, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              type="radio"
              name={grupo}
              aria-label={`La respuesta ${i + 1} es la correcta`}
              checked={borrador.correcta === i}
              onChange={() => cambiar({ correcta: i })}
              className="size-5 shrink-0 accent-club"
            />
            <input
              type="text"
              aria-label={`Respuesta ${i + 1}`}
              value={texto}
              maxLength={TOPES_PREGUNTA.opcion}
              autoComplete="off"
              onChange={(e) => cambiarOpcion(i, e.target.value)}
              className="h-11 min-w-0 flex-1 rounded-campo border border-borde-control bg-sup px-3 text-base outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta"
            />
            {borrador.opciones.length > TOPES_PREGUNTA.minOpciones && (
              <button
                type="button"
                aria-label={`Sacar la respuesta ${i + 1}`}
                onClick={() => sacarOpcion(i)}
                className="grid size-11 shrink-0 place-items-center rounded-full text-tinta outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta"
              >
                <Trash2 aria-hidden className="size-4" />
              </button>
            )}
          </div>
        ))}
        {borrador.opciones.length < TOPES_PREGUNTA.maxOpciones && (
          <Boton type="button" variante="contorno" tamano="chico" className="self-start" onClick={sumarOpcion}>
            <Plus aria-hidden className="size-4" />
            Sumar una respuesta
          </Boton>
        )}
      </fieldset>
      <div aria-live="polite">{aviso && <Aviso tono={aviso.tono} titulo={aviso.texto} />}</div>
      <div className="flex flex-wrap items-center gap-2">
        <Boton type="submit" tamano="chico" disabled={ocupado}>
          {guardar.isPending ? 'Guardando…' : 'Guardar la pregunta'}
        </Boton>
        {guardada ? (
          <Boton type="button" variante="contorno" tamano="chico" disabled={ocupado} onClick={alBorrar}>
            <Trash2 aria-hidden className="size-4" />
            {borrar.isPending ? 'Borrando…' : 'Borrar la pregunta'}
          </Boton>
        ) : (
          <Boton
            type="button"
            variante="contorno"
            tamano="chico"
            disabled={ocupado}
            onClick={() => {
              setBorrador(VACIO);
              setAviso(null);
              setAbierto(false);
            }}
          >
            Cancelar
          </Boton>
        )}
      </div>
    </form>
  );
}
