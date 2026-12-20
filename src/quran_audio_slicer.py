"""Downloads Sheikh Ahmed Kaseb's 320kbps Surah MP3 from Way2Quran, locates exact Ayat via
canonical text + faster-whisper + 10ms RMS breath-pause scanning, and prepares voice.wav + words.json + beats."""

import difflib
import json
import os
import re
import subprocess
import wave
import numpy as np
import requests
from faster_whisper import WhisperModel

UA = "Mozilla/5.0 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)"


def normalize_ar(s: str) -> str:
    s = re.sub(r"[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed﴿﴾۝*|^،.؟!؛:\-]", "", s)
    s = re.sub(r"[إأآٱ]", "ا", s)
    s = s.replace("ى", "ي").replace("ؤ", "و").replace("ئ", "ي").replace("ة", "ه")
    return re.sub(r"\s+", " ", s).strip()


def fetch_surah_ayat(surah: int) -> list[dict]:
    r = requests.get(f"https://api.alquran.cloud/v1/surah/{surah}/quran-uthmani", headers={"User-Agent": UA}, timeout=30)
    r.raise_for_status()
    ayahs = r.json()["data"]["ayahs"]
    out = []
    for a in ayahs:
        txt = a["text"].strip()
        if surah != 1 and a["numberInSurah"] == 1:
            bism = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ"
            if txt.startswith(bism):
                txt = txt[len(bism):].strip()
        out.append({"num": a["numberInSurah"], "text": txt, "norm": normalize_ar(txt)})
    return out


