"""Fortune Jobs AI motion ad "Upgraded" (v1): 1080x1920, 30 fps, 40 s.

Pure Python: cairo for vector shapes, Pillow (Inter) for text, numpy for an
original synthesized music bed, Kokoro (offline, Apache-2.0) voice lines,
ffmpeg for encoding. Usage:
  python render_ad.py --out ../out/fja-upgraded-v1.mp4            # full render
  python render_ad.py --stills 2 6 12 14 20 27 32 38               # check frames
"""
import argparse, math, subprocess, wave
from functools import lru_cache
from pathlib import Path

import cairocffi as cairo
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
FONT = HERE / "Inter.ttf"
VOICE = HERE.parent / "voice"
W, H, FPS, DUR = 1080, 1920, 30, 40.0

NAVY = (0x0A, 0x1F, 0x4A)
GOLD = (0xC9, 0xA2, 0x27)
GOLD_L = (0xF2, 0xC9, 0x4C)
LOGO_GOLD = (0xD4, 0xA8, 0x43)   # the repo logo's own gold (favicon.svg)
LOGO_INK = (0x1A, 0x1A, 0x2E)
WHITE = (255, 255, 255)

# Voiceover timeline: (start s, wav key, caption text exactly as spoken)
VO = [
    (0.35, "l1", "Applied to a hundred jobs and heard nothing back?"),
    (9.60, "l2", "Check your ATS score free,"),
    (16.6, "l3", "find jobs matched to your resume,"),
    (23.6, "l4", "and track every application."),
    (35.5, "l5", "Fortune Jobs AI — fortunejobsai.com"),
]

# Per-variant settings (base = approved v1 "Upgraded").
CFG = {"tagline": "Your job search, upgraded.", "tag_size": 64, "hook_caption": True, "footnote": None,
       "jobs_beat": "Jobs matched to you.", "filter": "Visa and OPT mentions", "tag": "Mentions OPT/CPT", "jobs": None}
VARIANTS = {
    "opt": dict(tagline="Your OPT clock doesn't pause on weekends.", tag_size=66, hook_caption=False,
                footnote="General information, not legal advice. Confirm with your DSO.",
                jobs_beat="Filter for OPT mentions.",
                vo={"l1": "opt_l1", "l3": "opt_l3"},
                captions={"l1": "Your OPT clock doesn't pause on weekends.", "l3": "find jobs that mention visa or OPT,"}),
    "newgrad": dict(tagline="New grad? Start with jobs that actually want new grads.", tag_size=62, hook_caption=False,
                    jobs_beat="Entry-level jobs, matched.", filter="Entry level", tag="Entry level",
                    jobs=[("Entry-Level Data Analyst", "Lumora Analytics", "Austin, TX", False),
                          ("Junior Data Analyst", "Quillfield Health", "Remote", True),
                          ("Associate BI Analyst", "Harbor Lane Retail", "Denver, CO", False)],
                    vo={"l1": "ng_l1", "l3": "ng_l3"},
                    captions={"l1": "New grad? Start with jobs that actually want new grads.", "l3": "find entry-level jobs matched to your resume,"}),
    "ats": dict(tagline="Your resume might never reach a human.", tag_size=68, hook_caption=False,
                filter="Remote", tag="Remote", jobs_beat="Jobs matched to you.",
                vo={"l1": "ats_l1"}, captions={"l1": "Your resume might never reach a human."}),
    "keywords": dict(tagline="Is your resume missing the keywords that matter?", tag_size=64, hook_caption=False,
                     vo={"l1": "kw_l1"}, captions={"l1": "Is your resume missing the keywords that matter?"}),
    "tracker": dict(tagline="Lost track of where you applied?", tag_size=70, hook_caption=False,
                    vo={"l1": "trk_l1"}, captions={"l1": "Lost track of where you applied?"}),
    "nursing": dict(tagline="Nurses: find shifts that fit your life.", tag_size=66, hook_caption=False,
                    filter="Night shift", tag="Night shift", jobs_beat="Nursing jobs, your shifts.",
                    jobs=[("RN – ICU", "Brightwell Medical", "Phoenix, AZ", False),
                          ("RN – Med-Surg", "Cedar Valley Health", "Dallas, TX", True),
                          ("LPN – Long-Term Care", "Maple Grove Care", "Columbus, OH", False)],
                    vo={"l1": "nur_l1", "l3": "nur_l3"},
                    captions={"l1": "Nurses: find shifts that fit your life.", "l3": "find nursing jobs matched to your resume,"}),
    "remote": dict(tagline="Want remote work? Start here.", tag_size=70, hook_caption=False,
                   filter="Remote", tag="Remote", jobs_beat="Remote jobs, matched.",
                   jobs=[("Data Analyst", "Lumora Analytics", "Remote", False),
                         ("Support Specialist", "Quillfield Health", "Remote", True),
                         ("Junior Developer", "Harbor Lane Retail", "Remote", False)],
                   vo={"l1": "rem_l1", "l3": "rem_l3"},
                   captions={"l1": "Want remote work? Start here.", "l3": "find remote jobs matched to your resume,"}),
    "cdl": dict(tagline="Truck drivers: CDL-A jobs, matched to you.", tag_size=64, hook_caption=False,
                filter="CDL-A", tag="CDL-A", jobs_beat="CDL jobs, matched.",
                jobs=[("CDL-A Regional Driver", "Ironline Freight", "Atlanta, GA", False),
                      ("CDL-A Local Driver", "Bluepeak Logistics", "Joliet, IL", True),
                      ("Delivery Driver", "Harbor Lane Retail", "Denver, CO", False)],
                vo={"l1": "cdl_l1", "l3": "cdl_l3"},
                captions={"l1": "Truck drivers: CDL-A jobs, matched to you.", "l3": "find CDL jobs matched to your resume,"}),
}


