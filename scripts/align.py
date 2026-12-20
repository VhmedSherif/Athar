#!/usr/bin/env python3
"""Turn story.json (written by Claude) + words.json (the voice's word timings) into timeline.json.

  python align.py --project projects/x/reel01            (reads story.json, words.json, voice.wav there)

Every word shown on screen is matched to the word the speaker says (Arabic-normalised fuzzy match,
dynamic programming over the whole reel), so each word appears exactly when it is spoken. Art anchors
("at": "القلب+0.2", "start", 1.5, "end-0.4", "b2", "@12.0") become absolute times. Prints a report:
unmatched words (usually a typo in the story), scene lengths, reading speed.
"""
import argparse
import difflib
import json
import os
import re
import subprocess
import sys

from common import load_json, save_json

TASHKEEL = re.compile(r"[ؐ-ًؚ-ٰٟۖ-ۭـ]")
PREFIXES = ("وال", "فال", "بال", "كال", "لل", "ال", "و", "ف", "ب", "ل", "ك")
LEAD_SCENE = 0.30     # scene change starts this long before its first word (transition centre)


def norm(s):
    s = TASHKEEL.sub("", s).replace("ﷺ", "").replace("۝", "")
    s = re.sub("[إأآٱ]", "ا", s).replace("ى", "ي").replace("ة", "ه").replace("ؤ", "و").replace("ئ", "ي")
    return re.sub(r"[^\w]", "", s).lower()


def strip_prefix(s):
    for p in PREFIXES:
        if s.startswith(p) and len(s) - len(p) >= 2:
            return s[len(p):]
    return s


def sim(a, b):
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    if strip_prefix(a) == strip_prefix(b):
        return 0.92
    r = difflib.SequenceMatcher(None, a, b).ratio()
    if len(a) >= 3 and len(b) >= 3 and (a in b or b in a):
        r = max(r, 0.8)
    return r


def tokenize(text):
    """'هل *قلبك* سليم؟|«قال»' -> lines of tokens {text, accent} (* accent, ^ second accent, | new line)."""
    lines = []
    for raw_line in text.split("|"):
        toks, mode = [], 0
        for raw in raw_line.split():
            mo = re.match(r"^[^\w*^]*([*^])", raw)          # «*الله* opens too
            if mo:
                mode = 1 if mo.group(1) == "*" else 2
            cur = mode
            t = raw.replace("*", "").replace("^", "")
            if t:
                toks.append({"text": t, "accent": cur})
            if re.search(r"\w[^\w]*[*^][^\w*^]*$", raw) or (mo and re.fullmatch(r"[^\w]*[*^][^\w]*", raw)):
                mode = 0
        if toks:
            lines.append(toks)
    return lines


def align(disp, words):
    """Needleman-Wunsch style: maximise similarity, cheap to skip spoken words, costly to skip shown words."""
    n, m = len(disp), len(words)
    D = [norm(t["text"]) for t in disp]
    Wn = [norm(w["w"]) for w in words]
    NEG = -1e9
    S = [[0.0] * (m + 1) for _ in range(n + 1)]
    B = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        S[i][0] = S[i - 1][0] - 0.45
        B[i][0] = 1
    for j in range(1, m + 1):
        S[0][j] = S[0][j - 1] - 0.03
        B[0][j] = 2
    for i in range(1, n + 1):
        di = D[i - 1]
        for j in range(1, m + 1):
            best, arg = S[i - 1][j] - 0.45, 1
            v = S[i][j - 1] - 0.03
            if v > best:
                best, arg = v, 2
            s = sim(di, Wn[j - 1])
            if s >= 0.58:
                v = S[i - 1][j - 1] + s
                if v > best:
                    best, arg = v, 0
            S[i][j], B[i][j] = best, arg
    match = [None] * n
    i, j = n, m
    while i > 0 or j > 0:
        a = B[i][j]
        if a == 0:
            match[i - 1] = j - 1
            i, j = i - 1, j - 1
        elif a == 1:
            i -= 1
        else:
            j -= 1
    return match


