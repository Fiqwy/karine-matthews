#!/usr/bin/env python3
"""Smaller copies of the photos, so a phone is not sent a 1600 pixel one.

  python3 tools/images/make_sizes.py          (from the site folder)

Run it after adding or replacing a photo in assets/, and commit what it writes:
  assets/sized/…-480.webp and so on, and render/images.js, the list the templates read.

The originals are never touched. Many of her photos are stored on their side with a note
saying which way is up; the copies have the turn baked in. A photo that is not in the list
(anything she uploads from her dashboard) still works: it is simply shown at its own size.
Needs python3 with Pillow. The site build does not run this and needs nothing.
"""
import json, os
from PIL import Image, ImageOps

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
WIDTHS = {'space': (480, 800, 1200), 'about': (480, 800), 'expo': (480, 800), 'pendulums': (300, 480)}
SIZE_ONLY = ('hero/pendulum-cutout.webp', 'sage/sage-poster.jpg')   # shown small already; just note their shape

listed, before, after = {}, 0, 0
for folder in sorted(WIDTHS):
    for name in sorted(os.listdir(os.path.join(ROOT, 'assets', folder))):
        if name.startswith('.'): continue
        path = os.path.join(ROOT, 'assets', folder, name)
        photo = ImageOps.exif_transpose(Image.open(path)).convert('RGB')
        w, h = photo.size
        widths = [x for x in WIDTHS[folder] if x < w] + [w]
        out = os.path.join(ROOT, 'assets', 'sized', folder); os.makedirs(out, exist_ok=True)
        for x in widths:
            small = photo if x == w else photo.resize((x, round(h * x / w)), Image.LANCZOS)
            small.save(os.path.join(out, f'{os.path.splitext(name)[0]}-{x}.webp'), 'WEBP', quality=88, method=6)
        listed[f'assets/{folder}/{name}'] = [w, h, widths]
for name in SIZE_ONLY:
    listed[f'assets/{name}'] = [*Image.open(os.path.join(ROOT, 'assets', name)).size, []]

with open(os.path.join(ROOT, 'render', 'images.js'), 'w', encoding='utf-8') as f:
    f.write('// WRITTEN BY tools/images/make_sizes.py. Do not edit by hand.\n'
            '// photo: [width, height, the widths there are copies of in assets/sized/]\nexport const IMAGES = {\n')
    f.write(',\n'.join(f"  {json.dumps(k)}: {json.dumps(v)}" for k, v in sorted(listed.items())))
    f.write('\n};\n')
print(len(listed), 'photos listed')
