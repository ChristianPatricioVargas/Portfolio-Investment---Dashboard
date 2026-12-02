"""
scenari.py = il SIMULATORE DELLE CRISI: cosa è successo ai titoli del portafoglio durante tre grandi cadute
delle Borse del passato, per applicarle al portafoglio di OGGI (pagina Strumenti, "E se...").

  - 2008: la crisi finanziaria (fallimento di Lehman Brothers)
  - 2020: il Covid (le Borse crollano in un mese)
  - 2022: inflazione e tassi in salita (un anno di discesa lenta)

Per ogni crisi le date sono quelle del massimo e del minimo dell'indice delle Borse mondiali (MSCI World).
Per ogni titolo:
  - "reale": se il titolo era già quotato, la sua variazione vera tra quelle due date (prezzi di Yahoo);
  - "stima": se non c'era ancora (es. un ETF nato nel 2019 non ha il 2008), la caduta dell'indice mondiale
    in euro moltiplicata per il beta del titolo (quanto si muove di solito rispetto alle Borse mondiali).
Le crisi del passato non si ripetono uguali: sono un modo per immaginare un brutto periodo, non una previsione.

Questo file fa solo calcoli sui prezzi già scaricati: per questo si può provare con dati finti.
"""

from datetime import datetime, timedelta, timezone

VERSIONE = 1     # se cambiano le crisi o il modo di calcolarle, si alza e i dati si rifanno

CRISI = [
    {"chiave": "2008", "nome": "Crisi finanziaria del 2008", "da": "2007-10-31", "a": "2009-03-09",
     "spiega": "Il fallimento di Lehman Brothers e la crisi delle banche: le Borse scendono per quasi un anno e mezzo."},
    {"chiave": "2020", "nome": "Covid, 2020", "da": "2020-02-19", "a": "2020-03-23",
     "spiega": "Con la pandemia le Borse crollano in poco più di un mese (e poi risalgono in fretta)."},
    {"chiave": "2022", "nome": "Inflazione e tassi, 2022", "da": "2022-01-03", "a": "2022-10-12",
     "spiega": "L'inflazione sale e le banche centrali alzano i tassi: nove mesi di discesa lenta."},
]

# L'indice delle Borse mondiali su Yahoo (MSCI World, in dollari) e il cambio euro/dollaro per portarlo in euro
INDICE_MONDO_USD = "^990100-USD-STRD"
CAMBIO_EURO_DOLLARO = "EURUSD=X"
NOME_INDICE = "MSCI World in euro"

# Il primo prezzo deve essere al massimo così tanti giorni prima dell'inizio della crisi:
# altrimenti il titolo non era ancora quotato (o mancano i dati) e usiamo la stima
GIORNI_TOLLERANZA = 7

# Le richieste a Yahoo: un pezzo di storia che copre tutte e tre le crisi (una richiesta per titolo, una volta sola)
INIZIO_STORIA = "2007-10-01"
FINE_STORIA = "2022-10-31"


def tondo(valore, cifre=4):
    return None if valore is None else round(valore, cifre)


def chiusure_indice(grafico):
    """Giorni e chiusure dell'indice mondiale. Yahoo segna ogni giorno di questo indice alla mezzanotte (ora di
    Londra): con il fuso di New York, che usiamo per gli altri titoli, cadrebbe il giorno prima (il minimo del
    23 marzo 2020 risulterebbe domenica 22). Qui leggiamo quindi la data così com'è, senza fuso."""
    per_giorno = {}
    for istante, prezzo in zip(grafico.get("timestamp") or [], grafico["indicators"]["quote"][0]["close"]):
        if prezzo is not None:
            per_giorno[datetime.fromtimestamp(istante, timezone.utc).strftime("%Y-%m-%d")] = float(prezzo)
    giorni = sorted(per_giorno)
    return giorni, [per_giorno[g] for g in giorni]


def prezzo_al(giorni, valori, giorno):
    """(giorno, prezzo) dell'ultima chiusura fino a "giorno" compreso, o (None, None)."""
    trovato = (None, None)
    for g, v in zip(giorni, valori):
        if g > giorno:
            break
        trovato = (g, v)
    return trovato


def variazione(giorni, valori, da, a):
    """La variazione tra la chiusura del giorno "da" e quella del giorno "a" (o l'ultima prima).
    None se il titolo non era ancora quotato all'inizio (primo prezzo troppo lontano) o mancano i dati."""
    giorno_da, inizio = prezzo_al(giorni, valori, da)
    giorno_a, fine = prezzo_al(giorni, valori, a)
    if not inizio or not fine or giorno_da >= giorno_a:
        return None
    limite = (datetime.strptime(da, "%Y-%m-%d") - timedelta(days=GIORNI_TOLLERANZA)).strftime("%Y-%m-%d")
    if giorno_da < limite:
        return None
    return fine / inizio - 1


def in_euro(giorni, valori, giorni_cambio, cambi):
    """Un indice in dollari portato in euro: ogni giorno il valore diviso per il cambio euro/dollaro di quel giorno
    (o dell'ultimo giorno prima con il cambio)."""
    cambio = dict(zip(giorni_cambio, cambi))
    ordinati = sorted(cambio)
    risultato_giorni, risultato = [], []
    posto, ultimo = 0, None
    for g, v in zip(giorni, valori):
        while posto < len(ordinati) and ordinati[posto] <= g:
            ultimo = cambio[ordinati[posto]]
            posto += 1
        if ultimo:
            risultato_giorni.append(g)
            risultato.append(v / ultimo)
    return risultato_giorni, risultato


def cadute_indice(giorni_indice, valori_indice, giorni_cambio, cambi):
    """Per ogni crisi: le date, la spiegazione e di quanto è sceso l'indice mondiale in euro."""
    giorni, valori = in_euro(giorni_indice, valori_indice, giorni_cambio, cambi)
    elenco = []
    for c in CRISI:
        elenco.append({**c, "indice": tondo(variazione(giorni, valori, c["da"], c["a"]))})
    return elenco


def crisi_titolo(giorni, valori):
    """Le variazioni REALI del titolo nelle tre crisi (None dove non era quotato)."""
    return {c["chiave"]: tondo(variazione(giorni, valori, c["da"], c["a"])) for c in CRISI}


def voci_titolo(reali, beta, crisi):
    """Per ogni crisi la variazione da usare: quella reale se c'è, altrimenti la stima (beta × caduta dell'indice).
    Senza beta si usa 1 (il titolo si muove come l'indice), e lo si dice."""
    voci = {}
    for c in crisi:
        reale = (reali or {}).get(c["chiave"])
        if reale is not None:
            voci[c["chiave"]] = {"variazione": reale, "come": "reale"}
        elif c.get("indice") is not None:
            b = beta if beta is not None else 1.0
            voci[c["chiave"]] = {"variazione": tondo(max(b * c["indice"], -0.95)), "come": "stima",
                                 "beta": tondo(b, 2), "senzaBeta": beta is None}
    return voci
