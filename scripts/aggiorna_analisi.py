"""
aggiorna_analisi.py = il "direttore" della squadra di agenti.

Non lo esegui tu: lo fa GitHub DUE VOLTE AL GIORNO, verso le 13 e la sera dopo la chiusura
delle Borse (le istruzioni sono in .github/workflows/pubblica-sito.yml). I prezzi invece
continuano ad aggiornarsi ogni 30 minuti con aggiorna_prezzi.py: questo lavoro è più pesante.

Cosa fa, passo per passo:
  1. legge i titoli del portafoglio (data/titoli.json) e la watchlist (data/watchlist.json)
  2. per ogni azione chiede a Finnhub i conti dell'azienda e li passa all'analista fondamentale
     (serve il segreto FINNHUB_API_KEY; senza, i fondamentali restano vuoti)
  3. per ogni titolo scarica cinque anni di prezzi: gli ultimi due li passa all'analista tecnico,
     tutti finiscono nel file del grafico del titolo (data/grafici/<sigla>.json)
     Lo statistico confronta quanto si muove ogni titolo con il FTSE All-World (volatilità)
     e, una volta al mese, calcola la stagionalità su 10 anni di prezzi mensili;
     dividendi e split arrivano insieme ai prezzi
  4. il cacciatore controlla i suoi criteri e prepara la classifica delle occasioni;
     per i titoli in classifica scarica anche le notizie
  5. l'avvocato del diavolo cerca i campanelli d'allarme di ogni titolo
  6. se esiste il segreto ANTHROPIC_API_KEY, la versione con AI dell'avvocato scrive
     un'analisi pro e contro per pochi titoli al giorno (altrimenti resta spenta)
  7. (in un passo a parte, con --solo-profili) il biografo prepara il profilo dell'azienda e il
     confronto con i concorrenti: una volta a settimana per titolo, da Finnhub e Wikipedia
  7b. il simulatore delle crisi guarda cosa è successo ai titoli del portafoglio nel 2008, 2020 e 2022
  7c. la prova del cacciatore sul passato (backtest): i suoi criteri, mese per mese negli ultimi anni, sulle azioni
      della watchlist, con i prezzi dei file dei grafici (nessuna richiesta in più)
     (una richiesta a Yahoo per titolo, una volta sola: il passato non cambia)
  8. il cronista riassume in una riga le notizie della settimana di ogni titolo, con l'AI gratuita
     di Groq (serve il segreto GROQ_API_KEY): solo i titoli delle notizie, dati pubblici
  9. salva tutto in data/analisi.json (i numeri) e data/serie.json (le linee dei grafici),
     che la pagina legge e mostra

Se un titolo non risponde, tiene la scheda del giorno prima.
Nessun dato personale passa di qui: solo dati pubblici.

Opzioni:
  --se-vecchia    lavora solo se l'ultima analisi ha più di 30 ore (o non esiste)
  --se-vecchia=8  come sopra, ma con un'altra soglia in ore (lo usa il giro di riserva degli agenti)
  --solo-profili  fa lavorare solo il biografo (profili e concorrenti), sull'analisi già salvata
"""

import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
from datetime import datetime, timedelta, timezone

from aggiorna_mercato import INDIRIZZO_WIKIPEDIA, scarica_testo
from aggiorna_prezzi import CARTELLA_DATI, FILE_NOTIZIE, FILE_TITOLI, leggi_json, notizie_di, scrivi_json
from agenti import avvocato, avvocato_ai, backtest, cacciatore, fondamentale, mercato, notiziario, profilo, scenari, statistiche, tecnico
from agenti.finnhub import Finnhub, FonteNonDisponibile, TitoloNonCoperto
from agenti.yahoo import Yahoo

FILE_ANALISI = CARTELLA_DATI / "analisi.json"
FILE_WATCHLIST = CARTELLA_DATI / "watchlist.json"   # le grandi aziende che il cacciatore tiene d'occhio
FILE_AI = CARTELLA_DATI / "ai.json"          # le analisi scritte dall'AI e il contatore della spesa
FILE_SERIE = CARTELLA_DATI / "serie.json"     # le linee del grafico tecnico (prezzo e medie mobili)
FILE_MAPPA = CARTELLA_DATI / "mappa.json"     # la mappa del mercato: serve solo per i nomi dei concorrenti
FILE_RIASSUNTI = CARTELLA_DATI / "riassunti.json"   # i riassunti delle notizie scritti dall'AI (Groq)
# Un file per titolo con le candele giornaliere degli ultimi 5 anni, per il grafico della pagina.
# Uno per titolo (e non uno solo) perché la pagina scarica solo quello del titolo che apri.
CARTELLA_GRAFICI = CARTELLA_DATI / "grafici"
ANNI_GRAFICO = "5y"   # quanti anni di prezzi chiediamo a Yahoo
ORE_VALIDITA = 30   # dopo quante ore l'analisi è considerata "vecchia"
GIORNI_DATI_VALIDI = 7      # fondamentali più vecchi di così non entrano in classifica
NOTIZIE_PER_OCCASIONI = 12  # per quanti titoli della classifica scarichiamo le notizie
OCCASIONI_PER_AI = 5        # quante occasioni (oltre alle azioni del portafoglio) può analizzare l'AI
PAUSA_WIKIPEDIA = 2.0       # secondi tra una richiesta a Wikipedia e l'altra (lo chiede Wikipedia)
ATTESA_MASSIMA_WIKIPEDIA = 60   # se Wikipedia dice "rallenta", aspettiamo al massimo così tanti secondi
GIORNI_DESCRIZIONE = 90     # la descrizione di un'azienda cambia di rado: la richiediamo a Wikipedia ogni 3 mesi
FORMATO_ORA = "%Y-%m-%dT%H:%M:%SZ"


