// La puerta de datos de React: sólo lo que las pantallas de web/ usan del repositorio.js de la app.
// Las pantallas piden el repositorio por el contexto, así las pruebas le dan uno inventado
// y nunca se carga el real (ni se toca la red).

import type { RepositorioCoord } from './repositorioCoord';

export interface Sesion {
  /** `user_metadata` lo edita la propia persona: sirve para mostrar su nombre, nunca para autorizar nada. */
  user: { id: string; email?: string; user_metadata?: { nombre?: unknown; [campo: string]: unknown } };
}

/** Lo que se manda a guardar_previa (lo arma `prepararPayloadPrevia`, que ya validó el borrador). */
export interface PayloadDePrevia {
  previaId: string;
  clubId: string;
  plantelId: string;
  fecha: string;
  rival: string | null;
  misionesJugador: unknown[];
  misionesEquipo: unknown[];
}

export interface Club {
  id: string;
  nombre: string;
  apodos: string[];
}

export interface PlantelDelClub {
  id: string;
  categoria: string;
  categoriaCodigo: string | null;
  codigoCabb: string | null;
  temporadaId: string | null;
}

export interface Roles {
  esEntrenador: boolean;
  esCoordinador: boolean;
}

export interface JugadorDelPlantel {
  id: string;
  nombreClave: string;
  /** «Apellido, Nombre», como lo deja la importación. */
  nombreLimpio: string;
  fechaNacimiento: string | null;
}

/** Una fila por fecha; lo que no se midió ese día es null (no se sabe), nunca 0. */
export interface MedicionCorporal {
  jugadorId: string;
  fechaMedicion: string;
  alturaCm: number | null;
  pesoKg: number | null;
  piernaCm: number | null;
  piernaFlexionadaCm: number | null;
}

export type EstadoAsistencia = 'presente' | 'ausente' | 'justificada';
/** Por qué faltó un chico que avisó (0066); null = avisó sin decir por qué. */
export type MotivoFalta = 'estudio' | 'familia' | 'enfermo' | 'viaje' | 'otro';

export interface Entrenamiento {
  id: string;
  fecha: string;
  hubo: boolean;
  filas: { jugadorId: string; estado: EstadoAsistencia; motivo?: MotivoFalta | null }[];
}

export interface Lesion {
  id: string;
  jugadorId: string;
  desde: string;
  /** El día del alta; null mientras sigue lesionado. */
  hasta: string | null;
  zona: string | null;
  lado: string | null;
  tipo: string | null;
}

/** Un día de práctica que el profe ya cerró. */
export interface CierreDePractica {
  fecha: string;
  cerradoEn: string;
}

/** Una fila de reconocimiento para cerrar la práctica. `origen` 'ia' = vino de la nota rápida; el profe que guarda es el responsable igual. */
export interface FilaDeReconocimiento {
  jugadorId: string;
  tipo: string;
  mensaje?: string | null;
  origen?: 'profe' | 'ia';
}

/** Lo que propone la IA, todavía con la etiqueta («Jugador 2»): nunca un nombre. */
export interface PropuestaDeNota {
  jugador: string;
  tipo: string;
  mensaje: string;
}

export interface SesionMedicion {
  id: string;
  fecha: string;
  tipo: string;
}

/** Lo que manda cada test a guardar_sesion_medicion (lo arma src/data/prepararPayloadMedicion.js). */
export interface PayloadDeMedicion {
  clubId: string;
  plantelId: string;
  fecha: string;
  tipo: 'tiro' | 'salto' | 'sprint' | 'yoyo';
  sesionId: string;
  mediciones: Record<string, unknown>[];
  [extra: string]: unknown;
}

export interface MedicionTiro {
  sesionId: string;
  jugadorId: string;
  posicion: string;
  anotados: number | null;
  intentos: number | null;
}

/** Meta del cuerpo técnico por zona (porcentaje). Una zona que no está en el mapa no tiene meta: no es 0 %. */
export type MetasDeZona = Record<string, number>;

/** Una fila del inventario de material del club. `pesoKg` null = sin peso (no es 0). */
export interface MaterialDelClub {
  id: string;
  tipo: string;
  pesoKg: number | null;
  detalle: string;
  cantidad: number;
  actualizadoPor: string | null;
  actualizadoEn: string;
}

/** Lo que valida `validarMaterial` (src/data/inventario.js) y se manda a guardar. */
export interface FilaDeMaterial {
  tipo: string;
  pesoKg: number | null;
  detalle: string;
  cantidad: number;
}

export interface PreviaDelPlantel {
  id: string;
  fecha: string;
  rival: string | null;
  plantelId: string;
  partidoId: string | null;
  evaluada: boolean;
}

export interface PartidoDelPlantel {
  id: string;
  fecha: string;
  rivalNombre: string | null;
  puntosPropios?: number | null;
  puntosRival?: number | null;
  condicionPropia?: 'local' | 'visitante' | null;
}

/** Lo que un jugador hizo en un partido; null = no se pudo leer (no es 0). */
export interface EstadisticaDePartido {
  partidoId: string;
  jugadorId: string;
  minSegundos: number | null;
  pts: number | null;
  dosAnotados: number | null;
  dosIntentados: number | null;
  tresAnotados: number | null;
  tresIntentados: number | null;
  libresAnotados: number | null;
  libresIntentados: number | null;
}

/** Cada peso anotado de un chico en un ejercicio, y el ejercicio con su bloque del plan. */
export interface CargasDelPlantel {
  movimientos: { jugadorId: string; pasoId: string; kg: number; fecha: string; orden: number }[];
  ejercicios: { pasoId: string; nombre: string; bloque: string | null }[];
}

/** Un plan de fuerza importado de una planilla: las fechas son las de sus sesiones. */
export interface EjercicioDeFuerza {
  id: string;
  clave: string;
  nombre: string;
  bloque: string | null;
  link: string | null;
}

export interface PlanFisico {
  id: string;
  nombreArchivo: string;
  creadoEn: string;
  fechas: string[];
}

export interface LineaFisico {
  id: string;
  orden: number | null;
  bloque: string | null;
  nombreOriginal: string;
  series: number | null;
  reps: string | null;
  cargaSugerida: string | null;
  pausa: string | null;
  notas: string | null;
  /** Una línea sin video es el caso normal. */
  video: { nombre: string; link: string } | null;
}

export interface SesionFisico {
  id: string;
  fecha: string;
  lineas: LineaFisico[];
}

/** El escalón de un ejercicio (cuánto suma + y resta −), uno para todo el club. `paso: null` es «todavía sin definir». */
export interface PasoFuerza {
  id: string;
  clave: string;
  nombre: string;
  paso: number | null;
}

