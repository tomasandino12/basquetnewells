import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCargarRepositorio } from './contexto';
import type { CamposDeEjercicio, CamposDeVariacion, DatosDePizarra, PayloadDeRecurso, Repositorio } from './repositorio';

// Recursos: la biblioteca de ejercicios y de jugadas del club. Las claves empiezan con «recursos».

export function useEjercicios(clubId: string | undefined) {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['recursos', 'ejercicios', clubId],
    enabled: clubId !== undefined,
    queryFn: async () => (await cargar()).obtenerEjercicios(clubId!),
  });
}

/** Los videos y links que el profe ofrece a sus jugadores. */
export function useRecursosDelClub(clubId: string | undefined) {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['recursos', 'videos', clubId],
    enabled: clubId !== undefined,
    queryFn: async () => (await cargar()).obtenerRecursos(clubId!),
  });
}

/** El conteo es un agregado: si falla, las tarjetas salen igual y dicen que no se pudo leer. */
export function useResumenDeRecursos(plantelId: string | undefined) {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['recursos', 'resumen', plantelId],
    enabled: plantelId !== undefined,
    queryFn: async () => (await cargar()).obtenerResumenRecursos(plantelId!).catch(() => null),
  });
}

/** Cuántos practicaron cada recurso: un agregado, así que si falla las tarjetas salen igual. Con null, aviso. */
export function usePracticasDelPlantel(plantelId: string | undefined) {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['recursos', 'practicas', plantelId],
    enabled: plantelId !== undefined,
    queryFn: async () => (await cargar()).practicasDelPlantel(plantelId!).catch(() => null),
  });
}

export function useJugadasDelClub(clubId: string | undefined) {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['recursos', 'jugadas', clubId],
    enabled: clubId !== undefined,
    queryFn: async () => (await cargar()).listarJugadas(clubId!),
  });
}

/** El detalle de un ejercicio: la pizarra es lo que importa; las notas y variaciones degradan solas. */
export function useDetalleDeEjercicio(clubId: string | undefined, ejercicioId: string | undefined) {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['recursos', 'ejercicio', clubId, ejercicioId],
    enabled: clubId !== undefined && ejercicioId !== undefined,
    queryFn: async () => {
      const repo = await cargar();
      const [ejercicio, notas, variaciones] = await Promise.all([
        repo.obtenerEjercicio(clubId!, ejercicioId!),
        repo.obtenerNotas(clubId!, ejercicioId!).catch(() => []),
        repo.obtenerVariaciones(clubId!, ejercicioId!).catch(() => []),
      ]);
      return { ejercicio, notas, variaciones };
    },
  });
}

export function usePlantelesDeJugada(clubId: string | undefined, jugadaId: string | undefined) {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['recursos', 'jugada-planteles', clubId, jugadaId],
    enabled: clubId !== undefined && jugadaId !== undefined,
    queryFn: async () => (await cargar()).plantelesDeJugada(clubId!, jugadaId!),
  });
}

export function useAsignarJugada(clubId: string, jugadaId: string) {
  const cargar = useCargarRepositorio();
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: async (plantelIds: string[]) => (await cargar()).asignarJugada(clubId, jugadaId, plantelIds),
    onSettled: () => consultas.invalidateQueries({ queryKey: ['recursos', 'jugada-planteles'] }),
  });
}

export function useDuplicarJugada(clubId: string) {
  const cargar = useCargarRepositorio();
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: async (datos: { nombre: string; tipo: string; datos: DatosDePizarra }) =>
      (await cargar()).crearJugada({ clubId, ...datos }),
    onSettled: () => consultas.invalidateQueries({ queryKey: ['recursos', 'jugadas'] }),
  });
}

/**
 * Escribir en la biblioteca: cada acción refresca la lista y el detalle (así el título nuevo o la
 * nota recién anotada se ven sin recargar). `hacer` recibe el repositorio ya cargado.
 */
function useEscrituraDeEjercicios<T>(hacer: (repo: Repositorio, datos: T) => Promise<unknown>) {
  const cargar = useCargarRepositorio();
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: async (datos: T) => hacer(await cargar(), datos),
    onSettled: () => consultas.invalidateQueries({ queryKey: ['recursos', 'ejercicio'] }).then(() => consultas.invalidateQueries({ queryKey: ['recursos', 'ejercicios'] })),
  });
}

/** Sin `ejercicioId` crea uno; con él, edita ese. */
export function useGuardarEjercicio(clubId: string) {
  return useEscrituraDeEjercicios<{ ejercicioId?: string; campos: CamposDeEjercicio }>(async (repo, { ejercicioId, campos }) =>
    ejercicioId ? repo.actualizarEjercicio(clubId, ejercicioId, campos) : repo.crearEjercicio({ clubId, ...campos }),
  );
}

export function useBorrarEjercicio(clubId: string) {
  return useEscrituraDeEjercicios<string>((repo, ejercicioId) => repo.borrarEjercicio(clubId, ejercicioId));
}

