# Create-my-traveler UI, step 1 (Look). Pixel art drawn at 640x360, previews at x2.
import json, sys
from PIL import Image, ImageDraw, ImageFont
import numpy as np

P = 'player/'
W, H = 640, 360
def hx(s): s = s.lstrip('#'); return tuple(int(s[i:i+2], 16) for i in (0, 2, 4)) + (255,)

C = dict(outline='#3B1E14', paper='#F8E2BA', card='#FCEBC8', edge='#EFCF9C', edge2='#E2B47A',
         gold='#E09A3A', gold_dark='#A8641E', gold_light='#F4C46A', red='#B4402A', red_dark='#7E2418',
         red_light='#D0613F', green='#4A5844', green_dark='#2F3A2C', label='#F1D4A2', tray='#F4DCB0',
         tray_edge='#E6C38C', text_main='#3B1E14', text_sec='#7A4224', cream='#FCEBC8',
         dis_bg='#E2D5BC', dis_edge='#CBB998', shadow='#C9A272')
C = {k: hx(v) for k, v in C.items()}

SKINS = ['light', 'light_medium', 'medium', 'tan', 'deep']
SKIN_RGB = ['#F2D3B8', '#E5BC96', '#D6A07A', '#B07850', '#8A5A3C']
STYLES = ['short', 'buzz', 'sidepart', 'long', 'curly', 'locs', 'bun', 'hijab']
HAIRS = ['black', 'darkbrown', 'goldbrown', 'auburn']
HAIR_RGB = [('#2B2220', '#4A3B36'), ('#4E3226', '#6B4A3A'), ('#8A5A2E', '#B07D45'), ('#7A3A26', '#A0553A')]
COATS = ['coral', 'rose', 'lavender']
COAT_RGB = ['#D9845F', '#C27F79', '#9A88B4']

def frame(style, hair, skin, coat, idx=1):
    if style == 'hijab': hair = 'none'
    im = Image.open(f'{P}player_{style}_{hair}_{skin}_{coat}.png').convert('RGBA')
    c, r = idx % 4, idx // 4
    return im.crop((c*32, r*48, c*32+32, r*48+48))

class Cv:
    def __init__(s, w, h, bg=(0, 0, 0, 0)):
        s.im = Image.new('RGBA', (w, h), bg); s.d = ImageDraw.Draw(s.im)
    def r(s, x, y, w, h, col):  # filled rect
        if w > 0 and h > 0: s.d.rectangle([x, y, x+w-1, y+h-1], fill=col)
    def p(s, x, y, col): s.d.point((x, y), fill=col)

# ---------- shapes ----------
def rrect(cv, x, y, w, h, fill, edge=None, rad=2):
    """pixel rounded rect, corners cut by rad steps"""
    for i in range(h):
        cut = 0
        if i < rad: cut = rad - i
        elif i >= h - rad: cut = i - (h - rad) + 1
        cv.r(x+cut, y+i, w-2*cut, 1, edge if (edge and (i == 0 or i == h-1)) else fill)
        if edge and 0 < i < h-1:
            cv.p(x+cut, y+i, edge); cv.p(x+w-1-cut, y+i, edge)
    if edge and rad:
        for k in range(rad):  # diagonal edge pixels
            for (yy, xx) in [(y+k, x+rad-k), (y+h-1-k, x+rad-k)]:
                cv.p(xx-1 if k else xx, yy, edge)
                cv.p(x+w-1-(xx-x)+ (1 if k else 0), yy, edge)

def bevel_box(cv, x, y, w, h, fill, rad=3, hi=None, lo=None, outline=C['outline']):
    rrect(cv, x, y, w, h, outline, None, rad)
    rrect(cv, x+1, y+1, w-2, h-2, fill, None, max(rad-1, 0))
    if hi: cv.r(x+1+rad, y+1, w-2-2*rad, 1, hi)
    if lo: cv.r(x+1+rad, y+h-2, w-2-2*rad, 1, lo)

