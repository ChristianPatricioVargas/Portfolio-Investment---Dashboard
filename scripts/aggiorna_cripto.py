"""
aggiorna_cripto.py = il "direttore" della sezione CRIPTO della pagina Demo.

Non lo esegui tu: lo fa GitHub (le istruzioni sono in .github/workflows/pubblica-sito.yml).
Le criptovalute si scambiano anche di notte e nel fine settimana, quindi gira PIÙ SPESSO delle azioni:
in ogni giro dei prezzi e in più ai minuti 22 e 52 di ogni ora, tutti i giorni.

A ogni giro:
  - chiede a CoinGecko (gratuito) i prezzi in euro delle criptovalute più grandi e la "dominanza" di Bitcoin
    (la sua parte del valore di tutte le criptovalute): la storia della dominanza la raccogliamo noi, un giorno dopo l'altro
    (con la chiave gratuita "demo" nel segreto COINGECKO_API_KEY, se c'è; senza, l'accesso pubblico);
  - chiede a Yahoo Finance le candele di 15 minuti di Bitcoin ed Ethereum (ultimi 5 giorni)
    e fa lavorare la strategia INTRADAY sulle candele chiuse dopo l'ultima già guardata;
  - annota il valore delle due strategie (un punto al giorno).

Una volta al giorno (al primo giro dopo la mezzanotte UTC):
  - le candele giornaliere degli ultimi 5 anni: la strategia a PIÙ GIORNI guarda il giorno appena finito;
  - le "prove sul passato" delle due strategie (60 giorni per l'intraday, 2 anni per l'altra);
  - la correlazione tra Bitcoin e il Nasdaq 100 negli ultimi 90 giorni di Borsa;
  - la classifica dei backtest: regole semplici provate sugli ultimi 2 anni di Bitcoin, contro "tenere Bitcoin";
  - la SCHEDA di ogni criptovaluta della tabella (pagina Mercato): le candele giornaliere di 5 anni in euro
    (data/grafici/<sigla>-EUR.json, come per le azioni), l'analisi tecnica fatta dallo stesso agente delle azioni,
    e "Le informazioni" di CoinGecko con la descrizione di Wikipedia (due schede per giro, una volta a settimana).

Cosa scrive: data/cripto.json (solo dati pubblici e soldi finti: niente di personale).
Se una fonte non risponde restano i dati del giro prima.
"""

import json
import os
import sys
import time
import urllib.request
from datetime import datetime, timezone

from aggiorna_analisi import CARTELLA_GRAFICI, cerca_su_wikipedia, nome_file_grafico
from aggiorna_prezzi import CARTELLA_DATI, leggi_json
from agenti import cripto, tecnico
from agenti.yahoo import Yahoo

FILE_CRIPTO = CARTELLA_DATI / "cripto.json"
INDIRIZZO_COINGECKO = "https://api.coingecko.com/api/v3/"
GLOBALE_COINGECKO = "global"     # i numeri di tutto il mercato delle criptovalute (dominanza di Bitcoin)
MERCATI_COINGECKO = ("coins/markets?vs_currency=eur&order=market_cap_desc&per_page=25&page=1"
                     "&price_change_percentage=24h,7d,30d")
PRESENTAZIONE = "PortafoglioDashboard/1.0 (progetto personale open source)"
FORMATO_ORA = "%Y-%m-%dT%H:%M:%SZ"
MONETA_COINGECKO = ("coins/{}?localization=false&tickers=false&market_data=true&community_data=false"
                    "&developer_data=false&sparkline=false")
INFO_PER_GIRO = 2               # quante schede ricevono "Le informazioni" a ogni giro (vedi completa_informazioni)
PAUSA_COINGECKO = 6             # secondi tra una richiesta e l'altra: l'accesso gratuito ne vuole poche al minuto
# Per Wikipedia: si cerca "<nome> criptovaluta" (o "cryptocurrency"), così non trova altro con lo stesso nome
PAROLE_WIKI_CRIPTO = (("it", "criptovaluta", "Wikipedia"), ("en", "cryptocurrency", "Wikipedia in inglese"))
GIORNI_PROVA_INTRADAY = 60      # Yahoo dà le candele di 15 minuti solo degli ultimi 60 giorni
ANNI_PROVA_GIORNI = 2