def chunk_quran_words_into_beats(uthmani_ayat: list[str]) -> list[str]:
    words = " ".join(uthmani_ayat).split()
    beats = []
    chunk_size = max(5, min(8, round(len(words) / max(3, min(6, round(len(words) / 6))))))
    for i in range(0, len(words), chunk_size):
        seg = words[i : i + chunk_size]
        if len(seg) < 3 and beats:
            beats[-1] = beats[-1] + " " + " ".join(seg)
        else:
            mid = max(1, len(seg) // 2)
            seg[mid - 1] = f"*{seg[mid - 1]}*"
            line = " ".join(seg[:mid]) + "|" + " ".join(seg[mid:])
            beats.append(line)
    if beats:
        beats[0] = "﴿" + beats[0]
        beats[-1] = beats[-1] + "﴾"
    return beats


def find_quietest_point(wav_path: str, center_sec: float, before: float, after: float) -> float:
    with wave.open(wav_path, "rb") as wf:
        sr = wf.getframerate()
        pcm = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    t0 = max(0.0, center_sec - before)
    t1 = min(len(pcm) / sr - 0.03, center_sec + after)
    best_t, best_rms = center_sec, 1e9
    t = t0
    while t <= t1:
        i0, i1 = int(t * sr), int((t + 0.03) * sr)
        if i1 > i0:
            rms = float(np.sqrt(np.mean(pcm[i0:i1] ** 2) + 1e-12))
            if rms < best_rms:
                best_rms, best_t = rms, t
        t += 0.015
    return best_t


def prepare_quran_episode(ep: dict, work_dir: str, whisper_model_name: str = "medium") -> tuple[str, list[str], str]:
    """Downloads Surah MP3, slices exact Ayat into work_dir/reel01/voice.wav + words.json, returns (reel_dir, beats, cite)."""
    surah = int(ep["surah"])
    a_start = int(ep["ayah_start"])
    a_end = int(ep["ayah_end"])
    os.makedirs(work_dir, exist_ok=True)
    reel_dir = os.path.join(work_dir, "reel01")
    os.makedirs(reel_dir, exist_ok=True)

    mp3_url = f"https://media.way2quran.com/ahmed-kaseb/hafs-an-asim/{surah:03d}.mp3"
    mp3_path = os.path.join(work_dir, f"kaseb_{surah:03d}.mp3")
    if not os.path.exists(mp3_path):
        with requests.get(mp3_url, headers={"User-Agent": UA}, stream=True, timeout=180) as r:
            r.raise_for_status()
            with open(mp3_path, "wb") as f:
                for chunk in r.iter_content(chunk_size=262144):
                    if chunk:
                        f.write(chunk)

    total_dur = float(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", mp3_path],
            text=True,
        ).strip()
    )

    ayat = fetch_surah_ayat(surah)
    target_ayat = [a for a in ayat if a_start <= a["num"] <= a_end]
    target_tokens = " ".join(a["norm"] for a in target_ayat).split()

    # Estimate proportional window inside Surah MP3
    total_chars = sum(len(a["norm"]) for a in ayat) or 1
    chars_before = sum(len(a["norm"]) for a in ayat if a["num"] < a_start)
    chars_span = sum(len(a["norm"]) for a in target_ayat)
    est_start = (chars_before / total_chars) * total_dur
    est_span = max(25.0, (chars_span / total_chars) * total_dur)

    win_start = max(0.0, est_start - min(180.0, max(55.0, total_dur * 0.08)))
    win_dur = min(total_dur - win_start, est_span + min(360.0, max(110.0, total_dur * 0.16)))

    win_wav = os.path.join(work_dir, "window16k.wav")
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-ss", f"{win_start:.2f}", "-t", f"{win_dur:.2f}", "-i", mp3_path, "-ar", "16000", "-ac", "1", win_wav],
        check=True,
    )

    model = WhisperModel(whisper_model_name, device="cpu", compute_type="int8")
    prompt_hint = " ".join(a["text"] for a in target_ayat)[:220]
    segs, _ = model.transcribe(win_wav, language="ar", word_timestamps=True, beam_size=5, initial_prompt=prompt_hint)

    trans_words = []
    for s in segs:
        for w in s.words or []:
            nw = normalize_ar(w.word)
            if nw:
                trans_words.append({"raw": w.word.strip(), "norm": nw, "start": float(w.start), "end": float(w.end)})

    # Sequence-align target_tokens inside trans_words
    tw_norms = [x["norm"] for x in trans_words]
    sm = difflib.SequenceMatcher(None, tw_norms, target_tokens, autojunk=False)
    blocks = [b for b in sm.get_matching_blocks() if b.size > 0]
    if not blocks:
        raise RuntimeError(f"Could not align Surah {surah} Ayat {a_start}-{a_end} in audio window.")

    first_idx = blocks[0].a - blocks[0].b
    last_block = blocks[-1]
    last_idx = last_block.a + (len(target_tokens) - last_block.b) - 1
    first_idx = max(0, min(len(trans_words) - 1, first_idx))
    last_idx = max(first_idx, min(len(trans_words) - 1, last_idx))

    prev_end = trans_words[first_idx - 1]["end"] if first_idx > 0 else max(0.0, trans_words[first_idx]["start"] - 0.5)
    next_start = trans_words[last_idx + 1]["start"] if last_idx + 1 < len(trans_words) else min(win_dur, trans_words[last_idx]["end"] + 0.6)

    cut_rel_start = find_quietest_point(win_wav, prev_end + 0.15, 0.2, max(0.2, trans_words[first_idx]["start"] - prev_end))
    cut_rel_end = find_quietest_point(win_wav, trans_words[last_idx]["end"] + 0.15, 0.15, max(0.25, next_start - trans_words[last_idx]["end"]))

    abs_start = max(0.0, win_start + cut_rel_start)
    abs_end = min(total_dur, win_start + max(cut_rel_start + 12.0, cut_rel_end))
    clip_dur = abs_end - abs_start

    voice_wav = os.path.join(reel_dir, "voice.wav")
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-ss", f"{abs_start:.3f}", "-to", f"{abs_end:.3f}", "-i", mp3_path,
            "-af", f"afade=t=in:st=0:d=0.035,afade=t=out:st={max(0.1, clip_dur - 0.28):.3f}:d=0.28,loudnorm=I=-15:TP=-1.5:LRA=11",
            "-ar", "48000", "-ac", "1", voice_wav,
        ],
        check=True,
    )

    # Re-transcribe final cut clip for exact frame-accurate word sync
    cut16_wav = os.path.join(reel_dir, "voice16k.wav")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", voice_wav, "-ar", "16000", "-ac", "1", cut16_wav], check=True)
    segs2, info2 = model.transcribe(cut16_wav, language="ar", word_timestamps=True, beam_size=5, initial_prompt=prompt_hint)

    words_out = []
    for s in segs2:
        for w in s.words or []:
            if w.word.strip():
                words_out.append({"w": w.word.strip(), "start": round(float(w.start), 3), "end": round(float(w.end), 3)})
    if words_out:
        words_out[0]["start"] = min(words_out[0]["start"], 0.08)

    with open(os.path.join(reel_dir, "words.json"), "w", encoding="utf-8") as f:
        json.dump(
            {
                "duration": round(float(info2.duration), 3),
                "source": voice_wav,
                "ranges": [[0.0, round(float(info2.duration), 3)]],
                "gap": 0.0,
                "source_start": 0.0,
                "words": words_out,
            },
            f,
            ensure_ascii=False,
            indent=2,
        )

    # Build clean Uthmani beats from canonical tokens matched to spoken words
    beats = chunk_quran_words_into_beats([a["text"] for a in target_ayat])
    ayah_label = f"الآية {a_start}" if a_start == a_end else f"الآيات {a_start} - {a_end}"
    cite = f"سورة {ep['surah_name']}: {ayah_label} • تلاوة الشيخ أحمد كاسب"
    return reel_dir, beats, cite