/** El último peso de un chico en un ejercicio y desde cuándo. */
export interface EscalonActual {
  jugadorId: string;
  kg: number;
  desde: string;
}

/** Un ejercicio de la biblioteca del club. */
export interface EjercicioDeLista {
  id: string;
  titulo: string;
  tema: string;
  descripcion: string | null;
  enlace: string | null;
  material: string | null;
  /** Texto libre: «6 a 12» es la respuesta real de un profe. */
  jugadores: string | null;
  categorias: string | null;
  creadoPor: string | null;
  creadoEn: string;
  /** Señal de presencia (no un contador): hay alguna nota de uso. */
  tieneNotas: boolean;
  cantidadVariaciones: number;
}

/** Un ejercicio pedido solo: trae la pizarra, que la lista no trae. */
export interface EjercicioCompleto extends Omit<EjercicioDeLista, 'tieneNotas' | 'cantidadVariaciones'> {
  pizarra: DatosDePizarra | null;
}

/** Los campos de texto de un ejercicio, tal cual los escribió el profe (vacío = no se cargó). */
export interface CamposDeEjercicio {
  titulo: string;
  tema: string;
  descripcion: string;
  enlace: string;
  material: string;
  jugadores: string;
  categorias: string;
}

export interface CamposDeVariacion {
  titulo: string;
  nivel: number;
  eje: string | null;
  descripcion: string;
}

export interface NotaDeEjercicio {
  id: string;
  texto: string;
  creadoPor: string | null;
  creadoEn: string;
}

export interface VariacionDeEjercicio {
  id: string;
  nivel: number;
  eje: string | null;
  titulo: string;
  descripcion: string | null;
  creadoPor?: string | null;
  creadoEn: string;
}

/** Una ficha de la pizarra: x e y van de 0 a 1 sobre la cancha. */
export interface FichaDePizarra {
  id: string;
  tipo: 'ataque' | 'defensa' | 'cono' | 'fila' | 'entrenador';
  numero?: number | null;
  x: number;
  y: number;
  cantidad?: number;
}

export interface AccionDePizarra {
  tipo: string;
  ficha: string;
  a?: string;
  hasta?: { x: number; y: number };
  control?: { x: number; y: number } | null;
}

/** El JSON de una jugada o de la pizarra de un ejercicio (modo 'ejercicio'). */
export interface DatosDePizarra {
  modo?: 'ejercicio';
  cancha: 'media' | 'entera';
  fichas: FichaDePizarra[];
  pelota?: string | null;
  pelotas?: (string | null)[];
  pasos: { acciones: AccionDePizarra[]; nota?: string | null }[];
}

export interface JugadaDelClub {
  id: string;
  nombre: string;
  tipo: string;
  datos: DatosDePizarra;
  creadoPor: string | null;
  esMia: boolean;
  actualizadoEn: string;
}

/** Quien tiene cuenta de jugador: lo único que la base le da sobre sí mismo (mi_ficha). */
export interface FichaDeJugador {
  jugadorId: string;
  clubId: string;
  clubNombre: string;
  nombre: string;
  planteles: { plantelId: string; categoriaCodigo: string | null; categoria: string }[];
}

/** Una línea del plan tal como la entrega mi_plan: igual que la del profe, con el nombre original del ejercicio. */
export interface LineaDeMiPlan {
  id: string;
  orden: number | null;
  bloque: string | null;
  nombreOriginal: string;
  series: number | null;
  reps: string | null;
  cargaSugerida: string | null;
  pausa: string | null;
  notas: string | null;
  video: { nombre: string; link: string } | null;
}

export interface SesionDeMiPlan {
  id: string;
  fecha: string;
  lineas: LineaDeMiPlan[];
}

export interface MiPlan {
  planes: { planId: string; plantelId: string; categoria: string; nombreArchivo: string; sesiones: SesionDeMiPlan[] }[];
  /** El último peso del jugador en cada ejercicio, unido a la línea por la clave del nombre. */
  pesos: { clave: string; nombre: string; kg: number }[];
}

/** Lo que mi_progreso entrega: sólo lo del propio jugador. La forma fina la consumen las funciones puras de src/data. */
export interface MiProgreso {
  partidos: unknown[];
  tiro: unknown[];
  saltos: { sesionId: string; fecha: string; test: string; intentos: { intento: number; tiempoVueloMs: number | null }[] }[];
  sprints: {
    sesionId: string;
    fecha: string;
    distanciaM: number;
    intentos: { intento: number; tiempoMs: number | null; parcialMs: number | null; origen: string }[];
  }[];
  yoyos: unknown[];
  escalones: unknown[];
}

export interface RecursoDelJugador {
  id: string;
  titulo: string;
  descripcion: string | null;
  enlace: string | null;
  fecha: string;
  /** Sólo para decidir si se puede practicar (los de `lectura` no) y cuántas veces por semana. Pueden faltar. */
  tipo?: string | null;
  frecuenciaSemanal?: number | null;
}

/** Un recurso que el profe ofrece a sus jugadores (video, PDF o link), con a quién se le mandó. */
export interface RecursoDelClub {
  id: string;
  titulo: string;
  descripcion: string;
  enlace: string | null;
  tipo: string | null;
  frecuenciaSemanal: number | null;
  minutos: number | null;
  creadoPor: string | null;
  creadoEn: string;
  envios: { jugadorId: string; fecha: string }[];
}

/**
 * Lo que recibe `guardar_recurso` (0038). Sin `recursoId` crea un recurso (con `recursoIdNuevo`, el id del
 * formulario abierto, para que un reintento no lo duplique); con `recursoId` sólo suma envíos a ese.
 */
export interface PayloadDeRecurso {
  clubId: string;
  recursoId: string | null;
  recursoIdNuevo: string | null;
  titulo: string | null;
  descripcion: string | null;
  enlace: string | null;
  tipo?: string | null;
  frecuenciaSemanal?: number | null;
  minutos?: number | null;
  fecha: string;
  jugadorIds: string[];
}

/** Conteos del plantel sin nombres; `abrieron` viene null si hay tan pocas cuentas que delataría a alguien. */
export interface ResumenDeRecursos {
  conCuenta: number;
  abrieronAlguno: number | null;
  recursos: {
    recursoId: string;
    enviados: number;
    conCuenta: number;
    abrieron: number | null;
    primerasEsteMes: number | null;
    primerasMesAnterior: number | null;
  }[];
}

/** Una marca de «hoy practiqué esto». `recursoId` es null si el recurso se borró después. */
export interface PracticaMarcada {
  fecha: string;
  recursoId: string | null;
}

