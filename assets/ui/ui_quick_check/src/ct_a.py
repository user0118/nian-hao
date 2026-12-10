# Create-my-traveler, plan A (one screen), traced from B's reference at scale 0.383 onto 640x360.
from PIL import Image, ImageDraw, ImageFont
import numpy as np
from ct import frame, room_bg, stamp, HAIR_ICON, JACKET, SKINS, SKIN_RGB, STYLES, HAIRS, HAIR_RGB, COATS, COAT_RGB

W, H = 640, 360
SC = 2   # output scale for previews (2 = x2 png, 3 = 1080p)
def hx(s): s = s.lstrip('#'); return tuple(int(s[i:i+2], 16) for i in (0, 2, 4)) + (255,)
K = {k: hx(v) for k, v in dict(
    outline='#2A140C', panel='#FCE3BC', panel_sh='#F7D6AC', grain='#F3CFA0',
    gold='#E0A15A', gold_dk='#B8742E', gold_lt='#F6C98A', cloud_fill='#FDEBCB',
    label='#FADBB2', label_hi='#FDE9CC', label_edge='#D7A273', label_dk='#A86A44',
    tray='#F6D2A8', tray_edge='#DDB083', tray_dk='#B98456', cell='#F9DCB4', cell_div='#E8BE92',
    sel_out='#5E2E10', sel='#F6BE3A', sel_lt='#FFE28E', sel_dk='#C98A1C',
    plq='#545747', plq_lt='#666B59', plq_dk='#3C4034',
    red='#B0442E', red_lt='#C95C40', red_dk='#7A2818',
    text='#4A2414', text2='#7A4224', cream='#FCEBC8', tri='#5A2E1C',
    dis='#E6D7BE', dis_edge='#CDBB9C', shadow='#CFA37A', portrait='#F8DDB6', gate='#F2CFA4', gate2='#EEC797',
    book='#9E2F22', book_dk='#6E1C12', book_gold='#E9B04A').items()}

class Cv:
    def __init__(s, im): s.im = im; s.d = ImageDraw.Draw(im)
    def r(s, x, y, w, h, c):
        if w > 0 and h > 0: s.d.rectangle([x, y, x+w-1, y+h-1], fill=c)
    def p(s, x, y, c): s.d.point((x, y), fill=c)

def chamfer(cv, x, y, w, h, c, k=2):
    """rect with pixel-stepped corners cut k px"""
    for i in range(h):
        cut = max(k - i, i - (h - 1 - k), 0)
        cv.r(x+cut, y+i, w-2*cut, 1, c)

def box(cv, x, y, w, h, fill, edge, dark=None, k=3, hi=None, lo=None):
    """2px dark outline, 2px edge, fill with 2px top highlight / bottom shade (reference pills)"""
    if dark:
        chamfer(cv, x, y, w, h, dark, k+1); chamfer(cv, x+2, y+2, w-4, h-4, edge, k)
        chamfer(cv, x+4, y+4, w-8, h-8, fill, max(k-1, 0))
        if hi: cv.r(x+4+k, y+4, w-8-2*k, 2, hi)
        if lo: cv.r(x+4+k, y+h-6, w-8-2*k, 2, lo)
    else:
        chamfer(cv, x, y, w, h, edge, k); chamfer(cv, x+1, y+1, w-2, h-2, fill, max(k-1, 0))
        if hi: cv.r(x+1+k, y+1, w-2-2*k, 1, hi)