def scarica_coingecko(percorso):
    """Una richiesta a CoinGecko. La chiave "demo" (gratuita, senza carta) sta nei Secrets, mai nel codice."""
    intestazioni = {"User-Agent": PRESENTAZIONE, "Accept": "application/json"}
    chiave = (os.environ.get("COINGECKO_API_KEY") or "").strip()
    if chiave:
        intestazioni["x-cg-demo-api-key"] = chiave
    richiesta = urllib.request.Request(INDIRIZZO_COINGECKO + percorso, headers=intestazioni)
    with urllib.request.urlopen(richiesta, timeout=30) as risposta:
        return json.load(risposta)


def aggiorna_schede(mercati, vecchie, yahoo, errori):
    """Le schede delle criptovalute della tabella, una volta al giorno: grafico e analisi tecnica da Yahoo.
    Restituisce {"BTC-EUR": scheda}: solo le criptovalute della tabella di oggi (le altre si dimenticano).
    Se Yahoo non risponde (o non ha quella moneta), per quella criptovaluta resta la parte di prima."""
    schede = {}
    for m in mercati:
        sigla = cripto.sigla_yahoo(m["sigla"])
        scheda = dict(vecchie.get(sigla) or {})
        scheda.update({"id": m["id"], "nome": m["nome"], "sigla": m["sigla"]})
        # 1. Grafico e analisi tecnica (le candele giornaliere in euro, 5 anni)
        try:
            grafico = yahoo.grafico(sigla, "5y", "1d")
            storia = tecnico.storia(grafico)
            giorni, valori = tecnico.ultimi_anni(*tecnico.chiusure(grafico))
            nuova, _ = tecnico.analizza(giorni, valori, "EUR")
            if not storia or nuova is None:
                raise ValueError("storia dei prezzi troppo breve")
            CARTELLA_GRAFICI.mkdir(exist_ok=True)
            (CARTELLA_GRAFICI / nome_file_grafico(sigla)).write_text(
                json.dumps(storia, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
            scheda["tecnica"] = nuova
        except Exception as errore:
            errori.append(f"grafico {sigla}: {type(errore).__name__}: {errore}")
        schede[sigla] = scheda
        print(f"Scheda {sigla}: {'con' if scheda.get('tecnica') else 'SENZA'} grafico")
    return schede


def completa_informazioni(schede, oggi, errori, quante=INFO_PER_GIRO):
    """"Le informazioni" di CoinGecko e la descrizione di Wikipedia, POCHE ALLA VOLTA: l'accesso gratuito di
    CoinGecko dice "troppe richieste" già dopo tre o quattro richieste di fila. I giri sono ogni 15-30 minuti,
    quindi in un'ora tutte le schede le hanno; poi si rinnovano una volta a settimana."""
    stato_wiki, chieste = {}, 0
    for sigla, scheda in schede.items():
        if chieste >= quante or not cripto.info_da_rinnovare(scheda, oggi):
            continue
        time.sleep(PAUSA_COINGECKO)
        chieste += 1
        try:
            info = cripto.leggi_info(scarica_coingecko(MONETA_COINGECKO.format(scheda["id"])))
        except Exception as errore:
            errori.append(f"CoinGecko {scheda['id']}: {type(errore).__name__}: {errore}")
            break                         # CoinGecko ha detto no: si riprova al giro dopo
        if not info:
            continue
        scheda.update({"info": info, "infoDel": oggi})
        testo, fonte, link = cerca_su_wikipedia(scheda["nome"], stato_wiki, PAROLE_WIKI_CRIPTO)
        if testo:
            scheda.update({"descrizione": testo, "fonteDescrizione": fonte, "linkDescrizione": link})
        print(f"Informazioni {sigla}: {'con' if testo else 'senza'} descrizione")


def regole_testo():
    """Le regole delle strategie, scritte per la pagina (così pagina e calcoli dicono sempre la stessa cosa)."""
    i, g = cripto.INTRADAY, cripto.PIU_GIORNI
    return {
        "intraday": {
            "candele": "candele di 15 minuti",
            "entra": [f"il prezzo chiude sopra il massimo delle {i['massimoCandele']} candele prima (le ultime 2 ore)",
                      f"ed è sopra la media delle ultime {i['mediaCandele']} chiusure (circa 12 ore): la giornata sale",
                      f"solo dalle {i['daOra']}:00 alle {i['aOra']}:00, ora italiana"],
            "esce": [f"guadagno di +{i['obiettivo']:.0%} dal prezzo d'ingresso (obiettivo)",
                     f"perdita di −{i['stop']:.0%} (stop)",
                     "alle 23:45 vende tutto: niente posizioni durante la notte"],
        },
        "giorni": {
            "candele": "candele giornaliere",
            "entra": [f"il prezzo chiude sopra il massimo dei {g['massimoGiorni']} giorni prima",
                      f"ed è sopra la media a {g['mediaGiorni']} giorni: la tendenza è in salita"],
            "esce": [f"chiude sotto il minimo dei {g['minimoGiorni']} giorni prima (la salita si è fermata)",
                     f"oppure perde il {g['stop']:.0%} dal prezzo d'ingresso (stop)"],
        },
        "comuni": [f"capitale finto di {cripto.CAPITALE:,.0f} €, metà su Bitcoin e metà su Ethereum".replace(",", "."),
                   f"ogni operazione costa lo {cripto.COSTO:.2%} (commissione e spread stimati)".replace(".", ","),
                   "compra con tutta la sua metà e rivende tutto: una posizione alla volta per criptovaluta"],
    }


def main():
    adesso = datetime.now(timezone.utc)
    secondi = int(adesso.timestamp())
    oggi = adesso.strftime("%Y-%m-%d")
    forza = "--completo" in sys.argv
    vecchio = leggi_json(FILE_CRIPTO, {})
    errori = []
    yahoo = Yahoo(pausa=0.3)

    # 1. Le criptovalute più grandi da CoinGecko (in euro)
    mercati, quando_mercati = vecchio.get("mercati") or [], vecchio.get("mercatiAggiornati")
    try:
        nuovi = cripto.leggi_mercati(scarica_coingecko(MERCATI_COINGECKO))
        if len(nuovi) >= 3:
            mercati, quando_mercati = nuovi, adesso.strftime(FORMATO_ORA)
        else:
            errori.append("CoinGecko: risposta troppo corta")
    except Exception as errore:
        errori.append(f"CoinGecko prezzi: {type(errore).__name__}: {errore}")

    # La dominanza di Bitcoin (CoinGecko): il valore di oggi, più la storia che raccogliamo noi un giorno dopo l'altro
    dominanza = vecchio.get("dominanza") or {}
    try:
        globale = cripto.leggi_globale(scarica_coingecko(GLOBALE_COINGECKO))
        if globale:
            storia = cripto.aggiorna_storia(dominanza.get("storia"), oggi, globale["bitcoin"])
            dominanza = {**globale, "aggiornato": adesso.strftime(FORMATO_ORA), "storia": storia,
                         "settimanaFa": cripto.valore_giorni_fa(storia, oggi, 7),
                         "meseFa": cripto.valore_giorni_fa(storia, oggi, 30)}
        else:
            errori.append("CoinGecko dominanza: risposta senza il dato")
    except Exception as errore:
        errori.append(f"CoinGecko dominanza: {type(errore).__name__}: {errore}")

    # 2. Le candele di 15 minuti di Bitcoin ed Ethereum (Yahoo, ultimi 5 giorni)
    quindici, prezzi = {}, dict(vecchio.get("prezzi") or {})
    for sigla, _ in cripto.SIGLE_STRATEGIE:
        try:
            lista = cripto.candele(yahoo.grafico(sigla, "5d", "15m"))
            if lista:
                prezzi[sigla] = lista[-1][4]          # il prezzo più recente (anche se la candela non è finita)
                quindici[sigla] = cripto.solo_chiuse(lista, cripto.QUINDICI_MINUTI, secondi)
        except Exception as errore:
            errori.append(f"Yahoo {sigla} 15 minuti: {type(errore).__name__}: {errore}")

    strategie = vecchio.get("strategie") or {}
    tutte = len(quindici) == len(cripto.SIGLE_STRATEGIE)

    # 3. La strategia intraday: parte dal primo giro con i prezzi, poi guarda solo le candele nuove
    intraday = strategie.get("intraday")
    if not intraday and tutte:
        inizio = min(lista[-1][0] + cripto.QUINDICI_MINUTI for lista in quindici.values())
        intraday = {"conto": cripto.nuovo_conto(inizio, {s: l[-1][4] for s, l in quindici.items()})}
        print("Strategia intraday: conto finto aperto adesso.")
    if intraday and tutte:
        for sigla, lista in quindici.items():
            cripto.esegui(intraday["conto"], sigla, lista, cripto.STRATEGIE["intraday"])

    # 4. Il lavoro del giorno: candele giornaliere, strategia a più giorni, prove sul passato
    giornaliero = vecchio.get("giornaliero") or {}
    classifica = vecchio.get("classifica")
    piu_giorni = strategie.get("giorni")
    if giornaliero.get("giorno") != oggi or forza:
        try:
            giornaliere = {s: cripto.solo_chiuse(cripto.candele(yahoo.grafico(s, "5y", "1d")), cripto.UN_GIORNO, secondi)
                           for s, _ in cripto.SIGLE_STRATEGIE}
            if not all(len(l) > 300 for l in giornaliere.values()):
                raise ValueError("troppo poche candele giornaliere")
            if not piu_giorni:
                inizio = min(l[-1][0] + cripto.UN_GIORNO for l in giornaliere.values())
                piu_giorni = {"conto": cripto.nuovo_conto(inizio, {s: l[-1][4] for s, l in giornaliere.items()})}
                print("Strategia a più giorni: conto finto aperto oggi.")
            for sigla, lista in giornaliere.items():
                cripto.esegui(piu_giorni["conto"], sigla, lista, cripto.STRATEGIE["giorni"])
            inizio_prova = secondi - ANNI_PROVA_GIORNI * 365 * cripto.UN_GIORNO
            piu_giorni["prova"] = cripto.prova_sul_passato(giornaliere, cripto.STRATEGIE["giorni"], inizio_prova)
            # La classifica delle regole semplici sugli ultimi 2 anni di Bitcoin (punto 5)
            classifica = cripto.classifica_regole(giornaliere["BTC-EUR"])
            if classifica:
                classifica["giorno"] = oggi
            btc = giornaliere["BTC-EUR"][-cripto.MAX_GIORNI_STORIA:]
            giornaliero = {"giorno": oggi, "storiaBtc": cripto.per_giorno(btc)}
            # La prova dell'intraday sugli ultimi 60 giorni (le candele di 15 minuti più vecchie Yahoo non le dà)
            lunghe = {s: cripto.solo_chiuse(cripto.candele(yahoo.grafico(s, "60d", "15m")), cripto.QUINDICI_MINUTI, secondi)
                      for s, _ in cripto.SIGLE_STRATEGIE}
            if intraday and all(len(l) > 1000 for l in lunghe.values()):
                inizio_prova = min(l[0][0] for l in lunghe.values()) + 2 * cripto.UN_GIORNO
                intraday["prova"] = cripto.prova_sul_passato(lunghe, cripto.STRATEGIE["intraday"], inizio_prova)
        except Exception as errore:
            errori.append(f"lavoro del giorno: {type(errore).__name__}: {errore}")

    # Le schede delle criptovalute della tabella (una volta al giorno, e quando la tabella cambia)
    schede = vecchio.get("schede") or {}
    nella_tabella = {cripto.sigla_yahoo(m["sigla"]) for m in mercati}
    if mercati and (vecchio.get("schedeDel") != oggi or forza or nella_tabella != set(schede)):
        schede = aggiorna_schede(mercati, schede, yahoo, errori)
        schede_del = oggi
    else:
        schede_del = vecchio.get("schedeDel")
    completa_informazioni(schede, oggi, errori)

    # La correlazione tra Bitcoin e il Nasdaq 100 (una volta al giorno): tutti e due in dollari, chiusure di Yahoo
    correlazione = vecchio.get("correlazione")
    if (correlazione or {}).get("giorno") != oggi or forza:
        try:
            serie = {}
            for sigla in ("BTC-USD", "^NDX"):
                giorni, chiusure = tecnico.chiusure(yahoo.grafico(sigla, "1y", "1d"))
                serie[sigla] = dict(zip(giorni, chiusure))
            nuova = cripto.correlazione(serie["BTC-USD"], serie["^NDX"])
            if nuova:
                correlazione = {**nuova, "giorno": oggi}
        except Exception as errore:
            errori.append(f"correlazione: {type(errore).__name__}: {errore}")

    # 5. Il valore di oggi delle due strategie (un punto al giorno) e i numeri da mostrare
    for chiave, voce in (("intraday", intraday), ("giorni", piu_giorni)):
        if not voce:
            continue
        if all(prezzi.get(s) for s in voce["conto"]["tasche"]):
            cripto.annota_valore(voce["conto"], oggi, prezzi)
            voce["riepilogo"] = cripto.riepilogo(voce["conto"], prezzi)
        strategie[chiave] = voce

    risultato = {
        "aggiornato": adesso.strftime(FORMATO_ORA),
        "fonte": "CoinGecko (prezzi delle criptovalute), Yahoo Finance (candele di Bitcoin ed Ethereum)",
        "errori": errori,
        "mercati": mercati, "mercatiAggiornati": quando_mercati,
        "prezzi": prezzi,                     # Bitcoin ed Ethereum in euro, da Yahoo (se CoinGecko non risponde)
        "dominanza": dominanza,               # quanta parte del valore di tutte le cripto è Bitcoin (e la sua storia)
        "correlazione": correlazione,         # Bitcoin e Nasdaq 100: quanto si muovono insieme (−1 … +1)
        "classifica": classifica,             # le regole semplici provate sugli ultimi 2 anni di Bitcoin
        "regole": regole_testo(),
        "strategie": strategie,
        "giornaliero": giornaliero,
        "schede": schede,                     # la scheda di ogni criptovaluta della tabella: tecnica e informazioni
        "schedeDel": schede_del,
    }
    # Il resto del file (es. dominanza e correlazione, aggiunti dagli altri punti) resta com'era se non lo tocchiamo
    for chiave, valore in vecchio.items():
        risultato.setdefault(chiave, valore)
    with open(FILE_CRIPTO, "w", encoding="utf-8") as file:
        json.dump(risultato, file, ensure_ascii=False, separators=(",", ":"))
    for chiave, voce in strategie.items():
        r = voce.get("riepilogo") or {}
        print(f"Strategia {chiave}: valore {r.get('valore')} €, {r.get('chiuse')} operazioni chiuse.")
    print(f"Cripto: {len(mercati)} criptovalute, prezzi {prezzi}.")
    if errori:
        print(f"::warning::Cripto: {len(errori)} problemi. Primo: {errori[0]}")


if __name__ == "__main__":
    main()
