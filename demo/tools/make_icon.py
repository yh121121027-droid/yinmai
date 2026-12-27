# -*- coding: utf-8 -*-
"""科研狗 mascot（正面，按「天才眼镜狗」画法）：白狗黑描边 + 圆眼镜 + 大黑鼻 + 红领结 + 白大褂 + 蓝色试剂管"""
import pathlib

from PIL import Image, ImageDraw

S = 1024
OUT = pathlib.Path(r"D:\Users\ALIENWARE\Desktop\引脉\demo")

OW = 7          # 描边宽（512 坐标）
BLK = "#1b1b1b"
WHT = "#ffffff"
RED = "#d8373d"
BLUE = "#3d8fe8"
GLASS = "#eaf3fc"


def sc(*v):
    return tuple(int(x * S / 512) for x in v)


def L(w):
    return max(1, int(w * S / 512))


img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

# ---- 身体（白大褂）----
d.rounded_rectangle(sc(140, 372, 372, 560), radius=L(34), fill=WHT, outline=BLK, width=L(OW))
# 领口 V
d.line(sc(220, 380, 256, 432), fill=BLK, width=L(5))
d.line(sc(292, 380, 256, 432), fill=BLK, width=L(5))
# 翻领
d.line(sc(220, 380, 208, 430), fill=BLK, width=L(4))
d.line(sc(292, 380, 304, 430), fill=BLK, width=L(4))
# 扣子
for yy in (466, 500, 534):
    d.ellipse(sc(250, yy - 6, 262, yy + 6), fill=BLK)
# 口袋
d.rounded_rectangle(sc(160, 462, 216, 508), radius=L(7), outline=BLK, width=L(4))

# ---- 耳朵（长垂耳）----
d.ellipse(sc(96, 108, 176, 400), fill=WHT, outline=BLK, width=L(OW))
d.ellipse(sc(336, 108, 416, 400), fill=WHT, outline=BLK, width=L(OW))
d.arc(sc(112, 130, 160, 330), 100, 260, fill=BLK, width=L(3))
d.arc(sc(352, 130, 400, 330), 280, 440, fill=BLK, width=L(3))

# ---- 头 ----
d.ellipse(sc(160, 62, 352, 330), fill=WHT, outline=BLK, width=L(OW))

# ---- 口鼻（吻部）----
d.ellipse(sc(176, 226, 344, 344), fill=WHT, outline=BLK, width=L(OW))
# 大鼻子
d.ellipse(sc(232, 244, 292, 292), fill=BLK)
# 嘴
d.line(sc(262, 290, 262, 300), fill=BLK, width=L(4))
d.arc(sc(226, 274, 270, 322), 25, 150, fill=BLK, width=L(4))

# ---- 眼镜 + 半睁眼 ----
for cx in (206, 274):
    d.ellipse(sc(cx - 10, 196 - 10, cx + 10, 196 + 10), fill=WHT, outline=BLK, width=L(4))
    d.ellipse(sc(cx - 4, 198 - 4, cx + 4, 198 + 4), fill=BLK)
    d.arc(sc(cx - 10, 188, cx + 10, 208), 180, 360, fill=BLK, width=L(4))
    d.ellipse(sc(cx - 34, 162, cx + 34, 230), outline=BLK, width=L(OW))
d.line(sc(240, 194, 240, 194), fill=BLK, width=L(6) + 1)
d.line(sc(172, 190, 128, 182), fill=BLK, width=L(6))
d.line(sc(308, 190, 352, 182), fill=BLK, width=L(6))

# ---- 红领结 ----
d.polygon(sc(186, 344, 186, 392, 256, 368), fill=RED, outline=BLK)
d.polygon(sc(326, 344, 326, 392, 256, 368), fill=RED, outline=BLK)
d.ellipse(sc(242, 356, 270, 382), fill=RED, outline=BLK, width=L(4))

# ---- 试管 ----
d.rounded_rectangle(sc(352, 188, 408, 420), radius=L(26), fill=GLASS, outline=BLK, width=L(6))
d.rounded_rectangle(sc(360, 250, 400, 412), radius=L(20), fill=BLUE)
d.ellipse(sc(360, 240, 400, 264), fill="#61a8f5")
for (bx, by, br) in ((374, 310, 5), (388, 344, 4), (368, 372, 4)):
    d.ellipse(sc(bx - br, by - br, bx + br, by + br), fill="#bfe0ff")
d.rounded_rectangle(sc(348, 176, 412, 196), radius=L(8), fill="#cfd9e6", outline=BLK, width=L(5))
# ---- 爪子 ----
d.ellipse(sc(336, 258, 424, 316), fill=WHT, outline=BLK, width=L(OW))
d.arc(sc(352, 270, 404, 308), 15, 150, fill=BLK, width=L(4))

big = img.resize((512, 512), Image.LANCZOS)
big.save(OUT / "icon.png")
big.save(OUT / "icon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print("saved", OUT / "icon.png", OUT / "icon.ico")
