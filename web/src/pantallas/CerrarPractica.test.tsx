import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { hoyLocal } from '@datos/antropometria.js';
import { sumarDias } from '@datos/constancia.js';
import { desmarcarSesionCerrada, SIN_CONEXION } from '../datos/errores';
import { renderConDatos, repositorioInventado } from '../datos/renderDePrueba';
import type { PropuestaDeNota, Repositorio } from '../datos/repositorio';
import { rutas } from '../rutas';

afterEach(() => {
  cleanup();
  desmarcarSesionCerrada();
});

const HOY = hoyLocal() as string;
const AYER = sumarDias(HOY, -1) as string;

// Nombres inventados: nunca datos de chicos reales.
const JUGADORES = [
  { id: 'j-1', nombreClave: 'acosta bruno', nombreLimpio: 'Acosta, Bruno', fechaNacimiento: null },
  { id: 'j-2', nombreClave: 'benitez tomas', nombreLimpio: 'Benítez, Tomás', fechaNacimiento: null },
  { id: 'j-3', nombreClave: 'cabrera luis', nombreLimpio: 'Cabrera, Luis', fechaNacimiento: null },
];
const ACOSTA = 'Acosta, Bruno';
const CABRERA = 'Cabrera, Luis';
const NOMBRES = ['Bruno', 'Acosta', 'Tomás', 'Tomas', 'Benítez', 'Benitez', 'Luis', 'Cabrera'];

// Acosta y Cabrera vinieron; Benítez no.
const DIA = (fecha = HOY) => ({
  id: 'e-1',
  fecha,
  hubo: true,
  filas: [
    { jugadorId: 'j-1', estado: 'presente' as const },
    { jugadorId: 'j-2', estado: 'ausente' as const },
    { jugadorId: 'j-3', estado: 'presente' as const },
  ],
});

type Cerrar = Repositorio['cerrarPractica'];
type Proponer = Repositorio['proponerReconocimientos'];

function repo(piso: Partial<Repositorio> = {}) {
  return repositorioInventado({
    obtenerMisRoles: async () => ({ esEntrenador: true, esCoordinador: false }),
    obtenerMisPlantelesAsignados: async () => new Set(['p-1']),
    obtenerJugadoresDelPlantel: async () => JUGADORES,
    obtenerEntrenamientos: async () => [DIA()],
    ...piso,
  });
}

const abrir = (r: Repositorio = repo(), fecha = HOY) => renderConDatos(rutas, { repo: r, ruta: `/plantel/cerrar/${fecha}` });
const nota = () => screen.findByLabelText('Contá lo que viste') as Promise<HTMLTextAreaElement>;

/** Escribe la nota (pegada: es más rápido que tecla por tecla) y toca «Ver qué sale». */
async function escribirYVer(u: ReturnType<typeof userEvent.setup>, texto: string) {
  await u.click(await nota());
  await u.paste(texto);
  await u.click(screen.getByRole('button', { name: 'Ver qué sale' }));
  return screen.getByRole('region', { name: 'Lo que se manda a la IA' });
}