def apply_variant(name):
    global VO, JOBS
    if name == "base":
        return
    v = VARIANTS[name]
    for k in ("tagline", "tag_size", "hook_caption", "footnote", "jobs_beat", "filter", "tag"):
        if k in v:
            CFG[k] = v[k]
    VO = [(st, v["vo"].get(key, key), v["captions"].get(key, txt)) for st, key, txt in VO]
    if v.get("jobs"):
        JOBS = v["jobs"]


def rgb(c, a=1.0):
    return (c[0] / 255, c[1] / 255, c[2] / 255, a)


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def prog(t, a, b):
    return clamp((t - a) / (b - a)) if b > a else float(t >= a)


def ease(x):
    x = clamp(x)
    return 4 * x * x * x if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2


def ease_out(x):
    x = clamp(x)
    return 1 - (1 - x) ** 3


def back_out(x):
    x = clamp(x); c = 1.6
    return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2


def lerp(a, b, x):
    return a + (b - a) * x


def window(t, a, b, fin=0.35, fout=0.3):
    """Opacity for an element visible from a to b with fades."""
    return min(prog(t, a, a + fin), 1 - prog(t, b - fout, b))


# ---------- text ----------
@lru_cache(maxsize=None)
def pil_font(size, weight):
    f = ImageFont.truetype(str(FONT), size)
    f.set_variation_by_axes([min(32, max(14, size)), weight])
    return f


def to_surface(img):
    a = np.asarray(img.convert("RGBA"), dtype=np.uint16)
    alpha = a[..., 3:4]
    pre = (a[..., :3] * alpha // 255).astype(np.uint8)
    bgra = np.dstack([pre[..., 2], pre[..., 1], pre[..., 0], a[..., 3].astype(np.uint8)])
    bgra = np.ascontiguousarray(bgra)
    h, w = bgra.shape[:2]
    stride = cairo.ImageSurface.format_stride_for_width(cairo.FORMAT_ARGB32, w)
    buf = bytearray(stride * h)
    arr = np.frombuffer(buf, np.uint8).reshape(h, stride)
    arr[:, : w * 4] = bgra.reshape(h, w * 4)
    s = cairo.ImageSurface.create_for_data(buf, cairo.FORMAT_ARGB32, w, h, stride)
    s._keep = buf
    return s


@lru_cache(maxsize=None)
def text_run(parts, size, weight=700):
    """parts: tuple of (text, color). Returns (surface, w, h) on one line."""
    f = pil_font(size, weight)
    d = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    widths = [d.textlength(t, font=f) for t, _ in parts]
    asc, desc = f.getmetrics()
    w, h = int(math.ceil(sum(widths))) + 8, asc + desc + 8
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    dr = ImageDraw.Draw(img)
    x = 4
    for (t, c), tw in zip(parts, widths):
        dr.text((x, 4), t, font=f, fill=tuple(c) + (255,))
        x += tw
    return to_surface(img), w, h


def wrap_lines(text, size, weight, maxw):
    f = pil_font(size, weight)
    d = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    lines = [""]
    for word in text.split():
        cand = f"{lines[-1]} {word}".strip()
        if lines[-1] and d.textlength(cand, font=f) > maxw:
            lines.append(word)
        else:
            lines[-1] = cand
    return lines


def draw_text(ctx, parts, size, cx, cy, alpha=1.0, weight=700, dy=0.0, anchor="center"):
    if alpha <= 0.002:
        return
    if isinstance(parts, str):
        parts = ((parts, WHITE),)
    s, w, h = text_run(tuple(parts), size, weight)
    x = cx - w / 2 if anchor == "center" else cx
    ctx.set_source_surface(s, round(x), round(cy - h / 2 + dy))
    ctx.paint_with_alpha(alpha)
    return w


def rrect(ctx, x, y, w, h, r):
    r = max(0.0, min(r, w / 2, h / 2))
    ctx.new_sub_path()
    ctx.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    ctx.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    ctx.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    ctx.arc(x + r, y + r, r, math.pi, 1.5 * math.pi)
    ctx.close_path()


# ---------- logo (geometry from the repo's favicon.svg; not redesigned) ----------
LOGO_PTS = [(0.2075, 0.695), (0.4415, 0.409), (0.5975, 0.591), (0.7925, 0.305)]


def draw_logo_line(ctx, x, y, s, draw=1.0, ink=LOGO_INK, alpha=1.0):
    """The rising four-node line, drawn left to right up to fraction `draw`."""
    pts = [(x + px * s, y + py * s) for px, py in LOGO_PTS]
    segs = [math.dist(pts[i], pts[i + 1]) for i in range(3)]
    total = sum(segs) * clamp(draw)
    ctx.set_source_rgba(*rgb(ink, alpha))
    ctx.set_line_width(0.052 * s)
    ctx.set_line_cap(cairo.LINE_CAP_ROUND); ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    ctx.move_to(*pts[0]); left = total
    shown = [pts[0]]
    for i, L in enumerate(segs):
        if left <= 0:
            break
        f = min(1.0, left / L)
        p = (lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f))
        ctx.line_to(*p); left -= L
        if f >= 1.0:
            shown.append(pts[i + 1])
    ctx.stroke()
    if draw >= 0.999:  # fully drawn: always show every node (float rounding dropped the last one)
        shown = pts
    for p in shown:
        ctx.arc(p[0], p[1], 0.065 * s, 0, 2 * math.pi); ctx.fill()


def draw_logo(ctx, cx, cy, s, alpha=1.0):
    x, y = cx - s / 2, cy - s / 2
    rrect(ctx, x, y, s, s, 0.2 * s)
    ctx.set_source_rgba(*rgb(LOGO_GOLD, alpha)); ctx.fill()
    draw_logo_line(ctx, x, y, s, 1.0, LOGO_INK, alpha)


