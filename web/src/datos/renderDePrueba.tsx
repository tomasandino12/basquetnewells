import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router';
import { Proveedores, crearConsultas } from './contexto';

export { cartaInventada, repositorioInventado, sesionInventada } from './repositorioInventado';
import { repositorioInventado } from './repositorioInventado';

export function renderConDatos(rutas: RouteObject[], { repo = repositorioInventado(), ruta = '/' } = {}) {
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  const resultado = render(
    <Proveedores cargar={async () => repo} consultas={crearConsultas({ retardoMs: 0 })}>
      <RouterProvider router={router} />
    </Proveedores>,
  );
  return { ...resultado, router };
}
