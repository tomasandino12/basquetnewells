import { describe, expect, it, vi } from 'vitest';
import { HOSTS_BLOQUEADOS, cerrarLaPuertaATerceros, esPedidoBloqueado } from './sinTelemetria';

describe('la puerta cerrada al registro de uso del paquete de recorte', () => {
  it('bloquea el host de Google que el paquete nombra y sus subdominios, y nada más', () => {
    expect(HOSTS_BLOQUEADOS).toContain('odml.pa.googleapis.com');
    expect(esPedidoBloqueado('https://odml.pa.googleapis.com/v1/log')).toBe(true);
    expect(esPedidoBloqueado('https://x.odml.pa.googleapis.com/v1/log')).toBe(true);
    expect(esPedidoBloqueado('https://ODML.PA.GOOGLEAPIS.COM/v1/log')).toBe(true);
    expect(esPedidoBloqueado('/nueva/recorte/selfie_multiclass_256x256.tflite')).toBe(false);
    expect(esPedidoBloqueado('https://datos.ejemplo.test/rest/v1/x')).toBe(false);
    expect(esPedidoBloqueado('https://www.googleapis.com/calendar')).toBe(false);
    expect(esPedidoBloqueado('https://odml.pa.googleapis.com.otro.test/')).toBe(false);
  });

  it('el fetch rechaza ese pedido sin llegar a salir y deja pasar los demás (cualquier forma de dirección)', async () => {
    const original = vi.fn(async () => new Response('ok'));
    const destino = { fetch: original as unknown as typeof fetch };
    cerrarLaPuertaATerceros(destino);
    await expect(destino.fetch('https://odml.pa.googleapis.com/v1/log', { method: 'POST', body: 'x' })).rejects.toBeInstanceOf(TypeError);
    await expect(destino.fetch(new URL('https://odml.pa.googleapis.com/v1/log'))).rejects.toBeInstanceOf(TypeError);
    await expect(destino.fetch(new Request('https://odml.pa.googleapis.com/v1/log', { method: 'POST' }))).rejects.toBeInstanceOf(TypeError);
    expect(original).not.toHaveBeenCalled();
    await expect((await destino.fetch('/nueva/recorte/modelo.tflite')).text()).resolves.toBe('ok');
    expect(original).toHaveBeenCalledTimes(1);
  });

  it('se puede poner dos veces sin envolver dos veces', async () => {
    const original = vi.fn(async () => new Response('ok'));
    const destino = { fetch: original as unknown as typeof fetch };
    cerrarLaPuertaATerceros(destino);
    const primero = destino.fetch;
    cerrarLaPuertaATerceros(destino);
    expect(destino.fetch).toBe(primero);
  });
});