def wordmark(size):
    return (("Fortune Jobs ", WHITE), ("AI", GOLD_L))


# ---------- background ----------
def make_background():
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.sqrt(((xx - W * 0.5) / W) ** 2 + ((yy - H * 0.42) / H) ** 2)
    glow = np.clip(1 - d / 0.75, 0, 1) ** 2
    base = np.array(NAVY, np.float32)
    hi = np.array((0x16, 0x34, 0x72), np.float32)
    lo = np.array((0x05, 0x10, 0x2a), np.float32)
    vign = np.clip(d / 0.9, 0, 1)[..., None]
    col = base + (hi - base) * glow[..., None] * 0.9
    col = col * (1 - vign * 0.55) + lo * vign * 0.55
    img = Image.fromarray(np.clip(col, 0, 255).astype(np.uint8), "RGB")
    return to_surface(img)


RNG = np.random.default_rng(7)
PARTICLES = [(RNG.uniform(0, W), RNG.uniform(0, H), RNG.uniform(1.2, 3.2), RNG.uniform(8, 26),
              RNG.uniform(0.08, 0.28), RNG.random() < 0.45, RNG.uniform(0, 6.28)) for _ in range(70)]


def draw_particles(ctx, t):
    for x, y, r, v, a, gold, ph in PARTICLES:
        yy = (y - v * t) % H
        xx = x + 10 * math.sin(t * 0.4 + ph)
        tw = 0.6 + 0.4 * math.sin(t * 1.3 + ph)
        ctx.set_source_rgba(*rgb(GOLD_L if gold else WHITE, a * tw))
        ctx.arc(xx, yy, r, 0, 2 * math.pi); ctx.fill()


def glow(ctx, cx, cy, r, color, a):
    if a <= 0:
        return
    g = cairo.RadialGradient(cx, cy, 0, cx, cy, r)
    g.add_color_stop_rgba(0, *rgb(color, a))
    g.add_color_stop_rgba(1, *rgb(color, 0))
    ctx.set_source(g); ctx.arc(cx, cy, r, 0, 2 * math.pi); ctx.fill()


# ---------- the morphing hero shape: logo square -> phone -> (gone) -> logo ----------
PHONE = (310.0, 520.0, 460.0, 880.0, 58.0)
SCREEN = (326.0, 536.0, 428.0, 848.0, 44.0)
LOGO1 = (540.0, 760.0, 300.0)
LOGO7 = (540.0, 720.0, 250.0)


def square(cx, cy, s):
    return (cx - s / 2, cy - s / 2, s, s, 0.2 * s)


def hero_state(t):
    """Returns (rect, phone_mix 0..1, alpha) or None."""
    if t < 1.15:
        return None
    if t < 3.6:
        k = back_out(prog(t, 1.15, 1.95))
        cx, cy, s = LOGO1
        return square(cx, cy, s * k), 0.0, 1.0
    if t < 4.6:
        k = ease(prog(t, 3.6, 4.6))
        a = square(*LOGO1)
        return tuple(lerp(a[i], PHONE[i], k) for i in range(5)), k, 1.0
    if t < 30.0:
        return PHONE, 1.0, 1.0
    if t < 30.9:
        k = ease(prog(t, 30.0, 30.9))
        tgt = square(540, 800, 40)
        return tuple(lerp(PHONE[i], tgt[i], k) for i in range(5)), 1.0, 1 - k
    if t < 35.0:
        return None
    k = back_out(prog(t, 35.0, 35.9))
    cx, cy, s = LOGO7
    return square(cx, cy, s * k), 0.0, 1.0


def draw_hero(ctx, t):
    st = hero_state(t)
    if not st:
        return
    (x, y, w, h, r), pm, a = st
    if w < 1:
        return
    fill = tuple(lerp(LOGO_GOLD[i], 0x06 if i < 2 else 0x18, pm) for i in range(3))
    fill = (lerp(LOGO_GOLD[0], 6, pm), lerp(LOGO_GOLD[1], 21, pm), lerp(LOGO_GOLD[2], 51, pm))
    if pm > 0:  # soft shadow / glow for the phone
        glow(ctx, x + w / 2, y + h / 2, max(w, h) * 0.75, GOLD, 0.10 * pm * a)
    rrect(ctx, x, y, w, h, r)
    ctx.set_source_rgba(*rgb(fill, a)); ctx.fill_preserve()
    if pm > 0:
        ctx.set_source_rgba(*rgb(GOLD, 0.85 * pm * a)); ctx.set_line_width(3); ctx.stroke()
    else:
        ctx.new_path()
    if pm >= 1 and a >= 0.99:
        sx, sy, sw, sh, sr = SCREEN
        rrect(ctx, sx, sy, sw, sh, sr)
        g = cairo.LinearGradient(0, sy, 0, sy + sh)
        g.add_color_stop_rgba(0, *rgb((0x10, 0x2B, 0x5E)))
        g.add_color_stop_rgba(1, *rgb((0x0B, 0x20, 0x4A)))
        ctx.set_source(g); ctx.fill()
        rrect(ctx, 540 - 52, sy + 14, 104, 26, 13)   # camera pill
        ctx.set_source_rgba(0.02, 0.06, 0.14, 1); ctx.fill()


# ---------- phone screen contents ----------
def clip_screen(ctx):
    sx, sy, sw, sh, sr = SCREEN
    rrect(ctx, sx, sy, sw, sh, sr); ctx.clip()


def app_header(ctx, a):
    draw_logo(ctx, 372, 600, 40, a)
    draw_text(ctx, wordmark(30), 30, 402, 600, a, 700, anchor="left")


