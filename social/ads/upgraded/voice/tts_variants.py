import soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro("kokoro-v1.0.onnx", "voices-v1.0.bin")
lines = {
 "opt_l1": "Your O.P.T. clock doesn't pause on weekends.",
 "opt_l3": "find jobs that mention visa or O.P.T.,",
 "ng_l1": "New grad? Start with jobs that actually want new grads.",
 "ng_l3": "find entry-level jobs matched to your résumé,",
}
for key, t in lines.items():
    print(key, k.tokenizer.phonemize(t, "en-us"))
    s, sr = k.create(t, voice="af_heart", speed=1.0, lang="en-us")
    sf.write(f"{key}.wav", s, sr); print(key, round(len(s)/sr, 2), "s")
