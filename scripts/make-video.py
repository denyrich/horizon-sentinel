#!/usr/bin/env python3
"""Build the Horizon Sentinel demo video (2-4 min, 1280x720, silent + captions).

Pipeline (no TTS available on this VM, so the story is told with title
cards and the live dashboard itself):
  1. Title / problem / architecture / strategy / risk-caps cards (PIL).
  2. Live dashboard screenshots (headless Chrome against localhost:3000)
     taken while the agent runs — these are the proof it works.
  3. A trades card rendered from agent/logs/trades.jsonl + contract
     addresses from deployments/testnet.json.
  4. ffmpeg concatenates the frames (each held 6-20s) into demo/*.mp4.

Usage:
  # After the testnet deploy, with agent + server running:
  python3 scripts/make-video.py            # full video
  python3 scripts/make-video.py --draft    # uses the rehearsal screenshot
                                             # in /tmp/dash-test.png, watermarked DRAFT
Prereqs: server on :3000, headless chrome at
  ~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome
"""
import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEMO = ROOT / "demo"
FRAMES = DEMO / "frames"
W, H = 1280, 720
CHROME = os.path.expanduser("~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome")
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_M = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"

BG = (11, 18, 32)
PANEL = (17, 28, 51)
ACCENT = (74, 222, 128)
AMBER = (245, 158, 11)
BLUE = (127, 176, 255)
TEXT = (230, 237, 247)
MUTED = (159, 176, 204)

from PIL import Image, ImageDraw, ImageFont  # noqa: E402


def font(size, bold=False, mono=False):
    return ImageFont.truetype(FONT_M if mono else (FONT_B if bold else FONT), size)


def wrap(draw, text, fnt, max_w):
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = f"{cur} {w}".strip()
        if draw.textlength(t, font=fnt) <= max_w:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def card(name, title, lines, accent=ACCENT, footer=None):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, 10], fill=accent)
    d.text((70, 60), title, font=font(44, bold=True), fill=TEXT)
    y = 150
    for line in lines:
        for ln in wrap(d, line, font(26), W - 140):
            d.text((70, y), ln, font=font(26), fill=TEXT)
            y += 40
        y += 14
    if footer:
        d.text((70, H - 60), footer, font=font(20), fill=MUTED)
    img.save(FRAMES / name)
    return name


