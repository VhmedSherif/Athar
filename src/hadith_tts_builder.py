"""Generates Arabic narration for Spoken Tadabbur episodes via Google Gemini API TTS (if GEMINI_API_KEY
is set), discovering active TTS models automatically so future model upgrades never break the pipeline."""

import base64
import json
import os
import subprocess
import wave
import requests
from faster_whisper import WhisperModel

UA = "Mozilla/5.0 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)"


def discover_tts_models(api_key: str) -> list[str]:
    preferred = [
        "gemini-2.5-flash-preview-tts",
        "gemini-2.5-flash-tts",
        "gemini-3.1-flash-tts",
        "gemini-3.8-flash-tts",
    ]
    try:
        r = requests.get(
            f"https://generativelanguage.googleapis.com/v1beta/models?key={api_key}",
            headers={"User-Agent": UA},
            timeout=20,
        )
        if r.ok:
            avail = [m["name"].replace("models/", "") for m in r.json().get("models", []) if "tts" in m.get("name", "").lower()]
            ordered = [m for m in preferred if m in avail] + [m for m in avail if m not in preferred]
            if ordered:
                return ordered
    except Exception:
        pass
    return preferred


def synthesize_gemini_tts(script_text: str, out_raw_wav: str, api_key: str) -> None:
    last_err = None
    for model_name in discover_tts_models(api_key):
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
        payload = {
            "contents": [{"parts": [{"text": f"اقرأ هذا النص العربي الفصيح بصوت هادئ وقور وواضح ومؤثر:\n{script_text}"}]}],
            "generationConfig": {
                "responseModalities": ["AUDIO"],
                "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": "Orus"}}},
            },
        }
        r = requests.post(url, headers={"User-Agent": UA, "Content-Type": "application/json"}, json=payload, timeout=90)
        if not r.ok:
            last_err = f"{model_name}: HTTP {r.status_code} {r.text[:200]}"
            continue
        data = r.json()
        try:
            inline = data["candidates"][0]["content"]["parts"][0]["inlineData"]
            pcm_bytes = base64.b64decode(inline["data"])
            mime = inline.get("mimeType", "audio/L16;rate=24000")
            rate = 24000
            if "rate=" in mime:
                rate = int(mime.split("rate=")[1].split(";")[0])
            with wave.open(out_raw_wav, "wb") as wf:
                wf.setnchannels(1)
                wf.setsampwidth(2)
                wf.setframerate(rate)
                wf.writeframes(pcm_bytes)
            return
        except Exception as exc:
            last_err = f"{model_name} parse error: {exc}"
    raise RuntimeError(f"Gemini TTS failed across candidate models: {last_err}")


def prepare_hadith_episode(ep: dict, work_dir: str, api_key: str, whisper_model_name: str = "medium") -> tuple[str, list[str], str]:
    os.makedirs(work_dir, exist_ok=True)
    reel_dir = os.path.join(work_dir, "reel01")
    os.makedirs(reel_dir, exist_ok=True)

    raw_wav = os.path.join(work_dir, "tts_raw.wav")
    synthesize_gemini_tts(ep["script"], raw_wav, api_key)

    voice_wav = os.path.join(reel_dir, "voice.wav")
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error", "-i", raw_wav,
            "-af", "silenceremove=start_periods=1:start_duration=0.05:start_threshold=-42dB:stop_periods=-1:stop_duration=0.38:stop_threshold=-42dB,loudnorm=I=-15:TP=-1.5:LRA=11",
            "-ar", "48000", "-ac", "1", voice_wav,
        ],
        check=True,
    )

    w16 = os.path.join(reel_dir, "voice16k.wav")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", voice_wav, "-ar", "16000", "-ac", "1", w16], check=True)
    model = WhisperModel(whisper_model_name, device="cpu", compute_type="int8")
    segs, info = model.transcribe(w16, language="ar", word_timestamps=True, beam_size=5, initial_prompt=ep["script"][:220])

    words_out = []
    for s in segs:
        for w in s.words or []:
            if w.word.strip():
                words_out.append({"w": w.word.strip(), "start": round(float(w.start), 3), "end": round(float(w.end), 3)})
    if words_out:
        words_out[0]["start"] = min(words_out[0]["start"], 0.06)

    with open(os.path.join(reel_dir, "words.json"), "w", encoding="utf-8") as f:
        json.dump(
            {
                "duration": round(float(info.duration), 3),
                "source": voice_wav,
                "ranges": [[0.0, round(float(info.duration), 3)]],
                "gap": 0.0,
                "source_start": 0.0,
                "words": words_out,
            },
            f,
            ensure_ascii=False,
            indent=2,
        )

    return reel_dir, ep["beats"], ep["source_cite"]