def half(fn, w, h):
    """draw fn on a (w/2,h/2) canvas, return it upscaled x2 so ornaments use 2px pixels"""
    im = Image.new('RGBA', (w//2, h//2), (0, 0, 0, 0)); fn(Cv(im))
    return im.resize((w//2*2, h//2*2), Image.NEAREST)
def big(cv, art, x, y, cmap, flipx=False, flipy=False):
    rows = art[::-1] if flipy else art
    for j, row in enumerate(rows):
        row = row[::-1] if flipx else row
        for i, ch in enumerate(row):
            if ch in cmap: cv.r(x+2*i, y+2*j, 2, 2, cmap[ch])

# ---------- line-art cloud (gold outline, pale fill, inner curl) ----------
def cloud_mask(w, h, blobs):
    yy, xx = np.mgrid[0:h, 0:w]; m = np.zeros((h, w), bool)
    for (cx, cy, r) in blobs: m |= (xx-cx)**2 + (yy-cy)**2 <= r*r
    return m
def draw_cloud(cv, ox, oy, blobs, w, h, curls, flipx=False, flipy=False):
    m = cloud_mask(w, h, blobs)
    if flipx: m = m[:, ::-1]
    if flipy: m = m[::-1, :]
    def inner(mm): return mm & np.roll(mm, 1, 0) & np.roll(mm, -1, 0) & np.roll(mm, 1, 1) & np.roll(mm, -1, 1)
    m1 = inner(m); m2 = inner(m1)
    for y in range(h):
        for x in range(w):
            if m[y, x] and not m1[y, x]: cv.p(ox+x, oy+y, K['gold_dk'])
            elif m1[y, x] and not m2[y, x]: cv.p(ox+x, oy+y, K['gold'])
            elif m2[y, x]: cv.p(ox+x, oy+y, K['cloud_fill'])
    for (cx, cy, r) in curls:
        if flipx: cx = w-1-cx
        if flipy: cy = h-1-cy
        sgn = -1 if flipx else 1
        for a in np.linspace(0.0, 2*np.pi*1.15, 90):
            rr = r * (0.25 + 0.75 * a / (2*np.pi*1.15))
            px_ = ox+int(round(cx+sgn*rr*np.cos(a))); py_ = oy+int(round(cy+rr*np.sin(a)))
            cv.p(px_, py_, K['gold_dk'])
            cv.p(px_, py_+1, K['gold'])
def draw_cloud1(cv, ox, oy, blobs, w, h, curls, flipx=False, flipy=False):
    m = cloud_mask(w, h, blobs)
    if flipx: m = m[:, ::-1]
    if flipy: m = m[::-1, :]
    m1 = m & np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1)
    for y in range(h):
        for x in range(w):
            if m[y, x] and not m1[y, x]: cv.p(ox+x, oy+y, K['gold_dk'])
            elif m1[y, x]: cv.p(ox+x, oy+y, K['cloud_fill'])
    for (cx, cy, r) in curls:
        if flipx: cx = w-1-cx
        if flipy: cy = h-1-cy
        sg = -1 if flipx else 1
        for a in np.linspace(0.0, 2*np.pi*1.1, 60):
            rr = r * (0.2 + 0.8 * a / (2*np.pi*1.1))
            cv.p(ox+int(round(cx+sg*rr*np.cos(a))), oy+int(round(cy+rr*np.sin(a))), K['gold'])
        cv.p(ox+cx, oy+cy, K['gold_dk'])
CORNER = dict(w=56, h=40, blobs=[(12, 14, 11), (30, 11, 10), (45, 17, 9), (22, 27, 10)],
              curls=[(12, 14, 8), (30, 11, 7), (45, 17, 6), (22, 27, 6)])
SMALL = dict(w=44, h=26, blobs=[(10, 15, 9), (23, 10, 9), (34, 15, 8)], curls=[(10, 15, 6), (23, 10, 6), (34, 15, 5)])
def cloud2(cv, x, y, c, fx=False, fy=False):
    def f(hc):
        bl = [(a//2, b//2, max(2, r//2)) for a, b, r in c['blobs']]
        cu = [(a//2, b//2, max(2, r//2)) for a, b, r in c['curls']]
        draw_cloud1(hc, 0, 0, bl, c['w']//2, c['h']//2, cu, fx, fy)
    cv.im.alpha_composite(half(f, c['w'], c['h']), (x, y))
def corner_cloud(cv, x, y, fx=False, fy=False, c=None):
    cloud2(cv, x, y, c or CORNER, fx, fy)

# ---------- traced ornaments (from B's reference, 2px grid) ----------
from trace import trace, BOXES
from PIL import ImageOps
_TR = {k: trace(BOXES[k]) for k in ('tl', 'bl', 'next')}
def recolor(im, col):
    a = np.array(im); m = a[..., 3] > 0; a[m] = col; return Image.fromarray(a, 'RGBA')
_a = np.array(_TR['tl'][0]); _a[32:, 8:] = 0; _TR['tl'] = (Image.fromarray(_a, 'RGBA'), _TR['tl'][1])
ORN = {
    'tl': (_TR['tl'][0], (32, 38)),
    'bl': (_TR['bl'][0], (32, 294)),
}
ORN['tr'] = (ImageOps.mirror(ORN['tl'][0]), (606 - ORN['tl'][0].width, 38))
ORN['br'] = (ImageOps.mirror(ORN['bl'][0]), (606 - ORN['bl'][0].width, 294))
ORN['next'] = (_TR['next'][0], _TR['next'][1])
PALE_CLOUD = recolor(_TR['next'][0], (236, 199, 151, 255))

# ---------- panel ----------
PX, PY, PW, PH = 23, 31, 593, 310
def panel(cv):
    chamfer(cv, PX+3, PY+4, PW, PH, (22, 12, 8, 150), 6)  # drop shadow
    chamfer(cv, PX, PY, PW, PH, K['outline'], 6)
    chamfer(cv, PX+2, PY+2, PW-4, PH-4, K['gold_dk'], 5)
    chamfer(cv, PX+3, PY+3, PW-6, PH-6, K['gold_lt'], 5)
    chamfer(cv, PX+5, PY+5, PW-10, PH-10, K['panel'], 4)
    # warm vignette + grain
    a = np.array(cv.im)
    rng = np.random.default_rng(7)
    for _ in range(1400):
        x = int(rng.integers(PX+5, PX+PW-5)); y = int(rng.integers(PY+5, PY+PH-5))
        if tuple(a[y, x]) == K['panel']: cv.p(x, y, K['grain'] if rng.random() < .5 else K['panel_sh'])
    for _ in range(26):
        bx = int(rng.integers(PX+20, PX+PW-40)); by = int(rng.integers(PY+20, PY+PH-30))
        for _k in range(18):
            dx, dy = int(rng.integers(0, 24))//2*2, int(rng.integers(0, 14))//2*2
            cv.r(bx+dx, by+dy, 2, 2, K['panel_sh'])
    # inner gold hairline (inset 7)
    G = (217, 140, 52, 255)   # same gold as the traced lines
    cv.r(60, 38, 520, 2, G)             # top    (tl stub starts at x 54)
    cv.r(70, 330, 496, 2, G)            # bottom (bl stub ends near x 78)
    cv.r(32, 50, 2, 252, G)             # left
    cv.r(604, 50, 2, 252, G)            # right
    for k in ('tl', 'tr', 'bl', 'br'):
        im, pos = ORN[k]; cv.im.alpha_composite(im, pos)

# ---------- title plaque ----------
PLQ = (149, 11, 342, 44)
def medallion(cv, cx, cy):
    def f(h):
        yy, xx = np.mgrid[0:12, 0:12]; d = (xx-5.5)**2 + (yy-5.5)**2
        for y in range(12):
            for x in range(12):
                if d[y, x] <= 36:
                    c = K['outline'] if d[y, x] > 25 else (K['gold_lt'] if x+y < 9 else K['gold_dk'] if x+y > 14 else K['gold'])
                    h.p(x, y, c)
        for a in np.linspace(0.0, 2*np.pi*1.25, 50):
            rr = 0.6 + 3.2 * a / (2*np.pi*1.25)
            h.p(int(round(5.5+rr*np.cos(a))), int(round(5.5+rr*np.sin(a))), K['outline'])
    cv.im.alpha_composite(half(f, 24, 24), (cx-12, cy-12))
def plaque(cv):
    x, y, w, h = PLQ
    chamfer(cv, x+2, y+3, w, h, (22, 12, 8, 150), 7)
    chamfer(cv, x, y, w, h, K['outline'], 7)
    chamfer(cv, x+1, y+1, w-2, h-2, K['gold_dk'], 6)
    chamfer(cv, x+2, y+2, w-4, h-4, K['gold'], 6)
    chamfer(cv, x+4, y+4, w-8, h-8, K['gold_dk'], 5)
    chamfer(cv, x+5, y+5, w-10, h-10, K['plq'], 4)
    cv.r(x+12, y+5, w-24, 2, K['plq_lt']); cv.r(x+12, y+h-7, w-24, 2, K['plq_dk'])
    medallion(cv, x+4, y+h//2); medallion(cv, x+w-5, y+h//2)

# ---------- portrait ----------
PF = (59, 74, 151, 182)
FRET = ["11111.", "1....1", "1.11.1", "1.1..1", "1.1111", "1....."]
def portrait(cv, spr):
    x, y, w, h = PF
    box(cv, x, y, w, h, K['portrait'], K['gold'], K['gold_dk'], 3)
    chamfer(cv, x+6, y+6, w-12, h-12, K['gold_lt'], 2); chamfer(cv, x+7, y+7, w-14, h-14, K['portrait'], 2)
    # faint palace silhouette with arch
    g, g2 = K['gate'], K['gate2']; gx, gy = x+18, y+34
    cv.r(gx+38, gy-10, 40, 4, g); cv.r(gx+50, gy-14, 16, 4, g)
    cv.r(gx+6, gy-4, 104, 4, g2); cv.r(gx, gy, 116, 3, g)
    for k in range(9): cv.r(gx+6+k*13, gy+3, 3, 40, g)
    cv.r(gx, gy+43, 116, 2, g2)
    # sparkles
    sp = ["..1..", "..1..", "11211", "..1..", "..1.."]
    for sx, sy in [(x+20, y+24), (x+112, y+22), (x+120, y+78), (x+16, y+110), (x+112, y+124)]:
        big(cv, sp, sx, sy, {'1': K['gold'], '2': K['gold_lt']})
    # small clouds at the bottom corners
    cv.im.alpha_composite(PALE_CLOUD, (x+6, y+h-40))
    cv.im.alpha_composite(ImageOps.mirror(PALE_CLOUD), (x+w-56, y+h-46))
    # fret corners
    for fx, fy, a, b in [(x+8, y+8, 0, 0), (x+w-20, y+8, 1, 0), (x+8, y+h-20, 0, 1), (x+w-20, y+h-20, 1, 1)]:
        big(cv, FRET, fx, fy, {'1': K['gold']}, a, b)
    # shadow + sprite x3
    sx, sy = x + (w-96)//2, y + 20
    for i, ww in enumerate([40, 58, 66, 66, 58, 40]):
        cv.r(x + w//2 - ww//2, sy+133+i, ww, 1, K['shadow'])
    cv.im.alpha_composite(spr.resize((96, 144), Image.NEAREST), (sx, sy))

# ---------- option rows ----------
LX, LW, LH = 239, 102, 33
TX, TW, TH = 346, 238, 34
ROWS_Y = [73, 118, 163, 207]
def label(cv, y):
    box(cv, LX, y, LW, LH, K['label'], K['label_edge'], K['label_dk'], 4, K['label_hi'], K['panel_sh'])

def tray(cv, y, n, disabled=False):
    fill = K['dis'] if disabled else K['tray']
    box(cv, TX, y, TW, TH, fill, K['dis_edge'] if disabled else K['tray_edge'],
        K['dis_edge'] if disabled else K['tray_dk'], 4)
    cells = []
    inner = TW - 8; pitch = inner / n
    for i in range(n):
        cx0 = TX + 4 + int(round(i * pitch)); cx1 = TX + 4 + int(round((i+1) * pitch))
        if not disabled:
            chamfer(cv, cx0+1, y+4, cx1-cx0-2, TH-8, K['cell'], 2)
            cv.r(cx0+3, y+TH-7, cx1-cx0-6, 2, K['tray'])
            if i: cv.r(cx0, y+5, 2, TH-10, K['cell_div'])
        cells.append((cx0 + cx1) // 2)
    return cells

def selected(cv, cx, y, wsel):
    x = cx - wsel//2; yy = y - 2; hh = TH + 4
    chamfer(cv, x, yy, wsel, hh, K['sel_out'], 6)
    chamfer(cv, x+2, yy+2, wsel-4, hh-4, K['sel'], 5)
    cv.r(x+7, yy+2, wsel-14, 2, K['sel_lt']); cv.r(x+2, yy+7, 2, hh-14, K['sel_lt'])
    cv.r(x+7, yy+hh-4, wsel-14, 2, K['sel_dk']); cv.r(x+wsel-4, yy+7, 2, hh-14, K['sel_dk'])
    chamfer(cv, x+5, yy+5, wsel-10, hh-10, K['sel_out'], 3)
    chamfer(cv, x+6, yy+6, wsel-12, hh-12, K['cell'], 2)

SKIN_ART = ["..oooooooo..", ".obhhbbbbbo.", "obhhbbbbbbdo", "obhbbbbbbbdo", "obbbbbbbbbdo", "obbbbbbbbbdo",
            "obpbbbbbbpdo", "obbbbbbbbbdo", "obbbbbbbbddo", ".obbbbbbdddo", "..oddddddoo.", "...oooooo..."]
HAIR_ART = ["....ooooo....", "..oolllbboo..", ".ollllbbbbbo.", ".ollbbbbbbdo.", "olbbbbbbbbbdo", "olbbbbbbbbbdo",
            "obbbbbbbbbbdo", "obbbdbbdbbbdo", "obbdobbobdbdo", "obdo.odo.odo.", ".oo...o...oo."]
JACK_ART = ["....ooo.ooo....", "..oollowolloo..", ".obbllowollbbo.", "obbbbbowobbbbbo", "obdbbbowobbbdbo", "obdobbowobbodbo",
            "obdobbowobbodbo", "obdobbowobbodbo", "occobbowobbocco", "...obdowodbo...", "...ooooooooo..."]
def shade(c, f): return tuple(max(0, min(255, int(v*f))) for v in c[:3]) + (255,)
def skin_icon(cv, cx, y, rgb):
    b = hx(rgb)
    big(cv, SKIN_ART, cx-12, y+5, {'o': K['outline'], 'b': b, 'd': shade(b, .84), 'h': shade(b, 1.12),
        'p': tuple(int(b[i]*0.65 + hx('#EE9A8C')[i]*0.35) for i in range(3)) + (255,)})
def head_icon(cv, cx, y, spr):
    cv.im.alpha_composite(spr.crop((4, 1, 28, 25)), (cx-12, y+5))
def hair_icon(cv, cx, y, base, lt):
    b = hx(base)
    big(cv, HAIR_ART, cx-13, y+6, {'o': K['outline'], 'b': b, 'l': hx(lt), 'd': shade(b, .7)})
def jacket_icon(cv, cx, y, rgb):
    b = hx(rgb)
    big(cv, JACK_ART, cx-15, y+6, {'o': K['outline'], 'b': b, 'l': shade(b, 1.15), 'd': shade(b, .78), 'w': K['cream'], 'c': K['cream']})

def divider(cv, y=253, x0=233, x1=573):
    cx = (x0 + x1)//2 + 18
    cv.r(x0, y, cx-6-x0, 1, K['gold']); cv.r(cx+5, y, x1-cx-5, 1, K['gold'])
    big(cv, [".1.", "121", ".1."], cx-3, y-2, {'1': K['gold'], '2': K['gold_lt']})
    for e in (x0-4, x1+1): cv.r(e, y-1, 3, 3, K['gold'])

# ---------- dropdowns ----------
DD = [(55, 265, 158, 28, 'passport'), (232, 265, 171, 28, 'chinese'), (422, 265, 165, 28, 'diet')]
ICONS = {
 'passport': (["oooooooo", "odbbbbbo", "odbgggbo", "odbgbgbo", "odbgggbo", "odbbbbbo", "odbbbbbo", "odbbbbbo", "oooooooo"],
              {'o': K['outline'], 'd': K['book_dk'], 'b': K['book'], 'g': K['book_gold'], 'L': hx('#FBD98A')}),
 'chinese': ([".ooooooooo.", "owwwwwwwwwo", "owowwowwowo", "owwwwwwwwwo", ".oowoooooo.", "..owo......", "..oo......."],
             {'o': K['outline'], 'w': K['cream']}),
 'diet': (["o.o.o..o.", "o.o.o.olo", "o.o.o.olo", "ooooo.obo", ".obo...o.", "..o....o.", "..o....o.", "..o....o.", "..o....o."],
          {'o': hx('#5A2E1C'), 'l': hx('#C98A5A'), 'b': hx('#9E643A')}),
}
def dropdown(cv, x, y, w, h, kind, opened=False):
    box(cv, x, y, w, h, K['label'], K['label_edge'], K['label_dk'], 5, K['label_hi'], K['panel_sh'])
    art, cmap = ICONS[kind]
    iw = 2*max(len(r) for r in art); ih = 2*len(art)
    big(cv, art, x + 10 + (22 - iw)//2, y + (h - ih)//2, cmap)
    tri = ["11111", ".111.", "..1.."] if not opened else ["..1..", ".111.", "11111"]
    big(cv, tri, x+w-22, y+11, {'1': K['tri']})

NEXT = (473, 301, 113, 31)
def next_btn(cv):
    x, y, w, h = NEXT
    chamfer(cv, x+2, y+3, w, h, (60, 30, 16, 120), 6)
    chamfer(cv, x, y, w, h, K['outline'], 7)
    chamfer(cv, x+2, y+2, w-4, h-4, K['gold'], 6)
    cv.r(x+8, y+2, w-16, 1, K['sel_lt'])
    chamfer(cv, x+4, y+4, w-8, h-8, K['red_dk'], 4)
    chamfer(cv, x+5, y+5, w-10, h-10, K['red'], 3)
    cv.r(x+8, y+5, w-16, 2, K['red_lt']); cv.r(x+8, y+h-7, w-16, 2, K['red_dk'])
    cv.im.alpha_composite(ORN['next'][0], (x-52, y+1))

# ---------- text overlay (stand-in for Fusion Pixel) ----------
FONT = '/usr/share/fonts/opentype/unifont/unifont.otf'
def T(img2, s, x, y, px, col, anchor='lm', bold=False):
    """y = vertical centre of the capital letters (cap top to baseline), not the font line box"""
    f = ImageFont.truetype(FONT, px * SC)
    d = ImageDraw.Draw(img2); d.fontmode = '1'
    l, _t, r, _b = d.textbbox((0, 0), s, font=f, anchor='ls')
    _l, t, _r, b = d.textbbox((0, 0), 'H', font=f, anchor='ls')   # cap height: top of caps to baseline
    X = x*SC - (0 if anchor[0] == 'l' else (r - l)//2 + l)
    Y = round(y*SC - (t + b)/2)
    for dx in ((0, SC) if bold and px == 24 else (0,)):   # only the title is bold (B 12-07)
        d.text((X + dx, Y), s, font=f, fill=col, anchor='ls')

def build(state, out, open_menu=None, toast=False, extra=None, extra_text=None):
    st, hr, sk, ct, = state['style'], state['hair'], state['skin'], state['coat']
    cv = Cv(room_bg())
    panel(cv); plaque(cv)
    portrait(cv, frame(st, hr, sk, ct, 1))
    hij = st == 'hijab'
    for ri, y in enumerate(ROWS_Y):
        label(cv, y)
        n = [5, 8, 4, 3][ri]; dis = ri == 2 and hij
        cells = tray(cv, y, n, dis)
        wsel = min(44, int((TW-8)/n) + 8)
        cur = [SKINS.index(sk), STYLES.index(st), HAIRS.index(hr), COATS.index(ct)][ri]
        if not dis: selected(cv, cells[cur], y, wsel)
        for i, cx in enumerate(cells):
            if ri == 0: skin_icon(cv, cx, y, SKIN_RGB[i])
            elif ri == 1: head_icon(cv, cx, y, frame(STYLES[i], hr, sk, ct, 1))
            elif ri == 2 and not dis: hair_icon(cv, cx, y, *HAIR_RGB[i])
            elif ri == 3: jacket_icon(cv, cx, y, COAT_RGB[i])
    divider(cv)
    for (x, y, w, h, k) in DD: dropdown(cv, x, y, w, h, k, open_menu == k)
    next_btn(cv)
    menu_rect = None
    if open_menu:
        x, y, w, h, k = [d for d in DD if d[4] == open_menu][0]
        opts = MENU[open_menu]; mh = 6 + 22*len(opts)
        menu_rect = (x, y - mh - 2, w, mh)
        mx, my = x, y - mh - 2
        chamfer(cv, mx+2, my+3, w, mh, (40, 20, 10, 120), 4)
        box(cv, mx, my, w, mh, K['panel'], K['label_edge'], K['label_dk'], 4)
        for i in range(len(opts)):
            ry = my + 3 + 22*i
            if i == 1: chamfer(cv, mx+4, ry+1, w-8, 20, K['sel'], 3); chamfer(cv, mx+5, ry+2, w-10, 18, K['cell'], 2)
            if i: cv.r(mx+8, ry, w-16, 1, K['cell_div'])
    if extra: extra(cv)
    img2 = cv.im.resize((W*SC, H*SC), Image.NEAREST)
    T(img2, 'Create my traveler', 320, 33, 24, K['cream'], 'mm', bold=True)
    for y, s in zip(ROWS_Y, ['Skin Tone', 'Hair Style', 'Hair Color', 'Jacket']):
        T(img2, s, LX+10, y+LH/2, 12, K['text'], bold=True)
    if hij: T(img2, 'Covered by the hijab', TX+TW//2, ROWS_Y[2]+TH/2, 12, K['text2'], 'mm')
    names = {'passport': 'Passport', 'chinese': 'Chinese Level', 'diet': 'Dietary Needs'}
    chosen = state.get('chosen', {})
    for (x, y, w, h, k) in DD:
        T(img2, chosen.get(k, names[k]), x+38, y+h/2, 12, K['text'], bold=True)
    T(img2, 'Next', NEXT[0]+NEXT[2]//2, NEXT[1]+NEXT[3]/2, 12, K['cream'], 'mm', bold=True)
    if open_menu:
        mx, my, w, mh = menu_rect
        for i, s in enumerate(MENU[open_menu]):
            T(img2, s, mx+10, my+3+22*i+11, 12, K['text'], bold=(i == 1))
    if extra_text: extra_text(img2)
    img2.save(out)
    if '_x2' in out: cv.im.save(out.replace('_x2', '_1x'))

MENU = {'passport': ['Visa-free', '240h transit', 'Need a visa', 'Not sure'],
        'chinese': ['None', 'A few words', 'Conversational'],
        'diet': ['No restrictions', 'Vegetarian', 'Halal', 'Other']}

if __name__ == '__main__' and True:
    import os; os.makedirs('out', exist_ok=True)
    build(dict(style='short', hair='darkbrown', skin='medium', coat='coral'), 'out/A_default_x2.png')
    build(dict(style='hijab', hair='darkbrown', skin='tan', coat='lavender',
               chosen={'chinese': 'A few words'}), 'out/A_hijab_passport_open_x2.png', open_menu='passport')
