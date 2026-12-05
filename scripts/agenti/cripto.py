"""
cripto.py = i calcoli della sezione CRIPTO della pagina Demo. Solo calcoli: i dati li va a prendere
il direttore (scripts/aggiorna_cripto.py), così queste funzioni si provano con dati finti.

Cosa c'è qui:
  1. leggere le risposte di CoinGecko (prezzi delle criptovalute più grandi, in euro);
  2. le candele di Yahoo (Bitcoin e Ethereum ogni 15 minuti e ogni giorno);
  3. le DUE STRATEGIE AUTOMATICHE con soldi finti, ognuna con il suo conto virtuale e le sue regole:
       - "intraday": compra e rivende nello stesso giorno, con le candele di 15 minuti;
       - "più giorni": tiene la posizione per giorni o settimane, con le candele giornaliere.
     Le regole sono meccaniche e scritte qui sotto: nessuno sceglie a mano, e nessuna è un consiglio.

Le strategie lavorano solo sulle candele GIÀ CHIUSE, una dopo l'altra, e il prezzo di ogni operazione è la
chiusura della candela che dà il segnale (nella realtà ci sarebbe un piccolo ritardo). Ogni operazione paga
COSTO (0,25%: commissione e spread stimati). Siccome il conto ricorda l'ultima candela guardata, se un giro di
GitHub salta, al giro dopo si recuperano le candele perse: il risultato non dipende da quando gira il programma.

Sono SIMULAZIONI con soldi finti: non dicono cosa comprare. Solo dati pubblici, niente di personale.
"""

from datetime import datetime, timedelta, timezone

try:
    from zoneinfo import ZoneInfo
    ROMA = ZoneInfo("Europe/Rome")
except Exception:                 # senza il database dei fusi: l'ora d'inverno italiana va bene lo stesso
    ROMA = timezone(timedelta(hours=1))

QUANTE_CRIPTO = 10            # quante criptovalute mostrare (le più grandi per capitalizzazione)
CAPITALE = 10000.0            # i soldi finti di ogni strategia
COSTO = 0.0025                # 0,25% a operazione: commissione e spread stimati
MAX_OPERAZIONI = 200          # quante operazioni ricordare per strategia (le più vecchie si dimenticano)
MAX_GIORNI_STORIA = 400       # quanti giorni tenere nelle storie (valore delle strategie, dominanza, Bitcoin)

# Le monete "stabili" (valgono sempre 1 dollaro o 1 euro) e quelle "impacchettate" (copie di altre):
# non si muovono da sole, quindi non le mostriamo tra le criptovalute più grandi
STABILI = {"usdt", "usdc", "usde", "dai", "fdusd", "usds", "pyusd", "tusd", "usd1", "usdd", "busd", "susde", "usdtb",
           "bsc-usd", "rlusd", "eurc", "eurs", "usdg", "usdf", "bfusd",
           "figr_heloc"}          # Figure Heloc: prestiti per la casa trasformati in "gettoni", non una criptovaluta vera
IMPACCHETTATE = ("wrapped", "staked", "bridged", "liquid staked")

# Le due criptovalute delle strategie (sigle di Yahoo, in euro) e il loro nome
SIGLE_STRATEGIE = (("BTC-EUR", "Bitcoin"), ("ETH-EUR", "Ethereum"))
QUINDICI_MINUTI = 15 * 60
UN_GIORNO = 24 * 60 * 60


# ---------- 1. CoinGecko ----------

