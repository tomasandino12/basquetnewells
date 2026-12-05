import { Outlet, useSearchParams } from 'react-router';
import { useMemo } from 'react';
import { Proveedores, crearConsultas } from '../../../datos/contexto';
import { PrefijoJugador } from '../prefijo';
import { RULETAS, TIERS, escalonDeLaDireccion, repositorioDelLaboratorio, ruletaDeLaDireccion, type NivelDelLaboratorio } from './datosDelLaboratorio';

const CAMPO = 'min-h-8 rounded-[0.375rem] border border-linea bg-sup px-1.5 text-xs text-tinta';

/**
 * El portal del jugador sin sesión: las mismas pantallas, con un repositorio inventado (sin red ni Supabase) y los enlaces
 * dentro de `/laboratorio/jugador`. El escalón de la carta se elige acá (o con `?tier=oro&nivel=3`) para ver los 12 reflectores.
 * Cambiar el escalón arma un QueryClient nuevo y remonta las pantallas (los observadores de React Query quedan atados al
 * que tenían al nacer): así no queda la carta anterior en memoria.
 */
export function LaboratorioJugador() {
  const [params, setParams] = useSearchParams();
  const { tier, nivel } = escalonDeLaDireccion(params.get('tier'), params.get('nivel'));
  // `?prueba=1`: se ve como la cuenta de prueba (el modo prueba de la Tienda).
  const dePrueba = params.get('prueba') === '1';
  // `?ruleta=0|1|2|3|girada`: cómo arranca la ruleta de Inicio.
  const ruleta = ruletaDeLaDireccion(params.get('ruleta'));
  const repo = useMemo(() => repositorioDelLaboratorio(tier, nivel, dePrueba, ruleta), [tier, nivel, dePrueba, ruleta]);
  const consultas = useMemo(() => crearConsultas({ retardoMs: 0 }), [tier, nivel, dePrueba, ruleta]);
  const cambiar = (nuevo: { tier?: string; nivel?: string; ruleta?: string }) =>
    setParams(
      { tier: nuevo.tier ?? tier, nivel: nuevo.nivel ?? String(nivel), ruleta: nuevo.ruleta ?? ruleta, ...(dePrueba ? { prueba: '1' } : {}) },
      { replace: true },
    );

  return (
    <PrefijoJugador.Provider value="/laboratorio/jugador">
      <Proveedores key={`${tier}-${nivel}-${dePrueba}-${ruleta}`} cargar={async () => repo} consultas={consultas}>
        <Outlet />
      </Proveedores>
      <form
        aria-label="Escalón de la carta (laboratorio)"
        className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-2 z-30 md:top-14 md:right-2 md:bottom-auto md:left-auto flex items-center gap-1.5 rounded-[0.5rem] border border-linea bg-sup p-1.5 text-xs shadow-sm print:hidden"
      >
        <span className="font-mono tracking-wide text-gris uppercase">Lab</span>
        <label className="sr-only" htmlFor="lab-tier">Tier de la carta</label>
        <select id="lab-tier" className={CAMPO} value={tier} onChange={(e) => cambiar({ tier: e.target.value })}>
          {TIERS.map((t) => <option key={t} value={t}>{t === 'elite' ? 'Élite' : t[0]!.toUpperCase() + t.slice(1)}</option>)}
        </select>
        <label className="sr-only" htmlFor="lab-nivel">Nivel de la carta</label>
        <select id="lab-nivel" className={CAMPO} value={nivel} disabled={tier === 'elite'} onChange={(e) => cambiar({ nivel: e.target.value })}>
          {([1, 2, 3] as NivelDelLaboratorio[]).map((n) => <option key={n} value={n}>{'I'.repeat(n)}</option>)}
        </select>
        <label className="sr-only" htmlFor="lab-ruleta">Ruleta de la semana</label>
        <select id="lab-ruleta" className={CAMPO} value={ruleta} onChange={(e) => cambiar({ ruleta: e.target.value })}>
          {RULETAS.map((r) => <option key={r} value={r}>{r === 'girada' ? 'Ruleta girada' : `Ruleta ${r}/3`}</option>)}
        </select>
      </form>
    </PrefijoJugador.Provider>
  );
}