/** Un repaso de jugada de los últimas 12 semanas. `jugadaId` es null si la jugada se borró; `acerto` null si no tenía pregunta. */
export interface RepasoMarcado {
  fecha: string;
  jugadaId: string | null;
  acerto: boolean | null;
}

/** Lo que devuelve marcar el repaso de hoy. Con `yaHoy`, `acerto` es el de su primer intento (un intento por día). */
export interface ResultadoDeRepaso {
  acerto: boolean | null;
  yaHoy: boolean;
}

/** La pregunta de una jugada como la ve el jugador: sin cuál es la correcta (no sale nunca de la base). */
export interface PreguntaDeJugada {
  jugadaId: string;
  enunciado: string;
  opciones: string[];
}

/** La pregunta como la ve su autor: con la correcta, que cuenta desde 0. */
export interface PreguntaDeJugadaCompleta extends PreguntaDeJugada {
  correcta: number;
}

/** Una misión del partido ya evaluada, de las del propio jugador. `fecha` es la de la previa; sin comentario ni autor. */
export interface MisionEvaluadaPropia {
  fecha: string;
  estado: 'logrado' | 'en_proceso' | 'no_logrado';
  /** Con número: `metrica` + `valor`; escrita a mano: `texto`. Lo otro es null. */
  metrica: string | null;
  valor: number | null;
  texto: string | null;
}

/** Un reconocimiento del profe al jugador. Nunca dice quién lo escribió ni de dónde vino. */
export interface ReconocimientoPropio {
  fecha: string;
  tipo: string;
  mensaje: string | null;
}

/** Las seis stats de la carta, cada una un entero de 40 a 99 (todos arrancan en 40: la base no guarda «no se sabe»). */
export type StatsDeCarta = Record<'CON' | 'TEC' | 'TIR' | 'TAC' | 'FIS' | 'ACT', number>;

/** La calidad de la carta según su OVR; Rojinegro y Leyenda no tienen división (`division` null). */
export type CalidadDeCarta = 'bronce' | 'plata' | 'oro' | 'club' | 'leyenda';

/** Una edición especial de una semana (el marco y la etiqueta de la carta), por logros. Las stats son las mismas. */
export type EdicionDeCarta = 'destacado' | 'en_llamas' | 'volvio' | 'record';

/**
 * La carta de una semana cerrada, como la calcula la base (0072). `lunes` es null en la carta inicial de quien
 * todavía no tiene ninguna semana cerrada. `xp` es lo que sobra hacia el próximo +1 de cada stat (0 a lo que cuesta
 * ese punto): sólo la ve el propio jugador, al profe le llega null.
 */
export interface CartaDelJugador {
  lunes: string | null;
  stats: StatsDeCarta;
  xp: StatsDeCarta | null;
  edicion: EdicionDeCarta | null;
  ovr: number;
  calidad: CalidadDeCarta;
  division: 1 | 2 | 3 | null;
}

/** Su carta y la de la semana anterior (null con una sola guardada): con la anterior se anima lo que subió. */
export interface MiCarta {
  actual: CartaDelJugador;
  anterior: CartaDelJugador | null;
}

/** La carta actual de un chico del plantel, para el profe: sin experiencia. */
export interface CartaDeJugadorDelPlantel extends CartaDelJugador {
  jugadorId: string;
}

/**
 * Un movimiento de la libreta de puntos, como lo da `mis_puntos` (0073). `tipo` es el del reconocimiento, `prueba` la
 * de la marca personal y `racha` a cuántos seguidos llegó: lo que no aplica, null. Nunca quién lo escribió, de qué
 * plantel vino ni qué lesión fue (la base no lo manda).
 */
export interface MovimientoDePuntos {
  fecha: string;
  motivo: 'presente' | 'racha' | 'reconocimiento' | 'marca_personal' | 'volvio_de_lesion' | 'ruleta';
  puntos: number;
  tipo: string | null;
  prueba: 'tiro' | 'salto' | 'sprint' | 'yoyo' | null;
  racha: number | null;
}

/** Su saldo y los últimos 30 movimientos, más nuevos primero. */
export interface MisPuntos {
  saldo: number;
  movimientos: MovimientoDePuntos[];
}

/** El saldo de un chico del plantel, para el profe: sólo el número, nunca el detalle (los movimientos son del chico). */
export interface SaldoDeJugadorDelPlantel {
  jugadorId: string;
  saldo: number;
}

/**
 * Un sticker pegado en el escenario libre (0078): el centro en % del escenario (decimales, sin lugares fijos), el
 * giro en grados, la escala y la capa entre los stickers (1 es la de más atrás; siempre detrás de la carta). Los
 * topes son `ESCENARIO_LIBRE` de `@datos/coleccion.js`.
 */
export interface StickerEnEscenario {
  instanceId: string;
  stickerId: string;
  xPct: number;
  yPct: number;
  rotation: number;
  scale: number;
  zIndex: number;
  /** Sólo si se pegó la versión holo (0080); sin la clave, la normal. */
  variante?: 'holo';
}

/**
 * Su escenario de la Vitrina (0077, libre desde 0078): el fondo (null es «sin fondo»: sólo los reflectores), el
 * sticker del dorso de la carta (null, ninguno) y hasta 12 stickers pegados alrededor.
 */
export interface EscenarioDelJugador {
  fondo: string | null;
  carta: string | null;
  stickers: StickerEnEscenario[];
}

/** Su Vitrina entera (0080): el escenario más el título y el fondo de carta elegidos (null, ninguno). */
export interface VitrinaDelJugador extends EscenarioDelJugador {
  titulo?: string | null;
  fondoCarta?: string | null;
}

/**
 * Los ids que tiene (lo inicial más lo que le dio la ruleta, los sobres y la Tienda; lo calcula la base) y su
 * escenario. `holo` son los stickers que tiene en variante holo. Desde 0080 el repo siempre manda fondosCarta,
 * titulos, holo y el título y fondo de carta del escenario; son opcionales acá sólo para que las colecciones
 * inventadas de antes de 0080 (pruebas y sandbox) sigan valiendo hasta que una pantalla los use.
 */
export interface MiColeccion {
  stickers: string[];
  fondos: string[];
  fondosCarta?: string[];
  titulos?: string[];
  holo?: string[];
  escenario: VitrinaDelJugador;
}

export type CalidadDeSobre = CalidadDeCarta;
export type RarezaDeItem = 'comun' | 'raro' | 'epico' | 'legendario';
export type TipoDeColeccionable = 'sticker' | 'fondo' | 'fondo_carta' | 'titulo';
export type VarianteDeItem = 'normal' | 'holo';

/** Un sobre cerrado que espera abrirse. `origen`: de un hito de la carta, de la ruleta o comprado. */
export interface SobreSinAbrir {
  id: string;
  calidad: CalidadDeSobre;
  origen: string;
  creadoEn: string;
}

