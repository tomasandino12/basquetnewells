import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCargarRepositorio } from './contexto';
import type { ArticuloAComprar, CalidadDeSobre, EstadoDeRuleta, EvaluacionAGuardar, PayloadDePrevia, VitrinaDelJugador } from './repositorio';

// Vista del jugador: una consulta por dato. La base entrega sólo lo suyo (mi_ficha, mi_plan, mi_progreso…),
// así que las claves empiezan con «jugador» y se sueltan junto con el resto al salir de la cuenta.

/**
 * La ficha de quien tiene cuenta de jugador, o null. Un error no se cuenta: quien no es jugador (o todavía
 * no tiene la base al día) simplemente no entra a esta vista, como en la app de siempre.
 */
export function useMiFicha(habilitada = true) {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'ficha'],
    enabled: habilitada,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const repo = await cargar();
      try {
        return (await repo.obtenerMiFicha?.()) ?? null;
      } catch {
        return null;
      }
    },
  });
}

export function useMiPlan() {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'plan'],
    queryFn: async () => (await cargar()).obtenerMiPlan(),
  });
}

/**
 * Mi progreso. El plan sólo aporta el bloque de cada ejercicio: si falla, los pesos se muestran igual,
 * todos en «Sin bloque», en vez de tirar abajo la pantalla.
 */
export function useMiProgreso() {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'progreso'],
    queryFn: async () => {
      const repo = await cargar();
      const [progreso, plan] = await Promise.all([repo.obtenerMiProgreso(), repo.obtenerMiPlan().catch(() => null)]);
      return { progreso, plan };
    },
  });
}

export function useMisJugadas() {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'jugadas'],
    queryFn: async () => (await cargar()).misJugadas(),
  });
}

export function useMisRecursos() {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'recursos'],
    queryFn: async () => (await cargar()).obtenerMisRecursos(),
  });
}

/** Anota la apertura; nunca molesta: sin conexión o con cualquier falla, el recurso se abre igual. */
export function useAnotarApertura() {
  const cargar = useCargarRepositorio();
  return (recursoId: string) => {
    void cargar().then((repo) => repo.registrarAperturaDeRecurso(recursoId)).catch(() => {});
  };
}

/** Sus marcas de práctica. Con staleTime 0 para que «hoy» no quede viejo si deja la pestaña abierta. */
export function useMisPracticas() {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'practicas'],
    staleTime: 0,
    queryFn: async () => (await cargar()).misPracticas(),
  });
}

/**
 * Marca o desmarca la práctica de hoy. La base devuelve las marcas ya al día: se guardan directo (sin
 * esperar otra consulta) y además se invalida, por si la hora cambió de día en el medio.
 */
export function useMarcarPractica() {
  const cargar = useCargarRepositorio();
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: async ({ recursoId, hecho }: { recursoId: string; hecho: boolean }) => (await cargar()).marcarPractica(recursoId, hecho),
    onSuccess: (marcas) => {
      if (marcas) consultas.setQueryData(['jugador', 'practicas'], marcas);
    },
    onSettled: () => consultas.invalidateQueries({ queryKey: ['jugador', 'practicas'] }),
  });
}

/** Su asistencia, un día por fecha. */
export function useMiAsistencia() {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'asistencia'],
    queryFn: async () => (await cargar()).miAsistencia(),
  });
}

/** Las preguntas de sus jugadas (sin la correcta). Cambian sólo cuando el profe edita: no hace falta pedirlas siempre. */
export function useMisPreguntasDeJugadas() {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'preguntas'],
    queryFn: async () => (await cargar()).misPreguntasDeJugadas(),
  });
}

/** Sus repasos de jugadas. Con staleTime 0 por lo mismo que las prácticas: «hoy» no puede quedar viejo. */
export function useMisRepasos() {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'repasos'],
    staleTime: 0,
    queryFn: async () => (await cargar()).misRepasos(),
  });
}

/** Lo que el profe le reconoció. */
export function useMisReconocimientos() {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'reconocimientos'],
    queryFn: async () => (await cargar()).misReconocimientos(),
  });
}

/**
 * Los hitos de su carta (`mis_hitos_de_carta`, 0077): la primera semana y cada cambio de escalón. Se piden recién
 * cuando da vuelta la carta (`habilitada`): el dorso es lo único que los usa. Ya pedidos, quedan en memoria.
 */
