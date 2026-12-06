import { Suspense, lazy, useState } from 'react';
import { Camera } from 'lucide-react';
import { diaYMes } from '@datos/fotoDeCarta.js';
import { AyudaContextual } from '../../components/ui/ayuda';
import { Boton } from '../../components/ui/button';
import { Consulta } from '../../components/ui/consulta';
import { Hoja } from '../../components/ui/sheet';
import { useMiFotoDeCarta } from '../../datos/consultasJugador';
import type { EdicionDeCarta, MiFotoDeCarta } from '../../datos/repositorio';
import type { JugadorDeCarta } from '../../vitrina/datosDePrueba';

// El armado de la foto (con el recorte de fondo) es un trozo aparte: no se baja hasta que el chico toca «Subir».
const SubirFoto = lazy(() => import('../../vitrina/SubirFoto'));

interface Props {
  jugadorId: string | undefined;
  jugador: JugadorDeCarta;
  edicion: EdicionDeCarta | null;
}

/**
 * «Tu foto» en la Vitrina: subirla o cambiarla. Si ya tiene y todavía no la puede cambiar (una vez cada 180 días),
 * el bloque no aparece. La regla la hace cumplir la base. Falla sola: si no carga, el resto de la Vitrina se ve.
 */
export function FotoDeTuCarta({ jugadorId, jugador, edicion }: Props) {
  const estado = useMiFotoDeCarta();
  const [abierta, setAbierta] = useState(false);
  // Con foto y sin poder cambiarla todavía no hay nada que hacer acá: el bloque no se muestra (era un aviso fijo que
  // ensuciaba Tu Carrera). La foto ya se ve en la carta y la base sigue haciendo cumplir el plazo.
  if (estado.data?.tieneFoto && diaYMes(estado.data.proximoCambio)) return null;
  return (
    <section aria-labelledby="vitrina-foto" className="flex flex-col gap-3">
      <div className="flex items-center gap-1">
        <h2 id="vitrina-foto" className="font-titulo text-2xl leading-none font-semibold">Tu foto</h2>
        <AyudaContextual tema="Tu foto">Sólo la ven tu profe y vos. Si no corresponde, tu profe la puede sacar y subís otra.</AyudaContextual>
      </div>
      <Consulta consulta={estado} errorGenerico="No se pudo cargar el estado de tu foto" filas={1}>
        {(datos: MiFotoDeCarta | null) => {
          if (datos === null) return null;
          // Sin foto, el plazo no corre: siempre se puede subir.
          if (diaYMes(datos.proximoCambio) && datos.tieneFoto) return null;
          return (
            <>
              {!datos.tieneFoto && <p className="text-sm text-gris">Todavía no subiste una foto: tu carta muestra tus iniciales.</p>}
              <Boton variante="contorno" className="self-start" onClick={() => setAbierta(true)}>
                <Camera aria-hidden className="size-4" />
                {datos.tieneFoto ? 'Cambiar mi foto' : 'Subir mi foto'}
              </Boton>
            </>
          );
        }}
      </Consulta>
      <Hoja abierta={abierta} alCambiar={setAbierta} titulo="Subir tu foto" descripcion="Elegí una foto tuya, encuadrala y subila a tu carta." etiquetaCerrar="Cerrar sin subir la foto">
        <Suspense fallback={<p role="status" className="p-5 pt-12 text-sm text-gris">Cargando…</p>}>
          <SubirFoto jugadorId={jugadorId} jugador={jugador} edicion={edicion} alTerminar={() => setAbierta(false)} />
        </Suspense>
      </Hoja>
    </section>
  );
}