/** Los sobres por abrir y cuántos sobres de Suerte Épica x2 le quedan. */
export interface MisSobres {
  sinAbrir: SobreSinAbrir[];
  suerte: number;
}

/** Un premio del sobre. `repetido`: ya lo tenía y se le compensó con `puntos` (si no, 0). */
export interface PremioDeSobre {
  tipo: TipoDeColeccionable;
  id: string;
  variante: VarianteDeItem;
  rareza: RarezaDeItem;
  repetido: boolean;
  puntos: number;
}

/** Lo que salió al abrir un sobre (lo sortea la base). `id` es null en el de prueba. */
export interface AperturaDeSobre {
  id: string | null;
  calidad: CalidadDeSobre;
  premios: PremioDeSobre[];
  conSuerte: boolean;
  yaAbierto: boolean;
  dePrueba?: boolean;
}

/** Un buff activo: Puntos x2 hasta una fecha, o Suerte Épica x2 por una cantidad de sobres. */
export interface BuffActivo {
  tipo: 'puntos_x2' | 'suerte_epica_x2';
  hasta: string | null;
  sobresRestantes: number | null;
}

export interface ItemDeRotacion {
  tipo: TipoDeColeccionable;
  id: string;
  variante: VarianteDeItem;
  rareza: RarezaDeItem;
  precio: number;
  loTenes: boolean;
}

/** La Tienda de esta semana (`tienda_estado`, 0081). `cierraEn` es el próximo lunes 00:00 de Argentina. */
export interface EstadoDeTienda {
  saldo: number;
  protectores: number;
  maxProtectores: number;
  /** Las faltas de los últimos 7 días que puede cubrir con un protector (AAAA-MM-DD, 0083). */
  faltasCubribles: string[];
  buffs: BuffActivo[];
  sobresSinAbrir: number;
  rotacion: ItemDeRotacion[];
  sobres: { calidad: CalidadDeSobre; precio: number }[];
  protector: { precio: number; max: number };
  lunes: string;
  cierraEn: string;
  dePrueba: boolean;
}

/** Qué se compra: un sobre (`id` = calidad), un protector (sin `id`) o un ítem de la rotación. */
export type ArticuloAComprar =
  | { tipo: 'sobre'; id: CalidadDeSobre }
  | { tipo: 'protector'; id?: null }
  | { tipo: TipoDeColeccionable; id: string; variante?: VarianteDeItem };

/** Lo comprado. `sobre` es el id del sobre cerrado si se compró uno; `saldo`, el que queda. */
export interface Compra {
  tipo: 'sobre' | 'protector' | TipoDeColeccionable;
  id: string | null;
  variante: VarianteDeItem;
  precio: number;
  sobre: string | null;
  saldo: number;
  dePrueba: boolean;
}

/** Una falta cubierta (`usar_protector`, 0083): los protectores que quedan y los puntos de racha que trajo. */
export interface ProtectorUsado {
  fecha: string;
  protectores: number;
  puntos: number;
  dePrueba: boolean;
}

/**
 * Un premio de la ruleta (v2, 0081). Puntos: el monto en `id` ('10', '15'); null en los giros viejos de 0077 (+5).
 * El gajo de protector (con 2 guardados) y el de la rotación (sin nada que darle) guardan `puntos` '10'. El gajo de la
 * rotación da un ítem del catálogo; los giros viejos dieron sticker o fondo.
 */
export type PremioDeLaRuleta =
  | { tipo: 'puntos'; id: string | null }
  | { tipo: 'buff'; id: 'suerte_epica_x2' | 'puntos_x2' }
  | { tipo: 'sobre'; id: CalidadDeSobre }
  | { tipo: 'protector'; id: null }
  | { tipo: TipoDeColeccionable; id: string };

/** Lo que salió: el índice del gajo (en `GAJOS_V2`; los giros viejos, en `GAJOS_DE_LA_RULETA`) y su premio. */
export interface ResultadoDeRuleta {
  gajo: number;
  premio: PremioDeLaRuleta;
}

/** La ruleta de esta semana: `disponible` es «puede girar ahora» (no giró y llegó a la meta). */
export interface EstadoDeRuleta {
  disponible: boolean;
  entrenamientos: number;
  meta: number;
  lunes: string;
  resultado: ResultadoDeRuleta | null;
  /** Cuenta de prueba (0079): tiene todo, gira cuando quiere y no se guarda nada. Lo decide la base. */
  dePrueba?: boolean;
}

/** Una semana en que la carta cambió de escalón (o la primera guardada). */
export interface HitoDeCarta {
  lunes: string;
  ovr: number;
  calidad: CalidadDeCarta;
  division: 1 | 2 | 3 | null;
}

/** Si el jugador tiene foto en su carta y desde qué día la puede cambiar (`proximoCambio`, AAAA-MM-DD en hora de Argentina; null si ya puede). Sin la ruta del archivo. */
export interface MiFotoDeCarta {
  tieneFoto: boolean;
  subidaEn: string | null;
  proximoCambio: string | null;
}

/** Si un chico del plantel tiene foto en su carta: sólo el sí o el no, la imagen se pide aparte. */
export interface FotoDeJugadorDelPlantel {
  jugadorId: string;
  tieneFoto: boolean;
}

/** Un día de asistencia del jugador. `vino: null` es «no se tomó» o «pausa por lesión»: no suma ni corta la racha. */
export interface DiaDeAsistenciaPropia {
  fecha: string;
  vino: boolean | null;
  /** Una falta que cubrió un protector (0083): sigue siendo falta, pero no corta la racha. */
  cubierto?: boolean;
}

/** Cuántos chicos del plantel practicaron, sin nombres; los conteos vienen null con menos de 3 cuentas (no es 0). */
export interface PracticasDelPlantel {
  conCuenta: number;
  marcaronEstaSemana: number | null;
  recursos: { recursoId: string; estaSemana: number | null; algunaVez: number | null }[];
}

export interface JugadaDelJugador {
  id: string;
  nombre: string;
  tipo: string;
  datos: DatosDePizarra;
}

/** Una misión de una previa de partido (de un jugador o del equipo). `estado: null` = sin evaluar. */
export interface MisionDePrevia {
  id: string;
  jugadorId?: string | null;
  /** Null en una misión escrita a mano (con texto, sin número). */
  metrica: string | null;
  comparador?: string | null;
  meta?: number | null;
  estado: 'logrado' | 'en_proceso' | 'no_logrado' | null;
  comentario: string | null;
  [campo: string]: unknown;
}

