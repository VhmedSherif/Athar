"""Shared helpers for the arabic-clipper scripts. Standard library only."""
import json
import os
import re
import shutil
import subprocess
import sys

SKILL_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS_DIR = os.path.join(SKILL_DIR, "assets", "fonts")

TERMINAL = (".", "!", "?", "؟", "…", "。")

# Spoken-hook signals (Gulf / Levant / Egyptian / MSA mix). Used by the
# heuristic pre-score and by the QA check. Claude judges meaning; this is only
# a cheap first filter.
HOOK_WORDS = [
    "السر", "أسرار", "غلط", "خطأ", "أخطاء", "اخطاء", "ما أحد", "ما احد", "محد",
    "لا تسوي", "لا تسوّي", "لا تعمل", "اوعى", "احذر", "أهم", "اهم", "أخطر", "اخطر",
    "مجاني", "مجانا", "بدون", "أسرع", "اسرع", "ببساطة", "الحقيقة", "صدمة", "ما تعرف",
    "ما تعرفه", "كيف", "ليش", "ليه", "لماذا", "شلون", "وش", "شنو", "إيش", "ايش", "ايه",
    "تخيل", "لو", "قبل", "أول", "اول", "ثلاث", "ثلاثة", "خمس", "خمسة", "طريقة", "خطوة",
]
VALUE_MARKERS = [
    "بس", "لكن", "المشكلة", "الحل", "النتيجة", "نصيحة", "مثال", "مثلا", "مثلاً",
    "الفرق", "السبب", "لأن", "عشان", "علشان", "يعني", "خلاصة", "الخلاصة",
]
ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩"


def eprint(*a):
    print(*a, file=sys.stderr, flush=True)


def load_json(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def save_json(path, data):
    d = os.path.dirname(os.path.abspath(path))
    os.makedirs(d, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def run(cmd, cwd=None, check=True, capture=True):
    """Run a command list. Returns CompletedProcess (text mode)."""
    p = subprocess.run(
        cmd, cwd=cwd, text=True, encoding="utf-8", errors="replace",
        stdout=subprocess.PIPE if capture else None,
        stderr=subprocess.PIPE if capture else None,
    )
    if check and p.returncode != 0:
        tail = (p.stderr or "")[-2500:]
        raise RuntimeError(f"command failed ({p.returncode}): {' '.join(map(str, cmd[:6]))} ...\n{tail}")
    return p


def have(binary):
    return shutil.which(binary) is not None


def ffprobe(path):
    p = run(["ffprobe", "-v", "error", "-print_format", "json",
             "-show_format", "-show_streams", path])
    return json.loads(p.stdout)


def video_info(path):
    """Return dict(width, height, duration, fps, has_audio) with rotation applied."""
    info = ffprobe(path)
    v = next((s for s in info["streams"] if s.get("codec_type") == "video"), None)
    a = next((s for s in info["streams"] if s.get("codec_type") == "audio"), None)
    if v is None:
        raise RuntimeError("no video stream in " + path)
    w, h = int(v["width"]), int(v["height"])
    rot = 0
    try:
        rot = int(float(v.get("tags", {}).get("rotate", 0)))
    except (ValueError, TypeError):
        rot = 0
    for sd in v.get("side_data_list", []) or []:
        if "rotation" in sd:
            rot = int(float(sd["rotation"]))
    if abs(rot) % 180 == 90:
        w, h = h, w
    fps = 30.0
    try:
        n, d = v.get("avg_frame_rate", "30/1").split("/")
        if float(d):
            fps = float(n) / float(d)
    except Exception:
        pass
    dur = float(info.get("format", {}).get("duration") or v.get("duration") or 0)
    return {"width": w, "height": h, "duration": dur, "fps": fps, "has_audio": a is not None}


def fmt_ts(sec):
    sec = max(0.0, float(sec))
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    s = sec % 60
    return f"{h:02d}:{m:02d}:{s:05.2f}"


def esc_filter_path(p):
    """Escape a path for use inside an ffmpeg filtergraph option value."""
    p = p.replace("\\", "/")
    p = p.replace(":", r"\:").replace("'", r"\'")
    return p


def family_from_filename(fname):
    stem = os.path.splitext(os.path.basename(fname))[0]
    stem = re.split(r"[-_]", stem)[0]
    stem = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", stem)
    return stem


def bundled_fonts():
    if not os.path.isdir(FONTS_DIR):
        return []
    return [f for f in sorted(os.listdir(FONTS_DIR)) if f.lower().endswith((".ttf", ".otf"))]


def find_arabic_font(prefer=None):
    """Pick a font family that has Arabic glyphs.

    Returns (family, fonts_dir_or_None). Bundled fonts in assets/fonts win, then
    well-known system fonts. A different family can always be forced with --font.
    """
    if prefer:
        return prefer, (FONTS_DIR if bundled_fonts() else None)
    fonts = bundled_fonts()
    if fonts:
        bold = [f for f in fonts if "bold" in f.lower()] or fonts
        return family_from_filename(bold[0]), FONTS_DIR
    system_names = ["Cairo", "Tajawal", "Almarai", "IBM Plex Sans Arabic", "Noto Sans Arabic",
                    "Noto Kufi Arabic", "Segoe UI", "Tahoma", "Geeza Pro", "Arial", "DejaVu Sans"]
    installed = ""
    if have("fc-list"):
        installed = run(["fc-list", ":", "family"], check=False).stdout or ""
    else:
        hints = {
            "segoeui.ttf": "Segoe UI", "tahoma.ttf": "Tahoma", "arial.ttf": "Arial",
            "GeezaPro.ttc": "Geeza Pro", "Arial.ttf": "Arial",
        }
        found = []
        for d in ("C:/Windows/Fonts", "/System/Library/Fonts", "/System/Library/Fonts/Supplemental",
                  "/Library/Fonts"):
            if os.path.isdir(d):
                for fn in os.listdir(d):
                    if fn in hints:
                        found.append(hints[fn])
        installed = "\n".join(found)
    for name in system_names:
        if name.lower() in installed.lower():
            return name, None
    return "Arial", None
