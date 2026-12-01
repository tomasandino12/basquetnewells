import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TOPE_BYTES } from '@datos/fotoDeCarta.js';
import { desmarcarSesionCerrada } from '../datos/errores';
import { renderConDatos, repositorioInventado } from '../datos/renderDePrueba';
import type { Repositorio } from '../datos/repositorio';
import { instalarCanvasFalso, type CanvasFalso } from './canvasDePrueba';
import { olvidarSoporteDeWebp } from './prepararFoto';
import SubirFoto from './SubirFoto';

// El recorte de verdad (MediaPipe y su modelo de 16 MB) no corre en jsdom: se reemplaza por uno que cada prueba
// manda a salir bien, a fallar o a colgarse.
const recorte = vi.hoisted(() => ({ modo: 'ok' as 'ok' | 'falla' | 'cuelga', cerrados: 0, recortadas: 0 }));
vi.mock('./recorte', () => ({
  crearRecortador: async (alProgreso?: (f: number) => void) => {
    alProgreso?.(0.5);
    if (recorte.modo === 'falla') throw new Error('no se pudo bajar el modelo');
    if (recorte.modo === 'cuelga') return new Promise(() => {});
    return {
      quitarFondo: (foto: HTMLCanvasElement) => {
        recorte.recortadas++;
        return foto;
      },
      cerrar: () => {
        recorte.cerrados++;
      },
    };
  },
}));

let falso: CanvasFalso;
beforeEach(() => {
  recorte.modo = 'ok';
  recorte.cerrados = 0;
  recorte.recortadas = 0;
  falso = instalarCanvasFalso();
});
afterEach(() => {
  cleanup();
  falso.restaurar();
  olvidarSoporteDeWebp();
  desmarcarSesionCerrada();
  vi.useRealTimers();
});

const jugador = { nombre: 'Jugador de Ejemplo', posicion: 'Sub 13', arquetipo: 'Club de Ejemplo', atributos: { CON: 40, TEC: 40, TIR: 40, TAC: 40, FIS: 40, ACT: 40 } };
// Una «foto» con los datos que traen las de verdad: el marcador EXIF, la ubicación y el modelo del celular.
const original = () =>
  new File(
    [new TextEncoder().encode('\xff\xd8\xff\xe1Exif\0\0GPSLatitude=-32.9468 GPSLongitude=-60.6393 Make=Celular Model=X1 DateTimeOriginal=2026:11:29')],
    'mi-selfie.jpg',
    { type: 'image/jpeg' },
  );

function abrir(piso: Partial<Repositorio> = {}, alTerminar = vi.fn()) {
  const repo = repositorioInventado(piso);
  renderConDatos(
    [{ path: '/', element: <SubirFoto jugadorId="j-1" jugador={jugador} alTerminar={alTerminar} ahora={() => new Date('2026-11-29T15:00:00Z')} /> }],
    { repo },
  );
  return { repo, alTerminar };
}

async function elegir(archivo: File) {
  const entrada = await screen.findByLabelText('Elegir una foto');
  await waitFor(() => expect((entrada as HTMLInputElement).disabled).toBe(false));
  await userEvent.upload(entrada, archivo);
}

const bytesDe = async (blob: Blob) => new TextDecoder('latin1').decode(await blob.arrayBuffer());
const subidaOk = async () => ({ subidaEn: '2026-11-29T15:00:00Z', proximoCambio: '2027-05-28' });

