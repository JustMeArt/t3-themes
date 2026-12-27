"""A black hole as dim pixel-art PNGs for the T3 Code theme. Stdlib only.
A disk with a lensed halo (the back of the disk bent over and under the hole).
Animation: the disk turns and dust spirals in, as a seamless loop of N frames laid out in a COLS x ROWS
sprite sheet (per variant, default 12 x 8) that theme CSS steps through. The disk repeats M times around, so turning it by 1/M of a
circle gives the same picture again; that is what makes the loop seamless.
Usage: python3 blackhole_bg.py renders/NAME  (make the folder first) -> per variant: blackhole_<name>.png (still) and _anim.png (sheet)."""
import math, random, struct, sys, zlib

W, H, P, BG = 480, 270, 4, 6           # canvas pixels; stills are scaled up P times (1920x1080)
M = 12                                  # disk repeats M times around

C4 = dict(size=.22, x=.74, y=.5, tilt=-.32, squash=.18, reach=4.6, dim=.38)
R3 = {**C4, 'x': .88, 'y': .55, 'dim': .22}
VARIANTS = {   # Round 4: R3 with more frames. cols x rows = frames; the CSS plays them all in 12 s
    'r3-192f': {**R3, 'cols': 16, 'rows': 12},   # 16 fps
}
VARIANTS = {   # Round 5: r3-192f with slower dust. pull = loops a dust pixel takes to fall in (was 0.5-1)
    'pull3': {**VARIANTS['r3-192f'], 'pull': 3},
    'pull5': {**VARIANTS['r3-192f'], 'pull': 5},
    'pull8': {**VARIANTS['r3-192f'], 'pull': 8},
}
PULL8 = VARIANTS['pull8']   # round 5 pick; base of the later rounds
X1 = {**PULL8, 'extras': 'sparkle galaxy'}   # round 6 'x1-stars'
VARIANTS = {   # Round 7: other galaxies. extras token galaxy=<style>
    'g1-spiral':     X1,
    'g2-barred':     {**PULL8, 'extras': 'sparkle galaxy=barred'},
    'g3-elliptical': {**PULL8, 'extras': 'sparkle galaxy=elliptical'},
    'g4-pinwheel':   {**PULL8, 'extras': 'sparkle galaxy=pinwheel'},
    'g5-edgeon':     {**PULL8, 'extras': 'sparkle galaxy=edgeon'},
}
G3 = VARIANTS['g3-elliptical']   # round 7 pick
VARIANTS = {   # Round 8: slower dust (pull 8 -> 16) and an effect on the galaxies (gfx=<effect>)
    'e1-breathe': {**G3, 'pull': 16, 'extras': G3['extras'] + ' gfx=breathe'},
    'e2-orbit':   {**G3, 'pull': 16, 'extras': G3['extras'] + ' gfx=orbit'},
    'e3-flash':   {**G3, 'pull': 16, 'extras': G3['extras'] + ' gfx=flash'},
    'e4-shimmer': {**G3, 'pull': 16, 'extras': G3['extras'] + ' gfx=shimmer'},
    'p12':        {**G3, 'pull': 12},
    'p24':        {**G3, 'pull': 24},
    'e3-p24':     {**G3, 'pull': 24, 'extras': G3['extras'] + ' gfx=flash'},   # round 8 pick
}
E3P24 = VARIANTS['e3-p24']
VARIANTS = {   # Round 9: slower disk. rep = how often the disk pattern repeats around; it turns rep/12 times slower
    'rot-half':    {**E3P24, 'rep': 24},   # round 9 pick
    'rot-third':   {**E3P24, 'rep': 36},
    'rot-quarter': {**E3P24, 'rep': 48},
}
ROT = VARIANTS['rot-half']   # round 9 pick
WARM, COOL, OUTER = (1.5, .88, .35), (.89, .95, 1.52), (1.4, .67, 1.63)   # amber, blue-violet, magenta; each keeps the grey's brightness
VARIANTS = {   # Round 10: colour. tint = (warm near the hole, cool on the left side[, magenta on the outer disk])
    'c1-warm-disk': {**ROT, 'tint': (.85, 0)},
    'c2-cool-warm': {**ROT, 'tint': (.85, .75)},
    'c3-cool-warm-haze': {**ROT, 'tint': (.85, .75), 'extras': ROT['extras'] + ' nebula'},
    'c4-gold-to-purple': {**ROT, 'tint': (.9, .75, .8)},   # round 10 pick
}
VARIANTS = {   # Round 11: palettes. stops = disk colour by distance from the hole (in hole radii), fading to `far` after
               # the last stop; left = colour of the left side; bg = background; gain = extra brightness on the disk
    'k1-vivid':      {**ROT, 'pal': dict(stops=[(1, 'ffb347'), (2.2, 'ff7a3c'), (3.5, 'd14fd6'), (5, '7d5cff')], left=('b6a4ff', .6), gain=1.35)},
    'k2-white-hot':  {**ROT, 'pal': dict(stops=[(1, 'fff1d6'), (1.8, 'ffc04d'), (2.8, 'ff7b39'), (4.5, 'a64dff')], left=('9fb4ff', .5), gain=1.25)},
    'k3-indigo':     {**ROT, 'pal': dict(stops=[(1, 'ffb347'), (2.4, 'e0703a'), (4, 'b04fe0')], left=('9d8cff', .85), bg=(8, 6, 17), gain=1.2)},
    'k4-teal-gold':  {**ROT, 'pal': dict(stops=[(1, 'ffd27a'), (2.5, 'ffab40'), (4.5, 'e8873a')], left=('4fd1c5', .85), bg=(4, 10, 11), gain=1.2)},
    'k5-dusk':       {**ROT, 'pal': dict(stops=[(1, 'ffcf8a'), (2.2, 'ff8a6b'), (3.6, 'e26ba6'), (5, '8a6bff')], left=('ff9fc4', .45), bg=(9, 6, 10), gain=1.3)},
}
BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]   # ordered dither, for a pixel-art look

