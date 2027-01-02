"""Transcrire le son d'une vidéo ou d'un vocal en texte (français), sur la machine, sans rien envoyer.

Mise en place (une fois par session, ~2 min) :
  python3 -m venv "$SCRATCH/stt" && "$SCRATCH/stt/bin/pip" install -q faster-whisper
Hôtes réseau nécessaires (déjà autorisés par Last le 02/01/2027) :
  huggingface.co, us.aws.cdn.hf.co, cas-bridge.xethub.hf.co, cdn-lfs.hf.co
Utilisation :
  ffmpeg -v error -y -i VIDEO.mp4 -vn -ac 1 -ar 16000 son.wav
  HF_HUB_DISABLE_XET=1 "$SCRATCH/stt/bin/python" -I transcrire.py son.wav "$SCRATCH/models"
Le modèle large-v3-turbo (~1,6 Go) se télécharge au premier lancement dans le dossier donné.
Le son est lu ici en WAV 16 kHz mono : la version de PyAV installée avec faster-whisper 1.2.1
plante sur av.open(metadata_errors=...), d'où la lecture directe avec numpy.
"""
import sys
import time
import wave

import numpy as np
from faster_whisper import WhisperModel

debut = time.time()
modele = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8", download_root=sys.argv[2])
w = wave.open(sys.argv[1])
son = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
morceaux, info = modele.transcribe(son, language="fr", beam_size=5)
for m in morceaux:
    print(f"{m.start:6.1f}-{m.end:6.1f}  {m.text.strip()}", flush=True)
print(f"[{info.duration:.0f} s de son, transcrit en {time.time() - debut:.0f} s]")
