#!/usr/bin/env python3
"""Génère UNE image de Lina en suivant le protocole verrouillé.

Méthode complète : refonte/ambassadrice/lina/METHODE-GENERATION.md

Par défaut, le script fait une SIMULATION : il affiche le texte qui serait envoyé, les
références jointes et le coût estimé, sans rien appeler ni rien facturer.
Il n'appelle Nano Banana Pro (Gemini) qu'avec --confirmer, et une seule image à la fois.

Exemple :
  python3 refonte/ambassadrice/outils/generer_lina.py \
      --scene refonte/ambassadrice/lina/scenes/test-2-terrasse-v2.txt \
      --format 4:5 --sortie refonte/ambassadrice/lina/tests-coherence/lina-test-2-terrasse-v2.jpg
  (puis la même commande avec --confirmer)

Clé : la variable GEMINI_API_KEY si elle existe ; sinon la clé est ajoutée par le proxy
de l'environnement cloud (secret réseau enregistré pour generativelanguage.googleapis.com).
"""
import argparse
import base64
import csv
import datetime
import hashlib
import json
import os
import sys
import urllib.error
import urllib.request

ICI = os.path.dirname(os.path.abspath(__file__))
LINA = os.path.normpath(os.path.join(ICI, "..", "lina"))
REF_DIR = os.path.join(LINA, "references")
JOURNAL = os.path.join(LINA, "journal-generations.csv")
MODELE = "gemini-3-pro-image"
URL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODELE}:generateContent"
REFS = ["01-lina-reference-visage.jpg", "02-lina-face.jpg", "03-lina-trois-quarts.jpg", "05-lina-en-pied.jpg"]
REF_PROFIL = "04-lina-profil.jpg"
FORMATS = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"]
# Prix indicatifs en dollars par million de jetons (sources tierces, décembre 2026, à vérifier sur la facture Google).
PRIX_IMAGE_SORTIE, PRIX_TEXTE_SORTIE, PRIX_ENTREE = 120.0, 12.0, 2.0
JETONS_IMAGE_2K = 1120


def stop(msg):
    print("ARRÊT :", msg)
    sys.exit(2)


def verifier_references():
    """Refuse de générer si une image de référence a été modifiée depuis le verrouillage."""
    attendu = {}
    with open(os.path.join(REF_DIR, "SHA256SUMS"), encoding="utf-8") as f:
        for ligne in f:
            empreinte, nom = ligne.split()
            attendu[nom] = empreinte
    for nom, empreinte in attendu.items():
        with open(os.path.join(REF_DIR, nom), "rb") as f:
            if hashlib.sha256(f.read()).hexdigest() != empreinte:
                stop(f"la référence {nom} a changé depuis le verrouillage. Rien n'est généré.")


def lire(chemin):
    with open(chemin, encoding="utf-8") as f:
        return f.read().strip()


def estimer_cout(usage):
    sortie_image = sum(d.get("tokenCount", 0) for d in usage.get("candidatesTokensDetails", []) if d.get("modality") == "IMAGE")
    sortie_totale = usage.get("candidatesTokenCount", 0) + usage.get("thoughtsTokenCount", 0)
    autre = max(sortie_totale - sortie_image, 0)
    return (sortie_image * PRIX_IMAGE_SORTIE + autre * PRIX_TEXTE_SORTIE + usage.get("promptTokenCount", 0) * PRIX_ENTREE) / 1e6


def controle_visage(sortie):
    """Place le visage détecté à côté du visage de référence (si OpenCV est installé)."""
    try:
        import cv2
        from PIL import Image
        detecteur = cv2.CascadeClassifier(os.path.join(cv2.data.haarcascades, "haarcascade_frontalface_default.xml"))
    except (ImportError, AttributeError):
        return None  # OpenCV absent ou sans détecteur Haar (OpenCV 5) : contrôle à faire à la main

    def visage(chemin):
        img = cv2.imread(chemin)
        gris = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        trouves = detecteur.detectMultiScale(gris, 1.1, 6, minSize=(60, 60))
        if len(trouves) == 0:
            return None
        x, y, w, h = max(trouves, key=lambda r: r[2] * r[3])
        m = int(0.45 * w)
        im = Image.open(chemin).convert("RGB")
        c = im.crop((max(x - m, 0), max(y - m, 0), min(x + w + m, im.width), min(y + h + m, im.height)))
        return c.resize((480, int(480 * c.height / c.width)), Image.LANCZOS)

    a, b = visage(os.path.join(REF_DIR, REFS[0])), visage(sortie)
    if a is None or b is None:
        return None
    planche = Image.new("RGB", (980, max(a.height, b.height)), (243, 242, 239))
    planche.paste(a, (0, 0))
    planche.paste(b, (500, 0))
    chemin = os.path.splitext(sortie)[0] + "-controle-visage.jpg"
    planche.save(chemin, quality=88)
    return chemin


