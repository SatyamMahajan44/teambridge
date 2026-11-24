"""Builds the TeamBridge by UFORCE logo kit (Mirrored Pair). Run: python3 build.py (from brand/logo/src)."""
import math, os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
# RED sampled from UFORCE's own logo (the red U); confirm against UFORCE's design files if they exist.
RED, INK, WHITE = '#BD242A', '#141414', '#FFFFFF'
f = lambda v: (f"{v:.2f}".rstrip('0').rstrip('.')) if abs(v) > 1e-9 else '0'

# ---------- primitives: y-up input, SVG (y-down) output ----------
def P(x, y): return f"{f(x)} {f(-y)}"
def pol(t, cx, cy, r): a = math.radians(t); return cx + r*math.cos(a), cy + r*math.sin(a)
def rect(x, y, w, h): return (f"M{P(x,y)}H{f(x+w)}V{f(-(y+h))}H{f(x)}Z", False)
def poly(pts): return ('M' + 'L'.join(P(*p) for p in pts) + 'Z', False)
def circle(cx, cy, r): return (f"M{P(cx+r,cy)}A{r} {r} 0 1 0 {P(cx-r,cy)}A{r} {r} 0 1 0 {P(cx+r,cy)}Z", False)
def ring(cx, cy, ro, ri):  # inner circle wound the other way, so nonzero fill leaves the hole
    inner = f"M{P(cx+ri,cy)}A{ri} {ri} 0 1 1 {P(cx-ri,cy)}A{ri} {ri} 0 1 1 {P(cx+ri,cy)}Z"
    return (circle(cx, cy, ro)[0] + inner, False)
def seg(cx, cy, ro, ri, t1, t2):  # counter-clockwise (y-up) from t1 to t2
    span = (t2 - t1) % 360; lg = 1 if span > 180 else 0
    o1, o2, i1, i2 = pol(t1,cx,cy,ro), pol(t2,cx,cy,ro), pol(t2,cx,cy,ri), pol(t1,cx,cy,ri)
    return (f"M{P(*o1)}A{ro} {ro} 0 {lg} 0 {P(*o2)}L{P(*i1)}A{ri} {ri} 0 {lg} 1 {P(*i2)}Z", False)

# ---------- custom geometric letters (stem 14, bowl 14, bars 12; x-height 56, cap 78) ----------
S, X, C, ASC = 14, 56, 78, 80
def bowl(cx=29, cy=28, ro=29): return ring(cx, cy, ro, ro - S)
G = {
 'T': (58, [rect(0, C-13, 58, 13), rect(22, 0, S, C)]),
 'e': (58, [seg(29, 28, 29, 15, 0, 318), rect(1, 28, 54.5, 12)]),
 'a': (58, [bowl(), rect(44, 0, S, X)]),
 'd': (58, [bowl(), rect(44, 0, S, ASC)]),
 'b': (58, [bowl(), rect(0, 0, S, ASC)]),
 'g': (58, [bowl(), rect(44, -4, S, X+4), seg(31, -4, 27, 13, 200, 360)]),
 'm': (80, [rect(0, 0, S, X), seg(23.5, 32.5, 23.5, 9.5, 0, 180), rect(33, 0, S, 32.5),
            seg(56.5, 32.5, 23.5, 9.5, 0, 180), rect(66, 0, S, 32.5)]),
 'r': (50, [rect(0, 0, S, X), seg(36, 34, 22, 8, 50, 180)]),
 'i': (14, [rect(0, 0, S, X), circle(7, 72.5, 8.5)]),
 'y': (58, [poly([(0,X),(15.5,X),(35,6),(20,6)]), poly([(42.5,X),(58,X),(23,-24),(7.5,-24)])]),
 'B': (56, [rect(0,0,S,C), rect(0,C-12,32,12), rect(0,37,32,12), seg(32,57.5,20.5,8.5,-90,90),
            rect(0,0,34,12), seg(34,21.5,21.5,9.5,-90,90)]),
 'U': (62, [rect(0,30,S,C-30), rect(48,30,S,C-30), seg(31,30,31,17,180,360)]),
 'F': (50, [rect(0,0,S,C), rect(0,C-12,50,12), rect(0,34,44,12)]),
 'O': (82, [ring(41, 39, 41, 27)]),
 'C': (76, [seg(41, 39, 41, 27, 42, 318)]),
 'E': (52, [rect(0,0,S,C), rect(0,C-12,52,12), rect(0,34,46,12), rect(0,0,52,12)]),
 'R': (60, [rect(0,0,S,C), rect(0,C-12,32,12), rect(0,32,32,12), seg(32,56,22,10,-90,90),
            poly([(24,36),(40,36),(60,0),(44,0)])]),
 ' ': (24, []),
}
KERN = {('T','e'): -5, ('r','i'): -2, ('B','r'): 0, ('i','d'): -1, ('b','y'): -2, ('F','O'): -4,
        ('C','E'): -1, ('O','R'): 0, ('R','C'): -2, ('U','F'): 0}
