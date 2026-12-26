"""Generates warm, natural Arabic narration for Spoken Tadabbur episodes via Google Gemini 3.8 TTS
(/v1beta/interactions with voice 'Charon', turn-level speech_metadata.style, and preserved natural breathing)."""

import base64
import json
import os
import re
import subprocess
import wave
import requests
from faster_whisper import WhisperModel

UA = "Mozilla/5.0 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)"
DEFAULT_VOICE = "Charon"
WARM_ARABIC_STYLE = (
    "Warm, deeply human, intimate and unhurried Arabic spiritual reflection, "
    "soft contemplative bedtime storytelling tone with natural breathing and heartfelt sincerity"
)


def _write_wav_bytes(audio_bytes: bytes, out_raw_wav: str, mime: str = "audio/wav") -> None:
    if audio_bytes[:4] == b"RIFF":
        with open(out_raw_wav, "wb") as f:
            f.write(audio_bytes)
        return
    rate = 24000
    if "rate=" in mime:
        try:
            rate = int(mime.split("rate=")[1].split(";")[0])
        except ValueError:
            rate = 24000
    with wave.open(out_raw_wav, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(rate)
        wf.writeframes(audio_bytes)


def synthesize_gemini_tts(script_text: str, out_raw_wav: str, api_key: str) -> None:
    headers = {"x-goog-api-key": api_key, "User-Agent": UA, "Content-Type": "application/json"}
    last_err = None

    # 1. Primary next-gen Gemini 3.8 TTS (/v1beta/interactions) with Charon & speech_metadata.style
    for model_name in ("gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"):
        payload = {
            "model": model_name,
            "input": [{
                "type": "user_input",
                "content": [{
                    "type": "text",
                    "text": script_text.strip(),
                    "annotations": [{"type": "speech_metadata", "style": WARM_ARABIC_STYLE}],
                }],
            }],
            "response_format": {"type": "audio"},
            "generation_config": {"speech_config": [{"voice": DEFAULT_VOICE}]},
        }
        try:
            r = requests.post("https://generativelanguage.googleapis.com/v1beta/interactions", headers=headers, json=payload, timeout=120)
            if not r.ok:
                last_err = f"{model_name}: HTTP {r.status_code} {r.text[:200]}"
                continue
            data = r.json()
            chunks = [
                (c.get("data"), c.get("mime_type") or c.get("mimeType") or "audio/wav")
                for step in data.get("steps", []) if step.get("type") == "model_output"
                for c in step.get("content", []) if c.get("type") == "audio" and c.get("data")
            ]
            if not chunks and isinstance(data.get("output_audio"), dict) and data["output_audio"].get("data"):
                chunks = [(data["output_audio"]["data"], data["output_audio"].get("mime_type") or "audio/wav")]
            if chunks:
                _write_wav_bytes(base64.b64decode(chunks[-1][0]), out_raw_wav, chunks[-1][1])
                print(f"[TTS] Synthesized natural Arabic narration with {model_name} ({DEFAULT_VOICE}).")
                return
            last_err = f"{model_name}: missing audio block"
        except Exception as exc:
            last_err = f"{model_name}: {exc}"

    # 2. Fallback to v1beta generateContent TTS with Charon
    clean_text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", re.sub(r"<\s*short\s+pause\s*>", " ... ", script_text, flags=re.I))).strip()
    for model_name in ("gemini-2.5-pro-preview-tts", "gemini-2.5-flash-preview-tts"):
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
        payload = {
            "contents": [{"parts": [{"text": f"Style: {WARM_ARABIC_STYLE}.\n\n{clean_text}"}]}],
            "generationConfig": {
                "responseModalities": ["AUDIO"],
                "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": DEFAULT_VOICE}}},
            },
        }
        r = requests.post(url, headers=headers, json=payload, timeout=120)
        if not r.ok:
            last_err = f"{last_err} | {model_name}: HTTP {r.status_code}"
            continue
        try:
            inline = r.json()["candidates"][0]["content"]["parts"][0]["inlineData"]
            _write_wav_bytes(base64.b64decode(inline["data"]), out_raw_wav, inline.get("mimeType", "audio/L16;rate=24000"))
            return
        except Exception as exc:
            last_err = f"{last_err} | {model_name}: {exc}"

    raise RuntimeError(f"Gemini TTS failed: {last_err}")


def prepare_hadith_episode(ep: dict, work_dir: str, api_key: str, whisper_model_name: str = "medium") -> tuple[str, list[str], str]:
    os.makedirs(work_dir, exist_ok=True)
    reel_dir = os.path.join(work_dir, "reel01")
    os.makedirs(reel_dir, exist_ok=True)

    raw_wav = os.path.join(work_dir, "tts_raw.wav")
    synthesize_gemini_tts(ep["script"], raw_wav, api_key)

    # Preserve 100% of mid-sentence natural breaths & pauses (only trim leading dead silence at 0.00s)
    voice_wav = os.path.join(reel_dir, "voice.wav")
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error", "-i", raw_wav,
            "-af", "silenceremove=start_periods=1:start_duration=0.04:start_threshold=-48dB,loudnorm=I=-16:TP=-1.5:LRA=11",
            "-ar", "48000", "-ac", "1", voice_wav,
        ],
        check=True,
    )

    w16 = os.path.join(reel_dir, "voice16k.wav")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", voice_wav, "-ar", "16000", "-ac", "1", w16], check=True)
    prompt_clean = re.sub(r"<[^>]+>", " ", ep["script"])[:220]
    model = WhisperModel(whisper_model_name, device="cpu", compute_type="int8")
    segs, info = model.transcribe(w16, language="ar", word_timestamps=True, beam_size=5, initial_prompt=prompt_clean)

    words_out = [
        {"w": w.word.strip(), "start": round(float(w.start), 3), "end": round(float(w.end), 3)}
        for s in segs for w in (s.words or []) if w.word.strip()
    ]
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