def leggi_mercati(dati, quante=QUANTE_CRIPTO):
    """Le criptovalute più grandi dalla risposta di CoinGecko /coins/markets (in euro), senza monete stabili e copie.
    Le variazioni sono numeri: 0.012 = +1,2%."""
    elenco = []
    for voce in dati if isinstance(dati, list) else []:
        sigla = str(voce.get("symbol") or "").lower()
        nome = str(voce.get("name") or "")
        prezzo = voce.get("current_price")
        if not voce.get("id") or not isinstance(prezzo, (int, float)) or prezzo <= 0:
            continue
        if sigla in STABILI or any(parola in nome.lower() for parola in IMPACCHETTATE):
            continue
        percento = lambda chiave: round(voce[chiave] / 100, 5) if isinstance(voce.get(chiave), (int, float)) else None
        elenco.append({
            "id": voce["id"], "sigla": sigla.upper(), "nome": nome, "prezzo": prezzo,
            "cap": voce.get("market_cap"), "volume": voce.get("total_volume"),
            "oggi": percento("price_change_percentage_24h_in_currency") if voce.get("price_change_percentage_24h_in_currency") is not None
                    else percento("price_change_percentage_24h"),
            "settimana": percento("price_change_percentage_7d_in_currency"),
            "mese": percento("price_change_percentage_30d_in_currency"),
            "dalMassimo": percento("ath_change_percentage"),
            "massimo": voce.get("ath"), "dataMassimo": str(voce.get("ath_date") or "")[:10] or None,
        })
        # Una moneta quasi ferma (meno dell'1% in un giorno, del 2% in una settimana e del 3% in un mese) si comporta
        # da moneta stabile (es. prestiti "impacchettati" come criptovalute): non è quello che cerchiamo
        if all(isinstance(elenco[-1][k], (int, float)) and abs(elenco[-1][k]) < limite
               for k, limite in (("oggi", 0.01), ("settimana", 0.02), ("mese", 0.03))):
            elenco.pop()
        if len(elenco) >= quante:
            break
    return elenco


def leggi_globale(dati):
    """Dalla risposta di CoinGecko /global: la DOMINANZA di Bitcoin (quanta parte del valore di tutte le criptovalute
    è Bitcoin, in %), quella di Ethereum, il valore totale in euro e la sua variazione in 24 ore. None se manca."""
    d = (dati or {}).get("data") or {}
    quote = d.get("market_cap_percentage") or {}
    if not isinstance(quote.get("btc"), (int, float)):
        return None
    totale = (d.get("total_market_cap") or {}).get("eur")
    variazione = d.get("market_cap_change_percentage_24h_usd")
    return {"bitcoin": round(quote["btc"], 2),
            "ethereum": round(quote["eth"], 2) if isinstance(quote.get("eth"), (int, float)) else None,
            "capTotale": totale if isinstance(totale, (int, float)) else None,
            "capOggi": round(variazione / 100, 5) if isinstance(variazione, (int, float)) else None}


# ---------- La scheda di ogni criptovaluta (pagina Mercato) ----------
# Per le criptovalute della tabella: grafico e analisi tecnica (con le candele giornaliere di Yahoo, in euro)
# e "Le informazioni" da CoinGecko. Le monete non hanno bilanci: al posto dei conti dell'azienda ci sono
# nascita, monete in circolazione e massime possibili, massimo storico.

GIORNI_INFO = 7               # le informazioni (e la descrizione di Wikipedia) si rinnovano una volta a settimana


def sigla_yahoo(sigla):
    """La sigla di Yahoo in euro di una criptovaluta: "btc" → "BTC-EUR". È anche la chiave della sua scheda."""
    return f"{str(sigla).upper()}-EUR"


def leggi_info(dati):
    """Dalla risposta di CoinGecko /coins/{id}: le informazioni da mostrare. None se la risposta è strana.
    - nascita: il giorno del primo blocco ("genesis"), se CoinGecko lo conosce;
    - inCircolazione: quante monete esistono oggi; massime: quante ne potranno esistere al massimo (None = senza limite);
    - massimo: il prezzo più alto di sempre in euro, con il giorno."""
    if not isinstance(dati, dict) or not dati.get("id"):
        return None
    m = dati.get("market_data") or {}
    numero = lambda v: v if isinstance(v, (int, float)) and v > 0 else None
    sito = [l for l in ((dati.get("links") or {}).get("homepage") or []) if isinstance(l, str) and l.startswith("https://")]
    return {
        "nascita": str(dati.get("genesis_date") or "")[:10] or None,
        "rango": dati.get("market_cap_rank") if isinstance(dati.get("market_cap_rank"), int) else None,
        "inCircolazione": numero(m.get("circulating_supply")),
        "massime": numero(m.get("max_supply")),
        "totali": numero(m.get("total_supply")),
        "massimo": numero((m.get("ath") or {}).get("eur")),
        "dataMassimo": str((m.get("ath_date") or {}).get("eur") or "")[:10] or None,
        "algoritmo": str(dati.get("hashing_algorithm") or "") or None,
        "sito": sito[0] if sito else None,
    }


