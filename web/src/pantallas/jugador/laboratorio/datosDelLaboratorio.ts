import { costoDePunto } from '@datos/carta.js';
import { PRECIO_DE_SOBRE } from '@datos/economia.js';
import { fechaLocal } from '@datos/escalones.js';
import { coleccionInventada, repositorioInventado } from '../../../datos/repositorioInventado';
import { GAJOS, premioDelGajo } from '../../../vitrina/ruleta';
import type {
  AperturaDeSobre,
  CalidadDeCarta,
  CalidadDeSobre,
  EstadoDeTienda,
  MiColeccion,
  SobreSinAbrir,
  CartaDelJugador,
  DatosDePizarra,
  JugadaDelJugador,
  MiPlan,
  MovimientoDePuntos,
  RecursoDelJugador,
  Repositorio,
  ResultadoDeRuleta,
  StatsDeCarta,
} from '../../../datos/repositorio';

// Todo lo de este archivo es inventado (nombres, fechas, videos): el laboratorio del jugador no toca la red ni la base.
// Las fechas son relativas a hoy, así «hoy», «esta semana» y las rachas se ven siempre vivas.

export const TIERS = ['bronce', 'plata', 'oro', 'elite'] as const;
export type TierDelLaboratorio = (typeof TIERS)[number];
export type NivelDelLaboratorio = 1 | 2 | 3;

/** Un OVR en el medio de cada escalón de `src/data/calidad.js` (Élite = Rojinegro, sin niveles). */
const OVR_DE_ESCALON: Record<TierDelLaboratorio, Record<NivelDelLaboratorio, number>> = {
  bronce: { 1: 42, 2: 47, 3: 52 },
  plata: { 1: 57, 2: 61, 3: 65 },
  oro: { 1: 69, 2: 73, 3: 77 },
  elite: { 1: 85, 2: 85, 3: 85 },
};

/** Lee `?tier=oro&nivel=3`; lo que no se entiende cae en Bronce I (el que arranca). */
export function escalonDeLaDireccion(tier: string | null, nivel: string | null): { tier: TierDelLaboratorio; nivel: NivelDelLaboratorio } {
  const t = (TIERS as readonly string[]).includes(tier ?? '') ? (tier as TierDelLaboratorio) : 'bronce';
  const n: NivelDelLaboratorio = nivel === '2' ? 2 : nivel === '3' ? 3 : 1;
  return { tier: t, nivel: n };
}

