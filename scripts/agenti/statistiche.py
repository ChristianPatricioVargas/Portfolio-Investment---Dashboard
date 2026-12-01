"""
statistiche.py = lo STATISTICO: guarda la storia dei prezzi e la riassume in pochi numeri.

  - volatilità: quanto si muove di solito il prezzo in un anno, rispetto al FTSE All-World
    (l'insieme delle Borse mondiali, rappresentato dall'ETF Vanguard FTSE All-World, VWCE), e il beta
  - stagionalità: come è andato in media ogni mese dell'anno negli ultimi 10 anni

Sono statistiche del PASSATO: descrivono com'è andata, non dicono come andrà.
Questo file fa solo calcoli sui prezzi già scaricati: per questo si può provare con dati finti.
"""

import math
from datetime import datetime, timedelta, timezone

INDICE_MONDO = "VWCE.DE"          # l'ETF che segue il FTSE All-World: il nostro metro di paragone
NOME_INDICE_MONDO = "FTSE All-World"
SEDUTE_ANNO = 252                 # i giorni di Borsa in un anno (circa)
SEDUTE_MINIME = 120               # con meno di così (circa 6 mesi) la volatilità non è affidabile
SETTIMANE_BETA = 104              # il beta si calcola su 2 anni di variazioni settimanali
SETTIMANE_MINIME = 40
ANNI_STAGIONALITA = 10            # quanti anni guarda la stagionalità
ANNI_MINIMI_MESE = 5              # con meno anni di così un mese non si mostra (troppo pochi per dire qualcosa)


def tondo(valore, cifre=4):
    return None if valore is None else round(valore, cifre)


def rendimenti_comuni(giorni_a, chiusure_a, giorni_b, chiusure_b, sedute=SEDUTE_ANNO):
    """Le variazioni giornaliere di due titoli negli stessi giorni (gli ultimi "sedute" giorni in comune).
    Le Borse hanno festività diverse: usiamo solo i giorni in cui hanno lavorato entrambe,
    così ogni variazione dell'uno ha la sua compagna dell'altro."""
    a = {g: c for g, c in zip(giorni_a, chiusure_a) if c}
    b = {g: c for g, c in zip(giorni_b, chiusure_b) if c}
    comuni = sorted(set(a) & set(b))[-(sedute + 1):]
    coppie = []
    for ieri, oggi in zip(comuni, comuni[1:]):
        coppie.append((a[oggi] / a[ieri] - 1, b[oggi] / b[ieri] - 1))
    return comuni, coppie


def deviazione(valori):
    """La "deviazione standard": quanto i valori si allontanano di solito dalla loro media."""
    media = sum(valori) / len(valori)
    return math.sqrt(sum((v - media) ** 2 for v in valori) / (len(valori) - 1))


def beta_settimanale(giorni, chiusure, giorni_indice, chiusure_indice, settimane=SETTIMANE_BETA):
    """Il beta (di quanto si è mosso in media il titolo quando l'indice si è mosso dell'1%), calcolato sulle
    variazioni di 5 giorni di Borsa in 5 giorni. Perché non giorno per giorno? Le Borse americane chiudono
    6 ore dopo Xetra, dove è quotato l'ETF del FTSE All-World: le variazioni dello stesso giorno non sono
    davvero contemporanee, e il beta giornaliero delle azioni americane verrebbe troppo basso."""
    comuni, _ = rendimenti_comuni(giorni, chiusure, giorni_indice, chiusure_indice, settimane * 5)
    a = dict(zip(giorni, chiusure))
    b = dict(zip(giorni_indice, chiusure_indice))
    tappe = comuni[::-5][::-1]          # un giorno ogni 5, partendo dall'ultimo
    coppie = [(a[o] / a[i] - 1, b[o] / b[i] - 1) for i, o in zip(tappe, tappe[1:])]
    if len(coppie) < SETTIMANE_MINIME:
        return None
    media_t = sum(x for x, _ in coppie) / len(coppie)
    media_i = sum(y for _, y in coppie) / len(coppie)
    varianza = sum((y - media_i) ** 2 for _, y in coppie)
    if varianza == 0:
        return None
    return sum((x - media_t) * (y - media_i) for x, y in coppie) / varianza


