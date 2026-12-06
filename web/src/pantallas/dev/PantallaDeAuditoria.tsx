import { useEffect, useId, useMemo, useState } from 'react';
import { Check, Trash2, Wrench } from 'lucide-react';
import { STICKERS } from '../../vitrina/catalogo';
import { aplicarTema, leerTema, type Tema } from '../../tema';
import diagnostico from './auditoriaDeStickers.json';
import {
  ESTADOS,
  FILTROS,
  armarReporte,
  contarPorFiltro,
  guardarEstados,
  leerEstados,
  unirDiagnosticoYCatalogo,
  type Diagnostico,
  type EstadoDeSticker,
  type Estados,
  type FiltroDeAuditoria,
} from './logicaDeAuditoria';

// Sólo en desarrollo: rutas.tsx registra /dev/audit-stickers con `import.meta.env.DEV`, así el armado de producción
// ni lo trae. Sólo lee (el diagnóstico y el catálogo) y guarda los estados en localStorage: no toca public/stickers.

const FONDOS_DE_PRUEBA = [
  { id: 'fucsia', nombre: 'Fucsia', color: '#FF00FF' },
  { id: 'oscuro', nombre: 'Oscuro', color: '#121212' },
  { id: 'crema', nombre: 'Crema', color: '#F4EFE6' },
] as const;

const ICONO_DE_ESTADO = { queda: Check, rehacer: Wrench, borrar: Trash2 } as const;
const MOTIVO: Record<string, string> = { 'baja-resolucion': 'baja resolución', 'borde-ruidoso': 'borde ruidoso', 'halo-claro': 'halo claro' };

const { entradas, sinCatalogo, sinArchivo } = unirDiagnosticoYCatalogo(diagnostico as Diagnostico[], STICKERS);
const CAMPO = 'min-h-11 rounded-[0.375rem] border border-linea bg-sup px-2 text-sm text-tinta';

