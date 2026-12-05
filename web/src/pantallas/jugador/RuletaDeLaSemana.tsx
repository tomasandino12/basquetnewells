import { useState } from 'react';
import { Disc3 } from 'lucide-react';
import { Boton } from '../../components/ui/button';
import { Consulta } from '../../components/ui/consulta';
import { Hoja } from '../../components/ui/sheet';
import { useAbrirSobre, useEstadoDeRuleta, useGirarRuleta, useGirarRuletaDePrueba, useMisSobres } from '../../datos/consultasJugador';
import type { AperturaDeSobre, CalidadDeSobre, EstadoDeRuleta } from '../../datos/repositorio';
import { RuletaSemanal } from '../../vitrina/RuletaSemanal';
import { SobreConPremios, type ResultadoDeSobre } from '../../vitrina/SobreConPremios';

type SobreAbierto = { calidad: CalidadDeSobre; abrir: () => Promise<ResultadoDeSobre> };

const aResultado = (a: AperturaDeSobre | null): ResultadoDeSobre => {
  if (!a) throw new Error('No se pudo abrir el sobre.');
  return { premios: a.premios, conSuerte: a.conSuerte };
};

/**
 * La ruleta de la semana, en Inicio y no en Tu Carrera: está al lado de «Tu semana» para que cada entrenamiento se vea
 * como un paso hacia el giro (lo pidió Tomás el 04/12 para empujar la racha). Con 3 entrenamientos (los días que el
 * profe marcó presente) se gira una vez. El premio lo decide la base; acá se anima y se anuncia. Si sale un sobre, se
 * ofrece abrirlo en una hoja, como en la Tienda. Falla sola: si no carga se avisa acá y el resto se ve. Quien no es
 * jugador con cuenta (null) no la ve.
 */
export function RuletaDeLaSemana() {
  const estado = useEstadoDeRuleta();
  const girar = useGirarRuleta();
  const girarDePrueba = useGirarRuletaDePrueba();
  const abrirSobre = useAbrirSobre();
  const [abierto, setAbierto] = useState<SobreAbierto | null>(null);

  const abrir = (calidad: CalidadDeSobre, pedido: { sobreId: string } | { calidad: CalidadDeSobre; conSuerte: boolean }) =>
    setAbierto({ calidad, abrir: async () => aResultado(await abrirSobre.mutateAsync(pedido)) });

  return (
    <section aria-labelledby="inicio-ruleta" className="flex flex-col gap-4 rounded-tarjeta border border-linea bg-sup p-4 shadow-sm">
      <h2 id="inicio-ruleta" className="flex items-center gap-2 font-titulo text-2xl leading-none font-bold tracking-wide uppercase">
        <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-[0.375rem] bg-negro text-sobre-negro">
          <Disc3 className="size-5" strokeWidth={2} />
        </span>
        Ruleta de la semana
      </h2>
      <Consulta consulta={estado} errorGenerico="No se pudo cargar la ruleta" filas={2}>
        {(datos: EstadoDeRuleta | null) =>
          datos === null ? null : (
            // La key por semana: el lunes arranca una ruleta nueva, sin arrastrar la animación ni el resultado de la anterior.
            <RuletaSemanal
              key={datos.lunes}
              estado={datos}
              alGirar={(forzar) => (datos.dePrueba ? girarDePrueba.mutateAsync(forzar) : girar.mutateAsync())}
              accionDelSobre={(calidad) =>
                datos.dePrueba ? (
                  <Boton tamano="chico" onClick={() => abrir(calidad, { calidad, conSuerte: false })}>
                    Abrir sobre
                  </Boton>
                ) : (
                  <AbrirSobreDeLaRuleta calidad={calidad} alAbrir={(sobreId) => abrir(calidad, { sobreId })} />
                )
              }
            />
          )
        }
      </Consulta>

      <Hoja
        abierta={abierto !== null}
        alCambiar={(a) => !a && setAbierto(null)}
        titulo="Abrir sobre"
        descripcion="Un sobre con 3 premios."
        etiquetaCerrar="Cerrar el sobre"
      >
        {abierto && (
          <div className="px-4 pt-12 pb-6">
            <SobreConPremios calidad={abierto.calidad} abrir={abierto.abrir} alCerrar={() => setAbierto(null)} />
          </div>
        )}
      </Hoja>
    </section>
  );
}

/**
 * El sobre que dio la ruleta, si todavía está sin abrir: se busca entre los suyos (`mis_sobres`) el de origen ruleta
 * de esa calidad. Sólo se pide cuando salió un sobre. Si ya lo abrió (en la Tienda), no se ofrece nada.
 */
function AbrirSobreDeLaRuleta({ calidad, alAbrir }: { calidad: CalidadDeSobre; alAbrir: (sobreId: string) => void }) {
  const sobres = useMisSobres();
  const sobre = sobres.data?.sinAbrir.find((s) => s.origen === 'ruleta' && s.calidad === calidad);
  if (!sobre) return null;
  return (
    <Boton tamano="chico" onClick={() => alAbrir(sobre.id)}>
      Abrir sobre
    </Boton>
  );
}