CLOUD = [  # gold cloud-scroll corner (top-left orientation), 1=gold 2=dark 3=light
"....2222.........",
"...233332........",
"..23111132.2222..",
".2311221132333.2.",
".231211213111132.",
".2312212131221132",
".231122113121213.",
"..23111132312213.",
"...2333322311132.",
"....2222..23332..",
"2.........2222...",
"32...............",
"132..............",
"1132.............",
"21132............",
".2132............",
"..22.............",
]
def stamp(cv, art, x, y, flipx=False, flipy=False, cmap=None):
    cmap = cmap or {'1': C['gold'], '2': C['gold_dark'], '3': C['gold_light'], '4': C['outline']}
    rows = art[::-1] if flipy else art
    for j, row in enumerate(rows):
        row = row[::-1] if flipx else row
        for i, ch in enumerate(row):
            if ch in cmap: cv.p(x+i, y+j, cmap[ch])

# ---------- background stand-in (room, dimmed) ----------
def room_bg():
    cv = Cv(W, H, hx('#2A1C17'))
    # wall planks
    for y in range(0, 250, 22): cv.r(0, y, W, 1, hx('#33231C'))
    cv.r(0, 250, W, 110, hx('#3A2820'))           # floor
    for x in range(0, W, 48): cv.r(x, 250, 1, 110, hx('#2E2019'))
    # window, night sky
    cv.r(452, 30, 150, 120, hx('#5A3B2A')); cv.r(458, 36, 138, 108, hx('#1E2A44'))
    cv.r(526, 36, 2, 108, hx('#5A3B2A')); cv.r(458, 88, 138, 2, hx('#5A3B2A'))
    for sx, sy in [(470, 50), (500, 70), (550, 46), (580, 100), (480, 118), (560, 128)]: cv.p(sx, sy, hx('#F1E8D8'))
    cv.r(560, 52, 8, 8, hx('#F4E2B0'))
    # string lights
    for i in range(30):
        x = 20 + i * 20; y = 22 + int(6 * np.sin(i * 0.9))
        cv.r(x, y, 3, 3, [hx('#E09A3A'), hx('#B4402A'), hx('#F4C46A')][i % 3])
    # lamp + bed + map
    cv.r(40, 150, 40, 30, hx('#E09A3A')); cv.r(56, 180, 6, 60, hx('#5A3B2A'))
    cv.r(0, 210, 230, 60, hx('#6A4E7A')); cv.r(0, 200, 60, 20, hx('#F1E8D8'))
    cv.r(250, 40, 120, 80, hx('#C9A272')); cv.r(256, 46, 108, 68, hx('#E2C690'))
    im = cv.im.convert('RGB')
    dim = Image.new('RGB', (W, H), hx('#180E0A')[:3])
    return Image.blend(im, dim, 0.59).convert('RGBA')

# ---------- panel ----------
PX, PY, PW, PH = 16, 22, 608, 330
def panel(cv):
    # drop shadow
    rrect(cv, PX+3, PY+4, PW, PH, (24, 14, 10, 140), None, 6)
    rrect(cv, PX, PY, PW, PH, C['outline'], None, 6)
    rrect(cv, PX+1, PY+1, PW-2, PH-2, C['gold_dark'], None, 5)
    rrect(cv, PX+2, PY+2, PW-4, PH-4, C['gold'], None, 4)
    rrect(cv, PX+4, PY+4, PW-8, PH-8, C['gold_dark'], None, 3)
    rrect(cv, PX+5, PY+5, PW-10, PH-10, C['paper'], None, 2)
    # paper grain
    rng = np.random.default_rng(3)
    for _ in range(900):
        x = int(rng.integers(PX+8, PX+PW-8)); y = int(rng.integers(PY+8, PY+PH-8))
        cv.p(x, y, C['edge'])
    # inner hairline border
    ix, iy, iw, ih = PX+10, PY+10, PW-20, PH-20
    for x in range(ix+18, ix+iw-18):
        cv.p(x, iy, C['edge2']); cv.p(x, iy+ih-1, C['edge2'])
    for y in range(iy+18, iy+ih-18):
        cv.p(ix, y, C['edge2']); cv.p(ix+iw-1, y, C['edge2'])
    # corner clouds
    for (cx_, cy_, fx, fy) in [(PX+8, PY+8, 0, 0), (PX+PW-8-31, PY+8, 1, 0), (PX+8, PY+PH-8-23, 0, 1), (PX+PW-8-31, PY+PH-8-23, 1, 1)]:
        a = (0, 0) ; b = (14, 6)
        if fx: a, b = (14, 0), (0, 6)
        if fy: a, b = (a[0], 6), (b[0], 0)
        stamp(cv, CLOUD, cx_+a[0], cy_+a[1], fx, fy)
        stamp(cv, CLOUD, cx_+b[0], cy_+b[1], not fx, fy)

