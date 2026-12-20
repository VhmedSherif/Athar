"""Selects the next unpublished episode (alternating Spoken Tadabbur <-> Sheikh Ahmed Kaseb Qur'an),
and auto-expands across all 114 Surahs of the Qur'an once the curated bank finishes so it runs for years."""

import json
import os
import requests

UA = "Mozilla/5.0 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)"


def build_caption(ep: dict, is_quran: bool) -> str:
    if is_quran:
        ayah_ref = f"({ep['ayah_start']})" if ep["ayah_start"] == ep["ayah_end"] else f"({ep['ayah_start']} - {ep['ayah_end']})"
        return (
            f"{ep['title']} من سورة {ep['surah_name']} {ayah_ref} بصوت القارئ الشيخ أحمد كاسب.\n\n"
            f"{ep['story_insight']}.\n\n"
            f"{ep['chip']}.\n\n"
            f"احفظ هذه التلاوة لتعود إليها كلما احتاج قلبك إلى السكينة.\n\n"
            f"{ep['hashtags']}"
        )
    return (
        f"{ep['title']} ({ep['source_cite']}).\n\n"
        f"{ep['story_insight']}.\n\n"
        f"{ep['chip']}.\n\n"
        f"احفظ المقطع وشاركه مع من تحب لعل كلمة واحدة تفتح باب طمأنينة في قلبه.\n\n"
        f"{ep['hashtags']}"
    )


def auto_expand_mushaf_passage(completed_ids: set[str]) -> dict:
    """Walks Surahs 114 down to 2 dynamically to generate 600+ non-repeating ~35-50s Qur'anic episodes."""
    for surah in list(range(78, 115)) + list(range(36, 78)) + list(range(2, 36)):
        r = requests.get(f"https://api.alquran.cloud/v1/surah/{surah}/quran-uthmani", headers={"User-Agent": UA}, timeout=30)
        if not r.ok:
            continue
        data = r.json()["data"]
        sname = data["name"].replace("سُورَةُ ", "").replace("سورة ", "").strip()
        ayahs = data["ayahs"]
        i = 0
        while i < len(ayahs):
            words_acc = 0
            j = i
            while j < len(ayahs) and (words_acc < 26 or j == i):
                words_acc += len(ayahs[j]["text"].split())
                if words_acc > 52 and j > i:
                    break
                j += 1
            a0 = ayahs[i]["numberInSurah"]
            a1 = ayahs[j - 1]["numberInSurah"]
            ep_id = f"quran_{surah:03d}_{a0:03d}_{a1:03d}"
            if ep_id not in completed_ids:
                first_words = " ".join(ayahs[i]["text"].split()[:4])
                gold_words = " ".join(ayahs[i]["text"].split()[4:8]) or sname
                return {
                    "id": ep_id,
                    "surah": surah,
                    "surah_name": sname,
                    "ayah_start": a0,
                    "ayah_end": a1,
                    "theme": "guidance",
                    "title": f"آيات السكينة والتدبر من سورة {sname}",
                    "kicker": f"تلاوة خاشعة • سورة {sname}",
                    "cover_top": f"﴿{first_words}",
                    "cover_gold": f"{gold_words}﴾",
                    "chip": f"سورة {sname} • تلاوة القارئ الشيخ أحمد كاسب",
                    "story_insight": f"وقفة تدبرية مسائية مع آيات سورة {sname} بصوت القارئ الشيخ أحمد كاسب",
                    "yt_title": f"تلاوة خاشعة تريح القلب من سورة {sname} بصوت الشيخ أحمد كاسب | أثر #shorts"[:95],
                    "hashtags": f"#سورة_{sname.replace(' ', '_')} #الشيخ_أحمد_كاسب #القرآن_الكريم #أثر",
                }
            i = j
    # If entire 6,236-ayah Mushaf completed (~2+ years!), start Khatmah cycle 2 cleanly
    cycle = len(completed_ids) // 600 + 2
    return {
        "id": f"quran_cycle{cycle}_094_001_008",
        "surah": 94,
        "surah_name": "الشرح",
        "ayah_start": 1,
        "ayah_end": 8,
        "theme": "sabr",
        "title": "فإن مع العسر يسرا - سورة الشرح",
        "kicker": "انشراح الصدر • سورة الشرح",
        "cover_top": "فَإِنَّ مَعَ الْعُسْرِ",
        "cover_gold": "يُسْرًا",
        "chip": "لن يغلب عسرٌ واحدٌ يسرين اثنين من ربك",
        "story_insight": "ومع كل ضيق يسران من الله لا يغلبهما عسر",
        "yt_title": "فإن مع العسر يسرا.. سورة الشرح بصوت الشيخ أحمد كاسب | أثر #shorts",
        "hashtags": "#سورة_الشرح #الشيخ_أحمد_كاسب #القرآن_الكريم #أثر",
    }


def select_next_episode(root_dir: str, has_gemini_key: bool) -> tuple[str, dict]:
    ledger_path = os.path.join(root_dir, "ledger/published_ledger.json")
    ledger = json.load(open(ledger_path, encoding="utf-8"))
    completed = set(ledger.get("completed_ids", []))
    last_type = ledger.get("last_type", "quran")

    quran_bank = json.load(open(os.path.join(root_dir, "curriculum/quran_passages.json"), encoding="utf-8"))
    hadith_bank = json.load(open(os.path.join(root_dir, "curriculum/hadith_tadabbur_bank.json"), encoding="utf-8"))

    want_hadith = (last_type == "quran") and has_gemini_key
    if want_hadith:
        for h in hadith_bank:
            if h["id"] not in completed:
                return "hadith", h

    for q in quran_bank:
        if q["id"] not in completed:
            return "quran", q

    return "quran", auto_expand_mushaf_passage(completed)