def ancora_fresca(analisi, ore=ORE_VALIDITA):
    """Vero se l'analisi salvata ha meno di "ore" ore: non serve rifarla."""
    try:
        fatta = datetime.strptime(analisi["aggiornato"], FORMATO_ORA).replace(tzinfo=timezone.utc)
    except (KeyError, TypeError, ValueError):
        return False
    # Se ora c'è la chiave dei fondamentali ma l'analisi salvata non ne contiene nessuno
    # (es. la chiave è appena stata creata), conviene rifarla subito
    if os.environ.get("FINNHUB_API_KEY") and not any(s.get("fondamentali") for s in (analisi.get("titoli") or {}).values()):
        return False
    # Se mancano i file dei grafici (es. la prima volta dopo averli introdotti), conviene rifarla subito
    if not any(CARTELLA_GRAFICI.glob("*.json")):
        return False
    return datetime.now(timezone.utc) - fatta < timedelta(hours=ore)


def nomi_cripto():
    """{sigla: nome} delle criptovalute che hanno una scheda (data/cripto.json), per notizie e riassunti."""
    return {sigla: s.get("nome") or sigla for sigla, s in (leggi_json(CARTELLA_DATI / "cripto.json", {}).get("schede") or {}).items()}


def sigle_cripto():
    """Le sigle delle criptovalute che hanno una scheda (data/cripto.json): "BTC-EUR", "ETH-EUR"..."""
    return list((leggi_json(CARTELLA_DATI / "cripto.json", {}).get("schede") or {}).keys())


def nome_file_grafico(ticker):
    """La sigla diventa il nome del file: "SAP.DE" → "SAP.DE.json". Caratteri strani → "_"
    (la pagina fa lo stesso calcolo in agenti/grafico.js)."""
    return re.sub(r"[^A-Za-z0-9.\-]", "_", ticker) + ".json"


def elenco_titoli():
    """Tutti i titoli da analizzare: quelli del portafoglio e quelli della watchlist.
    "usa" è la sigla americana dell'azienda, da usare per i fondamentali (Finnhub gratis copre
    solo le aziende quotate negli Stati Uniti): per Airbus è EADSY, per SAP è SAP."""
    elenco = []
    for t in leggi_json(FILE_TITOLI, []):
        elenco.append({"ticker": t["ticker"], "nome": t["nome"], "tipo": t["tipo"], "gruppo": "portafoglio",
                       "usa": t.get("usa") or "", "notizie": t.get("notizie"),
                       "notizie_en": t.get("notizie_en"), "descrizione": t.get("descrizione")})
    # La watchlist: saltiamo i doppioni e i titoli che sono già nel portafoglio
    gia_visti = {v["ticker"] for v in elenco}
    sigle_usa_mie = {v["usa"] for v in elenco if v["usa"]}
    for t in leggi_json(FILE_WATCHLIST, []):
        if not t.get("ticker") or t["ticker"] in gia_visti or t.get("usa") in sigle_usa_mie:
            continue
        gia_visti.add(t["ticker"])
        elenco.append({"ticker": t["ticker"], "nome": t.get("nome") or t["ticker"], "tipo": "Azione",
                       "gruppo": "watchlist", "area": t.get("area") or "", "usa": t.get("usa") or "",
                       "notizie": t.get("notizie"), "notizie_en": t.get("notizie_en"),
                       "descrizione": t.get("descrizione")})
    return elenco


def dati_recenti(scheda, oggi):
    """Vero se i fondamentali della scheda sono abbastanza recenti da fidarsi."""
    fatta = (scheda.get("fondamentali") or {}).get("aggiornato")
    if not fatta:
        return False
    limite = (datetime.strptime(oggi, "%Y-%m-%d") - timedelta(days=GIORNI_DATI_VALIDI)).strftime("%Y-%m-%d")
    return fatta >= limite