def info_da_rinnovare(scheda, oggi, giorni=GIORNI_INFO):
    """Vero se la scheda non ha le informazioni o le ha da più di "giorni" giorni."""
    del_giorno = (scheda or {}).get("infoDel")
    if not del_giorno:
        return True
    limite = (datetime.strptime(oggi, "%Y-%m-%d") - timedelta(days=giorni)).strftime("%Y-%m-%d")
    return del_giorno <= limite


def aggiorna_storia(storia, giorno, valore, massimo=MAX_GIORNI_STORIA):
    """Una storia {giorno: valore}: aggiunge (o aggiorna) il giorno di oggi e dimentica i giorni più vecchi.
    Serve alla dominanza: CoinGecko gratuito non dà quella del passato, quindi la raccogliamo noi giorno per giorno."""
    nuova = dict(storia or {})
    nuova[giorno] = valore
    return {g: nuova[g] for g in sorted(nuova)[-massimo:]}


def valore_giorni_fa(storia, oggi, giorni):
    """Il valore della storia di circa "giorni" giorni fa (l'ultimo giorno disponibile fino a quella data)."""
    limite = (datetime.strptime(oggi, "%Y-%m-%d") - timedelta(days=giorni)).strftime("%Y-%m-%d")
    prima = [g for g in sorted(storia or {}) if g <= limite]
    return storia[prima[-1]] if prima else None


# ---------- 2. Le candele di Yahoo ----------

def candele(grafico):
    """Dalla risposta di Yahoo a una lista di candele [inizio (secondi dal 1970), apertura, massimo, minimo, chiusura].
    Le candele senza chiusura si saltano; se manca solo massimo o minimo si usa la chiusura."""
    dati = ((grafico or {}).get("indicators") or {}).get("quote") or [{}]
    dati = dati[0] or {}
    colonna = lambda campo: dati.get(campo) or []
    risultato = []
    for i, t in enumerate((grafico or {}).get("timestamp") or []):
        chiusura = colonna("close")[i] if i < len(colonna("close")) else None
        if not t or not isinstance(chiusura, (int, float)) or chiusura <= 0:
            continue
        o_chiusura = lambda campo: colonna(campo)[i] if i < len(colonna(campo)) and isinstance(colonna(campo)[i], (int, float)) else chiusura
        risultato.append([int(t), o_chiusura("open"), o_chiusura("high"), o_chiusura("low"), float(chiusura)])
    risultato.sort(key=lambda c: c[0])
    return risultato


def solo_chiuse(lista, durata, adesso):
    """Solo le candele già finite: quella in corso (che cambia ancora) si lascia al giro dopo."""
    return [c for c in lista if c[0] + durata <= adesso]


def per_giorno(lista):
    """Da candele giornaliere a {"2026-12-03": chiusura} (i giorni delle criptovalute sono in ora UTC)."""
    return {datetime.fromtimestamp(c[0], timezone.utc).strftime("%Y-%m-%d"): c[4] for c in lista}


# ---------- La correlazione tra Bitcoin e il Nasdaq ----------
# "Correlazione" = quanto due prezzi si muovono insieme, da −1 a +1:
#   +1 = salgono e scendono sempre insieme; 0 = ognuno per conto suo; −1 = quando uno sale l'altro scende.
# Si calcola sulle variazioni di un giorno di Borsa all'altro, solo nei giorni in cui sono aperti tutti e due
# (il Bitcoin si scambia anche il sabato e la domenica: la variazione del lunedì comprende il fine settimana).

GIORNI_CORRELAZIONE = 90      # circa quattro mesi di Borsa
MINIMO_CORRELAZIONE = 30      # con meno giorni in comune il numero non è affidabile