export function useMisHitos(habilitada = true) {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'hitos'],
    enabled: habilitada,
    queryFn: async () => (await cargar()).misHitosDeCarta(),
  });
}

/**
 * Lo que tiene de la colección (stickers y fondos de escenario) y su escenario (`mi_coleccion`, 0077). Lo calcula la
 * base: la pantalla sólo ofrece lo que esto trae. Null si quien llama no es un jugador con cuenta.
 */
export function useMiColeccion() {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'coleccion'],
    queryFn: async () => (await cargar()).miColeccion(),
  });
}

/** Guarda la Vitrina entera (escenario, stickers, título y fondo de carta) y deja la colección nueva en la caché. */
export function useGuardarMiVitrina() {
  const cargar = useCargarRepositorio();
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: async (vitrina: VitrinaDelJugador) => (await cargar()).guardarMiVitrina(vitrina),
    onSuccess: (coleccion) => {
      if (coleccion) consultas.setQueryData(['jugador', 'coleccion'], coleccion);
    },
    onSettled: () => consultas.invalidateQueries({ queryKey: ['jugador', 'coleccion'] }),
  });
}

/**
 * Marca el repaso de hoy. Resuelve `{ acerto, yaHoy }` (o null si no es un jugador con cuenta o la jugada no
 * es suya): la pantalla muestra si acertó con eso. Al terminar se invalida la lista de repasos, también si
 * falló: un reintento con `yaHoy` pasa por el mismo camino. La carta no se invalida: la actualiza la base una vez por
 * semana cerrada, no cada vez que repasa.
 */
export function useMarcarRepaso() {
  const cargar = useCargarRepositorio();
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: async ({ jugadaId, opcion }: { jugadaId: string; opcion: number | null }) => (await cargar()).marcarRepaso(jugadaId, opcion),
    onSettled: () => consultas.invalidateQueries({ queryKey: ['jugador', 'repasos'] }),
  });
}

/**
 * Su carta y la de la semana anterior, ya calculadas por la base (`actualizar_mi_carta`, 0072): cierra las semanas
 * que falten y devuelve `{ actual, anterior }`. Nadie se pone una stat desde el celular: acá no se calcula nada, y
 * es la misma carta en cualquier dispositivo. Null si quien llama no es un jugador con cuenta. Un error llega como
 * error de la consulta: la pantalla lo cuenta con `Consulta`.
 */
export function useMiCarta() {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'carta'],
    queryFn: async () => (await cargar()).actualizarMiCarta(),
  });
}

/**
 * Su saldo de puntos y los últimos 30 movimientos (`mis_puntos`, 0073). Los escribe la base al cerrar la práctica
 * (nadie se suma puntos desde el celular) y llegan sin autor. Con staleTime 0 para que, si el profe cerró la
 * práctica mientras la Vitrina estaba abierta, el saldo no quede viejo al volver. Null si quien llama no es un
 * jugador con cuenta. Un error llega como error de la consulta: la pantalla lo cuenta con `Consulta`.
 */
export function useMisPuntos() {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'puntos'],
    staleTime: 0,
    queryFn: async () => (await cargar()).misPuntos(),
  });
}

// Misiones del partido (las evalúa el profe).

export function useDatosDeMisiones(clubId: string | undefined, plantelId: string | undefined, previaId: string) {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['misiones', 'evaluar', clubId, plantelId, previaId],
    enabled: clubId !== undefined && plantelId !== undefined,
    staleTime: 0,
    queryFn: async () => {
      const repo = await cargar();
      const [previa, previas, partidos, jugadores] = await Promise.all([
        repo.obtenerPrevia(previaId),
        repo.obtenerPreviasDelPlantel(clubId!, plantelId!),
        repo.obtenerPartidosDelPlantel(clubId!, plantelId!),
        repo.obtenerJugadoresDelPlantel(clubId!, plantelId!),
      ]);
      return { previa, previas, partidos, jugadores };
    },
  });
}

/**
 * Lo que necesita armar o editar las misiones: los chicos (nombres de menores, así no se guardan
 * en memoria) y, si se edita una previa que ya existe, esa previa.
 */
