#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate TehranYab launcher icons + splash logo + adaptive icon layers.
Draws a stylized metro 'T' route glyph with a route polyline, on the app's
dark navy background (#0B1220), teal/cyan route colors matching the web app."""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'android/app/src/main/res')
OUT_DL = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'download')
os.makedirs(OUT_DL, exist_ok=True)

BG = (11, 18, 32, 255)        # #0B1220 app dark navy
TEAL = (55, 201, 240, 255)   # metro cyan #37C9F0
GOLD = (242, 184, 55, 255)   # bus gold #F2B837
WHITE = (232, 238, 252, 255) # #E8EEFC

def draw_icon(size):
    """foreground layer: rounded square bg + metro line + bus line + T marker"""
    fg = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(fg)
    s = size
    # background rounded square (with margin for adaptive-mask bleed)
    m = int(s * 0.06)
    d.rounded_rectangle([m, m, s - m, s - m], radius=int(s * 0.22), fill=BG)
    # metro line: horizontal cyan polyline with station dots
    y1 = int(s * 0.36)
    d.line([(int(s*0.18), y1), (int(s*0.82), y1)], fill=TEAL, width=max(2, int(s*0.045)))
    # bus line: diagonal gold
    d.line([(int(s*0.26), int(s*0.78)), (int(s*0.74), int(s*0.52))], fill=GOLD,
           width=max(2, int(s*0.035)))
    # station dots on metro line
    for fx in (0.18, 0.36, 0.54, 0.72):
        x = int(s * fx)
        r = max(1, int(s * 0.028))
        d.ellipse([x - r, y1 - r, x + r, y1 + r], fill=WHITE)
    # transfer hub: bigger dot where lines cross ≈ (0.55, 0.585)
    hx, hy = int(s * 0.55), int(s * 0.585)
    r2 = max(2, int(s * 0.055))
    d.ellipse([hx - r2, hy - r2, hx + r2, hy + r2], outline=TEAL, width=max(2, int(s*0.016)), fill=BG)
    d.ellipse([hx - r2//1, hy - r2//1, hx + r2, hy + r2], fill=GOLD)
    return fg

def make_mipmaps():
    for d, size in [('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)]:
        p = os.path.join(RES, f'mipmap-{d}')
        os.makedirs(p, exist_ok=True)
        draw_icon(size).save(os.path.join(p, 'ic_launcher.png'))
        # round variant (same art, circular-safe crop)
        im = draw_icon(size)
        im.save(os.path.join(p, 'ic_launcher_round.png'))
    print('mipmaps written')

def make_splash_logo():
    """big centered logo for the splash layout (drawable-nodpi)"""
    size = 512
    im = draw_icon(size)
    p = os.path.join(RES, 'drawable-nodpi')
    os.makedirs(p, exist_ok=True)
    im = im.resize((360, 360), Image.LANCZOS)
    im.save(os.path.join(p, 'splash_logo.png'))
    print('splash logo written')

def make_adaptive():
    """adaptive icon: bg layer solid navy + fg glyph"""
    for layer, fill in [('mipmap-anydpi-v26', None)]:
        pass
    # foreground/background drawables
    fgdir = os.path.join(RES, 'drawable')
    os.makedirs(fgdir, exist_ok=True)
    # bg: solid color drawable via xml
    with open(os.path.join(RES, 'drawable', 'ic_bg.xml'), 'w') as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n'
                '<shape xmlns:android="http://schemas.android.com/apk/res/android">\n'
                '  <solid android:color="#0B1220"/>\n'
                '</shape>\n')
    # fg: reuse the 432px glyph as a bitmap drawable (safe margin kept)
    draw_icon(432).save(os.path.join(RES, 'drawable', 'ic_fg.png'))
    # adaptive icon xml (api 26+)
    d = os.path.join(RES, 'mipmap-anydpi-v26')
    os.makedirs(d, exist_ok=True)
    for name in ('ic_launcher.xml', 'ic_launcher_round.xml'):
        with open(os.path.join(d, name), 'w') as f:
            f.write('<?xml version="1.0" encoding="utf-8"?>\n'
                    '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
                    '  <background android:drawable="@drawable/ic_bg"/>\n'
                    '  <foreground android:drawable="@drawable/ic_fg"/>\n'
                    '</adaptive-icon>\n')
    print('adaptive icon layers written')

def make_splash_layout():
    """splash theme + layer-list drawable used by styles.xml"""
    p = os.path.join(RES, 'drawable')
    os.makedirs(p, exist_ok=True)
    with open(os.path.join(p, 'splash_bg.xml'), 'w') as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n'
                '<layer-list xmlns:android="http://schemas.android.com/apk/res/android">\n'
                '  <item><color android:color="#0B1220"/></item>\n'
                '  <item android:gravity="center">\n'
                '    <bitmap android:src="@drawable/splash_logo" android:gravity="center"/>\n'
                '  </item>\n'
                '</layer-list>\n')
    print('splash layer-list written')

if __name__ == '__main__':
    make_mipmaps()
    make_splash_logo()
    make_adaptive()
    make_splash_layout()
    print('ALL ICON/ASSETS DONE')