def giudizio_correlazione(r):
    """La parola da mostrare: alta, media, bassa oppure opposta."""
    if r >= 0.6:
        return "alta"
    if r >= 0.3:
        return "media"
    if r > -0.3:
        return "bassa"
    return "opposta"


def correlazione(prezzi_a, prezzi_b, giorni=GIORNI_CORRELAZIONE):
    """Correlazione (di Pearson) tra le variazioni giornaliere di due serie {giorno: chiusura},
    sugli ultimi "giorni" giorni in comune. None se i giorni in comune sono troppo pochi."""
    comuni = sorted(set(prezzi_a) & set(prezzi_b))[-(giorni + 1):]
    if len(comuni) < MINIMO_CORRELAZIONE + 1:
        return None
    va = [prezzi_a[g] / prezzi_a[p] - 1 for p, g in zip(comuni, comuni[1:])]
    vb = [prezzi_b[g] / prezzi_b[p] - 1 for p, g in zip(comuni, comuni[1:])]
    ma, mb = sum(va) / len(va), sum(vb) / len(vb)
    covarianza = sum((a - ma) * (b - mb) for a, b in zip(va, vb))
    varianza_a = sum((a - ma) ** 2 for a in va)
    varianza_b = sum((b - mb) ** 2 for b in vb)
    if varianza_a <= 0 or varianza_b <= 0:
        return None
    r = covarianza / (varianza_a * varianza_b) ** 0.5
    return {"valore": round(r, 2), "giudizio": giudizio_correlazione(r), "giorni": len(va), "dal": comuni[0], "al": comuni[-1]}


# ---------- 3. Le due strategie automatiche ----------
# Ogni regola guarda le candele fino alla i-esima (mai quelle dopo: niente futuro) e dice
# ("entra", motivo), ("esci", motivo) oppure None.

INTRADAY = {
    "massimoCandele": 8,      # ingresso: chiusura sopra il massimo delle 8 candele prima (2 ore)...
    "mediaCandele": 50,       # ...e sopra la media delle ultime 50 chiusure (12 ore e mezza): tendenza in su
    "obiettivo": 0.02,        # uscita con guadagno: +2% dal prezzo d'ingresso
    "stop": 0.01,             # uscita con perdita: −1% dal prezzo d'ingresso
    "daOra": 8, "aOra": 22,   # ingressi solo dalle 8 alle 22, ora italiana
    "chiusuraOra": (23, 45),  # alle 23:45 (ora italiana) si vende tutto: niente posizioni di notte
}

PIU_GIORNI = {
    "massimoGiorni": 20,      # ingresso: chiusura sopra il massimo dei 20 giorni prima...
    "mediaGiorni": 50,        # ...e sopra la media a 50 giorni
    "minimoGiorni": 10,       # uscita: chiusura sotto il minimo dei 10 giorni prima
    "stop": 0.10,             # oppure −10% dal prezzo d'ingresso
}


def media(valori):
    return sum(valori) / len(valori) if valori else None


def ora_roma(secondi):
    return datetime.fromtimestamp(secondi, timezone.utc).astimezone(ROMA)


def regola_intraday(lista, i, posizione):
    """Intraday, candele di 15 minuti: entra quando il prezzo rompe il massimo delle ultime 2 ore in una giornata
    che sale; esce a +2%, a −1% o alle 23:45. L'ora che conta è quella in cui la candela si chiude."""
    r = INTRADAY
    prezzo = lista[i][4]
    chiude = ora_roma(lista[i][0] + QUINDICI_MINUTI)
    if posizione:
        entrato = ora_roma(posizione["dal"])
        if prezzo >= posizione["prezzo"] * (1 + r["obiettivo"]):
            return "esci", "obiettivo +2% raggiunto"
        if prezzo <= posizione["prezzo"] * (1 - r["stop"]):
            return "esci", "stop: −1% dal prezzo d'ingresso"
        if chiude.date() != entrato.date() or (chiude.hour, chiude.minute) >= r["chiusuraOra"]:
            return "esci", "fine giornata: niente posizioni di notte"
        return None
    if i < max(r["massimoCandele"], r["mediaCandele"]) or not (r["daOra"] <= chiude.hour < r["aOra"]):
        return None
    massimo = max(c[2] for c in lista[i - r["massimoCandele"]:i])
    if prezzo > massimo and prezzo > media([c[4] for c in lista[i - r["mediaCandele"] + 1:i + 1]]):
        return "entra", "nuovo massimo delle ultime 2 ore, sopra la media delle ultime 12 ore"
    return None