PLQ = (186, 6, 268, 30)  # title plaque
def plaque(cv):
    x, y, w, h = PLQ
    # gold end-caps with scroll
    for ex in (x - 10, x + w - 14):
        bevel_box(cv, ex, y + 3, 24, h - 6, C['gold'], 3, C['gold_light'], C['gold_dark'])
        stamp(cv, ["..222..", ".2...2.", "2..3..2", "2.3.2.2", "2..22.2", ".2...2.", "..222.."], ex + 8, y + 8)
    bevel_box(cv, x, y, w, h, C['gold'], 4, C['gold_light'], C['gold_dark'])
    rrect(cv, x+3, y+3, w-6, h-6, C['outline'], None, 2)
    rrect(cv, x+4, y+4, w-8, h-8, C['green'], None, 2)
    cv.r(x+7, y+5, w-14, 1, hx('#5C6B55'))
    cv.r(x+7, y+h-6, w-14, 1, C['green_dark'])

def step_dots(cv, cur=0):
    cx, y = 320, 40
    for i in range(3):
        x = cx - 20 + i * 20
        if i < cur:  col, ring = C['gold_dark'], C['gold_dark']
        elif i == cur: col, ring = C['red'], C['outline']
        else: col, ring = C['paper'], C['edge2']
        rrect(cv, x-4, y, 9, 9, ring, None, 2); rrect(cv, x-3, y+1, 7, 7, col, None, 1)
        if i < 2:
            for k in range(6): cv.p(x+7+k, y+4, C['edge2'])

