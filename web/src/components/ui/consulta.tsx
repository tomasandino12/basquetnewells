import { CircleAlert, LogIn, RotateCw, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SIN_CONEXION, esSesionVencida, esSinConexion, mensajeDeError } from '../../datos/errores';
import { useSesionOpcional } from '../../datos/contexto';
import { Boton } from './button';
import { Cargando, EstadoDePantalla, type TamanoDeEstado } from './estados';

interface Props<T> {
  consulta: { isPending: boolean; isError: boolean; error: unknown; data: T | undefined; refetch: () => unknown };
  /** Lo que se cuenta si falla por algo que no es la conexión ni la sesión: «No pudimos cargar los planteles». */
  errorGenerico: string;
  filas?: number;
  /** Dibuja también el lugar del título: para pantallas que cargan antes de mostrar su título. */
  conTitulo?: boolean;
  /**
   * Cuánto lugar ocupa el error. Si no se dice, una carga de una o dos filas es una sección dentro de una
   * pantalla que sigue en pie (la racha, la semana) y lo demás es la pantalla entera.
   */
  tamano?: TamanoDeEstado;
  children: (datos: T) => ReactNode;
}

/**
 * Carga, error y sin conexión iguales en todas las pantallas que piden datos.
 * El error siempre trae una salida; nunca queda una pantalla en blanco.
 */
export function Consulta<T>({ consulta, errorGenerico, filas, conTitulo, tamano, children }: Props<T>) {
  if (consulta.isPending) return <Cargando filas={filas} titulo={conTitulo} />;
  if (consulta.isError || consulta.data === undefined) {
    const lugar = tamano ?? (filas !== undefined && filas <= 2 && !conTitulo ? 'seccion' : 'pantalla');
    return <ErrorDeCarga error={consulta.error} titulo={errorGenerico} alReintentar={consulta.refetch} tamano={lugar} />;
  }
  return <>{children(consulta.data)}</>;
}

// El texto de siempre (src/ui/errores.js) sin su «Sin conexión.» del principio: acá eso ya es el título.
const QUE_HACER_SIN_CONEXION = SIN_CONEXION.replace(/^Sin conexión\.\s*/, '');

/**
 * Lo que se ve cuando una pantalla no pudo cargar. Tres casos, cada uno con su salida:
 * sin red (reintentar), sesión vencida (volver a entrar) y cualquier otra cosa (reintentar).
 * La sesión vencida casi nunca llega a verse: el proveedor de sesión la detecta y manda a Entrar solo.
 */
export function ErrorDeCarga({ error, titulo, alReintentar, tamano = 'pantalla' }: { error: unknown; titulo: string; alReintentar: () => unknown; tamano?: TamanoDeEstado }) {
  const chico = tamano === 'seccion';
  const sesion = useSesionOpcional();
  const [reintentando, setReintentando] = useState(false);
  const montado = useRef(true);
  useEffect(() => () => void (montado.current = false), []);

  // Una consulta con error que se vuelve a pedir sigue «con error» hasta que contesta: sin esto el botón no responde nada.
  const reintentar = async () => {
    setReintentando(true);
    try {
      await alReintentar();
    } finally {
      if (montado.current) setReintentando(false);
    }
  };

  if (esSesionVencida(error)) {
    return (
      <EstadoDePantalla
        tamano={tamano}
        tono="error"
        icono={LogIn}
        titulo="Tu sesión venció"
        accion={
          <Boton tamano={chico ? 'chico' : 'normal'} disabled={!sesion} onClick={() => sesion?.volverAEntrar()}>
            Volver a entrar
          </Boton>
        }
      >
        Pasa cada tanto, por seguridad. Entrá de nuevo y volvés a esta pantalla.
      </EstadoDePantalla>
    );
  }

  const sinRed = esSinConexion(error);
  return (
    <EstadoDePantalla
      tamano={tamano}
      tono="error"
      icono={sinRed ? WifiOff : CircleAlert}
      titulo={sinRed ? 'Sin conexión' : titulo}
      accion={
        // En una sección la pantalla sigue en pie y tiene su propia acción principal: el reintento va en contorno.
        <Boton variante={chico ? 'contorno' : 'principal'} tamano={chico ? 'chico' : 'normal'} disabled={reintentando} onClick={() => void reintentar()}>
          <RotateCw aria-hidden className="size-4" />
          {reintentando ? 'Reintentando…' : 'Reintentar'}
        </Boton>
      }
    >
      {sinRed ? QUE_HACER_SIN_CONEXION : mensajeDeError(error, 'Suele ser algo de un momento. Probá de nuevo en unos segundos.')}
    </EstadoDePantalla>
  );
}
