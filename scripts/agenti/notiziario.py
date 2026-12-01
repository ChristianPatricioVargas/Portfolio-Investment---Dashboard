"""
notiziario.py = il "CRONISTA": riassume in una riga le notizie della settimana di ogni titolo.

Per ogni titolo del portafoglio e per le occasioni che hanno notizie, manda all'AI gratuita di GitHub
(GitHub Models, vedi github_models.py) SOLO i titoli delle notizie (dati pubblici: titolo, giornale, data)
e il nome dell'azienda. Mai quote, importi o tesi.

Freni, per restare nei limiti gratuiti:
  - si chiede un nuovo riassunto solo se le notizie del titolo sono cambiate dall'ultima volta
  - al massimo MASSIMO_AL_GIORNO richieste al giorno (il piano gratuito ne permette circa 150)
  - una pausa tra una richiesta e l'altra (il piano gratuito ne permette circa 15 al minuto)
  - al primo "no" di GitHub (limite raggiunto, permesso mancante) ci si ferma fino al giro dopo

Se l'AI non risponde restano i riassunti di prima: la pagina funziona lo stesso.
Le regole per l'AI: italiano semplice, una frase, solo quello che dicono i titoli, nessun consiglio
(mai "compra" o "vendi") e nessuna previsione sul prezzo. Un riassunto che contiene comunque
parole da consiglio viene scartato.
"""

import hashlib
import json
import os
import re
import time

from agenti import github_models

MASSIMO_AL_GIORNO = 60      # richieste al giorno al massimo (due giri da ~16 titoli ci stanno larghi)
NOTIZIE_PER_RICHIESTA = 15  # quante notizie per titolo mandiamo all'AI
LUNGHEZZA_MASSIMA = 220     # caratteri al massimo per il riassunto
PAUSA = 4.5                 # secondi tra una richiesta e l'altra (così restiamo sotto le 15 al minuto)

# Parole da consiglio: se l'AI le usa comunque, il riassunto si scarta (la decisione resta tua)
PAROLE_CONSIGLIO = re.compile(r"\b(compra|comprare|compratel[oa]|vendi|vendere|vendetel[oa]|acquista|acquistare|"
                              r"buy|sell|consiglia\w*|conviene|da evitare|occasione d'acquisto)\b", re.IGNORECASE)

ISTRUZIONI = (
    "Sei il cronista di una dashboard personale di investimenti, letta da un principiante italiano. "
    "Ricevi i titoli delle notizie dell'ultima settimana su un'azienda (o, per un ETF, sui mercati). "
    "Scrivi UN SOLO riassunto in italiano semplice: una frase, al massimo 30 parole, che dica cosa è successo. "
    "Regole: usa solo le informazioni dei titoli, senza aggiungere fatti; non dare consigli (non scrivere mai "
    "di comprare, vendere o tenere); non fare previsioni sul prezzo; se i titoli parlano di cose diverse, "
    "metti insieme le due o tre più rilevanti. "
    'Rispondi solo con un oggetto JSON: {"riassunto": "..."}'
)


def notizie_valide(elenco):
    """Solo le notizie con un titolo e un link sicuro, al massimo NOTIZIE_PER_RICHIESTA."""
    return [n for n in elenco or [] if isinstance(n, dict) and n.get("titolo")
            and str(n.get("link") or "").startswith("https://")][:NOTIZIE_PER_RICHIESTA]


def firma(elenco):
    """Un'impronta delle notizie: se non cambia, il riassunto di prima va ancora bene."""
    return hashlib.sha1("\n".join(n["link"] for n in elenco).encode("utf-8")).hexdigest()[:16]


def messaggi(nome, tipo, elenco):
    """La domanda per l'AI: istruzioni e notizie numerate (solo dati pubblici)."""
    soggetto = f"i mercati (l'ETF {nome})" if tipo == "ETF" else f"l'azienda {nome}"
    righe = [f"Notizie dell'ultima settimana su {soggetto}:"]
    for numero, n in enumerate(elenco, 1):
        dettagli = ", ".join(x for x in (n.get("fonte"), (n.get("data") or "")[:10]) if x)
        righe.append(f"{numero}. {n['titolo']}" + (f" ({dettagli})" if dettagli else ""))
    return [{"role": "system", "content": ISTRUZIONI}, {"role": "user", "content": "\n".join(righe)}]