def check_mark(ctx, cx, cy, s, color, a, width=6):
    ctx.set_source_rgba(*rgb(color, a)); ctx.set_line_width(width)
    ctx.set_line_cap(cairo.LINE_CAP_ROUND); ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    ctx.move_to(cx - s * 0.5, cy); ctx.line_to(cx - s * 0.12, cy + s * 0.38); ctx.line_to(cx + s * 0.55, cy - s * 0.4)
    ctx.stroke()


def scene_upload(ctx, t, a):
    app_header(ctx, a)
    draw_text(ctx, "Free ATS resume score", 34, 540, 690, a, 700)
    draw_text(ctx, "Upload a PDF or DOCX", 26, 540, 734, a * 0.75, 500)
    # drop zone
    zx, zy, zw, zh = 358, 790, 364, 330
    rrect(ctx, zx, zy, zw, zh, 26)
    ctx.set_source_rgba(*rgb(GOLD, 0.65 * a)); ctx.set_line_width(3); ctx.set_dash([14, 10]); ctx.stroke(); ctx.set_dash([])
    k = ease_out(prog(t, 5.0, 5.9))
    if k > 0:  # file card drops in
        cy = lerp(640, 870, k)
        rrect(ctx, 384, cy, 312, 150, 20)
        ctx.set_source_rgba(1, 1, 1, 0.97 * a * k); ctx.fill()
        rrect(ctx, 404, cy + 26, 70, 96, 10)
        ctx.set_source_rgba(*rgb(GOLD, a * k)); ctx.fill()
        for i in range(3):
            rrect(ctx, 416, cy + 50 + i * 18, 46, 6, 3); ctx.set_source_rgba(1, 1, 1, 0.9 * a * k); ctx.fill()
        draw_text(ctx, (("Resume.pdf", NAVY),), 30, 492, cy + 58, a * k, 700, anchor="left")
        draw_text(ctx, (("Data Analyst", (0x4A, 0x58, 0x72)),), 24, 492, cy + 98, a * k, 500, anchor="left")
    p = ease(prog(t, 6.1, 7.6))
    by = 1160
    rrect(ctx, 384, by, 312, 16, 8); ctx.set_source_rgba(1, 1, 1, 0.14 * a); ctx.fill()
    if p > 0:
        rrect(ctx, 384, by, 312 * p, 16, 8); ctx.set_source_rgba(*rgb(GOLD_L, a)); ctx.fill()
    done = prog(t, 7.7, 8.0)
    label = "Uploading…" if done < 0.5 else "Uploaded"
    if p > 0:
        draw_text(ctx, label, 28, 540, 1214, a, 600)
    if done > 0:
        check_mark(ctx, 540, 1290, 52 * back_out(done), GOLD_L, a, 9)


KEYWORDS = ["SQL", "Python", "Tableau", "Excel"]


def scene_score(ctx, t, a):
    app_header(ctx, a)
    rrect(ctx, 470, 642, 140, 38, 19); ctx.set_source_rgba(1, 1, 1, 0.12 * a); ctx.fill()
    draw_text(ctx, "Sample resume", 19, 540, 661, a * 0.9, 600)
    cx, cy, R = 540, 840, 150
    ctx.set_line_width(28); ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.set_source_rgba(1, 1, 1, 0.10 * a); ctx.arc(cx, cy, R, 0, 2 * math.pi); ctx.stroke()
    v = ease(prog(t, 9.7, 11.7))
    score = round(82 * v)
    if v > 0:
        g = cairo.LinearGradient(cx - R, cy - R, cx + R, cy + R)
        g.add_color_stop_rgba(0, *rgb(GOLD, a)); g.add_color_stop_rgba(1, *rgb(GOLD_L, a))
        ctx.set_source(g)
        ctx.arc(cx, cy, R, -math.pi / 2, -math.pi / 2 + 2 * math.pi * 0.82 * v); ctx.stroke()
    draw_text(ctx, str(score), 104, cx, cy - 14, a, 800)
    draw_text(ctx, "ATS score", 28, cx, cy + 62, a * 0.8, 600)
    for i, kw in enumerate(KEYWORDS):
        k = back_out(prog(t, 11.9 + i * 0.45, 12.35 + i * 0.45))
        if k <= 0:
            continue
        col, row = i % 2, i // 2
        x, y = 368 + col * 180, 1080 + row * 92
        rrect(ctx, x, y, 164, 70, 35)
        ctx.set_source_rgba(*rgb(GOLD, 0.20 * a * clamp(k))); ctx.fill_preserve()
        ctx.set_source_rgba(*rgb(GOLD_L, 0.9 * a * clamp(k))); ctx.set_line_width(2.5); ctx.stroke()
        check_mark(ctx, x + 36, y + 35, 22 * clamp(k), GOLD_L, a * clamp(k), 5)
        draw_text(ctx, kw, 28, x + 60, y + 35, a * clamp(k), 700, anchor="left")


JOBS = [  # fictional companies, no pay shown
    ("Data Analyst", "Lumora Analytics", "Austin, TX", False),
    ("Junior Data Analyst", "Quillfield Health", "Remote", True),
    ("BI Analyst", "Harbor Lane Retail", "Denver, CO", False),
]


