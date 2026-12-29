# -*- coding: utf-8 -*-
"""引脉 · 3秒方形开场动画（程序化生成帧）"""
import math, os
from PIL import Image, ImageDraw, ImageFilter

DS = 1280.0
SS = 2
W = int(DS * SS)
FPS = 30
DUR = 3.0
N = int(round(FPS * DUR))

SRC = r"D:\Users\ALIENWARE\Desktop\引脉\demo\icon.png"
OUT = r"D:\Hermes\cache\scratch\yinmai_anim\frames_dark"
os.makedirs(OUT, exist_ok=True)

def cl(x, a=0.0, b=1.0):
    return a if x < a else (b if x > b else x)

def ease_out_back(p, s=2.2):
    p = cl(p)
    return 1 + (s + 1) * (p - 1) ** 3 + s * (p - 1) ** 2

def ease_out_cubic(p):
    p = cl(p); return 1 - (1 - p) ** 3

def ease_in_cubic(p):
    p = cl(p); return p ** 3

def ease_in_out(p):
    p = cl(p); return p * p * (3 - 2 * p)

def lerp(a, b, p):
    return a + (b - a) * p

# ---------------------------------------------------------------- card sprite
CARD_W, CARD_H = 280.0, 212.0
PAD = 34.0
BLUE1 = (33, 118, 216)
BLUE2 = (20, 96, 190)
BLUE_D = (26, 74, 132)
GRAY = (198, 212, 230)
HILITE = (128, 186, 242)

def make_card(w=CARD_W, h=CARD_H, rot_nodes=True):
    pad = PAD
    cw, ch = int((w + 2 * pad) * SS), int((h + 2 * pad) * SS)
    img = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    def R(x, y, ww, hh, rad, fill=None, outline=None, width=0):
        d = ImageDraw.Draw(img)
        d.rounded_rectangle([(pad + x) * SS, (pad + y) * SS, (pad + x + ww) * SS, (pad + y + hh) * SS],
                            radius=rad * SS, fill=fill, outline=outline, width=int(width * SS))

    # 光晕
    gl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    dg = ImageDraw.Draw(gl)
    dg.rounded_rectangle([(pad - 7) * SS, (pad - 7) * SS, (pad + w + 7) * SS, (pad + h + 7) * SS],
                         radius=20 * SS, fill=(70, 150, 255, 110))
    gl = gl.filter(ImageFilter.GaussianBlur(18 * SS))
    img.alpha_composite(gl)

    # 阴影
    sh = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    ds = ImageDraw.Draw(sh)
    ds.rounded_rectangle([(pad + 2) * SS, (pad + 9) * SS, (pad + w - 2) * SS, (pad + h + 9) * SS],
                         radius=16 * SS, fill=(0, 0, 0, 160))
    sh = sh.filter(ImageFilter.GaussianBlur(11 * SS))
    img.alpha_composite(sh)

    # 卡身
    R(0, 0, w, h, 16, fill=(255, 255, 255, 255), outline=(196, 211, 230, 255), width=1.8)
    # 顶部蓝条（渐变）
    bar_h = 42.0
    bar = Image.new("RGBA", (int(w * SS), int((bar_h + 4) * SS)), (0, 0, 0, 0))
    db = ImageDraw.Draw(bar)
    db.rounded_rectangle([0, 0, w * SS, bar_h * SS], radius=9 * SS, fill=BLUE1)
    grad = Image.new("RGBA", (int(w * SS), int(bar_h * SS)), (0, 0, 0, 0))
    px = grad.load()
    for yy in range(int(bar_h * SS)):
        f = yy / max(1, bar_h * SS - 1)
        c = tuple(int(lerp(BLUE1[i], BLUE2[i], f)) for i in range(3))
        for xx in range(int(w * SS)):
            px[xx, yy] = c + (255,)
    m = Image.new("L", (int(w * SS), int(bar_h * SS)), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, w * SS, bar_h * SS], radius=9 * SS, fill=255)
    bar.paste(grad, (0, 0), m)
    img.alpha_composite(bar, (int((pad + 15) * SS), int((pad + 13) * SS)))
    # 蓝条里的浅色小条
    R(15 + 14, 13 + 15, w * 0.34, 12, 6, fill=HILITE + (255,))

    # 文本灰线
    y = 13 + bar_h + 18
    for frac in (0.46, 0.38, 0.38):
        R(15, y, w * frac, 11, 5.5, fill=GRAY + (255,))
        y += 22

    # 网络图
    W_ = w; H_ = h
    pts = [(0.615, 0.60), (0.50, 0.455), (0.655, 0.385), (0.795, 0.455),
           (0.845, 0.635), (0.675, 0.765), (0.495, 0.725)]
    P = [(15 + px_ * (W_ - 30), 13 + py_ * (H_ - 26)) for px_, py_ in pts]
    edges = [(0, 1), (0, 2), (0, 3), (0, 4), (0, 5), (1, 6), (6, 5), (2, 3), (4, 3)]
    d = ImageDraw.Draw(img)
    for a, b in edges:
        d.line([(pad + P[a][0]) * SS, (pad + P[a][1]) * SS, (pad + P[b][0]) * SS, (pad + P[b][1]) * SS],
               fill=BLUE_D + (255,), width=int(2.4 * SS))
    for p_ in P:
        cx, cy = (pad + p_[0]) * SS, (pad + p_[1]) * SS
        rr = 8.5 * SS
        d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=(44, 122, 214, 255), outline=BLUE_D + (255,), width=int(2.4 * SS))
    return img