class Anchors:
    def __init__(self, scene, tokens, beats_t):
        self.scene, self.tokens, self.beats_t = scene, tokens, beats_t

    def resolve(self, a, default=None):
        sc = self.scene
        if a is None:
            return default if default is not None else sc["start"] + 0.1
        if isinstance(a, (int, float)):
            return sc["start"] + float(a)
        a = str(a).strip()
        off = 0.0
        m = re.match(r"^(.*?)([+-]\d+(?:\.\d+)?)$", a)
        if m and m.group(1):
            a, off = m.group(1), float(m.group(2))
        if a.startswith("@"):
            return float(a[1:]) + off
        if a == "start":
            return sc["start"] + off
        if a == "end":
            return sc["end"] + off
        mb = re.match(r"^b(\d+)(\.end)?$", a)
        if mb:
            k = int(mb.group(1)) - 1
            bt = self.beats_t[max(0, min(k, len(self.beats_t) - 1))]
            return (bt[1] if mb.group(2) else bt[0]) + off
        occ = 1
        mo = re.match(r"^(.*)#(\d+)$", a)
        if mo:
            a, occ = mo.group(1), int(mo.group(2))
        key = norm(a)
        for test in (lambda n: n == key, lambda n: strip_prefix(n) == strip_prefix(key), lambda n: len(key) >= 3 and key in n):
            seen = 0
            for tk in self.tokens:   # exact word first, then without و/ف/ال, then any word containing it
                if test(norm(tk["text"])):
                    seen += 1
                    if seen == occ:
                        return tk["t"] + off
        raise ValueError(f"scene {sc.get('id')}: anchor word '{a}' is not in this scene's text")


