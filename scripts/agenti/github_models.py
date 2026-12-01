"""
github_models.py = il "fattorino" dell'AI gratuita di GitHub (GitHub Models).

GitHub mette a disposizione gratis alcuni modelli di intelligenza artificiale, con dei limiti
(per i modelli "piccoli" come gpt-4.1-mini: circa 15 richieste al minuto e 150 al giorno).
Dentro GitHub Actions basta il gettone che GitHub crea da solo a ogni giro (GITHUB_TOKEN):
nessun segreto da creare, nessuna chiave nel codice. Il workflow deve solo dare il permesso
"models: read" (vedi .github/workflows/pubblica-sito.yml).

Questo file sa solo come fare la domanda e leggere la risposta; cosa chiedere lo decide notiziario.py.

Nota sui "rimandi" (redirect): se l'indirizzo rimanda altrove, la libreria di Python trasformerebbe
la domanda in una richiesta vuota (e la risposta non sarebbe quella attesa). Per questo i rimandi
li seguiamo noi, ripetendo la stessa domanda, e solo verso indirizzi di GitHub: il gettone non
deve mai finire a un altro sito.
"""

import json
import urllib.error
import urllib.parse
import urllib.request

INDIRIZZO = "https://models.github.ai/inference/chat/completions"
MODELLO_PREDEFINITO = "openai/gpt-4.1-mini"
# Dove può andare il gettone se l'indirizzo rimanda altrove: solo i server dell'AI di GitHub
SERVER_AMMESSI = ("models.github.ai", "models.inference.ai.azure.com")
MASSIMO_RIMANDI = 3


class AiNonDisponibile(Exception):
    """GitHub Models ha rifiutato o ha risposto in modo strano: per questo giro non insistiamo."""


class _NonSeguireRimandi(urllib.request.HTTPRedirectHandler):
    """Fa arrivare a noi i rimandi (come errori 3xx), invece di seguirli trasformando la domanda."""
    def redirect_request(self, *argomenti, **opzioni):
        return None


# La funzione che apre gli indirizzi (le prove automatiche la sostituiscono con una finta)
apri = urllib.request.build_opener(_NonSeguireRimandi).open


def chiedi(messaggi, token, modello=MODELLO_PREDEFINITO, massimo_token=400, formato_json=True):
    """Manda i messaggi al modello e restituisce il testo della risposta."""
    corpo = {"model": modello, "messages": messaggi, "temperature": 0.2, "max_tokens": massimo_token}
    if formato_json:
        corpo["response_format"] = {"type": "json_object"}   # chiediamo una risposta in formato JSON
    indirizzo = INDIRIZZO
    for _ in range(MASSIMO_RIMANDI + 1):
        richiesta = urllib.request.Request(indirizzo, data=json.dumps(corpo).encode("utf-8"), method="POST", headers={
            "Authorization": f"Bearer {token}", "Content-Type": "application/json",
            "Accept": "application/json", "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "PortafoglioDashboard/1.0"})
        try:
            with apri(richiesta, timeout=60) as risposta:
                codice = getattr(risposta, "status", 200)
                tipo = risposta.headers.get("Content-Type", "") if getattr(risposta, "headers", None) else ""
                grezzo = risposta.read()
        except urllib.error.HTTPError as errore:
            if errore.code in (301, 302, 303, 307, 308):
                nuovo = urllib.parse.urljoin(indirizzo, (errore.headers or {}).get("Location") or "")
                server = urllib.parse.urlparse(nuovo).hostname or ""
                if not nuovo.startswith("https://") or server not in SERVER_AMMESSI:
                    raise AiNonDisponibile(f"GitHub Models rimanda a un indirizzo inatteso ({server or 'vuoto'}): mi fermo") from errore
                print(f"GitHub Models rimanda a {nuovo}: ripeto la domanda lì")
                indirizzo = nuovo
                continue
            # Un modello che non accetta il "formato JSON": riproviamo una volta senza
            if errore.code == 400 and formato_json:
                return chiedi(messaggi, token, modello, massimo_token, formato_json=False)
            if errore.code in (401, 403):
                raise AiNonDisponibile("GitHub Models ha rifiutato il permesso (serve \"models: read\" nel workflow)") from errore
            if errore.code == 429:
                raise AiNonDisponibile("GitHub Models: limite gratuito di richieste raggiunto, si riprova al prossimo giro") from errore
            raise AiNonDisponibile(f"GitHub Models ha risposto con l'errore {errore.code}") from errore
        try:
            dati = json.loads(grezzo.decode("utf-8"))
        except (UnicodeDecodeError, ValueError) as errore:
            # Diciamo nel registro cosa è arrivato (l'inizio, mai il gettone), così si capisce il problema
            inizio = grezzo[:150].decode("utf-8", "replace").replace("\n", " ")
            raise AiNonDisponibile(f"GitHub Models ha risposto in un formato inatteso (codice {codice}, tipo "
                                   f"'{tipo}', {len(grezzo)} byte): {inizio!r}") from errore
        return ((dati.get("choices") or [{}])[0].get("message") or {}).get("content") or ""
    raise AiNonDisponibile("GitHub Models rimanda troppe volte: mi fermo")
