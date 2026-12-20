"""Semantic Arabic Scene Director for Athar (@athar.yaqeen).

Analyzes the normalized Arabic vocabulary and meaning of every individual beat (Qur'anic ayah segment
or Hadith sentence) and maps it to 16 distinct, parameter-verified 3D & symbolic scene worlds from
engine/art.js, with 5 atmospheric dark-to-dawn color journeys, dynamic camera motion, and strict
per-episode deduplication so no two episodes repeat the same visual sequence.
"""

import hashlib
import re


def strip_tashkeel(s: str) -> str:
    return re.sub(r"[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed﴿﴾۝*|^،.؟!؛:\-«»\"']", "", s).strip()


def norm_ar(s: str) -> str:
    s = strip_tashkeel(s)
    s = re.sub(r"[إأآٱ]", "ا", s)
    s = s.replace("ى", "ي").replace("ؤ", "و").replace("ئ", "ي").replace("ة", "ه")
    return re.sub(r"\s+", " ", s).strip()


def tokenize_norm(s: str) -> list[str]:
    cleaned = norm_ar(s.replace("|", " "))
    return [w for w in re.split(r"\s+", cleaned) if len(w) >= 2]


def strip_ar_prefix(w: str) -> str:
    for p in ("وال", "فال", "بال", "كال", "لل", "ال", "و", "ف", "ب", "ل"):
        if w.startswith(p) and len(w) - len(p) >= 3:
            return w[len(p):]
    return w


def first_anchor_word(beat_text: str) -> str:
    parts = [strip_tashkeel(w) for w in re.split(r"[\s|]+", beat_text)]
    words = [w for w in parts if len(w) >= 2]
    return words[min(1, len(words) - 1)] if words else "start"