def word(text, gap=9):
    parts, x = [], 0.0
    for i, ch in enumerate(text):
        if i: x += gap + KERN.get((text[i-1], ch), 0)
        w, shapes = G[ch]
        parts.append((x, shapes)); x += w
    return parts, x
def word_svg(text, tx, ty, sc, fill, gap=9, accent=None):
    """accent=(index, colour) paints one letter differently, e.g. UFORCE's red U."""
    parts, _ = word(text, gap)
    out = []
    letters = [(i, ch) for i, ch in enumerate(text)]
    for (i, _ch), (ox, shapes) in zip(letters, parts):
        if accent and i == accent[0] and shapes:
            d = ''.join(p for p, _ in shapes)
            out.append(f'<path fill="{accent[1]}" d="{d}" transform="translate({f(tx+ox*sc)} {f(ty)}) scale({sc})"/>')
            continue
        if shapes:  # one path per letter: parts share a winding, so joins render without seams
            d = ''.join(p for p, _ in shapes)
            out.append(f'<path d="{d}" transform="translate({f(tx+ox*sc)} {f(ty)}) scale({sc})"/>')
    return f'<g fill="{fill}">' + ''.join(out) + '</g>'

# ---------- the symbol: two mecanum wheels, rollers mirrored ----------
def wheel(cx, cy, R, ang, n, gap):
    a = math.radians(ang); ux, uy = math.cos(a), -math.sin(a); nx, ny = -uy, ux
    Q = lambda d, t: (cx + nx*d + ux*t, cy + ny*d + uy*t)
    w = (2*R - (n-1)*gap) / n; out = []
    for i in range(n):
        d1 = -R + i*(w+gap) + .01; d2 = d1 + w - .02
        t1, t2 = math.sqrt(R*R-d1*d1), math.sqrt(R*R-d2*d2)
        A, B, Cc, D = Q(d1,-t1), Q(d1,t1), Q(d2,t2), Q(d2,-t2)
        out.append(f'M{f(A[0])} {f(A[1])}L{f(B[0])} {f(B[1])}A{R} {R} 0 0 1 {f(Cc[0])} {f(Cc[1])}'
                   f'L{f(D[0])} {f(D[1])}A{R} {R} 0 0 1 {f(A[0])} {f(A[1])}Z')
    return ''.join(out)
def symbol_paths(left, right, small=False, dx=0, dy=0, k=1.0):
    n, gap = (3, 12) if small else (4, 7)
    R, cy = 56*k, 128*k + dy   # 57: slight overshoot so the circles feel as big as a square would
    L = wheel(dx + 67*k, cy, R, 45, n, gap*k); Rr = wheel(dx + 189*k, cy, R, -45, n, gap*k)
    return f'<path fill="{left}" d="{L}"/><path fill="{right}" d="{Rr}"/>'

def svg(w, h, body, title, bg=None):
    b = f'<rect width="{w}" height="{h}" fill="{bg}"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}"><title>{title}</title>{b}{body}</svg>\n'
def save(name, text):
    with open(os.path.join(OUT, name), 'w') as fh: fh.write(text)

