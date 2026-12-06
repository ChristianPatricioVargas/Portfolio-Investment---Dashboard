"""
cripto.py = i calcoli delle CRIPTOVALUTE (blocco "Criptovalute" della pagina Mercato, schede, conto demo).
Solo calcoli: i dati li va a prendere il direttore (scripts/aggiorna_cripto.py), così queste funzioni si provano
con dati finti.

Cosa c'è qui:
  1. leggere le risposte di CoinGecko (prezzi delle criptovalute più grandi in euro, dominanza, informazioni);
  2. le candele di Yahoo (per il prezzo di Bitcoin ed Ethereum se CoinGecko non risponde);
  3. la correlazione tra Bitcoin e il Nasdaq.
Le strategie non sono più qui: le crei tu nella pagina Strumenti e si calcolano nel browser (agenti/strategie.js).
Solo dati pubblici, niente di personale.
"""

from datetime import datetime, timedelta

QUANTE_CRIPTO = 10            # quante criptovalute mostrare (le più grandi per capitalizzazione)
MAX_GIORNI_STORIA = 400       # quanti giorni tenere nella storia della dominanza

# Le monete "stabili" (valgono sempre 1 dollaro o 1 euro) e quelle "impacchettate" (copie di altre):
# non si muovono da sole, quindi non le mostriamo tra le criptovalute più grandi
STABILI = {"usdt", "usdc", "usde", "dai", "fdusd", "usds", "pyusd", "tusd", "usd1", "usdd", "busd", "susde", "usdtb",
           "bsc-usd", "rlusd", "eurc", "eurs", "usdg", "usdf", "bfusd",
           "figr_heloc"}          # Figure Heloc: prestiti per la casa trasformati in "gettoni", non una criptovaluta vera
IMPACCHETTATE = ("wrapped", "staked", "bridged", "liquid staked")

# Le due criptovalute delle strategie (sigle di Yahoo, in euro) e il loro nome
SIGLE_YAHOO = (("BTC-EUR", "Bitcoin"), ("ETH-EUR", "Ethereum"))   # il prezzo di riserva per il conto demo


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
