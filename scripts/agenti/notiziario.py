"""
notiziario.py = il "CRONISTA": riassume in una riga le notizie della settimana di ogni titolo
e segna quali notizie sono IMPORTANTI (trimestrali, acquisizioni, indagini, cambi di dirigenti,
previsioni tagliate), per l'interruttore "solo notizie importanti" della pagina.

Per ogni titolo del portafoglio e per le occasioni che hanno notizie, manda all'AI gratuita di Groq
(vedi groq.py; serve il segreto GROQ_API_KEY) SOLO i titoli delle notizie (dati pubblici: titolo,
giornale, data) e il nome dell'azienda. Mai quote, importi o tesi.
(Prima si usava GitHub Models, l'AI gratuita di GitHub: GitHub l'ha chiuso il 30 luglio 2026.)

Freni, per restare nei limiti gratuiti:
  - si chiede un nuovo riassunto solo se le notizie del titolo sono cambiate dall'ultima volta
  - al massimo MASSIMO_AL_GIORNO richieste al giorno (il piano gratuito di Groq ne permette molte di più)
  - una pausa tra una richiesta e l'altra (il piano gratuito ne permette circa 30 al minuto)
  - al primo "no" di Groq (limite raggiunto, chiave sbagliata, risposta strana) ci si ferma fino al giro dopo

Se l'AI non risponde restano i riassunti di prima: la pagina funziona lo stesso.
Le regole per l'AI: italiano semplice, una frase, solo quello che dicono i titoli, nessun consiglio
(mai "compra" o "vendi") e nessuna previsione sul prezzo. Un riassunto che contiene comunque
parole da consiglio viene scartato.

In più il cronista cerca nei titoli gli EVENTI FUTURI annunciati con una data (un'audizione al Senato,
un'assemblea degli azionisti, la presentazione di un prodotto, una sentenza attesa...): finiscono nel
Calendario della pagina Strumenti, con il link alla notizia da cui vengono. Un evento si tiene anche
quando le notizie della settimana cambiano, finché la sua data non è passata.
"""

import hashlib
import json
import os
import re
import time
from datetime import date, timedelta

from agenti import groq

MASSIMO_AL_GIORNO = 60      # richieste al giorno al massimo (due giri da ~16 titoli ci stanno larghi)
NOTIZIE_PER_RICHIESTA = 15  # quante notizie per titolo mandiamo all'AI
LUNGHEZZA_MASSIMA = 220     # caratteri al massimo per il riassunto
PAUSA = 4.5                 # secondi tra una richiesta e l'altra (così restiamo sotto le 15 al minuto)
EVENTI_PER_TITOLO = 8       # eventi futuri tenuti al massimo per ogni titolo
LUNGHEZZA_EVENTO = 120      # caratteri al massimo per la descrizione di un evento
GIORNI_EVENTI = 400         # un evento più lontano di così (più di un anno) è probabilmente un errore dell'AI

# I tipi di notizia importante (la pagina li mostra come etichetta accanto alla notizia)
TIPI_IMPORTANTI = {
    "trimestrale": "risultati trimestrali o annuali, conti, utili e ricavi appena pubblicati",
    "acquisizione": "acquisizioni, fusioni, offerte pubbliche, vendite di rami d'azienda",
    "indagine": "indagini, inchieste, cause, multe, sanzioni, problemi con le autorità",
    "dirigenti": "cambi di amministratore delegato, direttore finanziario o presidente, dimissioni, nomine",
    "previsioni": "previsioni (guidance) tagliate o alzate, profit warning",
}

# Parole da consiglio: se l'AI le usa comunque, il riassunto si scarta (la decisione resta tua)
PAROLE_CONSIGLIO = re.compile(r"\b(compra|comprare|compratel[oa]|vendi|vendere|vendetel[oa]|acquista|acquistare|"
                              r"buy|sell|consiglia\w*|conviene|da evitare|occasione d'acquisto)\b", re.IGNORECASE)

