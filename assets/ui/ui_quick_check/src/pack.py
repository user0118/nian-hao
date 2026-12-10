# Export the Create-my-traveler screen (plan A) as layered PNGs + layout JSON.
import json, os, shutil
from PIL import Image
import numpy as np
import ct_a as A
from ct_a import K, Cv, chamfer, box, big

OUT = 'pack/ui_create_traveler'
ART = OUT + '/assets/ui/create_traveler'
os.makedirs(ART, exist_ok=True); os.makedirs(OUT + '/preview', exist_ok=True)
W, H = 640, 360
def blank(w=W, h=H): return Cv(Image.new('RGBA', (w, h), (0, 0, 0, 0)))
def save(cv, name): cv.im.save(f'{ART}/{name}')

ROW_N = [5, 8, 4, 3]
def wsel(n): return min(44, int((A.TW - 8) / n) + 8)

# ---------- 1. static frame ----------
cv = blank()
A.panel(cv); A.plaque(cv)
A.portrait(cv, Image.new('RGBA', (32, 48), (0, 0, 0, 0)))
cells = []
for ri, y in enumerate(A.ROWS_Y):
    A.label(cv, y)
    cs = A.tray(cv, y, ROW_N[ri]); cells.append(cs)
    for i, cx in enumerate(cs):
        if ri == 0: A.skin_icon(cv, cx, y, A.SKIN_RGB[i])
        elif ri == 2: A.hair_icon(cv, cx, y, *A.HAIR_RGB[i])
        elif ri == 3: A.jacket_icon(cv, cx, y, A.COAT_RGB[i])