def regola_piu_giorni(lista, i, posizione):
    """Più giorni, candele giornaliere: entra quando il prezzo fa un nuovo massimo dei 20 giorni sopra la media
    a 50 giorni; esce quando scende sotto il minimo dei 10 giorni prima, o a −10%."""
    r = PIU_GIORNI
    prezzo = lista[i][4]
    if posizione:
        if prezzo <= posizione["prezzo"] * (1 - r["stop"]):
            return "esci", "stop: −10% dal prezzo d'ingresso"
        if i >= r["minimoGiorni"] and prezzo < min(c[4] for c in lista[i - r["minimoGiorni"]:i]):
            return "esci", "sotto il minimo dei 10 giorni prima: la salita si è fermata"
        return None
    if i < max(r["massimoGiorni"], r["mediaGiorni"]):
        return None
    if prezzo > max(c[4] for c in lista[i - r["massimoGiorni"]:i]) and \
            prezzo > media([c[4] for c in lista[i - r["mediaGiorni"] + 1:i + 1]]):
        return "entra", "nuovo massimo dei 20 giorni, sopra la media a 50 giorni"
    return None


STRATEGIE = {
    "intraday": {"nome": "Intraday", "durata": QUINDICI_MINUTI, "regola": regola_intraday},
    "giorni": {"nome": "Più giorni", "durata": UN_GIORNO, "regola": regola_piu_giorni},
}


def nuovo_conto(inizio, prezzi_inizio, capitale=CAPITALE):
    """Un conto virtuale: il capitale diviso in parti uguali, una "tasca" per criptovaluta.
    inizio = secondi dal 1970: si guardano solo le candele chiuse DOPO questo momento.
    prezzi_inizio = {sigla: prezzo}: servono al confronto con "tenere e basta"."""
    quota = capitale / len(prezzi_inizio)
    return {
        "inizio": int(inizio), "capitale": capitale, "prezziInizio": dict(prezzi_inizio),
        "tasche": {s: {"cassa": quota, "quantita": 0.0, "prezzo": None, "dal": None, "speso": 0.0, "ultima": int(inizio)}
                   for s in prezzi_inizio},
        "operazioni": [], "chiuse": 0, "vincenti": 0, "sommaRisultati": 0.0, "valori": [],
    }


def esegui(conto, sigla, lista, strategia):
    """Fa passare le candele nuove (chiuse dopo l'ultima già guardata) dentro la regola della strategia.
    Compra con tutta la cassa della tasca e rivende tutto: una posizione alla volta per criptovaluta."""
    tasca = conto["tasche"][sigla]
    durata, regola = strategia["durata"], strategia["regola"]
    for i, candela in enumerate(lista):
        chiude = candela[0] + durata
        if chiude <= tasca["ultima"]:
            continue
        posizione = {"prezzo": tasca["prezzo"], "dal": tasca["dal"]} if tasca["quantita"] > 0 else None
        esito = regola(lista, i, posizione)
        prezzo = candela[4]
        if esito and esito[0] == "entra" and not posizione and tasca["cassa"] > 0:
            tasca.update(quantita=tasca["cassa"] * (1 - COSTO) / prezzo, prezzo=prezzo, dal=candela[0],
                         speso=tasca["cassa"], cassa=0.0)
            conto["operazioni"].append({"t": chiude, "sigla": sigla, "verso": "compra", "prezzo": prezzo, "motivo": esito[1]})
        elif esito and esito[0] == "esci" and posizione:
            incasso = tasca["quantita"] * prezzo * (1 - COSTO)
            risultato = incasso / tasca["speso"] - 1 if tasca["speso"] else 0.0
            conto["operazioni"].append({"t": chiude, "sigla": sigla, "verso": "vendi", "prezzo": prezzo, "motivo": esito[1],
                                        "risultato": round(risultato, 5)})
            conto["chiuse"] += 1
            conto["vincenti"] += risultato > 0
            conto["sommaRisultati"] += risultato
            tasca.update(cassa=incasso, quantita=0.0, prezzo=None, dal=None, speso=0.0)
        tasca["ultima"] = chiude
    if len(conto["operazioni"]) > MAX_OPERAZIONI:
        del conto["operazioni"][:-MAX_OPERAZIONI]
    return conto