def extras_layer(names, base, ecx, ecy):
    """Static extras drawn into base; returns moving(img, t) for the animated ones. Light comes from the hole (ecx, ecy).
    Grey values here are final (not scaled by the black hole's dim), kept low so text stays readable."""
    rnd = random.Random(11)
    def put(img, px, py, g):
        if 0 <= px < W and 0 <= py < H: i = py * W + px; img[i] = max(img[i], int(g))
    def dither(px, py, v, lo, hi):   # v in 0..1 -> lo or hi grey, by the Bayer threshold
        return hi if v * 16 > BAYER[py % 4][px % 4] + .5 else lo
    if 'nebula' in names:            # value-noise cloud, strongest on the left, dithered to 2 greys
        nrnd = random.Random(5)      # own generator, so adding the nebula leaves the stars where they are
        grid = [[nrnd.random() for _ in range(25)] for _ in range(15)]
        def noise(u, v):
            i, j = int(u), int(v); fu, fv = u - i, v - j; fu, fv = fu * fu * (3 - 2 * fu), fv * fv * (3 - 2 * fv)
            g = lambda a, b: grid[b % 15][a % 25]
            return (g(i, j) * (1 - fu) + g(i + 1, j) * fu) * (1 - fv) + (g(i, j + 1) * (1 - fu) + g(i + 1, j + 1) * fu) * fv
        for py in range(H):
            for px in range(W):
                n = noise(px / 40, py / 40) * .6 + noise(px / 17 + 7, py / 17 + 3) * .3 + noise(px / 7, py / 7) * .1
                v = max(0, n - .44) * 4.5 * max(0, 1 - px / (W * .6)) ** 1.5 * (.3 + .7 * math.sin(math.pi * py / H))
                lv = min(3, v * 3)        # 0..3 steps of 6 grey above the background, dithered between steps
                if lv > 0: put(base, px, py, BG + 6 * int(lv) + (6 if (lv % 1) * 16 > BAYER[py % 4][px % 4] + .5 else 0))
    jit = [rnd.random() for _ in range(306)] if any(n.startswith('galaxy') for n in names) else []   # round 6 drew these here
    if 'planet' in names:            # ringed planet lit from the hole's side, dithered shading, plus a moon
        for (px0, py0, pr, ring) in ((W * .2, H * .3, 18, 1), (W * .32, H * .19, 5, 0)):
            lx, ly = ecx - px0, ecy - py0; ln = math.hypot(lx, ly); lx, ly = lx / ln, ly / ln
            ring_pts = []
            if ring:
                for i in range(900):
                    a = i / 900 * 6.283; rr = pr * (1.5 + (i % 3) * .14)
                    ring_pts.append((round(px0 + rr * math.cos(a) * .97 - rr * math.sin(a) * .3 * .25),
                                     round(py0 + rr * math.cos(a) * .25 + rr * math.sin(a) * .3 * .97), math.sin(a) > 0))
                for x_, y_, fr in ring_pts:
                    if not fr: put(base, x_, y_, 34)
            for y_ in range(int(py0 - pr), int(py0 + pr) + 1):
                for x_ in range(int(px0 - pr), int(px0 + pr) + 1):
                    dx, dy = (x_ + .5 - px0) / pr, (y_ + .5 - py0) / pr
                    if dx * dx + dy * dy > 1: continue
                    dz = math.sqrt(1 - dx * dx - dy * dy); lit = max(0, dx * lx + dy * ly + dz * .35)
                    band = .85 + .15 * math.sin(dy * 9) if ring else 1
                    if 0 <= x_ < W and 0 <= y_ < H: base[y_ * W + x_] = dither(x_, y_, min(1, lit * band * 1.6) % 1.0001,
                        *((8, 22) if lit * band < .45 else (22, 44)))
            for x_, y_, fr in ring_pts:
                if fr: put(base, x_, y_, 40)
    sparkles = []
    if 'sparkle' in names:           # bigger plus-shaped stars that twinkle a whole number of times per loop
        for _ in range(26):
            sx = round(rnd.random() ** 1.4 * W * .72); sy = rnd.randrange(H)
            sparkles.append((sx, sy, rnd.choice((1, 1, 2, 3)), rnd.random(), rnd.choice((1, 2, 3)), 40 + rnd.random() * 45))
    style = next((n.partition('=')[2] or 'spiral' for n in names if n.startswith('galaxy')), None)
    fx = next((n.partition('=')[2] for n in names if n.startswith('gfx=')), '')   # effect on the elliptical galaxies
    def glow(img, gx, gy, rx, ry, tl, peak, o=0):     # soft dithered blob, in steps of 6 grey; o shifts the dither
        c, s_ = math.cos(tl), math.sin(tl)
        for py in range(int(gy - rx - 1), int(gy + rx + 2)):
            for px in range(int(gx - rx - 1), int(gx + rx + 2)):
                dx, dy = px - gx, py - gy; u, v = (dx * c + dy * s_) / rx, (-dx * s_ + dy * c) / ry
                lv = peak * math.exp(-3 * (u * u + v * v)) / 6
                if lv > .05 and 0 <= px < W and 0 <= py < H:
                    put(img, px, py, BG + 6 * int(lv) + (6 if (lv % 1) * 16 > BAYER[(py + o) % 4][(px + o) % 4] + .5 else 0))
    def galaxy(img, t, gx, gy, gr, tl, sq, off):   # jit[off + ...]: random offsets, shared by all arms except in 'spiral'
        c, s_ = math.cos(tl), math.sin(tl)
        def pt(r, a, g):
            dx, dy = r * math.cos(a), r * math.sin(a) * sq
            put(img, round(gx + dx * c - dy * s_), round(gy + dx * s_ + dy * c), g)
        if style == 'spiral':                          # round 6: two thin arms
            for arm in (0, math.pi):
                for i in range(int(gr * 9)):
                    th = i / (gr * 9) * 3.4; pt(gr * th / 3.4 + jit[off + (arm > 0) * int(gr * 9) + i] * .8, th + arm, 55 - th * 9)
            put(img, round(gx), round(gy), 80)
        elif style == 'barred':                        # straight bar through a glowing core, arms from its ends
            glow(img, gx, gy, gr * .45, gr * .45 * sq, tl, 30)
            for i in range(int(gr * 1.2)): pt(-gr * .45 + i / (gr * 1.2) * gr * .9, 0, 60)
            for arm in (0, math.pi):
                for i in range(int(gr * 10)):
                    th = i / (gr * 10) * 3.0; pt(gr * (.45 + .55 * th / 3.0) + jit[(off + i) % len(jit)] * .9, th + arm, 62 - th * 12)
        elif style == 'elliptical':                    # no arms, just a soft oval glow with a bright middle
            peak, core, o = 42, 75, 0
            if fx == 'breathe': peak *= 1 + .3 * math.sin(6.283 * (t + off / 400)); core = 75 + 25 * math.sin(6.283 * (t + off / 400))
            if fx == 'shimmer': o = int(t * 48) % 4                     # dither crawls, 4 steps a second
            glow(img, gx, gy, gr * 1.1, gr * 1.1 * sq * 1.3, tl, peak, o)
            put(img, round(gx), round(gy), core)
            if fx == 'orbit':                          # small star clusters going round, once or twice per loop
                for k, (rr, a0, sp) in enumerate(((1.5, 0, 1), (1.9, 2.1, -1), (1.3, 4, 2), (2.2, 5.2, 1))):
                    a = a0 + 6.283 * sp * t; dx, dy = gr * rr * math.cos(a), gr * rr * math.sin(a) * sq * 1.3
                    put(img, round(gx + dx * c - dy * s_), round(gy + dx * s_ + dy * c), 60 if k % 2 else 48)
            if fx == 'flash':                          # once per loop the core flares up like a supernova and fades
                u = (t - (.2 if off == 0 else .65)) % 1
                if u < .12:
                    b = 150 * (1 - u / .12)
                    for d in range(0, 5):
                        for ox, oy in ((d, 0), (-d, 0), (0, d), (0, -d)): put(img, round(gx) + ox, round(gy) + oy, b * (1 - d / 5))
        elif style == 'pinwheel':                      # four identical arms, a quarter turn per loop (seamless)
            glow(img, gx, gy, gr * .4, gr * .4 * sq, tl, 28)
            for arm in range(4):
                for i in range(int(gr * 7)):
                    th = i / (gr * 7) * 2.6; pt(gr * (.25 + .75 * th / 2.6) + jit[(off + i) % len(jit)] * .7, th + arm * math.pi / 2 - t * math.pi / 2, 58 - th * 13)
        elif style == 'edgeon':                        # seen from the side: a thin needle with a bulge and a dark lane
            glow(img, gx, gy, gr * .5, gr * .32, tl, 34)
            for i in range(int(gr * 6)):
                x_ = (i / (gr * 6) * 2 - 1) * gr * 1.5; g = 58 * (1 - abs(x_) / (gr * 1.5)) ** .7
                put(img, round(gx + x_ * c), round(gy + x_ * s_) - 1, g); put(img, round(gx + x_ * c), round(gy + x_ * s_) + 1, g * .8)
    def moving(img, t):
        if style:
            big = style != 'spiral'                    # the new styles are drawn a bit larger
            for gx, gy, gr, tl, off in ((W * .12, H * .78, 14 if big else 11, .5, 0), (W * .44, H * .14, 8 if big else 6, -.9, 198)):
                galaxy(img, t, gx, gy, gr, tl, .8 if style == 'pinwheel' else .45, off)
        for sx, sy, size, ph, cyc, g in sparkles:
            b = g * (.45 + .55 * (.5 + .5 * math.cos(6.283 * (cyc * t + ph))))
            put(img, sx, sy, b)
            for d in range(1, size + 1):
                for ox, oy in ((d, 0), (-d, 0), (0, d), (0, -d)): put(img, sx + ox, sy + oy, b * (1 - d / (size + 1)) * .8)
        if 'comet' in names and .3 <= t < .42:   # one shooting star per loop, top left, gone outside this window
            u = (t - .3) / .12; hx, hy = W * (.05 + .4 * u), H * (.08 + .16 * u)
            for k in range(18): put(img, round(hx - k * 2.2), round(hy - k * .88), 90 * (1 - k / 18) * min(1, (1 - u) * 4))
    moving.sparkles = sparkles                        # for blackhole_svg.py
    return moving

