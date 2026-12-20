# Athar Autonomous Engine

[![Athar Daily Autonomous Publisher](https://github.com/VhmedSherif/Athar/actions/workflows/daily_publish.yml/badge.svg)](https://github.com/VhmedSherif/Athar/actions/workflows/daily_publish.yml)
![Python 3.11](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![Node.js 20](https://img.shields.io/badge/Node.js-20-339933?logo=node.js&logoColor=white)
![Video 1080p60](https://img.shields.io/badge/Render-1080x1920%20%7C%2060fps-D4AF37)

Zero-cost, hands-off daily video production and multi-platform publishing engine for **Athar (`@athar.yaqeen`)**.

Runs automatically every evening on **GitHub Actions** (`16:45 UTC` / `18:45 Cairo Time`) to select, slice, align, render, and schedule vertical `9:16` Islamic motion-graphics videos for **20:00 Cairo Time** across **Instagram Reels**, **YouTube Shorts**, and **TikTok**, alongside a staggered **Instagram Evening Story** at **20:55 Cairo Time**.

## Daily Automation Pipeline

1. **Non-Repeating Multi-Year Curriculum (`600+` Episodes)**
   - Tracks all published episodes in `ledger/published_ledger.json` so no passage or reflection is ever repeated.
   - Supports alternating between vocalized **Sahih Hadith reflections** (via optional `GEMINI_API_KEY` TTS with automatic active-model discovery) and **320 kbps Qur'anic recitations** by Sheikh Ahmed Kaseb (`Way2Quran`), expanding automatically across all 114 Surahs via `api.alquran.cloud`.
   - **Zero-Downtime Fallback**: When `GEMINI_API_KEY` is unset or rate-limited, the pipeline automatically produces a Qur'anic recitation episode with zero interruption.

2. **Breath-Valley Audio Slicing & Word-Level Alignment**
   - Uses `faster-whisper` transcription combined with `10 ms` RMS energy valley detection to slice multi-ayah passages cleanly during natural breath pauses without clipping elongated Arabic vowels.
   - Aligns every displayed Arabic word to the voice track (`align.py`) before building multi-scene 3D motion timelines.

3. **Dual-Master 3D Rendering (`30fps` + `60fps`)**
   - Renders symbolic 3D scenes with gold manuscript framing, Instagram safe zones, and embedded OFL Arabic fonts (`Alexandria`, `Amiri`, `Cairo`) via headless Playwright Chromium and FFmpeg:
     - **Instagram Reels & YouTube Shorts Master**: `1080x1920 @ 30fps`, `Rec.709 (bt709)`, `CRF 13`, `AAC 192 kbps`.
     - **TikTok High-Bitrate Master**: `1080x1920 @ 60fps`, `~13.8 Mbps H.264 High@L4.2`, `AAC 256 kbps 48 kHz`.
     - **Companion Graphics**: Custom `1080x1920` episode cover and staggered `20:55` Evening Story card.

4. **Idempotent Multi-Platform Scheduling & 60-Day Cron Keep-Alive**
   - Checks active Zernio queues before uploading to guarantee at most one scheduled episode per platform per Cairo calendar day.
   - Auto-commits and pushes the updated `ledger/published_ledger.json` after every live run, maintaining a complete historical audit trail and preventing GitHub from disabling scheduled workflows after 60 days of repository inactivity.

## Repository Structure

```text
.
├── .github/workflows/
│   └── daily_publish.yml        # Daily cron (16:45 UTC) + manual workflow_dispatch
├── curriculum/                  # Curated Qur'an passages & vocalized Sahih Hadith scripts
├── engine/                      # 3D stage renderer, symbolic art library & embedded OFL fonts
├── ledger/
│   └── published_ledger.json    # Persistent publication log & deduplication ledger
├── scripts/
│   ├── align.py                 # Word-level audio-to-storyboard alignment
│   ├── common.py                # Audio DSP & shared timeline utilities
│   └── render.js                # Multi-worker headless Chromium frame renderer & FFmpeg muxer
├── src/
│   ├── curriculum_manager.py    # Next-episode selector, 114-Surah expansion & fallback logic
│   ├── quran_audio_slicer.py    # 320 kbps Way2Quran fetcher & 10 ms RMS breath-valley slicer
│   ├── hadith_tts_builder.py    # Optional Gemini TTS voiceover generator
│   ├── storyboard_builder.py    # 3D gold-framed storyboard & platform metadata composer
│   ├── render_cover_story.js    # Custom 1080x1920 cover & Evening Story renderer
│   ├── zernio_publisher.py      # Dual-workspace Zernio API uploader & idempotency guard
│   └── run_daily.py             # End-to-end daily orchestrator
├── package.json
├── push_to_github.bat           # One-click Windows initializer & GitHub uploader
└── requirements.txt
```

## GitHub Actions Configuration

### 1. Workflow Permissions
In **Settings -> Actions -> General -> Workflow permissions**, select **Read and write permissions** and click **Save** so the workflow can commit daily updates to `ledger/published_ledger.json`.

### 2. Repository Secrets
In **Settings -> Secrets and variables -> Actions**, configure the following **Repository secrets**:

| Secret Name | Required | Purpose |
| :--- | :--- | :--- |
| `ZERNIO_API_KEY` | Yes | Zernio Workspace 1 API key (Instagram `@athar.yaqeen` + YouTube `@athar-yaqeeen`) |
| `ZERNIO_TIKTOK_API_KEY` | Yes | Zernio Workspace 2 API key (TikTok `@athar.yaqeen` `1080p60` pipeline) |
| `GEMINI_API_KEY` | Optional | Google AI Studio key for spoken Hadith episodes (falls back to Qur'an recitations if omitted) |

### 3. Manual Test or Dry Run
Open the **Actions** tab, select **Athar Daily Autonomous Publisher**, and click **Run workflow**:
- Set `render_only` to `true` to verify rendering and download the 7-day MP4/JPG artifacts without publishing.
- Set `render_only` to `false` (default) to produce and schedule today's episode immediately.

## Local CLI Usage

```bash
pip install -r requirements.txt
npm install
npx playwright install chromium

# Preview next selected episode without rendering
python3 src/run_daily.py --dry-run-select

# Render full 1080p30 + 1080p60 deliverables locally without publishing
python3 src/run_daily.py --render-only

# Execute full daily production and Zernio scheduling
python3 src/run_daily.py
```

## Content & Visual Guardrails

- Strictly authentic Qur'anic verses and verified Sahih Hadith with explicit source citations.
- Zero background music (`--no-sfx` enforced on all Qur'anic recitations).
- Strictly symbolic 3D environments; Prophets and Companions are never depicted visually and are referenced exclusively on respectful typography cards.