def mid_anchor_word(beat_text: str) -> str:
    parts = [strip_tashkeel(w) for w in re.split(r"[\s|]+", beat_text)]
    words = [w for w in parts if len(w) >= 2]
    return words[len(words) // 2] if words else "start"


def last_anchor_word(beat_text: str) -> str:
    parts = [strip_tashkeel(w) for w in re.split(r"[\s|]+", beat_text)]
    words = [w for w in parts if len(w) >= 2]
    return words[-1] if words else "end"


# 5 dignified dark-to-dawn atmospheric color journeys (act 0 = opening night, act 1 = middle depth, act 2 = warm dawn/climax)
COLOR_JOURNEYS = [
    # 0: Emerald Mihrab -> Deep Sapphire -> Warm Amber Dawn
    [
        {"bg1": "#071916", "bg2": "#11352D", "wall": "#0E2923", "floor": "#14352E", "hill": "#0C2620", "water": "#1F5E5B", "leaf": "#2D6E55", "ink": "#F7F2E8", "soft": "#97B3AA", "accent": "#F4C45A", "accent2": "#E07A5F", "light": "#FFEBB4", "doll": "#F1E9DC", "shadow": "#040D0B", "shadowA": 0.40, "sun": -1, "look": "doll", "glow": True},
        {"bg1": "#091829", "bg2": "#173753", "wall": "#12293F", "floor": "#1A354E", "hill": "#10273B", "water": "#245C7A", "leaf": "#2E6A5E", "ink": "#F7F2E8", "soft": "#96ACC4", "accent": "#F4C25B", "accent2": "#E07A5F", "light": "#FFE8AE", "doll": "#EFE6D8", "shadow": "#040A12", "shadowA": 0.40, "sun": 1, "look": "doll", "glow": True},
        {"bg1": "#172542", "bg2": "#B8744C", "wall": "#2B2940", "floor": "#453543", "hill": "#342B40", "water": "#56637A", "leaf": "#4C6E52", "ink": "#FFF6EA", "soft": "#F1DEC7", "accent": "#FFD478", "accent2": "#E58A68", "light": "#FFECB8", "doll": "#F5EDE0", "shadow": "#170F16", "shadowA": 0.35, "sun": -1, "look": "doll", "glow": True},
    ],
    # 1: Midnight Indigo -> Twilight Plum-Dusk -> Golden Horizon
    [
        {"bg1": "#0B1326", "bg2": "#1A2B4C", "wall": "#14203A", "floor": "#1C2C49", "hill": "#121E36", "water": "#23496D", "leaf": "#2C6358", "ink": "#F6F1E7", "soft": "#95A6C2", "accent": "#F2C14E", "accent2": "#DF765B", "light": "#E5EEFC", "doll": "#EFE7D9", "shadow": "#050811", "shadowA": 0.42, "sun": 1, "look": "doll", "glow": True},
        {"bg1": "#1A162B", "bg2": "#3E2F52", "wall": "#28203D", "floor": "#362B4A", "hill": "#261E3A", "water": "#43486E", "leaf": "#3D6659", "ink": "#F9F3EA", "soft": "#B7A9C9", "accent": "#F6C85F", "accent2": "#E4836B", "light": "#FFE7B8", "doll": "#F3ECE0", "shadow": "#0B0814", "shadowA": 0.38, "sun": -1, "look": "doll", "glow": True},
        {"bg1": "#1E243B", "bg2": "#AD6E58", "wall": "#31293E", "floor": "#4A3641", "hill": "#382B3B", "water": "#5E6478", "leaf": "#4E6E56", "ink": "#FFF7EC", "soft": "#EEDAC6", "accent": "#FFD67A", "accent2": "#E88D6E", "light": "#FFEFBF", "doll": "#F6EFE2", "shadow": "#181016", "shadowA": 0.34, "sun": 1, "look": "doll", "glow": True},
    ],
    # 2: Deep Teal Sea-Slate -> Starry Pine Forest -> Fajr Rose-Gold
    [
        {"bg1": "#071C24", "bg2": "#14404E", "wall": "#0E2E38", "floor": "#153A46", "hill": "#0D2933", "water": "#1F6878", "leaf": "#2B6E5E", "ink": "#F7F3EA", "soft": "#93B5BF", "accent": "#F4C55C", "accent2": "#E07A5F", "light": "#E4F5F8", "doll": "#F1E9DC", "shadow": "#040E12", "shadowA": 0.40, "sun": -1, "look": "doll", "glow": True},
        {"bg1": "#081B18", "bg2": "#193F35", "wall": "#112D26", "floor": "#183930", "hill": "#102822", "water": "#225D52", "leaf": "#2F7358", "ink": "#F8F3E9", "soft": "#9AB8AE", "accent": "#F5C65C", "accent2": "#DF7B5F", "light": "#FFEBB6", "doll": "#F2EADF", "shadow": "#040D0B", "shadowA": 0.38, "sun": 1, "look": "doll", "glow": True},
        {"bg1": "#23213A", "bg2": "#B87364", "wall": "#342A40", "floor": "#4C3843", "hill": "#3A2C3E", "water": "#66627A", "leaf": "#4F6D57", "ink": "#FFF7EC", "soft": "#F0DBD0", "accent": "#FFD77D", "accent2": "#E88B72", "light": "#FFEFBF", "doll": "#F6EFE3", "shadow": "#191018", "shadowA": 0.34, "sun": -1, "look": "doll", "glow": True},
    ],
    # 3: Warm Walnut Mihrab -> Moonlit Desert -> Honey Sunrise
    [
        {"bg1": "#171219", "bg2": "#33262E", "wall": "#241B22", "floor": "#2F242B", "hill": "#21181F", "water": "#3F4554", "leaf": "#3C6650", "ink": "#F8F2E8", "soft": "#BBA9A6", "accent": "#F4C259", "accent2": "#E07A5F", "light": "#FFE6B0", "doll": "#F1E8DA", "shadow": "#0A070B", "shadowA": 0.42, "sun": 1, "look": "doll", "glow": True},
        {"bg1": "#0A1A2A", "bg2": "#1A3B54", "wall": "#122B3F", "floor": "#1B364C", "hill": "#122638", "water": "#265F7C", "leaf": "#2E6B5D", "ink": "#F8F3E9", "soft": "#99B0C4", "accent": "#F4C45A", "accent2": "#E07A5F", "light": "#FFEBB8", "doll": "#F2EADF", "shadow": "#050D15", "shadowA": 0.38, "sun": -1, "look": "doll", "glow": True},
        {"bg1": "#192A3D", "bg2": "#C28452", "wall": "#2A3040", "floor": "#4A3B3D", "hill": "#36313E", "water": "#566C7A", "leaf": "#4E7052", "ink": "#FFF7EC", "soft": "#F2E0C8", "accent": "#FFD87A", "accent2": "#E58863", "light": "#FFF0C2", "doll": "#F6EFE2", "shadow": "#171214", "shadowA": 0.34, "sun": 1, "look": "doll", "glow": True},
    ],
    # 4: Obsidian Sanctuary -> Deep Olive Sanctuary -> Celestial Gold
    [
        {"bg1": "#0D131C", "bg2": "#1D2938", "wall": "#151E2A", "floor": "#1E2A38", "hill": "#141C27", "water": "#2B4A60", "leaf": "#2F6655", "ink": "#F7F2E8", "soft": "#9BA8B8", "accent": "#F3C358", "accent2": "#DF795E", "light": "#E8F0FC", "doll": "#F0E7D9", "shadow": "#05080D", "shadowA": 0.42, "sun": -1, "look": "doll", "glow": True},
        {"bg1": "#101E19", "bg2": "#244033", "wall": "#192E25", "floor": "#21392E", "hill": "#162920", "water": "#2E5E50", "leaf": "#337357", "ink": "#F8F3E9", "soft": "#A3B9AD", "accent": "#F4C45A", "accent2": "#E07A5F", "light": "#FFEBB5", "doll": "#F2EADF", "shadow": "#070E0B", "shadowA": 0.38, "sun": 1, "look": "doll", "glow": True},
        {"bg1": "#1B253E", "bg2": "#BA7B4F", "wall": "#2C2C42", "floor": "#483742", "hill": "#352D40", "water": "#58687C", "leaf": "#4D6F54", "ink": "#FFF7EB", "soft": "#F2DFC8", "accent": "#FFD578", "accent2": "#E68965", "light": "#FFEDBA", "doll": "#F6EFE2", "shadow": "#171016", "shadowA": 0.34, "sun": -1, "look": "doll", "glow": True},
    ],
]


# Exact semantic Arabic stems/words mapped to each of the 16 scene archetypes.
# Stems are matched against prefix-stripped Arabic tokens so short roots never misfire inside unrelated words.
SCENE_LEXICON: dict[str, tuple[set[str], set[str]]] = {
    "salah_masjid": (
        # Exact token stems
        {"صلاه", "يصلي", "صلوا", "صلي", "ركعتين", "ركعه", "ركع", "سجود", "سجدتين", "سجده", "يسجد", "ساجدا", "سجدا", "ركوع", "راكعا", "طهور", "وضوء", "تتوضا", "يتوضا", "سجاده", "مسجد", "مساجد", "محراب", "قانتين", "قيام", "يقوم"},
        # Multi-word phrases
        {"يصلي ركعتين", "يحسن الطهور", "تتوضا الان", "بسجدتين"},
    ),
    "tawbah_chains": (
        {"ذنب", "ذنبا", "ذنوب", "ذنوبهم", "ذنوبكم", "بذنبي", "زله", "الزله", "فاحشه", "ظلموا", "ظلمت", "معصيه", "اسرفوا", "يصروا", "خطيئه", "خطايا", "سيئات", "سيئه", "وزر", "اوزار", "شيطان", "الشيطان", "قيد", "قيود", "تكلني"},
        {"يذنب ذنبا", "فعلوا فاحشه", "ظلموا انفسهم", "ولم يصروا"},
    ),
    "mizan_scale": (
        {"ميزان", "موازين", "مثقال", "حساب", "اعمال", "الاعمال", "عمل", "عملا", "اجر", "اجرهم", "اجورهم", "جزاء", "جزاهم", "ادومها", "قسط", "عدل", "تظلم", "يظلم", "ذره"},
        {"احب الاعمال", "ادومها وان قل", "بغير حساب"},
    ),
    "time_urgency": (
        {"سارعوا", "وسارعوا", "سابقوا", "ففروا", "فروا", "ساعه", "الساعه", "وقت", "عمر", "اجل", "تاجيل", "طرفه", "اليوم", "الليله", "الان", "عصر", "ضحى", "فجر"},
        {"وسارعوا الي", "طرفه عين", "تاجيل التوبه", "ففروا الي الله"},
    ),
    "heart_purify": (
        {"قلب", "قلوب", "قلبك", "قلبي", "قلوبهم", "قلوبنا", "صدر", "صدور", "صدرك", "صدورهم", "تطمئن", "طمأنينه", "طمانينه", "سكينه", "شفاء", "حزن", "تحزن", "يحزنون", "ضاق", "ضيق", "انشراح", "نشرح", "هم", "الهم", "ربيع"},
        {"تطمئن القلوب", "ضاق صدرك", "شفاء لما في الصدور", "ربيع قلبي"},
    ),
    "dua_heavens": (
        {"دعاء", "ادعوني", "ادعوا", "يدعو", "يدعوك", "دعوه", "سالك", "قريب", "اجيب", "استجب", "نادي", "فنادي", "ربنا", "ربكم", "ربي", "اللهم", "رجاء", "يرجون", "ابوء", "ظن", "استغفروا", "يستغفر", "فاستغفروا"},
        {"فاني قريب", "ادعوني استجب", "عند ظن عبدي", "فاستغفروا لذنوبهم"},
    ),
    "darkness_lantern": (
        {"ظلمات", "الظلمات", "ظلمه", "ليل", "الليل", "نور", "النور", "خلوه", "خلوات", "الخلوات", "سر", "السر", "اخفي", "يعلم", "يعلمون", "علام", "بصير", "سميع", "عليم", "غيب", "صامت", "الصامت"},
        {"في الظلمات", "ذنوب الخلوات", "وهم يعلمون", "لا يعلمه احد"},
    ),
    "quran_rahl": (
        {"قران", "القران", "كتاب", "الكتاب", "ايه", "ايات", "ذكر", "ذكروا", "بذكر", "تلاوه", "قرا", "يتلون", "موعظه", "تذكره", "فرقان", "الرحمن"},
        {"بذكر الله", "قرا ايه", "ذكروا الله"},
    ),
    "trials_rain_relief": (
        {"بلاء", "نبلونكم", "مصيبه", "صابرين", "الصابرين", "صبر", "اصبروا", "عسر", "العسر", "يسر", "يسرا", "ضراء", "الضراء", "سراء", "شده", "كرب", "مكروب", "المكروب", "تعب", "نصب", "وصب", "شوكه", "خوف", "جوع", "غيث", "مطر"},
        {"مع العسر يسرا", "وبشر الصابرين", "السراء والضراء"},
    ),
    "tawakkul_bird_horizon": (
        {"رزق", "يرزقه", "رزقناهم", "ينفقون", "انفقوا", "يتق", "مخرجا", "توكل", "يتوكل", "متوكلين", "حسبه", "كافيه", "طير", "فضل", "نعمه", "بنعمتك", "نعم", "غني", "فقر"},
        {"يجعل له مخرجا", "يرزقه من حيث", "يتوكل علي الله", "ينفقون في السراء"},
    ),
    "sea_tranquility": (
        {"بحر", "البحر", "فلك", "موج", "نجيناه", "ننجي", "نجاه", "واسع", "وسعت", "سماوات", "السماوات", "السموات", "ارض", "الارض", "عرضها", "خلق", "ملكوت"},
        {"عرضها السماوات", "السماوات والارض", "وسعت كل شيء"},
    ),
    "forgive_brotherhood": (
        {"ناس", "الناس", "كاظمين", "الغيظ", "غيظ", "عافين", "العافين", "عفو", "يعفوا", "محسنين", "المحسنين", "اخوان", "صديق", "اهل", "والدين", "خلق", "سلام", "رحماء"},
        {"الكاظمين الغيظ", "والعافين عن الناس", "يحب المحسنين"},
    ),
    "ascend_jannah_stairs": (
        {"جنه", "الجنه", "جنات", "فردوس", "درجات", "متقين", "للمتقين", "المتقين", "مفلحون", "المفلحون", "فوز", "اعدت", "نعيم", "انهار", "خلود", "اخره", "الاخره", "ثواب"},
        {"اعدت للمتقين", "وجنه عرضها"},
    ),
    "self_mirror_accountability": (
        {"نفس", "انفسهم", "انفسكم", "نفسك", "نفسي", "مراه", "غفله", "فتور", "الفتور", "عجز", "للعجز", "منكسرا", "فريسه", "ضعف", "حاسبوا", "بصيره"},
        {"فريسه للعجز", "الي نفسي", "علاج الفتور"},
    ),
    "journey_path_guidance": (
        {"هدي", "الهدي", "اهدنا", "يهدي", "فهدي", "مهتدون", "صراط", "الصراط", "طريق", "سبيل", "سبيله", "ودعك", "قلي", "اواك", "ضالا", "مسير", "سعي"},
        {"ما ودعك ربك", "هم المهتدون"},
    ),
    "mercy_open_door": (
        {"مغفره", "غفر", "يغفر", "غفور", "غفار", "تواب", "التواب", "تاب", "توبه", "التوبه", "رحمه", "رحيم", "ارحم", "باب", "فتح", "عوض", "خيرا", "صلوات"},
        {"مغفره من ربكم", "الا غفر الله", "تاب عليهم"},
    ),
}


THEME_FALLBACK_ORDER: dict[str, list[str]] = {
    "mercy": ["tawbah_chains", "salah_masjid", "heart_purify", "darkness_lantern", "dua_heavens", "quran_rahl", "forgive_brotherhood", "mercy_open_door"],
    "sabr": ["trials_rain_relief", "sea_tranquility", "journey_path_guidance", "heart_purify", "tawakkul_bird_horizon", "dua_heavens", "ascend_jannah_stairs", "mercy_open_door"],
    "dua": ["dua_heavens", "darkness_lantern", "heart_purify", "sea_tranquility", "trials_rain_relief", "tawakkul_bird_horizon", "quran_rahl", "mercy_open_door"],
    "heart": ["heart_purify", "self_mirror_accountability", "quran_rahl", "salah_masjid", "mizan_scale", "journey_path_guidance", "ascend_jannah_stairs", "mercy_open_door"],
    "tawakkul": ["tawakkul_bird_horizon", "journey_path_guidance", "trials_rain_relief", "sea_tranquility", "mizan_scale", "dua_heavens", "ascend_jannah_stairs", "mercy_open_door"],
    "guidance": ["journey_path_guidance", "quran_rahl", "darkness_lantern", "time_urgency", "mizan_scale", "sea_tranquility", "ascend_jannah_stairs", "mercy_open_door"],
}


def score_archetypes_for_beat(beat_text: str, is_first: bool, is_last: bool) -> dict[str, float]:
    norm_line = norm_ar(beat_text.replace("|", " "))
    raw_tokens = tokenize_norm(beat_text)
    stemmed_tokens = {strip_ar_prefix(t) for t in raw_tokens} | set(raw_tokens)

    scores: dict[str, float] = {k: 0.0 for k in SCENE_LEXICON}
    for arch, (stems, phrases) in SCENE_LEXICON.items():
        for ph in phrases:
            if norm_ar(ph) in norm_line:
                scores[arch] += 4.5
        for tok in stemmed_tokens:
            if tok in stems:
                scores[arch] += 2.2

    # Position priors: opening favors arresting visual hooks; closing favors luminous resolution
    if is_first and scores["mercy_open_door"] > 0 and max(scores.values()) > scores["mercy_open_door"] - 0.5:
        # Keep mercy_open_door available for finale when another strong metaphor (like time_urgency) also matched beat 1
        scores["time_urgency"] *= 1.15
    if is_last:
        for finale_arch in ("mercy_open_door", "ascend_jannah_stairs", "dua_heavens", "salah_masjid", "journey_path_guidance"):
            if scores[finale_arch] > 0:
                scores[finale_arch] += 1.4
            else:
                scores[finale_arch] += 0.35
    return scores


def select_episode_archetypes(beats: list[str], theme: str, ep_seed: int) -> list[str]:
    n = len(beats)
    used: set[str] = set()
    chosen: list[str] = []

    all_archs = list(SCENE_LEXICON.keys())
    fallback_pool = list(THEME_FALLBACK_ORDER.get(theme, THEME_FALLBACK_ORDER["guidance"]))
    for a in all_archs:
        if a not in fallback_pool:
            fallback_pool.append(a)
    # Rotate non-finale fallback pool by ep_seed so narrative bridge beats vary across episodes
    rot = ep_seed % max(1, len(fallback_pool) - 1)
    rotated_pool = fallback_pool[rot:-1] + fallback_pool[:rot] + [fallback_pool[-1]]

    for idx, btxt in enumerate(beats):
        is_first = idx == 0
        is_last = idx == n - 1
        scores = score_archetypes_for_beat(btxt, is_first, is_last)
        ranked = sorted(
            [a for a in all_archs if a not in used],
            key=lambda a: (round(scores[a], 3), -rotated_pool.index(a) if a in rotated_pool else -99),
            reverse=True,
        )
        if ranked and scores[ranked[0]] > 0:
            pick = ranked[0]
        else:
            avail = [a for a in rotated_pool if a not in used]
            if is_last:
                finale_pref = [a for a in ("mercy_open_door", "ascend_jannah_stairs", "journey_path_guidance", "dua_heavens") if a not in used]
                pick = finale_pref[ep_seed % len(finale_pref)] if finale_pref else (avail[0] if avail else all_archs[idx % len(all_archs)])
            else:
                pick = avail[0] if avail else all_archs[(idx + ep_seed) % len(all_archs)]
        used.add(pick)
        chosen.append(pick)
    return chosen


def build_scene_from_archetype(
    arch: str,
    beat: str,
    colors: dict,
    chip: str,
    cite: str,
    is_first: bool,
    is_last: bool,
    style: str,
    seed: int,
) -> dict:
    w_first = first_anchor_word(beat)
    w_mid = mid_anchor_word(beat)
    w_last = last_anchor_word(beat)
    dir_flip = 1 if (seed % 2 == 0) else -1

    transitions = [
        {"type": "fade", "dur": 0.68},
        {"type": "iris", "dur": 0.72, "at": [540, 1200]},
        {"type": "blur", "dur": 0.65},
        {"type": "rise", "dur": 0.70},
        {"type": "slide", "dur": 0.68},
    ]
    tr = {"start": 0.0} if is_first else {"transition": transitions[seed % len(transitions)]}
    font_size = 78 if (is_last and style == "quran") else (75 if style == "quran" else 70)
    beat_obj = {"text": beat, "style": style, "size": font_size, **({"cite": cite} if is_last and cite else {})}
    chip_el = [{"type": "chip", "text": chip, "x": 540, "y": 1605, "solid": False, "at": w_last if is_last else w_first, "enter": "fade"}] if chip else []

    if arch == "salah_masjid":
        return {
            "palette": "night",
            **tr,
            "colors": colors,
            "camera": {"zoom": 0.06, "focus": [540, 1220]},
            "ambient": "stars",
            "beats": [beat_obj],
            "art": [
                {"type": "floor", "style": "dunes", "y": 1425, "hills": 2, "stones": 4, "seed": seed, "at": 0.0, "enter": "none"},
                {"type": "masjid", "x": 755, "y": 1420, "s": 0.72, "glow": 0.95, "at": 0.04, "enter": "fade",
                 "do": [{"at": w_last, "glow": 1.45, "dur": 1.2, "ease": "out"}]},
                {"type": "rug", "x": 295, "y": 1500, "s": 1.12, "dir": 1, "color": "#1E523F", "trim": "#F4C45A", "at": 0.04, "enter": "fade"},
                {"type": "figure", "look": "doll", "x": 295, "y": 1482, "s": 1.25, "dir": 1, "pose": "pray", "glow": 0.75, "at": 0.04, "enter": "fade",
                 "do": [
                     {"at": w_mid, "pose": "ruku", "dur": 0.85, "ease": "inOut"},
                     {"at": w_last, "pose": "sujood", "glow": 1.45, "dur": 1.0, "ease": "out"},
                 ]},
                *chip_el,
            ],
        }

    if arch == "tawbah_chains":
        return {
            "palette": "studio",
            **tr,
            "colors": colors,
            "camera": {"zoom": 0.07, "focus": [540, 1180]},
            "ambient": "motes",
            "beats": [beat_obj],
            "art": [
                {"type": "floor", "style": "spot", "x": 540, "y": 1495, "r": 500, "beam": 1.2, "at": 0.0, "enter": "fade"},
                {"type": "chain", "x": 540, "y": 1020, "len": 490, "links": 9, "broken": 0.0, "color": "soft", "at": 0.05, "enter": "fade",
                 "do": [{"at": w_last, "broken": 1.0, "dur": 1.15, "ease": "out"}]},
                {"type": "rays", "x": 540, "y": 780, "angle": 90, "spread": 58, "len": 760, "count": 13, "intensity": 0.25, "color": "light", "at": 0.06,
                 "do": [{"at": w_last, "intensity": 1.45, "spread": 84, "dur": 1.25, "ease": "out"}]},
                {"type": "figure", "look": "doll", "x": 540, "y": 1485, "s": 1.32, "dir": dir_flip, "pose": "sad", "glow": 0.45, "at": 0.04, "enter": "fade",
                 "do": [
                     {"at": w_mid, "pose": "kneel", "dur": 0.85, "ease": "inOut"},
                     {"at": w_last, "pose": "kneeldua", "glow": 1.4, "dur": 1.1, "ease": "out"},
                 ]},
                *chip_el,
            ],
        }

    if arch == "mizan_scale":
        return {
            "palette": "night",
            **tr,
            "colors": colors,
            "camera": {"zoom": 0.06, "focus": [540, 1210]},
            "ambient": "motes",
            "beats": [beat_obj],
            "art": [
                {"type": "floor", "style": "dunes", "y": 1430, "hills": 3, "stones": 5, "seed": seed, "at": 0.0, "enter": "none"},
                {"type": "balance", "x": 655, "y": 1455, "w": 290, "tilt": -0.5, "color": "accent", "at": 0.04, "enter": "fade",
                 "do": [{"at": w_last, "tilt": 0.68, "dur": 1.35, "ease": "inOut"}]},
                {"type": "orb", "x": 800, "y": 910, "r": 20, "color": "light", "glow": 1.3, "at": w_mid, "enter": "fade",
                 "do": [{"at": w_last, "y": 1245, "glow": 1.7, "dur": 1.1, "ease": "inOut"}]},
                {"type": "figure", "look": "doll", "x": 315, "y": 1480, "s": 1.28, "dir": 1, "pose": "stand", "glow": 0.85, "at": 0.04, "enter": "fade",
                 "do": [{"at": w_last, "pose": "pray", "glow": 1.35, "dur": 1.1, "ease": "out"}]},
                *chip_el,
            ],
        }

    if arch == "time_urgency":
        return {
            "palette": "midnight",
            **tr,
            "colors": colors,
            "camera": {"zoom": 0.065, "focus": [540, 1200]},
            "ambient": "stars",
            "beats": [beat_obj],
            "art": [
                {"type": "floor", "style": "dunes", "y": 1430, "hills": 3, "stones": 6, "seed": seed, "at": 0.0, "enter": "none"},
                {"type": "moon", "x": 825, "y": 845, "r": 42, "glow": 1.1, "at": 0.04, "enter": "fade"},
                {"type": "hourglass", "x": 700, "y": 1300, "h": 235, "p": 0.18, "color": "accent", "at": 0.04, "enter": "fade",
                 "do": [{"at": w_first, "p": 0.86, "dur": 2.4, "ease": "inOut"}]},
                {"type": "figure", "look": "doll", "x": 270, "y": 1480, "s": 1.30, "dir": 1, "pose": "walk", "glow": 0.85, "at": 0.04, "enter": "fade",
                 "do": [
                     {"at": w_first, "x": 435, "dur": 1.8, "ease": "inOut"},
                     {"at": w_last, "pose": "reach", "glow": 1.4, "dur": 0.9, "ease": "out"},
                 ]},
                *chip_el,
            ],
        }

    if arch == "heart_purify":
        return {
            "palette": "moonlit",
            **tr,
            "colors": colors,
            "camera": {"zoom": 0.065, "focus": [540, 1170]},
            "ambient": "stars",
            "beats": [beat_obj],
            "art": [
                {"type": "floor", "style": "spot", "x": 540, "y": 1490, "r": 475, "beam": 1.3, "at": 0.0, "enter": "fade"},
                {"type": "ring", "x": 540, "y": 975, "r": 95, "count": 2, "color": "accent", "at": w_mid, "enter": "fade"},
                {"type": "heart", "x": 540, "y": 975, "size": 152, "fill": 0.42, "stains": 0.58, "clean": 0.0, "color": "#F4C45A", "outline": "accent", "glow": 0.75, "at": 0.04, "enter": "fade",
                 "do": [{"at": w_last, "clean": 1.0, "fill": 0.96, "glow": 1.55, "dur": 1.3, "ease": "out"}]},
                {"type": "figure", "look": "doll", "x": 540, "y": 1480, "s": 1.30, "dir": dir_flip, "pose": "kneel", "glow": 0.75, "at": 0.04, "enter": "fade",
                 "do": [{"at": w_last, "pose": "pray", "glow": 1.35, "dur": 1.15, "ease": "out"}]},
                *chip_el,
            ],
        }

    if arch == "dua_heavens":
        return {
            "palette": "night",
            **tr,
            "colors": colors,
            "camera": {"zoom": 0.065, "focus": [540, 1180]},
            "ambient": "stars",
            "beats": [beat_obj],
            "art": [
                {"type": "floor", "style": "dunes", "y": 1435, "hills": 3, "stones": 4, "seed": seed, "at": 0.0, "enter": "none"},
                {"type": "rays", "x": 540, "y": 760, "angle": 90, "spread": 56, "len": 760, "count": 14, "intensity": 0.45, "color": "light", "at": 0.04,
                 "do": [{"at": w_last, "intensity": 1.55, "spread": 82, "dur": 1.35, "ease": "out"}]},
                {"type": "particles", "area": [300, 820, 480, 620], "count": 30, "color": "light", "speed": 38, "dir": "up", "at": 0.05},
                {"type": "orb", "x": 540, "y": 1190, "r": 18, "color": "light", "glow": 1.35, "at": w_first, "enter": "fade",
                 "do": [{"at": w_last, "y": 845, "glow": 1.8, "dur": 1.5, "ease": "out"}]},
                {"type": "figure", "look": "doll", "x": 540, "y": 1485, "s": 1.34, "dir": 1, "pose": "kneel", "glow": 0.85, "at": 0.04, "enter": "fade",
                 "do": [{"at": w_mid, "pose": "kneeldua", "glow": 1.48, "dur": 1.2, "ease": "out"}]},
                *chip_el,
            ],
        }

    if arch == "darkness_lantern":
        return {
            "palette": "studio",
            **tr,
            "colors": colors,
            "camera": {"zoom": 0.06, "focus": [540, 1200]},
            "ambient": "motes",
            "beats": [beat_obj],
            "art": [
                {"type": "floor", "style": "dunes", "y": 1435, "hills": 2, "stones": 5, "seed": seed, "at": 0.0, "enter": "none"},
                {"type": "lantern", "x": 650, "y": 775, "len": 165, "glow": 0.75, "sway": 1.0, "color": "accent", "at": 0.03, "enter": "fade",
                 "do": [{"at": w_last, "glow": 1.65, "dur": 1.3, "ease": "out"}]},
                {"type": "particles", "area": [420, 880, 420, 520], "count": 22, "color": "light", "speed": 26, "dir": "up", "at": 0.06},
                {"type": "figure", "look": "doll", "x": 385, "y": 1480, "s": 1.32, "dir": 1, "pose": "think", "glow": 0.7, "at": 0.04, "enter": "fade",
                 "do": [{"at": w_last, "pose": "lookup", "glow": 1.38, "dur": 1.2, "ease": "out"}]},
                *chip_el,
            ],
        }

    if arch == "quran_rahl":
        return {
            "palette": "night",
            **tr,
            "colors": colors,
            "camera": {"zoom": 0.06, "focus": [540, 1200]},
            "ambient": "stars",
            "beats": [beat_obj],
            "art": [
                {"type": "floor", "style": "dunes", "y": 1425, "hills": 3, "stones": 5, "seed": seed, "at": 0.0, "enter": "none"},
                {"type": "rahl", "x": 655, "y": 1475, "s": 1.18, "glow": 1.0, "at": 0.04, "enter": "fade",
                 "do": [{"at": w_last, "glow": 1.6, "dur": 1.2, "ease": "out"}]},
                {"type": "particles", "area": [340, 850, 460, 560], "count": 28, "color": "light", "speed": 34, "dir": "up", "at": 0.05},
                {"type": "figure", "look": "doll", "x": 365, "y": 1480, "s": 1.32, "dir": 1, "pose": "read", "glow": 0.9, "at": 0.04, "enter": "fade",
                 "do": [{"at": w_last, "pose": "dua", "glow": 1.45, "dur": 1.2, "ease": "out"}]},
                *chip_el,
            ],
        }

    if arch == "trials_rain_relief":
        return {
            "palette": "forest",
            **tr,
            "colors": colors,
            "camera": {"zoom": 0.055, "panX": 36 * dir_flip, "focus": [540, 1220]},
            "ambient": "motes",
            "beats": [beat_obj],
            "art": [
                {"type": "floor", "style": "land", "y": 1295, "mtn": 145, "water": False, "path": False, "trees": 2, "seed": seed, "at": 0.0, "enter": "none"},
                {"type": "drops", "area": [260, 770, 560, 340], "count": 16, "speed": 230, "color": "light", "at": 0.05, "enter": "fade"},
                {"type": "well", "x": 285, "y": 1490, "s": 0.76, "water": 0.25, "glow": 0.5, "at": 0.04, "enter": "fade",
                 "do": [{"at": w_last, "water": 1.0, "glow": 1.25, "dur": 1.3, "ease": "out"}]},
                {"type": "ptree", "x": 765, "y": 1465, "s": 1.55, "grow": 0.45, "fruit": 1, "glow": 0.6, "at": 0.04, "enter": "fade",
                 "do": [{"at": w_last, "grow": 1.0, "glow": 1.3, "dur": 1.35, "ease": "back"}]},
                {"type": "figure", "look": "doll", "x": 505, "y": 1490, "s": 1.28, "dir": 1, "pose": "kneel", "glow": 0.85, "at": 0.04, "enter": "fade",
                 "do": [{"at": w_last, "pose": "armsup", "glow": 1.45, "dur": 1.25, "ease": "out"}]},
                *chip_el,
            ],
        }

    if arch == "tawakkul_bird_horizon":
        return {
            "palette": "moonlit",
            **tr,
            "colors": colors,
            "camera": {"zoom": 0.05, "panX": 52 * dir_flip, "focus": [540, 1210]},
            "ambient": "stars",
            "beats": [beat_obj],
            "art": [
                {"type": "floor", "style": "land", "y": 1290, "mtn": 165, "water": False, "path": False, "trees": 3, "seed": seed, "at": 0.0, "enter": "none"},
                {"type": "house", "x": 745, "y": 1445, "w": 185, "glow": 0.95, "color": "accent", "at": 0.04, "enter": "fade",
                 "do": [{"at": w_last, "glow": 1.5, "dur": 1.2, "ease": "out"}]},
                {"type": "bird", "s": 1.25, "flap": 1, "carry": 1, "color": "light", "path": [[190, 1020], [510, 825], [735, 965]], "p": 0.0, "at": 0.05, "enter": "fade",
                 "do": [{"at": w_first, "p": 1.0, "dur": 2.2, "ease": "inOut"}]},
                {"type": "figure", "look": "doll", "x": 340, "y": 1485, "s": 1.30, "dir": 1, "pose": "lookup", "glow": 0.9, "at": 0.04, "enter": "fade",
                 "do": [{"at": w_last, "pose": "dua", "glow": 1.4, "dur": 1.15, "ease": "out"}]},
                *chip_el,
            ],
        }

    if arch == "sea_tranquility":
        return {
            "palette": "sea",
            **tr,
            "colors": colors,
            "camera": {"zoom": 0.05, "panX": -46 * dir_flip, "focus": [540, 1210]},
            "ambient": "stars",
            "beats": [beat_obj],
            "art": [
                {"type": "floor", "style": "land", "y": 1195, "mtn": 130, "water": True, "sea": 215, "path": False, "trees": 0, "seed": seed, "at": 0.0, "enter": "none"},
                {"type": "moon", "x": 790, "y": 835, "r": 46, "full": True, "glow": 1.25, "at": 0.03, "enter": "fade"},
                {"type": "figure", "look": "doll", "x": 310, "y": 1500, "s": 1.28, "dir": 1, "pose": "walk", "glow": 0.95, "at": 0.04, "enter": "fade",
                 "do": [
                     {"at": w_first, "x": 475, "dur": 2.0, "ease": "inOut"},
                     {"at": w_last, "pose": "lookup", "glow": 1.45, "dur": 1.0, "ease": "out"},
                 ]},
                *chip_el,
            ],
        }

    if arch == "forgive_brotherhood":
        return {
            "palette": "dusk",
            **tr,
            "colors": colors,
            "camera": {"zoom": 0.055, "focus": [540, 1230]},
            "ambient": "motes",
            "beats": [beat_obj],
            "art": [
                {"type": "floor", "style": "plaza", "y": 1390, "seed": seed, "at": 0.0, "enter": "none"},
                {"type": "orb", "x": 540, "y": 1135, "r": 22, "color": "accent", "glow": 0.4, "at": w_mid, "enter": "fade",
                 "do": [{"at": w_last, "glow": 1.65, "r": 28, "dur": 1.2, "ease": "out"}]},
                {"type": "figure", "look": "doll", "x": 330, "y": 1495, "s": 1.26, "dir": 1, "pose": "stand", "glow": 0.75, "at": 0.04, "enter": "fade",
                 "do": [
                     {"at": w_first, "x": 430, "dur": 1.6, "ease": "inOut"},
                     {"at": w_last, "pose": "give", "glow": 1.35, "dur": 1.0, "ease": "out"},
                 ]},
                {"type": "figure", "look": "doll", "x": 750, "y": 1495, "s": 1.26, "dir": -1, "pose": "bow", "glow": 0.75, "at": 0.04, "enter": "fade",
                 "do": [
                     {"at": w_first, "x": 650, "dur": 1.6, "ease": "inOut"},
                     {"at": w_last, "pose": "pray", "glow": 1.35, "dur": 1.0, "ease": "out"},
                 ]},
                *chip_el,
            ],
        }

    if arch == "ascend_jannah_stairs":
        return {
            "palette": "amber",
            **tr,
            "colors": colors,
            "camera": {"zoom": 0.06, "focus": [540, 1210]},
            "ambient": "motes",
            "beats": [beat_obj],
            "art": [
                {"type": "floor", "style": "dunes", "y": 1430, "hills": 3, "stones": 4, "seed": seed, "at": 0.0, "enter": "none"},
                {"type": "rays", "x": 790, "y": 1160, "angle": -90, "spread": 78, "len": 480, "count": 12, "intensity": 0.9, "color": "light", "at": 0.04,
                 "do": [{"at": w_last, "intensity": 1.65, "spread": 98, "dur": 1.3, "ease": "out"}]},
                {"type": "block", "x": 455, "y": 1495, "w": 175, "h": 65, "dz": 75, "color": "#2E6F65", "at": 0.02, "enter": "fade"},
                {"type": "block", "x": 615, "y": 1495, "w": 175, "h": 135, "dz": 75, "color": "#388477", "at": 0.04, "enter": "fade"},
                {"type": "block", "x": 775, "y": 1495, "w": 175, "h": 205, "dz": 75, "color": "#459B8B", "at": 0.06, "enter": "fade"},
                {"type": "figure", "look": "doll", "x": 285, "y": 1495, "s": 1.25, "dir": 1, "pose": "lookup", "glow": 0.9, "at": 0.04, "enter": "fade",
                 "do": [
                     {"at": w_first, "x": 615, "y": 1360, "dur": 1.9, "ease": "inOut"},
                     {"at": w_last, "pose": "armsup", "glow": 1.55, "dur": 1.1, "ease": "out"},
                 ]},
                *chip_el,
            ],
        }

    if arch == "self_mirror_accountability":
        return {
            "palette": "room",
            **tr,
            "colors": colors,
            "camera": {"zoom": 0.055, "focus": [540, 1215]},
            "ambient": "motes",
            "beats": [beat_obj],
            "art": [
                {"type": "floor", "style": "room", "y": 1385, "win": [825, 875], "ww": 142, "wh": 186, "seed": seed, "at": 0.0, "enter": "none"},
                {"type": "mirror", "x": 690, "y": 1475, "s": 1.0, "stains": 0.65, "clean": 0.0, "reflect": 0.25, "glow": 0.45, "at": 0.04, "enter": "fade",
                 "do": [{"at": w_last, "clean": 1.0, "reflect": 0.95, "glow": 1.4, "dur": 1.3, "ease": "out"}]},
                {"type": "figure", "look": "doll", "x": 360, "y": 1480, "s": 1.30, "dir": 1, "pose": "think", "glow": 0.7, "at": 0.04, "enter": "fade",
                 "do": [{"at": w_last, "pose": "pray", "glow": 1.3, "dur": 1.15, "ease": "out"}]},
                *chip_el,
            ],
        }

    if arch == "journey_path_guidance":
        return {
            "palette": "moonlit",
            **tr,
            "colors": colors,
            "camera": {"zoom": 0.055, "panX": 58 * dir_flip, "focus": [540, 1210]},
            "ambient": "stars",
            "beats": [beat_obj],
            "art": [
                {"type": "floor", "style": "land", "y": 1280, "mtn": 170, "water": False, "path": False, "trees": 4, "seed": seed, "at": 0.0, "enter": "none"},
                {"type": "orb", "x": 760, "y": 855, "r": 42, "color": "light", "glow": 1.15, "at": 0.03, "enter": "fade",
                 "do": [{"at": w_last, "glow": 1.7, "y": 825, "dur": 1.4, "ease": "out"}]},
                {"type": "figure", "look": "doll", "x": 270, "y": 1495, "s": 1.30, "dir": 1, "pose": "walk", "glow": 0.95, "at": 0.04, "enter": "fade",
                 "do": [
                     {"at": w_first, "x": 495, "dur": 2.0, "ease": "inOut"},
                     {"at": w_last, "pose": "dua", "glow": 1.5, "dur": 1.1, "ease": "out"},
                 ]},
                *chip_el,
            ],
        }

    # Default / Finale: "mercy_open_door"
    return {
        "palette": "amber",
        **tr,
        "colors": colors,
        "camera": {"zoom": 0.06, "focus": [540, 1200]},
        "ambient": "motes",
        "beats": [beat_obj],
        "art": [
            {"type": "floor", "style": "dunes", "y": 1420, "hills": 3, "stones": 6, "seed": seed, "at": 0.0, "enter": "none"},
            {"type": "rays", "x": 650, "y": 1250, "angle": -90, "spread": 84, "len": 490, "count": 13, "intensity": 1.05, "color": "light", "at": 0.04,
             "do": [{"at": w_last, "intensity": 1.75, "spread": 104, "dur": 1.45, "ease": "out"}]},
            {"type": "door", "x": 650, "y": 1435, "w": 225, "h": 360, "glow": 1.35, "open": 0.55, "beam": -1, "at": 0.04,
             "do": [{"at": w_last, "open": 1.0, "glow": 1.85, "dur": 1.3, "ease": "inOut"}]},
            {"type": "figure", "look": "doll", "x": 295, "y": 1470, "s": 1.32, "dir": 1, "pose": "stand", "glow": 1.0, "at": 0.04, "enter": "fade",
             "do": [
                 {"at": w_first, "x": 430, "glow": 1.35, "dur": 1.6, "ease": "inOut"},
                 {"at": w_last, "pose": "dua", "glow": 1.68, "dur": 1.2, "ease": "out"},
             ]},
            *chip_el,
        ],
    }


def build_story_json(
    title: str,
    kicker: str,
    beats: list[str],
    cite: str,
    chip: str,
    is_quran: bool = True,
    theme: str = "guidance",
    ep_id: str = "",
) -> dict:
    seed_src = f"{ep_id}|{title}|{kicker}"
    ep_seed = int(hashlib.sha256(seed_src.encode("utf-8")).hexdigest()[:8], 16)
    journey = COLOR_JOURNEYS[ep_seed % len(COLOR_JOURNEYS)]
    archetypes = select_episode_archetypes(beats, theme=theme, ep_seed=ep_seed)

    style = "quran" if is_quran else "speech"
    scenes = []
    n = max(1, len(beats))

    for idx, (btxt, arch) in enumerate(zip(beats, archetypes)):
        is_first = idx == 0
        is_last = idx == n - 1
        # Progress color atmosphere across acts (Act 0 = opening, Act 1 = middle body, Act 2 = warm dawn landing)
        if is_last:
            act_colors = dict(journey[2])
        elif idx == 0:
            act_colors = dict(journey[0])
        else:
            act_colors = dict(journey[1 if idx < n - 2 or n <= 3 else 1])

        sc = build_scene_from_archetype(
            arch=arch,
            beat=btxt,
            colors=act_colors,
            chip=chip if (is_first or is_last) else "",
            cite=cite,
            is_first=is_first,
            is_last=is_last,
            style=style,
            seed=(ep_seed + idx * 7) % 97 + 1,
        )
        sc["id"] = f"s{idx + 1}_{arch}"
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