def volatilita(giorni, chiusure, giorni_indice, chiusure_indice, sedute=SEDUTE_ANNO):
    """La volatilità annua del titolo e del FTSE All-World nello stesso periodo, il loro rapporto e il beta.

    - volatilità annua = deviazione delle variazioni giornaliere × radice di 252 (i giorni di Borsa in un anno).
      Esempio: 25% vuol dire che in un anno normale il prezzo oscilla di circa ±25%.
    - rapporto = volatilità del titolo ÷ volatilità dell'indice (2 = si muove il doppio).
    - beta = di quanto si è mosso in media il titolo quando l'indice si è mosso dell'1% (vedi beta_settimanale).
    Restituisce None se i giorni in comune sono troppo pochi."""
    comuni, coppie = rendimenti_comuni(giorni, chiusure, giorni_indice, chiusure_indice, sedute)
    if len(coppie) < SEDUTE_MINIME:
        return None
    titolo = [x for x, _ in coppie]
    indice = [y for _, y in coppie]
    dev_titolo, dev_indice = deviazione(titolo), deviazione(indice)
    if dev_indice == 0:
        return None
    beta = beta_settimanale(giorni, chiusure, giorni_indice, chiusure_indice)
    annua = math.sqrt(SEDUTE_ANNO)
    return {
        "titolo": tondo(dev_titolo * annua),
        "indice": tondo(dev_indice * annua),
        "rapporto": tondo(dev_titolo / dev_indice, 2),
        "beta": tondo(beta, 2),
        "sedute": len(coppie),
        "da": comuni[0],
        "a": comuni[-1],
        "nomeIndice": NOME_INDICE_MONDO,
    }


def chiusure_mensili(grafico):
    """Dalla risposta di Yahoo con un prezzo al mese: {"2024-05": chiusura}.
    Usiamo la chiusura "aggiustata" (dividendi compresi) quando c'è: così il mese in cui si stacca
    un dividendo non sembra un calo. Yahoo segna ogni mese con la mezzanotte del primo giorno,
    nell'ora della Borsa: aggiungendo 12 ore si cade sempre nel giorno giusto, qualunque sia il fuso."""
    indicatori = grafico.get("indicators") or {}
    aggiustate = ((indicatori.get("adjclose") or [{}])[0]).get("adjclose") or []
    normali = ((indicatori.get("quote") or [{}])[0]).get("close") or []
    valori = aggiustate if any(v is not None for v in aggiustate) else normali
    mesi = {}
    for istante, valore in zip(grafico.get("timestamp") or [], valori):
        if valore:
            mese = (datetime.fromtimestamp(istante, timezone.utc) + timedelta(hours=12)).strftime("%Y-%m")
            mesi[mese] = valore        # se Yahoo ripete un mese (l'ultimo giorno), vale l'ultimo valore
    return mesi


def mediana(valori):
    """Il valore di mezzo: metà dei valori sta sotto, metà sopra (risente meno di un anno eccezionale)."""
    ordinati = sorted(valori)
    mezzo = len(ordinati) // 2
    return ordinati[mezzo] if len(ordinati) % 2 else (ordinati[mezzo - 1] + ordinati[mezzo]) / 2


def mese_prima(mese):
    anno, numero = int(mese[:4]), int(mese[5:])
    return f"{anno - 1}-12" if numero == 1 else f"{anno}-{numero - 1:02d}"


def stagionalita(mesi, oggi, anni=ANNI_STAGIONALITA):
    """Per ogni mese dell'anno (gennaio... dicembre): la variazione media degli ultimi "anni" anni,
    in quanti anni è salito e su quanti. Il mese in corso non conta (non è finito).
    Restituisce None se non ci sono abbastanza dati."""
    corrente = oggi[:7]
    primo = f"{int(corrente[:4]) - anni}-{corrente[5:]}"       # es. dicembre 2016 se oggi è dicembre 2026
    per_mese = {numero: [] for numero in range(1, 13)}
    for mese in sorted(mesi):
        precedente = mese_prima(mese)
        if mese >= corrente or mese < primo or precedente not in mesi:
            continue
        per_mese[int(mese[5:])].append(mesi[mese] / mesi[precedente] - 1)
    risultato = []
    for numero in range(1, 13):
        variazioni = per_mese[numero]
        if len(variazioni) < ANNI_MINIMI_MESE:
            risultato.append({"mese": numero, "media": None, "salito": None, "anni": len(variazioni)})
            continue
        risultato.append({"mese": numero, "media": tondo(sum(variazioni) / len(variazioni)),
                          "mediana": tondo(mediana(variazioni)),
                          "salito": sum(1 for v in variazioni if v > 0), "anni": len(variazioni)})
    usati = [m for m in sorted(mesi) if primo <= m < corrente]
    if sum(1 for r in risultato if r["media"] is not None) < 6 or not usati:
        return None
    return {"mesi": risultato, "da": usati[0], "a": usati[-1], "calcolata": corrente}
