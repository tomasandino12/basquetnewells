// Lógica pura de la pantalla de desarrollo /dev/audit-stickers (sin DOM ni red): une el diagnóstico de
// scripts/stickers/auditar.py con el catálogo, filtra, guarda los estados y arma el reporte. Sólo lee.

export type Diagnostico = { archivo: string; id: string; ancho: number; alto: number; kb: number; sospechoso: boolean; motivos: string[] };
export type StickerDelCatalogo = { id: string; nombre: string; categoria: string; imageUrl: string };

export type GrupoDeSticker = 'newells' | 'basquet' | 'logros' | 'nba-equipos' | 'nba-jugadores';
export type FiltroDeAuditoria = 'todos' | 'sospechosos' | GrupoDeSticker;
export type EstadoDeSticker = 'queda' | 'rehacer' | 'borrar';
export type Estados = Record<string, EstadoDeSticker>;

export type EntradaDeAuditoria = Diagnostico & { nombre: string; categoria: string; grupo: GrupoDeSticker; imageUrl: string };

export const FILTROS: readonly { id: FiltroDeAuditoria; nombre: string }[] = [
  { id: 'todos', nombre: 'Todos' },
  { id: 'sospechosos', nombre: 'Sospechosos' },
  { id: 'newells', nombre: "Newell's" },
  { id: 'nba-equipos', nombre: 'NBA Equipos' },
  { id: 'nba-jugadores', nombre: 'NBA Jugadores' },
  { id: 'basquet', nombre: 'Básquet' },
  { id: 'logros', nombre: 'Logros' },
];

export const ESTADOS: readonly { id: EstadoDeSticker; nombre: string }[] = [
  { id: 'queda', nombre: 'Queda' },
  { id: 'rehacer', nombre: 'Rehacer HD' },
  { id: 'borrar', nombre: 'Borrar' },
];

export const CLAVE_DE_ESTADOS = 'semillero.auditoria-stickers';

// Los jugadores NBA se reconocen por el número de camiseta al final del id (`lakers-24`, `nba-bulls-23`) más tres
// que no lo llevan. Cualquier otro sticker `nba` es un equipo o un objeto de equipo.
const JUGADORES_SIN_NUMERO = new Set(['tres-leyendas', 'warriors-festejo', 'jugador-pelota']);

export function grupoDeSticker(id: string, categoria: string): GrupoDeSticker {
  if (categoria === 'nba') return JUGADORES_SIN_NUMERO.has(id) || /-\d+$/.test(id) ? 'nba-jugadores' : 'nba-equipos';
  if (categoria === 'newells' || categoria === 'logros') return categoria;
  return 'basquet';
}

/** El nombre del webp que resolvió Vite para el sticker (el catálogo mapea algunos ids a otro archivo). */
export const archivoDeUrl = (imageUrl: string): string => decodeURIComponent(imageUrl.split('?')[0].split('/').pop() ?? '');

/** Une por nombre de archivo. `sinCatalogo`: webp auditados que ningún sticker usa; `sinArchivo`: ids del catálogo sin auditar. */
export function unirDiagnosticoYCatalogo(diagnostico: readonly Diagnostico[], catalogo: readonly StickerDelCatalogo[]) {
  const porArchivo = new Map(diagnostico.map((d) => [d.archivo, d]));
  const usados = new Set<string>();
  const entradas: EntradaDeAuditoria[] = [];
  const sinArchivo: string[] = [];
  for (const s of catalogo) {
    const archivo = archivoDeUrl(s.imageUrl);
    const d = porArchivo.get(archivo);
    if (!d) { sinArchivo.push(s.id); continue; }
    usados.add(archivo);
    entradas.push({ ...d, id: s.id, nombre: s.nombre, categoria: s.categoria, grupo: grupoDeSticker(s.id, s.categoria), imageUrl: s.imageUrl });
  }
  const sinCatalogo = diagnostico.filter((d) => !usados.has(d.archivo)).map((d) => d.archivo);
  return { entradas, sinCatalogo, sinArchivo };
}

export function filtrar(entradas: readonly EntradaDeAuditoria[], filtro: FiltroDeAuditoria): EntradaDeAuditoria[] {
  if (filtro === 'todos') return [...entradas];
  if (filtro === 'sospechosos') return entradas.filter((e) => e.sospechoso);
  return entradas.filter((e) => e.grupo === filtro);
}

export const contarPorFiltro = (entradas: readonly EntradaDeAuditoria[], filtro: FiltroDeAuditoria): number => filtrar(entradas, filtro).length;

type Almacen = Pick<Storage, 'getItem' | 'setItem'>;
const ES_ESTADO = new Set<string>(ESTADOS.map((e) => e.id));

/** Lee los estados guardados; cualquier cosa rara (sin storage, JSON roto, valores ajenos) da `{}`. */
export function leerEstados(almacen: Almacen | null | undefined): Estados {
  try {
    const crudo = almacen?.getItem(CLAVE_DE_ESTADOS);
    if (!crudo) return {};
    const dato: unknown = JSON.parse(crudo);
    if (!dato || typeof dato !== 'object' || Array.isArray(dato)) return {};
    const estados: Estados = {};
    for (const [id, v] of Object.entries(dato)) if (typeof v === 'string' && ES_ESTADO.has(v)) estados[id] = v as EstadoDeSticker;
    return estados;
  } catch {
    return {};
  }
}

/** «Queda» es el valor por defecto: no se guarda. Si el storage falla, no pasa nada (es una herramienta de desarrollo). */
export function guardarEstados(almacen: Almacen | null | undefined, estados: Estados): void {
  try {
    const guardables = Object.fromEntries(Object.entries(estados).filter(([, e]) => e !== 'queda'));
    almacen?.setItem(CLAVE_DE_ESTADOS, JSON.stringify(guardables));
  } catch {
    /* sin storage: los estados viven sólo mientras la pantalla está abierta */
  }
}

type Fila = { id: string; nombre: string; archivo: string };

export function armarReporte(entradas: readonly EntradaDeAuditoria[], estados: Estados) {
  const de = (estado: EstadoDeSticker): Fila[] =>
    entradas.filter((e) => estados[e.id] === estado).map(({ id, nombre, archivo }) => ({ id, nombre, archivo }));
  const datos = { para_recuperar: de('rehacer'), para_borrar: de('borrar') };
  const lista = (filas: Fila[]) => (filas.length ? filas.map((f) => `- ${f.nombre} (\`${f.id}\`) · \`${f.archivo}\``).join('\n') : '- (ninguno)');
  const markdown = `## Para recuperar (${datos.para_recuperar.length})\n${lista(datos.para_recuperar)}\n\n## Para borrar (${datos.para_borrar.length})\n${lista(datos.para_borrar)}`;
  const texto = `\`\`\`json\n${JSON.stringify(datos, null, 2)}\n\`\`\`\n\n${markdown}\n`;
  return { datos, markdown, texto };
}
