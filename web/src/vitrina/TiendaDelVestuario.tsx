import { Music, Package, ShieldCheck, Shirt, Swords, Zap, type LucideIcon } from 'lucide-react';
import { Boton } from '../components/ui/button';

export type IdDeArticulo = 'sobre' | 'escudo' | 'x2' | 'dj' | 'duelo' | 'zafar';

type Articulo = {
  id: IdDeArticulo;
  nombre: string;
  descripcion: string;
  costo: number;
  icono: LucideIcon;
  /** Lo que dice cuando ya está hecho; el sobre no lo tiene porque se puede comprar todas las veces. */
  estado?: string;
};

// Los costos son de prueba: la economía real (y su antitrampa) pide su propia spec (ver la de la vitrina).
export const ARTICULOS: readonly Articulo[] = [
  { id: 'sobre', nombre: 'Sobre', descripcion: 'Un premio al azar: un sticker o un fondo nuevo.', costo: 40, icono: Package },
  { id: 'escudo', nombre: 'Escudo de racha', descripcion: 'Una falta no te corta la racha.', costo: 60, icono: ShieldCheck, estado: 'Equipado' },
  { id: 'x2', nombre: 'Ficha x2 (48 h)', descripcion: 'Cada punto vale doble, y el tope del día también.', costo: 80, icono: Zap, estado: 'Activa' },
  // Los comodines los entrega el profe: acá sólo quedan como pedido, no se manda nada.
  { id: 'dj', nombre: 'DJ del vestuario', descripcion: 'Elegís la música del vestuario antes del partido.', costo: 100, icono: Music, estado: 'Pedido al profe' },
  { id: 'duelo', nombre: 'Duelo al profe', descripcion: 'Un desafío de tiros libres contra el profe.', costo: 120, icono: Swords, estado: 'Pedido al profe' },
  { id: 'zafar', nombre: 'Zafar de prenda', descripcion: 'Te salvás de una prenda de entrenamiento.', costo: 90, icono: Shirt, estado: 'Pedido al profe' },
];

/**
 * La tienda del vestuario: cada artículo con su costo. Sin saldo el botón queda apagado y dice cuánto falta,
 * así nadie toca un botón que no hace nada sin saber por qué. Lo que ya está hecho (escudo equipado, ficha
 * activa, comodín pedido) muestra su estado en lugar del botón.
 */
export function TiendaDelVestuario({
  saldo,
  alComprar,
  hechos = new Set(),
}: {
  saldo: number;
  alComprar: (id: IdDeArticulo) => void;
  hechos?: ReadonlySet<IdDeArticulo>;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {ARTICULOS.map((a) => {
        const Icono = a.icono;
        const hecho = a.estado !== undefined && hechos.has(a.id);
        const falta = Math.max(a.costo - saldo, 0);
        const idAviso = `falta-${a.id}`;
        return (
          <li key={a.id} className="flex items-center gap-3 rounded-tarjeta border border-linea bg-sup p-3">
            <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-sup-2">
              <Icono className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{a.nombre}</p>
              <p className="text-sm text-gris">{a.descripcion}</p>
              <p className="text-sm">
                <span className="cifra font-mono font-semibold">{a.costo}</span> puntos
              </p>
              {!hecho && falta > 0 && (
                <p id={idAviso} className="text-sm text-gris">
                  {falta === 1 ? 'Te falta 1 punto' : `Te faltan ${falta} puntos`}
                </p>
              )}
            </div>
            {hecho ? (
              <span className="shrink-0 rounded-full border border-current px-3 py-1 text-sm font-semibold">{a.estado}</span>
            ) : (
              <Boton
                variante="contorno"
                tamano="chico"
                aria-label={`Comprar ${a.nombre}`}
                aria-describedby={falta > 0 ? idAviso : undefined}
                disabled={falta > 0}
                onClick={() => alComprar(a.id)}
                className="shrink-0"
              >
                Comprar
              </Boton>
            )}
          </li>
        );
      })}
    </ul>
  );
}