def valore(conto, prezzi):
    """Quanto vale il conto con i prezzi di adesso ({sigla: prezzo}); una tasca senza prezzo vale quanto ha speso."""
    totale = 0.0
    for sigla, tasca in conto["tasche"].items():
        prezzo = prezzi.get(sigla)
        totale += tasca["cassa"] + (tasca["quantita"] * prezzo if prezzo else tasca["speso"])
    return totale


def valore_tenere(conto, prezzi):
    """Il metro di paragone: gli stessi soldi, divisi allo stesso modo, comprati all'inizio e tenuti fermi."""
    quota = conto["capitale"] / len(conto["prezziInizio"])
    return sum(quota * prezzi[s] / p if prezzi.get(s) and p else quota for s, p in conto["prezziInizio"].items())


def annota_valore(conto, giorno, prezzi):
    """Un punto al giorno nella storia: [giorno, valore della strategia, valore di "tenere"]."""
    punto = [giorno, round(valore(conto, prezzi), 2), round(valore_tenere(conto, prezzi), 2)]
    if conto["valori"] and conto["valori"][-1][0] == giorno:
        conto["valori"][-1] = punto
    else:
        conto["valori"].append(punto)
    del conto["valori"][:-MAX_GIORNI_STORIA]


def riepilogo(conto, prezzi):
    """I numeri da mostrare: valore, risultato, confronto con "tenere", operazioni chiuse e quante in guadagno."""
    v, tenere = valore(conto, prezzi), valore_tenere(conto, prezzi)
    return {
        "valore": round(v, 2), "rendimento": round(v / conto["capitale"] - 1, 5),
        "tenere": round(tenere / conto["capitale"] - 1, 5),
        "chiuse": conto["chiuse"], "vincenti": conto["vincenti"],
        "medio": round(conto["sommaRisultati"] / conto["chiuse"], 5) if conto["chiuse"] else None,
        "aperte": [s for s, t in conto["tasche"].items() if t["quantita"] > 0],
    }


def prova_sul_passato(liste, strategia, inizio):
    """Come sarebbe andata la strategia sulle candele già passate, partendo da "inizio" con un conto nuovo.
    liste = {sigla: candele}. Le candele prima di "inizio" servono solo a calcolare medie e massimi."""
    prezzi_inizio, ultimi = {}, {}
    for sigla, lista in liste.items():
        prima = [c for c in lista if c[0] + strategia["durata"] <= inizio]
        if not prima or not lista:
            return None
        prezzi_inizio[sigla] = prima[-1][4]
        ultimi[sigla] = lista[-1][4]
    conto = nuovo_conto(inizio, prezzi_inizio)
    for sigla, lista in liste.items():
        esegui(conto, sigla, lista, strategia)
    fine = max(lista[-1][0] + strategia["durata"] for lista in liste.values())
    return {"dal": datetime.fromtimestamp(inizio, timezone.utc).strftime("%Y-%m-%d"),
            "al": datetime.fromtimestamp(fine, timezone.utc).strftime("%Y-%m-%d"), **riepilogo(conto, ultimi)}


# ---------- 5. La classifica dei backtest: regole semplici sugli ultimi 2 anni di Bitcoin ----------
# Ogni regola parte con gli stessi soldi finti, nello stesso giorno di 2 anni fa, e guarda solo le chiusure
# giornaliere fino a quel giorno (le chiusure di prima servono solo a calcolare medie e RSI: niente futuro).
# Ogni acquisto e ogni vendita costano lo 0,25%. Si confronta tutto con "tenere Bitcoin" (comprare il primo
# giorno e non vendere mai). Il passato non dice come andrà il futuro: una regola che ha vinto negli ultimi
# 2 anni può perdere nei prossimi.