/** Una misión de un chico con la fecha y el rival de su previa (la forma que arma `misionesConPrevia`). */
export interface MisionDelJugador {
  id: string;
  previaId: string;
  metrica: string | null;
  valor?: number | null;
  texto?: string | null;
  estado: 'logrado' | 'en_proceso' | 'no_logrado' | null;
  comentario: string | null;
  fecha: string;
  rival: string | null;
  partidoId: string | null;
}

/** Un recurso que se le mandó a un chico. */
export interface EnvioDeRecurso {
  fecha: string;
  recursoId: string | null;
  titulo: string | null;
  enlace: string | null;
}

/** Lo que devuelve la historia por temporada de un chico (listas crudas; las agrupa `@datos/historiaJugador.js`). */
export type HistoriaDelJugadorCruda = Record<string, unknown[]>;

export interface PreviaCompleta {
  id: string;
  fecha: string;
  rival: string | null;
  partidoId: string | null;
  misionesJugador: MisionDePrevia[];
  misionesEquipo: MisionDePrevia[];
}

export interface PartidoConMarcador extends PartidoDelPlantel {
  puntosPropios: number | null;
  puntosRival: number | null;
}

export interface EvaluacionAGuardar {
  previaId: string;
  partidoId: string | null;
  evaluaciones: { tipo: 'jugador' | 'equipo'; id: string; estado: string | null; comentario: string | null }[];
}

/** Un pedido de un chico para entrar a una categoría. El código de aprobación no viaja acá: el chico lo muestra en persona. */
export interface SolicitudDelPlantel {
  id: string;
  userId: string;
  nombre: string | null;
  creadoEn: string;
  emailEnmascarado: string | null;
  fechaNacimiento: string | null;
}

/** Lo que la base deja ver de cada ficha del club para no duplicar: `plantelesActuales` sólo trae los planteles propios. */
export interface JugadorDelClub {
  id: string;
  nombreClave: string;
  nombreLimpio: string;
  plantelesActuales: string[];
}

export interface ChicoDeFamilia {
  vinculoId: string;
  nombre: string;
  clubNombre: string;
  categorias: string | null;
}

export interface ResponsableDeJugador {
  id: string;
  email: string;
}

/** Una fila del catálogo de «soy jugador de un club»: una por categoría de cada club. */
export interface CategoriaParaSolicitar {
  clubId: string;
  clubNombre: string;
  plantelId: string;
  categoriaCodigo: string | null;
  categoriaNombre: string;
}

export interface MiSolicitud {
  id: string;
  estado: 'pendiente' | 'aprobada' | 'rechazada' | string;
  clubNombre: string;
  categoriaNombre: string;
  creadoEn: string;
  /** El que el chico le muestra en persona al profe. */
  codigo: string | null;
}

/** Lo que se manda a aprobar_solicitud_jugador: vincula a una ficha que existe o crea una nueva. */
export type AprobacionDeSolicitud =
  | { solicitudId: string; jugadorId: string; codigo: string }
  | { solicitudId: string; nombreClave: string; nombreLimpio: string; fechaNacimiento: string; codigo: string; desambiguador?: string };

