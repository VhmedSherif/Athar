#!/usr/bin/env python3
"""Master daily autonomous runner for Athar (@athar.yaqeen):
1. Selects next unpublished episode (alternating Spoken Tadabbur <-> Sheikh Ahmed Kaseb Qur'an).
2. Automatically falls back to Sheikh Ahmed Kaseb Qur'an episode if GEMINI_API_KEY is unset or quota-limited.
3. Aligns words 100%, renders 3D gold-framed 1080p30 Rec.709 (IG/YT) + 1080p60 13.8Mbps (TikTok) + Cover + Story.
4. Schedules across Instagram, YouTube Shorts, and TikTok for 8:00 PM Cairo + 8:55 PM Story via Zernio.
5. Appends receipt to ledger/published_ledger.json (committed by GitHub Actions to prevent 60-day inactivity pause)."""

import argparse
import datetime
import json
import os
import shutil
import subprocess
import sys

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(ROOT_DIR, "src"))

from curriculum_manager import build_caption, select_next_episode
from hadith_tts_builder import prepare_hadith_episode
from quran_audio_slicer import prepare_quran_episode
from storyboard_builder import build_story_json
from zernio_publisher import CAIRO_TZ, schedule_all_platforms


def render_episode_assets(ep_type: str, ep: dict, reel_dir: str, beats: list[str], cite: str, out_dir: str) -> dict:
    is_quran = ep_type == "quran"
    story = build_story_json(
        title=ep["title"],
        kicker=ep["kicker"],
        beats=beats,
        cite=cite,
        chip=ep.get("chip", ""),
        is_quran=is_quran,
        theme=ep.get("theme", "guidance"),
        ep_id=ep.get("id", ""),
    )
    with open(os.path.join(reel_dir, "story.json"), "w", encoding="utf-8") as f:
        json.dump(story, f, ensure_ascii=False, indent=2)

    subprocess.run(["python3", "scripts/align.py", "--project", reel_dir, "--tail", "1.6"], cwd=ROOT_DIR, check=True)

    render_cmd = ["node", "scripts/render.js", "--project", reel_dir, "--out", "raw_master", "--workers", "3"]
    if is_quran:
        render_cmd.append("--no-sfx")
    subprocess.run(render_cmd, cwd=ROOT_DIR, check=True)

    raw_mp4 = os.path.join(reel_dir, "out", "raw_master.mp4")
    ig_yt_mp4 = os.path.join(out_dir, f"{ep['id']}_1080p30.mp4")
    tt_60_mp4 = os.path.join(out_dir, f"{ep['id']}_1080p60_14mbps.mp4")
    cover_jpg = os.path.join(out_dir, f"{ep['id']}_cover.jpg")
    story_jpg = os.path.join(out_dir, f"{ep['id']}_story.jpg")

    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error", "-i", raw_mp4,
            "-c:v", "libx264", "-preset", "medium", "-crf", "13", "-pix_fmt", "yuv420p",
            "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
            "-movflags", "+faststart", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
            ig_yt_mp4,
        ],
        check=True,
    )

    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error", "-i", ig_yt_mp4,
            "-vf", "fps=60,unsharp=3:3:0.35:3:3:0.0,format=yuv420p",
            "-c:v", "libx264", "-preset", "faster", "-profile:v", "high", "-level:v", "4.2",
            "-b:v", "13800k", "-minrate", "12200k", "-maxrate", "15500k", "-bufsize", "28000k",
            "-g", "120", "-keyint_min", "60",
            "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv",
            "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-ac", "2",
            "-movflags", "+faststart",
            tt_60_mp4,
        ],
        check=True,
    )

    subtitle = f"تلاوة الشيخ أحمد كاسب • سورة {ep['surah_name']}" if is_quran else ep["source_cite"]
    cs_cfg = os.path.join(out_dir, "cover_story_cfg.json")
    with open(cs_cfg, "w", encoding="utf-8") as f:
        json.dump(
            {
                "kicker": ep["kicker"],
                "cover_top": ep["cover_top"],
                "cover_gold": ep["cover_gold"],
                "subtitle": subtitle,
                "story_insight": ep["story_insight"],
                "cover_out": cover_jpg,
                "story_out": story_jpg,
            },
            f,
            ensure_ascii=False,
        )
    subprocess.run(["node", "src/render_cover_story.js", cs_cfg], cwd=ROOT_DIR, check=True)
    return {"ig_yt_mp4": ig_yt_mp4, "tt_60_mp4": tt_60_mp4, "cover_jpg": cover_jpg, "story_jpg": story_jpg}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run-select", action="store_true", help="Only print next selected episode without rendering.")
    ap.add_argument("--render-only", action="store_true", help="Render video/cover/story locally without calling Zernio.")
    ap.add_argument("--whisper-model", default=os.environ.get("WHISPER_MODEL", "medium"))
    args = ap.parse_args()

    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    ep_type, ep = select_next_episode(ROOT_DIR, has_gemini_key=bool(gemini_key))

    if args.dry_run_select:
        print(json.dumps({"selected_type": ep_type, "episode": ep}, ensure_ascii=False, indent=2))
        return

    work_root = os.path.join(ROOT_DIR, "work_run")
    if os.path.exists(work_root):
        shutil.rmtree(work_root)
    out_dir = os.path.join(work_root, "deliverables")
    os.makedirs(out_dir, exist_ok=True)

    if ep_type == "hadith":
        try:
            reel_dir, beats, cite = prepare_hadith_episode(ep, work_root, gemini_key, args.whisper_model)
        except Exception as exc:
            print(f"[WARN] Hadith TTS failed ({exc}); falling back automatically to Sheikh Ahmed Kaseb Qur'an episode!")
            ep_type, ep = select_next_episode(ROOT_DIR, has_gemini_key=False)
            shutil.rmtree(work_root)
            os.makedirs(out_dir, exist_ok=True)
            reel_dir, beats, cite = prepare_quran_episode(ep, work_root, args.whisper_model)
    else:
        reel_dir, beats, cite = prepare_quran_episode(ep, work_root, args.whisper_model)

    assets = render_episode_assets(ep_type, ep, reel_dir, beats, cite, out_dir)
    caption = build_caption(ep, is_quran=(ep_type == "quran"))

    if args.render_only:
        print("Render-only completed:", json.dumps(assets, ensure_ascii=False))
        return

    receipt = schedule_all_platforms(
        ig_yt_mp4=assets["ig_yt_mp4"],
        tt_60_mp4=assets["tt_60_mp4"],
        cover_jpg=assets["cover_jpg"],
        story_jpg=assets["story_jpg"],
        caption=caption,
        yt_title=ep["yt_title"],
        ep_id=ep["id"],
    )
    print("Zernio Publish Receipt:", json.dumps(receipt, ensure_ascii=False, indent=2))

    # Update ledger (always add a heartbeat timestamp even if skipped so GitHub 60-day cron stays alive!)
    ledger_path = os.path.join(ROOT_DIR, "ledger/published_ledger.json")
    ledger = json.load(open(ledger_path, encoding="utf-8"))
    ledger["last_heartbeat_cairo"] = datetime.datetime.now(CAIRO_TZ).isoformat()
    if not receipt.get("skipped"):
        if ep["id"] not in ledger["completed_ids"]:
            ledger["completed_ids"].append(ep["id"])
        ledger["last_type"] = ep_type
        ledger["total_published"] = len(ledger["completed_ids"])
        ledger["history"].append(
            {
                "date": receipt["date"],
                "id": ep["id"],
                "type": ep_type,
                "title": ep["title"],
                "scheduled_for": receipt["scheduled_for"],
                "ig_yt_post_id": receipt["ig_yt_post_id"],
                "story_post_id": receipt["story_post_id"],
                "tiktok_post_id": receipt["tiktok_post_id"],
            }
        )
    with open(ledger_path, "w", encoding="utf-8") as f:
        json.dump(ledger, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()