CARD = make_card()
CARD_CX = CARD.size[0] / 2.0
CARD_CY = CARD.size[1] / 2.0

# ---------------------------------------------------------------- icon
_IC0 = Image.open(SRC).convert("RGBA")
_IS = int(round(W * 0.80))
_ICON_S = _IC0.resize((_IS, _IS), Image.LANCZOS)
_mask = Image.new("L", (_IS, _IS), 0)
ImageDraw.Draw(_mask).rounded_rectangle([0, 0, _IS, _IS], radius=int(_IS * 0.21), fill=255)
_ICON_S.putalpha(_mask)
ICON = Image.new("RGBA", (W, W), (0, 0, 0, 0))
ICON.alpha_composite(_ICON_S, ((W - _IS) // 2, (W - _IS) // 2))

def paste_sprite(canvas, sp, cx, cy, angle, scale, alpha=1.0):
    if alpha <= 0.002 or scale <= 0.01:
        return
    img = sp.rotate(angle, resample=Image.BICUBIC, expand=True)
    tw = max(2, int(round(img.size[0] * scale)))
    th = max(2, int(round(img.size[1] * scale)))
    img = img.resize((tw, th), Image.LANCZOS)
    if alpha < 0.999:
        a = img.split()[3].point(lambda v: int(v * alpha))
        img.putalpha(a)
    canvas.alpha_composite(img, (int(round(cx * SS - tw / 2.0)), int(round(cy * SS - th / 2.0))))

# ---------------------------------------------------------------- layout
PIVOT = (330.0, 992.0)
CARDS = [
    dict(cx=166.0, cy=566.0, ang=15.0, start=0.40),
    dict(cx=204.0, cy=398.0, ang=5.0, start=0.50),
    dict(cx=256.0, cy=244.0, ang=-5.0, start=0.60),
]
POP_DUR = 0.40
RET0, RET1 = 2.10, 2.50

NODES = [
    (70, 120), (200, 66), (338, 86), (110, 214), (256, 176),
    (48, 300), (172, 312), (300, 286), (60, 410), (176, 452),
    (306, 468), (64, 560), (156, 650), (40, 700),
    (470, 42), (620, 34), (770, 30), (920, 46), (1060, 34),
    (1212, 122), (1150, 254),
]
EDGES = [
    (0, 1), (1, 2), (1, 4), (0, 3), (3, 4), (4, 7), (5, 8), (8, 11), (6, 9), (9, 12),
    (2, 14), (10, 12), (7, 10), (13, 11),
    (14, 15), (15, 16), (16, 17), (17, 18), (18, 19), (19, 20),
]
CHAIN = [2, 14, 15, 16, 17, 18, 19, 20]

NET_T0 = 0.95

def net_schedule():
    """节点出场时间、边绘制区间"""
    nt = {}
    for i, _ in enumerate(NODES):
        nt[i] = NET_T0 + 0.10 + 0.042 * i
    et = []
    for k, (a, b) in enumerate(EDGES):
        st = max(nt[a], nt[b]) + 0.055 + 0.012 * (k % 5)
        et.append((st, 0.24))
    return nt, et

NODE_T, EDGE_T = net_schedule()

# ---------------------------------------------------------------- audio cue exports
CUES = {
    "card_pops": [c["start"] for c in CARDS],
    "node_pings": [EDGE_T[k][0] + EDGE_T[k][1] * 0.9 for k in (1, 5, 9, 14, 16, 18, 19)],
    "retract": RET0,
    "ding": 2.52,
}

# ---------------------------------------------------------------- render
def frame(t):
    canvas = Image.new("RGBA", (W, W), (13, 16, 21, 255))

    # 光晕（入场）
    halo_a = 0.0
    if t < 1.30:
        if t < 0.40:
            halo_a = 0.55 * ease_out_cubic(t / 0.40)
        else:
            halo_a = 0.55 * (1 - ease_in_out((t - 0.40) / 0.90))
    if halo_a > 0.004:
        gl = Image.new("RGBA", (W, W), (0, 0, 0, 0))
        dg = ImageDraw.Draw(gl)
        rr = 470 * SS
        dg.ellipse([W / 2 - rr, W / 2 - rr, W / 2 + rr, W / 2 + rr],
                   fill=(34, 82, 156, int(255 * halo_a)))
        gl = gl.filter(ImageFilter.GaussianBlur(70 * SS))
        canvas.alpha_composite(gl)

    # 图标背后的蓝光晕（深色主题）
    _gl2 = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    _dg2 = ImageDraw.Draw(_gl2)
    _r2 = int(430 * SS)
    _dg2.ellipse([W / 2 - _r2, W / 2 - _r2, W / 2 + _r2, W / 2 + _r2], fill=(36, 96, 190, 80))
    _gl2 = _gl2.filter(ImageFilter.GaussianBlur(60 * SS))
    canvas.alpha_composite(_gl2)

    # 图标入场
    if t < 0.44:
        p = cl(t / 0.42)
        sc = 0.86 + 0.14 * ease_out_back(p, 2.0)
        ang = -4.0 * (1 - ease_out_cubic(p))
        al = 0.45 + 0.55 * cl(t / 0.12)
        paste_sprite(canvas, ICON, DS / 2, DS / 2, ang, sc, al)
    else:
        paste_sprite(canvas, ICON, DS / 2, DS / 2, 0.0, 1.0, 1.0)

    # 卡片
    for c in CARDS:
        if t < c["start"] or t > RET1:
            continue
        p = cl((t - c["start"]) / POP_DUR)
        e = ease_out_back(p, 2.2)
        cx = lerp(PIVOT[0], c["cx"], e)
        cy = lerp(PIVOT[1], c["cy"], e)
        sc = 0.20 + 0.80 * e
        ang = lerp(0.0, c["ang"], e)
        al = cl((t - c["start"]) / 0.07)
        # 停留期轻微呼吸
        if p >= 1.0 and t < RET0:
            br = math.sin(2 * math.pi * 0.9 * (t - c["start"]))
            sc *= 1 + 0.010 * br
            ang += 0.5 * br
        # 回收
        if t > RET0:
            r = ease_in_out((t - RET0) / (RET1 - RET0))
            cx = lerp(cx, PIVOT[0], r)
            cy = lerp(cy, PIVOT[1], r)
            sc = sc * (1 - r) + 0.16 * r
            ang = lerp(ang, -4.0, r)
            al *= (1 - r) ** 1.3
        paste_sprite(canvas, CARD, cx, cy, ang, sc, al)

    # 网络
    if NET_T0 <= t <= 2.52:
        ov = Image.new("RGBA", (W, W), (0, 0, 0, 0))
        d = ImageDraw.Draw(ov)
        fade = 1.0
        if t > RET0:
            fade = 1 - ease_in_out((t - RET0) / (2.52 - RET0))
        # 边（先画一层光晕，再画实线）
        for k, (a, b) in enumerate(EDGES):
            st, dur = EDGE_T[k]
            f = cl((t - st) / dur)
            if f <= 0:
                continue
            x0, y0 = NODES[a]; x1, y1 = NODES[b]
            xe, ye = lerp(x0, x1, f), lerp(y0, y1, f)
            d.line([x0 * SS, y0 * SS, xe * SS, ye * SS],
                   fill=(110, 180, 255, int(70 * fade)), width=int(10 * SS))
            d.line([x0 * SS, y0 * SS, xe * SS, ye * SS],
                   fill=(96, 168, 250, int(220 * fade)), width=int(3.6 * SS))
            if f < 0.995:
                rr = 8.5 * SS
                d.ellipse([xe * SS - rr, ye * SS - rr, xe * SS + rr, ye * SS + rr],
                          fill=(190, 225, 255, int(240 * fade)))
        # 节点
        for i, (x, y) in enumerate(NODES):
            tt = NODE_T[i]
            if t < tt:
                continue
            p = cl((t - tt) / 0.26)
            e = ease_out_back(p, 2.6)
            r = 9.6 * (0.15 + 0.85 * e)
            al = int(cl(p * 1.6) * fade * 255)
            if t > RET0:
                r *= (1 - 0.35 * ease_in_out((t - RET0) / (2.52 - RET0)))
            # 光晕
            rr = r * 2.6
            d.ellipse([x * SS - rr, y * SS - rr, x * SS + rr, y * SS + rr],
                      fill=(120, 190, 255, int(al * 0.35)))
            rr = r
            d.ellipse([x * SS - rr, y * SS - rr, x * SS + rr, y * SS + rr],
                      fill=(72, 152, 246, al), outline=(150, 205, 255, al), width=int(2.2 * SS))
        # 扩散环（节点出现瞬间）
        for i, (x, y) in enumerate(NODES):
            tt = NODE_T[i]
            q = (t - tt) / 0.45
            if 0 < q < 1:
                rr = (12 + 46 * ease_out_cubic(q))
                al = int((1 - q) * 150 * fade)
                d.ellipse([x * SS - rr * SS, y * SS - rr * SS, x * SS + rr * SS, y * SS + rr * SS],
                          outline=(120, 185, 255, al), width=int(3.2 * SS))
        # 连线脉冲：沿顶部弧线奔跑的亮点
        q = (t - 1.78) / 0.42
        if 0 < q < 1.15:
            seg = []
            for a, b in zip(CHAIN[:-1], CHAIN[1:]):
                seg.append((NODES[a], NODES[b]))
            total = sum(math.dist(a, b) for a, b in seg)
            pos = cl(q) * total
            acc = 0.0
            for a, b in seg:
                dseg = math.dist(a, b)
                if pos <= acc + dseg:
                    fp = (pos - acc) / dseg
                    px_, py_ = lerp(a[0], b[0], fp), lerp(a[1], b[1], fp)
                    for rr, al, col in ((26, 60, (120, 190, 255)), (14, 130, (150, 210, 255)), (7, 255, (255, 255, 255))):
                        d.ellipse([px_ * SS - rr * SS, py_ * SS - rr * SS, px_ * SS + rr * SS, py_ * SS + rr * SS],
                                  fill=col + (int(al * fade),))
                    break
                acc += dseg
        ov = ov.filter(ImageFilter.GaussianBlur(0.6 * SS))  # 轻微软化
        canvas.alpha_composite(ov)

    return canvas.convert("RGB").resize((1080, 1080), Image.LANCZOS)

if __name__ == "__main__":
    for i in range(N):
        t = i / FPS
        fr = frame(t)
        fr.save(os.path.join(OUT, "f%03d.png" % i))
        if i % 10 == 0:
            print("frame", i, round(t, 2), flush=True)
    print("done", N)
