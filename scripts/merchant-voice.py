# Renders audio/act4/merchant/*.ogg (count-in "three/two/one/go" + Merchant chuckle), original synthetic speech.
# Voice: espeak-ng 1.52 (GPL engine; its audio output is not encumbered) via the espeakng-loader wheel:
#   uv venv v && uv pip install --python v/bin/python espeakng-loader && v/bin/python scripts/merchant-voice.py <outdir>
# Then each wav is trimmed, faded, peak-normalised to -1 dB and encoded to ogg/vorbis with ffmpeg (same step runs below).
import ctypes, sys, os, wave, struct, espeakng_loader
lib = ctypes.CDLL(espeakng_loader.get_library_path())
CB = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.POINTER(ctypes.c_short), ctypes.c_int, ctypes.c_void_p)
buf = []
def cb(w, n, ev):
    if w and n > 0: buf.extend(w[i] for i in range(n))
    return 0
cbk = CB(cb)
lib.espeak_Initialize.restype = ctypes.c_int
sr = lib.espeak_Initialize(2, 0, espeakng_loader.get_data_path().encode(), 0)
lib.espeak_SetSynthCallback(cbk)
lib.espeak_SetVoiceByName(b"en-us+m3")
def say(txt, out, rate=110, pitch=30):
    buf.clear()
    lib.espeak_SetParameter(1, rate, 0); lib.espeak_SetParameter(3, pitch, 0); lib.espeak_SetParameter(2, 100, 0)
    b = txt.encode()
    lib.espeak_Synth(b, len(b)+1, 0, 0, 0, 1, None, None); lib.espeak_Synchronize()
    with wave.open(out, 'wb') as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(sr); f.writeframes(struct.pack('<%dh' % len(buf), *buf))
    print(out, len(buf)/sr)
d = sys.argv[1]
for w in ['three','two','one','go']: say(w + '!', f'{d}/{w}.wav', 120, 35)
say('heh heh heh', f'{d}/chuckle.wav', 170, 18)

import subprocess, re
for w in ['three','two','one','go','chuckle']:
    src = f'{d}/{w}.wav'
    trim = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,afade=t=in:d=0.03,areverse,afade=t=in:d=0.004'
    m = subprocess.run(['ffmpeg','-hide_banner','-i',src,'-af',trim+',volumedetect','-f','null','-'],capture_output=True,text=True).stderr
    peak = float(re.search(r'max_volume: (-?[\d.]+) dB', m).group(1))
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i',src,'-af',f'{trim},volume={-1-peak}dB','-c:a','libvorbis','-q:a','4','-ar','44100',f'{d}/{w}.ogg'],check=True)
