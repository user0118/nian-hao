# Trace gold line ornaments from B's reference onto the game's 2px grid.
from PIL import Image
import numpy as np
REF = Image.open('/mnt/user-data/uploads/07c65716-image.png').convert('RGB')
S = 640 / 1672
PALE = (232, 190, 140, 255)
GOLD, GOLD_DK, FILL = (217, 140, 52, 255), (176, 104, 38, 255), (253, 236, 205, 255)
def trace(box, thr=0.42, fill=False, pale=False):
    x0, y0, x1, y1 = box
    a = np.asarray(REF.crop(box)).astype(float)
    R, G, B = a[..., 0], a[..., 1], a[..., 2]
    if pale:
        line = (G < np.median(G) - 12) & (R > 200) & (R - B > 40) & (R - B < 95)
    else:
        line = (R > 150) & (G > 80) & (G < 190) & (B < 135) & (R - B > 85)
    light = (R > 248) & (G > 228) & (B > 190)
    gx0, gy0 = int(round(x0 * S)) // 2 * 2, int(round(y0 * S)) // 2 * 2
    gw, gh = int(np.ceil((x1 - x0) * S / 2)), int(np.ceil((y1 - y0) * S / 2))
    out = np.zeros((gh, gw, 4), np.uint8)
    cell = 2 / S
    for j in range(gh):
        for i in range(gw):
            ax0 = int((gx0 + 2*i) / S - x0); ay0 = int((gy0 + 2*j) / S - y0)
            ax1 = int(ax0 + cell); ay1 = int(ay0 + cell)
            ax0, ay0 = max(ax0, 0), max(ay0, 0)
            if ax1 <= 0 or ay1 <= 0 or ax0 >= a.shape[1] or ay0 >= a.shape[0]: continue
            m = line[ay0:ay1, ax0:ax1]
            if m.size == 0: continue
            if m.mean() > thr:
                g = G[ay0:ay1, ax0:ax1][m].mean()
                out[j, i] = PALE if pale else (GOLD_DK if g < 128 else GOLD)
            elif fill and light[ay0:ay1, ax0:ax1].mean() > 0.5:
                out[j, i] = FILL
    al = out[..., 3] > 0
    nb = np.zeros_like(al, int)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
        nb += np.roll(np.roll(al, dy, 0), dx, 1)
    out[al & (nb < 2)] = 0
    im = Image.fromarray(out, 'RGBA').resize((gw*2, gh*2), Image.NEAREST)
    return im, (gx0, gy0)
# reference boxes (ref px): corners, next-button cloud, portrait clouds
BOXES = {'tl': (86, 100, 215, 200), 'tr': (1455, 100, 1588, 200), 'bl': (86, 770, 210, 866), 'br': (1460, 770, 1590, 866),
         'next': (1110, 790, 1236, 870)}
PALE_BOXES = {'pl': (164, 506, 262, 590), 'pr': (418, 506, 528, 590)}
if __name__ == '__main__':
    for k, b in list(BOXES.items()) + [(k, b) for k, b in PALE_BOXES.items()]:
        im, pos = trace(b, pale=k in PALE_BOXES); print(k, im.size, pos)
        im.resize((im.width*4, im.height*4), Image.NEAREST).save(f'out/tr_{k}.png')
