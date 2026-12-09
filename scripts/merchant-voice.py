# Renders audio/act4/merchant/*.ogg: espeak-ng via the espeakng-loader wheel (original synthetic voice), then
# ffmpeg: silenceremove, short fades, loudnorm, libvorbis. Usage: python merchant-voice.py <outdir>; see rtk-less ffmpeg line in the WO-B commit.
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