export function useDatosDeArmado(clubId: string | undefined, plantelId: string | undefined, previaId: string | null) {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['misiones', 'armar', clubId, plantelId, previaId],
    enabled: clubId !== undefined && plantelId !== undefined,
    staleTime: 0,
    gcTime: 0,
    queryFn: async () => {
      const repo = await cargar();
      const [jugadores, previa] = await Promise.all([
        repo.obtenerJugadoresDelPlantel(clubId!, plantelId!),
        previaId ? repo.obtenerPrevia(previaId) : Promise.resolve(null),
      ]);
      return { jugadores, previa };
    },
  });
}

export function useGuardarPrevia() {
  const cargar = useCargarRepositorio();
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: async (payload: PayloadDePrevia) => (await cargar()).guardarPrevia(payload),
    onSuccess: () => consultas.invalidateQueries({ queryKey: ['misiones'] }),
  });
}

export function useEstadisticasDeMisiones(partidoId: string | null) {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['misiones', 'estadisticas', partidoId],
    enabled: partidoId !== null,
    queryFn: async () => (await cargar()).obtenerEstadisticasParaMisiones(partidoId!),
  });
}

export function useEvaluarMisiones() {
  const cargar = useCargarRepositorio();
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: async (datos: EvaluacionAGuardar) => (await cargar()).evaluarMisiones(datos),
    onSettled: () => consultas.invalidateQueries({ queryKey: ['misiones'] }),
  });
}

/**
 * Si tiene foto en su carta y desde qué día la puede cambiar (`mi_foto_de_carta`, 0075). Es lo que decide si la
 * Vitrina ofrece «Subir mi foto», «Cambiar mi foto» o avisa la fecha. Null si quien llama no es un jugador con cuenta.
 * Un error llega como error de la consulta: la pantalla lo cuenta y el resto de la Vitrina se ve igual.
 */
export function useMiFotoDeCarta() {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'foto'],
    staleTime: 0,
    queryFn: async () => (await cargar()).miFotoDeCarta(),
  });
}

/**
 * La imagen de la foto de un chico como Blob, o null si no hay. La clave la elige quien llama (la del propio jugador
 * lleva la fecha de la subida, así una foto nueva no se confunde con la vieja). Se queda en memoria y se suelta al
 * salir de la cuenta; el navegador no guarda copia (se baja con `cache: 'no-store'`). Un error no se reintenta solo.
 */
export function useImagenDeFoto(clave: readonly unknown[], clubId: string | undefined, jugadorId: string | undefined, habilitada: boolean, staleTimeMs = 50 * 60_000) {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: clave,
    enabled: habilitada && clubId !== undefined && jugadorId !== undefined,
    staleTime: staleTimeMs,
    retry: false,
    queryFn: async () => (await cargar()).bajarFoto(clubId!, jugadorId!),
  });
}

/**
 * Sube la foto ya preparada. Con lo que sube la base (la fecha del cambio), la imagen queda guardada en memoria bajo
 * la clave nueva: se ve enseguida, sin volver a bajarla. Los errores llegan con su código en `message`.
 */
export function useSubirMiFoto(jugadorId: string | undefined) {
  const cargar = useCargarRepositorio();
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: async (archivo: Blob) => (await cargar()).subirMiFoto(archivo),
    onSuccess: (resultado, archivo) => {
      consultas.setQueryData(claveDeMiFoto(jugadorId, resultado.subidaEn), archivo);
    },
    onSettled: () => consultas.invalidateQueries({ queryKey: ['jugador', 'foto'], exact: true }),
  });
}

/** La clave de la imagen de la propia foto: con la fecha de la subida, para no confundir una foto con la anterior. */
export const claveDeMiFoto = (jugadorId: string | undefined, subidaEn: string | null | undefined) => ['jugador', 'foto', 'imagen', jugadorId, subidaEn] as const;

/**
 * La ruleta de esta semana (`ruleta_estado`, 0077): cuántos entrenamientos lleva, si puede girar y, si ya giró, qué
 * le salió. Con staleTime 0: si el profe tomó asistencia con la Vitrina abierta, al volver ya ve que puede girar.
 * Null si quien llama no es un jugador con cuenta.
 */
export function useEstadoDeRuleta() {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'ruleta'],
    staleTime: 0,
    queryFn: async () => (await cargar()).estadoDeRuleta(),
  });
}

/**
 * Gira la ruleta: el gajo y el premio los decide la base (`girar_ruleta`). El resultado queda en el estado de la
 * ruleta al toque (la pantalla ya lo está animando), y se refrescan lo que el premio cambia: la colección (sticker o
 * fondo) y los puntos. Los errores llegan con su código en `message` (FALTAN_ENTRENAMIENTOS).
 */
