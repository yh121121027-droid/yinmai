# -*- coding: utf-8 -*-
"""引脉 3 秒开场动画 · 声音轨（BGM + 卡片弹出 + 节点连接提示音）"""
import sys, math
import numpy as np

sys.path.insert(0, r"D:\Hermes\cache\scratch\yinmai_anim")
import anim

SR = 48000
DUR = 3.0
n = int(SR * DUR)
OUT = r"D:\Hermes\cache\scratch\yinmai_anim\audio.wav"

L = np.zeros(n)
R = np.zeros(n)

rng = np.random.default_rng(20261228)


def add(sig, start, gain=1.0, pan=0.0):
    i0 = int(start * SR)
    if i0 >= n:
        return
    m = min(len(sig), n - i0)
    seg = sig[:m] * gain
    th = (pan + 1) * math.pi / 4
    L[i0:i0 + m] += seg * math.cos(th)
    R[i0:i0 + m] += seg * math.sin(th)


def env_ad(t, a=0.005, tau=0.15):
    e = np.exp(-t / tau)
    atk = np.clip(t / max(a, 1e-6), 0, 1)
    return e * atk


def note(f, dur, tau=0.16, bright=0.35):
    t = np.arange(int(SR * dur)) / SR
    s = np.sin(2 * np.pi * f * t) * np.exp(-t / tau)
    s += bright * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / (tau * 0.55))
    s += bright * 0.5 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t / (tau * 0.35))
    return s * np.clip(t / 0.004, 0, 1)


def bell(f, dur=0.55, tau=0.20):
    t = np.arange(int(SR * dur)) / SR
    s = np.sin(2 * np.pi * f * t) * np.exp(-t / tau)
    s += 0.42 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / (tau * 0.45))
    s += 0.20 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t / (tau * 0.22))
    return s * np.clip(t / 0.002, 0, 1)


def pop(f0=420.0, f1=980.0, dur=0.16, tau=0.045):
    t = np.arange(int(SR * dur)) / SR
    f = f0 + (f1 - f0) * (1 - np.exp(-t / 0.035))
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t / tau)
    click = rng.standard_normal(len(t)) * np.exp(-t / 0.006) * 0.35
    return (s + click) * np.clip(t / 0.003, 0, 1)


def whoosh(dur=0.42, f_start=1400.0, f_end=260.0, sweep=0.28):
    t = np.arange(int(SR * dur)) / SR
    w = rng.standard_normal(len(t))
    # 简易低通（一阶），截止随时间下移
    y = np.zeros_like(w)
    a = 0.0
    cut = f_start + (f_end - f_start) * np.clip(t / sweep, 0, 1)
    for i in range(len(t)):
        k = 1 - math.exp(-2 * math.pi * cut[i] / SR)
        a += k * (w[i] - a)
        y[i] = a
    e = np.clip(t / 0.05, 0, 1) * np.exp(-np.clip(t - 0.05, 0, 1) / 0.10)
    return y * e


def shaker(amp=0.5, tau=0.014):
    t = np.arange(int(SR * 0.06)) / SR
    w = rng.standard_normal(len(t))
    hp = np.diff(np.concatenate([[0.0], w]))  # 粗略高通
    return hp * np.exp(-t / tau) * amp


def pad_chord(freqs, start, dur, gain=0.18, attack=0.25, release=0.5):
    t = np.arange(int(SR * dur)) / SR
    s = np.zeros_like(t)
    for i, f in enumerate(freqs):
        det = 1 + (i - 1.5) * 0.0012
        s += np.sin(2 * np.pi * f * det * t + i * 0.7) * (0.9 ** i)
        s += 0.35 * np.sin(2 * np.pi * f * 2 * t) * 0.5
    trem = 1 + 0.06 * np.sin(2 * np.pi * 0.9 * t)
    e = np.clip(t / attack, 0, 1) * np.clip((dur - t) / release, 0, 1)
    add(s * e * trem, start, gain, pan=0.0)


# ---------------- 1) 入场：微弱空气感 + 图标轻落
add(whoosh(0.50, 900, 500, sweep=0.45), 0.00, 0.16, pan=0.0)
add(note(87.3, 0.35, 0.09, 0.2), 0.06, 0.30)          # F2 低音轻推
add(bell(1760.0, 0.35, 0.10), 0.05, 0.10, pan=0.0)    # 高频亮点