ANNI_CLASSIFICA = 2
RATE_SETTIMANALI = 104        # il piano a rate: 104 rate, una a settimana (circa 2 anni)

REGOLE_CLASSIFICA = [
    ("tenere", "Tenere Bitcoin", "compra il primo giorno e non vende mai: il metro di paragone"),
    ("media50", "Sopra la media a 50 giorni", "dentro quando il prezzo chiude sopra la media degli ultimi 50 giorni, fuori quando chiude sotto"),
    ("media200", "Sopra la media a 200 giorni", "come sopra, con la media lenta degli ultimi 200 giorni"),
    ("incrocio", "Incrocio delle medie 20 e 50", "dentro quando la media a 20 giorni è sopra quella a 50 (il prezzo accelera), fuori quando scende sotto"),
    ("rsi", "RSI: compra sotto 30, vende sopra 70", "compra quando l'RSI a 14 giorni scende sotto 30 (molto venduto) e rivende quando sale sopra 70 (molto comprato)"),
    ("rottura", "Rottura dei 20 giorni", "le stesse regole della strategia automatica \"più giorni\": entra sul massimo dei 20 giorni sopra la media a 50, esce sotto il minimo dei 10 o a −10%"),
    ("rate", "Acquisto a rate ogni settimana", f"divide i soldi in {RATE_SETTIMANALI} rate uguali e ne compra una ogni 7 giorni, senza mai vendere"),
]


def medie_mobili(valori, giorni):
    """Per ogni giorno la media degli ultimi N valori (None finché non ci sono N giorni)."""
    risultato, somma = [], 0.0
    for i, v in enumerate(valori):
        somma += v
        if i >= giorni:
            somma -= valori[i - giorni]
        risultato.append(somma / giorni if i >= giorni - 1 else None)
    return risultato


def rsi_giorno_per_giorno(valori, giorni=14):
    """L'RSI (metodo di Wilder) di ogni giorno, come quello dell'analista tecnico (None per i primi giorni)."""
    risultato = [None] * len(valori)
    if len(valori) <= giorni:
        return risultato
    variazioni = [b - a for a, b in zip(valori, valori[1:])]
    rialzi = sum(max(v, 0) for v in variazioni[:giorni]) / giorni
    ribassi = sum(max(-v, 0) for v in variazioni[:giorni]) / giorni
    for i in range(giorni, len(valori)):
        if i > giorni:
            v = variazioni[i - 1]
            rialzi = (rialzi * (giorni - 1) + max(v, 0)) / giorni
            ribassi = (ribassi * (giorni - 1) + max(-v, 0)) / giorni
        risultato[i] = 100.0 if ribassi == 0 else 100 - 100 / (1 + rialzi / ribassi)
    return risultato


def simula_regola(chiusure, inizio, voglio_stare_dentro):
    """Tutto dentro o tutto fuori: alla chiusura di ogni giorno (da "inizio") la regola dice dove vuole stare
    e, se serve, si compra o si vende a quel prezzo pagando COSTO. Restituisce valore finale (su 1 €),
    calo massimo, numero di operazioni e quota di giorni passati dentro."""
    cassa, quantita, dentro = 1.0, 0.0, False
    picco, calo_massimo, operazioni, giorni_dentro = 1.0, 0.0, 0, 0
    prezzo_ingresso = None
    for i in range(inizio, len(chiusure)):
        prezzo = chiusure[i]
        vuole = voglio_stare_dentro(i, dentro, prezzo_ingresso)
        if vuole and not dentro:
            quantita, cassa, dentro, prezzo_ingresso = cassa * (1 - COSTO) / prezzo, 0.0, True, prezzo
            operazioni += 1
        elif not vuole and dentro:
            cassa, quantita, dentro, prezzo_ingresso = quantita * prezzo * (1 - COSTO), 0.0, False, None
            operazioni += 1
        valore_oggi = cassa + quantita * prezzo
        picco = max(picco, valore_oggi)
        calo_massimo = min(calo_massimo, valore_oggi / picco - 1)
        giorni_dentro += dentro
    giorni = len(chiusure) - inizio
    return {"finale": cassa + quantita * chiusure[-1], "caloMassimo": calo_massimo, "operazioni": operazioni,
            "tempoDentro": giorni_dentro / giorni if giorni else 0.0}