def leggi_risposta(testo):
    """Dalla risposta dell'AI al riassunto pulito, o None se non va bene (vuoto, troppo strano, con consigli)."""
    trovato = re.search(r"\{.*\}", testo or "", re.DOTALL)
    if not trovato:
        return None
    try:
        dati = json.loads(trovato.group(0))
    except ValueError:
        return None
    riassunto = re.sub(r"\s+", " ", str(dati.get("riassunto") or "")).strip()
    if len(riassunto) < 15 or PAROLE_CONSIGLIO.search(riassunto):
        return None
    if len(riassunto) > LUNGHEZZA_MASSIMA:
        riassunto = riassunto[:LUNGHEZZA_MASSIMA - 1].rsplit(" ", 1)[0] + "…"
    return {"riassunto": riassunto}


def lavora(stato, titoli, notizie, adesso, chiedi=None, pausa=PAUSA):
    """Aggiorna i riassunti. "titoli" = {sigla: {"nome", "tipo"}} in ordine di importanza (prima i miei).
    "chiedi" è la funzione che parla con l'AI (le prove ne usano una finta); se manca, si usa GitHub Models
    con il gettone GITHUB_TOKEN, e senza gettone il cronista resta spento.
    Restituisce lo stato aggiornato, da salvare in data/riassunti.json."""
    stato = dict(stato or {})
    oggi = adesso[:10]
    modello = (os.environ.get("AI_NOTIZIE_MODELLO") or "").strip() or github_models.MODELLO_PREDEFINITO
    if chiedi is None:
        token = (os.environ.get("GITHUB_TOKEN") or "").strip()
        if not token:
            stato["attiva"] = False
            print("CRONISTA: manca GITHUB_TOKEN, niente riassunti (tengo quelli di prima)")
            return stato
        chiedi = lambda domanda: github_models.chiedi(domanda, token, modello)
    chiamate = {oggi: (stato.get("chiamate") or {}).get(oggi, 0)}     # il contatore riparte ogni giorno
    vecchi = stato.get("titoli") or {}
    nuovi, errore, fatte = {}, None, 0
    for ticker, info in titoli.items():
        elenco = notizie_valide(notizie.get(ticker))
        if not elenco:
            continue                      # nessuna notizia: nessun riassunto
        impronta = firma(elenco)
        vecchio = vecchi.get(ticker)
        if vecchio and vecchio.get("firma") == impronta:
            nuovi[ticker] = vecchio       # stesse notizie: va bene il riassunto di prima
            continue
        if errore or chiamate[oggi] >= MASSIMO_AL_GIORNO:
            if vecchio:
                nuovi[ticker] = vecchio   # meglio un riassunto di ieri che niente (la pagina dice di quando è)
            continue
        if fatte:
            time.sleep(pausa)
        try:
            chiamate[oggi] += 1
            fatte += 1
            letto = leggi_risposta(chiedi(messaggi(info.get("nome") or ticker, info.get("tipo"), elenco)))
        except github_models.AiNonDisponibile as motivo:
            errore = str(motivo)
            print(f"CRONISTA: {errore}")
            if vecchio:
                nuovi[ticker] = vecchio
            continue
        except Exception as motivo:
            print(f"CRONISTA {ticker}: errore {motivo} (tengo il riassunto di prima, se c'è)")
            if vecchio:
                nuovi[ticker] = vecchio
            continue
        if not letto:
            print(f"CRONISTA {ticker}: risposta scartata (vuota o con parole da consiglio)")
            if vecchio:
                nuovi[ticker] = vecchio
            continue
        nuovi[ticker] = {**letto, "firma": impronta, "notizie": len(elenco), "fatto": adesso, "modello": modello}
        print(f"CRONISTA {ticker}: {letto['riassunto']}")
    stato.update({"attiva": True, "aggiornato": adesso, "modello": modello, "chiamate": chiamate,
                  "errore": errore, "titoli": nuovi})
    return stato
