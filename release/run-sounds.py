#!/usr/bin/env python3
"""Makes the two sounds of the Run button: assets/sounds/run-start.wav and run-stop.wav.

    release/run-sounds.py

Two soft notes, up for a start and down for a stop: sines with a little of their octave, a quick
attack and a decay that leaves no click. Nothing is sampled, so there is no licence to keep.
"""

import math
import struct
import wave
from pathlib import Path

RATE = 44100
PEAK = 0.3


def note(hz, start, decay, length, gain):
    """The samples of one note, silent until `start` seconds."""
    out = []
    for i in range(int(length * RATE)):
        t = i / RATE - start
        if t < 0:
            out.append(0.0)
            continue
        attack = min(1.0, t / 0.006)
        body = math.sin(2 * math.pi * hz * t) + 0.18 * math.sin(4 * math.pi * hz * t) * math.exp(-t * 18)
        out.append(gain * attack * math.exp(-t / decay) * body)
    return out


def write(name, notes, length):
    tracks = [note(hz, start, decay, length, gain) for hz, start, decay, gain in notes]
    mix = [sum(s) for s in zip(*tracks)]
    fade = int(0.03 * RATE)
    for i in range(fade):
        mix[-1 - i] *= i / fade
    scale = PEAK / max(abs(s) for s in mix)
    path = Path(__file__).resolve().parent.parent / "assets" / "sounds" / name
    with wave.open(str(path), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes(b"".join(struct.pack("<h", round(s * scale * 32767)) for s in mix))
    print(path)


# E5 then B5; B4 then E4, lower and a little shorter.
write("run-start.wav", [(659.26, 0.0, 0.07, 0.8), (987.77, 0.075, 0.10, 1.0)], 0.42)
write("run-stop.wav", [(493.88, 0.0, 0.06, 1.0), (329.63, 0.07, 0.08, 0.9)], 0.36)
