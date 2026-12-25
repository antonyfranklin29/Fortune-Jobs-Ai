import soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro("kokoro-v1.0.onnx", "voices-v1.0.bin")
lines = {
 "ats_l1": "Your résumé might never reach a human.",
 "kw_l1": "Is your résumé missing the keywords that matter?",
 "trk_l1": "Lost track of where you applied?",
 "nur_l1": "Nurses: find shifts that fit your life.",
 "nur_l3": "find nursing jobs matched to your résumé,",
 "rem_l1": "Want remote work? Start here.",
 "rem_l3": "find remote jobs matched to your résumé,",
 "cdl_l1": "Truck drivers: C.D.L. A jobs, matched to you.",
 "cdl_l3": "find C.D.L. jobs matched to your résumé,",
}
for key, t in lines.items():
    s, sr = k.create(t, voice="af_heart", speed=1.0, lang="en-us")
    sf.write(f"{key}.wav", s, sr); print(key, round(len(s)/sr, 2))
