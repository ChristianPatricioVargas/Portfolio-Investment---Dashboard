"""
diagnosi_ai_github.py = una DIAGNOSI dell'AI gratuita di GitHub (GitHub Models), solo per capire un problema.

Prova alcuni indirizzi e scrive, per ognuno, cosa risponde GitHub (codice, tipo e inizio della risposta).
Non scrive mai il gettone. Si usa dentro GitHub Actions (serve GITHUB_TOKEN con il permesso "models: read").
"""

import json
import os
import urllib.error
import urllib.request

TOKEN = (os.environ.get("GITHUB_TOKEN") or "").strip()
DOMANDA = {"messages": [{"role": "user", "content": "Rispondi solo con la parola: ciao"}], "max_tokens": 10}

PROVE = [
    ("Elenco dei modelli", "GET", "https://models.github.ai/catalog/models", None),
    ("Indirizzo principale, gpt-4.1-mini", "POST", "https://models.github.ai/inference/chat/completions", {"model": "openai/gpt-4.1-mini", **DOMANDA}),
    ("Indirizzo principale, gpt-4o-mini", "POST", "https://models.github.ai/inference/chat/completions", {"model": "openai/gpt-4o-mini", **DOMANDA}),
    ("Vecchio indirizzo su Azure, gpt-4o-mini", "POST", "https://models.inference.ai.azure.com/chat/completions", {"model": "gpt-4o-mini", **DOMANDA}),
]


def prova(nome, metodo, indirizzo, corpo):
    richiesta = urllib.request.Request(indirizzo, method=metodo, data=json.dumps(corpo).encode() if corpo else None, headers={
        "Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json", "Accept": "application/json",
        "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "PortafoglioDashboard/1.0"})
    try:
        with urllib.request.urlopen(richiesta, timeout=60) as r:
            codice, tipo, testo, finale = r.status, r.headers.get("Content-Type"), r.read()[:300], r.geturl()
    except urllib.error.HTTPError as e:
        codice, tipo, testo, finale = e.code, e.headers.get("Content-Type"), e.read()[:300], indirizzo
    except Exception as e:
        codice, tipo, testo, finale = "-", "-", str(e).encode(), indirizzo
    return f"| {nome} | {codice} | {tipo} | {finale} | `{testo.decode('utf-8', 'replace').replace(chr(10), ' ').replace('|', '/')}` |"


righe = ["## Diagnosi dell'AI di GitHub", "", "| Prova | Codice | Tipo | Indirizzo finale | Inizio della risposta |", "|---|---|---|---|---|"]
righe += [prova(*p) for p in PROVE] if TOKEN else ["| – | – | – | – | manca GITHUB_TOKEN |"]
testo = "\n".join(righe)
print(testo)
if os.environ.get("GITHUB_STEP_SUMMARY"):
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
        f.write(testo + "\n")
