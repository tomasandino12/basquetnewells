import { PlaySquare, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useState } from 'react';
import { fechaLocal } from '@datos/escalones.js';
import { TIPOS_JUGADA, etiquetaDeTipo, nosotrosDefiende } from '@datos/jugadas.js';
import { Consulta } from '../../components/ui/consulta';
import { Vacio } from '../../components/ui/estados';
import { TOPE_DE_PAGINA } from '../../components/ui/pagina';
import { Pizarra, PizarraMini } from '../../components/ui/pizarra';
import { useMisJugadas, useMisRepasos } from '../../datos/consultasJugador';
import type { JugadaDelJugador } from '../../datos/repositorio';
import { RepasadaHoy, RepasoDeJugada, repasadaHoy } from './RepasoDeJugada';

/**
 * Jugadas asignadas al plantel del jugador, agrupadas por tipo, sin autor (la base ni siquiera lo devuelve).
 * Tocar una la abre a pantalla completa, pensada para el celular. Sólo se ven: editar es del profe.
 * Abierta, el jugador marca «La repasé» (con la pregunta del profe, si la jugada la tiene); en la lista queda
 * «Repasada hoy». Si los repasos no cargan, la lista se ve igual: la base no deja repetir el día.
 */
export function JugadorJugadas() {
  const jugadas = useMisJugadas();
  const repasos = useMisRepasos();
  const hoy = fechaLocal() as string;
  const [abierta, setAbierta] = useState<JugadaDelJugador | null>(null);
  return (
    <>
      <header>
        <h1 className="font-titulo text-4xl leading-none font-semibold">Tus jugadas</h1>
      </header>
      <div className="mt-5">
        <Consulta consulta={jugadas} errorGenerico="No se pudieron cargar tus jugadas">
          {(lista) => {
            if (lista.length === 0) {
              return (
                <Vacio icono={PlaySquare} titulo="Tu profe todavía no te asignó jugadas">
                  Cuando te asigne una, va a aparecer acá agrupada por tipo.
                </Vacio>
              );
            }
            const grupos = (TIPOS_JUGADA as { clave: string }[])
              .map((t) => ({ clave: t.clave, jugadas: lista.filter((j) => j.tipo === t.clave) }))
              .filter((g) => g.jugadas.length > 0);
            return (
              <div className="flex min-w-0 flex-col gap-6">
                {grupos.map((g) => (
                  <section key={g.clave} className="min-w-0" aria-label={etiquetaDeTipo(g.clave) as string}>
                    <h2 className="mb-2 font-titulo text-2xl leading-none font-semibold">{etiquetaDeTipo(g.clave) as string}</h2>
                    <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-3 lg:grid-cols-4">
                      {g.jugadas.map((j) => (
                        <li key={j.id} className="min-w-0">
                          <button
                            type="button"
                            onClick={() => setAbierta(j)}
                            className="flex w-full min-w-0 flex-col gap-2 rounded-tarjeta border border-linea bg-sup p-2 text-left outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta [@media(hover:hover)]:hover:border-tinta"
                          >
                            <PizarraMini datos={j.datos} nosotrosDefiende={nosotrosDefiende(j.tipo) as boolean} className="rounded-[0.375rem]" />
                            <span className="px-1 font-semibold break-words">{j.nombre}</span>
                            <span className="px-1 pb-1">{repasadaHoy(repasos.data, j.id, hoy) ? <RepasadaHoy /> : null}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            );
          }}
        </Consulta>
      </div>

      <Dialog.Root open={abierta !== null} onOpenChange={(a) => !a && setAbierta(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="hoja-velo fixed inset-0 z-40 bg-[var(--velo)]" />
          <Dialog.Content className="fixed inset-0 z-50 flex flex-col overflow-x-hidden overflow-y-auto bg-fondo text-tinta outline-none">
            <Dialog.Title className="sr-only">{abierta?.nombre ?? 'Jugada'}</Dialog.Title>
            <Dialog.Description className="sr-only">La jugada a pantalla completa, con sus pasos.</Dialog.Description>
            <div className={`mx-auto flex w-full ${TOPE_DE_PAGINA} items-center justify-between gap-3 px-4 pt-3`}>
              <p className="font-titulo text-2xl leading-none font-semibold break-words">{abierta?.nombre}</p>
              <Dialog.Close
                aria-label="Cerrar la jugada"
                className="grid size-11 shrink-0 place-items-center rounded-full border border-borde-control outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta"
              >
                <X aria-hidden className="size-5" />
              </Dialog.Close>
            </div>
            {abierta && (
              <div className={`mx-auto w-full min-w-0 ${TOPE_DE_PAGINA} px-4 py-4`}>
                <Pizarra datos={abierta.datos} nosotrosDefiende={nosotrosDefiende(abierta.tipo) as boolean} etiqueta={`Jugada: ${abierta.nombre}`} />
                <div className="mt-4 min-w-0">
                  <RepasoDeJugada key={abierta.id} jugada={abierta} />
                </div>
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