export function useGirarRuleta() {
  const cargar = useCargarRepositorio();
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: async () => (await cargar()).girarRuleta(),
    onSuccess: (salio) => {
      if (!salio) return;
      const resultado = { gajo: salio.gajo, premio: salio.premio };
      // La cuenta de prueba puede volver a girar: su estado no guarda el resultado.
      consultas.setQueryData<EstadoDeRuleta | null>(['jugador', 'ruleta'], (previo) =>
        previo && !previo.dePrueba ? { ...previo, disponible: false, resultado } : previo,
      );
    },
    onSettled: () => {
      // v2 (0081): el premio puede ser un sobre, un buff o un protector, además de puntos o un ítem.
      for (const queryKey of [['jugador', 'ruleta'], ['jugador', 'coleccion'], ['jugador', 'puntos'], ['jugador', 'tienda'], ['jugador', 'sobres']]) {
        void consultas.invalidateQueries({ queryKey });
      }
    },
  });
}

/**
 * Sólo la cuenta de prueba (0081): gira con el gajo `forzar` (null, al azar) sin guardar nada. No toca ninguna consulta:
 * no cambió nada en la base.
 */
export function useGirarRuletaDePrueba() {
  const cargar = useCargarRepositorio();
  return useMutation({
    mutationFn: async (forzar: number | null) => (await cargar()).girarRuletaDePrueba(forzar),
  });
}

// La economía de la Vitrina (0080/0081): Tienda, compras y sobres. Todo lo decide la base (precios, saldo, sorteo);
// estas consultas sólo traen y mandan. Comprar o abrir cambia saldo, sobres y colección: se refresca todo eso junto.
const LO_QUE_CAMBIA_LA_ECONOMIA = [['jugador', 'tienda'], ['jugador', 'sobres'], ['jugador', 'puntos'], ['jugador', 'coleccion']] as const;

function useRefrescarEconomia() {
  const consultas = useQueryClient();
  return () => {
    for (const queryKey of LO_QUE_CAMBIA_LA_ECONOMIA) void consultas.invalidateQueries({ queryKey: [...queryKey] });
  };
}

/** La Tienda de esta semana (`tienda_estado`). Con staleTime 0: el saldo cambia en el entrenamiento, no acá. */
export function useEstadoDeTienda() {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'tienda'],
    staleTime: 0,
    queryFn: async () => (await cargar()).estadoDeTienda(),
  });
}

/** Los sobres por abrir (de hitos, ruleta o comprados) y la Suerte Épica que le queda. */
export function useMisSobres() {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['jugador', 'sobres'],
    staleTime: 0,
    queryFn: async () => (await cargar()).misSobres(),
  });
}

/** Compra con puntos. Los errores llegan con su código en `message` (ERRORES_DE_ECONOMIA). */
export function useComprar() {
  const cargar = useCargarRepositorio();
  const refrescar = useRefrescarEconomia();
  return useMutation({
    mutationFn: async (articulo: ArticuloAComprar) => (await cargar()).comprar(articulo),
    onSettled: refrescar,
  });
}

/** Cubre una falta con un protector. Refresca la economía y la asistencia: la racha cambia. */
export function useUsarProtector() {
  const cargar = useCargarRepositorio();
  const refrescar = useRefrescarEconomia();
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: async (fecha: string) => (await cargar()).usarProtector(fecha),
    onSettled: () => {
      refrescar();
      void consultas.invalidateQueries({ queryKey: ['jugador', 'asistencia'] });
    },
  });
}

/**
 * Abre un sobre: uno suyo por id o, sólo la cuenta de prueba, uno de cualquier calidad sin guardar. Se usa con
 * `mutateAsync` desde `SobreConPremios`, que espera los premios para darlos vuelta. Lo refresca al terminar.
 */
export function useAbrirSobre() {
  const cargar = useCargarRepositorio();
  const refrescar = useRefrescarEconomia();
  return useMutation({
    mutationFn: async (pedido: { sobreId: string } | { calidad: CalidadDeSobre; conSuerte: boolean }) => {
      const repo = await cargar();
      return 'sobreId' in pedido ? repo.abrirSobre(pedido.sobreId) : repo.abrirSobreDePrueba(pedido.calidad, pedido.conSuerte);
    },
    onSettled: refrescar,
  });
}
