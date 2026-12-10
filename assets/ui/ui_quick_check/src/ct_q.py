# Visa claim toast + pre-test screens (Quick check), traced from B's ChatGPT reference (12-08).
from PIL import Image, ImageDraw
import numpy as np
import ct_a as A
from ct_a import K, Cv, chamfer, box, big, hx, T, W, H

Q = {k: hx(v) for k, v in dict(
    toast='#432618', toast_in='#5A3520', toast_line='#7A4A2A', toast_sub='#E8CFA4',
    sage='#5E6753', sage_lt='#76806A', sage_dk='#454C3D',
    terra='#A84E26', terra_lt='#BE6234', terra_dk='#843C1C',
    qpanel='#FADBB5', qedge='#E9B98E', qedge_dk='#C99268',
    ring='#F2C89D', gold='#F2A82F', gold_lt='#FAC95E', gold_dk='#C47E1C',
    paper='#F3DDB0', paper_dk='#C9A272', ink='#5A3520').items()}

# ---------------- ① toast on the create screen ----------------
TOAST = (204, 233, 232, 34)
NOTE = ["oooooooo.", "oppppppo.", "opkpllpo.", "oppppppo.", "opkpllpo.", "oppppppoo", "opkplppoP", "opppppoPo", "oooooooo."]
def toast(cv):
    x, y, w, h = TOAST
    chamfer(cv, x+2, y+3, w, h, (30, 15, 8, 130), 6)
    chamfer(cv, x, y, w, h, K['outline'], 6)
    chamfer(cv, x+2, y+2, w-4, h-4, K['sel'], 5)          # gold border
    cv.r(x+8, y+2, w-16, 1, K['sel_lt'])
    chamfer(cv, x+4, y+4, w-8, h-8, K['outline'], 4)
    chamfer(cv, x+5, y+5, w-10, h-10, Q['toast'], 3)
    cv.r(x+9, y+5, w-18, 1, Q['toast_in'])
    big(cv, NOTE, x+9, y+8, {'o': Q['ink'], 'p': Q['paper'], 'k': Q['toast'], 'l': Q['paper_dk'], 'P': K['sel']})
    # burst rays: chunky gold dashes fanning out from the corners (like the reference)
    def ray(x0, y0, dx, dy):
        for k in range(4):
            cv.r(x0 + dx*k*2, y0 + dy*k*2, 3, 3, K['sel'])
    for (x0, y0, dx, dy) in [(x-14, y-14, 1, 1), (x-22, y+6, 1, 0), (x+8, y-22, 0, 1), (x-14, y+h+8, 1, -1),
                             (x+w+11, y-14, -1, 1), (x+w+15, y+6, 1, 0), (x+w-11, y-22, 0, 1)]:
        ray(x0, y0, dx, dy)

def toast_text(img2):
    x, y, w, h = TOAST
    T(img2, '"Visa-free entry ends in 2026?"', x + 30 + (w-34)/2, y + 12, 12, K['cream'], 'mm')
    T(img2, 'Saved to your check list', x + 30 + (w-34)/2, y + 24, 10, Q['toast_sub'], 'mm')

# ---------------- ②③ Quick check card ----------------
PLQ2 = (164, 11, 312, 44)
PF2 = (49, 90, 142, 186)
QP = (246, 104, 300, 92)          # question panel (3 lines of 24 px); scale screen uses QP3
QP3 = (224, 110, 344, 70)         # 2 lines of 24 px
LINE = 20
QPX = 16          # question / button / number text: Fusion Pixel 8 px drawn at 2x
DOTS = [(296, 79), (326, 79), (356, 79)]
TRUE_B, FALSE_B = (254, 214, 132, 42), (406, 214, 132, 42)
NOTSURE = (508, 300, 90, 28)
CIRC_X, CIRC_Y, CD = [246, 321, 396, 471, 546], 196, 44
DONE = A.NEXT

def dot(cv, cx, cy, on):
    yy, xx = np.mgrid[0:12, 0:12]; d = (xx-5.5)**2 + (yy-5.5)**2
    for j in range(12):
        for i in range(12):
            if d[j, i] <= 36:
                c = K['outline'] if d[j, i] > 22 else ((Q['gold'] if d[j, i] > 4 or True else Q['gold_lt']) if on else K['panel'])
                cv.p(cx-6+i, cy-6+j, c)
    if on: cv.r(cx-3, cy-4, 3, 2, Q['gold_lt'])

