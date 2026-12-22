"""Synthesize StudyPaw's bark (src/overlay/assets/bark.mp3): an original, friendly
small-dog "woof-woof", made from scratch (no recordings).

    python3 scripts/make-bark.py   # needs numpy and ffmpeg

Each woof: a buzzy voice whose pitch jumps up and falls, shaped by three vocal
formants, with a puff of breath noise at the start.
"""
import math
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

RATE = 44100
OUT = Path(__file__).resolve().parent.parent / "src" / "overlay" / "assets" / "bark.mp3"


def resonator(x, freq, bandwidth):
    """Two-pole resonant filter (one vocal formant)."""
    r = math.exp(-math.pi * bandwidth / RATE)
    a1, a2 = -2 * r * math.cos(2 * math.pi * freq / RATE), r * r
    gain = 1 - r
    y = np.zeros_like(x)
    y1 = y2 = 0.0
    for i, v in enumerate(x):
        out = gain * v - a1 * y1 - a2 * y2
        y[i], y2, y1 = out, y1, out
    return y


def woof(duration, f_start, f_peak, f_end, seed):
    n = int(RATE * duration)
    t = np.arange(n) / RATE
    # Pitch: quick rise to the peak, then a fall ("wOOf").
    peak_at = 0.18
    p = t / duration
    f0 = np.where(p < peak_at, f_start + (f_peak - f_start) * p / peak_at,
                  f_peak + (f_end - f_peak) * (p - peak_at) / (1 - peak_at))
    phase = 2 * np.pi * np.cumsum(f0) / RATE
    # Buzzy voice: a few harmonics with falling strength.
    voice = sum(np.sin(k * phase) / k ** 1.2 for k in range(1, 12))
    rng = np.random.default_rng(seed)
    noise = rng.standard_normal(n)
    breath = noise * np.exp(-t / 0.025) * 0.6  # puff at the start
    rough = noise * 0.08                       # a little growl in the voice
    src = voice * (1 + 0.3 * rough) + breath
    shaped = (resonator(src, 650, 160) * 1.0 + resonator(src, 1350, 220) * 0.6 + resonator(src, 2600, 300) * 0.25)
    env = np.minimum(1, t / 0.012) * np.exp(-np.maximum(0, t - 0.04) / 0.07)
    return shaped * env


def main():
    gap = np.zeros(int(RATE * 0.07))
    sound = np.concatenate([woof(0.22, 380, 620, 300, 1), gap, woof(0.26, 340, 560, 260, 2), np.zeros(int(RATE * 0.05))])
    sound = sound / np.max(np.abs(sound)) * 0.89
    pcm = (sound * 32767).astype(np.int16)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    wav = OUT.with_suffix(".wav")
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(pcm.tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-codec:a", "libmp3lame", "-q:a", "4", str(OUT)], check=True)
    wav.unlink()
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes)", file=sys.stderr)


if __name__ == "__main__":
    main()
