"""Diagnostica los stickers de public/stickers/*.webp y escribe web/src/pantallas/dev/auditoriaDeStickers.json.

Uso:
  python scripts/stickers/auditar.py            # escribe el JSON
  python scripts/stickers/auditar.py --medidas  # sólo imprime las medidas por sticker (para calibrar umbrales)

Sólo lee: no borra, mueve ni reescribe ningún sticker ni toca el catálogo. Alimenta la pantalla /dev/audit-stickers,
donde Tomás decide a ojo cuáles quedan, cuáles se rehacen en HD y cuáles se borran. El script sólo sugiere.

Motivos (cada umbral se calibró mirando la distribución de los 102 webp; ver el resumen al final de cada corrida):
  baja-resolucion  el lado menor mide menos de LADO_MENOR_MINIMO px.
  borde-ruidoso    mucho alfa intermedio en la franja del contorno (canto serrucho o desflecado).
  halo-claro       los píxeles semitransparentes del contorno son grises o blancos (halo por fuera del troquel).
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

RAIZ = Path(__file__).resolve().parents[2]
CARPETA = RAIZ / 'public' / 'stickers'
SALIDA = RAIZ / 'web' / 'src' / 'pantallas' / 'dev' / 'auditoriaDeStickers.json'

# El sticker se muestra grande en la carta y el cajón; con menos de 200 px de lado menor se ve pixelado en pantallas 2x.
LADO_MENOR_MINIMO = 200

# Alfa «intermedio»: ni transparente ni opaco. Todos los recortes salen del mismo proceso y tienen un canto suave de
# ~1,4 px por fuera de la silueta; los defectos son los que se apartan de esa norma, así que los umbrales marcan extremos.
ALFA_BAJO, ALFA_ALTO = 10, 245
# Ancho de la franja del contorno, en px a cada lado del límite de la silueta (alfa >= 128).
ANCHO_FRANJA = 3
# Proporción de píxeles de la franja con alfa intermedio. En el catálogo va de 0,22 a 0,50: por encima de 0,50 el canto
# está desflecado; por debajo de 0,30 está escalonado (casi sin antialiasing, como el estadio «coloso»): ambos se ven mal.
BORDE_RUIDOSO_DESDE, BORDE_ESCALONADO_HASTA = 0.50, 0.30
# Un píxel semitransparente es «claro» si casi no tiene color (saturación baja) y es luminoso.
SATURACION_MAXIMA_HALO, BRILLO_MINIMO_HALO = 0.18, 0.72
# El troquel blanco es a propósito y su canto suave también es claro: sólo es halo cuando la franja exterior es más
# ancha que lo normal (px de franja exterior por px de perímetro; normal 1,1–1,4) y casi toda es clara.
HALO_ANCHO_DESDE, HALO_DESDE = 1.40, 0.60


def _dilatar(m, r):
    """Dilatación cuadrada de radio r con numpy (sin scipy)."""
    out = m.copy()
    for _ in range(r):
        p = np.pad(out, 1)
        out = p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:] | out
    return out


def medir(ruta):
    im = Image.open(ruta).convert('RGBA')
    a = np.asarray(im)
    alfa = a[..., 3]
    # Silueta: lo que es más opaco que transparente. El borde son los píxeles de la silueta que tocan uno de afuera y
    # los de afuera que tocan uno de adentro; la franja lo ensancha ANCHO_FRANJA px.
    sil = alfa >= 128
    p = np.pad(~sil, 1, constant_values=True)
    toca_afuera = p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    p = np.pad(sil, 1)
    toca_adentro = p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    borde = (sil & toca_afuera) | (~sil & toca_adentro)
    franja = _dilatar(borde, ANCHO_FRANJA - 1)
    inter = (alfa > ALFA_BAJO) & (alfa < ALFA_ALTO)
    n_franja = int(franja.sum())
    ruido = float((inter & franja).sum() / n_franja) if n_franja else 0.0
    # Franja exterior: lo semitransparente que queda fuera de la silueta, por píxel de perímetro.
    fuera = inter & ~sil
    perimetro = max(int((sil & toca_afuera).sum()), 1)
    ancho_fuera = float(fuera.sum() / perimetro)
    if fuera.any():
        rgb = a[..., :3][fuera].astype(float) / 255
        mx, mn = rgb.max(1), rgb.min(1)
        sat = (mx - mn) / np.maximum(mx, 1e-9)
        halo = float(((sat <= SATURACION_MAXIMA_HALO) & (mx >= BRILLO_MINIMO_HALO)).mean())
    else:
        halo = 0.0
    return im.size, ruido, halo, ancho_fuera


def main():
    filas = []
    for ruta in sorted(CARPETA.glob('*.webp')):
        (ancho, alto), ruido, halo, ancho_fuera = medir(ruta)
        motivos = []
        if min(ancho, alto) < LADO_MENOR_MINIMO:
            motivos.append('baja-resolucion')
        if ruido >= BORDE_RUIDOSO_DESDE or ruido <= BORDE_ESCALONADO_HASTA:
            motivos.append('borde-ruidoso')
        if ancho_fuera >= HALO_ANCHO_DESDE and halo >= HALO_DESDE:
            motivos.append('halo-claro')
        filas.append({
            'archivo': ruta.name, 'id': ruta.stem, 'ancho': ancho, 'alto': alto,
            'kb': round(ruta.stat().st_size / 1024, 1), 'sospechoso': bool(motivos), 'motivos': motivos,
            '_ruido': round(ruido, 3), '_halo': round(halo, 3), '_semi': round(ancho_fuera, 2),
        })
    if '--medidas' in sys.argv:
        for f in sorted(filas, key=lambda f: f['_ruido']):
            print(f"{f['id']:28} {f['ancho']}x{f['alto']} ruido={f['_ruido']} halo={f['_halo']} fuera={f['_semi']}")
        return
    for f in filas:
        for k in ('_ruido', '_halo', '_semi'):
            del f[k]
    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    SALIDA.write_text(json.dumps(filas, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{len(filas)} stickers -> {SALIDA.relative_to(RAIZ)}')
    for m in ('baja-resolucion', 'borde-ruidoso', 'halo-claro'):
        print(f'  {m}: {sum(m in f["motivos"] for f in filas)}')
    print(f'  sospechosos: {sum(f["sospechoso"] for f in filas)}')


if __name__ == '__main__':
    main()