export interface Repositorio extends RepositorioCoord {
  // Familias y altas (los pedidos de entrada, el alta a mano, los mails de la familia).
  obtenerJugadoresDelClub(clubId: string): Promise<JugadorDelClub[]>;
  altaJugadorManual(datos: {
    clubId: string;
    nombreClave: string;
    nombreLimpio: string;
    plantelId: string;
    temporadaId: string | null;
    desde: string;
  }): Promise<unknown>;
  crearPertenencia(datos: { clubId: string; jugadorId: string; plantelId: string; temporadaId: string | null; desde: string }): Promise<void>;
  aprobarSolicitud(datos: AprobacionDeSolicitud): Promise<unknown>;
  rechazarSolicitud(solicitudId: string): Promise<void>;
  revocarCuentaJugador(jugadorId: string): Promise<void>;
  jugadorTieneCuenta(jugadorId: string): Promise<boolean>;
  obtenerResponsablesDeJugador(jugadorId: string): Promise<ResponsableDeJugador[]>;
  agregarResponsable(clubId: string, jugadorId: string, email: string): Promise<void>;
  quitarResponsable(responsableId: string): Promise<void>;
  vincularPorMail(): Promise<number>;
  obtenerMisChicos(): Promise<ChicoDeFamilia[]>;
  obtenerClubesParaSolicitar(): Promise<CategoriaParaSolicitar[]>;
  crearSolicitudJugador(datos: { clubId: string; plantelId: string; fechaNacimiento: string }): Promise<void>;
  obtenerMiSolicitud(): Promise<MiSolicitud | null>;
  // Vista del jugador (cuenta de jugador: la base sólo le da lo suyo).
  obtenerMiFicha(): Promise<FichaDeJugador | null>;
  obtenerMiPlan(): Promise<MiPlan>;
  obtenerMiProgreso(): Promise<MiProgreso>;
  misJugadas(): Promise<JugadaDelJugador[]>;
  obtenerMisRecursos(): Promise<RecursoDelJugador[]>;
  /** Sus marcas de práctica de las últimas 12 semanas. Null si no es un jugador con cuenta. */
  misPracticas(): Promise<PracticaMarcada[] | null>;
  /** Marca o desmarca (`hecho` false) la práctica de HOY; la fecha la pone el servidor. Devuelve las marcas ya al día. */
  marcarPractica(recursoId: string, hecho: boolean): Promise<PracticaMarcada[] | null>;
  /** Su asistencia de los últimos 12 meses, un día por fecha. Null si no es un jugador con cuenta. */
  miAsistencia(): Promise<DiaDeAsistenciaPropia[] | null>;
  /** Las preguntas de las jugadas que ve (sin la correcta). */
  misPreguntasDeJugadas(): Promise<PreguntaDeJugada[]>;
  /** Marca el repaso de HOY (`opcion` desde 0 si la jugada tiene pregunta, null si no). Null si no es un jugador con cuenta o la jugada no es suya. */
  marcarRepaso(jugadaId: string, opcion: number | null): Promise<ResultadoDeRepaso | null>;
  /** Sus repasos de las últimas 12 semanas. Null si no es un jugador con cuenta. */
  misRepasos(): Promise<RepasoMarcado[] | null>;
  /** Sus misiones evaluadas de los últimos 12 meses. Null si no es un jugador con cuenta. */
  misMisiones(): Promise<MisionEvaluadaPropia[] | null>;
  /** Sus reconocimientos de los últimos 12 meses. Null si no es un jugador con cuenta. */
  misReconocimientos(): Promise<ReconocimientoPropio[] | null>;
  /** Cierra las semanas que falten (lo hace la base) y devuelve su carta y la anterior. Null si no es un jugador con cuenta. */
  actualizarMiCarta(): Promise<MiCarta | null>;
  /** Su saldo de puntos y los últimos 30 movimientos, sin autor. Null si no es un jugador con cuenta. */
  misPuntos(): Promise<MisPuntos | null>;
  /** Si tiene foto y desde cuándo la puede cambiar, sin abrir una subida. Null si no es un jugador con cuenta. */
  miFotoDeCarta(): Promise<MiFotoDeCarta | null>;
  /**
   * Sube la foto ya preparada en el celular (webp, hasta 300 KB). Los errores traen su código en `message`: TIPO, VACIA, PESADA,
   * SIN_CUENTA, FUERA_DEL_CLUB y FOTO_EN_PLAZO (con `proximoCambio`, AAAA-MM-DD, en el error).
   */
  subirMiFoto(archivo: Blob): Promise<{ subidaEn: string; proximoCambio: string }>;
  /** La foto de un chico, lista para mostrar (el enlace firmado de 1 hora se pide y se baja adentro). Null si no hay o no se puede ver. */
  bajarFoto(clubId: string, jugadorId: string): Promise<Blob | null>;
  obtenerRecursos(clubId: string): Promise<RecursoDelClub[]>;
  /** Null si quien llama no es entrenador del plantel. */
  obtenerResumenRecursos(plantelId: string): Promise<ResumenDeRecursos | null>;
  /** Cuántos practicaron cada recurso, sin nombres. Null si quien llama no es entrenador del plantel. */
  practicasDelPlantel(plantelId: string): Promise<PracticasDelPlantel | null>;
  guardarRecurso(payload: PayloadDeRecurso): Promise<unknown>;
  /** Se lleva los envíos y las aperturas. Lanza 'NO_ES_TUYO' si es de otro profe. */
  borrarRecurso(clubId: string, recursoId: string): Promise<void>;
  /** No lanza: abrir un recurso no depende de que se anote. */
  registrarAperturaDeRecurso(recursoId: string): Promise<void>;
  // Misiones de un partido (las evalúa el profe).
  obtenerPrevia(previaId: string): Promise<PreviaCompleta | null>;
  obtenerMisionesDelJugador(jugadorId: string): Promise<{ misiones: { previaId: string; [campo: string]: unknown }[]; previas: { id: string; [campo: string]: unknown }[] }>;
  obtenerHistoriaDelJugador(jugadorId: string): Promise<HistoriaDelJugadorCruda>;
  obtenerEnviosDeJugador(clubId: string, jugadorId: string): Promise<EnvioDeRecurso[]>;
  obtenerEstadisticasParaMisiones(partidoId: string): Promise<{ jugadorId: string; [columna: string]: unknown }[]>;
  evaluarMisiones(datos: EvaluacionAGuardar): Promise<unknown>;
  /** Todo o nada: guarda la previa con sus misiones. Un reintento con los mismos ids no duplica. */
  guardarPrevia(payload: PayloadDePrevia): Promise<unknown>;
  /** Guarda el nombre propio en los metadatos de la cuenta y devuelve el usuario ya actualizado. */
  guardarMiNombre(nombre: string): Promise<Sesion['user']>;
  /** El usuario tal como lo guarda el servidor (el nombre y las marcas de la cuenta), o null sin sesión. */
  obtenerMiUsuario(): Promise<Sesion['user'] | null>;
  /** Si esta cuenta ya aceptó esa versión de los Términos y la Política de privacidad. */
  yaAceptoLegal(version: string): Promise<boolean>;
  /** Deja constancia de la aceptación (autor y fecha los sella el servidor). */
  aceptarLegal(version: string): Promise<void>;
  /** ¿Coordinación rechazó el pedido de esta cuenta? Sólo el hecho. */
  miPedidoDescartado(): Promise<boolean>;
  /** «Fue un error»: la cuenta rechazada vuelve a la lista de pendientes. */
  volverAPedirAcceso(): Promise<void>;
  obtenerPlanesFisicos(clubId: string, plantelId: string): Promise<PlanFisico[]>;
  obtenerPlanFisico(planId: string): Promise<SesionFisico[]>;
  /** La biblioteca de ejercicios de fuerza del club: contra ella se reconoce qué ejercicio del plan ya tiene video. */
  obtenerEjerciciosFuerza(clubId: string): Promise<EjercicioDeFuerza[]>;
  /** importar_plan_fisico: el plan, sus sesiones y sus ejercicios entran juntos o no entra nada. El payload lo arma prepararPayloadPlanFisico.js. */
  importarPlanFisico(payload: unknown): Promise<{ sesiones: number; ejercicios: number; pendientes: number }>;
  obtenerPasos(clubId: string): Promise<PasoFuerza[]>;
  crearPaso(datos: { clubId: string; clave: string; nombre: string; paso: number | null }): Promise<PasoFuerza>;
  editarPaso(pasoId: string, paso: number): Promise<PasoFuerza>;
  obtenerEscalonesActuales(pasoId: string, jugadorIds: string[]): Promise<EscalonActual[]>;
  /** `kg` es el peso de destino, no «+1». */
  moverEscalon(datos: { clubId: string; jugadorId: string; pasoId: string; kg: number }): Promise<EscalonActual>;
  obtenerEjercicios(clubId: string): Promise<EjercicioDeLista[]>;
  obtenerEjercicio(clubId: string, ejercicioId: string): Promise<EjercicioCompleto | null>;
  obtenerNotas(clubId: string, ejercicioId: string): Promise<NotaDeEjercicio[]>;
  obtenerVariaciones(clubId: string, ejercicioId: string): Promise<VariacionDeEjercicio[]>;
  /** Devuelve el id nuevo. */
  crearEjercicio(datos: CamposDeEjercicio & { clubId: string }): Promise<string>;
  /** Lanza 'NO_ES_TUYO' si el ejercicio es de otro: la base no devuelve ninguna fila. */
  actualizarEjercicio(clubId: string, ejercicioId: string, campos: CamposDeEjercicio): Promise<void>;
  /** Se lleva las notas y variaciones. Lanza 'NO_ES_TUYO' si es de otro. */
  borrarEjercicio(clubId: string, ejercicioId: string): Promise<void>;
  crearNota(datos: { clubId: string; ejercicioId: string; texto: string }): Promise<string>;
  borrarNota(clubId: string, notaId: string): Promise<void>;
  crearVariacion(datos: CamposDeVariacion & { clubId: string; ejercicioId: string }): Promise<string>;
  actualizarVariacion(clubId: string, variacionId: string, campos: CamposDeVariacion): Promise<void>;
  borrarVariacion(clubId: string, variacionId: string): Promise<void>;
  listarJugadas(clubId: string): Promise<JugadaDelClub[]>;
  plantelesDeJugada(clubId: string, jugadaId: string): Promise<string[]>;
  /** Deja la jugada asignada exactamente a estos planteles. */
  asignarJugada(clubId: string, jugadaId: string, plantelIds: string[]): Promise<void>;
  /** Devuelve el id de la jugada nueva. */
  crearJugada(datos: { clubId: string; nombre: string; tipo: string; datos: DatosDePizarra }): Promise<string>;
  obtenerJugada(clubId: string, jugadaId: string): Promise<JugadaDelClub | null>;
  /** Lanza `NO_ES_TUYA` si la jugada es de otro profe. */
  guardarJugada(clubId: string, jugadaId: string, datos: { nombre: string; tipo: string; datos: DatosDePizarra }): Promise<void>;
  /** Lanza `NO_ES_TUYA` si la jugada es de otro profe. */
  borrarJugada(clubId: string, jugadaId: string): Promise<void>;
  /** La pregunta de la jugada, con la correcta; null si no tiene. La lee el cuerpo técnico. */
  obtenerPreguntaJugada(clubId: string, jugadaId: string): Promise<PreguntaDeJugadaCompleta | null>;
  /** Pone o cambia la pregunta. Lanza 'NO_ES_TUYA' si la jugada es de otro. */
  guardarPreguntaJugada(clubId: string, jugadaId: string, datos: { enunciado: string; opciones: string[]; correcta: number }): Promise<void>;
  borrarPreguntaJugada(clubId: string, jugadaId: string): Promise<void>;
  obtenerSesionActual(): Promise<Sesion | null>;
  iniciarSesion(email: string, password: string): Promise<Sesion>;
  cerrarSesion(): Promise<void>;
  /** Token nuevo con el de refresco; lanza si la sesión ya no se puede salvar. */
  refrescarSesion(): Promise<Sesion>;
  /** `sesion` viene null si el proyecto exige confirmar el mail: hay que esperar el link. */
  crearCuenta(email: string, password: string, nombre: string, opciones?: { esJugador?: boolean }): Promise<{ sesion: Sesion | null; usuario: unknown }>;
  enviarRecuperacionDeClave(email: string): Promise<void>;
  /** Cambia la clave de quien volvió desde el mail de recuperación (ya tiene sesión abierta). */
  cambiarClave(password: string): Promise<void>;
  /** Si sale bien navega a Google y la página se descarta. */
  entrarConGoogle(): Promise<void>;
  /** Devuelve lo que devuelve el servicio de sesión: `data.subscription.unsubscribe()` corta el aviso. */
  alCambiarAuth(fn: (evento: string, sesion: Sesion | null) => void): { data: { subscription: { unsubscribe(): void } } };
  fueSalidaVoluntaria(): boolean;
  obtenerClubesDelEntrenador(): Promise<Club[]>;
  obtenerPlantelesDelClub(clubId: string): Promise<PlantelDelClub[]>;
  obtenerMisRoles(clubId: string): Promise<Roles>;
  obtenerMisPlantelesAsignados(clubId: string): Promise<Set<string>>;
  obtenerJugadoresDelPlantel(clubId: string, plantelId: string): Promise<JugadorDelPlantel[]>;
  /** La carta actual de los chicos del plantel que ya abrieron su Vitrina, sin experiencia. Null si quien llama no es entrenador del plantel. */
  cartaDeMisJugadores(plantelId: string): Promise<CartaDeJugadorDelPlantel[] | null>;
  /** El saldo de puntos de cada chico del plantel, sin movimientos. Null si quien llama no es entrenador del plantel (el coordinador puro no ve datos individuales). */
  puntosDelPlantel(plantelId: string): Promise<SaldoDeJugadorDelPlantel[] | null>;
  /** Los stickers y fondos que tiene y su escenario. Null si no es un jugador con cuenta. */
  miColeccion(): Promise<MiColeccion | null>;
  /** Guarda su escenario y devuelve la colección. Los errores traen su código en `message`: SLOTS_INVALIDOS, NO_EXISTE o NO_LO_TENES. Null si no es un jugador con cuenta. */
  guardarMiEscenario(escenario: EscenarioDelJugador): Promise<MiColeccion | null>;
  /** La ruleta de esta semana. Null si no es un jugador con cuenta. */
  estadoDeRuleta(): Promise<EstadoDeRuleta | null>;
  /** Gira (lo sortea la base; otra vez la misma semana da lo mismo). Con menos de 3 entrenamientos, error FALTAN_ENTRENAMIENTOS. Null si no es un jugador con cuenta. */
  girarRuleta(): Promise<(ResultadoDeRuleta & { yaGirada: boolean; dePrueba?: boolean }) | null>;
  /** Sólo la cuenta de prueba: gira con el gajo `forzar` (0 a 7; null, al azar) sin guardar nada. Null a cualquier otro. */
  girarRuletaDePrueba(forzar?: number | null): Promise<(ResultadoDeRuleta & { yaGirada: boolean; dePrueba?: boolean }) | null>;
  /** Guarda toda la Vitrina (escenario, título y fondo de carta) y devuelve la colección. Errores: STICKERS_INVALIDOS, NO_EXISTE, NO_LO_TENES. */
  guardarMiVitrina(vitrina: VitrinaDelJugador): Promise<MiColeccion | null>;
  /** Los sobres por abrir y la Suerte que le queda. Null si no es un jugador con cuenta. */
  misSobres(): Promise<MisSobres | null>;
  /** Abre un sobre suyo (lo sortea la base; otra vez da lo mismo con yaAbierto). NO_EXISTE si no es suyo. */
  abrirSobre(sobreId: string): Promise<AperturaDeSobre | null>;
  /** Sólo la cuenta de prueba: sortea un sobre sin guardar nada. Null a cualquier otro. */
  abrirSobreDePrueba(calidad: CalidadDeSobre, conSuerte?: boolean): Promise<AperturaDeSobre | null>;
  /** La Tienda de esta semana. Null si no es un jugador con cuenta. */
  estadoDeTienda(): Promise<EstadoDeTienda | null>;
  /** Compra con puntos. Errores (`ERRORES_DE_ECONOMIA`): SALDO_INSUFICIENTE, TOPE_DE_PROTECTORES, FUERA_DE_ROTACION, YA_LO_TENES, NO_EXISTE. */
  comprar(articulo: ArticuloAComprar): Promise<Compra | null>;
  /** Cubre con un protector la falta de `fecha` (una de `faltasCubribles`). Errores: SIN_PROTECTOR, FECHA_INVALIDA, NO_HAY_FALTA, YA_CUBIERTO. */
  usarProtector(fecha: string): Promise<ProtectorUsado | null>;
  /** La primera semana de su carta y cada cambio de escalón, de la más vieja a la más nueva. Null si no es un jugador con cuenta. */
  misHitosDeCarta(): Promise<HitoDeCarta[] | null>;
  /** Qué chicos del plantel tienen foto de carta. Null si quien llama no es entrenador del plantel (coordinación pura no ve nada individual). */
  fotosDelPlantel(plantelId: string): Promise<FotoDeJugadorDelPlantel[] | null>;
  /** El profe saca la foto de un chico de su plantel (el chico puede subir otra en el momento). Devuelve si había una vigente. Lanza SIN_PERMISO si no es su chico. */
  sacarFotoDeJugador(jugadorId: string): Promise<boolean>;
  obtenerMedicionesCorporalesDelClub(clubId: string): Promise<MedicionCorporal[]>;
  obtenerSolicitudesDelPlantel(plantelId: string): Promise<unknown[]>;
  // Importar planillas y la pantalla Datos. Cada importación guarda todo o nada.
  importarInscriptos(datos: { plantelId: string; filas: unknown[] }): Promise<{ creados: number; existentes: number }>;
  importarEmergencias(datos: { plantelId: string; filas: unknown[] }): Promise<{ guardados: number }>;
  /** Devuelve la fila cruda de la base (nombre_archivo, no nombreArchivo), o null si el archivo es nuevo. */
  buscarImportacionPorHash(clubId: string, hashArchivo: string): Promise<{ id: string; nombre_archivo: string | null; id_partido_cabb: string | null } | null>;
  importarPartido(payload: unknown): Promise<unknown>;
  obtenerEstadisticasDelPlantel(clubId: string, plantelId: string): Promise<EstadisticaDePartido[]>;
  obtenerCargasDelPlantel(clubId: string, plantelId: string, jugadorIds: string[]): Promise<CargasDelPlantel>;
  obtenerMedicionesSprintDelPlantel(clubId: string, plantelId: string): Promise<unknown[]>;
  obtenerMedicionesYoyoDelPlantel(clubId: string, plantelId: string): Promise<unknown[]>;
  obtenerMedicionesSaltoDelPlantel(clubId: string, plantelId: string): Promise<unknown[]>;
  obtenerEntrenamientos(plantelId: string, desde: string, hasta: string): Promise<Entrenamiento[]>;
  obtenerLesionesDelPlantel(plantelId: string): Promise<Lesion[]>;
  obtenerSesionesDeMedicion(clubId: string, plantelId: string): Promise<SesionMedicion[]>;
  /** guardar_sesion_medicion: el payload lo arma prepararPayloadMedicion.js. Con el mismo sesionId no duplica. */
  guardarSesionMedicion(payload: PayloadDeMedicion): Promise<unknown>;
  obtenerMedicionesTiroDelPlantel(clubId: string, plantelId: string): Promise<MedicionTiro[]>;
  obtenerMetasDelPlantel(clubId: string, plantelId: string): Promise<MetasDeZona>;
  /** Todo o nada (hasta 6 zonas). Una zona con `objetivoPct: null` borra su meta. */
  guardarMetasPlantel(datos: { clubId: string; plantelId: string; metas: { zona: string; objetivoPct: number | null }[] }): Promise<unknown>;
  // Inventario de material: lo lee cualquier miembro del club; sólo coordinación escribe (lo impone la base).
  obtenerMaterial(clubId: string): Promise<MaterialDelClub[]>;
  /** Insert simple: si la variante ya existe la base responde 23505 y la pantalla ofrece editar esa. */
  agregarMaterial(datos: FilaDeMaterial & { clubId: string }): Promise<MaterialDelClub>;
  /** El tipo y el club no cambian. */
  editarMaterial(id: string, datos: Omit<FilaDeMaterial, 'tipo'>): Promise<MaterialDelClub>;
  quitarMaterial(id: string): Promise<void>;
  /** Nombre por usuario de quienes cargaron uno; quien no lo cargó no figura. */
  obtenerPerfilesDelClub(clubId: string): Promise<Record<string, string>>;
  obtenerPreviasDelPlantel(clubId: string, plantelId: string): Promise<PreviaDelPlantel[]>;
  obtenerPartidosDelPlantel(clubId: string, plantelId: string): Promise<PartidoDelPlantel[]>;
  /** `estado: null` desmarca a ese chico; los que no vienen quedan como estaban. */
  guardarAsistencia(datos: {
    plantelId: string;
    fecha: string;
    hubo: boolean;
    /** Sin `motivo`, la base deja el que había; con motivo null lo borra. */
    filas: { jugadorId: string; estado: EstadoAsistencia | null; motivo?: MotivoFalta | null }[];
  }): Promise<string>;
  /** Cierra la práctica de hoy o de ayer (con la asistencia tomada). `reconocimientos` null deja los del día como estaban; una lista (también []) los reemplaza. */
  cerrarPractica(datos: { plantelId: string; fecha: string; reconocimientos?: FilaDeReconocimiento[] | null }): Promise<{ reconocimientos: number; movimientos: number }>;
  cierresDelPlantel(plantelId: string, desde: string, hasta: string): Promise<CierreDePractica[]>;
  /** La nota ya anonimizada y las etiquetas de los presentes nombrados. El error trae el código de la función en el `message`. */
  proponerReconocimientos(datos: { plantelId: string; texto: string; jugadores: string[] }): Promise<PropuestaDeNota[]>;
  /** zona, lado y tipo son opcionales: null es «no se sabe». */
  abrirLesion(datos: {
    clubId: string;
    jugadorId: string;
    desde: string;
    zona?: string | null;
    lado?: string | null;
    tipo?: string | null;
  }): Promise<void>;
  darAlta(lesionId: string, hasta: string): Promise<void>;
  sacarDelPlantel(clubId: string, jugadorId: string, plantelId: string): Promise<void>;
  /** `null` es «no se sabe». */
  /** No tira nunca: si no se puede guardar, el registro se pierde (es lo que se hace cuando se cayó la red). */
  guardarErrorDeCliente(registro: { mensaje: string; stack: string | null; pantalla: string; agente: string }, clubId: string | null): Promise<void>;
  actualizarFechaNacimiento(clubId: string, jugadorId: string, fechaNacimiento: string | null): Promise<void>;
}

export type CargarRepositorio = () => Promise<Repositorio>;

/** El repositorio de verdad, cargado recién cuando una pantalla lo pide (el armado lo parte en su propio archivo). */
export const cargarRepositorioReal: CargarRepositorio = () =>
  import('@datos/repositorio.js') as unknown as Promise<Repositorio>;