def job_card(ctx, x, y, job, a, opt_tag, apply_press=0.0, show_apply=False):
    title, comp, city, opt = job
    rrect(ctx, x, y, 380, 176, 22)
    ctx.set_source_rgba(1, 1, 1, 0.96 * a); ctx.fill()
    draw_text(ctx, ((title, NAVY),), 30 if len(title) <= 20 else 25, x + 24, y + 38, a, 750, anchor="left")
    draw_text(ctx, ((comp, (0x33, 0x44, 0x66)),), 23, x + 24, y + 76, a, 550, anchor="left")
    draw_text(ctx, ((city, (0x5A, 0x67, 0x80)),), 22, x + 24, y + 108, a, 500, anchor="left")
    rrect(ctx, x + 24, y + 128, 136, 34, 17)
    ctx.set_source_rgba(*rgb(GOLD_L, 0.35 * a)); ctx.fill()
    draw_text(ctx, (("Good match", (0x5c, 0x45, 0x00)),), 18, x + 92, y + 145, a, 700)
    if opt and opt_tag > 0:
        rrect(ctx, x + 170, y + 128, 186, 34, 17)
        ctx.set_source_rgba(*rgb(NAVY, 0.12 * a * opt_tag)); ctx.fill()
        draw_text(ctx, ((CFG["tag"], NAVY),), 18, x + 263, y + 145, a * opt_tag, 700)
    if show_apply:
        s = 1 - 0.08 * math.sin(math.pi * clamp(apply_press))
        bw, bh = 112 * s, 50 * s
        bx, by = x + 380 - 24 - 112 + (112 - bw) / 2, y + 66 + (50 - bh) / 2
        rrect(ctx, bx, by, bw, bh, 25); ctx.set_source_rgba(*rgb(NAVY, a)); ctx.fill()
        draw_text(ctx, "Apply", 23, bx + bw / 2, by + bh / 2, a, 700)


def toggle(ctx, x, y, on, a):
    rrect(ctx, x, y, 84, 46, 23)
    ctx.set_source_rgba(*rgb(tuple(lerp(c1, c2, on) for c1, c2 in zip((0x3A, 0x4E, 0x78), GOLD_L)), a)); ctx.fill()
    kx = lerp(x + 23, x + 61, ease(on))
    ctx.set_source_rgba(1, 1, 1, a); ctx.arc(kx, y + 23, 18, 0, 2 * math.pi); ctx.fill()


def scene_jobs(ctx, t, a, tap=None):
    app_header(ctx, a)
    rrect(ctx, 350, 650, 380, 74, 20); ctx.set_source_rgba(1, 1, 1, 0.08 * a); ctx.fill()
    draw_text(ctx, CFG["filter"], 23, 370, 687, a, 650, anchor="left")
    on = ease(prog(t, 19.4, 19.9))
    toggle(ctx, 632, 664, on, a)
    resort = ease(prog(t, 20.1, 20.9))
    tag = prog(t, 19.9, 20.3)
    slots = [0, 1, 2]
    for i, job in enumerate(JOBS):
        k = ease_out(prog(t, 16.4 + i * 0.35, 17.1 + i * 0.35))
        if k <= 0:
            continue
        start_slot = i
        end_slot = {0: 1, 1: 0, 2: 2}[i]
        slot = lerp(start_slot, end_slot, resort)
        y = 760 + slot * 200
        x = 350 + (1 - k) * 420
        job_card(ctx, x, y, job, a * k, tag, apply_press=tap or 0.0, show_apply=(end_slot == 0 and t >= 22.4))


def scene_apply_tracker(ctx, t, a):
    # 23.0-25.6: tap Apply on top card, posting sheet slides up; 25.6+: tracker
    trk = ease(prog(t, 25.4, 25.9))
    if trk < 1:
        b = a * (1 - trk)
        app_header(ctx, b)
        press = prog(t, 23.6, 24.0)
        job_card(ctx, 350, 760, JOBS[1], b, 1.0, apply_press=press, show_apply=True)
        for i in (0, 2):
            job_card(ctx, 350, 760 + (1 if i == 0 else 2) * 200, JOBS[i], b * 0.55, 1.0)
        if 23.5 <= t <= 24.3:  # touch ripple
            r = prog(t, 23.5, 24.3)
            ctx.set_source_rgba(*rgb(GOLD_L, 0.55 * (1 - r) * b)); ctx.set_line_width(4)
            ctx.arc(670, 851, 20 + 60 * r, 0, 2 * math.pi); ctx.stroke()
        sh = ease_out(prog(t, 24.1, 24.8))
        if sh > 0:
            sy = lerp(1390, 1010, sh)
            rrect(ctx, 326, sy, 428, 420, 34); ctx.set_source_rgba(1, 1, 1, b); ctx.fill()
            rrect(ctx, 500, sy + 16, 80, 8, 4); ctx.set_source_rgba(0.8, 0.82, 0.86, b); ctx.fill()
            draw_text(ctx, ((JOBS[1][0], NAVY),), 30 if len(JOBS[1][0]) <= 20 else 25, 356, sy + 66, b, 750, anchor="left")
            draw_text(ctx, (("Opens the original job posting", (0x4A, 0x58, 0x72)),), 22, 356, sy + 106, b, 500, anchor="left")
            for i in range(4):
                rrect(ctx, 356, sy + 150 + i * 34, 368 - (i % 2) * 90, 14, 7)
                ctx.set_source_rgba(0.85, 0.87, 0.91, b); ctx.fill()
    if trk > 0:
        b = a * trk
        app_header(ctx, b)
        draw_text(ctx, "Application tracker", 34, 540, 690, b, 700)
        stages = ["Saved", "Applied", "Interview", "Offer"]
        hop = [25.9, 26.9, 27.9, 28.9]
        cur = sum(t >= h for h in hop) - 1
        x0, y0, gap = 400, 800, 150
        for i, sname in enumerate(stages):
            y = y0 + i * gap
            if i < 3:
                ctx.set_source_rgba(1, 1, 1, 0.18 * b); ctx.set_line_width(5)
                ctx.move_to(x0, y + 22); ctx.line_to(x0, y + gap - 22); ctx.stroke()
                f = ease(prog(t, hop[i] + 0.15, hop[i + 1]))
                if f > 0:
                    ctx.set_source_rgba(*rgb(GOLD_L, b)); ctx.move_to(x0, y + 22); ctx.line_to(x0, y + 22 + (gap - 44) * f); ctx.stroke()
            reached = t >= hop[i]
            ctx.set_source_rgba(*(rgb(GOLD_L, b) if reached else (1, 1, 1, 0.22 * b)))
            ctx.arc(x0, y, 20, 0, 2 * math.pi); ctx.fill()
            if reached:
                check_mark(ctx, x0, y, 18, NAVY, b, 4)
            draw_text(ctx, sname, 34, x0 + 48, y, b * (1.0 if reached else 0.5), 700 if i == cur else 550, anchor="left")
        if cur >= 0:  # the job card riding along
            pos = cur + ease(prog(t, hop[cur] - 0.0, hop[cur] + 0.35)) * 0  # snap per hop
            yc = y0 + cur * gap
            prev = y0 + max(cur - 1, 0) * gap
            yc = lerp(prev, yc, ease(prog(t, hop[cur], hop[cur] + 0.4)))
            rrect(ctx, 612, yc - 32, 126, 64, 14); ctx.set_source_rgba(1, 1, 1, 0.95 * b); ctx.fill()
            mini = wrap_lines(JOBS[1][0], 18, 700, 104)[:2]
            for li, ln in enumerate(mini):
                draw_text(ctx, ((ln, NAVY),), 18, 624, yc + (-11 if len(mini) > 1 else 0) + li * 24, b, 700, anchor="left")