def notizie_occasioni(elenco, da_seguire, cripto=None):
    """Scarica le notizie dei titoli in classifica (e delle criptovalute della tabella: cripto = {sigla: nome})
    e le aggiunge a data/notizie.json. Toglie quelle dei titoli che non sono più in portafoglio, in classifica
    o tra le criptovalute."""
    cripto = cripto or {}
    dati = leggi_json(FILE_NOTIZIE, {})
    notizie, servizi = dict(dati.get("notizie", {})), dict(dati.get("servizi", {}))
    voci = {v["ticker"]: v for v in elenco}
    restano = {t for t, v in voci.items() if v["gruppo"] == "portafoglio"} | set(da_seguire) | set(cripto)
    for ticker in list(notizie):
        if ticker not in restano:
            notizie.pop(ticker)
            servizi.pop(ticker, None)
    for ticker in da_seguire:
        voce = voci[ticker]
        # Tra virgolette, così Google cerca il nome esatto dell'azienda
        ricerca = {"nome": voce["nome"], "notizie": voce.get("notizie") or f'"{voce["nome"]}"',
                   "notizie_en": voce.get("notizie_en") or voce["nome"]}
        nome, trovate = notizie_di(ricerca)
        if nome:
            notizie[ticker], servizi[ticker] = trovate, nome
        print(f"NOTIZIE {ticker}: {len(trovate)} da {nome or 'nessun servizio'}")
    # Le criptovalute: "Solana criptovaluta", così Google non trova altro con lo stesso nome
    for sigla, nome_cripto in cripto.items():
        ricerca = {"nome": nome_cripto, "notizie": f'"{nome_cripto}" criptovaluta', "notizie_en": f"{nome_cripto} crypto"}
        nome, trovate = notizie_di(ricerca)
        if nome:
            notizie[sigla], servizi[sigla] = trovate, nome
        print(f"NOTIZIE {sigla}: {len(trovate)} da {nome or 'nessun servizio'}")
    dati.update({"notizie": notizie, "servizi": servizi})
    dati.setdefault("aggiornato", datetime.now(timezone.utc).strftime(FORMATO_ORA))
    scrivi_json(FILE_NOTIZIE, dati)


def chiedi_a_wikipedia(indirizzo):
    """Una richiesta a Wikipedia. Se risponde "troppe richieste" (errore 429) aspettiamo quanto chiede
    (l'intestazione Retry-After, al massimo un minuto) e riproviamo una volta sola."""
    for tentativo in range(2):
        try:
            return json.loads(scarica_testo(indirizzo))
        except urllib.error.HTTPError as errore:
            if errore.code != 429 or tentativo == 1:
                raise
            attesa = errore.headers.get("Retry-After") if errore.headers else None
            attesa = min(int(attesa), ATTESA_MASSIMA_WIKIPEDIA) if attesa and attesa.isdigit() else 30
            print(f"Wikipedia chiede di rallentare: aspetto {attesa} secondi e riprovo")
            time.sleep(attesa)


PAROLE_WIKI_AZIENDE = (("it", "azienda", "Wikipedia"), ("en", "company", "Wikipedia in inglese"))


def cerca_su_wikipedia(nome, stato, parole=PAROLE_WIKI_AZIENDE):
    """Due o tre frasi su cosa fa l'azienda: prima da Wikipedia in italiano, poi da quella in inglese.
    Aggiungiamo "azienda" (o "company") alla ricerca, così Wikipedia non propone altro con lo stesso nome
    (per le criptovalute aggiorna_cripto.py passa altre parole: "criptovaluta", "cryptocurrency").
    Restituisce (testo, fonte, link) e segna in "stato" se qualcosa è andato storto. Wikipedia chiede
    di non fare richieste troppo ravvicinate: aspettiamo un po' tra l'una e l'altra; se dice "troppe
    richieste" aspettiamo e riproviamo, e solo se insiste non la disturbiamo più per questo giro."""
    for lingua, parola, fonte in parole:
        if stato.get("wiki_chiusa"):
            stato["errore"] = True
            break
        parametri = urllib.parse.urlencode({
            "action": "query", "generator": "search", "gsrsearch": f"{nome} {parola}", "gsrlimit": 1,
            "prop": "extracts", "exintro": 1, "explaintext": 1, "exsentences": 3,
            "format": "json", "formatversion": 2})
        time.sleep(PAUSA_WIKIPEDIA)
        try:
            trovata = profilo.descrizione_wiki(chiedi_a_wikipedia(INDIRIZZO_WIKIPEDIA.format(lingua=lingua, parametri=parametri)), nome)
        except Exception as errore:
            print(f"ERRORE Wikipedia ({lingua}) per {nome}: {errore}")
            stato["errore"] = True
            if "429" in str(errore):
                stato["wiki_chiusa"] = True
            continue
        if trovata:
            return trovata["testo"], fonte, f"https://{lingua}.wikipedia.org/wiki/" + urllib.parse.quote(trovata["pagina"].replace(" ", "_"))
    return None, None, None


