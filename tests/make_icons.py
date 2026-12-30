"""Draws the app icon: a shaded octahedron made of ASCII characters."""
from PIL import Image, ImageDraw, ImageFont
import os
root = os.path.join(os.path.dirname(__file__), '..')
font_path = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'

def icon(size, pad, path):
    img = Image.new('RGB', (size, size), 'black')
    d = ImageDraw.Draw(img)
    n = 17
    inner = size * (1 - 2 * pad)
    cell = inner / n
    font = ImageFont.truetype(font_path, int(cell * 1.35))
    for j in range(n):
        for i in range(n):
            x, y = (i - n // 2) / (n / 2), (j - n // 2) / (n / 2)
            if abs(x) * 1.15 + abs(y) > 1.0:
                continue
            light = (0.95 if x < 0 else 0.6) if y < 0 else (0.5 if x < 0 else 0.25)
            ch = '-=+*#%@'[min(6, int(light * 7))]
            col = (255, 201, 77) if y < 0 and x < 0 else (255, 255, 255) if y < 0 else (155, 92, 255)
            if abs(x) * 1.15 + abs(y) > 0.86:
                ch = '/' if x * y < 0 else '\\'
            d.text((size * pad + (i + .5) * cell, size * pad + (j + .5) * cell), ch, font=font, fill=col, anchor='mm')
    img.save(path)

os.makedirs(os.path.join(root, 'src/icons'), exist_ok=True)
for s in (192, 512):
    icon(s, 0.06, os.path.join(root, f'src/icons/icon-{s}.png'))
icon(512, 0.18, os.path.join(root, 'src/icons/maskable-512.png'))