def shot(name, url="http://localhost:3000/", wait=6):
    out = FRAMES / name
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-sandbox",
                    f"--screenshot={out}", "--window-size=1280,900",
                    f"--virtual-time-budget={wait * 1000}", url],
                   check=False, capture_output=True)
    if out.exists():
        im = Image.open(out).convert("RGB")
        im = im.resize((W, H))
        im.save(out)
    return out.exists()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--draft", action="store_true")
    args = ap.parse_args()
    FRAMES.mkdir(parents=True, exist_ok=True)
    dep = {}
    try:
        dep = json.loads((ROOT / "deployments" / "testnet.json").read_text())
    except Exception:
        pass
    contracts = dep.get("contracts", {})
    trades = []
    try:
        trades = [json.loads(l) for l in (ROOT / "agent" / "logs" / "trades.jsonl").read_text().splitlines() if l.strip()]
    except Exception:
        pass

    tag = "DRAFT — LOCAL REHEARSAL FOOTAGE" if args.draft or not contracts else "HSK TESTNET · CHAIN 133"
    seq = []  # (frame, seconds)

    def add(frame, secs):
        seq.append((frame, secs))

    add(card("01-title.png", "Horizon Sentinel",
             ["AI agent trading on HSK Chain — with risk limits",
              "that live on-chain, not just in the bot.",
              "",
              "HSK Horizon Hackathon · Track (a) AI Agent Trading"],
             footer=tag), 8)
    add(card("02-problem.png", "The problem",
             ["Trading bots usually limit themselves in code.",
              "If the bot is buggy — or its key leaks — the limits",
              "are gone, and the funds are gone with them.",
              "",
              "Horizon Sentinel moves the limits into the vault",
              "contract itself. The vault reverts any trade that",
              "would break them. No transaction can exceed them."],
             accent=AMBER), 12)
    add(card("03-how.png", "How it trades",
             ["• Pool: constant-product AMM (mHSK / mUSDC) with an",
              "  on-chain TWAP oracle (timestamped observations).",
              "• Signal: buy when spot is >1.5% BELOW the TWAP,",
              "  sell when >1.5% ABOVE it — mean reversion.",
              "• Filters: momentum, volatility guard, 5% stop-loss,",
              "  10% daily loss limit."],
             accent=BLUE), 14)
    add(card("04-caps.png", "On-chain hard caps (HorizonVault)",
             ["• Max trade: 50 mUSDC per trade",
              "• Max daily volume: 200 mUSDC",
              "• Max position: 500 mHSK",
              "• Daily loss brake: buys blocked at −10% (sells",
              "  always allowed — the exit is never blocked)",
              "• Owner emergency pause"],
             accent=ACCENT), 12)

    if args.draft or not contracts:
        src = Path("/tmp/dash-test.png")
        if src.exists():
            im = Image.open(src).convert("RGB").resize((W, H))
            im.save(FRAMES / "05-dash.png")
            add("05-dash.png", 20)
    else:
        for i in range(3):
            name = f"05-dash{i + 1}.png"
            if shot(name):
                add(name, 14)
            time.sleep(2)

    tlines = [f"{t['ts'][11:19]}  {t['action'].upper():<6} {t.get('sizeUSDC', t.get('sizeHSK', ''))}  @ {t['spot']:.4f}  tx {t['txHash'][:12]}…" for t in trades[-8:]]
    add(card("06-trades.png", "Live trades — through the vault",
             tlines or ["No trades logged yet — the agent trades only",
                        "when the signal clears every risk check."],
             accent=AMBER), 12)
    clines = [f"{k}: {v}" for k, v in contracts.items()] or ["Not deployed yet — see README for the faucet step."]
    add(card("07-contracts.png", "Contracts — HSK testnet (chain 133)",
             clines + ["", "Explorer: testnet-explorer.hsk.xyz"],
             accent=BLUE, footer="Mock tokens (mHSK / mUSDC) — no real value."), 10)
    add(card("08-run.png", "Run it yourself",
             ["npm install && npm test",
              "npm run deploy:testnet   # after the 1-HSK faucet drip",
              "npm run agent            # the trader",
              "npm run server           # dashboard on :3000",
              "",
              "github.com/<username>/horizon-sentinel"],
             accent=ACCENT), 10)
    add(card("09-outro.png", "Horizon Sentinel",
             ["Testnet only by design.",
              "Mainnet deployment for Demo Day / prize claim",
              "is a separate, later step — real HSK gas,",
              "team lead's explicit approval.",
              "",
              "Thank you — questions welcome."],
             footer="HSK Horizon Hackathon · Seoul · Dec 2026"), 8)

    # Assemble with ffmpeg (concat demuxer).
    lst = FRAMES / "concat.txt"
    with open(lst, "w") as f:
        for frame, secs in seq:
            f.write(f"file '{frame}'\nduration {secs}\n")
        f.write(f"file '{seq[-1][0]}'\n")
    out = DEMO / ("horizon-sentinel-demo-DRAFT.mp4" if args.draft or not contracts else "horizon-sentinel-demo.mp4")
    subprocess.run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(lst),
                    "-vf", "scale=1280:720,fps=30", "-c:v", "libx264", "-pix_fmt", "yuv420p",
                    "-movflags", "+faststart", str(out)], check=True, capture_output=True)
    total = sum(s for _, s in seq)
    print(f"Wrote {out} ({total}s, {len(seq)} scenes)")
    print("Upload as Unlisted to YouTube and paste the URL into the DoraHacks form.")


if __name__ == "__main__":
    sys.exit(main())