def aggiorna_profili(finnhub, elenco, schede, oggi, errori):
    """Il biografo: rinnova il profilo delle aziende che non lo hanno o lo hanno da più di una settimana,
    tutte nello stesso giro (prima i titoli del portafoglio, poi la watchlist). Lavora in un passo a parte
    del workflow (aggiorna_analisi.py --solo-profili), così non rallenta gli altri agenti.
    Da Finnhub: profilo e concorrenti ogni settimana. Da Wikipedia: la descrizione ogni 3 mesi.
    Se una fonte non risponde, resta il profilo di prima."""
    da_fare = [v for v in elenco if profilo.da_aggiornare(schede[v["ticker"]].get("profilo"), oggi)]
    da_fare.sort(key=lambda v: v["gruppo"] != "portafoglio")
    stato_wiki = {}
    # Per i concorrenti: i nomi e i numeri delle aziende che conosciamo già (watchlist e mappa del mercato),
    # così chiediamo a Finnhub solo quelli che mancano
    conosciute = {}
    for t in (leggi_json(FILE_MAPPA, {}).get("titoli") or {}).values():
        if t.get("usa") and t.get("nome"):
            conosciute[t["usa"]] = {"nome": t["nome"]}
    for v in elenco:
        if v["usa"]:
            f = schede[v["ticker"]].get("fondamentali")
            conosciute[v["usa"]] = {"nome": v["nome"], "ticker": v["ticker"],
                                    "numeri": profilo.numeri_da_scheda(f) if f and dati_recenti(schede[v["ticker"]], oggi) else None}
    for voce in da_fare:
        ticker, scheda = voce["ticker"], schede[voce["ticker"]]
        grezzo = {}
        stato_wiki["errore"] = False
        if finnhub and voce["usa"] and voce["tipo"] == "Azione":
            try:
                grezzo = finnhub.profilo(voce["usa"])
            except (FonteNonDisponibile, TitoloNonCoperto) as errore:
                print(f"SENZA profilo Finnhub {ticker}: {errore}")
            except Exception as errore:
                errori.append(f"profilo {ticker}: {errore}")
                print(f"ERRORE profilo {ticker}: {errore}")
        # La descrizione: quella scritta a mano (ETF); quella di Wikipedia se ha meno di 3 mesi; altrimenti la chiediamo
        vecchio = scheda.get("profilo") or {}
        descrizione_del = None
        if voce.get("descrizione"):
            testo, fonte, pagina = voce["descrizione"], "data/titoli.json", None
        elif vecchio.get("descrizione") and vecchio.get("fonteDescrizione", "").startswith("Wikipedia") \
                and not profilo.da_aggiornare({"aggiornato": vecchio.get("descrizioneDel")}, oggi, GIORNI_DESCRIZIONE):
            testo, fonte, pagina = vecchio["descrizione"], vecchio["fonteDescrizione"], vecchio.get("linkDescrizione")
            descrizione_del = vecchio["descrizioneDel"]
        elif voce["tipo"] == "Azione":
            testo, fonte, pagina = cerca_su_wikipedia(voce["nome"], stato_wiki)
        else:
            testo = fonte = pagina = None
        if not grezzo and not testo and vecchio:
            print(f"PROFILO {ticker}: nessuna fonte ha risposto, tengo quello di prima")
            continue
        nuovo = profilo.scheda_profilo(grezzo, testo, fonte, oggi, pagina, descrizione_del)
        # Se oggi una fonte non ha risposto ma la volta scorsa sì, teniamo i suoi dati di prima
        if not testo:
            for campo in ("descrizione", "fonteDescrizione", "linkDescrizione", "descrizioneDel"):
                nuovo[campo] = vecchio.get(campo)
            # Wikipedia non ha risposto (non è che non conosce l'azienda): riproviamo al prossimo giro
            if stato_wiki["errore"] and not nuovo["descrizione"]:
                nuovo["aggiornato"] = None
        if not grezzo:
            for campo in ("industria", "settore", "paese", "borsa", "quotataDal", "sito", "capitalizzazione", "logo"):
                nuovo[campo] = nuovo[campo] or vecchio.get(campo)
        scheda["profilo"] = nuovo
        if finnhub and voce["usa"] and voce["tipo"] == "Azione":
            try:
                scheda["concorrenti"] = cerca_concorrenti(finnhub, voce["usa"], conosciute, oggi)
            except (FonteNonDisponibile, TitoloNonCoperto) as errore:
                print(f"SENZA concorrenti {ticker}: {errore}")
            except Exception as errore:
                errori.append(f"concorrenti {ticker}: {errore}")
                print(f"ERRORE concorrenti {ticker}: {errore} (tengo quelli di prima, se ci sono)")
        print(f"PROFILO {ticker}: {'descrizione da ' + fonte if testo else 'senza descrizione'}"
              f"{', profilo Finnhub' if grezzo else ''}, {len((scheda.get('concorrenti') or {}).get('elenco') or [])} concorrenti")


def cerca_concorrenti(finnhub, sigla, conosciute, oggi):
    """I concorrenti di un'azienda con i loro numeri. Per quelli che seguiamo già usiamo la scheda dei
    fondamentali; per gli altri una richiesta a Finnhub (e la ricordiamo per il resto del giro)."""
    elenco = []
    for altra in profilo.scegli_concorrenti(finnhub.concorrenti(sigla), sigla):
        nota = conosciute.setdefault(altra, {})
        if nota.get("numeri") is None:
            try:
                nota["numeri"] = profilo.numeri_concorrente(finnhub.numeri(altra))
            except TitoloNonCoperto:
                nota["numeri"] = profilo.numeri_concorrente({})    # una riga senza numeri: la pagina scrive "–"
        elenco.append({"sigla": altra, "nome": nota.get("nome"), "ticker": nota.get("ticker"), **nota["numeri"]})
    return {"elenco": elenco, "fonte": "Finnhub", "aggiornato": oggi}


def leggi_grafico(ticker):
    """Giorni e chiusure dal file del grafico di un titolo (quello appena scritto), o None."""
    try:
        storia = json.loads((CARTELLA_GRAFICI / nome_file_grafico(ticker)).read_text(encoding="utf-8"))
        return storia["giorni"], storia["chiusura"]
    except (OSError, ValueError, KeyError):
        return None


