import { PlaySquare, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useState } from 'react';
import { fechaLocal } from '@datos/escalones.js';
import { TIPOS_JUGADA, etiquetaDeTipo, nosotrosDefiende } from '@datos/jugadas.js';
import { ChipBoton } from '../../components/ui/chip';
import { Consulta } from '../../components/ui/consulta';
import { Vacio } from '../../components/ui/estados';
import { Pizarra, PizarraMini } from '../../components/ui/pizarra';
import { useMisJugadas, useMisRepasos } from '../../datos/consultasJugador';
import type { JugadaDelJugador } from '../../datos/repositorio';
import { RepasadaHoy, RepasoDeJugada, repasadaHoy } from './RepasoDeJugada';

/**
 * Jugadas asignadas al plantel del jugador, en una lista con filtro por tipo, sin autor (la base ni siquiera lo devuelve).
 * Tocar una la abre a pantalla completa, pensada para el celular. Sólo se ven: editar es del profe.
 * Abierta, el jugador marca «La repasé» (con la pregunta del profe, si la jugada la tiene); en la lista queda
 * «Repasada hoy». Si los repasos no cargan, la lista se ve igual: la base no deja repetir el día.
 */
export function JugadorJugadas() {
  const jugadas = useMisJugadas();
  const repasos = useMisRepasos();
  const hoy = fechaLocal() as string;
  const [abierta, setAbierta] = useState<JugadaDelJugador | null>(null);
  const [tipo, setTipo] = useState('todos');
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
                <Vacio llena icono={PlaySquare} titulo="Todavía no tenés jugadas">
                  Cuando tu profe te asigne una, aparece acá para que la mires y la repases.
                </Vacio>
              );
            }
            // Una sola lista y un filtro por tipo (como los recursos del profe): con una jugada por tipo, las secciones
            // dejaban una tarjeta suelta y chica por fila. Las chips sólo aparecen si hay más de un tipo.
            const cuenta = (clave: string) => lista.filter((j) => j.tipo === clave).length;
            const tipos = (TIPOS_JUGADA as { clave: string }[]).filter((t) => cuenta(t.clave) > 0);
            const activo = tipo !== 'todos' && cuenta(tipo) > 0 ? tipo : 'todos';
            const orden = (clave: string) => tipos.findIndex((t) => t.clave === clave);
            const visibles = lista.filter((j) => activo === 'todos' || j.tipo === activo).sort((a, b) => orden(a.tipo) - orden(b.tipo));
            return (
              <div className="flex min-w-0 flex-col gap-3">
                {tipos.length > 1 && (
                  <div role="group" aria-label="Filtrar por tipo" className="flex flex-wrap gap-x-1">
                    <ChipBoton activo={activo === 'todos'} onClick={() => setTipo('todos')}>Todas {lista.length}</ChipBoton>
                    {tipos.map((t) => (
                      <ChipBoton key={t.clave} activo={activo === t.clave} onClick={() => setTipo(t.clave)}>
                        {etiquetaDeTipo(t.clave) as string} {cuenta(t.clave)}
                      </ChipBoton>
                    ))}
                  </div>
                )}
                <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-3">
                  {visibles.map((j) => (
                    <li key={j.id} className="flex min-w-0">
                      <button
                        type="button"
                        onClick={() => setAbierta(j)}
                        className="flex w-full min-w-0 flex-col overflow-hidden rounded-tarjeta border border-linea bg-sup text-left outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta [@media(hover:hover)]:hover:border-tinta"
                      >
                        <span className="block bg-sup-2 p-2">
                          <PizarraMini datos={j.datos} nosotrosDefiende={nosotrosDefiende(j.tipo) as boolean} />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col gap-1 p-3">
                          <span className="font-mono text-xs tracking-wide text-gris uppercase">{etiquetaDeTipo(j.tipo) as string}</span>
                          <span className="font-titulo text-xl leading-tight font-semibold break-words">{j.nombre}</span>
                          {repasadaHoy(repasos.data, j.id, hoy) ? <RepasadaHoy /> : null}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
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
            {/* Un solo carril centrado: el título, la cancha, la indicación y «La repasé» comparten el mismo ancho. */}
            <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <p className="font-titulo text-2xl leading-none font-semibold break-words">{abierta?.nombre}</p>
                <Dialog.Close
                  aria-label="Cerrar la jugada"
                  className="grid size-11 shrink-0 place-items-center rounded-full border border-borde-control outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta"
                >
                  <X aria-hidden className="size-5" />
                </Dialog.Close>
              </div>
              {abierta && (
                <Pizarra
                  datos={abierta.datos}
                  nosotrosDefiende={nosotrosDefiende(abierta.tipo) as boolean}
                  etiqueta={`Jugada: ${abierta.nombre}`}
                  pie={<RepasoDeJugada key={abierta.id} jugada={abierta} />}
                />
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