# ---------------- 2) 卡片轻弹展开（三次）
for i, tc in enumerate(anim.CUES["card_pops"]):
    add(pop(380 + i * 60, 900 + i * 90), tc, 0.72, pan=-0.35 + 0.15 * i)
    add(shaker(0.5), tc, 0.10, pan=-0.2)

# ---------------- 3) pad 铺底（D 大调）
pad_chord([146.83, 220.0, 293.66, 369.99], 0.16, 2.55, gain=0.17)
pad_chord([110.0, 164.81, 246.94, 329.63], 1.55, 1.15, gain=0.13)

# ---------------- 4) BGM 拨弦琶音（D 大调五声）
arp = [(0.40, 587.33), (0.60, 880.0), (0.80, 739.99), (1.00, 659.25),
       (1.20, 880.0), (1.40, 987.77), (1.60, 880.0), (1.80, 739.99),
       (2.00, 659.25), (2.20, 587.33)]
for i, (ta, f) in enumerate(arp):
    add(note(f, 0.42, 0.13, 0.28), ta, 0.26, pan=(-0.18 if i % 2 else 0.18))
for ta, f in ((1.00, 1174.66), (1.60, 1479.98), (2.20, 1760.0)):
    add(note(f, 0.35, 0.10, 0.20), ta, 0.12, pan=0.25)

# 轻打击（沙锤，八分）
for k in range(0, 10):
    add(shaker(0.35), 0.50 + 0.20 * k, 0.075, pan=-0.25 if k % 2 else 0.25)

# ---------------- 5) 节点连接提示音
ping_f = [1567.98, 2093.0, 2637.0, 1567.98, 2349.32, 2637.0, 3135.96]
for i, tp in enumerate(anim.CUES["node_pings"]):
    f = ping_f[i % len(ping_f)]
    add(bell(f, 0.60, 0.16), tp, 0.30, pan=-0.4 + 0.13 * i)

# ---------------- 6) 回收 + 定格
add(whoosh(0.45, 1500.0, 280.0, sweep=0.30), anim.CUES["retract"], 0.20, pan=-0.2)
add(pop(700, 300, 0.14, 0.05), anim.CUES["retract"] + 0.05, 0.22, pan=-0.25)
td = anim.CUES["ding"]
add(bell(1174.66, 0.75, 0.30), td, 0.34)
add(bell(1760.0, 0.70, 0.26), td + 0.012, 0.22, pan=0.2)
add(note(587.33, 0.5, 0.18, 0.3), td, 0.18)

# ---------------- reverb（简易 FFT 卷积）
def reverb(x, wet=0.16, tau=0.30, length=0.9):
    m = int(SR * length)
    t = np.arange(m) / SR
    ir = rng.standard_normal(m) * np.exp(-t / tau)
    ir[:int(0.008 * SR)] *= 0.3
    ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
    size = 1
    while size < len(x) + m:
        size *= 2
    X = np.fft.rfft(x, size)
    H = np.fft.rfft(ir, size)
    y = np.fft.irfft(X * H, size)[:len(x)]
    return x + wet * y

L = reverb(L)
R = reverb(R)

# 尾部淡出
fade = int(0.28 * SR)
tail = np.clip(np.linspace(1, 0, fade), 0, 1) ** 1.6
L[-fade:] *= tail
R[-fade:] *= tail
head = int(0.02 * SR)
L[:head] *= np.linspace(0, 1, head)
R[:head] *= np.linspace(0, 1, head)

peak = max(np.abs(L).max(), np.abs(R).max())
g = 0.88 / (peak + 1e-9)
L *= g
R *= g

stereo = np.stack([L, R], axis=1)
pcm = (np.clip(stereo, -1, 1) * 32767.0).astype("<i2")


def write_wav(path, pcm16, sr):
    import struct
    raw = pcm16.tobytes()
    hdr = b"RIFF" + struct.pack("<I", 36 + len(raw)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 2, sr, sr * 4, 4, 16)
    hdr += b"data" + struct.pack("<I", len(raw))
    with open(path, "wb") as f:
        f.write(hdr + raw)


write_wav(OUT, pcm, SR)
print("audio written", OUT, "peak_raw", round(float(peak), 3), "gain", round(float(g), 3))