def calcola_volatilita(yahoo, schede, errori):
    """Lo statistico: la volatilità di ogni titolo nell'ultimo anno, confrontata con il FTSE All-World.
    I prezzi ci sono già (i file dei grafici): serve al massimo una richiesta, per l'ETF del FTSE All-World
    se non è tra i titoli seguiti."""
    indice = leggi_grafico(statistiche.INDICE_MONDO)
    if indice is None:
        try:
            indice = tecnico.chiusure(yahoo.grafico(statistiche.INDICE_MONDO, "2y"))
        except Exception as errore:
            errori.append(f"volatilità: prezzi del {statistiche.NOME_INDICE_MONDO} non disponibili ({errore})")
            print(f"ERRORE volatilità: {errore} (tengo quella di prima)")
            return
    for ticker, scheda in schede.items():
        prezzi = leggi_grafico(ticker)
        if prezzi is None:
            continue
        risultato = statistiche.volatilita(*prezzi, *indice)
        if risultato:
            risultato["eIndice"] = ticker == statistiche.INDICE_MONDO   # l'ETF del FTSE All-World è il metro stesso
            scheda["volatilita"] = risultato
    print(f"STATISTICO: volatilità di {sum(1 for s in schede.values() if s.get('volatilita'))} titoli.")


def aggiorna_stagionalita(yahoo, schede, oggi, errori):
    """Lo statistico: come è andato in media ogni mese negli ultimi 10 anni. Cambia solo quando finisce
    un mese, quindi la rifacciamo una volta al mese per titolo (una richiesta a Yahoo: un prezzo al mese per 10 anni)."""
    fatti = 0
    for ticker, scheda in schede.items():
        if (scheda.get("stagionalita") or {}).get("calcolata") == oggi[:7]:
            continue
        try:
            grafico = yahoo.grafico(ticker, "10y", "1mo")
            # Gli split di 10 anni (quelli giornalieri arrivano solo fino a 5 anni fa)
            scheda["split"] = statistiche.unisci_split(scheda.get("split"), statistiche.eventi(grafico)[1])
            risultato = statistiche.stagionalita(statistiche.chiusure_mensili(grafico), oggi)
            if risultato:
                scheda["stagionalita"] = risultato
                fatti += 1
        except Exception as errore:
            errori.append(f"stagionalità {ticker}: {errore}")
            print(f"ERRORE stagionalità {ticker}: {errore} (tengo quella di prima, se c'è)")
    print(f"STATISTICO: stagionalità rifatta per {fatti} titoli.")


def aggiorna_crisi(yahoo, vecchie, schede, errori):
    """Il simulatore delle crisi (pagina Strumenti): di quanto sono scesi l'indice mondiale e i titoli del portafoglio
    nelle tre crisi del passato. I prezzi del passato non cambiano: l'indice si scarica una volta sola, ogni titolo
    del portafoglio una volta sola (quando arriva). Le stime (titoli non ancora quotati) si rifanno a ogni giro,
    perché usano il beta di oggi. Restituisce l'elenco delle crisi con la caduta dell'indice (o quello di prima)."""
    crisi = vecchie if vecchie and vecchie.get("versione") == scenari.VERSIONE else None
    if crisi is None:
        try:
            indice = scenari.chiusure_indice(yahoo.tra_date(scenari.INDICE_MONDO_USD, scenari.INIZIO_STORIA, scenari.FINE_STORIA))
            cambio = scenari.chiusure_indice(yahoo.tra_date(scenari.CAMBIO_EURO_DOLLARO, scenari.INIZIO_STORIA, scenari.FINE_STORIA))
            crisi = {"versione": scenari.VERSIONE, "indice": scenari.NOME_INDICE, "elenco": scenari.cadute_indice(*indice, *cambio)}
        except Exception as errore:
            errori.append(f"crisi del passato: indice mondiale non disponibile ({errore})")
            print(f"ERRORE crisi: {errore} (riprovo al prossimo giro)")
            return vecchie
    fatti = 0
    for ticker, scheda in schede.items():
        if scheda.get("gruppo") != "portafoglio":
            scheda.pop("crisi", None)
            continue
        vecchia = scheda.get("crisi") or {}
        reali = vecchia.get("reali") if vecchia.get("versione") == scenari.VERSIONE else None
        if reali is None:
            try:
                reali = scenari.crisi_titolo(*tecnico.chiusure(yahoo.tra_date(ticker, scenari.INIZIO_STORIA, scenari.FINE_STORIA)))
                fatti += 1
            except Exception as errore:
                # Yahoo non ha risposto (o il titolo è quotato da poco e non ha prezzi in quegli anni):
                # per oggi usiamo la stima, e al prossimo giro riproviamo ("reali" resta vuoto)
                print(f"Crisi {ticker}: prezzi del passato non disponibili ({errore}), per oggi uso la stima")
        beta = (scheda.get("volatilita") or {}).get("beta")
        if (scheda.get("volatilita") or {}).get("eIndice"):
            beta = 1.0      # l'ETF del FTSE All-World è il metro stesso
        scheda["crisi"] = {"versione": scenari.VERSIONE, "reali": reali, "voci": scenari.voci_titolo(reali or {}, beta, crisi["elenco"])}
    print(f"SIMULATORE: crisi del passato per {sum(1 for s in schede.values() if s.get('crisi'))} titoli ({fatti} scaricati ora).")
    return crisi


