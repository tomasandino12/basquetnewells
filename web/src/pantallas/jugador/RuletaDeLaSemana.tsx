import { Consulta } from '../../components/ui/consulta';
import { useEstadoDeRuleta, useGirarRuleta } from '../../datos/consultasJugador';
import type { EstadoDeRuleta } from '../../datos/repositorio';
import { RuletaSemanal } from '../../vitrina/RuletaSemanal';

/**
 * La ruleta de la semana, en Inicio y no en Tu Carrera: está al lado de «Tu semana» para que cada entrenamiento se vea
 * como un paso hacia el giro (lo pidió Tomás el 04/12 para empujar la racha). Con 3 entrenamientos (los días que el
 * profe marcó presente) se gira una vez. El premio lo decide la base; acá se anima y se anuncia. Falla sola: si no
 * carga se avisa acá y el resto se ve. Quien no es jugador con cuenta (null) no la ve.
 */
export function RuletaDeLaSemana() {
  const estado = useEstadoDeRuleta();
  const girar = useGirarRuleta();
  return (
    <section aria-labelledby="inicio-ruleta" className="flex flex-col gap-4 rounded-tarjeta border border-linea bg-sup p-4 shadow-sm">
      <div className="flex min-w-0 items-baseline justify-between gap-2">
        <h2 id="inicio-ruleta" className="font-titulo text-2xl leading-none font-bold tracking-wide uppercase">
          Ruleta de la semana
        </h2>
        <p className="min-w-0 truncate font-mono text-xs tracking-wide text-gris uppercase">lunes a domingo</p>
      </div>
      <Consulta consulta={estado} errorGenerico="No se pudo cargar la ruleta" filas={2}>
        {(datos: EstadoDeRuleta | null) =>
          datos === null ? null : (
            // La key por semana: el lunes arranca una ruleta nueva, sin arrastrar la animación ni el resultado de la anterior.
            <RuletaSemanal key={datos.lunes} estado={datos} alGirar={() => girar.mutateAsync()} />
          )
        }
      </Consulta>
    </section>
  );
}
