"""
aggiorna_cripto.py = il "direttore" delle CRIPTOVALUTE (blocco "Criptovalute" della pagina Mercato e conto demo).

Non lo esegui tu: lo fa GitHub (le istruzioni sono in .github/workflows/pubblica-sito.yml).
Le criptovalute si scambiano anche di notte e nel fine settimana, quindi gira PIÙ SPESSO delle azioni:
in ogni giro dei prezzi e in più ai minuti 22 e 52 di ogni ora, tutti i giorni.

A ogni giro:
  - chiede a CoinGecko (gratuito) i prezzi in euro delle criptovalute più grandi e la "dominanza" di Bitcoin
    (la sua parte del valore di tutte le criptovalute): la storia della dominanza la raccogliamo noi, un giorno dopo l'altro
    (con la chiave gratuita "demo" nel segreto COINGECKO_API_KEY, se c'è; senza, l'accesso pubblico);
  - chiede a Yahoo Finance il prezzo di Bitcoin ed Ethereum (di riserva per il conto demo, se CoinGecko non risponde).

Una volta al giorno (al primo giro dopo la mezzanotte UTC):
  - la correlazione tra Bitcoin e il Nasdaq 100 negli ultimi 90 giorni di Borsa;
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
# Le chiavi di data/cripto.json che servivano alle vecchie strategie automatiche (tolte: ora le strategie le crei
# tu nella pagina Strumenti). Si cancellano dal file del giro prima.
CHIAVI_VECCHIE = ("classifica", "regole", "strategie", "giornaliero")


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

    # 2. Il prezzo di Bitcoin ed Ethereum da Yahoo (l'ultima candela di 15 minuti): di riserva per il conto demo
    prezzi = dict(vecchio.get("prezzi") or {})
    for sigla, _ in cripto.SIGLE_YAHOO:
        try:
            lista = cripto.candele(yahoo.grafico(sigla, "1d", "15m"))
            if lista:
                prezzi[sigla] = lista[-1][4]
        except Exception as errore:
            errori.append(f"Yahoo {sigla}: {type(errore).__name__}: {errore}")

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

    risultato = {
        "aggiornato": adesso.strftime(FORMATO_ORA),
        "fonte": "CoinGecko (prezzi e informazioni delle criptovalute), Yahoo Finance (candele), Wikipedia (descrizioni)",
        "errori": errori,
        "mercati": mercati, "mercatiAggiornati": quando_mercati,
        "prezzi": prezzi,                     # Bitcoin ed Ethereum in euro, da Yahoo (se CoinGecko non risponde)
        "dominanza": dominanza,               # quanta parte del valore di tutte le cripto è Bitcoin (e la sua storia)
        "correlazione": correlazione,         # Bitcoin e Nasdaq 100: quanto si muovono insieme (−1 … +1)
        "schede": schede,                     # la scheda di ogni criptovaluta della tabella: tecnica e informazioni
        "schedeDel": schede_del,
    }
    # Il resto del file (es. dominanza e correlazione, aggiunti dagli altri punti) resta com'era se non lo tocchiamo
    for chiave, valore in vecchio.items():
        if chiave not in CHIAVI_VECCHIE:
            risultato.setdefault(chiave, valore)
    with open(FILE_CRIPTO, "w", encoding="utf-8") as file:
        json.dump(risultato, file, ensure_ascii=False, separators=(",", ":"))
    print(f"Cripto: {len(mercati)} criptovalute, prezzi {prezzi}.")
    if errori:
        print(f"::warning::Cripto: {len(errori)} problemi. Primo: {errori[0]}")


if __name__ == "__main__":
    main()