const hoy = () => fechaLocal() as string;
function diaRelativo(dias: number): string {
  const d = new Date(`${hoy()}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

const DESVIOS = [3, -2, 2, -3, 1, -1]; // suman 0: el promedio (el OVR) queda justo en el valor elegido
const ATRIBUTOS: (keyof StatsDeCarta)[] = ['CON', 'TEC', 'TIR', 'TAC', 'FIS', 'ACT'];
const AVANCE = [0.7, 0.2, 0.5, 0.9, 0.3, 0.1];

export function cartaDelLaboratorio(tier: TierDelLaboratorio, nivel: NivelDelLaboratorio): CartaDelJugador {
  const ovr = OVR_DE_ESCALON[tier][nivel];
  const stats = {} as StatsDeCarta;
  const xp = {} as StatsDeCarta;
  ATRIBUTOS.forEach((a, i) => {
    stats[a] = ovr + (ovr >= 45 ? DESVIOS[i]! : 0);
    xp[a] = Math.floor((costoDePunto(stats[a]) as number) * AVANCE[i]!);
  });
  const calidad: CalidadDeCarta = tier === 'elite' ? 'club' : tier;
  return { lunes: diaRelativo(-3), stats, xp, edicion: null, ovr, calidad, division: tier === 'elite' ? null : nivel };
}

const PIZARRA: DatosDePizarra = {
  cancha: 'media',
  fichas: [
    { id: 'a1', tipo: 'ataque', numero: 1, x: 0.5, y: 0.78 },
    { id: 'a2', tipo: 'ataque', numero: 2, x: 0.86, y: 0.5 },
    { id: 'a3', tipo: 'ataque', numero: 3, x: 0.14, y: 0.5 },
    { id: 'a4', tipo: 'ataque', numero: 4, x: 0.32, y: 0.3 },
    { id: 'a5', tipo: 'ataque', numero: 5, x: 0.66, y: 0.3 },
    { id: 'd1', tipo: 'defensa', numero: 1, x: 0.5, y: 0.66 },
    { id: 'd2', tipo: 'defensa', numero: 2, x: 0.78, y: 0.44 },
  ],
  pelota: 'a1',
  pasos: [
    { acciones: [{ tipo: 'dribbling', ficha: 'a1', hasta: { x: 0.56, y: 0.62 }, control: null }], nota: 'El 1 entra por el centro' },
    { acciones: [{ tipo: 'pase', ficha: 'a1', a: 'a2' }], nota: 'Pase al ala' },
  ],
};

const JUGADAS: JugadaDelJugador[] = [
  { id: 'lab-ju-1', nombre: 'Jugada de ejemplo 1', tipo: 'ataque', datos: PIZARRA },
  { id: 'lab-ju-2', nombre: 'Jugada de ejemplo 2', tipo: 'ataque', datos: PIZARRA },
];

const PLAN: MiPlan = {
  planes: [
    {
      planId: 'lab-plan',
      plantelId: 'lab-p',
      categoria: 'Sub 15 de ejemplo',
      nombreArchivo: 'plan-de-ejemplo.xlsx',
      sesiones: [-2, 0, 2, 5].map((d, i) => ({
        id: `lab-ses-${i}`,
        fecha: diaRelativo(d),
        lineas: [
          { id: `lab-l-${i}-1`, orden: 1, bloque: 'Fuerza', nombreOriginal: 'Sentadilla de ejemplo', series: 4, reps: '6', cargaSugerida: '70 %', pausa: '90 s', notas: null, video: null },
          { id: `lab-l-${i}-2`, orden: 2, bloque: 'Fuerza', nombreOriginal: 'Remo de ejemplo', series: 3, reps: '8', cargaSugerida: null, pausa: '60 s', notas: 'Sin apuro en la bajada', video: null },
          { id: `lab-l-${i}-3`, orden: 3, bloque: 'Core', nombreOriginal: 'Plancha de ejemplo', series: 3, reps: '30 s', cargaSugerida: null, pausa: '45 s', notas: null, video: null },
        ],
      })),
    },
  ],
  pesos: [{ clave: 'sentadilla-de-ejemplo', nombre: 'Sentadilla de ejemplo', kg: 60 }],
};

const RECURSOS: RecursoDelJugador[] = [
  { id: 'lab-r-1', titulo: 'Rutina de ejemplo en casa', descripcion: 'Quince minutos de movilidad y core.', enlace: null, fecha: diaRelativo(-4), tipo: 'rutina', frecuenciaSemanal: 3 },
  { id: 'lab-r-2', titulo: 'Lectura de ejemplo', descripcion: 'Un texto sobre descanso.', enlace: 'https://ejemplo.test/lectura', fecha: diaRelativo(-9), tipo: 'lectura', frecuenciaSemanal: null },
];

const MOVIMIENTOS: MovimientoDePuntos[] = [
  { fecha: diaRelativo(-1), motivo: 'presente', puntos: 10, tipo: null, prueba: null, racha: null },
  { fecha: diaRelativo(-1), motivo: 'reconocimiento', puntos: 25, tipo: 'esfuerzo', prueba: null, racha: null },
  { fecha: diaRelativo(-3), motivo: 'racha', puntos: 15, tipo: null, prueba: null, racha: 4 },
  { fecha: diaRelativo(-5), motivo: 'marca_personal', puntos: 30, tipo: null, prueba: 'salto', racha: null },
];

/** La asistencia: mayoría de presentes, alguna falta y un día sin tomar. */
const ASISTENCIA = Array.from({ length: 14 }, (_, i) => ({ fecha: diaRelativo(-2 * (i + 1)), vino: i === 3 || i === 8 ? false : i === 11 ? null : true }));

// El próximo lunes 00:00 de Argentina (03:00 UTC), para que el contador de la Tienda siempre cuente algo.
function proximoLunes(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7));
  d.setUTCHours(3, 0, 0, 0);
  return d.toISOString();
}

/**
 * La economía del laboratorio: una Tienda con saldo, buffs y un sobre por abrir que se mueve en memoria (comprar
 * descuenta, abrir saca el sobre) mientras dure la pestaña. Con `dePrueba` se ve como la cuenta de prueba.
 */
/** Cómo arranca la ruleta en el laboratorio (`?ruleta=`): con cuántos entrenamientos, o ya girada (con un sobre). */
export const RULETAS = ['0', '1', '2', '3', 'girada'] as const;
export type RuletaDelLaboratorio = (typeof RULETAS)[number];
export const ruletaDeLaDireccion = (r: string | null): RuletaDelLaboratorio => ((RULETAS as readonly string[]).includes(r ?? '') ? (r as RuletaDelLaboratorio) : '2');

function economiaDelLaboratorio(dePrueba: boolean, ruleta: RuletaDelLaboratorio = '2'): Partial<Repositorio> {
  const estado: EstadoDeTienda = {
    saldo: 180,
    protectores: 1,
    maxProtectores: 2,
    // Una falta de hace 4 días para probar «Usar protector» (inventada: no sale de ASISTENCIA).
    faltasCubribles: [diaRelativo(-4)],
    buffs: [
      { tipo: 'suerte_epica_x2', hasta: null, sobresRestantes: 2 },
      { tipo: 'puntos_x2', hasta: new Date(Date.now() + 4 * 86_400_000).toISOString(), sobresRestantes: null },
    ],
    sobresSinAbrir: 1,
    rotacion: [
      { tipo: 'fondo', id: 'estadio', variante: 'normal', rareza: 'raro', precio: 50, loTenes: false },
      { tipo: 'titulo', id: 'clutch', variante: 'normal', rareza: 'epico', precio: 80, loTenes: true },
      { tipo: 'sticker', id: 'volcada', variante: 'normal', rareza: 'raro', precio: 50, loTenes: false },
      { tipo: 'sticker', id: 'corona', variante: 'holo', rareza: 'legendario', precio: 120, loTenes: false },
    ],
    sobres: (Object.entries(PRECIO_DE_SOBRE) as [CalidadDeSobre, number][]).map(([calidad, precio]) => ({ calidad, precio })),
    protector: { precio: 60, max: 2 },
    lunes: diaRelativo(-((new Date().getDay() + 6) % 7)),
    cierraEn: proximoLunes(),
    dePrueba,
  };
  // Uno de la ruleta y uno de hito (por subir de escalón): ese se ofrece abrir en Tu Carrera.
  let sinAbrir: SobreSinAbrir[] = [
    { id: 'lab-sobre-1', calidad: 'plata', origen: 'ruleta', creadoEn: new Date().toISOString() },
    { id: 'lab-sobre-hito', calidad: 'oro', origen: 'hito', creadoEn: new Date().toISOString() },
  ];
  // Su Vitrina: algo de cada cosa para que Personalizar muestre lo que tiene y lo bloqueado. Guardar la cambia en memoria.
  let coleccion: MiColeccion = {
    ...coleccionInventada(),
    stickers: [...coleccionInventada().stickers, 'volcada', 'corona', 'lakers', 'jumpman', 'nba-celtics', 'nba-suns', 'nba-bulls-23'],
    fondos: ['parquet', 'cancha-nocturna', 'estadio', 'tunel'],
    fondosCarta: ['tactica', 'marmol', 'fuego', 'alas-rojinegras', 'neon-shatter'],
    titulos: ['clutch', 'motor', 'capitan'],
    holo: ['volcada', 'nba-suns'],
    escenario: { fondo: 'estadio', carta: null, stickers: [], titulo: 'clutch', fondoCarta: null },
  };
  let proximo = 2;
  const premios = (calidad: CalidadDeSobre, id: string | null, conSuerte: boolean): AperturaDeSobre => ({
    id,
    calidad,
    conSuerte,
    yaAbierto: false,
    dePrueba,
    premios: [
      { tipo: 'sticker', id: 'volcada', variante: 'normal', rareza: 'raro', repetido: false, puntos: 0 },
      { tipo: 'titulo', id: 'clutch', variante: 'normal', rareza: 'epico', repetido: false, puntos: 0 },
      { tipo: 'sticker', id: 'corona', variante: 'holo', rareza: 'legendario', repetido: true, puntos: 40 },
    ],
  });
  // La ruleta: el gajo lo «sortea» el laboratorio, como la base; un sobre queda para abrir, como en girar_ruleta.
  const lunes = diaRelativo(-((new Date().getDay() + 6) % 7));
  const entrenamientos = ruleta === 'girada' ? 3 : Number(ruleta);
  let resultadoDeRuleta: ResultadoDeRuleta | null = ruleta === 'girada' ? { gajo: 6, premio: { tipo: 'sobre', id: 'plata' } } : null;
  const espera = () => new Promise((listo) => setTimeout(listo, 400));
  const giroInventado = (gajo: number) => ({ gajo, premio: premioDelGajo(GAJOS[gajo]!, { tipo: 'sticker', id: 'volcada' }), yaGirada: false });
  return {
    estadoDeRuleta: async () => ({
      disponible: dePrueba || (!resultadoDeRuleta && entrenamientos >= 3),
      entrenamientos,
      meta: 3,
      lunes,
      resultado: dePrueba ? null : resultadoDeRuleta,
      ...(dePrueba ? { dePrueba: true } : {}),
    }),
    girarRuleta: async () => {
      await espera();
      if (resultadoDeRuleta) return { ...resultadoDeRuleta, yaGirada: true };
      const giro = giroInventado(Math.floor(Math.random() * GAJOS.length));
      if (!dePrueba) {
        resultadoDeRuleta = { gajo: giro.gajo, premio: giro.premio };
        if (giro.premio.tipo === 'sobre') {
          sinAbrir = [...sinAbrir, { id: `lab-sobre-${proximo++}`, calidad: giro.premio.id, origen: 'ruleta', creadoEn: new Date().toISOString() }];
        }
      }
      return giro;
    },
    girarRuletaDePrueba: async (forzar) => {
      if (!dePrueba) return null;
      await espera();
      return { ...giroInventado(forzar ?? Math.floor(Math.random() * GAJOS.length)), dePrueba: true };
    },
    miColeccion: async () => coleccion,
    guardarMiVitrina: async (vitrina) => {
      coleccion = { ...coleccion, escenario: vitrina };
      return coleccion;
    },
    estadoDeTienda: async () => ({ ...estado, sobresSinAbrir: sinAbrir.length }),
    misSobres: async () => ({ sinAbrir, suerte: 2 }),
    comprar: async (articulo) => {
      const precio =
        articulo.tipo === 'sobre' ? PRECIO_DE_SOBRE[articulo.id] : articulo.tipo === 'protector' ? estado.protector.precio : (estado.rotacion.find((i) => i.id === articulo.id)?.precio ?? 0);
      if (!dePrueba && estado.saldo < precio) throw new Error('SALDO_INSUFICIENTE');
      if (articulo.tipo === 'protector' && estado.protectores >= estado.protector.max) throw new Error('TOPE_DE_PROTECTORES');
      let sobre: string | null = null;
      if (!dePrueba) {
        estado.saldo -= precio;
        if (articulo.tipo === 'protector') estado.protectores += 1;
        else if (articulo.tipo === 'sobre') {
          sobre = `lab-sobre-${proximo++}`;
          sinAbrir = [...sinAbrir, { id: sobre, calidad: articulo.id, origen: 'tienda', creadoEn: new Date().toISOString() }];
        } else estado.rotacion = estado.rotacion.map((i) => (i.id === articulo.id ? { ...i, loTenes: true } : i));
      }
      return { tipo: articulo.tipo, id: articulo.id ?? null, variante: 'normal', precio: dePrueba ? 0 : precio, sobre, saldo: estado.saldo, dePrueba };
    },
    usarProtector: async (fecha) => {
      await espera();
      if (!estado.faltasCubribles.includes(fecha)) throw new Error('NO_HAY_FALTA');
      if (dePrueba) return { fecha, protectores: estado.protectores, puntos: 0, dePrueba };
      if (estado.protectores === 0) throw new Error('SIN_PROTECTOR');
      estado.protectores -= 1;
      estado.faltasCubribles = estado.faltasCubribles.filter((f) => f !== fecha);
      return { fecha, protectores: estado.protectores, puntos: 0, dePrueba };
    },
    abrirSobre: async (sobreId) => {
      const s = sinAbrir.find((x) => x.id === sobreId);
      if (!s) throw new Error('NO_EXISTE');
      sinAbrir = sinAbrir.filter((x) => x.id !== sobreId);
      return premios(s.calidad, s.id, true);
    },
    abrirSobreDePrueba: async (calidad, conSuerte = false) => (dePrueba ? premios(calidad, null, conSuerte) : null),
  };
}

/** Un repositorio sin red: lo de siempre (`repositorioInventado`) más lo que muestra el portal del jugador. */
export function repositorioDelLaboratorio(tier: TierDelLaboratorio, nivel: NivelDelLaboratorio, dePrueba = false, ruleta: RuletaDelLaboratorio = '2'): Repositorio {
  const carta = cartaDelLaboratorio(tier, nivel);
  return repositorioInventado({
    ...economiaDelLaboratorio(dePrueba, ruleta),
    obtenerMiFicha: async () => ({
      jugadorId: 'lab-j-1',
      clubId: 'lab-c',
      clubNombre: 'Club de Ejemplo',
      nombre: 'Jugador de Ejemplo',
      planteles: [{ plantelId: 'lab-p', categoriaCodigo: 'U15', categoria: 'Sub 15 de ejemplo' }],
    }),
    obtenerMiPlan: async () => PLAN,
    obtenerMiProgreso: async () => ({
      partidos: [],
      tiro: [],
      saltos: [{ sesionId: 'lab-s-1', fecha: diaRelativo(-20), test: 'cmj', intentos: [{ intento: 1, tiempoVueloMs: 480 }, { intento: 2, tiempoVueloMs: 500 }] }],
      sprints: [],
      yoyos: [],
      escalones: [],
    }),
    misJugadas: async () => JUGADAS,
    obtenerMisRecursos: async () => RECURSOS,
    misPracticas: async () => [{ fecha: diaRelativo(-1), recursoId: 'lab-r-1' }, { fecha: diaRelativo(-2), recursoId: 'lab-r-1' }],
    miAsistencia: async () => ASISTENCIA,
    misPreguntasDeJugadas: async () => [{ jugadaId: 'lab-ju-1', enunciado: '¿A quién le pasa el 1?', opciones: ['Al 2', 'Al 3', 'Al 4'] }],
    misReconocimientos: async () => [{ fecha: diaRelativo(-1), tipo: 'esfuerzo', mensaje: 'Mensaje de ejemplo del profe' }],
    actualizarMiCarta: async () => ({ actual: carta, anterior: null }),
    misPuntos: async () => ({ saldo: 80, movimientos: MOVIMIENTOS }),
  });
}
