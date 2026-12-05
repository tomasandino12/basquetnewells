"""Prepara los sobres de la Vitrina: recorta cada foto al contorno del sobre, pasa el fondo a transparencia y los guarda
como public/packs/sobre-<calidad>.webp.

Uso:
  python scripts/packs/preparar.py [public/packs/raw] [public/packs]

Las fotos fuente (public/packs/raw/*.jpg, 896×1200, sobre centrado sobre fondo casi negro) no van a git: sólo el
resultado. Sólo Pillow y numpy, como scripts/stickers/recortar.py: en la máquina no hay sharp ni scipy.

El fondo se separa inundando desde el marco de la imagen todo lo que se parece al color de las esquinas: así la mitad
negra del sobre rojinegro (encerrada por el brillo del borde) no se confunde con el fondo aunque tenga un tono parecido.

La tira termosellada de arriba ocupa la misma fracción en los cinco (salen de la misma plantilla): se mide a mano en
la foto y vive en web/src/vitrina/premiosDeSobre.ts (FRACCION_DE_TIRA). Si cambia el arte, volver a medirla.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

# Nombre del archivo fuente → slug de la app (el rojinegro sigue siendo «club» en la base).
CALIDADES = {
    'bronce': 'bronce',
    'plata': 'plata',
    'oro': 'oro',
    'rojinegro': 'club',
    'leyenda': 'leyenda',
}
# En el dentado de arriba, la mitad negra del rojinegro tiene el mismo tono que el fondo y la inundación se come los
# dientes. Los cinco salen de la misma plantilla (mismo contorno al píxel), así que se le suma la silueta del de oro.
SILUETA_PRESTADA = {'rojinegro': 'oro'}
ANCHO_FINAL = 600  # px: el sobre se ve a ~280 px de ancho; 600 cubre pantallas 2x sin pesar de más.
MARGEN = 2  # px alrededor del contorno, para que el borde suave no quede cortado.
UMBRAL = 9  # diferencia máxima (0–255) con el color del fondo para contar como fondo.


def inundar(pasable: np.ndarray, semilla: np.ndarray) -> np.ndarray:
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


def mascara_del_sobre(rgb: np.ndarray) -> np.ndarray:
    esquinas = np.concatenate([rgb[:30, :30], rgb[:30, -30:], rgb[-30:, :30], rgb[-30:, -30:]]).reshape(-1, 3)
    fondo = esquinas.mean(axis=0)
    parecido = np.abs(rgb.astype(float) - fondo).max(axis=2) <= UMBRAL
    semilla = np.zeros_like(parecido)
    semilla[0, :] = semilla[-1, :] = True
    semilla[:, 0] = semilla[:, -1] = True
    sobre = ~inundar(parecido, semilla)
    # Quedarse sólo con la pieza que toca el centro: un píxel de ruido de la compresión en una esquina no es sobre.
    centro = np.zeros_like(sobre)
    centro[rgb.shape[0] // 2, rgb.shape[1] // 2] = True
    return inundar(sobre, centro)


def preparar(origen: Path, destino: Path, prestada: Path | None = None) -> tuple[int, int, int, int]:
    img = Image.open(origen).convert('RGB')
    rgb = np.asarray(img)
    sobre = mascara_del_sobre(rgb)
    if prestada is not None:
        sobre |= mascara_del_sobre(np.asarray(Image.open(prestada).convert('RGB')))
    # Borde suave: medio píxel de desenfoque sobre la silueta binaria, sin comerse el dentado de la tira.
    alfa = Image.fromarray((sobre * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
    ys, xs = np.where(sobre)
    caja = tuple(int(v) for v in (
        max(xs.min() - MARGEN, 0),
        max(ys.min() - MARGEN, 0),
        min(xs.max() + 1 + MARGEN, rgb.shape[1]),
        min(ys.max() + 1 + MARGEN, rgb.shape[0]),
    ))
    rgba = img.copy()
    rgba.putalpha(alfa)
    rgba = rgba.crop(caja)
    alto = round(rgba.height * ANCHO_FINAL / rgba.width)
    rgba = rgba.resize((ANCHO_FINAL, alto), Image.LANCZOS)
    rgba.save(destino, 'WEBP', quality=86, method=6)
    return caja


def main() -> None:
    fuente = Path(sys.argv[1] if len(sys.argv) > 1 else 'public/packs/raw')
    salida = Path(sys.argv[2] if len(sys.argv) > 2 else 'public/packs')
    for nombre, slug in CALIDADES.items():
        origen = fuente / f'{nombre}.jpg'
        if not origen.exists():
            print(f'falta {origen}')
            continue
        destino = salida / f'sobre-{slug}.webp'
        prestada = fuente / f'{SILUETA_PRESTADA[nombre]}.jpg' if nombre in SILUETA_PRESTADA else None
        caja = preparar(origen, destino, prestada)
        print(f'{destino}  caja={caja}  {destino.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