def envelope(wav, fps=30):
    try:
        import numpy as np
    except ImportError:
        return []
    p = subprocess.run(["ffmpeg", "-v", "error", "-i", wav, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True)
    x = np.frombuffer(p.stdout, dtype=np.float32)
    hop = 16000 // fps
    n = len(x) // hop
    if n == 0:
        return []
    rms = np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(axis=1) + 1e-12)
    k = np.ones(3) / 3
    rms = np.convolve(rms, k, mode="same")
    ref = np.percentile(rms, 95) or 1
    return [round(float(v), 3) for v in np.clip(rms / ref, 0, 1)]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    ap.add_argument("--story", default="story.json")
    ap.add_argument("--tail", type=float, default=1.4, help="seconds held on the last image after the voice ends")
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    P = lambda f: os.path.join(a.project, f)
    story, wj = load_json(P(a.story)), load_json(P("words.json"))
    words, voice_dur = wj["words"], float(wj["duration"])

    # 1. tokens of every spoken beat, in order
    disp = []
    for si, sc in enumerate(story["scenes"]):
        sc.setdefault("id", f"s{si + 1}")
        for bi, b in enumerate(sc.get("beats", [])):
            b["_lines"] = tokenize(b.get("text", ""))
            if b.get("say", True):
                for li, line in enumerate(b["_lines"]):
                    for tk in line:
                        tk["_ref"] = (si, bi, li)
                        disp.append(tk)

    match = align(disp, words)
    unmatched = []
    for k, tk in enumerate(disp):
        if match[k] is not None:
            tk["t"] = words[match[k]]["start"]
            tk["_end"] = words[match[k]]["end"]
    # interpolate the shown words the speaker did not say (or Whisper missed)
    for k, tk in enumerate(disp):
        if "t" in tk:
            continue
        if norm(tk["text"]):   # pure symbols (۝ … ﷺ) just follow their neighbours
            unmatched.append(tk["text"])
        prev = next((disp[j] for j in range(k - 1, -1, -1) if "t" in disp[j] and match[j] is not None), None)
        nxt = next((disp[j] for j in range(k + 1, len(disp)) if match[j] is not None), None)
        if prev and nxt:
            tk["t"] = prev["t"] + 0.5 * (nxt["t"] - prev["t"]) if nxt["t"] > prev["t"] else prev["t"] + 0.12
        elif prev:
            tk["t"] = prev["t"] + 0.25
        elif nxt:
            tk["t"] = max(0.0, nxt["t"] - 0.25)
        else:
            tk["t"] = 0.0
    last = 0.0
    for tk in disp:   # never let a word appear before the one before it
        tk["t"] = max(tk["t"], last)
        last = tk["t"]

    total = round(voice_dur + a.tail, 3)
    scenes = story["scenes"]

    # 2. scene windows
    def first_t(sc):
        for b in sc.get("beats", []):
            if b.get("say", True):
                for line in b["_lines"]:
                    for tk in line:
                        return tk["t"]
        return None

    starts = []
    for si, sc in enumerate(scenes):
        if si == 0:
            starts.append(0.0)
            continue
        ft = first_t(sc)
        if sc.get("start") is not None:
            st = float(sc["start"])
        elif ft is not None:
            st = ft - LEAD_SCENE
        else:
            st = starts[-1] + 3.0
        starts.append(max(st, starts[-1] + 0.6))
    for si, sc in enumerate(scenes):
        sc["start"] = round(starts[si], 3)
        sc["end"] = round(starts[si + 1] if si + 1 < len(scenes) else total, 3)

    # 3. silent beats (say:false) get times from their own anchor
    for si, sc in enumerate(scenes):
        for bi, b in enumerate(sc.get("beats", [])):
            if not b.get("say", True):
                t0 = Anchors(sc, [], []).resolve(b.get("at", 0.2))
                k = 0
                for line in b["_lines"]:
                    for tk in line:
                        tk["t"] = round(t0 + k * float(b.get("stagger", 0.09)), 3)
                        k += 1

    # 4. pages (a beat with "stack": true stays on the same page as the one before it)
    out_scenes, all_pages = [], []
    for si, sc in enumerate(scenes):
        pages = []
        for bi, b in enumerate(sc.get("beats", [])):
            toks = [tk for line in b["_lines"] for tk in line]
            if not toks:
                continue
            blk = {"style": b.get("style", story.get("meta", {}).get("textStyle", "speech")), "lines": [[{"text": tk["text"], "t": round(tk["t"], 3), "accent": tk["accent"]} for tk in line] for line in b["_lines"]],
                   "start": round(toks[0]["t"], 3), "words_end": round(toks[-1].get("_end", toks[-1]["t"] + 0.3), 3)}
            for k in ("cite", "size", "gap", "color", "dim"):
                if k in b:
                    blk[k] = b[k]
            if b.get("stack") and pages:
                pages[-1]["blocks"][-1]["dimAt"] = blk["start"] if b.get("dimPrev", True) else None
                pages[-1]["blocks"].append(blk)
            else:
                pg = {"pos": b.get("pos", "top"), "blocks": [blk], "start": round(max(sc["start"], blk["start"] - 0.06), 3)}
                if "y" in b:
                    pg["y"] = b["y"]
                pages.append(pg)
                all_pages.append(pg)
        sc["_pages"] = pages
    for k, pg in enumerate(all_pages):
        pg["end"] = round(all_pages[k + 1]["start"] if k + 1 < len(all_pages) else total + 1, 3)
        for blk in pg["blocks"]:
            blk["citeAt"] = round(blk["words_end"] + 0.2, 3)
    # a page never outlives its scene (plus the incoming transition)
    for si, sc in enumerate(scenes):
        nxt = scenes[si + 1] if si + 1 < len(scenes) else None
        lim = (nxt["start"] + LEAD_SCENE) if nxt else total + 1
        for pg in sc["_pages"]:
            pg["end"] = round(min(pg["end"], lim), 3)

    # 5. art anchors (+ layout switches for the mix / podcast styles)
    sfx, layout = [], []
    style = story.get("meta", {}).get("style", "motion")
    default_mode = {"motion": "motion", "mix": "speaker", "podcast": "speaker"}.get(style, "motion")
    for si, sc in enumerate(scenes):
        toks = [tk for b in sc.get("beats", []) for line in b["_lines"] for tk in line]
        beats_t = []
        for b in sc.get("beats", []):
            bt = [tk for line in b["_lines"] for tk in line]
            beats_t.append((bt[0]["t"], bt[-1].get("_end", bt[-1]["t"] + .3)) if bt else (sc["start"], sc["start"]))
        A = Anchors(sc, toks, beats_t)
        mode, ldur = sc.get("layout", default_mode), 0.0 if si == 0 else float(sc.get("layoutDur", 0.6))
        prev = layout[-1]["mode"] if layout else mode
        if si > 0 and mode in ("speaker", "duo") and prev in ("motion", "split") and style != "motion":
            # the motion closes over the outgoing scene and is gone when this scene starts: no cross-fade, one whoosh
            layout.append({"t": round(sc["start"] - ldur, 3), "mode": mode, "dur": ldur})
            sc["transition"] = {"type": "cut"}
            if story.get("meta", {}).get("whoosh", True):
                sfx.append({"type": "whoosh", "t": round(sc["start"] - ldur * 0.8, 3)})
        else:
            layout.append({"t": 0.0 if si == 0 else sc["start"], "mode": mode, "dur": ldur})
        for L in sc.get("layouts", []):
            layout.append({"t": round(A.resolve(L["at"]), 3), "mode": L["mode"], "dur": float(L.get("dur", 0.6))})
        art = []
        for e in sc.get("art", []):
            e = json.loads(json.dumps(e))
            e["at"] = round(A.resolve(e.get("at", "start"), sc["start"] + 0.05), 3)
            if "out" in e:
                e["out"] = round(A.resolve(e["out"]), 3)
            for d in e.get("do", []):
                d["at"] = round(A.resolve(d["at"]), 3)
                if d.get("sfx"):
                    sfx.append({"type": d.pop("sfx"), "t": d["at"]})
            if e.get("sfx"):
                sfx.append({"type": e.pop("sfx"), "t": e["at"]})
            art.append(e)
        tr = sc.get("transition", {"type": "fade", "dur": 0.5})
        if isinstance(tr, str):
            tr = {"type": tr, "dur": 0.5}
        tr.setdefault("dur", 0.5)
        if si > 0 and tr["type"] != "cut" and story.get("meta", {}).get("whoosh", True):
            sfx.append({"type": "whoosh", "t": round(sc["start"] - tr["dur"] * 0.5, 3)})
        for s in sc.get("sfx", []):
            sfx.append({"type": s["type"], "t": round(A.resolve(s.get("at", "start")), 3)})
        out_scenes.append({k: v for k, v in {
            "id": sc["id"], "start": sc["start"], "end": sc["end"], "palette": sc.get("palette"), "colors": sc.get("colors"),
            "kicker": sc.get("kicker", story.get("meta", {}).get("kicker")), "speaker": sc.get("speaker", True), "ambient": sc.get("ambient"),
            "camera": sc.get("camera"), "transition": tr, "pages": sc["_pages"], "art": art}.items() if v is not None})

    meta = dict(story.get("meta", {}))
    meta.update({"fps": int(meta.get("fps", 30)), "w": 1080, "h": 1920, "duration": total, "voice": voice_dur})
    if style != "motion":
        if not os.path.exists(P("speaker.mp4")):
            print(f"  NOTE: style '{style}' needs speaker.mp4 (run speaker.py) - rendering as motion for now")
        else:
            meta["video"] = True
    if any(e["mode"] == "duo" for e in layout) and not os.path.exists(P("duo.mp4")):
        print("  NOTE: layout 'duo' needs duo.mp4 (speaker.py builds it when the video has the host's camera) - using 'speaker'")
        for e in layout:
            e["mode"] = "speaker" if e["mode"] == "duo" else e["mode"]
    layout.sort(key=lambda e: e["t"])
    layout = [e for k, e in enumerate(layout) if k == 0 or e["mode"] != layout[k - 1]["mode"]]
    tl = {"meta": meta, "layout": layout, "envFps": 30, "env": envelope(P("voice.wav")), "sfx": sorted(sfx, key=lambda s: s["t"]), "scenes": out_scenes}
    save_json(P("timeline.json"), tl)

    # report
    shown = len(disp)
    if style != "motion":
        print("  layout: " + ", ".join(f"{e['mode']}@{e['t']:.2f}" for e in layout))
    print(f"timeline.json: {len(out_scenes)} scenes, {len(all_pages)} text pages, {shown} spoken words shown, "
          f"{shown - len(unmatched)} matched to the voice, {total:.1f} s")
    if unmatched:
        print("  NOT FOUND in the voice (check spelling, or mark the beat say:false): " + " | ".join(unmatched))
    for sc in out_scenes:
        n = sum(len(l) for pg in sc["pages"] for b in pg["blocks"] for l in b["lines"])
        dur = sc["end"] - sc["start"]
        flag = "  <- short" if dur < 2.0 else ("  <- long, add a beat of motion" if dur > 12 else "")
        print(f"  {sc['id']:>4}  {sc['start']:6.2f}-{sc['end']:6.2f}  ({dur:4.1f} s)  {n:3d} words  {len(sc['art'])} art{flag}")
    if sfx:
        print("  sfx: " + ", ".join(f"{s['type']}@{s['t']:.2f}" for s in tl["sfx"]))


if __name__ == "__main__":
    try:
        main()
    except ValueError as e:
        print("ERROR:", e)
        sys.exit(1)