def prova_cacciatore_sul_passato(schede, oggi):
    """La prova del cacciatore sul passato (pagina Strumenti): usa i file dei grafici appena scritti (5 anni di
    prezzi delle azioni della watchlist e del FTSE All-World) e la storia dei conti di Finnhub, se c'è."""
    prezzi, storie = {}, {}
    for ticker, scheda in schede.items():
        if scheda.get("gruppo") != "watchlist" or scheda.get("tipo") != "Azione":
            continue
        grafico = leggi_grafico(ticker)
        if grafico:
            prezzi[ticker] = grafico
        storia = (scheda.get("fondamentali") or {}).get("storiaConti")
        if storia:
            storie[ticker] = storia
    risultato = backtest.prova(prezzi, leggi_grafico(statistiche.INDICE_MONDO), storie, cacciatore.CRITERI["caloMinimo"], oggi)
    if risultato:
        calo = next(g for g in risultato["gruppi"] if g["chiave"] == "calo")
        print(f"BACKTEST: {risultato['azioni']} azioni, {calo['segnali']} segnali dal {risultato['da']}, "
              f"{risultato['conConti']} con i conti del passato.")
    return risultato


def analizza_titolo(yahoo, finnhub, voce, scheda, serie, oggi):
    """Fa lavorare gli agenti su un titolo: aggiorna la sua scheda e la sua serie per il grafico.
    Restituisce gli errori incontrati."""
    errori = []
    ticker = voce["ticker"]

    # --- Analista fondamentale (solo azioni: un ETF contiene migliaia di aziende) ---
    if voce["tipo"] == "Azione":
        scheda["usa"] = voce["usa"]
        try:
            if not finnhub:
                raise FonteNonDisponibile("Manca il segreto FINNHUB_API_KEY: i fondamentali non vengono scaricati")
            if not voce["usa"]:
                raise TitoloNonCoperto(f"{voce['nome']} non ha una sigla americana: niente fondamentali")
            # Il settore non cambia: se lo conosciamo già, risparmiamo una richiesta
            vecchio = scheda.get("fondamentali") or {}
            nuova = fondamentale.analizza(finnhub.grezzi(voce["usa"], oggi, con_profilo=not vecchio.get("settore")), oggi,
                                          quotazione_estera=voce.get("area") != "USA")
            if not fondamentale.ha_dati(nuova):
                raise TitoloNonCoperto(f"Finnhub ha dati troppo scarsi per {voce['usa']}")
            if not nuova["settore"] and vecchio.get("settore"):
                for campo in ("settore", "paese", "valuta", "finanziario"):
                    nuova[campo] = vecchio.get(campo)
            nuova["aggiornato"] = oggi
            scheda["fondamentali"] = nuova
            print(f"OK   fondamentali {ticker} ({voce['usa']}): P/E {nuova['pe']}, "
                  f"{nuova['analistiPositivi']} analisti positivi su {nuova['analisti']}")
        except FonteNonDisponibile as errore:
            errori.append(str(errore))          # vale per tutti i titoli: il direttore lo conta una volta sola
        except TitoloNonCoperto as errore:
            scheda.pop("fondamentali", None)    # meglio nessun dato che un dato vecchio di un'altra fonte
            errori.append(str(errore))
            print(f"SENZA fondamentali {ticker}: {errore}")
        except Exception as errore:
            errori.append(f"fondamentali {ticker}: {errore}")
            print(f"ERRORE fondamentali {ticker}: {errore} (tengo quelli di prima, se ci sono)")

    # --- Analista tecnico (azioni ed ETF): servono due anni di prezzi per la media a 200 giorni ---
    # Chiediamo a Yahoo 5 anni (una richiesta sola, come prima): tutti servono al grafico della pagina,
    # gli ultimi 2 all'analisi tecnica (che così dà gli stessi numeri di sempre).
    try:
        grafico = yahoo.grafico(ticker, ANNI_GRAFICO)
        storia = tecnico.storia(grafico)
        if storia:
            CARTELLA_GRAFICI.mkdir(exist_ok=True)
            (CARTELLA_GRAFICI / nome_file_grafico(ticker)).write_text(
                json.dumps(storia, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        giorni, valori = tecnico.ultimi_anni(*tecnico.chiusure(grafico))
        nuova, linee = tecnico.analizza(giorni, valori, grafico["meta"].get("currency") or "")
        if nuova is None:
            raise ValueError("storia dei prezzi troppo breve")
        scheda["tecnica"] = nuova
        linee["candele"] = tecnico.candele(grafico, linee["giorni"])     # per il grafico a candele
        # Lo statistico: dividendi e split arrivano nella stessa risposta dei prezzi (5 anni)
        storia_dividendi, split = statistiche.eventi(grafico)
        scheda["dividendi"] = statistiche.dividendi(storia_dividendi, oggi, nuova["valuta"], nuova["prezzo"])
        scheda["split"] = statistiche.unisci_split(scheda.get("split"), split)
        serie[ticker] = linee
        print(f"OK   tecnica {ticker}: RSI {nuova['rsi']}, {nuova['dalMassimo'] * 100:.0f}% dal massimo")
    except Exception as errore:
        errori.append(f"tecnica {ticker}: {errore}")
        print(f"ERRORE tecnica {ticker}: {errore} (tengo quella di prima, se c'è)")
    return errori


def solo_profili():
    """Il biografo da solo (aggiorna_analisi.py --solo-profili): rinnova profili e concorrenti di tutti i titoli
    che ne hanno bisogno, nell'analisi appena salvata dagli altri agenti. È un passo a parte del workflow,
    con il suo tempo massimo: la prima volta (o una volta a settimana) può durare un quarto d'ora."""
    dati = leggi_json(FILE_ANALISI, {})
    schede = dati.get("titoli") or {}
    if not schede:
        print("Nessuna analisi salvata: il biografo lavora dopo il primo giro degli agenti.")
        return
    oggi = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    chiave = (os.environ.get("FINNHUB_API_KEY") or "").strip()
    elenco = [v for v in elenco_titoli() if v["ticker"] in schede]
    errori = []
    aggiorna_profili(Finnhub(chiave) if chiave else None, elenco, schede, oggi, errori)
    dati["errori"] = (dati.get("errori") or []) + [e for e in errori if e not in (dati.get("errori") or [])]
    FILE_ANALISI.write_text(json.dumps(dati, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    con_profilo = sum(1 for s in schede.values() if s.get("profilo"))
    con_concorrenti = sum(1 for s in schede.values() if (s.get("concorrenti") or {}).get("elenco"))
    print(f"BIOGRAFO: {con_profilo} profili e {con_concorrenti} tabelle di concorrenti su {len(schede)} titoli.")


def soglia_se_vecchia(argomenti):
    """Dall'opzione --se-vecchia, dopo quante ore l'analisi va rifatta (None = rifalla sempre).

    "--se-vecchia" da solo vale ORE_VALIDITA (30 ore); "--se-vecchia=8" vale 8 ore.
    Un numero sbagliato vale come "--se-vecchia" da solo, così il giro non si rompe per un errore di battitura.
    """
    for argomento in argomenti:
        if argomento == "--se-vecchia":
            return ORE_VALIDITA
        if argomento.startswith("--se-vecchia="):
            try:
                ore = float(argomento.split("=", 1)[1])
            except ValueError:
                return ORE_VALIDITA
            return ore if ore > 0 else ORE_VALIDITA
    return None


def main():
    if "--solo-profili" in sys.argv:
        solo_profili()
        return
    vecchia = leggi_json(FILE_ANALISI, {})
    ore = soglia_se_vecchia(sys.argv)
    if ore is not None and ancora_fresca(vecchia, ore):
        print(f"Analisi ancora fresca (del {vecchia['aggiornato']}): gli agenti oggi hanno già lavorato.")
        return

    adesso = datetime.now(timezone.utc)
    oggi = adesso.strftime("%Y-%m-%d")
    yahoo = Yahoo()
    chiave = (os.environ.get("FINNHUB_API_KEY") or "").strip()
    finnhub = Finnhub(chiave) if chiave else None
    schede, errori = {}, []
    vecchie_serie = leggi_json(FILE_SERIE, {})
    serie = {}

    elenco = elenco_titoli()
    for voce in elenco:
        # Partiamo dalla scheda vecchia: se oggi un dato non arriva, resta quello di prima
        scheda = dict((vecchia.get("titoli") or {}).get(voce["ticker"], {}))
        scheda.update({"nome": voce["nome"], "tipo": voce["tipo"], "gruppo": voce["gruppo"], "area": voce.get("area", "")})
        if voce["ticker"] in vecchie_serie:
            serie[voce["ticker"]] = vecchie_serie[voce["ticker"]]
        for errore in analizza_titolo(yahoo, finnhub, voce, scheda, serie, oggi):
            if errore not in errori:        # lo stesso errore (es. "fonte chiusa") si segna una volta sola
                errori.append(errore)
                if "FINNHUB_API_KEY" in errore or "ha rifiutato" in errore:
                    print(f"ERRORE fondamentali: {errore}. Per questo giro tengo quelli di prima, se ci sono.")
        # Il settore in italiano, in uno degli 11 grandi settori (serve al filtro della pagina Occasioni)
        industria = (scheda.get("fondamentali") or {}).get("settore")
        if industria:
            scheda["settore"] = mercato.settore_italiano(industria)
        schede[voce["ticker"]] = scheda

    # --- Lo statistico: quanto si muove ogni titolo rispetto al FTSE All-World ---
    try:
        calcola_volatilita(yahoo, schede, errori)
    except Exception as errore:
        errori.append(f"volatilità: {errore}")
        print(f"ERRORE volatilità: {errore}")
    try:
        aggiorna_stagionalita(yahoo, schede, oggi, errori)
    except Exception as errore:
        errori.append(f"stagionalità: {errore}")
        print(f"ERRORE stagionalità: {errore}")

    # --- Il simulatore delle crisi (pagina Strumenti): 2008, 2020 e 2022 sui titoli del portafoglio ---
    try:
        crisi = aggiorna_crisi(yahoo, vecchia.get("crisi"), schede, errori)
    except Exception as errore:
        crisi = vecchia.get("crisi")
        errori.append(f"crisi del passato: {errore}")
        print(f"ERRORE crisi: {errore}")

    # --- Cacciatore: controlla i criteri su ogni azione con dati recenti ---
    for scheda in schede.values():
        scheda.pop("cacciatore", None)
        if scheda["tipo"] != "Azione":
            continue
        # Se i fondamentali mancano o sono vecchi, il cacciatore controlla solo ciò che può (il calo
        # dai massimi, che viene dall'analisi tecnica): gli altri criteri restano "dato mancante"
        conti = scheda["fondamentali"] if dati_recenti(scheda, oggi) else None
        if conti or scheda.get("tecnica"):
            scheda["cacciatore"] = cacciatore.valuta(conti, scheda.get("tecnica"))
    in_classifica, quasi = cacciatore.classifica(schede)
    print(f"CACCIATORE: {len(in_classifica)} in classifica, {len(quasi)} ci vanno vicino.")
    # --- La prova del cacciatore sul passato (pagina Strumenti). Se non riesce, resta quella di prima ---
    try:
        prova_passato = prova_cacciatore_sul_passato(schede, oggi) or vecchia.get("backtest")
    except Exception as errore:
        prova_passato = vecchia.get("backtest")
        errori.append(f"prova del cacciatore sul passato: {errore}")
        print(f"ERRORE backtest: {errore}")
    try:
        notizie_occasioni(elenco, (in_classifica + quasi)[:NOTIZIE_PER_OCCASIONI], nomi_cripto())
    except Exception as errore:
        errori.append(f"notizie delle occasioni: {errore}")
        print(f"ERRORE notizie delle occasioni: {errore}")

    # --- Avvocato del diavolo: i campanelli d'allarme di ogni titolo ---
    notizie = leggi_json(FILE_NOTIZIE, {}).get("notizie", {})
    for ticker, scheda in schede.items():
        scheda["campanelli"] = avvocato.controlla(scheda, notizie.get(ticker), oggi)
    print(f"AVVOCATO: {sum(len(s['campanelli']) for s in schede.values())} campanelli d'allarme in tutto.")

    # --- Avvocato con AI: lavora solo se esiste il segreto ANTHROPIC_API_KEY ---
    try:
        azioni_mie = [t for t, s in schede.items() if s["gruppo"] == "portafoglio" and s["tipo"] == "Azione"]
        candidati = azioni_mie + in_classifica[:OCCASIONI_PER_AI]
        scrivi_json(FILE_AI, avvocato_ai.lavora(leggi_json(FILE_AI, {}), candidati, schede, notizie, oggi))
    except Exception as errore:
        errori.append(f"analisi con AI: {errore}")
        print(f"ERRORE analisi con AI: {errore}")

    # --- Il cronista: una riga sulle notizie della settimana (AI gratuita di Groq; se non risponde, niente si rompe) ---
    try:
        # Prima i titoli del portafoglio, poi le occasioni: se il limite gratuito finisce, restano fuori le ultime
        con_notizie = sorted((t for t in notizie if t in schede), key=lambda t: schede[t]["gruppo"] != "portafoglio")
        da_riassumere = {t: {"nome": schede[t]["nome"], "tipo": schede[t]["tipo"]} for t in con_notizie}
        # Le criptovalute per ultime: se il limite gratuito di Groq finisce, restano senza riassunto loro, non i tuoi titoli
        for sigla, nome_cripto in nomi_cripto().items():
            if sigla in notizie:
                da_riassumere[sigla] = {"nome": nome_cripto, "tipo": "Criptovaluta"}
        scrivi_json(FILE_RIASSUNTI, notiziario.lavora(leggi_json(FILE_RIASSUNTI, {}), da_riassumere, notizie,
                                                       adesso.strftime(FORMATO_ORA)))
    except Exception as errore:
        errori.append(f"riassunti delle notizie: {errore}")
        print(f"ERRORE riassunti delle notizie: {errore}")

    # Il biografo (profili e concorrenti) lavora dopo, in un passo a parte: vedi solo_profili()

    risultato = {
        "aggiornato": adesso.strftime(FORMATO_ORA),
        "fonte": "Finnhub (fondamentali), Yahoo Finance (prezzi)",
        "errori": errori,       # la pagina li mostra, così sai se una fonte non ha funzionato
        "criteri": cacciatore.CRITERI,
        "classifica": in_classifica,
        "quasi": quasi,
        "titoli": schede,
        "crisi": crisi,         # le tre crisi del passato, con la caduta dell'indice mondiale (pagina Strumenti)
        "backtest": prova_passato,  # la prova del cacciatore sugli ultimi anni (pagina Strumenti)
    }
    # Senza rientri e spazi: questi file contengono migliaia di numeri, così pesano molto meno
    compatto = lambda dati: json.dumps(dati, ensure_ascii=False, separators=(",", ":")) + "\n"
    FILE_ANALISI.write_text(compatto(risultato), encoding="utf-8")
    FILE_SERIE.write_text(compatto(serie), encoding="utf-8")
    # I file dei grafici di titoli tolti da watchlist e portafoglio non servono più
    # (quelli delle criptovalute della tabella li prepara aggiorna_cripto.py: restano)
    da_tenere = {nome_file_grafico(v["ticker"]) for v in elenco} | {nome_file_grafico(s) for s in sigle_cripto()}
    for file in CARTELLA_GRAFICI.glob("*.json"):
        if file.name not in da_tenere:
            file.unlink()
    print(f"Analisi salvata: {len(schede)} titoli, {len(errori)} errori.")
    if errori:
        # "::warning::" fa comparire un avviso giallo nella pagina di GitHub Actions
        print(f"::warning::Agenti: {len(errori)} dati non scaricati. Primo errore: {errori[0]}")


if __name__ == "__main__":
    main()
