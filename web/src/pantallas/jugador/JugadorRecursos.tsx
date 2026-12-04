import { BookOpen, ExternalLink, Play } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { esEnlaceWeb } from '@datos/enlaces.js';
import { idDeYoutube } from '@datos/youtube.js';
import { AyudaContextual } from '../../components/ui/ayuda';
import { Boton } from '../../components/ui/button';
import { Consulta } from '../../components/ui/consulta';
import { Vacio } from '../../components/ui/estados';
import { REJILLA_CHICA } from '../../components/ui/pagina';
import { Miniatura, Reproductor } from '../../components/ui/recurso-medios';
import { useAnotarApertura, useMisRecursos } from '../../datos/consultasJugador';
import type { RecursoDelJugador } from '../../datos/repositorio';
import { enlaceBoton } from '../../fisico/estilos';
import { fechaCorta } from '../../fisico/plan';
import { cn } from '../../lib/cn';
import { useRutaJugador } from './prefijo';

/**
 * Lo que le mandó el profe, sin nada más: ni cuántos otros lo recibieron ni si lo miró. El jugador ve la lista,
 * no un tablero de seguimiento. Abrir un recurso se anota y el profe ve sólo cuántos abrieron, nunca quién:
 * eso se le cuenta detrás del «?» del título, no como un cartel fijo arriba de la lista.
 * Las tarjetas son las mismas que ve el profe (miniatura, play, título): sólo cambian los datos de seguimiento.
 */
export function JugadorRecursos() {
  const recursos = useMisRecursos();
  const ruta = useRutaJugador();
  return (
    <>
      <header className="flex min-w-0 items-center gap-1">
        <h1 className="font-titulo text-4xl leading-none font-semibold">Lo que te mandó tu profe</h1>
        <AyudaContextual tema="Lo que te mandó tu profe">
          Mirá lo que quieras, cuando quieras: no es obligación. Tu profe ve cuántos abrieron cada recurso, pero no quién.
        </AyudaContextual>
      </header>
      <div className="mt-5">
        <Consulta consulta={recursos} errorGenerico="No se pudieron cargar tus recursos">
          {(lista) =>
            lista.length === 0 ? (
              <Vacio llena icono={BookOpen} titulo="Todavía no hay recursos">
                Cuando tu profe te mande algo para mirar (un video, una rutina, un consejo), va a aparecer acá.
              </Vacio>
            ) : (
              <ul className={cn(REJILLA_CHICA, 'm-0 list-none auto-rows-fr p-0')}>
                {lista.map((r) => (
                  <li key={r.id} className="flex min-w-0">
                    <TarjetaDeRecurso recurso={r} />
                  </li>
                ))}
              </ul>
            )
          }
        </Consulta>
      </div>
      <footer className="mt-10 border-t border-linea pt-3">
        <Link
          to={ruta('/jugador/creditos')}
          className="inline-flex min-h-11 items-center rounded-sm text-sm text-gris underline underline-offset-2 outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta [@media(hover:hover)]:hover:text-tinta"
        >
          Créditos y licencias
        </Link>
      </footer>
    </>
  );
}

function TarjetaDeRecurso({ recurso }: { recurso: RecursoDelJugador }) {
  const anotar = useAnotarApertura();
  const [viendo, setViendo] = useState(false);
  const enlace = recurso.enlace;
  const esVideo = enlace != null && (idDeYoutube(enlace) as string | null) != null;
  const esLink = enlace != null && !esVideo && (esEnlaceWeb(enlace) as boolean);
  const verVideo = () => {
    anotar(recurso.id);
    setViendo(true);
  };
  return (
    <article className="flex w-full min-w-0 flex-col overflow-hidden rounded-tarjeta border border-linea bg-sup">
      <Miniatura enlace={enlace} titulo={recurso.titulo} alTocar={esVideo ? verVideo : undefined} />
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4">
        <div>
          <p className="font-mono text-xs tracking-wide text-gris uppercase">Enviado el {fechaCorta(recurso.fecha)}</p>
          <h2 className="mt-1 font-titulo text-2xl leading-tight font-semibold break-words">{recurso.titulo}</h2>
          {recurso.descripcion && <p className="mt-1 text-sm break-words text-gris">{recurso.descripcion}</p>}
        </div>
        {(esVideo || esLink) && (
          <div className="mt-auto flex flex-wrap gap-2 pt-1">
            {esVideo && (
              <Boton onClick={verVideo}>
                <Play aria-hidden className="size-4" />
                Ver video<span className="sr-only">: {recurso.titulo}</span>
              </Boton>
            )}
            {esLink && (
              <a href={enlace!} target="_blank" rel="noopener noreferrer" onClick={() => anotar(recurso.id)} className={`${enlaceBoton} gap-2 px-3 text-sm`}>
                <ExternalLink aria-hidden className="size-4" />
                Abrir el material
              </a>
            )}
          </div>
        )}
      </div>
      {esVideo && <Reproductor enlace={enlace!} titulo={recurso.titulo} descripcion={recurso.descripcion} abierto={viendo} alCambiar={setViendo} />}
    </article>
  );
}