def png(path, w, h, rows, rgb=False):   # rows of bytes; rgb: 3 bytes a pixel, else 1 (grey)
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2 if rgb else 0, 0, 0, 0))
                           + chunk(b'IDAT', zlib.compress(b''.join(b'\0' + bytes(r) for r in rows), 9)) + chunk(b'IEND', b''))

def scene(size, x, y, tilt, squash, reach, dim, pull=0, extras='', rep=M, core='', cslow=1):   # rep: disk repeats; more = slower turning
    # core: what fills the hole (round 16): glow, stars, infall, rings; space-separated. cslow: stars and infall
    # cslow times slower, still seamless (stars repeat cslow times around, infall pixels in chains like `pull`)
    """Returns frame(t) -> bytearray W*H, for t in [0, 1); frame(0) == frame(1)."""
    random.seed(7)
    cx, cy, R = round(W * x), round(H * y), max(8, round(min(W, H) * size))
    co, si = math.cos(tilt), math.sin(tilt)
    k = reach / 3.45
    bands = [(1.25, 1.75, 1, 3), (1.9, 2.3, .8, 2), (2.45, 2.75, .6, 2), (2.9, 3.1, .45, 1), (3.3, 3.45, .3, 1)]  # last: turns per loop
    bands = [(1.25 + (a - 1.25) * k, 1.25 + (b - 1.25) * k, d, n) for a, b, d, n in bands]

    def at(r, a, s=None):
        s = s if s is not None else min(1, squash + max(0, r / R - reach - .5) * .07)
        dx, dy = r * math.cos(a), r * math.sin(a) * s
        return round(cx + dx * co - dy * si), round(cy + dx * si + dy * co), math.sin(a) < 0

    base = bytearray([BG]) * (W * H)                  # everything that doesn't move
    def put(img, px, py, g):
        if 0 <= px < W and 0 <= py < H:
            i = py * W + px; img[i] = max(img[i], BG, int(g * dim))
    for _ in range(W * H // 140): put(base, random.randrange(W), random.randrange(H), 25 + random.random() * 55)  # stars
    for _ in range(R * R * 6):                        # faint haze
        r, a = R * (1 + random.random() ** 2 * 2.2), random.random() * 6.283
        put(base, round(cx + r * math.cos(a)), round(cy + r * math.sin(a)), 70 - (r / R - 1) * 28)
    jx, jy = math.sin(tilt), -math.cos(tilt)          # jets along the disk's axis
    for i in range(int(R * 3.4)):
        g = 200 - i * 160 / (R * 3.4)
        put(base, cx + round(i * jx), cy + round(i * jy), g); put(base, cx - round(i * jx), cy - round(i * jy), g)
    moving = extras_layer(extras.split(), base, cx, cy)
    shadow = [py * W + px for py in range(H) for px in range(W) if (px - cx + .5) ** 2 + (py - cy + .5) ** 2 <= R * R]
    edge = {(round(cx + math.cos(a / R * .5) * (R + .6)), round(cy + math.sin(a / R * .5) * (R + .6))) for a in range(int(6.283 * R / .5) + 1)}

    rmax = R * (reach - .5) + max(W, H) * .9
    if pull:   # slow pull, still seamless: `pull` pixels share one spiral, evenly spaced, and each moves one gap per
               # loop, so at the end of the loop every pixel sits where the one ahead of it started
        dust = [((p0 + j / pull) % 1, a0, 1 / pull) for p0, a0 in
                ((random.random(), random.random() * 6.283) for _ in range(W * H // 90 // pull)) for j in range(pull)]
    else:
        dust = [(random.random(), random.random() * 6.283, random.choice((1, 2))) for _ in range(W * H // 90)]
    halo = [(random.random() ** 2.5, random.random() * 6.283 / rep) for _ in range(int(R * 40 / rep))]
    disk = [(R * (a0 + random.random() * (b0 - a0)), random.random() * 6.283 / rep, 150 + random.random() * 105 * d, n)
            for a0, b0, d, n in bands for _ in range(int(260 * d * (b0 - a0) * R / 2 / rep))]

    bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
    cores = core.split()
    glow = [(i, g) for i in shadow for d in [math.hypot(i % W - cx + .5, i // W - cy + .5) / R]
            for g in [150 * d ** 4] if g * dim / 34 > bayer[(i // W % 4) * 4 + i % 4] / 16] if 'glow' in cores else []
    lstars = [(r, a + 6.283 * j / cslow, g) for r, a, g in ((random.random() ** .5 * .95, random.random() * 6.283, 50 + random.random() * 90)
              for _ in range(R * R // 12 // cslow)) for j in range(cslow)]
    infall = [((p0 + j / cslow) % 1, a0) for p0, a0 in ((random.random(), random.random() * 6.283) for _ in range(R * 12 // cslow)) for j in range(cslow)]
    def inner(img, t):                                # only ever writes inside the shadow
        def lit(px, py, g):
            if (px - cx + .5) ** 2 + (py - cy + .5) ** 2 <= R * R: img[py * W + px] = max(img[py * W + px], BG, int(g * dim))
        for i, g in glow: img[i] = max(BG, int(g * dim * 1.6))
        if 'stars' in cores:                          # the sky behind, bent round: turns once per loop, faster inside
            for r, a, g in lstars:
                a += 6.283 * t * (1 if r > .5 else 2) / cslow; lit(round(cx + r * R * math.cos(a)), round(cy + r * R * math.sin(a)), g)
        if 'infall' in cores:                         # dust past the horizon, spiralling to the centre and fading
            for p0, a0 in infall:
                f = (p0 - t / cslow) % 1; r = R * f; a = a0 + 6 * (1 - f) ** 2; ex, ey = r * math.cos(a), r * math.sin(a) * .55
                lit(round(cx + ex * co - ey * si), round(cy + ex * si + ey * co), 40 + 150 * f)
        if 'rings' in cores:                          # photon rings, dashed, turning opposite ways
            for rr, g, n in ((.9, 150, 1), (.78, 90, -1), (.66, 50, 2)):
                for k in range(int(6.283 * R * rr * 1.5)):
                    a = k / (R * rr * 1.5)
                    if math.sin(a * rep / 2 - 6.283 * n * t * rep / 2) > .2:
                        lit(round(cx + R * rr * math.cos(a)), round(cy + R * rr * math.sin(a)), g)

    def frame(t):
        img = bytearray(base); moving(img, t)
        for p0, a0, kd in dust:                       # falls in, faster near the hole, then starts again far out
            f = (p0 - t * kd) % 1; r = R * 1.1 + (rmax - R * 1.1) * f * f
            px, py, _b = at(r, a0 + 9 * (1 - f) ** 2); put(img, px, py, min(255, 45 + 900 / (r / R) ** 2))
        for tt, a0 in halo:                           # lensed back of the disk, turning with the inner band
            r = R * (1.1 + tt * .7)
            for j in range(rep):
                a = a0 + 6.283 * (j + 3 * t) / rep; ex, ey = r * math.cos(a), r * math.sin(a) * .92
                put(img, round(cx + ex * co - ey * si), round(cy + ex * si + ey * co), 230 - tt * 120)
        front = []
        for r, a0, g, n in disk:                      # inner bands turn more times per loop
            for j in range(rep):
                px, py, back = at(r, a0 + 6.283 * (j + n * t) / rep)
                put(img, px, py, g) if back else front.append((px, py, g))
        for i in shadow: img[i] = 0
        inner(img, t)
        for px, py in edge: put(img, px, py, 235)
        for px, py, g in front:                       # front half covers the shadow
            if 0 <= px < W and 0 <= py < H: img[py * W + px] = max(BG, int(g * dim))
        return img
    frame.parts = dict(cx=cx, cy=cy, R=R, base=base, moving=moving, dust=dust, halo=halo, disk=disk, rmax=rmax,
                       lstars=lstars, infall=infall)   # for blackhole_svg.py
    return frame

def colouriser(opts, warm, cool, outer=0):
    """Returns grey frame -> RGB bytes. Each pixel's colour mixes WARM (near the hole) and COOL (left side) by position;
    the background grey stays neutral. Mixes are quantised to 16 x 16 zones, each with a lookup table per grey value."""
    cx, cy, R = round(W * opts['x']), round(H * opts['y']), max(8, round(min(W, H) * opts['size']))
    tables = {}
    def table(zw, zc, zo):
        w, c, o = zw / 15, zc / 15, zo / 15
        mix = [1 + w * (wv - 1) + c * (cv - 1) + o * (ov - 1) for wv, cv, ov in zip(WARM, COOL, OUTER)]
        return [bytes((g, g, g)) if g <= BG else bytes(min(255, round(g * m)) for m in mix) for g in range(256)]
    zone = []
    for py in range(H):
        for px in range(W):
            d = math.hypot(px - cx, py - cy) / R
            o = outer * max(0, min(1, (d - 1.6) / 1.6))                    # outer disk turns magenta...
            w = warm * max(0, min(1, 1 - (d - 1) / (2.4 if outer else 3.8))) ** .8 * (1 - o)   # ...inner stays gold
            c = cool * max(0, min(1, 1 - px / (W * .62))) * (1 - w - o * (1 - min(1, px / (W * .62))))
            o *= max(0, min(1, 1 - (d - 4.5) / 2))                         # and fades out past the disk
            k = (round(w * 15), round(max(0, c) * 15), round(o * 15))
            if k not in tables: tables[k] = table(*k)
            zone.append(tables[k])
    return lambda img: b''.join(t[g] for t, g in zip(zone, img))

def palette_colouriser(opts, stops, left=('ffffff', 0), bg=(BG, BG, BG), gain=1, far='ffffff'):
    """Like colouriser, with a free palette (see round 11). Colours are scaled to keep the grey's brightness, then the
    disk part gets `gain`. The colour is added on top of `bg`, so a lighter background never darkens faint pixels."""
    cx, cy, R = round(W * opts['x']), round(H * opts['y']), max(8, round(min(W, H) * opts['size']))
    def mul(h):
        rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]; l = .3 * rgb[0] + .59 * rgb[1] + .11 * rgb[2]
        return [v / l for v in rgb]
    stops = [(d, mul(h)) for d, h in stops] + [(stops[-1][0] + 2, mul(far))]
    lcol, lstr = mul(left[0]), left[1]
    def disk(d):                                   # (colour, weight of the disk colour)
        if d <= stops[0][0]: return stops[0][1], 1
        for (d0, c0), (d1, c1) in zip(stops, stops[1:]):
            if d <= d1:
                f = (d - d0) / (d1 - d0); return [a + (b - a) * f for a, b in zip(c0, c1)], 1 - (f if d1 == stops[-1][0] else 0)
        return stops[-1][1], 0
    tables, zone = {}, []
    for py in range(H):
        for px in range(W):
            col, w = disk(math.hypot(px - cx, py - cy) / R)
            c = lstr * max(0, min(1, 1 - px / (W * .62))) * (1 - w)
            mix = [(dv * w + 1 - w) * (1 - c) + lv * c for dv, lv in zip(col, lcol)]
            g_ = 1 + (gain - 1) * w
            k = tuple(round(m * g_ * 20) for m in mix)
            if k not in tables:
                tables[k] = [b'\0\0\0' if g == 0 else bytes(min(255, round(b + max(0, g - BG) * m / 20)) for b, m in zip(bg, k)) for g in range(256)]
            zone.append(tables[k])
    return lambda img: b''.join(t[g] for t, g in zip(zone, img))

def hexrgb(h): return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
def P_(stops, left, bg, gain=1.5): return {**ROT, 'pal': dict(stops=list(zip((1, 2.2, 3.4, 4.8), stops)), left=left, bg=hexrgb(bg), gain=gain)}
VARIANTS = {   # Round 12: palettes after well-known editor themes (their darkest background shade), plus a few odd pairings
    't1-catppuccin': P_(['fab387', 'f5c2e7', 'cba6f7', '89b4fa'], ('b4befe', .7), '11111b'),
    't2-tokyo-night': P_(['ff9e64', 'bb9af7', '7aa2f7', '7dcfff'], ('7dcfff', .7), '16161e'),
    't3-dracula':    P_(['ffb86c', 'ff79c6', 'bd93f9', 'bd93f9'], ('50fa7b', .6), '191a21'),
    't4-gruvbox':    P_(['fabd2f', 'fe8019', 'fb4934', 'd3869b'], ('8ec07c', .7), '1d2021'),
    't5-nord':       P_(['ebcb8b', 'd08770', 'b48ead', '81a1c1'], ('88c0d0', .7), '1c2028'),
    't6-rose-pine':  P_(['f6c177', 'ebbcba', 'eb6f92', 'c4a7e7'], ('9ccfd8', .7), '191724'),
    't7-koi-green':  P_(['e6c384', 'a7c080', '83c092', '7fbbb3'], ('83c092', .8), '0b1512'),
    't8-coral-mint': P_(['ff6f61', 'ffd166', '06d6a0', '118ab2'], ('06d6a0', .6), '0d0d12'),   # round 12 pick, kept after rounds 13-15
    't9-lime-violet': P_(['c6ff6b', '9be564', '9b5de5', 'f15bb5'], ('f15bb5', .5), '0c0a12'),
}
T8 = VARIANTS['t8-coral-mint']   # the kept colours; base of rounds 16-18
VARIANTS = {   # Round 13: coral and mint with the mint pushed toward ice (blue-green)
    'i1-turquoise': P_(['ff6f61', 'ffd166', '3ddbd9', '118ab2'], ('3ddbd9', .6), '0d0d12'),
    'i2-ice-cyan':  P_(['ff6f61', 'ffd166', '64e8f0', '118ab2'], ('64e8f0', .6), '0d0d12'),
    'i3-mint-to-ice': P_(['ff6f61', 'ffd166', '2ee6c0', '4cc9f0'], ('9bf6ff', .6), '0d0d12'),
}
VARIANTS = {   # Round 14: dark blue (near the hole) to mint (outer disk) instead of coral to mint
    'b1-navy-mint':     P_(['1e3a8a', '2563eb', '14b8a6', '06d6a0'], ('06d6a0', .6), '0d0d12'),
    'b2-azure-mint':    P_(['0b3d91', '1f78d1', '3ddbd9', '6ef3c5'], ('6ef3c5', .6), '0d0d12'),   # round 14 pick (blue too strong)
    'b3-indigo-mint':   P_(['3a0ca3', '4361ee', '4cc9f0', '06d6a0'], ('06d6a0', .6), '0a0d1a'),   # bluish background
    'b4-mint-to-navy':  P_(['06d6a0', '2ee6c0', '2563eb', '1e3a8a'], ('2563eb', .6), '0d0d12'),   # reversed: mint inside
}
VARIANTS = {   # Round 15: softer blue (as mellow as the coral was), mint from the second stop on
    'm1-steel-mint':     P_(['6c9bd2', '5ec8c8', '6ef3c5', '06d6a0'], ('6ef3c5', .6), '0d0d12'),   # round 15 pick (blackhole-m1-steel-mint)
    'm2-periwinkle-mint': P_(['7aa2f7', '6ef3c5', '06d6a0', '118ab2'], ('06d6a0', .6), '0d0d12'),   # t8 layout, coral -> periwinkle
    'm3-pastel':         P_(['89b4fa', '8fd3e8', '6ef3c5', '2ee6c0'], ('6ef3c5', .6), '0d0d12'),
    'm4-denim-mint':     P_(['4f7cac', '6ef3c5', '06d6a0', '06d6a0'], ('6ef3c5', .6), '0d0d12', gain=1.3),   # muted, less bright disk
}
VARIANTS = {   # Round 16: back on coral and mint (the theme in use); filling the empty hole
    'h1-glow':   {**T8, 'core': 'glow'},     # dithered glow, brightest at the rim
    'h2-stars':  {**T8, 'core': 'stars'},    # lensed starfield turning inside
    'h3-infall': {**T8, 'core': 'infall'},   # dust keeps spiralling to the centre
    'h4-rings':  {**T8, 'core': 'rings'},    # dashed photon rings
    'h5-glow-infall': {**T8, 'core': 'glow infall'},
}
VARIANTS = {   # Round 17: h3 and h2 together
    'h6-stars-infall': {**T8, 'core': 'stars infall'},   # round 17 pick, moves too fast
}
VARIANTS = {   # Round 18: h6 four times slower
    'h7-slow': {**T8, 'core': 'stars infall', 'cslow': 4},   # the theme in use (blackhole-h7-slow), kept
}

if __name__ == '__main__':
    for name, opts in VARIANTS.items():
        cols, rows = opts.pop('cols', 12), opts.pop('rows', 8); n = cols * rows
        tint, pal = opts.pop('tint', None), opts.pop('pal', None)
        frame = scene(**opts)
        out = colouriser(opts, *tint) if tint else palette_colouriser(opts, **pal) if pal else bytes
        tint = tint or pal; px_ = 3 if tint else 1   # bytes a pixel
        f0 = out(frame(0))
        png(f'{sys.argv[1]}/blackhole_{name}.png', W * P, H * P,
            [b''.join(f0[(r * W + c) * px_:(r * W + c + 1) * px_] * P for c in range(W)) for r in range(H) for _ in range(P)], rgb=bool(tint))
        frames = [out(frame(i / n)) for i in range(n)]
        png(f'{sys.argv[1]}/blackhole_{name}_anim.png', W * cols, H * rows,
            [b''.join(frames[gr * cols + gc][r * W * px_:(r + 1) * W * px_] for gc in range(cols)) for gr in range(rows) for r in range(H)], rgb=bool(tint))
        print(name, 'done')