# ---------- beats (on-screen text, one idea each) ----------
BEAT_Y = 400


def beat(ctx, t, a0, b0, text, size=78, color=WHITE, y=BEAT_Y):
    a = window(t, a0, b0, 0.4, 0.3)
    if a <= 0:
        return
    dy = 26 * (1 - ease_out(prog(t, a0, a0 + 0.5)))
    lines = wrap_lines(text, size, 800, 900)
    lh = size * 1.15
    for i, ln in enumerate(lines):
        draw_text(ctx, ((ln, color),), size, 540, y + (i - (len(lines) - 1) / 2) * lh, a, 800, dy)


def caption(ctx, t):
    for n, (start, key, text) in enumerate(VO):
        if n == 0 and not CFG["hook_caption"]:
            continue  # the hook is already on screen word-for-word as the big beat text
        dur = VO_LEN.get(key, 2.5)
        a = window(t, start - 0.05, start + dur + 0.35, 0.15, 0.2)
        if a <= 0:
            continue
        lines = wrap_lines(text, 44, 650, 860)
        f = pil_font(44, 650)
        d = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
        wmax = max(d.textlength(l, font=f) for l in lines)
        lh, pad = 56, 22
        hbox = lh * len(lines) + pad * 2 - 8
        ybox = 1500 - hbox
        rrect(ctx, 540 - wmax / 2 - 30, ybox, wmax + 60, hbox, 24)
        ctx.set_source_rgba(0.02, 0.06, 0.16, 0.72 * a); ctx.fill()
        for i, ln in enumerate(lines):
            draw_text(ctx, ln, 44, 540, ybox + pad + lh / 2 - 4 + i * lh, a, 650)


VO_LEN = {}


# ---------- feature beat icons (scene 6) ----------
def icon_ring(ctx, cx, cy, a):
    ctx.set_line_width(7); ctx.set_source_rgba(*rgb(GOLD_L, a))
    ctx.arc(cx, cy, 26, -math.pi / 2, math.pi * 1.1); ctx.stroke()


def icon_spark(ctx, cx, cy, a):
    ctx.set_source_rgba(*rgb(GOLD_L, a))
    for s, dx, dy in ((30, 0, 0), (12, 26, -22)):
        ctx.move_to(cx + dx, cy + dy - s)
        for k in range(4):
            ang = math.pi / 2 * k
            ctx.curve_to(cx + dx, cy + dy, cx + dx, cy + dy,
                         cx + dx + s * math.cos(ang - math.pi / 2 + math.pi / 2), cy + dy + s * math.sin(ang - math.pi / 2 + math.pi / 2))
        ctx.close_path(); ctx.fill()


def icon_list(ctx, cx, cy, a):
    for i in range(3):
        y = cy - 22 + i * 22
        ctx.set_source_rgba(*rgb(GOLD_L, a)); ctx.arc(cx - 20, y, 5, 0, 2 * math.pi); ctx.fill()
        rrect(ctx, cx - 8, y - 4, 36, 8, 4); ctx.fill()


def scene_features(ctx, t):
    rows = [("Free ATS score", icon_ring), ("AI matching", icon_spark), ("Application tracker", icon_list)]
    out = 1 - prog(t, 34.6, 35.1)
    for i, (label, icon) in enumerate(rows):
        k = ease_out(prog(t, 30.7 + i * 0.6, 31.2 + i * 0.6))
        if k <= 0:
            continue
        a = k * out
        y = 760 + i * 170
        lit = prog(t, 30.9 + i * 0.6, 31.4 + i * 0.6)
        glow(ctx, 230, y, 80, GOLD, 0.35 * lit * a)
        rrect(ctx, 180, y - 50, 100, 100, 28)
        ctx.set_source_rgba(*rgb(GOLD, 0.16 * a)); ctx.fill_preserve()
        ctx.set_source_rgba(*rgb(GOLD_L, 0.9 * a)); ctx.set_line_width(3); ctx.stroke()
        icon(ctx, 230, y, a)
        parts = ((label, WHITE),) if not label.startswith("AI") else (("AI", GOLD_L), (" matching", WHITE))
        if label.startswith("Free"):
            parts = (("Free ", GOLD_L), ("ATS score", WHITE))
        draw_text(ctx, parts, 64, 320, y, a, 800, dy=(1 - k) * 20, anchor="left")
        if i < 2:
            ctx.set_source_rgba(*rgb(GOLD, 0.5 * a)); ctx.arc(230, y + 85, 5, 0, 2 * math.pi); ctx.fill()