describe('Subir la foto de la carta', () => {
  it('re-codifica a webp sin metadatos: lo que se sube es una imagen nueva, nunca la original', async () => {
    const subirMiFoto = vi.fn<Repositorio['subirMiFoto']>(subidaOk);
    abrir({ subirMiFoto });
    const archivo = original();
    await elegir(archivo);
    await userEvent.click(await screen.findByRole('button', { name: 'Usar esta foto' }));
    await screen.findByText('Listo, tu foto ya está en la carta');

    expect(subirMiFoto).toHaveBeenCalledTimes(1);
    const subido = subirMiFoto.mock.calls[0][0];
    expect(subido).not.toBe(archivo);
    expect(subido.type).toBe('image/webp');
    expect(subido.size).toBeGreaterThan(0);
    expect(subido.size).toBeLessThanOrEqual(TOPE_BYTES);
    // Ni el EXIF, ni la ubicación, ni el modelo del celular: los bytes del archivo salen del canvas.
    const texto = await bytesDe(subido);
    for (const marca of ['Exif', 'GPS', 'Make', 'Model', 'DateTimeOriginal', 'JFIF']) expect(texto).not.toContain(marca);
    // Se pidió webp al canvas, a 600 puntos de alto.
    expect(falso.codificaciones.some((c) => c.tipo === 'image/webp' && c.alto === 600)).toBe(true);
    // Y la original sólo se usó para abrirla en el celular (una dirección blob:), no se mandó a ningún lado.
    expect(falso.direcciones).toContain(archivo);
  });

  it('con el recorte, lo que se encuadra es la foto recortada, y el recortador se cierra', async () => {
    abrir();
    await elegir(original());
    await screen.findByRole('button', { name: 'Usar esta foto' });
    expect(recorte.recortadas).toBe(1);
    expect(recorte.cerrados).toBe(1);
    expect(screen.queryByText('No pudimos sacarle el fondo')).toBeNull();
  });

  it('recorte caído sigue sin recortar: avisa, deja encuadrar y subir la foto igual', async () => {
    recorte.modo = 'falla';
    const subirMiFoto = vi.fn<Repositorio['subirMiFoto']>(subidaOk);
    abrir({ subirMiFoto });
    await elegir(original());
    expect(await screen.findByText('No pudimos sacarle el fondo')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Usar esta foto' }));
    await screen.findByText('Listo, tu foto ya está en la carta');
    expect(subirMiFoto).toHaveBeenCalledTimes(1);
    expect(subirMiFoto.mock.calls[0][0].type).toBe('image/webp');
  });

  it('si el recorte tarda, «Seguir sin sacar el fondo» pasa al encuadre con la foto como está', async () => {
    recorte.modo = 'cuelga';
    abrir();
    await elegir(original());
    expect(await screen.findByRole('progressbar', { name: 'Preparando la foto' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Seguir sin sacar el fondo' }));
    expect(await screen.findByRole('button', { name: 'Usar esta foto' })).toBeTruthy();
    expect(screen.getByText('No pudimos sacarle el fondo')).toBeTruthy();
  });

  it('avisa la fecha del próximo cambio antes de subir y, ya subida, la que dijo la base', async () => {
    abrir();
    await elegir(original());
    expect(await screen.findByText('La vas a poder cambiar de nuevo el 28/05.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Usar esta foto' }));
    expect(await screen.findByText('La vas a poder cambiar de nuevo el 28/05.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Usar esta foto' })).toBeNull();
  });

  it('la carta muestra la foto encuadrada y el encuadre se mueve con el teclado', async () => {
    abrir();
    await elegir(original());
    const carta = await screen.findByRole('article', { name: 'Carta de Jugador de Ejemplo' });
    await waitFor(() => expect(carta.querySelector('[data-foto]')).not.toBeNull());
    const zoom = screen.getByLabelText('Acercar') as HTMLInputElement;
    expect(zoom.min).toBe('1');
    expect(zoom.max).toBe('3');
    const antes = falso.dibujos.length;
    await userEvent.type(screen.getByRole('group', { name: /Encuadre de la foto/ }), '{ArrowDown}');
    await waitFor(() => expect(falso.dibujos.length).toBeGreaterThan(antes));
  });

  it('antes de los 180 días la base dice FOTO_EN_PLAZO y la pantalla cuenta desde cuándo', async () => {
    const plazo = Object.assign(new Error('FOTO_EN_PLAZO'), { proximoCambio: '2027-05-28' });
    abrir({ subirMiFoto: async () => { throw plazo; } });
    await elegir(original());
    await userEvent.click(await screen.findByRole('button', { name: 'Usar esta foto' }));
    expect(await screen.findByText('Todavía no podés cambiar tu foto: la podés cambiar desde el 28/05.')).toBeTruthy();
    // Sigue en el encuadre: puede probar de nuevo o cancelar.
    expect(screen.getByRole('button', { name: 'Usar esta foto' })).toBeTruthy();
  });

  it('sin conexión al subir avisa y no pierde lo encuadrado', async () => {
    abrir({ subirMiFoto: async () => { throw new TypeError('Failed to fetch'); } });
    await elegir(original());
    await userEvent.click(await screen.findByRole('button', { name: 'Usar esta foto' }));
    expect(await screen.findByText(/Sin conexión/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Usar esta foto' })).toBeTruthy();
  });

  it('en un navegador sin webp (Safari) sube PNG con el fondo quitado, sin metadatos', async () => {
    falso.restaurar();
    falso = instalarCanvasFalso({ sinWebp: true });
    const subirMiFoto = vi.fn<Repositorio['subirMiFoto']>(subidaOk);
    abrir({ subirMiFoto });
    await elegir(original());
    await userEvent.click(await screen.findByRole('button', { name: 'Usar esta foto' }));
    await screen.findByText('Listo, tu foto ya está en la carta');
    const subido = subirMiFoto.mock.calls[0][0];
    expect(subido.type).toBe('image/png');
    expect(subido.size).toBeLessThanOrEqual(TOPE_BYTES);
    const texto = await bytesDe(subido);
    for (const marca of ['Exif', 'GPS', 'Make', 'Model']) expect(texto).not.toContain(marca);
  });

  it('en un navegador sin webp, si el recorte falló, sube JPEG (no hay transparencia que cuidar)', async () => {
    falso.restaurar();
    falso = instalarCanvasFalso({ sinWebp: true });
    recorte.modo = 'falla';
    const subirMiFoto = vi.fn<Repositorio['subirMiFoto']>(subidaOk);
    abrir({ subirMiFoto });
    await elegir(original());
    await screen.findByText('No pudimos sacarle el fondo');
    await userEvent.click(screen.getByRole('button', { name: 'Usar esta foto' }));
    await screen.findByText('Listo, tu foto ya está en la carta');
    expect(subirMiFoto.mock.calls[0][0].type).toBe('image/jpeg');
  });

  it('en un navegador sin webp, una foto que ya traía transparencia sube PNG aunque el recorte falle (no sale negra)', async () => {
    falso.restaurar();
    falso = instalarCanvasFalso({ sinWebp: true, alfa: 0 });
    recorte.modo = 'falla';
    const subirMiFoto = vi.fn<Repositorio['subirMiFoto']>(subidaOk);
    abrir({ subirMiFoto });
    await elegir(original());
    await screen.findByText('No pudimos sacarle el fondo');
    await userEvent.click(screen.getByRole('button', { name: 'Usar esta foto' }));
    await screen.findByText('Listo, tu foto ya está en la carta');
    expect(subirMiFoto.mock.calls[0][0].type).toBe('image/png');
  });

  it('una foto que no se puede abrir avisa y vuelve a pedir otra', async () => {
    falso.restaurar();
    falso = instalarCanvasFalso({ foto: { ancho: 0, alto: 0 } });
    abrir();
    await elegir(original());
    expect(await screen.findByText('No pudimos preparar esa foto. Probá con otra.')).toBeTruthy();
    expect(screen.getByLabelText('Elegir una foto')).toBeTruthy();
  });
});
