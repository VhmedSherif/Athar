"""Idempotent Zernio v2 publisher across Instagram (@athar.yaqeen), YouTube Shorts (@athar-yaqeeen),
and TikTok (@athar.yaqeen 1080p60 ~14Mbps) + staggered 8:55 PM Evening Story."""

import datetime
import os
import uuid
import requests

UA = "Mozilla/5.0 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)"
CAIRO_TZ = datetime.timezone(datetime.timedelta(hours=2))


def _headers(api_key: str, idem: str | None = None) -> dict:
    h = {"Authorization": f"Bearer {api_key}", "User-Agent": UA, "Content-Type": "application/json"}
    if idem:
        h["Idempotency-Key"] = idem
    return h


def discover_account_ids(api_key: str) -> dict[str, str]:
    r = requests.get("https://api.zernio.com/v1/accounts", headers=_headers(api_key), timeout=30)
    r.raise_for_status()
    out = {}
    for acc in r.json().get("accounts", []):
        if acc.get("isActive", True):
            out[acc["platform"]] = acc["_id"]
    return out


def already_scheduled_today_cairo(api_key: str, today_yyyy_mm_dd: str) -> bool:
    r = requests.get("https://api.zernio.com/v1/posts?limit=8", headers=_headers(api_key), timeout=30)
    r.raise_for_status()
    for p in r.json().get("posts", []):
        if p.get("status") in ("scheduled", "publishing", "published"):
            ts = p.get("scheduledFor") or p.get("publishedAt") or ""
            if ts:
                try:
                    dt_utc = datetime.datetime.fromisoformat(ts.replace("Z", "+00:00"))
                    dt_cairo = dt_utc.astimezone(CAIRO_TZ)
                    if dt_cairo.strftime("%Y-%m-%d") == today_yyyy_mm_dd:
                        # Check if a Reel/Video (not just story) is already present for today
                        for pl in p.get("platforms", []):
                            opts = pl.get("platformSpecificData") or {}
                            if opts.get("contentType") != "story":
                                return True
                except Exception:
                    pass
    return False


def upload_media(file_path: str, content_type: str, api_key: str) -> str:
    r = requests.post(
        "https://zernio.com/api/v1/media/presign",
        headers=_headers(api_key),
        json={"filename": os.path.basename(file_path), "contentType": content_type},
        timeout=30,
    )
    r.raise_for_status()
    d = r.json()
    with open(file_path, "rb") as f:
        up = requests.put(
            d["uploadUrl"],
            data=f,
            headers={"User-Agent": UA, "Content-Type": content_type, "Content-Length": str(os.path.getsize(file_path))},
            timeout=600,
        )
    up.raise_for_status()
    return d["publicUrl"]


def validate_and_post(payload: dict, api_key: str, idem_prefix: str) -> dict:
    rv = requests.post("https://api.zernio.com/v2/posts/validations", headers=_headers(api_key), json=payload, timeout=30)
    rv.raise_for_status()
    if not rv.json().get("valid"):
        raise RuntimeError(f"Zernio validation failed: {rv.json()}")
    rp = requests.post("https://api.zernio.com/v2/posts", headers=_headers(api_key, f"{idem_prefix}-{uuid.uuid4()}"), json=payload, timeout=60)
    rp.raise_for_status()
    return rp.json()