ISTRUZIONI = (
    "Sei il cronista di una dashboard personale di investimenti, letta da un principiante italiano. "
    "Ricevi i titoli delle notizie dell'ultima settimana su un'azienda (o, per un ETF, sui mercati). "
    "1) Scrivi UN SOLO riassunto in italiano semplice: una frase, al massimo 30 parole, che dica cosa è successo. "
    "Regole: usa solo le informazioni dei titoli, senza aggiungere fatti; non dare consigli (non scrivere mai "
    "di comprare, vendere o tenere); non fare previsioni sul prezzo; se i titoli parlano di cose diverse, "
    "metti insieme le due o tre più rilevanti. "
    "2) Indica quali notizie (con il loro numero) sono IMPORTANTI, solo di questi tipi: "
    + "; ".join(f"{tipo} = {spiegazione}" for tipo, spiegazione in TIPI_IMPORTANTI.items()) + ". "
    "Le opinioni degli analisti, i commenti sul prezzo e le notizie generiche NON sono importanti. Se nessuna lo è, lista vuota. "
    "3) Elenca gli EVENTI FUTURI annunciati nei titoli che possono influenzare l'azienda, solo se il titolo dà una data "
    "precisa o calcolabile dalla data della notizia (es. un'audizione al Senato, un'assemblea degli azionisti, la presentazione "
    "di un prodotto, una sentenza o una decisione delle autorità attesa, un investor day). Per ognuno: il numero della notizia, "
    "la data nel formato AAAA-MM-GG e una descrizione in italiano di al massimo 15 parole. "
    "Niente eventi già avvenuti, niente date inventate, niente trimestrali (le abbiamo già da un'altra fonte). Se non ce ne sono, lista vuota. "
    'Rispondi solo con un oggetto JSON: {"riassunto": "...", "importanti": [{"n": 3, "tipo": "trimestrale"}], '
    '"eventi": [{"n": 5, "data": "2026-12-15", "evento": "..."}]}'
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
    soggetto = (f"i mercati (l'ETF {nome})" if tipo == "ETF" else f"la criptovaluta {nome}" if tipo == "Criptovaluta"
                else f"l'azienda {nome}")
    righe = [f"Notizie dell'ultima settimana su {soggetto}:"]
    for numero, n in enumerate(elenco, 1):
        dettagli = ", ".join(x for x in (n.get("fonte"), (n.get("data") or "")[:10]) if x)
        righe.append(f"{numero}. {n['titolo']}" + (f" ({dettagli})" if dettagli else ""))
    return [{"role": "system", "content": ISTRUZIONI}, {"role": "user", "content": "\n".join(righe)}]


def leggi_eventi(voci, elenco, oggi):
    """Gli eventi futuri proposti dall'AI, solo quelli credibili: una notizia che esiste, una data vera
    tra oggi e GIORNI_EVENTI giorni, una descrizione breve senza parole da consiglio."""
    eventi, visti = [], set()
    for voce in voci if isinstance(voci, list) else []:
        if not isinstance(voce, dict):
            continue
        numero = voce.get("n")
        testo = re.sub(r"\s+", " ", str(voce.get("evento") or "")).strip()
        try:
            giorno = date.fromisoformat(str(voce.get("data") or "")[:10])
        except ValueError:
            continue
        if not (isinstance(numero, int) and not isinstance(numero, bool) and 1 <= numero <= len(elenco)):
            continue
        if len(testo) < 8 or PAROLE_CONSIGLIO.search(testo):
            continue
        if oggi and not (oggi <= giorno <= oggi + timedelta(days=GIORNI_EVENTI)):
            continue
        if len(testo) > LUNGHEZZA_EVENTO:
            testo = testo[:LUNGHEZZA_EVENTO - 1].rsplit(" ", 1)[0] + "…"
        chiave = (giorno.isoformat(), testo.lower())
        if chiave in visti:
            continue
        visti.add(chiave)
        notizia = elenco[numero - 1]
        eventi.append({"data": giorno.isoformat(), "evento": testo, "link": notizia["link"],
                       "fonte": notizia.get("fonte") or "", "notizia": notizia["titolo"][:200]})
    return eventi


def unisci_eventi(nuovi, vecchi, oggi):
    """I nuovi eventi più quelli di prima ancora nel futuro (le notizie di una settimana fa escono dall'elenco,
    ma l'evento che annunciavano resta). Uno stesso giorno con la stessa notizia conta una volta sola."""
    tutti, visti = [], set()
    for e in list(nuovi) + list(vecchi or []):
        if not isinstance(e, dict) or str(e.get("data") or "") < oggi.isoformat():
            continue
        chiave = (e.get("data"), e.get("link"))
        if chiave in visti:
            continue
        visti.add(chiave)
        tutti.append(e)
    return sorted(tutti, key=lambda e: e["data"])[:EVENTI_PER_TITOLO]


def leggi_risposta(testo, elenco=(), oggi=None):
    """Dalla risposta dell'AI al riassunto pulito e alle notizie importanti, o None se non va bene
    (vuoto, troppo strano, con consigli). "elenco" sono le notizie mandate, nello stesso ordine:
    le importanti si ricordano con il loro link (il numero cambia da un giro all'altro, il link no).
    "oggi" (una data) serve a scartare gli eventi già passati."""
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
    importanti, visti = [], set()
    for voce in dati.get("importanti") if isinstance(dati.get("importanti"), list) else []:
        if not isinstance(voce, dict):
            continue
        numero, tipo = voce.get("n"), str(voce.get("tipo") or "").strip().lower()
        # Solo numeri di notizie che esistono e tipi che conosciamo (l'AI a volte inventa)
        if isinstance(numero, int) and not isinstance(numero, bool) and 1 <= numero <= len(elenco) \
                and tipo in TIPI_IMPORTANTI and numero not in visti:
            visti.add(numero)
            importanti.append({"link": elenco[numero - 1]["link"], "tipo": tipo})
    # "valutate": le notizie che l'AI ha visto. Per quelle arrivate dopo, la pagina usa le parole chiave
    return {"riassunto": riassunto, "importanti": importanti, "valutate": [n["link"] for n in elenco],
            "eventi": leggi_eventi(dati.get("eventi"), elenco, oggi)}


def lavora(stato, titoli, notizie, adesso, chiedi=None, pausa=PAUSA):
    """Aggiorna i riassunti. "titoli" = {sigla: {"nome", "tipo"}} in ordine di importanza (prima i miei).
    "chiedi" è la funzione che parla con l'AI (le prove ne usano una finta); se manca, si usa Groq
    con la chiave GROQ_API_KEY, e senza chiave il cronista resta spento.
    Restituisce lo stato aggiornato, da salvare in data/riassunti.json."""
    stato = dict(stato or {})
    oggi = adesso[:10]
    giorno_oggi = date.fromisoformat(oggi)
    modello = "prova"
    if chiedi is None:
        chiave = (os.environ.get("GROQ_API_KEY") or "").strip()
        if not chiave:
            stato["attiva"] = False
            print("CRONISTA: manca il segreto GROQ_API_KEY, niente riassunti (tengo quelli di prima)")
            return stato
        # Quale modello: uno di quelli che Groq offre davvero oggi (cambiano spesso)
        try:
            modello = groq.scegli_modello(groq.modelli(chiave), (os.environ.get("GROQ_MODELLO") or "").strip())
        except Exception as motivo:
            stato.update({"attiva": True, "errore": str(motivo)})
            print(f"CRONISTA: non riesco a leggere i modelli di Groq ({motivo}): tengo i riassunti di prima")
            return stato
        if not modello:
            stato.update({"attiva": True, "errore": "nessun modello di testo disponibile su Groq"})
            print("CRONISTA: Groq non offre nessun modello di testo adatto: tengo i riassunti di prima")
            return stato
        print(f"CRONISTA: uso il modello {modello} di Groq")
        chiedi = lambda domanda: groq.chiedi(domanda, chiave, modello, massimo_token=700)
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
            # stesse notizie: va bene il riassunto di prima (togliendo gli eventi ormai passati)
            nuovi[ticker] = {**vecchio, "eventi": unisci_eventi([], vecchio.get("eventi"), giorno_oggi)}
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
            letto = leggi_risposta(chiedi(messaggi(info.get("nome") or ticker, info.get("tipo"), elenco)), elenco, giorno_oggi)
        except groq.AiNonDisponibile as motivo:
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
        letto["eventi"] = unisci_eventi(letto["eventi"], (vecchio or {}).get("eventi"), giorno_oggi)
        nuovi[ticker] = {**letto, "firma": impronta, "notizie": len(elenco), "fatto": adesso, "modello": modello}
        print(f"CRONISTA {ticker}: {letto['riassunto']} ({len(letto['importanti'])} notizie importanti, "
              f"{len(letto['eventi'])} eventi futuri)")
    stato.update({"attiva": True, "aggiornato": adesso, "modello": modello, "chiamate": chiamate,
                  "errore": errore, "titoli": nuovi})
    return stato
