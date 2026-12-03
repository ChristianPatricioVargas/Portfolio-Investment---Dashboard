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
           "bsc-usd", "rlusd", "eurc", "eurs", "usdg", "usdf", "bfusd"}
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
