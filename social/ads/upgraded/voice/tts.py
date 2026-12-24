import sys, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro("kokoro-v1.0.onnx", "voices-v1.0.bin")
lines = {
 "l1": "Applied to a hundred jobs, and heard nothing back?",
 "l2": "Check your A.T.S. score, free,",
 "l3": "find jobs matched to your résumé,",
 "l4": "and track every application.",
 "l5": "Fortune Jobs A.I. Fortune jobs A.I. dot com.",
}
try:
    ph = k.tokenizer.phonemize(lines["l3"], "en-us"); print("l3 phonemes:", ph)
    print("l2 phonemes:", k.tokenizer.phonemize(lines["l2"], "en-us"))
    print("l5 phonemes:", k.tokenizer.phonemize(lines["l5"], "en-us"))
except Exception as e: print("phonemize n/a", e)
for key, t in lines.items():
    s, sr = k.create(t, voice="af_heart", speed=1.0, lang="en-us")
    sf.write(f"{key}.wav", s, sr); print(key, round(len(s)/sr,2), "s")
