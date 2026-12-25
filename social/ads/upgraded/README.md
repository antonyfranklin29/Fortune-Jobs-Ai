# Motion ad "Upgraded" (v1, Dec 22 2026)

Vertical 1080x1920, 30 fps, 40 s (plus a 1080x1080 version). Franklin approved the storyboard on Dec 22, including "use the existing repo logo" and "free offline voice".

## Tools
- **Animation:** Python + cairocffi (vector shapes), Pillow with Inter (`scripts/render-reels/fonts/Inter.ttf`, SIL OFL) for text, numpy. No Remotion.
- **Logo:** drawn from the repo's own `favicon.svg` geometry (gold rounded square + rising four-node line). Not redesigned.
- **Voice:** Kokoro v1.0 (open weights, Apache-2.0), voice `af_heart`, offline. Model files from https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0 (`kokoro-v1.0.onnx`, `voices-v1.0.bin`; not committed, 350 MB).
- **Music:** original loop synthesized in `render_ad.py` (`music()`). Owned by FJA, no license needed.
- **Encode:** ffmpeg (H.264 CRF 18, AAC 192k, loudness normalized to about -14 LUFS).

## Re-render
```
pip install cairocffi kokoro-onnx soundfile scipy pillow numpy
cp scripts/render-reels/fonts/Inter.ttf social/ads/upgraded/src/
cd social/ads/upgraded/voice && python tts.py        # needs the two Kokoro files here
cd ../src && python render_ad.py --out ../out/fja-upgraded-v1.mp4
python render_ad.py --stills 2 11 21 28 38             # quick frame checks
python thumb.py ../out/fja-upgraded-v1-cover.png
# square: ffmpeg -i ../out/fja-upgraded-v1.mp4 -vf "crop=1080:1240:0:296,scale=940:1080,pad=1080:1080:70:0:color=0x0A1F4A" -c:a copy ../out/fja-upgraded-v1-square.mp4
```
Variants (built Dec 22 after Franklin approved v1): `python render_ad.py --variant opt|newgrad --out ../out/fja-<variant>-v1.mp4` (voice lines from `voice/tts_variants.py`; covers: `python thumb.py <out.png> "<hook>" "<subline>" ["<footnote>"]`). To add more: edit the `VO` lines (and `voice/tts.py`), the `beat(...)` calls in `render_frame`, and the cover text in `thumb.py`.

## Rules followed
No job count; no "straight from employers"; no testimonials, pay, success rates or user numbers; the filter is shown with its real label "Visa and OPT mentions" (no sponsorship promise); "resume" without accents on screen; fictional resume and companies; ATS score labeled "Sample resume". Apply opens the original job posting (the app has no one-tap apply).

## Standard
Franklin (Dec 22): every Reel from now on should match this quality and template.

## Batch 2 (Dec 24): every Reel slot, mixed
Franklin (Dec 24): all Reels new-style, mixed. Six more hooks: `ats`, `keywords`, `tracker`, `nursing` (Night shift filter), `remote` (Remote filter), `cdl` (CDL-A filter); filter labels are real app labels. Render: `python render_ad.py --variant <name> --out ../out/fja-<name>-v1.mp4`. Voice lines: `voice/tts_batch2.py`.
`social/reels.json` / `reels-feed.json` now have 52 slots (the Make index cycles mod 52; slots 48–51 were empty before). From Dec 27 the 9 Reels rotate: ats, nursing, remote, keywords, tracker, cdl, upgraded, opt, newgrad. Note: `scripts/render-reels/refresh.py` rewrites these files — don't run it without re-applying this schedule.