def schedule_all_platforms(
    ig_yt_mp4: str,
    tt_60_mp4: str,
    cover_jpg: str,
    story_jpg: str,
    caption: str,
    yt_title: str,
    ep_id: str,
) -> dict:
    w1_key = os.environ["ZERNIO_API_KEY"].strip()
    w2_key = os.environ.get("ZERNIO_TIKTOK_API_KEY", "").strip()

    now_cairo = datetime.datetime.now(CAIRO_TZ)
    today_str = now_cairo.strftime("%Y-%m-%d")

    if already_scheduled_today_cairo(w1_key, today_str):
        return {"skipped": True, "reason": f"Episode already scheduled/published for {today_str} Cairo time."}

    target_reel_dt = now_cairo.replace(hour=20, minute=0, second=0, microsecond=0)
    if now_cairo >= target_reel_dt - datetime.timedelta(minutes=3):
        target_reel_dt = now_cairo + datetime.timedelta(minutes=5)
    target_story_dt = target_reel_dt + datetime.timedelta(minutes=55)

    sched_reel_iso = target_reel_dt.isoformat()
    sched_story_iso = target_story_dt.isoformat()

    w1_accs = discover_account_ids(w1_key)
    ig_id = os.environ.get("ZERNIO_IG_ACCOUNT_ID") or w1_accs["instagram"]
    yt_id = os.environ.get("ZERNIO_YT_ACCOUNT_ID") or w1_accs["youtube"]

    vid_w1 = upload_media(ig_yt_mp4, "video/mp4", w1_key)
    cov_w1 = upload_media(cover_jpg, "image/jpeg", w1_key)
    sto_w1 = upload_media(story_jpg, "image/jpeg", w1_key)

    reel_payload = {
        "content": caption,
        "mediaItems": [{"type": "video", "url": vid_w1, "thumbnail": cov_w1}],
        "scheduledFor": sched_reel_iso,
        "timezone": "Africa/Cairo",
        "platforms": [
            {"platform": "instagram", "accountId": ig_id, "platformOptions": {"shareToFeed": True, "thumbnailUrl": cov_w1}},
            {"platform": "youtube", "accountId": yt_id, "platformOptions": {"title": yt_title[:95], "visibility": "public", "thumbnailUrl": cov_w1, "madeForKids": False, "categoryId": "27", "defaultLanguage": "ar", "defaultAudioLanguage": "ar"}},
        ],
    }
    res_ig_yt = validate_and_post(reel_payload, w1_key, f"athar-{ep_id}-igyt")

    story_payload = {
        "content": "",
        "mediaItems": [{"type": "image", "url": sto_w1}],
        "scheduledFor": sched_story_iso,
        "timezone": "Africa/Cairo",
        "platforms": [{"platform": "instagram", "accountId": ig_id, "platformOptions": {"contentType": "story"}}],
    }
    res_story = validate_and_post(story_payload, w1_key, f"athar-{ep_id}-story")

    res_tt = None
    if w2_key:
        w2_accs = discover_account_ids(w2_key)
        tt_id = os.environ.get("ZERNIO_TT_ACCOUNT_ID") or w2_accs["tiktok"]
        vid_w2 = upload_media(tt_60_mp4, "video/mp4", w2_key)
        cov_w2 = upload_media(cover_jpg, "image/jpeg", w2_key)
        tt_payload = {
            "content": caption,
            "mediaItems": [{"type": "video", "url": vid_w2, "thumbnail": cov_w2}],
            "scheduledFor": sched_reel_iso,
            "timezone": "Africa/Cairo",
            "platforms": [
                {
                    "platform": "tiktok",
                    "accountId": tt_id,
                    "platformOptions": {
                        "draft": False,
                        "privacyLevel": "PUBLIC_TO_EVERYONE",
                        "allowComment": True,
                        "allowDuet": False,
                        "allowStitch": False,
                        "contentPreviewConfirmed": True,
                        "expressConsentGiven": True,
                        "videoMadeWithAi": False,
                        "thumbnailUrl": cov_w2,
                    },
                }
            ],
        }
        res_tt = validate_and_post(tt_payload, w2_key, f"athar-{ep_id}-tt60")

    return {
        "skipped": False,
        "date": today_str,
        "scheduled_for": sched_reel_iso,
        "story_scheduled_for": sched_story_iso,
        "ig_yt_post_id": res_ig_yt.get("id") or res_ig_yt.get("data", {}).get("id"),
        "story_post_id": res_story.get("id") or res_story.get("data", {}).get("id"),
        "tiktok_post_id": (res_tt or {}).get("id") or (res_tt or {}).get("data", {}).get("id"),
    }