# portrait frame
PF = (36, 56, 132, 176)
def portrait(cv, spr3):
    x, y, w, h = PF
    bevel_box(cv, x, y, w, h, C['gold'], 3, C['gold_light'], C['gold_dark'])
    rrect(cv, x+3, y+3, w-6, h-6, C['gold_dark'], None, 2)
    rrect(cv, x+4, y+4, w-8, h-8, C['card'], None, 1)
    # faint gate silhouette + clouds + sparkles (like reference)
    g = hx('#F2D9AE'); g2 = hx('#EDD0A0')
    bx, by = x + 22, y + 30
    cv.r(bx, by+6, 88, 3, g2); cv.r(bx+6, by, 76, 6, g)   # roof
    cv.r(bx+30, by-6, 28, 6, g)
    for k in range(6): cv.r(bx+8+k*14, by+9, 4, 38, g)
    cv.r(bx+4, by+47, 80, 3, g2)
    for (cx_, cy_) in [(x+14, y+142), (x+96, y+150)]:
        for dx, dy, ww in [(0, 4, 22), (4, 0, 12), (12, 2, 10)]: cv.r(cx_+dx, cy_+dy, ww, 4, g2)
    sp = ["..1..", "..1..", "11311", "..1..", "..1.."]
    for (sx, sy) in [(x+22, y+22), (x+104, y+40), (x+108, y+100), (x+16, y+96)]:
        stamp(cv, sp, sx, sy, cmap={'1': C['gold'], '3': C['gold_light']})
    # corner fret ornaments
    fret = ["4444.", "4..4.", "4.44.", "4....", "....."]
    for fx, fy, flx, fly in [(x+6, y+6, 0, 0), (x+w-11, y+6, 1, 0), (x+6, y+h-11, 0, 1), (x+w-11, y+h-11, 1, 1)]:
        stamp(cv, fret, fx, fy, flx, fly, cmap={'4': C['gold']})
    # ground shadow + sprite x3 (game: camera zoom 3)
    sx, sy = x + (w - 96)//2, y + 22
    for i, ww in enumerate([44, 60, 66, 60, 44]):
        cv.r(x + w//2 - ww//2, sy + 135 + i, ww, 1, C['shadow'])
    cv.im.alpha_composite(spr3, (sx, sy))
    return (sx, sy)

def small_btn(cv, x, y, icon):
    bevel_box(cv, x, y, 24, 22, C['red'], 3, C['red_light'], C['red_dark'])
    stamp(cv, icon, x + 5, y + 4, cmap={'1': C['cream'], '2': hx('#E9B99A')})
ICON_ROT = ["...1111...", "..1....1..", ".1......1.", "1.......11", "1......111", "1.........",
            ".1......1.", "..1....1..", "...1111...", "...........", ".........."]
ICON_ROT = ["..11111...", ".1.....1..", "1.......1.", "1.....1111", "1......11.", "1.......1.",
            "1.........", ".1.....1..", "..11111..."] + [".........."] * 4
ICON_DICE = ["111111111.", "1.......1.", "1.11..1.1.", "1.11....1.", "1...11..1.", "1...11..1.",
             "1.1...11.1", "1.....11.1", "1.......1.", "111111111."][:10]
ICON_DICE = ["111111111", "1.......1", "1.11..111", "1.11..111", "1.......1", "1...1...1",
             "111.....1", "111..11.1", "1....11.1", "111111111"]

# option rows
RX = 186          # row label x
LW, TX = 90, 282  # label width, tray x
TW = 318          # tray width
ROW_Y = [58, 102, 146, 190]
SLOT = 32

def label_plaque(cv, y):
    bevel_box(cv, RX, y+2, LW, 30, C['label'], 4, hx('#F8E2BA'), C['edge2'], C['gold_dark'])

def tray(cv, y, disabled=False):
    bevel_box(cv, TX, y, TW, 36, C['dis_bg'] if disabled else C['tray'], 4,
              None, None, C['dis_edge'] if disabled else C['tray_edge'])

def slot_xs(n):
    pitch = (TW - 8) / n
    return [int(TX + 4 + pitch * i + (pitch - SLOT) / 2) for i in range(n)]

def slot(cv, x, y, sel=False, disabled=False):
    if sel:
        rrect(cv, x-3, y-3, SLOT+6, SLOT+6, C['outline'], None, 4)
        rrect(cv, x-2, y-2, SLOT+4, SLOT+4, C['gold_light'], None, 3)
        rrect(cv, x-1, y-1, SLOT+2, SLOT+2, C['gold'], None, 3)
        rrect(cv, x+1, y+1, SLOT-2, SLOT-2, C['gold_dark'], None, 2)
        rrect(cv, x+2, y+2, SLOT-4, SLOT-4, C['card'], None, 2)
    else:
        rrect(cv, x, y, SLOT, SLOT, C['dis_edge'] if disabled else C['edge2'], None, 3)
        rrect(cv, x+1, y+1, SLOT-2, SLOT-2, C['dis_bg'] if disabled else C['card'], None, 2)
        cv.r(x+3, y+SLOT-3, SLOT-6, 1, C['dis_edge'] if disabled else C['edge'])

def skin_swatch(cv, x, y, rgb):
    base = hx(rgb); dark = tuple(int(c*0.82) for c in base[:3]) + (255,)
    blush = tuple(min(255, int(c)) for c in (base[0]+10, base[1]-25, base[2]-20)) + (255,)
    rrect(cv, x+6, y+6, 20, 20, C['outline'], None, 4)
    rrect(cv, x+7, y+7, 18, 18, base, None, 3)
    cv.r(x+9, y+23, 14, 1, dark); cv.r(x+23, y+10, 1, 12, dark)
    cv.r(x+9, y+18, 3, 2, blush); cv.r(x+20, y+18, 3, 2, blush)
    cv.r(x+10, y+9, 4, 1, (255, 255, 255, 90))

HAIR_ICON = [
"......444444......",
"....4411111144....",
"...411133311114...",
"..41113311111114..",
".4111331111111114.",
".4111311111111114.",
"411111111111111114",
"411111111111111214",
"411122111111122114",
"411122111111122114",
"41122.4......41224",
"4112..........4214",
".442..........244.",
"..4............4..",
]
def hair_swatch(cv, x, y, base, light, disabled=False):
    b, l = hx(base), hx(light)
    if disabled:
        b = hx('#B9AC95'); l = hx('#CFC3AC')
    d = tuple(int(c*0.7) for c in b[:3]) + (255,)
    stamp(cv, HAIR_ICON, x+7, y+9, cmap={'1': b, '3': l, '2': d, '4': C['dis_edge'] if disabled else C['outline']})

JACKET = [
".....4444..4444.....",
"....411334433114....",
"...41111343311114...",
"..4111113443111114..",
".411111143.411111114",
"41111111435411111114",
"41211111435411111214",
"41211111435411111214",
"41211111435411111214",
"41211111435411111214",
"44211111435411111244",
".4411111435411111444",
"...41111435411114...",
"...41111435411114...",
"...42222435422224...",
"...44444444444444...",
]
def jacket_icon(cv, x, y, rgb):
    b = hx(rgb); d = tuple(int(c*0.75) for c in b[:3]) + (255,)
    l = tuple(min(255,int(c*1.15)) for c in b[:3])+(255,)
    stamp(cv, JACKET, x+6, y+8, cmap={'1': b, '2': d, '3': l, '5': C['cream'], '4': C['outline']})

def head_thumb(cv, x, y, spr):
    h = spr.crop((4, 1, 28, 25))   # 24x24
    cv.im.alpha_composite(h, (x+4, y+5))

def torso_thumb(cv, x, y, spr):
    t = spr.crop((4, 25, 28, 39))  # 24x14
    cv.im.alpha_composite(t, (x+4, y+9))

def divider(cv, y, x0, x1):
    cx = (x0 + x1)//2
    for x in range(x0, x1):
        if abs(x - cx) > 6 and (x % 3 == 0): cv.p(x, y, C['gold'])
    stamp(cv, ["..1..", ".121.", "12321", ".121.", "..1.."], cx-2, y-2,
          cmap={'1': C['gold_dark'], '2': C['gold'], '3': C['gold_light']})
    for e in (x0-2, x1+1): cv.r(e, y-1, 2, 3, C['gold'])

NEXT = (494, 300, 110, 30)
def big_btn(cv, rect, kind='red'):
    x, y, w, h = rect
    if kind == 'red':
        bevel_box(cv, x, y, w, h, C['red'], 5, C['red_light'], C['red_dark'])
        rrect(cv, x+3, y+3, w-6, h-6, C['gold'], None, 3)
        rrect(cv, x+4, y+4, w-8, h-8, C['red'], None, 2)
        cv.r(x+7, y+5, w-14, 1, C['red_light'])
    else:
        bevel_box(cv, x, y, w, h, C['card'], 5, None, C['edge'], C['gold_dark'])

# ---------- text (stand-in font, drawn on the x2 image) ----------
FONT = '/usr/share/fonts/opentype/unifont/unifont.otf'
def text2(img2, s, x, y, px, col, anchor='la'):
    f = ImageFont.truetype(FONT, px*2 if px >= 16 else 24 if px == 12 else 20)
    d = ImageDraw.Draw(img2); d.fontmode = '1'
    d.text((x*2, y*2), s, font=f, fill=col, anchor=anchor)

# ---------- compose step 1 ----------
def build(state, coat_mode='crop', out='preview.png'):
    st, hr, sk, ct = state['style'], state['hair'], state['skin'], state['coat']
    bg = room_bg(); cv = Cv(W, H); cv.im = bg; cv.d = ImageDraw.Draw(cv.im)
    panel(cv); plaque(cv); step_dots(cv, 0)
    spr = frame(st, hr, sk, ct, 1)
    spr3 = spr.resize((96, 144), Image.NEAREST)
    portrait(cv, spr3)
    # small buttons under portrait
    bx = PF[0] + PF[2]//2
    small_btn(cv, bx - 28, 244, ICON_ROT); small_btn(cv, bx + 4, 244, ICON_DICE)
    # rows
    hijab = st == 'hijab'
    rows = []
    for ri, y in enumerate(ROW_Y):
        label_plaque(cv, y)
        dis = (ri == 2 and hijab)
        tray(cv, y + 2 - 2, dis)
        sy = y + 2
        if ri == 0:
            xs = slot_xs(5)
            for i, x in enumerate(xs): slot(cv, x, sy, SKINS[i] == sk); skin_swatch(cv, x, sy, SKIN_RGB[i])
        elif ri == 1:
            xs = slot_xs(8)
            for i, x in enumerate(xs):
                slot(cv, x, sy, STYLES[i] == st)
                head_thumb(cv, x, sy, frame(STYLES[i], hr, sk, ct, 1))
        elif ri == 2:
            xs = slot_xs(4)
            for i, x in enumerate(xs):
                if dis: continue
                slot(cv, x, sy, HAIRS[i] == hr)
                hair_swatch(cv, x, sy, *HAIR_RGB[i])
        else:
            xs = slot_xs(3)
            for i, x in enumerate(xs):
                slot(cv, x, sy, COATS[i] == ct)
                if coat_mode == 'crop': torso_thumb(cv, x, sy, frame(st, hr, sk, COATS[i], 1))
                else: jacket_icon(cv, x, sy, COAT_RGB[i])
        rows.append(xs)
    divider(cv, 240, RX + 20, TX + TW - 20)
    big_btn(cv, NEXT, 'red')
    # Next arrow icon
    stamp(cv, ["1...", "11..", "111.", "1111", "111.", "11..", "1..."], NEXT[0] + 84, NEXT[1] + 11,
          cmap={'1': C['cream']})
    img = cv.im
    img2 = img.resize((W*2, H*2), Image.NEAREST)
    # ---- text overlay (stand-in for Fusion Pixel) ----
    text2(img2, 'Create my traveler', 320, 21, 24, C['cream'], 'mm')
    for ri, (y, t) in enumerate(zip(ROW_Y, ['Skin tone', 'Hairstyle', 'Hair color', 'Jacket'])):
        text2(img2, t, RX + LW//2, y + 17, 12, C['text_main'] if not (ri == 2 and hijab) else C['text_main'], 'mm')
    if hijab:
        text2(img2, 'Covered by the hijab', TX + TW//2, ROW_Y[2] + 18, 12, C['text_sec'], 'mm')
    text2(img2, 'Your look is just for fun.', (RX + TX + TW)//2, 258, 12, C['text_sec'], 'mm')
    text2(img2, 'It never changes your story.', (RX + TX + TW)//2, 272, 12, C['text_sec'], 'mm')
    text2(img2, 'Next', NEXT[0] + 42, NEXT[1] + 15, 12, C['cream'], 'mm')
    img2.save(out)
    img.save(out.replace('.png', '_1x.png'))
    return rows

if __name__ == '__main__':
    build(dict(style='short', hair='darkbrown', skin='medium', coat='coral'), 'icon', 'out/step1_default_x2.png')
    build(dict(style='hijab', hair='darkbrown', skin='tan', coat='lavender'), 'icon', 'out/step1_hijab_x2.png')