def big_btn(cv, rect, fill, lt, dk):
    x, y, w, h = rect
    chamfer(cv, x+2, y+3, w, h, (60, 30, 16, 110), 8)
    chamfer(cv, x, y, w, h, K['outline'], 8)
    chamfer(cv, x+2, y+2, w-4, h-4, K['sel'], 7)               # gold frame
    cv.r(x+9, y+2, w-18, 2, K['sel_lt'])
    chamfer(cv, x+5, y+5, w-10, h-10, K['outline'], 5)
    chamfer(cv, x+6, y+6, w-12, h-12, fill, 4)
    cv.r(x+10, y+6, w-20, 3, lt); cv.r(x+10, y+h-9, w-20, 3, dk)

CHECK = [".......cc", "......cc.", "cc...cc..", ".cc.cc...", "..ccc....", "...c....."]
CROSS = ["cc....cc", ".cc..cc.", "..cccc..", "..cccc..", ".cc..cc.", "cc....cc"]
WORD_W = {"True": 32, "False": 40}   # 24 px text width estimate (Fusion Pixel 12 at 2x)

def small_pill(cv, rect):
    x, y, w, h = rect
    box(cv, x, y, w, h, Q['qpanel'], Q['qedge'], Q['qedge_dk'], 5, K['label_hi'], K['panel_sh'])

def octo(cv, cx, cy, sel):
    x, y = cx - CD//2, cy - CD//2
    k = round(CD * 0.28)
    if sel:
        chamfer(cv, x-2, y-2, CD+4, CD+4, K['outline'], k+1)
        chamfer(cv, x, y, CD, CD, Q['gold_lt'], k)
        chamfer(cv, x+2, y+2, CD-4, CD-4, Q['gold_dk'], k-1)
        chamfer(cv, x+4, y+4, CD-8, CD-8, K['outline'], k-2)
        chamfer(cv, x+5, y+5, CD-10, CD-10, Q['gold'], k-2)
        cv.r(x+k+2, y+6, CD-2*k-4, 2, Q['gold_lt'])
    else:
        chamfer(cv, x, y, CD, CD, Q['qedge_dk'], k)
        chamfer(cv, x+2, y+2, CD-4, CD-4, Q['ring'], k-1)
        chamfer(cv, x+4, y+4, CD-8, CD-8, Q['qedge'], k-2)
        chamfer(cv, x+5, y+5, CD-10, CD-10, Q['qpanel'], k-3)
        cv.r(x+k+2, y+6, CD-2*k-4, 2, K['label_hi'])

def dash_label(cv, cx, y, half):
    for side in (-1, 1):
        x0 = cx + side * (half + 3)
        cv.r(x0 if side > 0 else x0 - 6, y, 6, 1, K['gold'])
        cv.r(x0 + (8 if side > 0 else -9), y-1, 3, 3, K['gold'])

def card(cv, step, spr, qp=QP):
    A.panel(cv)
    old = A.PLQ; A.PLQ = PLQ2; A.plaque(cv); A.PLQ = old
    for i, (cx, cy) in enumerate(DOTS): dot(cv, cx, cy, i == step)
    old = A.PF; A.PF = PF2; A.portrait(cv, spr); A.PF = old
    x, y, w, h = qp
    box(cv, x, y, w, h, Q['qpanel'], Q['qedge'], Q['qedge_dk'], 6, K['label_hi'], K['panel_sh'])

