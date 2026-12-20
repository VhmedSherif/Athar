"""Builds rich 3D wooden-doll + gold-framed story.json files for any Qur'anic or Hadith episode."""

import re


def strip_tashkeel(s: str) -> str:
    return re.sub(r"[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed﴿﴾*|^،.؟!؛:]", "", s).strip()


def first_anchor_word(beat_text: str) -> str:
    parts = [strip_tashkeel(w) for w in re.split(r"[\s|]+", beat_text)]
    words = [w for w in parts if len(w) >= 2]
    return words[min(1, len(words) - 1)] if words else ""


def last_anchor_word(beat_text: str) -> str:
    parts = [strip_tashkeel(w) for w in re.split(r"[\s|]+", beat_text)]
    words = [w for w in parts if len(w) >= 2]
    return words[-1] if words else ""


SCENE_TEMPLATES = [
    # 0: Quiet twilight room with moonlight window & empty chair
    lambda beat, chip, cite, is_first, is_last, style: {
        "id": "s_room",
        "palette": "studio",
        **({"start": 0.0} if is_first else {"transition": {"type": "fade", "dur": 0.65}}),
        "colors": {
            "bg1": "#0D1624", "bg2": "#162438", "wall": "#131F30", "floor": "#1B293E",
            "ink": "#F5F0E6", "soft": "#8E9FB8", "accent": "#F4C25B", "accent2": "#E07A5F",
            "light": "#DCE8F8", "doll": "#EAE1D3", "shadow": "#05080E", "shadowA": 0.42,
            "sun": 1, "look": "doll", "glow": True,
        },
        "camera": {"zoom": 0.055, "focus": [540, 1210]},
        "ambient": "motes",
        "beats": [{"text": beat, "style": style, "size": 74, **({"cite": cite} if is_last and cite else {})}],
        "art": [
            {"type": "floor", "style": "room", "y": 1380, "win": [820, 865], "ww": 148, "wh": 192, "at": 0.0, "enter": "none"},
            {"type": "chair", "x": 695, "y": 1470, "s": 1.08, "dir": -1, "shawl": "#8A5A44", "glow": 0.35, "at": 0.0, "enter": "none"},
            {
                "type": "figure", "look": "doll", "x": 365, "y": 1475, "s": 1.32, "dir": 1, "pose": "sit", "at": 0.0, "enter": "none",
                "do": [{"at": last_anchor_word(beat), "pose": "kneel", "dur": 1.2, "ease": "inOut"}],
            },
            *([{"type": "chip", "text": chip, "x": 540, "y": 1595, "solid": False, "at": first_anchor_word(beat), "enter": "fade"}] if chip else []),
        ],
    },
    # 1: Spotlight prayer rug with heavenly light beam & glowing heart
    lambda beat, chip, cite, is_first, is_last, style: {
        "id": "s_spot",
        "palette": "moonlit",
        **({"start": 0.0} if is_first else {"transition": {"type": "iris", "dur": 0.72, "at": [540, 1180]}}),
        "colors": {
            "bg1": "#081928", "bg2": "#15364A", "ink": "#F7F2E8", "accent": "#F4C25B",
            "accent2": "#E07A5F", "light": "#FFE8AE", "doll": "#F0E7D9", "shadow": "#040A12",
            "shadowA": 0.4, "sun": -1, "look": "doll", "glow": True,
        },
        "camera": {"zoom": 0.065, "focus": [540, 1160]},
        "ambient": "stars",
        "beats": [{"text": beat, "style": style, "size": 76, **({"cite": cite} if is_last and cite else {})}],
        "art": [
            {"type": "floor", "style": "spot", "x": 540, "y": 1485, "r": 470, "beam": 1.35, "at": 0.0, "enter": "fade"},
            {
                "type": "rays", "x": 540, "y": 790, "angle": 90, "spread": 62, "len": 740, "count": 15, "intensity": 0.55, "color": "light", "at": 0.04,
                "do": [{"at": last_anchor_word(beat), "intensity": 1.45, "spread": 78, "dur": 1.3, "ease": "out"}],
            },
            {
                "type": "heart", "x": 540, "y": 930, "size": 154, "fill": 0.65, "color": "#F4C25B", "outline": "accent", "crack": 0.28, "glow": 0.85, "at": 0.04, "enter": "fade",
                "do": [{"at": last_anchor_word(beat), "fill": 0.95, "crack": 0.0, "glow": 1.5, "dur": 1.3, "ease": "out"}],
            },
            {"type": "rug", "x": 540, "y": 1495, "s": 1.18, "dir": 1, "color": "#1E4D3B", "trim": "#F4C25B", "at": 0.04, "enter": "fade"},
            {
                "type": "figure", "look": "doll", "x": 540, "y": 1475, "s": 1.34, "dir": 1, "pose": "kneel", "glow": 0.75, "at": 0.04, "enter": "fade",
                "do": [{"at": last_anchor_word(beat), "pose": "kneeldua", "glow": 1.35, "dur": 1.2, "ease": "out"}],
            },
        ],
    },
    # 2: Emerald night dunes with Mushaf on wooden Rahl & ascending motes
    lambda beat, chip, cite, is_first, is_last, style: {
        "id": "s_rahl",
        "palette": "night",
        **({"start": 0.0} if is_first else {"transition": {"type": "fade", "dur": 0.7}}),
        "colors": {
            "bg1": "#071A17", "bg2": "#123830", "hill": "#0C2722", "floor": "#13332C",
            "ink": "#F8F3E9", "accent": "#F4C45A", "light": "#FFEBB4", "doll": "#F3ECE0",
            "shadow": "#040E0C", "shadowA": 0.38, "sun": -1, "look": "doll", "glow": True,
        },
        "camera": {"zoom": 0.06, "focus": [540, 1180]},
        "ambient": "stars",
        "beats": [{"text": beat, "style": style, "size": 76, **({"cite": cite} if is_last and cite else {})}],
        "art": [
            {"type": "floor", "style": "dunes", "y": 1420, "hills": 3, "stones": 5, "seed": 33, "at": 0.0, "enter": "none"},
            {"type": "rahl", "x": 655, "y": 1470, "s": 1.15, "glow": 1.25, "at": 0.04, "enter": "fade"},
            {
                "type": "figure", "look": "doll", "x": 365, "y": 1475, "s": 1.32, "dir": 1, "pose": "read", "glow": 0.95, "at": 0.04, "enter": "fade",
                "do": [{"at": last_anchor_word(beat), "pose": "dua", "glow": 1.45, "dur": 1.2, "ease": "out"}],
            },
            {"type": "particles", "area": [300, 840, 500, 560], "count": 28, "color": "light", "speed": 34, "dir": "up", "at": 0.05},
        ],
    },
    # 3: Blooming Tree under celestial mercy drops
    lambda beat, chip, cite, is_first, is_last, style: {
        "id": "s_bloom",
        "palette": "night",
        **({"start": 0.0} if is_first else {"transition": {"type": "fade", "dur": 0.7}}),
        "colors": {
            "bg1": "#0B2230", "bg2": "#1D4A58", "hill": "#13323E", "floor": "#193E4B",
            "ink": "#F8F3E9", "accent": "#F4C45A", "light": "#FFECB8", "water": "#FFEBB8",
            "doll": "#F3ECE0", "shadow": "#061118", "shadowA": 0.36, "sun": -1, "look": "doll", "glow": True,
        },
        "camera": {"zoom": 0.06, "focus": [540, 1180]},
        "ambient": "stars",
        "beats": [{"text": beat, "style": style, "size": 76, **({"cite": cite} if is_last and cite else {})}],
        "art": [
            {"type": "floor", "style": "dunes", "y": 1415, "hills": 3, "stones": 6, "seed": 19, "at": 0.0, "enter": "none"},
            {"type": "drops", "area": [300, 770, 520, 350], "count": 15, "speed": 240, "color": "light", "at": 0.06, "enter": "fade"},
            {
                "type": "tree", "x": 700, "y": 1455, "h": 285, "grow": 0.65, "leaves": 0.22, "seed": 11, "at": 0.04, "enter": "fade",
                "do": [{"at": last_anchor_word(beat), "grow": 1.0, "leaves": 1.0, "dur": 1.4, "ease": "out"}],
            },
            {
                "type": "figure", "look": "doll", "x": 360, "y": 1475, "s": 1.32, "dir": 1, "pose": "lookup", "glow": 1.05, "at": 0.04, "enter": "fade",
                "do": [{"at": last_anchor_word(beat), "pose": "armsup", "glow": 1.55, "dur": 1.3, "ease": "out"}],
            },
        ],
    },
    # 4: Finale — Walking toward the radiant Open Door of Guidance at warm amber dawn
    lambda beat, chip, cite, is_first, is_last, style: {
        "id": "s_door",
        "palette": "amber",
        **({"start": 0.0} if is_first else {"transition": {"type": "fade", "dur": 0.75}}),
        "colors": {
            "bg1": "#162645", "bg2": "#C47E54", "hill": "#352D42", "floor": "#463644",
            "ink": "#FFF6EA", "soft": "#F3DFC8", "accent": "#FFD478", "light": "#FFECB8",
            "doll": "#F5EDE0", "shadow": "#1A1018", "shadowA": 0.34, "sun": -1, "look": "doll", "glow": True,
        },
        "camera": {"zoom": 0.055, "focus": [540, 1200]},
        "ambient": "motes",
        "beats": [{"text": beat, "style": style, "size": 80, **({"cite": cite} if is_last and cite else {})}],
        "art": [
            {"type": "floor", "style": "dunes", "y": 1415, "hills": 3, "stones": 7, "seed": 17, "at": 0.0, "enter": "none"},
            {
                "type": "rays", "x": 645, "y": 1255, "angle": -90, "spread": 86, "len": 490, "count": 13, "intensity": 1.15, "color": "light", "at": 0.04,
                "do": [{"at": last_anchor_word(beat), "intensity": 1.75, "spread": 102, "dur": 1.5}],
            },
            {
                "type": "door", "x": 645, "y": 1435, "w": 230, "h": 365, "glow": 1.45, "open": 0.85, "beam": -1, "at": 0.04,
                "do": [{"at": last_anchor_word(beat), "open": 1.0, "glow": 1.8, "dur": 1.3, "ease": "inOut"}],
            },
            {
                "type": "figure", "look": "doll", "x": 305, "y": 1465, "s": 1.32, "dir": 1, "pose": "stand", "glow": 1.05, "at": 0.04, "enter": "fade",
                "do": [
                    {"at": first_anchor_word(beat), "x": 420, "glow": 1.35, "dur": 1.6, "ease": "inOut"},
                    {"at": last_anchor_word(beat), "pose": "dua", "glow": 1.68, "dur": 1.2, "ease": "out"},
                ],
            },
            *([{"type": "chip", "text": chip, "x": 540, "y": 1595, "solid": False, "at": last_anchor_word(beat), "enter": "fade"}] if chip else []),
        ],
    },
]


def build_story_json(
    title: str,
    kicker: str,
    beats: list[str],
    cite: str,
    chip: str,
    is_quran: bool = True,
) -> dict:
    style = "quran" if is_quran else "speech"
    scenes = []
    n = len(beats)
    for idx, btxt in enumerate(beats):
        is_first = idx == 0
        is_last = idx == n - 1
        if is_last:
            tpl = SCENE_TEMPLATES[-1]
        else:
            tpl = SCENE_TEMPLATES[idx % (len(SCENE_TEMPLATES) - 1)]
        sc = tpl(btxt, chip if (is_first or is_last) else "", cite, is_first, is_last, style)
        sc["id"] = f"s{idx + 1}"
        scenes.append(sc)

    meta = {
        "style": "motion",
        "title": title,
        "palette": "midnight",
        "kicker": kicker,
        "handle": "@athar.yaqeen",
        "safe": True,
        "whoosh": not is_quran,
        "frame": True,
    }
    if is_quran:
        meta["speaker"] = "القارئ الشيخ أحمد كاسب"
    return {"meta": meta, "scenes": scenes}
