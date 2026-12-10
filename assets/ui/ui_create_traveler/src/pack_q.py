# Export visa-claim toast + Quick check (pre-test) screens as layered PNGs + layout JSON.
import json, os, shutil
from PIL import Image
import numpy as np
import ct_a as A, ct_q as Qm
from ct_a import K, Cv, chamfer, box, big
from ct_q import Q

OUT = 'pack/ui_quick_check'
ART = OUT + '/assets/ui/quick_check'
os.makedirs(ART, exist_ok=True); os.makedirs(OUT + '/preview', exist_ok=True)
W, H = 640, 360
def blank(w=W, h=H): return Cv(Image.new('RGBA', (w, h), (0, 0, 0, 0)))
def crop_save(cv, name):
    bb = cv.im.getbbox(); im = cv.im.crop(bb); im.save(f'{ART}/{name}'); return bb, im.size

# 1. toast (with its rays), drawn in place on a full canvas then cropped
cv = blank(); Qm.toast(cv)
tb, tsize = crop_save(cv, 'toast_visa.png')

# 2. card frame (no question panel, no sprite)
cv = blank()
A.panel(cv)
old = A.PLQ; A.PLQ = Qm.PLQ2; A.plaque(cv); A.PLQ = old
old = A.PF; A.PF = Qm.PF2; A.portrait(cv, Image.new('RGBA', (32, 48), (0, 0, 0, 0))); A.PF = old
cv.im.save(f'{ART}/qc_frame.png')

# 3. question panel 9-slice
cv = blank(24, 24); box(cv, 0, 0, 24, 24, Q['qpanel'], Q['qedge'], Q['qedge_dk'], 6, K['label_hi'], K['panel_sh'])
cv.im.save(f'{ART}/qpanel_9slice.png')

# 4. progress dots
for on in (True, False):
    cv = blank(12, 12); Qm.dot(cv, 6, 6, on); cv.im.save(f'{ART}/dot_{"on" if on else "off"}.png')

# 5. True / False buttons (with shadow) + icons
for name, col in [('btn_true.png', (Q['sage'], Q['sage_lt'], Q['sage_dk'])), ('btn_false.png', (Q['terra'], Q['terra_lt'], Q['terra_dk']))]:
    w, h = Qm.TRUE_B[2], Qm.TRUE_B[3]
    cv = blank(w + 2, h + 3); Qm.big_btn(cv, (0, 0, w, h), *col); cv.im.save(f'{ART}/{name}')
for name, art in [('icon_check.png', Qm.CHECK), ('icon_cross.png', Qm.CROSS)]:
    cv = blank(2*len(art[0]), 2*len(art)); big(cv, art, 0, 0, {'c': K['cream']}); cv.im.save(f'{ART}/{name}')

# 6. Not sure pill
cv = blank(Qm.NOTSURE[2], Qm.NOTSURE[3]); Qm.small_pill(cv, (0, 0, Qm.NOTSURE[2], Qm.NOTSURE[3])); cv.im.save(f'{ART}/btn_notsure.png')