def build_tf(state, out):
    cv = Cv(A.room_bg())
    card(cv, 0, A.frame(state['style'], state['hair'], state['skin'], state['coat'], 1))
    big_btn(cv, TRUE_B, Q['sage'], Q['sage_lt'], Q['sage_dk'])
    big_btn(cv, FALSE_B, Q['terra'], Q['terra_lt'], Q['terra_dk'])
    for rect, art, word in [(TRUE_B, CHECK, 'True'), (FALSE_B, CROSS, 'False')]:
        iw = 2*len(art[0]); tot = iw + 6 + WORD_W[word]
        big(cv, art, rect[0] + (rect[2]-tot)//2, rect[1] + (rect[3] - 2*len(art))//2, {'c': K['cream']})
    small_pill(cv, NOTSURE)
    cv.im.alpha_composite(A.ORN['next'][0], (NOTSURE[0] - 56, NOTSURE[1] + 2))
    img2 = cv.im.resize((W*A.SC, H*A.SC), Image.NEAREST)
    T(img2, 'Quick check', 320, 33, 24, K['cream'], 'mm', bold=True)
    x, y, w, h = QP
    lines = ['Shops in China close for', 'a whole week during', 'Chinese New Year.']
    for i, ln in enumerate(lines):
        T(img2, ln, x + w/2, y + h/2 + (i - (len(lines)-1)/2) * LINE, QPX, K['text'], 'mm')
    for rect, art, word in [(TRUE_B, CHECK, 'True'), (FALSE_B, CROSS, 'False')]:
        iw = 2*len(art[0]); tot = iw + 6 + WORD_W[word]
        T(img2, word, rect[0] + (rect[2]-tot)//2 + iw + 6, rect[1] + rect[3]/2, QPX, K['cream'], 'lm')
    T(img2, 'Not sure', NOTSURE[0] + NOTSURE[2]/2, NOTSURE[1] + NOTSURE[3]/2, 12, K['text'], 'mm')
    img2.save(out)
    if '_x2' in out: cv.im.save(out.replace('_x2', '_1x'))

def build_scale(state, out, sel=4):
    cv = Cv(A.room_bg())
    card(cv, 2, A.frame(state['style'], state['hair'], state['skin'], state['coat'], 1), QP3)
    for i, cx in enumerate(CIRC_X): octo(cv, cx, CIRC_Y + CD//2, i + 1 == sel)
    dash_label(cv, CIRC_X[0], 258, 30); dash_label(cv, CIRC_X[4], 258, 33)
    A.next_btn(cv)
    img2 = cv.im.resize((W*A.SC, H*A.SC), Image.NEAREST)
    T(img2, 'Quick check', 320, 33, 24, K['cream'], 'mm', bold=True)
    x, y, w, h = QP3
    lines = ['How much do you want to', 'spend Chinese New Year in China?']
    lines = ['How much do you want to spend', 'Chinese New Year in China?']
    for i, ln in enumerate(lines):
        T(img2, ln, x + w/2, y + h/2 + (i - (len(lines)-1)/2) * LINE, QPX, K['text'], 'mm')
    for i, cx in enumerate(CIRC_X):
        T(img2, str(i + 1), cx, CIRC_Y + CD/2, 20, K['text'], 'mm')   # dark text on gold too (cream on gold is only 1.7)
    T(img2, 'Not really', CIRC_X[0], 258, 12, K['text'], 'mm')
    T(img2, "Can't wait!", CIRC_X[4], 258, 12, K['text'], 'mm')
    T(img2, 'Done', DONE[0] + DONE[2]//2, DONE[1] + DONE[3]/2, 12, K['cream'], 'mm')
    img2.save(out)
    if '_x2' in out: cv.im.save(out.replace('_x2', '_1x'))

if __name__ == '__main__':
    st = dict(style='short', hair='darkbrown', skin='medium', coat='coral')
    A.build(dict(st, chosen={'passport': 'Visa-free', 'chinese': 'A few words', 'diet': 'No restrictions'}),
            'out/Q1_toast_x2.png', extra=toast, extra_text=toast_text)
    build_tf(st, 'out/Q2_truefalse_x2.png')
    build_scale(st, 'out/Q3_scale_x2.png')
    A.SC = 3
    for f, fn in [('Q2_truefalse', build_tf), ('Q3_scale', build_scale)]:
        fn(st, f'out/{f}_x3.png')
        Image.open(f'out/{f}_x3.png').convert('RGB').save(f'out/{f}_1080p.jpg', quality=95)
    A.build(dict(st, chosen={'passport': 'Visa-free', 'chinese': 'A few words', 'diet': 'No restrictions'}),
            'out/Q1_toast_x3.png', extra=toast, extra_text=toast_text)
    Image.open('out/Q1_toast_x3.png').convert('RGB').save('out/Q1_toast_1080p.jpg', quality=95)
    A.SC = 2
