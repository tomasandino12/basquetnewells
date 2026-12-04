"""Recorta los stickers troquelados de las planchas y los deja en public/stickers/<id>.webp, con fondo transparente.

Uso:
  python scripts/stickers/recortar.py listar <carpeta-fuente> <carpeta-salida>
      Dibuja una hoja de contactos por plancha con cada recorte numerado y su punto (para armar stickers.json).
  python scripts/stickers/recortar.py exportar <carpeta-fuente> [public/stickers]
      Exporta los de scripts/stickers/stickers.json.

Las planchas no van a git (docs/privado/stickers-fuente/): traen marcas y caras de terceros que la app no usa. Este
script y stickers.json sí, para poder rehacer los recortes. Sólo Pillow y numpy: en la máquina no hay sharp ni scipy.

Dos modos, según la plancha:
  * «borde» (fondo oscuro, madera o degradado): el borde blanco del troquel encierra cada sticker. Lo que se llega
    desde el marco de la imagen sin cruzar un píxel blanco es fondo; lo demás, sticker. Así las partes negras de
    adentro (la mitad negra de la bandera) no se confunden con el fondo gris.
  * «blanco» (plancha blanca): el borde blanco se funde con el fondo, así que se separa el dibujo del blanco y el
    troquel se le vuelve a poner engordando la silueta.

Un sticker en varias piezas sueltas (la «O» del NOB no toca la N ni la B) lleva más de un punto en «puntos»: se suman
las piezas y el troquel las une.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RAIZ = Path(__file__).resolve().parent
LADO_MAXIMO = 320  # px: el sticker se ve a ~60 px de ancho; 320 cubre pantallas 3x con zoom y pesa poco en webp.
AREA_MINIMA = 900  # px²: menos que esto son estrellitas sueltas, motas o restos del borde.


def es_blanco(rgb: np.ndarray, minimo: int = 215, tono: int = 30) -> np.ndarray:
    lo = rgb.min(axis=2)
    hi = rgb.max(axis=2)
    return (lo >= minimo) & (hi - lo <= tono)


def inundar(pasable: np.ndarray, semilla: np.ndarray) -> np.ndarray:
    """Relleno por dilatación restringida: cada vuelta avanza hasta 8 px (vecinos en cruz, repetidos) sin salir de `pasable`."""
    lleno = semilla & pasable
    while True:
        antes = lleno
        for _ in range(8):
            d = lleno.copy()
            d[1:, :] |= lleno[:-1, :]
            d[:-1, :] |= lleno[1:, :]
            d[:, 1:] |= lleno[:, :-1]
            d[:, :-1] |= lleno[:, 1:]
            lleno = d & pasable
        if np.array_equal(lleno, antes):
            return lleno


def desde_el_marco(pasable: np.ndarray) -> np.ndarray:
    semilla = np.zeros_like(pasable)
    semilla[0, :] = semilla[-1, :] = True
    semilla[:, 0] = semilla[:, -1] = True
    return inundar(pasable, semilla)


def dilatar(m: np.ndarray, radio: int) -> np.ndarray:
    # Disco aproximado: el borde del troquel tiene que quedar redondeado, no cuadrado.
    img = Image.fromarray((m * 255).astype(np.uint8))
    for _ in range(radio):
        img = img.filter(ImageFilter.MaxFilter(3))
        img = img.filter(ImageFilter.GaussianBlur(0.6)).point(lambda v: 255 if v > 90 else 0)
    return np.array(img) > 0


def mascara_de_sticker(rgb: np.ndarray, modo: str, blanco: dict | None = None) -> np.ndarray:
    if modo == 'borde':
        # En una foto el blanco del troquel sale gris o cálido por la luz: ahí se afloja el umbral («blanco» en stickers.json).
        return ~desde_el_marco(~es_blanco(rgb, **(blanco or {})))
    if modo == 'blanco':
        return ~desde_el_marco(es_blanco(rgb, minimo=238, tono=18))
    raise ValueError(modo)


def componente_en(mascara: np.ndarray, x: int, y: int) -> np.ndarray:
    if not mascara[y, x]:
        # Un punto entre letras puede caer en un hueco del fondo: vale el píxel de sticker más cercano (hasta 20 px).
        ys, xs = np.nonzero(mascara[max(y - 20, 0):y + 21, max(x - 20, 0):x + 21])
        if len(ys) == 0:
            raise ValueError(f'El punto ({x}, {y}) no cae sobre un sticker')
        i = int(np.argmin((ys - min(y, 20)) ** 2 + (xs - min(x, 20)) ** 2))
        y, x = int(ys[i]) + max(y - 20, 0), int(xs[i]) + max(x - 20, 0)
    semilla = np.zeros_like(mascara)
    semilla[y, x] = True
    return inundar(mascara, semilla)


def componentes(mascara: np.ndarray):
    pendiente = mascara.copy()
    while pendiente.any():
        ys, xs = np.nonzero(pendiente)
        comp = componente_en(pendiente, int(xs[0]), int(ys[0]))
        pendiente &= ~comp
        if comp.sum() >= AREA_MINIMA:
            yield comp


def recortar(rgb: np.ndarray, comp: np.ndarray, modo: str, troquel: int) -> Image.Image:
    # Sin agujeros: lo encerrado por la silueta es parte del sticker aunque sea del color del fondo.
    dibujo = ~desde_el_marco(~comp)
    sin_agujeros = dibujo
    if modo == 'blanco':
        sin_agujeros = ~desde_el_marco(~dilatar(sin_agujeros, troquel))
    ys, xs = np.nonzero(sin_agujeros)
    m = 3
    y0, y1 = max(ys.min() - m, 0), min(ys.max() + m + 1, rgb.shape[0])
    x0, x1 = max(xs.min() - m, 0), min(xs.max() + m + 1, rgb.shape[1])
    alfa = Image.fromarray((sin_agujeros[y0:y1, x0:x1] * 255).astype(np.uint8))
    # Un píxel adentro y apenas suavizado: saca el halo del fondo y deja el canto limpio.
    alfa = alfa.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    color = rgb[y0:y1, x0:x1].copy()
    if modo == 'blanco':
        # Lo engordado es el troquel: blanco parejo, aunque abajo hubiera sombra o el contorno gris de la plancha.
        nuevo = sin_agujeros[y0:y1, x0:x1] & ~dibujo[y0:y1, x0:x1]
        color[nuevo] = 255
    img = Image.fromarray(color).convert('RGBA')
    img.putalpha(alfa)
    img.thumbnail((LADO_MAXIMO, LADO_MAXIMO), Image.LANCZOS)
    return img


def cargar(ruta: Path) -> np.ndarray:
    return np.array(Image.open(ruta).convert('RGB')).astype(np.uint8)


def listar(fuente: Path, salida: Path) -> None:
    salida.mkdir(parents=True, exist_ok=True)
    modos = json.loads((RAIZ / 'stickers.json').read_text(encoding='utf-8'))['planchas']
    for nombre, plancha in modos.items():
        rgb = cargar(fuente / nombre)
        hoja = Image.fromarray(rgb).convert('RGB')
        dib = ImageDraw.Draw(hoja)
        for i, comp in enumerate(componentes(mascara_de_sticker(rgb, plancha['modo'], plancha.get('blanco')))):
            ys, xs = np.nonzero(comp)
            dib.rectangle([xs.min(), ys.min(), xs.max(), ys.max()], outline=(0, 255, 0), width=2)
            cy, cx = int(np.median(ys)), int(np.median(xs))
            if not comp[cy, cx]:
                cy, cx = int(ys[len(ys) // 2]), int(xs[len(xs) // 2])
            dib.text((xs.min() + 4, ys.min() + 2), f'{i} ({cx},{cy})', fill=(0, 255, 0))
        hoja.save(salida / f'contactos-{Path(nombre).stem}.png')
        print(nombre, 'listo')


def exportar(fuente: Path, destino: Path) -> None:
    conf = json.loads((RAIZ / 'stickers.json').read_text(encoding='utf-8'))
    destino.mkdir(parents=True, exist_ok=True)
    mascaras = {}
    for s in conf['stickers']:
        nombre = s['plancha']
        plancha = conf['planchas'][nombre]
        modo = plancha['modo']
        if nombre not in mascaras:
            rgb = cargar(fuente / nombre)
            mascaras[nombre] = (rgb, mascara_de_sticker(rgb, modo, plancha.get('blanco')))
        rgb, mascara = mascaras[nombre]
        comp = np.zeros_like(mascara)
        for punto in s.get('puntos', [s.get('punto')]):
            comp |= componente_en(mascara, *punto)
        img = recortar(rgb, comp, modo, s.get('troquel', 6))
        img.save(destino / f"{s['id']}.webp", 'WEBP', quality=88, method=6)
        print(f"{s['id']:<24} {img.size}")


if __name__ == '__main__':
    accion, fuente = sys.argv[1], Path(sys.argv[2])
    if accion == 'listar':
        listar(fuente, Path(sys.argv[3]))
    elif accion == 'exportar':
        exportar(fuente, Path(sys.argv[3]) if len(sys.argv) > 3 else Path('public/stickers'))
    else:
        sys.exit(__doc__)
