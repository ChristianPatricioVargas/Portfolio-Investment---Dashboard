"""
groq.py = il "fattorino" dell'AI gratuita di Groq (GroqCloud), per i riassunti delle notizie.

Groq è un'azienda americana che fa girare modelli di AI open source (non è Grok di Elon Musk).
Il piano gratuito non chiede la carta di credito: circa 30 richieste al minuto e un tetto al giorno
per ogni modello (a noi ne servono una trentina al giorno). Le condizioni del servizio vietano a Groq
di usare domande e risposte per addestrare i modelli.

La chiave NON sta nel codice: arriva dal segreto GROQ_API_KEY di GitHub e viaggia in un'intestazione
della richiesta. Il fattorino la manda solo a api.groq.com (anche se l'indirizzo rimandasse altrove).

Quale modello: i modelli gratuiti di Groq cambiano spesso. Per questo, una volta per giro, chiediamo
l'elenco dei modelli disponibili e prendiamo il primo della nostra lista di preferenze che c'è davvero
(si può imporne uno con la Variable GROQ_MODELLO).

Questo file sa solo come fare la domanda e leggere la risposta; cosa chiedere lo decide notiziario.py.
"""

import json
import urllib.error
import urllib.request

INDIRIZZO = "https://api.groq.com/openai/v1"
SERVER = "api.groq.com"
# In ordine di preferenza: prima i modelli "diretti" (rispondono subito), poi quelli che "ragionano" prima di rispondere
PREFERITI = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "openai/gpt-oss-20b", "openai/gpt-oss-120b",
             "qwen/qwen3-32b", "meta-llama/llama-4-scout-17b-16e-instruct"]
# Modelli che non scrivono testo (voce, moderazione): non vanno bene per un riassunto
NON_ADATTI = ("whisper", "tts", "guard", "playai", "orpheus", "prompt-guard", "compound")


class AiNonDisponibile(Exception):
    """Groq ha rifiutato (chiave sbagliata, limite raggiunto) o ha risposto in modo strano: per questo giro ci fermiamo."""


class _NonSeguireRimandi(urllib.request.HTTPRedirectHandler):
    """I rimandi arrivano a noi come errori: la chiave non deve seguire un rimando verso un altro sito."""
    def redirect_request(self, *argomenti, **opzioni):
        return None


# La funzione che apre gli indirizzi (le prove automatiche la sostituiscono con una finta)
apri = urllib.request.build_opener(_NonSeguireRimandi).open


def _richiesta(percorso, chiave, corpo=None):
    """Una richiesta a Groq: restituisce la risposta già letta (JSON), o un errore chiaro."""
    richiesta = urllib.request.Request(f"{INDIRIZZO}{percorso}", method="POST" if corpo else "GET",
                                       data=json.dumps(corpo).encode("utf-8") if corpo else None, headers={
        "Authorization": f"Bearer {chiave}", "Content-Type": "application/json", "Accept": "application/json",
        "User-Agent": "PortafoglioDashboard/1.0"})
    try:
        with apri(richiesta, timeout=60) as risposta:
            grezzo = risposta.read()
    except urllib.error.HTTPError as errore:
        if errore.code in (401, 403):
            raise AiNonDisponibile("Groq ha rifiutato la chiave: controlla il segreto GROQ_API_KEY") from errore
        if errore.code == 429:
            raise AiNonDisponibile("Groq: limite gratuito di richieste raggiunto, si riprova al prossimo giro") from errore
        if 300 <= errore.code < 400:
            raise AiNonDisponibile(f"Groq rimanda altrove (codice {errore.code}): mi fermo, la chiave non segue i rimandi") from errore
        raise                                            # gli altri (es. 400 "modello non adatto") li gestisce chi chiama
    try:
        return json.loads(grezzo.decode("utf-8"))
    except (UnicodeDecodeError, ValueError) as errore:
        inizio = grezzo[:150].decode("utf-8", "replace").replace("\n", " ")
        raise AiNonDisponibile(f"Groq ha risposto in un formato inatteso ({len(grezzo)} byte): {inizio!r}") from errore


def scegli_modello(disponibili, imposto=""):
    """Il modello da usare: quello imposto (se c'è davvero), il primo dei preferiti disponibile,
    altrimenti il primo modello di testo dell'elenco. None se non c'è niente di adatto."""
    adatti = [m for m in disponibili if m and not any(parola in m.lower() for parola in NON_ADATTI)]
    if imposto and imposto in disponibili:
        return imposto
    for preferito in PREFERITI:
        if preferito in adatti:
            return preferito
    return adatti[0] if adatti else None


def modelli(chiave):
    """Gli identificativi dei modelli che la chiave può usare oggi."""
    return [m.get("id") for m in (_richiesta("/models", chiave).get("data") or []) if isinstance(m, dict) and m.get("active", True)]


def chiedi(messaggi, chiave, modello, massimo_token=400, formato_json=True):
    """Manda i messaggi al modello e restituisce il testo della risposta."""
    corpo = {"model": modello, "messages": messaggi, "temperature": 0.2, "max_tokens": massimo_token}
    if formato_json:
        corpo["response_format"] = {"type": "json_object"}   # chiediamo una risposta in formato JSON
    if "gpt-oss" in modello:
        # Questi modelli "ragionano" prima di rispondere: poco ragionamento e più spazio, o la risposta resta vuota
        corpo.update({"reasoning_effort": "low", "max_tokens": max(massimo_token, 1500)})
    try:
        dati = _richiesta("/chat/completions", chiave, corpo)
    except urllib.error.HTTPError as errore:
        # Un modello che non accetta il "formato JSON": riproviamo una volta senza
        if errore.code == 400 and formato_json:
            return chiedi(messaggi, chiave, modello, massimo_token, formato_json=False)
        raise AiNonDisponibile(f"Groq ha risposto con l'errore {errore.code}") from errore
    return ((dati.get("choices") or [{}])[0].get("message") or {}).get("content") or ""