export function useAgregarNota(clubId: string, ejercicioId: string) {
  return useEscrituraDeEjercicios<string>((repo, texto) => repo.crearNota({ clubId, ejercicioId, texto }));
}

export function useBorrarNota(clubId: string) {
  return useEscrituraDeEjercicios<string>((repo, notaId) => repo.borrarNota(clubId, notaId));
}

/** Sin `variacionId` suma una al ejercicio; con él, edita esa. */
export function useGuardarVariacion(clubId: string, ejercicioId: string) {
  return useEscrituraDeEjercicios<{ variacionId?: string; campos: CamposDeVariacion }>(async (repo, { variacionId, campos }) =>
    variacionId ? repo.actualizarVariacion(clubId, variacionId, campos) : repo.crearVariacion({ clubId, ejercicioId, ...campos }),
  );
}

export function useBorrarVariacion(clubId: string) {
  return useEscrituraDeEjercicios<string>((repo, variacionId) => repo.borrarVariacion(clubId, variacionId));
}

/** Una jugada sola, para el editor (la lista del club trae todas; el editor pide la suya fresca). */
export function useJugada(clubId: string | undefined, jugadaId: string | undefined) {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['recursos', 'jugada', clubId, jugadaId],
    enabled: clubId !== undefined && jugadaId !== undefined,
    // Se edita en pantalla: no se refresca sola mientras el profe dibuja.
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async () => (await cargar()).obtenerJugada(clubId!, jugadaId!),
  });
}

/** Guarda los datos y el nombre de una jugada propia. */
export function useGuardarJugada(clubId: string, jugadaId: string) {
  const cargar = useCargarRepositorio();
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: async (datos: { nombre: string; tipo: string; datos: DatosDePizarra }) =>
      (await cargar()).guardarJugada(clubId, jugadaId, datos),
    onSettled: () => consultas.invalidateQueries({ queryKey: ['recursos', 'jugadas'] }),
  });
}

/** La pregunta opcional de una jugada propia, con la correcta. Se edita en pantalla: no se refresca sola. */
export function usePreguntaDeJugada(clubId: string | undefined, jugadaId: string | undefined) {
  const cargar = useCargarRepositorio();
  return useQuery({
    queryKey: ['recursos', 'pregunta', clubId, jugadaId],
    enabled: clubId !== undefined && jugadaId !== undefined,
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async () => (await cargar()).obtenerPreguntaJugada(clubId!, jugadaId!),
  });
}

/** Lo que cambia con la pregunta: la del editor y la que ven los chicos en sus jugadas. */
function useEscrituraDePregunta<T>(hacer: (repo: Repositorio, datos: T) => Promise<unknown>) {
  const cargar = useCargarRepositorio();
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: async (datos: T) => hacer(await cargar(), datos),
    onSettled: () => {
      void consultas.invalidateQueries({ queryKey: ['recursos', 'pregunta'] });
      void consultas.invalidateQueries({ queryKey: ['jugador', 'preguntas'] });
    },
  });
}

/** Pone o cambia la pregunta de una jugada propia. */
export function useGuardarPreguntaDeJugada(clubId: string, jugadaId: string) {
  return useEscrituraDePregunta<{ enunciado: string; opciones: string[]; correcta: number }>((repo, datos) =>
    repo.guardarPreguntaJugada(clubId, jugadaId, datos),
  );
}

/** Saca la pregunta de una jugada propia. */
export function useBorrarPreguntaDeJugada(clubId: string, jugadaId: string) {
  return useEscrituraDePregunta<void>((repo) => repo.borrarPreguntaJugada(clubId, jugadaId));
}

export function useBorrarJugada(clubId: string) {
  const cargar = useCargarRepositorio();
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: async (jugadaId: string) => (await cargar()).borrarJugada(clubId, jugadaId),
    onSettled: () => consultas.invalidateQueries({ queryKey: ['recursos', 'jugadas'] }),
  });
}

/** Un envío o un recurso nuevo cambia las tarjetas, el conteo y lo que ven los fichas de los chicos. */
function useEscrituraDeVideos<T>(hacer: (repo: Repositorio, datos: T) => Promise<unknown>) {
  const cargar = useCargarRepositorio();
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: async (datos: T) => hacer(await cargar(), datos),
    onSettled: () => consultas.invalidateQueries({ queryKey: ['recursos', 'videos'] }).then(() => consultas.invalidateQueries({ queryKey: ['recursos', 'resumen'] })),
  });
}

/** Ofrecer un recurso nuevo o enviar uno existente a los que faltan (ver `PayloadDeRecurso`). */
export function useGuardarRecurso() {
  return useEscrituraDeVideos<PayloadDeRecurso>((repo, payload) => repo.guardarRecurso(payload));
}

export function useBorrarRecurso(clubId: string) {
  return useEscrituraDeVideos<string>((repo, recursoId) => repo.borrarRecurso(clubId, recursoId));
}