export function AuditoriaDeStickers() {
  const id = useId();
  const [tema, setTema] = useState<Tema>(leerTema);
  const [filtro, setFiltro] = useState<FiltroDeAuditoria>('todos');
  const [fondo, setFondo] = useState<(typeof FONDOS_DE_PRUEBA)[number]['id']>('fucsia');
  const [zoom, setZoom] = useState(100);
  const [estados, setEstados] = useState<Estados>(() => leerEstados(window.localStorage));
  const [avisoDeCopia, setAvisoDeCopia] = useState<'copiado' | 'manual' | null>(null);

  useEffect(() => {
    aplicarTema(tema);
  }, [tema]);
  useEffect(() => () => aplicarTema(leerTema()), []);

  const visibles = useMemo(() => entradas.filter((e) => (filtro === 'todos' ? true : filtro === 'sospechosos' ? e.sospechoso : e.grupo === filtro)), [filtro]);
  const reporte = useMemo(() => armarReporte(entradas, estados), [estados]);
  const colorDeFondo = FONDOS_DE_PRUEBA.find((f) => f.id === fondo)!.color;
  const lado = Math.round((140 * zoom) / 100);

  function cambiarEstado(stickerId: string, estado: EstadoDeSticker) {
    const siguiente = { ...estados, [stickerId]: estado };
    setEstados(siguiente);
    guardarEstados(window.localStorage, siguiente);
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(reporte.texto);
      setAvisoDeCopia('copiado');
    } catch {
      setAvisoDeCopia('manual');
    }
  }

  return (
    <div className="min-h-screen bg-fondo text-tinta">
      <div className="sticky top-0 z-10 flex flex-wrap items-end gap-x-4 gap-y-2 border-b border-linea bg-sup px-4 py-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtro">
          {FILTROS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filtro === f.id}
              onClick={() => setFiltro(f.id)}
              className={`min-h-11 rounded-full border px-3 text-sm font-semibold ${filtro === f.id ? 'border-tinta bg-tinta text-fondo' : 'border-linea bg-sup text-tinta'}`}
            >
              {f.nombre} ({contarPorFiltro(entradas, f.id)})
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-fondo`} className="text-xs font-semibold">Fondo de prueba</label>
          <select id={`${id}-fondo`} className={CAMPO} value={fondo} onChange={(e) => setFondo(e.target.value as typeof fondo)}>
            {FONDOS_DE_PRUEBA.map((f) => <option key={f.id} value={f.id}>{f.nombre} {f.color}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-zoom`} className="text-xs font-semibold">Zoom {zoom}%</label>
          <input id={`${id}-zoom`} type="range" min={60} max={300} step={10} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="min-h-11 w-40" />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-tema`} className="text-xs font-semibold">Tema</label>
          <select id={`${id}-tema`} className={CAMPO} value={tema} onChange={(e) => setTema(e.target.value as Tema)}>
            <option value="claro">Claro</option>
            <option value="oscuro">Oscuro</option>
          </select>
        </div>
        <button type="button" onClick={copiar} className="min-h-11 rounded-[0.375rem] border border-tinta bg-tinta px-4 text-sm font-semibold text-fondo">
          Copiar reporte ({reporte.datos.para_recuperar.length + reporte.datos.para_borrar.length})
        </button>
        {avisoDeCopia === 'copiado' && <p role="status" className="text-sm text-gris">Reporte copiado.</p>}
      </div>

      {avisoDeCopia === 'manual' && (
        <div className="border-b border-linea bg-sup px-4 py-3">
          <label htmlFor={`${id}-reporte`} className="text-sm font-semibold">No se pudo copiar solo: seleccioná el texto y copialo a mano.</label>
          <textarea id={`${id}-reporte`} readOnly rows={8} value={reporte.texto} onFocus={(e) => e.currentTarget.select()} className={`${CAMPO} mt-2 block w-full font-mono`} />
        </div>
      )}

      {(sinCatalogo.length > 0 || sinArchivo.length > 0) && (
        <div className="border-b border-linea px-4 py-2 text-sm text-gris">
          {sinCatalogo.length > 0 && <p>Webp auditados sin sticker en el catálogo: {sinCatalogo.join(', ')}.</p>}
          {sinArchivo.length > 0 && <p>Stickers del catálogo sin auditar: {sinArchivo.join(', ')}.</p>}
        </div>
      )}

      <p className="px-4 pt-3 text-sm text-gris">{visibles.length} de {entradas.length} stickers</p>
      <ul className="grid gap-3 p-4" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${lado + 24}px, 1fr))` }}>
        {visibles.map((e) => {
          const estado = estados[e.id] ?? 'queda';
          return (
            <li key={e.id} className="flex flex-col gap-2 rounded-[0.5rem] border border-linea bg-sup p-2" data-estado={estado}>
              <div className="flex items-center justify-center rounded-[0.375rem]" style={{ background: colorDeFondo, minHeight: lado + 16 }}>
                <img src={e.imageUrl} alt={e.nombre} loading="lazy" style={{ width: lado, height: lado, objectFit: 'contain' }} />
              </div>
              <div className="min-w-0 text-sm">
                <p className="truncate font-semibold" title={e.nombre}>{e.nombre}</p>
                <p className="text-xs text-gris">{e.ancho}×{e.alto} px · {e.kb} kB</p>
                {e.sospechoso && <p className="text-xs font-semibold text-tinta">Sospechoso: {e.motivos.map((m) => MOTIVO[m] ?? m).join(', ')}</p>}
              </div>
              <div className="mt-auto grid grid-cols-3 gap-1" role="group" aria-label={`Estado de ${e.nombre}`}>
                {ESTADOS.map((s) => {
                  const Icono = ICONO_DE_ESTADO[s.id];
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={estado === s.id}
                      onClick={() => cambiarEstado(e.id, s.id)}
                      className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-[0.375rem] border px-1 text-[0.7rem] font-semibold leading-tight ${estado === s.id ? 'border-tinta bg-tinta text-fondo' : 'border-linea bg-sup text-tinta'}`}
                    >
                      <Icono size={16} aria-hidden="true" />
                      {s.nombre}
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