def simula_rate(chiusure, inizio, rate=RATE_SETTIMANALI):
    """Il piano a rate: 1 € diviso in "rate" parti uguali, una comprata ogni 7 giorni. La parte non ancora
    investita resta in cassa (conta nel valore). Nessuna vendita."""
    cassa, quantita, operazioni, picco, calo_massimo, giorni_dentro = 1.0, 0.0, 0, 1.0, 0.0, 0
    rata = 1.0 / rate
    for passo, i in enumerate(range(inizio, len(chiusure))):
        prezzo = chiusure[i]
        if passo % 7 == 0 and operazioni < rate and cassa > 1e-12:
            spesa = min(rata, cassa)
            quantita += spesa * (1 - COSTO) / prezzo
            cassa -= spesa
            operazioni += 1
        valore_oggi = cassa + quantita * prezzo
        picco = max(picco, valore_oggi)
        calo_massimo = min(calo_massimo, valore_oggi / picco - 1)
        giorni_dentro += quantita > 0
    giorni = len(chiusure) - inizio
    return {"finale": cassa + quantita * chiusure[-1], "caloMassimo": calo_massimo, "operazioni": operazioni,
            "tempoDentro": giorni_dentro / giorni if giorni else 0.0}


def classifica_regole(lista, anni=ANNI_CLASSIFICA):
    """La classifica delle regole sulle candele giornaliere di Bitcoin (lista di [inizio, apertura, massimo,
    minimo, chiusura]). Si prova sugli ultimi "anni" anni; servono almeno 200 giorni prima, per le medie.
    Restituisce None se la storia è troppo corta."""
    chiusure = [c[4] for c in lista]
    inizio = len(chiusure) - anni * 365
    if inizio < 200:
        return None
    m20, m50, m200 = medie_mobili(chiusure, 20), medie_mobili(chiusure, 50), medie_mobili(chiusure, 200)
    rsi = rsi_giorno_per_giorno(chiusure)

    def con_rsi(i, dentro, _):
        if rsi[i] is None:
            return dentro
        if not dentro:
            return rsi[i] < 30
        return rsi[i] <= 70

    def con_rottura(i, dentro, prezzo_ingresso):
        esito = regola_piu_giorni(lista, i, {"prezzo": prezzo_ingresso} if dentro else None)
        if esito and esito[0] == "entra":
            return True
        if esito and esito[0] == "esci":
            return False
        return dentro

    decisioni = {
        "tenere": lambda i, dentro, _: True,
        "media50": lambda i, dentro, _: chiusure[i] > m50[i],
        "media200": lambda i, dentro, _: chiusure[i] > m200[i],
        "incrocio": lambda i, dentro, _: m20[i] > m50[i],
        "rsi": con_rsi,
        "rottura": con_rottura,
    }
    risultati = []
    for chiave, nome, spiegazione in REGOLE_CLASSIFICA:
        r = simula_rate(chiusure, inizio) if chiave == "rate" else simula_regola(chiusure, inizio, decisioni[chiave])
        risultati.append({"chiave": chiave, "nome": nome, "spiegazione": spiegazione,
                          "rendimento": round(r["finale"] - 1, 5), "caloMassimo": round(r["caloMassimo"], 5),
                          "operazioni": r["operazioni"], "tempoDentro": round(r["tempoDentro"], 4)})
    tenere = next(r for r in risultati if r["chiave"] == "tenere")["rendimento"]
    for r in risultati:
        r["meglioDiTenere"] = r["chiave"] != "tenere" and r["rendimento"] > tenere
    risultati.sort(key=lambda r: r["rendimento"], reverse=True)
    giorno = lambda c: datetime.fromtimestamp(c[0], timezone.utc).strftime("%Y-%m-%d")
    return {"dal": giorno(lista[inizio]), "al": giorno(lista[-1]), "costo": COSTO, "regole": risultati}