A.divider(cv)
for (x, y, w, h, k) in A.DD:
    box(cv, x, y, w, h, K['label'], K['label_edge'], K['label_dk'], 5, K['label_hi'], K['panel_sh'])
    art, cmap = A.ICONS[k]
    iw = 2 * max(len(r) for r in art); ih = 2 * len(art)
    big(cv, art, x + 10 + (22 - iw)//2, y + (h - ih)//2, cmap)
nx, ny, nw, nh = A.NEXT
cv.im.alpha_composite(A.ORN['next'][0], (nx - 52, ny + 1))
save(cv, 'ct_frame.png')

# ---------- 2. hair-colour row, disabled (hijab) ----------
cv = blank(A.TW, A.TH)
box(cv, 0, 0, A.TW, A.TH, K['dis'], K['dis_edge'], K['dis_edge'], 4)
save(cv, 'ct_haircolor_off.png')

# ---------- 3. selection rings (transparent centre) ----------
for w in sorted({wsel(n) for n in ROW_N}):
    cv = blank(w, A.TH + 4)
    A.selected(cv, w // 2, 2, w)
    a = np.array(cv.im); a[6:A.TH + 4 - 6, 6:w - 6] = 0
    Image.fromarray(a, 'RGBA').save(f'{ART}/sel_ring_{w}.png')

# ---------- 4. Next button (with its drop shadow) ----------
cv = blank(nw + 2, nh + 3)
chamfer(cv, 2, 3, nw, nh, (60, 30, 16, 120), 6)
chamfer(cv, 0, 0, nw, nh, K['outline'], 7); chamfer(cv, 2, 2, nw-4, nh-4, K['gold'], 6)
cv.r(8, 2, nw-16, 1, K['sel_lt'])
chamfer(cv, 4, 4, nw-8, nh-8, K['red_dk'], 4); chamfer(cv, 5, 5, nw-10, nh-10, K['red'], 3)
cv.r(8, 5, nw-16, 2, K['red_lt']); cv.r(8, nh-7, nw-16, 2, K['red_dk'])
save(cv, 'btn_next.png')

# ---------- 5. dropdown arrows ----------
for name, tri in [('dd_arrow_down.png', ["11111", ".111.", "..1.."]), ('dd_arrow_up.png', ["..1..", ".111.", "11111"])]:
    cv = blank(10, 6); big(cv, tri, 0, 0, {'1': K['tri']}); save(cv, name)

# ---------- 6. dropdown menu pieces ----------
cv = blank(24, 24); box(cv, 0, 0, 24, 24, K['panel'], K['label_edge'], K['label_dk'], 4); save(cv, 'menu_9slice.png')
cv = blank(24, 20); chamfer(cv, 0, 0, 24, 20, K['sel'], 3); chamfer(cv, 1, 1, 22, 18, K['cell'], 2); save(cv, 'menu_row_sel_9slice.png')

# ---------- previews ----------
for f in ['A_default_x2.png', 'A_default_1x.png', 'A_hijab_passport_open_x2.png', 'A_hijab_passport_open_1x.png']:
    shutil.copy('out/' + f, OUT + '/preview/' + f.replace('A_', 'ct_'))
# assembled check from layers only (no text), to prove the layers line up
chk = A.room_bg(); chk.alpha_composite(Image.open(f'{ART}/ct_frame.png'))
chk.alpha_composite(Image.open(f'{ART}/btn_next.png'), (nx, ny))
for (x, y, w, h, k) in A.DD: chk.alpha_composite(Image.open(f'{ART}/dd_arrow_down.png'), (x + w - 22, y + 11))
for ri, y in enumerate(A.ROWS_Y):
    ws = wsel(ROW_N[ri]); cx = cells[ri][[2, 0, 1, 0][ri]]
    chk.alpha_composite(Image.open(f'{ART}/sel_ring_{ws}.png'), (cx - ws // 2, y - 2))
spr = A.frame('short', 'darkbrown', 'medium', 'coral', 1)
for i, cx in enumerate(cells[1]):
    chk.alpha_composite(A.frame(A.STYLES[i], 'darkbrown', 'medium', 'coral', 1).crop((4, 1, 28, 25)), (cx - 12, A.ROWS_Y[1] + 5))
chk.alpha_composite(spr.resize((96, 144), Image.NEAREST), (A.PF[0] + (A.PF[2] - 96)//2, A.PF[1] + 20))
chk.resize((W*2, H*2), Image.NEAREST).save(OUT + '/preview/ct_layers_check_x2.png')

# ---------- layout JSON ----------
PFx, PFy, PFw, PFh = A.PF
L = {
 "note": "Create my traveler (prologue, after the To-check list). Plan A: one screen. Game pixels on the 640x360 canvas, origin top-left. Art has no text; all text is Fusion Pixel drawn by code (12 px; 24 px = the 12 px font at 2x). No setScale. Approved by B 2026-12-07.",
 "layers": [
  {"file": "room_bg.png (from prologue_reels pack)", "pos": [0, 0], "depth": 0},
  {"file": "ct_frame.png", "pos": [0, 0], "depth": 1, "contains": "card, corner clouds, title plaque, portrait frame + shadow, 4 row labels, 4 option trays with skin / hair-colour / jacket icons, divider, 3 dropdown boxes with icons, cloud beside Next"},
  {"file": "ct_haircolor_off.png", "pos": [A.TX, A.ROWS_Y[2]], "depth": 2, "when": "hairstyle == hijab (covers the hair-colour row)"},
  {"file": "hairstyle heads (runtime crops)", "depth": 2},
  {"file": "sel_ring_44.png / sel_ring_36.png", "depth": 3},
  {"file": "portrait sprite x3 (zoom camera)", "depth": 3},
  {"file": "dd_arrow_down.png / dd_arrow_up.png", "depth": 3},
  {"file": "btn_next.png", "pos": [nx, ny], "size": [nw + 2, nh + 3], "depth": 3, "note": "image includes a 2/3 px drop shadow; the button itself is 113x31"},
  {"file": "menu (menu_9slice + menu_row_sel_9slice)", "depth": 5}
 ],
 "palette": {
  "text": "#4A2414", "text_secondary": "#7A4224", "cream": "#FCEBC8", "title_plaque": "#545747",
  "menu_divider": "#E8BE92", "menu_shadow": "rgba(40,20,10,0.47) rect offset (+2,+3)",
  "contrast": {"title cream/plaque": 6.3, "labels text/label": 10.2, "dropdown text/box": 10.2, "menu text/menu": 10.8, "hijab note/disabled row": 5.6, "Next cream/red": 4.8}
 },
 "text_rules": {
  "vertical_centering": "every y below is the centre of the CAPITAL letters (cap top to baseline), not the font's line box, so descenders (p, g, y) don't pull text up. With Fusion Pixel: top_of_text_box = y - capHeight/2 - (ascent - capHeight); check once in game, adjust ±1 px",
  "bold": "only the title is bold: draw the same text twice, the second copy at x+1. Everything else is regular (B 12-07)"
 },
 "title": {"text": "Create my traveler", "x_center": 320, "y": 33, "px": 24, "color": "cream", "bold": True, "plaque": list(A.PLQ)},
 "portrait": {
  "frame": [PFx, PFy, PFw, PFh],
  "sprite": {"texture": "player_{style}_{hair}_{skin}_{jacket}.png (hijab: hair = none)", "frame": 1, "note": "idle, facing down",
             "zoom": 3, "screen_rect": [PFx + (PFw - 96)//2, PFy + 20, 96, 144],
             "how": "no setScale: put the 32x48 sprite off-screen (e.g. 2000,0) and add a second camera: this.cameras.add(86, 94, 96, 144).setZoom(3).centerOn(2016, 24); main camera ignores it"}
 },
 "rows": [],
 "hairstyle_heads": {"how": "crop of the player texture for that style with the CURRENT skin / hair / jacket, frame 1, rect x 4–27, y 1–24 (24x24); draw at (cell_x - 12, row_y + 5). Rebuild the 8 heads when skin or hair colour changes", "hijab_hair": "none"},
 "selection_ring": {"files": {"44": "sel_ring_44.png", "36": "sel_ring_36.png"}, "pos": "(cell_x - w/2, row_y - 2)", "size": "w x 38", "note": "centre is transparent so the icon shows through"},
 "hijab": {"when": "hairstyle == hijab", "show": "ct_haircolor_off.png at (346, 163); hide that row's ring; hair colour value = none",
           "note_text": {"text": "Covered by the hijab", "x_center": A.TX + A.TW // 2, "y": A.ROWS_Y[2] + A.TH / 2, "px": 12, "color": "text_secondary"},
           "switching_back": "restore the last hair colour the player had (default darkbrown)"},
 "row_label_text": {"x": A.LX + 10, "y": "row_y + 16.5", "px": 12, "color": "text"},
 "dropdowns": [],
 "menu": {"opens": "upward, left edge = dropdown x, width = dropdown w, bottom = dropdown y - 2",
          "height": "6 + 22 * options", "bg": {"file": "menu_9slice.png", "slice": 8},
          "row": {"first_y": "menu_y + 3", "h": 22, "divider": "1 px menu_divider at (menu_x+8, row_y), width w-16, between rows",
                  "selected": {"file": "menu_row_sel_9slice.png", "slice": 5, "pos": "(menu_x+4, row_y+1)", "size": "w-8 x 20"},
                  "text": {"x": "menu_x + 10", "y": "row_y + 11", "px": 12, "color": "text"}},
          "shadow": "draw menu_shadow under the menu",
          "close": "click an option (dropdown shows the chosen text) or click outside",
          "arrow": "dd_arrow_up.png while open, dd_arrow_down.png otherwise"},
 "next_button": {"pos": [nx, ny], "size": [nw, nh], "text": {"text": "Next", "x_center": nx + nw // 2, "y": ny + nh / 2, "px": 12, "color": "cream"},
                 "enabled_when": "all three dropdowns chosen; until then shake 2 px and flash the empty dropdown(s)",
                 "then": "pre-test screen (2–3 questions, to be designed) -> sucked into the phone"},
 "options": {
  "skin": A.SKINS, "hairstyle": A.STYLES, "hair": A.HAIRS, "jacket": A.COATS,
  "defaults": {"skin": "medium", "hairstyle": "short", "hair": "darkbrown", "jacket": "coral"},
  "passport": ["Visa-free country", "Transit (240h)", "I need a visa", "Not sure"],
  "chinese": ["None", "A few words", "Conversational"],
  "diet": ["No restrictions", "Vegetarian", "Halal", "Other"],
  "rules": ["appearance never changes story content", "hijab does NOT preselect Halal; looks and situation are independent", "no nationality list; the visa claim reveal (sh-q6, Shanghai border) never judges the player's nationality"],
  "passport_trigger": "after choosing a passport: show the visa-free claim as a toast (sh-q6, saved to the To-check list); style + position to be designed"
 },
 "frame_map": "player_manifest.json: frame 32x48, idle down = frame 1"
}
for ri, y in enumerate(A.ROWS_Y):
    key = ['skin', 'hairstyle', 'hair', 'jacket'][ri]
    L["rows"].append({"key": key, "label": ['Skin Tone', 'Hair Style', 'Hair Color', 'Jacket'][ri],
                      "label_box": [A.LX, y, A.LW, A.LH], "tray": [A.TX, y, A.TW, A.TH],
                      "cells_x_center": cells[ri], "values": [A.SKINS, A.STYLES, A.HAIRS, A.COATS][ri],
                      "ring": f"sel_ring_{wsel(ROW_N[ri])}.png", "click_area": "cell between dividers, tray height"})
for (x, y, w, h, k) in A.DD:
    L["dropdowns"].append({"key": {'passport': 'passport', 'chinese': 'chinese', 'diet': 'diet'}[k], "box": [x, y, w, h],
                           "placeholder": {'passport': 'Passport', 'chinese': 'Chinese Level', 'diet': 'Dietary Needs'}[k],
                           "text": {"x": x + 38, "y": y + h / 2, "px": 12, "color": "text", "note": "shows the chosen option after picking"},
                           "arrow_pos": [x + w - 22, y + 11]})
json.dump(L, open(OUT + '/ui_create_traveler_layout.json', 'w'), ensure_ascii=False, indent=1)
for f in ['ct.py', 'ct_a.py', 'trace.py', 'pack.py']:
    os.makedirs(OUT + '/src', exist_ok=True); shutil.copy(f, OUT + '/src/' + f)
print(sorted(os.listdir(ART)))
print(cells)