# ---------- frame ----------
BG = None


def render_frame(t, surface=None):
    global BG
    if BG is None:
        BG = make_background()
    surf = surface or cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    ctx.set_source_surface(BG, 0, 0); ctx.paint()
    draw_particles(ctx, t)

    # Scene 1: logo forms
    if t < 4.6:
        cx, cy, s = LOGO1
        x, y = cx - s / 2, cy - s / 2
        fade = 1 - prog(t, 3.5, 4.0)
        glow(ctx, cx, cy, 420, GOLD, 0.22 * ease(prog(t, 0.6, 2.2)) * fade)
        draw_hero(ctx, t)
        ink_mix = ease(prog(t, 1.3, 1.9))
        ink = tuple(lerp(GOLD_L[i], LOGO_INK[i], ink_mix) for i in range(3))
        draw_logo_line(ctx, x, y, s, ease(prog(t, 0.2, 1.3)), ink, fade)
        draw_text(ctx, wordmark(86), 86, 540, 1010, ease(prog(t, 2.0, 2.7)) * fade, 800,
                  dy=20 * (1 - ease_out(prog(t, 2.0, 2.8))))
        beat(ctx, t, 2.4 if CFG["hook_caption"] else 0.5, 4.0, CFG["tagline"], CFG["tag_size"], WHITE, 1170)
        if CFG["footnote"]:
            draw_text(ctx, CFG["footnote"], 26, 540, 1330, 0.8 * window(t, 0.8, 4.0), 500)
    elif t < 30.95:
        draw_hero(ctx, t)
    # Phone screen contents
    if 4.6 <= t < 30.0:
        ctx.save(); clip_screen(ctx)
        a2 = window(t, 4.55, 9.25, 0.35, 0.3)
        if a2 > 0: scene_upload(ctx, t, a2)
        a3 = window(t, 9.0, 16.15, 0.35, 0.3)
        if a3 > 0: scene_score(ctx, t, a3)
        if 15.9 <= t < 23.0:
            scene_jobs(ctx, t, window(t, 15.9, 23.4, 0.35, 0.01))
        if t >= 23.0:
            scene_apply_tracker(ctx, t, 1 - prog(t, 29.6, 30.0))
        ctx.restore()
    beat(ctx, t, 4.7, 8.9, "Upload your resume.")
    beat(ctx, t, 9.3, 12.9, "Know your ATS score.")
    beat(ctx, t, 13.1, 15.9, "Free.", 140, GOLD_L)
    beat(ctx, t, 16.4, 22.8, CFG["jobs_beat"])
    beat(ctx, t, 23.4, 29.8, "Track every application.")
    # Scene 6
    if 30.5 <= t < 35.2:
        scene_features(ctx, t)
    # Scene 7: end card
    if t >= 35.0:
        cx, cy, s = LOGO7
        glow(ctx, cx, cy, 460, GOLD, 0.25 * ease(prog(t, 35.2, 36.4)) * (0.85 + 0.15 * math.sin(t * 2.2)))
        draw_hero(ctx, t)
        x, y = cx - s / 2, cy - s / 2
        if t >= 35.3:
            draw_logo_line(ctx, x, y, s, ease(prog(t, 35.3, 36.1)), LOGO_INK, 1.0)
        draw_text(ctx, wordmark(92), 92, 540, 930, ease(prog(t, 35.8, 36.5)), 800, dy=18 * (1 - ease_out(prog(t, 35.8, 36.6))))
        draw_text(ctx, (("fortunejobsai.com", GOLD_L),), 60, 540, 1050, ease(prog(t, 36.3, 37.0)), 700)
        # light sweep across the logo
        sw = prog(t, 36.6, 37.6)
        if 0 < sw < 1:
            ctx.save(); rrect(ctx, x, y, s, s, 0.2 * s); ctx.clip()
            gx = lerp(x - 120, x + s + 120, sw)
            g = cairo.LinearGradient(gx - 60, 0, gx + 60, 0)
            g.add_color_stop_rgba(0, 1, 1, 1, 0); g.add_color_stop_rgba(0.5, 1, 1, 1, 0.45); g.add_color_stop_rgba(1, 1, 1, 1, 0)
            ctx.set_source(g); ctx.paint(); ctx.restore()
    caption(ctx, t)
    # global fade in/out
    fo = max(1 - prog(t, 0.0, 0.25), prog(t, DUR - 0.35, DUR))
    if fo > 0:
        ctx.set_source_rgba(0, 0, 0, fo); ctx.paint()
    return surf


# ---------- audio ----------
SR = 44100


def load_wav(path):
    import soundfile as sf
    d, sr = sf.read(str(path), dtype="float32")
    if d.ndim > 1:
        d = d.mean(1)
    n = int(len(d) * SR / sr)
    return np.interp(np.linspace(0, len(d) - 1, n), np.arange(len(d)), d).astype(np.float32)