describe('Cerrar la práctica: la pantalla', () => {
  it('pregunta si viste a alguien destacado, con tres ideas, la nota y la carga a mano a la vista', async () => {
    abrir();
    expect(await screen.findByRole('heading', { level: 1, name: '¿Viste a alguien destacado hoy?' })).toBeTruthy();
    const ideas = within(screen.getByRole('list', { name: 'Ideas para responder' })).getAllByRole('listitem');
    expect(ideas.map((i) => i.textContent)).toEqual([
      '¿Alguien defendió con esfuerzo?',
      '¿Quién corrió más de lo normal?',
      '¿Quién ayudó a un compañero?',
    ]);
    expect((await nota()).maxLength).toBe(600);
    expect((screen.getByRole('button', { name: 'Ver qué sale' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Cargar a mano' }).getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('button', { name: 'Cerrar sin destacar a nadie' })).toBeTruthy();
  });

  it('con la práctica de ayer, la pregunta es sobre ayer', async () => {
    abrir(repo({ obtenerEntrenamientos: async () => [DIA(AYER)] }), AYER);
    expect(await screen.findByRole('heading', { level: 1, name: '¿Viste a alguien destacado ayer?' })).toBeTruthy();
  });

  it('un día que no es hoy ni ayer no se puede cerrar', async () => {
    abrir(repo(), sumarDias(HOY, -3) as string);
    expect(await screen.findByText('Esa práctica no se puede cerrar')).toBeTruthy();
  });

  it('sin asistencia tomada manda a tomarla', async () => {
    abrir(repo({ obtenerEntrenamientos: async () => [] }));
    expect(await screen.findByText('Falta la asistencia')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Tomar asistencia' }).getAttribute('href')).toBe(`/plantel/asistencia?fecha=${HOY}`);
  });

  it('una práctica ya cerrada no se abre de nuevo', async () => {
    abrir(repo({ cierresDelPlantel: async () => [{ fecha: HOY, cerradoEn: '2026-11-30T20:00:00Z' }] }));
    expect(await screen.findByText('Esta práctica ya está cerrada')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ver qué sale' })).toBeNull();
  });
});

describe('Cerrar la práctica: la vista previa', () => {
  it('la vista previa no tiene nombres: lo que se ve es lo que sale', async () => {
    const u = userEvent.setup();
    abrir();
    const vista = await escribirYVer(u, 'Bruno defendió muy bien y Acosta ayudó. Benítez no vino. Luis Cabrera corrió más que nadie.');
    const sale = within(vista).getByTestId('texto-que-sale').textContent ?? '';
    for (const n of NOMBRES) expect(sale).not.toContain(n);
    expect(sale).toBe('Jugador 1 defendió muy bien y Jugador 1 ayudó. Jugador 2 no vino. Jugador 3 corrió más que nadie.');
    // Benítez estaba ausente: se cambia igual y se avisa.
    expect(within(vista).getByText(/Benítez, Tomás estaba ausente/)).toBeTruthy();
  });

  it('resalta lo que no reconoció, con el aviso «Revisá»', async () => {
    const u = userEvent.setup();
    abrir();
    const vista = await escribirYVer(u, 'Hoy Juancito corrió mucho y Bruno defendió.');
    const marcas = vista.querySelectorAll('mark');
    expect([...marcas].map((m) => m.textContent)).toEqual(['Juancito']);
    expect(within(vista).getByText(/Revisá: «Juancito» no lo reconocí/)).toBeTruthy();
  });

  it('un apellido que comparten dos chicos sale como «Jugador ?» y se avisa', async () => {
    const u = userEvent.setup();
    abrir(repo({
      obtenerJugadoresDelPlantel: async () => [
        ...JUGADORES,
        { id: 'j-4', nombreClave: 'acosta mateo', nombreLimpio: 'Acosta, Mateo', fechaNacimiento: null },
      ],
    }));
    const vista = await escribirYVer(u, 'Acosta defendió bien y Cabrera también.');
    expect(within(vista).getByTestId('texto-que-sale').textContent).toBe('Jugador ? defendió bien y Jugador 1 también.');
    expect(within(vista).getByText(/«Acosta» puede ser de más de un chico/)).toBeTruthy();
  });

  it('sin ningún chico presente nombrado no hay nada para mandar', async () => {
    const u = userEvent.setup();
    const proponerReconocimientos = vi.fn<Proponer>(async () => []);
    abrir(repo({ proponerReconocimientos }));
    const vista = await escribirYVer(u, 'Hoy se trabajó muy bien en equipo.');
    expect(within(vista).getByText('No nombraste a nadie que haya venido')).toBeTruthy();
    expect((within(vista).getByRole('button', { name: 'Mandar a la IA' }) as HTMLButtonElement).disabled).toBe(true);
    expect(proponerReconocimientos).not.toHaveBeenCalled();
  });

  it('editar la nota o tocar el texto invalida la vista previa: nunca sale algo que no se vio', async () => {
    const u = userEvent.setup();
    abrir();
    const vista = await escribirYVer(u, 'Bruno defendió.');
    await u.click(within(vista).getByRole('button', { name: 'Editar la nota' }));
    expect(screen.queryByRole('region', { name: 'Lo que se manda a la IA' })).toBeNull();
    expect((await nota()).value).toBe('Bruno defendió.');

    await u.click(screen.getByRole('button', { name: 'Ver qué sale' }));
    expect(screen.getByRole('region', { name: 'Lo que se manda a la IA' })).toBeTruthy();
    await u.type(await nota(), ' Mucho.');
    expect(screen.queryByRole('region', { name: 'Lo que se manda a la IA' })).toBeNull();
  });
});

describe('Cerrar la práctica: propuestas y guardado', () => {
  const propuestas: PropuestaDeNota[] = [
    { jugador: 'Jugador 1', tipo: 'defensa', mensaje: 'Gran defensa hoy' },
    { jugador: 'Jugador 2', tipo: 'esfuerzo', mensaje: 'Corriste como nunca' },
  ];

  it('confirma y guarda con origen ia, con el mensaje que editó el profe', async () => {
    const u = userEvent.setup();
    const proponerReconocimientos = vi.fn<Proponer>(async () => propuestas);
    const cerrarPractica = vi.fn<Cerrar>(async () => ({ reconocimientos: 1, movimientos: 3 }));
    const { router } = abrir(repo({ proponerReconocimientos, cerrarPractica }));
    const vista = await escribirYVer(u, 'Bruno defendió muy bien y Cabrera corrió mucho.');
    const queSale = within(vista).getByTestId('texto-que-sale').textContent;
    await u.click(within(vista).getByRole('button', { name: 'Mandar a la IA' }));

    // A la función sólo llegó lo que se vio, más las etiquetas: ningún nombre.
    await waitFor(() => expect(proponerReconocimientos).toHaveBeenCalledTimes(1));
    const pedido = proponerReconocimientos.mock.calls[0][0];
    expect(pedido).toEqual({ plantelId: 'p-1', texto: queSale, jugadores: ['Jugador 1', 'Jugador 2'] });
    for (const n of NOMBRES) expect(pedido.texto).not.toContain(n);

    // Las propuestas vuelven traducidas al chico real, todas marcadas.
    const lista = within(await screen.findByRole('region', { name: 'Propuestas de la IA' }));
    const tildes = lista.getAllByRole('checkbox') as HTMLInputElement[];
    expect(tildes.map((t) => t.checked)).toEqual([true, true]);
    expect(lista.getByText(ACOSTA)).toBeTruthy();
    expect(lista.getByText(CABRERA)).toBeTruthy();

    // Se desmarca la segunda y se corrige el mensaje de la primera.
    await u.click(tildes[1]);
    const mensaje = lista.getByLabelText(`Mensaje para ${ACOSTA} (Defensa)`) as HTMLInputElement;
    await u.clear(mensaje);
    await u.type(mensaje, 'Muy buena defensa');
    await u.click(screen.getByRole('button', { name: 'Guardar y cerrar' }));

    await waitFor(() => expect(cerrarPractica).toHaveBeenCalledTimes(1));
    expect(cerrarPractica).toHaveBeenCalledWith({
      plantelId: 'p-1',
      fecha: HOY,
      reconocimientos: [{ jugadorId: 'j-1', tipo: 'defensa', mensaje: 'Muy buena defensa', origen: 'ia' }],
    });
    await waitFor(() => expect(router.state.location.pathname).toBe('/hoy'));
    expect(await screen.findByText('Práctica cerrada con 1 reconocimiento')).toBeTruthy();
  });

  it('una propuesta sobre alguien que no vino o inventada no aparece', async () => {
    const u = userEvent.setup();
    abrir(repo({
      proponerReconocimientos: async () => [
        { jugador: 'Jugador 2', tipo: 'defensa', mensaje: 'ausente' },
        { jugador: 'Jugador 9', tipo: 'defensa', mensaje: 'inventado' },
      ],
    }));
    const vista = await escribirYVer(u, 'Bruno defendió y Benítez también (aunque no vino).');
    await u.click(within(vista).getByRole('button', { name: 'Mandar a la IA' }));
    expect(await screen.findByText('La IA no encontró a nadie para destacar en tu nota')).toBeTruthy();
    // Sin nada marcado, lo que queda es cerrar sin destacar.
    expect(screen.queryByRole('button', { name: 'Guardar y cerrar' })).toBeNull();
  });

  it('un mensaje que nombra «Jugador N» no se puede guardar hasta corregirlo', async () => {
    const u = userEvent.setup();
    const cerrarPractica = vi.fn<Cerrar>(async () => ({ reconocimientos: 1, movimientos: 1 }));
    abrir(repo({
      cerrarPractica,
      proponerReconocimientos: async () => [{ jugador: 'Jugador 1', tipo: 'defensa', mensaje: 'Muy bien, Jugador 1' }],
    }));
    const vista = await escribirYVer(u, 'Bruno defendió.');
    await u.click(within(vista).getByRole('button', { name: 'Mandar a la IA' }));
    expect((await screen.findByRole('button', { name: 'Guardar y cerrar' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/lo va a leer el chico/)).toBeTruthy();
    const mensaje = screen.getByLabelText(`Mensaje para ${ACOSTA} (Defensa)`);
    await u.clear(mensaje);
    await u.type(mensaje, 'Muy bien');
    expect((screen.getByRole('button', { name: 'Guardar y cerrar' }) as HTMLButtonElement).disabled).toBe(false);
    expect(cerrarPractica).not.toHaveBeenCalled();
  });

  it('si el cierre falla, avisa y no pierde nada de lo cargado', async () => {
    const u = userEvent.setup();
    abrir(repo({
      proponerReconocimientos: async () => propuestas.slice(0, 1),
      cerrarPractica: async () => { throw new Error('SIN_ASISTENCIA'); },
    }));
    const vista = await escribirYVer(u, 'Bruno defendió.');
    await u.click(within(vista).getByRole('button', { name: 'Mandar a la IA' }));
    await u.click(await screen.findByRole('button', { name: 'Guardar y cerrar' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Ese día no tiene la asistencia tomada');
    expect((screen.getByRole('button', { name: 'Guardar y cerrar' }) as HTMLButtonElement).disabled).toBe(false);
    expect((await nota()).value).toBe('Bruno defendió.');
  });
});

describe('Cerrar la práctica: cuando la IA falla, la carga manual', () => {
  it('función caída abre la carga manual, con la nota intacta', async () => {
    const u = userEvent.setup();
    const cerrarPractica = vi.fn<Cerrar>(async () => ({ reconocimientos: 1, movimientos: 2 }));
    abrir(repo({
      cerrarPractica,
      proponerReconocimientos: async () => { throw new Error('IA_NO_DISPONIBLE'); },
    }));
    const vista = await escribirYVer(u, 'Bruno defendió muy bien.');
    await u.click(within(vista).getByRole('button', { name: 'Mandar a la IA' }));

    expect((await screen.findByRole('alert')).textContent).toContain('La IA no está disponible ahora');
    expect((await nota()).value).toBe('Bruno defendió muy bien.');
    expect(screen.getByRole('region', { name: 'Lo que se manda a la IA' })).toBeTruthy();
    const boton = screen.getByRole('button', { name: 'Cargar a mano' });
    expect(boton.getAttribute('aria-expanded')).toBe('true');

    // A mano: tocar el chico, el tipo, un mensaje opcional, sumar.
    const manual = within(screen.getByRole('region', { name: 'Cargar a mano' }));
    await u.click(manual.getByRole('button', { name: ACOSTA }));
    await u.click(manual.getByRole('button', { name: 'Defensa' }));
    await u.type(manual.getByLabelText(/Mensaje \(opcional\)/), 'Buenísima defensa');
    await u.click(manual.getByRole('button', { name: 'Sumar' }));
    expect(within(manual.getByRole('list', { name: 'Reconocimientos cargados a mano' })).getByText(ACOSTA)).toBeTruthy();

    await u.click(screen.getByRole('button', { name: 'Guardar y cerrar' }));
    await waitFor(() => expect(cerrarPractica).toHaveBeenCalledTimes(1));
    expect(cerrarPractica).toHaveBeenCalledWith({
      plantelId: 'p-1',
      fecha: HOY,
      reconocimientos: [{ jugadorId: 'j-1', tipo: 'defensa', mensaje: 'Buenísima defensa', origen: 'profe' }],
    });
  });

  it('en la carga a mano sólo se ofrecen los presentes', async () => {
    const u = userEvent.setup();
    abrir();
    await u.click(await screen.findByRole('button', { name: 'Cargar a mano' }));
    const manual = within(screen.getByRole('region', { name: 'Cargar a mano' }));
    expect(manual.getByRole('button', { name: ACOSTA })).toBeTruthy();
    expect(manual.getByRole('button', { name: CABRERA })).toBeTruthy();
    expect(manual.queryByRole('button', { name: 'Benítez, Tomás' })).toBeNull();
  });

  it('la carga a mano no deja repetir el mismo tipo para el mismo chico', async () => {
    const u = userEvent.setup();
    abrir();
    await u.click(await screen.findByRole('button', { name: 'Cargar a mano' }));
    const manual = within(screen.getByRole('region', { name: 'Cargar a mano' }));
    await u.click(manual.getByRole('button', { name: ACOSTA }));
    await u.click(manual.getByRole('button', { name: 'Esfuerzo' }));
    await u.click(manual.getByRole('button', { name: 'Sumar' }));
    await u.click(manual.getByRole('button', { name: 'Esfuerzo' }));
    await u.click(manual.getByRole('button', { name: 'Sumar' }));
    expect(manual.getByText(/ya tiene «Esfuerzo» cargado/)).toBeTruthy();
  });

  it('el nombre que el servidor encuentra en la nota se cuenta claro, con todo intacto', async () => {
    const u = userEvent.setup();
    abrir(repo({ proponerReconocimientos: async () => { throw new Error('NOMBRE_EN_TEXTO'); } }));
    const vista = await escribirYVer(u, 'Bruno defendió.');
    await u.click(within(vista).getByRole('button', { name: 'Mandar a la IA' }));
    expect((await screen.findByRole('alert')).textContent).toContain('todavía hay un nombre de un chico');
    expect((await nota()).value).toBe('Bruno defendió.');
  });

  it('el tope diario y la falta de conexión tienen su propio aviso', async () => {
    const u = userEvent.setup();
    let falla: Error | TypeError = new Error('TOPE_DIARIO');
    abrir(repo({ proponerReconocimientos: async () => { throw falla; } }));
    const vista = await escribirYVer(u, 'Bruno defendió.');
    await u.click(within(vista).getByRole('button', { name: 'Mandar a la IA' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Ya usaste las 20 notas con IA de hoy');
    falla = new TypeError('Failed to fetch');
    await u.click(within(screen.getByRole('region', { name: 'Lo que se manda a la IA' })).getByRole('button', { name: 'Mandar a la IA' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain(SIN_CONEXION));
  });
});

describe('Cerrar la práctica: cerrar sin destacar', () => {
  it('cerrar sin destacar guarda el cierre sin reconocimientos y vuelve a Hoy', async () => {
    const u = userEvent.setup();
    const cerrarPractica = vi.fn<Cerrar>(async () => ({ reconocimientos: 0, movimientos: 2 }));
    const { router } = abrir(repo({ cerrarPractica }));
    await u.click(await screen.findByRole('button', { name: 'Cerrar sin destacar a nadie' }));
    await waitFor(() => expect(cerrarPractica).toHaveBeenCalledTimes(1));
    expect(cerrarPractica).toHaveBeenCalledWith({ plantelId: 'p-1', fecha: HOY, reconocimientos: [] });
    await waitFor(() => expect(router.state.location.pathname).toBe('/hoy'));
    expect(await screen.findByText('Práctica cerrada')).toBeTruthy();
  });

  it('con una nota escrita, antes de perderla pregunta', async () => {
    const u = userEvent.setup();
    const cerrarPractica = vi.fn<Cerrar>(async () => ({ reconocimientos: 0, movimientos: 0 }));
    abrir(repo({ cerrarPractica }));
    await u.click(await nota());
    await u.paste('Bruno defendió.');
    await u.click(screen.getByRole('button', { name: 'Cerrar sin destacar a nadie' }));
    const aviso = within(await screen.findByRole('dialog'));
    expect(aviso.getByText(/no se van a guardar/, { selector: 'p.text-sm' })).toBeTruthy();
    expect(cerrarPractica).not.toHaveBeenCalled();
    await u.click(aviso.getByRole('button', { name: 'Cerrar sin destacar' }));
    await waitFor(() => expect(cerrarPractica).toHaveBeenCalledTimes(1));
  });
});
