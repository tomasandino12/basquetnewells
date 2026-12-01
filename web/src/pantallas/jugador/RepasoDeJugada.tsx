import { CircleCheck } from 'lucide-react';
import { useId, useState } from 'react';
import { fechaLocal } from '@datos/escalones.js';
import { Aviso } from '../../components/ui/aviso';
import { Boton } from '../../components/ui/button';
import { Hoja } from '../../components/ui/sheet';
import { mensajeDeGuardado } from '../../datos/errores';
import { useMarcarRepaso, useMisPreguntasDeJugadas, useMisRepasos } from '../../datos/consultasJugador';
import type { JugadaDelJugador, RepasoMarcado, ResultadoDeRepaso } from '../../datos/repositorio';
import { cn } from '../../lib/cn';

/** ¿Ya repasó esa jugada hoy? Un intento por jugada y día: la base no lo deja repetir, acá sólo no se ofrece. */
export function repasadaHoy(repasos: RepasoMarcado[] | null | undefined, jugadaId: string, hoy: string) {
  return (repasos ?? []).some((r) => r.jugadaId === jugadaId && r.fecha === hoy);
}

/** La marca «Repasada hoy»: con ícono, para que no se diga sólo con el color. */
export function RepasadaHoy({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm font-semibold text-club-texto', className)}>
      <CircleCheck aria-hidden className="size-4 shrink-0" />
      Repasada hoy
    </span>
  );
}

/**
 * «La repasé» de una jugada abierta. Sin pregunta, un toque marca el día. Con pregunta (la del profe, sin la
 * correcta: la base no la entrega), primero se contesta en una hoja y ahí se ve si acertó. Si tiene pregunta, el
 * repaso cuenta sólo si acierta; eso lo decide la base (marcar_repaso), acá sólo se cuenta lo que devolvió.
 * Una vez marcada, el día queda marcado y el botón no se ofrece de nuevo.
 */
export function RepasoDeJugada({ jugada }: { jugada: JugadaDelJugador }) {
  const hoy = fechaLocal() as string;
  const repasos = useMisRepasos();
  const preguntas = useMisPreguntasDeJugadas();
  const marcar = useMarcarRepaso();
  const [abierta, setAbierta] = useState(false);
  const [elegida, setElegida] = useState<number | null>(null);
  const [resultado, setResultado] = useState<ResultadoDeRepaso | null>(null);
  // Entre que la base contesta y la lista de repasos se vuelve a pedir, el botón no tiene que reaparecer.
  const [recien, setRecien] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const grupo = useId();

  const pregunta = preguntas.data?.find((p) => p.jugadaId === jugada.id) ?? null;
  const yaMarcada = recien || repasadaHoy(repasos.data, jugada.id, hoy);
  // Sin saber si tiene pregunta no se puede marcar bien: sin ella se marcaría un repaso que quizá pedía responder.
  const sinSaberLaPregunta = preguntas.isPending || preguntas.isError;

  const marcarYa = (opcion: number | null) => {
    if (marcar.isPending) return;
    setAviso(null);
    marcar.mutate(
      { jugadaId: jugada.id, opcion },
      {
        onSuccess: (r) => {
          if (!r) {
            setAviso('No pudimos guardar tu repaso. Probá de nuevo en un rato.');
            return;
          }
          setRecien(true);
          setResultado(r);
        },
        onError: (e) => setAviso(mensajeDeGuardado(e, 'No pudimos guardar tu repaso.')),
      },
    );
  };

  const alBoton = () => {
    if (pregunta) {
      setElegida(null);
      setResultado(null);
      setAviso(null);
      setAbierta(true);
    } else {
      marcarYa(null);
    }
  };

  return (
    <div className="flex min-w-0 flex-col items-stretch gap-2">
      {yaMarcada ? (
        <RepasadaHoy className="justify-center" />
      ) : (
        <>
          <Boton variante="club" className="w-full" onClick={alBoton} disabled={sinSaberLaPregunta || marcar.isPending}>
            La repasé
          </Boton>
          {preguntas.isError && <p className="text-sm text-gris">No pudimos cargar la pregunta de esta jugada. Cerrala y volvé a abrirla.</p>}
        </>
      )}
      {!pregunta && aviso && (
        <p role="alert" className="text-sm font-semibold text-club-texto">
          {aviso}
        </p>
      )}

      {pregunta && (
        <Hoja
          abierta={abierta}
          alCambiar={setAbierta}
          titulo="Pregunta de la jugada"
          descripcion={`Elegí la respuesta para marcar que repasaste ${jugada.nombre}.`}
          etiquetaCerrar="Cerrar la pregunta"
        >
          <div className="flex flex-col gap-4 p-5 pt-6">
            <p className="font-titulo text-2xl leading-tight font-semibold break-words">{pregunta.enunciado}</p>
            {resultado ? (
              <>
                {resultado.yaHoy ? (
                  <Aviso tono="info" titulo="Ya habías repasado esta jugada hoy">
                    {resultado.acerto === true ? 'En tu primer intento acertaste.' : 'Se cuenta tu primer intento de hoy.'}
                  </Aviso>
                ) : resultado.acerto ? (
                  <Aviso tono="ok" titulo="¡Acertaste!">
                    Queda marcado el repaso de hoy.
                  </Aviso>
                ) : (
                  <Aviso tono="info" titulo="No era esa">
                    El día queda marcado. Mañana podés probar de nuevo.
                  </Aviso>
                )}
                <Boton variante="contorno" onClick={() => setAbierta(false)}>
                  Listo
                </Boton>
              </>
            ) : (
              <>
                <fieldset className="flex flex-col gap-2">
                  <legend className="sr-only">Respuestas posibles</legend>
                  {pregunta.opciones.map((texto, i) => (
                    <label
                      key={i}
                      className="flex min-h-11 cursor-pointer items-center gap-3 rounded-campo border border-borde-control px-3 py-2 has-[:checked]:border-club has-[:checked]:bg-club-cl has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-tinta"
                    >
                      <input type="radio" name={grupo} checked={elegida === i} onChange={() => setElegida(i)} className="size-4 shrink-0 accent-club" />
                      <span className="break-words">{texto}</span>
                    </label>
                  ))}
                </fieldset>
                {aviso && (
                  <p role="alert" className="text-sm font-semibold text-club-texto">
                    {aviso}
                  </p>
                )}
                <Boton variante="club" disabled={elegida === null || marcar.isPending} onClick={() => elegida !== null && marcarYa(elegida)}>
                  Contestar
                </Boton>
              </>
            )}
          </div>
        </Hoja>
      )}
    </div>
  );
}