def music():
    """Original synthesized bed (owned by FJA; no license needed). 112 bpm, Am-F-C-G."""
    n = int(DUR * SR); t = np.arange(n) / SR
    bpm = 112; beat_s = 60 / bpm; bar = beat_s * 4
    out = np.zeros(n, np.float32)
    chords = [(57, 60, 64), (53, 57, 60), (48, 52, 55), (55, 59, 62)]  # Am F C G
    f = lambda m: 440 * 2 ** ((m - 69) / 12)
    # pad: detuned saws, softened, chord every 2 bars
    seg = (t // (2 * bar)).astype(int) % 4
    pad = np.zeros(n, np.float32)
    for v in range(3):
        freqs = np.array([f(chords[s][v]) for s in range(4)])[seg]
        for det in (-0.12, 0.12):
            ph = np.cumsum(freqs * 2 ** (det / 12) / SR)
            pad += (2 * (ph % 1) - 1) * 0.05
    # one-pole lowpass
    a = 0.06
    from scipy.signal import lfilter  # noqa
    lp = lfilter([a], [1, a - 1], pad).astype(np.float32)
    swell = np.clip(t / 3.0, 0, 1)
    out += lp * 1.6 * swell
    # bass on 8ths from 4 s
    eighth = beat_s / 2
    idx = (t // eighth).astype(int)
    bfreq = np.array([f(chords[s][0] - 24) for s in range(4)])[seg]
    env = np.exp(-((t % eighth) / 0.12))
    bass = np.sin(2 * np.pi * np.cumsum(bfreq / SR)) * env * 0.22
    out += bass * (t >= 4.0) * (t < 39.0)
    # kick on beats from 4 s; hats offbeat from 9 s; clap on 2 & 4 from 16 s
    def hits(times, fn):
        for st in times:
            i0 = int(st * SR)
            seg_ = fn()
            j = min(n, i0 + len(seg_)); out[i0:j] += seg_[: j - i0]
    kt = np.arange(0, int(0.35 * SR)) / SR
    kick = (np.sin(2 * np.pi * (50 * kt + (70 / 18) * (1 - np.exp(-kt * 18)))) * np.exp(-kt * 9) * 0.55).astype(np.float32)
    rng = np.random.default_rng(3)
    ht = np.arange(0, int(0.06 * SR)) / SR
    hat_n = rng.standard_normal(len(ht)).astype(np.float32)
    hat = (np.diff(np.r_[0, hat_n]) * np.exp(-ht * 70) * 0.10).astype(np.float32)
    ct = np.arange(0, int(0.18 * SR)) / SR
    clap = (lfilter([1, -1], [1], rng.standard_normal(len(ct))) * np.exp(-ct * 22) * 0.10).astype(np.float32)
    beats = np.arange(0, DUR, beat_s)
    hits([b for b in beats if 4.0 <= b < 30.0 or 35.0 <= b < 38.5], lambda: kick)
    hits([b + beat_s / 2 for b in beats if 9.0 <= b < 30.0 or 35.0 <= b < 38.5], lambda: hat)
    hits([b for k, b in enumerate(beats) if k % 2 == 1 and 16.0 <= b < 30.0], lambda: clap)
    # riser into 30 s and impact at 35 s
    rt = (t >= 28.0) & (t < 30.0)
    out += (rng.standard_normal(n) * 0.06 * np.clip((t - 28) / 2, 0, 1) * rt).astype(np.float32)
    it = np.arange(0, int(2.5 * SR)) / SR
    impact = (np.sin(2 * np.pi * 45 * it) * np.exp(-it * 2.2) * 0.5).astype(np.float32)
    hits([35.0], lambda: impact)
    # gentle sparkle arps in scene 6
    for k, st in enumerate(np.arange(30.6, 34.8, beat_s / 2)):
        m = [69, 72, 76, 79][k % 4]
        at = np.arange(0, int(0.3 * SR)) / SR
        tone = (np.sin(2 * np.pi * f(m) * at) * np.exp(-at * 10) * 0.07).astype(np.float32)
        hits([st], lambda tone=tone: tone)
    fade = np.clip((DUR - t) / 2.0, 0, 1)
    return out * fade


def build_audio(path):
    m = music()
    vo = np.zeros_like(m)
    for start, key, _ in VO:
        d = load_wav(VOICE / f"{key}.wav")
        i0 = int(start * SR); j = min(len(vo), i0 + len(d))
        vo[i0:j] += d[: j - i0]
    env = np.abs(vo)
    from scipy.signal import lfilter
    env = lfilter([0.002], [1, -0.998], env)
    duck = 1 - np.clip(env * 9, 0, 0.6)
    mix = m * duck * 0.8 + vo * 1.25
    mix = np.clip(mix, -0.98, 0.98)
    pcm = (mix * 32767).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())


def vo_lengths():
    for _, key, _ in VO:
        with wave.open(str(VOICE / f"{key}.wav")) as w:
            VO_LEN[key] = w.getnframes() / w.getframerate()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out")
    ap.add_argument("--stills", nargs="*", type=float)
    ap.add_argument("--stilldir", default=str(HERE.parent / "out" / "stills"))
    ap.add_argument("--variant", default="base", choices=["base"] + list(VARIANTS))
    args = ap.parse_args()
    apply_variant(args.variant)
    vo_lengths()
    if args.stills:
        Path(args.stilldir).mkdir(parents=True, exist_ok=True)
        for s in args.stills:
            render_frame(s).write_to_png(f"{args.stilldir}/t{s:05.2f}.png")
        return
    out = Path(args.out); out.parent.mkdir(parents=True, exist_ok=True)
    wav = out.with_suffix(".wav"); build_audio(wav)
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra", "-s", f"{W}x{H}", "-r", str(FPS),
           "-i", "-", "-i", str(wav), "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "192k", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-movflags", "+faststart", "-shortest", str(out)]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    total = int(DUR * FPS)
    for fidx in range(total):
        render_frame(fidx / FPS, surf)
        surf.flush()
        p.stdin.write(bytes(surf.get_data()))
        if fidx % 150 == 0:
            print(f"frame {fidx}/{total}", flush=True)
    p.stdin.close(); p.wait()
    print("done", out)


if __name__ == "__main__":
    main()
