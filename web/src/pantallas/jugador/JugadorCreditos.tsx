import { ArrowLeft, ExternalLink } from 'lucide-react';
import { Link } from 'react-router';
import { ARCHIVOS, LIBRERIAS, enlaceDeLibreria } from '../../vitrina/creditos';
import { useRutaJugador } from './prefijo';

const enlaceExterno =
  'inline-flex min-h-11 items-center gap-1.5 rounded-sm font-semibold text-club-texto underline underline-offset-2 outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta';

/**
 * Créditos y licencias: lo que la app usa de otros (librerías, letras, el modelo de recorte), sacado de
 * vitrina/creditos.ts, que una prueba compara con web/package.json. Se entra desde el pie de Recursos.
 */
export function JugadorCreditos() {
  const ruta = useRutaJugador();
  return (
    <>
      <Link
        to={ruta('/jugador/recursos')}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-sm text-sm font-semibold text-gris outline-offset-2 focus-visible:outline-2 focus-visible:outline-tinta [@media(hover:hover)]:hover:text-tinta"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Volver a Recursos
      </Link>
      <h1 className="mt-1 font-titulo text-4xl leading-none font-semibold">Créditos</h1>
      <p className="mt-3 max-w-prose text-gris">
        Esta app está hecha también con trabajo de otra gente que lo comparte gratis. Acá va quién lo hizo y con qué licencia lo deja usar.
      </p>

      <section aria-labelledby="creditos-librerias" className="mt-8">
        <h2 id="creditos-librerias" className="font-titulo text-2xl leading-tight font-semibold">
          Librerías
        </h2>
        <ul className="mt-3 grid list-none gap-3 p-0 sm:grid-cols-2">
          {LIBRERIAS.map((l) => (
            <li key={l.paquete} className="min-w-0 rounded-tarjeta border border-linea bg-sup p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <a href={enlaceDeLibreria(l.paquete)} target="_blank" rel="noopener noreferrer" className={`${enlaceExterno} min-w-0 break-all`}>
                  {l.paquete}
                  <ExternalLink aria-hidden className="size-3.5 shrink-0" />
                  <span className="sr-only"> (se abre en otra pestaña)</span>
                </a>
                <span className="font-mono text-xs tracking-wide text-gris uppercase">
                  <span className="sr-only">Licencia: </span>
                  {l.licencia}
                </span>
              </div>
              <p className="mt-1 text-sm text-gris">{l.paraQue}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 max-w-prose text-sm text-gris">Las piezas que estas librerías usan por dentro también tienen licencias libres: MIT, ISC, Apache-2.0 o 0BSD.</p>
      </section>

      <section aria-labelledby="creditos-archivos" className="mt-8">
        <h2 id="creditos-archivos" className="font-titulo text-2xl leading-tight font-semibold">
          Letras y archivos
        </h2>
        <ul className="mt-3 grid list-none gap-3 p-0 sm:grid-cols-2">
          {ARCHIVOS.map((a) => (
            <li key={a.nombre} className="min-w-0 rounded-tarjeta border border-linea bg-sup p-4">
              <h3 className="font-semibold break-words">{a.nombre}</h3>
              <p className="mt-0.5 text-sm">De {a.autor}</p>
              <p className="text-sm text-gris">Licencia: {a.licencia}</p>
              <p className="mt-2 text-sm text-gris">{a.paraQue}</p>
              <a href={a.enlace} target="_blank" rel="noopener noreferrer" className={`${enlaceExterno} text-sm`}>
                Ver el original
                <ExternalLink aria-hidden className="size-3.5 shrink-0" />
                <span className="sr-only">: {a.nombre} (se abre en otra pestaña)</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