def main():
    p = argparse.ArgumentParser(description="Génère une image de Lina (simulation par défaut).")
    p.add_argument("--scene", required=True, help="fichier texte décrivant la scène, la tenue, le cadrage")
    p.add_argument("--format", default="4:5", choices=FORMATS)
    p.add_argument("--taille", default="2K", choices=["1K", "2K", "4K"])
    p.add_argument("--sortie", required=True, help="chemin du fichier .jpg à créer")
    p.add_argument("--profil", action="store_true", help="joindre aussi la vue de profil (plans de profil)")
    p.add_argument("--ajout", action="append", default=[], help="image de référence supplémentaire (ex. photo réelle d'une pochette)")
    p.add_argument("--realisme", default=os.path.join(LINA, "prompts", "bloc-realisme-photo.txt"), help="bloc de réalisme à utiliser")
    p.add_argument("--confirmer", action="store_true", help="appeler vraiment Gemini et facturer UNE image")
    a = p.parse_args()

    verifier_references()
    if os.path.exists(a.sortie):
        stop(f"{a.sortie} existe déjà. Choisis un autre nom (on n'écrase jamais une image).")
    refs = REFS + ([REF_PROFIL] if a.profil else [])
    chemins = [os.path.join(REF_DIR, r) for r in refs] + a.ajout
    for c in chemins:
        if not os.path.isfile(c):
            stop(f"référence introuvable : {c}")
    texte = " ".join([lire(os.path.join(LINA, "prompts", "bloc-identite-lina.txt")), lire(a.scene), lire(a.realisme)])
    cout_prevu = (JETONS_IMAGE_2K * PRIX_IMAGE_SORTIE + 300 * PRIX_TEXTE_SORTIE + (560 * len(chemins) + 600) * PRIX_ENTREE) / 1e6

    print(f"Modèle : {MODELE} · format {a.format} · taille {a.taille}")
    print("Références jointes :", ", ".join(os.path.basename(c) for c in chemins))
    print(f"Coût estimé : environ {cout_prevu:.2f} $ (une image)")
    print("--- Texte envoyé ---\n" + texte + "\n--------------------")
    if not a.confirmer:
        print("SIMULATION : rien n'a été envoyé ni facturé. Ajoute --confirmer pour générer.")
        return

    parts = []
    for c in chemins:
        with open(c, "rb") as f:
            mime = "image/png" if c.lower().endswith(".png") else "image/jpeg"
            parts.append({"inlineData": {"mimeType": mime, "data": base64.b64encode(f.read()).decode()}})
    parts.append({"text": texte})
    corps = json.dumps({"contents": [{"parts": parts}],
                        "generationConfig": {"responseModalities": ["IMAGE"],
                                             "imageConfig": {"aspectRatio": a.format, "imageSize": a.taille}}}).encode()
    req = urllib.request.Request(URL, data=corps, method="POST", headers={
        "Content-Type": "application/json",
        "x-goog-api-key": os.environ.get("GEMINI_API_KEY", "cle-ajoutee-par-le-proxy")})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            d = json.load(r)
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:400]
        if e.code == 402:
            stop("crédit prépayé Google AI épuisé (rien n'a été facturé). Recharge dans Google AI Studio.")
        stop(f"Gemini a répondu {e.code} : {detail}")

    image = None
    for cand in d.get("candidates", []):
        for part in cand.get("content", {}).get("parts", []):
            if "inlineData" in part:
                image = base64.b64decode(part["inlineData"]["data"])
    if image is None:
        stop("aucune image renvoyée (" + json.dumps(d.get("promptFeedback") or [c.get("finishReason") for c in d.get("candidates", [])]) + ")")
    os.makedirs(os.path.dirname(os.path.abspath(a.sortie)), exist_ok=True)
    with open(a.sortie, "wb") as f:
        f.write(image)
    usage = d.get("usageMetadata", {})
    cout = estimer_cout(usage)
    trace = {"date": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"), "modele": d.get("modelVersion", MODELE),
             "format": a.format, "taille": a.taille, "references": [os.path.basename(c) for c in chemins],
             "scene": os.path.relpath(a.scene, LINA), "texte": texte, "usage": usage, "cout_estime_usd": round(cout, 4)}
    with open(os.path.splitext(a.sortie)[0] + ".json", "w", encoding="utf-8") as f:
        json.dump(trace, f, ensure_ascii=False, indent=1)
    nouveau = not os.path.exists(JOURNAL)
    with open(JOURNAL, "a", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        if nouveau:
            w.writerow(["date", "fichier", "modele", "format", "cout_estime_usd", "statut"])
        w.writerow([trace["date"], os.path.relpath(os.path.abspath(a.sortie), LINA), trace["modele"], a.format, f"{cout:.3f}", "à contrôler"])
    print(f"Image enregistrée : {a.sortie} · coût estimé {cout:.3f} $")
    controle = controle_visage(a.sortie)
    print("Contrôle du visage :", controle or "visage non détecté automatiquement, comparer à la main")


if __name__ == "__main__":
    main()