SCHEMES = {  # name: (left wheel, right wheel, wordmark, endorsement, background)
 'colour':      (RED, INK, INK, '#5A5A5A', None),
 'colour-dark': (RED, WHITE, WHITE, '#A8A8A8', None),
 'black':       (INK, INK, INK, INK, None),
 'white':       (WHITE, WHITE, WHITE, WHITE, None),
 'red':         (RED, RED, RED, RED, None),
}
WM = 0.86           # wordmark scale: cap height 67
EN = 0.36           # endorsement scale
def lockups():
    _, wm_w = word('TeamBridge'); _, en_w = word('by UFORCE', 10)
    for key, (l, r, ink, en, bg) in SCHEMES.items():
        title = 'TeamBridge by UFORCE'
        ua = (3, RED) if key.startswith('colour') else None  # echo UFORCE's red U
        # symbol-only (256 square)
        save(f'symbol-{key}.svg', svg(256, 256, symbol_paths(l, r), 'TeamBridge', bg))
        save(f'symbol-small-{key}.svg', svg(256, 256, symbol_paths(l, r, True), 'TeamBridge', bg))
        # horizontal: symbol 256 high, wordmark baseline aligned to wheel centre + endorsement below
        x0 = 280; W = int(x0 + wm_w*WM + 24)
        body = symbol_paths(l, r) + word_svg('TeamBridge', x0, 146, WM, ink) + word_svg('by UFORCE', x0 + 2, 196, EN, en, 10, ua)
        save(f'horizontal-{key}.svg', svg(W, 256, body, title, bg))
        # compact horizontal: larger endorsement, for headers and other small on-screen uses
        body = symbol_paths(l, r) + word_svg('TeamBridge', x0, 140, WM, ink) + word_svg('by UFORCE', x0 + 2, 210, 0.54, en, 10, ua)
        save(f'horizontal-compact-{key}.svg', svg(W, 256, body, title, bg))
        # stacked: symbol on top, centred wordmark, endorsement
        SW = int(wm_w*WM + 64); cx = SW/2; k = 1.25; cy = 24 + 56*k
        body = (symbol_paths(l, r, dx=cx-128*k, dy=cy-128*k, k=k) + word_svg('TeamBridge', cx - wm_w*WM/2, cy+56*k+97, WM, ink)
                + word_svg('by UFORCE', cx - en_w*EN/2, cy+56*k+147, EN, en, 10, ua))
        save(f'stacked-{key}.svg', svg(SW, int(cy+56*k+174), body, title, bg))
        # wordmark only
        WW = int(wm_w*WM + 16)
        body = word_svg('TeamBridge', 8, 76, WM, ink) + word_svg('by UFORCE', 10, 108, EN, en, 10, ua)
        save(f'wordmark-{key}.svg', svg(WW, 120, body, title, bg))
def icons():
    os.makedirs(os.path.join(OUT, 'web'), exist_ok=True)
    # app icon: small cut, red + white wheels on an ink tile (512, iOS/Android masks round the corners further)
    k = 1.5; body = f'<rect width="512" height="512" rx="112" fill="{INK}"/>' + symbol_paths(RED, WHITE, True, dx=256-128*k, dy=256-128*k, k=k)
    save('web/app-icon.svg', svg(512, 512, body, 'TeamBridge'))
    # maskable: full-bleed tile, mark inside the 80 % safe zone
    k = 1.25; body = f'<rect width="512" height="512" fill="{INK}"/>' + symbol_paths(RED, WHITE, True, dx=256-128*k, dy=256-128*k, k=k)
    save('web/maskable.svg', svg(512, 512, body, 'TeamBridge'))
    # favicon: tile so the black wheel survives dark browser tabs
    k = 0.122; body = f'<rect width="32" height="32" rx="7" fill="{INK}"/>' + symbol_paths(RED, WHITE, True, dx=16-128*k, dy=16-128*k, k=k)
    save('web/favicon.svg', svg(32, 32, body, 'TeamBridge'))

if __name__ == '__main__':
    lockups(); icons()