# 7. 1-5 octagon buttons (canvas CD+4 so the selected ring fits)
S = Qm.CD + 4
for on in (True, False):
    cv = blank(S, S); Qm.octo(cv, S//2, S//2, on); cv.im.save(f'{ART}/octo_{"on" if on else "off"}.png')

# 8. label dashes and small cloud
cv = blank(9, 3); cv.r(3, 1, 6, 1, K['gold']); cv.r(0, 0, 3, 3, K['gold']); cv.im.save(f'{ART}/dash_left.png')
Image.open(f'{ART}/dash_left.png').transpose(Image.FLIP_LEFT_RIGHT).save(f'{ART}/dash_right.png')
A.ORN['next'][0].save(f'{ART}/cloud_small.png')

# previews
for f in ['Q1_toast', 'Q2_truefalse', 'Q3_scale']:
    for suf in ['_x2.png', '_1x.png', '_1080p.jpg']:
        if os.path.exists('out/' + f + suf): shutil.copy('out/' + f + suf, OUT + '/preview/' + f.lower() + suf)

# layer check (no text): Q3 + Q2 assembled from exported files only
def chk(kind):
    im = A.room_bg(); im.alpha_composite(Image.open(f'{ART}/qc_frame.png'))
    qp = Qm.QP if kind == 'tf' else Qm.QP3
    p = blank(qp[2], qp[3]); box(p, 0, 0, qp[2], qp[3], Q['qpanel'], Q['qedge'], Q['qedge_dk'], 6, K['label_hi'], K['panel_sh'])
    im.alpha_composite(p.im, qp[:2])
    for i, (cx, cy) in enumerate(Qm.DOTS):
        im.alpha_composite(Image.open(f'{ART}/dot_{"on" if i == (0 if kind == "tf" else 2) else "off"}.png'), (cx-6, cy-6))
    spr = A.frame('short', 'darkbrown', 'medium', 'coral', 1).resize((96, 144), Image.NEAREST)
    im.alpha_composite(spr, (Qm.PF2[0] + (Qm.PF2[2]-96)//2, Qm.PF2[1] + 20))
    if kind == 'tf':
        for b, f, ic in [(Qm.TRUE_B, 'btn_true.png', 'icon_check.png'), (Qm.FALSE_B, 'btn_false.png', 'icon_cross.png')]:
            im.alpha_composite(Image.open(f'{ART}/{f}'), b[:2])
        im.alpha_composite(Image.open(f'{ART}/btn_notsure.png'), Qm.NOTSURE[:2])
        im.alpha_composite(Image.open(f'{ART}/cloud_small.png'), (Qm.NOTSURE[0]-56, Qm.NOTSURE[1]+2))
    else:
        for i, cx in enumerate(Qm.CIRC_X):
            im.alpha_composite(Image.open(f'{ART}/octo_{"on" if i == 3 else "off"}.png'), (cx - S//2, Qm.CIRC_Y - 2))
        im.alpha_composite(Image.open('pack/ui_create_traveler/assets/ui/create_traveler/btn_next.png'), A.NEXT[:2])
        im.alpha_composite(Image.open(f'{ART}/cloud_small.png'), (A.NEXT[0]-52, A.NEXT[1]+1))
    im.resize((W*2, H*2), Image.NEAREST).save(f'{OUT}/preview/layers_check_{kind}_x2.png')
chk('tf'); chk('scale')

# compare with approved previews (pixels, outside text areas this should match)
L = {
 "note": "Prologue: visa-claim toast on Create my traveler + Quick check pre-test screens. Game pixels on the 640x360 canvas. Art has no text; text is Fusion Pixel drawn by code. Sizes: 24 = 12 px font x2 (title, bold), 20 = 10 px font x2, 16 = 8 px font x2, 12 / 10 = native. No setScale. Approved by B 2026-12-08.",
 "text_rules": "y values are the centre of the capital letters (cap top to baseline), same as ui_create_traveler_layout.json. Only the title is bold (draw twice, second copy x+1).",
 "palette": {"text": "#4A2414", "cream": "#FCEBC8", "toast_sub": "#E8CFA4",
   "contrast": {"question / panel": 10.2, "True cream / sage": 5.0, "False cream / terracotta #A84E26": 4.7, "number / octagon": 10.2, "selected number dark / gold": 6.7, "toast line 1": 11.7, "toast line 2": 9.1, "labels / card": 10.9},
   "rule": "False is terracotta, not red; numbers stay dark even on the gold selected octagon"},
 "visa_toast": {
   "on": "Create my traveler, right after the player picks a Passport option (any option). Show once.",
   "file": "toast_visa.png", "pos": [tb[0], tb[1]], "size": list(tsize), "depth": "above everything on the create screen",
   "box_inside_image": [Qm.TOAST[0] - tb[0], Qm.TOAST[1] - tb[1], Qm.TOAST[2], Qm.TOAST[3]],
   "line1": {"text": "\"Visa-free entry ends in 2026?\"", "x_center": Qm.TOAST[0] + 30 + (Qm.TOAST[2]-34)/2, "y": Qm.TOAST[1] + 12, "px": 12, "color": "cream"},
   "line2": {"text": "Saved to your check list", "x_center": Qm.TOAST[0] + 30 + (Qm.TOAST[2]-34)/2, "y": Qm.TOAST[1] + 24, "px": 10, "color": "toast_sub"},
   "anim": "pop in: alpha 0->1 + y +4->0 over 150 ms; stay 1800 ms; fade 300 ms. Tap anywhere to dismiss early",
   "effect": "adds claim sh-q6 to the To-check list (already saved if the player bookmarked pr-p02; then just show the toast). Revealed at the Shanghai border",
   "passport_options_short": ["Visa-free", "240h transit", "Need a visa", "Not sure"]},
 "quick_check": {
   "flow": "Create my traveler -> Next -> Q1, Q2 (True / False / Not sure) -> Q3 (1-5) -> Done -> sucked into the phone. No answer feedback (this is the pre-test). Answers stay in the browser for the end report (post-test).",
   "title": {"text": "Quick check", "x_center": 320, "y": 33, "px": 24, "bold": True, "color": "cream", "plaque": list(Qm.PLQ2)},
   "frame": {"file": "qc_frame.png", "pos": [0, 0], "contains": "card, corner clouds, title plaque, portrait frame + shadow"},
   "portrait_sprite": {"same as create screen": "player frame 1, zoom 3", "screen_rect": [Qm.PF2[0] + (Qm.PF2[2]-96)//2, Qm.PF2[1] + 20, 96, 144]},
   "dots": {"files": ["dot_on.png", "dot_off.png"], "centers": Qm.DOTS, "size": [12, 12], "rule": "dot i is on for question i (0-based)"},
   "question_panel": {"file": "qpanel_9slice.png", "slice": 8,
       "true_false": list(Qm.QP), "scale": list(Qm.QP3),
       "text": {"px": 16, "line_height": Qm.LINE, "color": "text", "align": "centre, lines centred vertically in the panel",
                "wrap": "true_false: 3 lines max (~26 chars per line); scale: 2 lines max (~30 chars)"}},
   "true_false": {
       "buttons": {"true": {"file": "btn_true.png", "pos": list(Qm.TRUE_B[:2]), "icon": "icon_check.png", "word": "True"},
                   "false": {"file": "btn_false.png", "pos": list(Qm.FALSE_B[:2]), "icon": "icon_cross.png", "word": "False"},
                   "size": list(Qm.TRUE_B[2:]), "image_size_with_shadow": [Qm.TRUE_B[2] + 2, Qm.TRUE_B[3] + 3],
                   "content": "icon + 6 px + word, centred together: total = iconW + 6 + textW; icon x = btn.x + (w - total)/2, icon y = btn.y + (h - iconH)/2; text x = icon x + iconW + 6, y = btn.y + h/2",
                   "text": {"px": 16, "color": "cream"}, "press": "move button + content down 1 px while pressed"},
       "not_sure": {"file": "btn_notsure.png", "rect": list(Qm.NOTSURE), "text": {"text": "Not sure", "px": 12, "color": "text", "x_center": Qm.NOTSURE[0] + Qm.NOTSURE[2]/2, "y": Qm.NOTSURE[1] + Qm.NOTSURE[3]/2},
                    "cloud": {"file": "cloud_small.png", "pos": [Qm.NOTSURE[0]-56, Qm.NOTSURE[1]+2]}},
       "after_answer": "go to the next question at once (no right/wrong shown)"},
   "scale": {
       "octagons": {"files": {"off": "octo_off.png", "on": "octo_on.png"}, "size": [S, S], "centers_x": Qm.CIRC_X, "top_y": Qm.CIRC_Y - 2,
                    "pos": "(cx - 24, top_y)", "number": {"px": 20, "color": "text", "y": Qm.CIRC_Y + Qm.CD/2, "note": "dark on the gold one too"}},
       "labels": [{"text": "Not really", "x_center": Qm.CIRC_X[0], "y": 258, "px": 12, "half_width": 30},
                  {"text": "Can't wait!", "x_center": Qm.CIRC_X[4], "y": 258, "px": 12, "half_width": 33}],
       "dashes": {"files": ["dash_left.png", "dash_right.png"], "size": [9, 3], "pos": "left: (x_center - half_width - 12, y - 1); right: (x_center + half_width + 3, y - 1)"},
       "done": {"file": "btn_next.png (from ui_create_traveler)", "pos": list(A.NEXT[:2]), "text": {"text": "Done", "px": 12, "color": "cream", "x_center": A.NEXT[0] + A.NEXT[2]//2, "y": A.NEXT[1] + A.NEXT[3]/2},
                "enabled_when": "a number is picked", "cloud": {"file": "cloud_small.png", "pos": [A.NEXT[0]-52, A.NEXT[1]+1]}}},
   "content_placeholders": {"q1": "Shops in China close for a whole week during Chinese New Year.", "q2": "TBD by C (same item as in the end report / post-test)",
                            "q3": "How much do you want to spend Chinese New Year in China? (1 Not really - 5 Can't wait!)"}
 }
}
json.dump(L, open(OUT + '/ui_quick_check_layout.json', 'w'), ensure_ascii=False, indent=1)
os.makedirs(OUT + '/src', exist_ok=True)
for f in ['ct.py', 'ct_a.py', 'ct_q.py', 'trace.py', 'pack.py', 'pack_q.py']: shutil.copy(f, OUT + '/src/' + f)
print(sorted(os.listdir(ART)), tb, tsize)
