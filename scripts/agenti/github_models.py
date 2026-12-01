"""
github_models.py = il "fattorino" dell'AI gratuita di GitHub (GitHub Models).

GitHub mette a disposizione gratis alcuni modelli di intelligenza artificiale, con dei limiti
(per i modelli "piccoli" come gpt-4.1-mini: circa 15 richieste al minuto e 150 al giorno).
Dentro GitHub Actions basta il gettone che GitHub crea da solo a ogni giro (GITHUB_TOKEN):
nessun segreto da creare, nessuna chiave nel codice. Il workflow deve solo dare il permesso
"models: read" (vedi .github/workflows/pubblica-sito.yml).

Questo file sa solo come fare la domanda e leggere la risposta; cosa chiedere lo decide notiziario.py.
"""

import json
import urllib.error
import urllib.request

INDIRIZZO = "https://models.github.ai/inference/chat/completions"
MODELLO_PREDEFINITO = "openai/gpt-4.1-mini"


class AiNonDisponibile(Exception):
    """GitHub Models ha rifiutato (limite raggiunto, permesso mancante...): per questo giro non insistiamo."""


def chiedi(messaggi, token, modello=MODELLO_PREDEFINITO, massimo_token=400, formato_json=True):
    """Manda i messaggi al modello e restituisce il testo della risposta."""
    corpo = {"model": modello, "messages": messaggi, "temperature": 0.2, "max_tokens": massimo_token}
    if formato_json:
        corpo["response_format"] = {"type": "json_object"}   # chiediamo una risposta in formato JSON
    richiesta = urllib.request.Request(INDIRIZZO, data=json.dumps(corpo).encode("utf-8"), method="POST", headers={
        "Authorization": f"Bearer {token}", "Content-Type": "application/json",
        "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"})
    try:
        with urllib.request.urlopen(richiesta, timeout=60) as risposta:
            dati = json.load(risposta)
    except urllib.error.HTTPError as errore:
        # Un modello che non accetta il "formato JSON": riproviamo una volta senza
        if errore.code == 400 and formato_json:
            return chiedi(messaggi, token, modello, massimo_token, formato_json=False)
        if errore.code in (401, 403):
            raise AiNonDisponibile("GitHub Models ha rifiutato il permesso (serve \"models: read\" nel workflow)") from errore
        if errore.code == 429:
            raise AiNonDisponibile("GitHub Models: limite gratuito di richieste raggiunto, si riprova al prossimo giro") from errore
        raise
    return ((dati.get("choices") or [{}])[0].get("message") or {}).get("content") or ""
