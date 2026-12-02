"""
backtest.py = la PROVA DEL CACCIATORE sul passato (pagina Strumenti).

La domanda: "se negli ultimi anni avessi seguito i criteri del cacciatore, come sarebbe andata?"

Come funziona, in parole semplici:
  - si torna indietro nel tempo, all'ultimo giorno di Borsa di ogni mese degli ultimi anni ("i controlli");
  - a ogni controllo si guarda ogni azione della watchlist come l'avrebbe vista il cacciatore QUEL giorno,
    senza sapere niente del futuro: era scesa di almeno il 15% dal massimo dell'anno prima? (criterio CALO)
  - se sì, è un "segnale"; si guarda poi cosa ha fatto il prezzo nei 6 e nei 12 mesi dopo
    e lo si confronta con due metri di paragone sugli stessi mesi:
      * il FTSE All-World (l'ETF VWCE): "e se avessi comprato tutto il mondo?"
      * la media di tutte le azioni della watchlist, segnale o no: "e se avessi scelto a caso dalla lista?"
  - un'azione dà al massimo un segnale ogni 6 mesi (altrimenti un lungo calo conterebbe 6 volte lo stesso acquisto).

I prezzi sono precisi (chiusure giornaliere di Yahoo, gli stessi dei grafici). Gli altri criteri invece:
  - UTILI e CONTI si possono controllare solo in modo APPROSSIMATO, con la storia trimestrale di Finnhub
    (utile per azione e margine netto di ogni trimestre), usando solo i trimestri già pubblicati quel giorno
    (si aspettano 60 giorni dalla fine del trimestre). Niente debito: la storia gratuita non è affidabile.
  - ANALISTI: nessuna fonte gratuita dà i giudizi del passato, quindi questo criterio non si prova.

Limiti da dire sempre (la pagina li mostra):
  - "sopravvissuti": la watchlist è fatta di aziende grandi OGGI; chi è fallito o è uscito dalla lista
    negli anni scorsi non c'è, e questo fa sembrare il passato migliore di com'era;
  - ogni azione è nella sua valuta (dollari, yen...), il FTSE All-World in euro: i cambi non sono contati;
  - niente dividendi, commissioni e tasse.
Il backtest racconta il passato: non promette niente sul futuro e non dice cosa comprare.
"""

from bisect import bisect_right
from datetime import date, timedelta
from statistics import median

VERSIONE = 1
SEDUTE_ANNO = 252          # giorni di Borsa in un anno: il "massimo dell'anno" guarda indietro di tanti giorni
SEDUTE_SEI_MESI = 126
PAUSA_SEGNALI = 126        # dopo un segnale, la stessa azione non ne dà un altro per circa 6 mesi
GIORNI_PUBBLICAZIONE = 60  # un trimestre si considera "noto" 60 giorni dopo la sua fine
ORIZZONTI = (("seiMesi", SEDUTE_SEI_MESI), ("unAnno", SEDUTE_ANNO))
ESEMPI = 15                # quanti segnali recenti mostrare nella pagina


# ---------- I conti del passato (approssimati) ----------

def conti_al(storia, giorno):
    """Utili e conti di un'azienda come si conoscevano il giorno "giorno" (approssimati).
    storia = {"eps": [[fine trimestre, utile per azione], ...], "margine": [[fine trimestre, margine netto], ...]}
    Restituisce (utili_ok, conti_ok): True, False o None (dato mancante).
      utili: gli utili degli ultimi 4 trimestri noti sono più alti di quelli dei 4 trimestri prima?
      conti: nell'ultimo trimestre noto l'azienda era in utile (margine netto positivo)?"""
    if not storia:
        return None, None
    limite = (date.fromisoformat(giorno) - timedelta(days=GIORNI_PUBBLICAZIONE)).isoformat()
    eps = [v for p, v in sorted(storia.get("eps") or []) if p <= limite and isinstance(v, (int, float))]
    margini = [v for p, v in sorted(storia.get("margine") or []) if p <= limite and isinstance(v, (int, float))]
    utili = None
    if len(eps) >= 8:
        ultimi, prima = sum(eps[-4:]), sum(eps[-8:-4])
        utili = ultimi > prima and ultimi > 0
    conti = margini[-1] > 0 if margini else None
    return utili, conti


# ---------- I prezzi ----------

def fine_mese(giorni):
    """Le posizioni (nell'elenco dei giorni) dell'ultimo giorno di Borsa di ogni mese, tranne il mese in corso."""
    posti = [i for i in range(len(giorni) - 1) if giorni[i][:7] != giorni[i + 1][:7]]
    return posti


def chiusura_a(giorni, chiusure, giorno):
    """La chiusura dell'ultimo giorno di Borsa fino a "giorno" compreso (None se prima dell'inizio)."""
    i = bisect_right(giorni, giorno) - 1
    return chiusure[i] if i >= 0 else None


def rendimento_dopo(giorni, chiusure, giorno, sedute):
    """Da "giorno" a "sedute" giorni di Borsa dopo: (variazione, giorno di arrivo), o None se il futuro non c'è ancora."""
    i = bisect_right(giorni, giorno) - 1
    if i < 0 or giorni[i] != giorno or i + sedute >= len(giorni):
        return None
    return chiusure[i + sedute] / chiusure[i] - 1, giorni[i + sedute]


def pulisci(giorni, chiusure):
    """Toglie i giorni senza un prezzo valido."""
    coppie = [(g, c) for g, c in zip(giorni or [], chiusure or []) if g and isinstance(c, (int, float)) and c > 0]
    return [g for g, _ in coppie], [c for _, c in coppie]


# ---------- La prova ----------

def segnali(prezzi, calo_minimo):
    """Tutti i segnali del criterio CALO, mese per mese, senza guardare il futuro.
    prezzi = {sigla: (giorni, chiusure)}. Restituisce [{"sigla", "giorno", "calo"}, ...]."""
    elenco = []
    for sigla, (giorni, chiusure) in prezzi.items():
        ultimo_segnale = -PAUSA_SEGNALI - 1
        for i in fine_mese(giorni):
            if i < SEDUTE_ANNO or i - ultimo_segnale < PAUSA_SEGNALI:
                continue
            massimo = max(chiusure[i - SEDUTE_ANNO + 1:i + 1])
            calo = chiusure[i] / massimo - 1
            if calo <= -calo_minimo:
                elenco.append({"sigla": sigla, "giorno": giorni[i], "calo": round(calo, 4)})
                ultimo_segnale = i
    return sorted(elenco, key=lambda s: (s["giorno"], s["sigla"]))


def media_lista(prezzi, giorno, sedute):
    """La media di quanto hanno fatto TUTTE le azioni della lista da "giorno" a "sedute" giorni di Borsa dopo
    (il metro di paragone "scelta a caso")."""
    valori = []
    for giorni, chiusure in prezzi.values():
        if bisect_right(giorni, giorno) - 1 < SEDUTE_ANNO:      # azione che allora non aveva ancora un anno di prezzi
            continue
        i = bisect_right(giorni, giorno) - 1
        if i + sedute < len(giorni) and giorni[i] >= (date.fromisoformat(giorno) - timedelta(days=7)).isoformat():
            valori.append(chiusure[i + sedute] / chiusure[i] - 1)
    return sum(valori) / len(valori) if valori else None


def riassumi(voci, chiave):
    """Per un orizzonte (6 mesi o un anno): quanti segnali, risultato medio e mediano, quanti in guadagno,
    quanti hanno fatto meglio del FTSE All-World, e le medie dei due metri di paragone."""
    con_dato = [v for v in voci if v.get(chiave)]
    if not con_dato:
        return None
    mio = [v[chiave]["titolo"] for v in con_dato]
    mondo = [v[chiave]["mondo"] for v in con_dato if v[chiave].get("mondo") is not None]
    lista = [v[chiave]["lista"] for v in con_dato if v[chiave].get("lista") is not None]
    meglio = [v for v in con_dato if v[chiave].get("mondo") is not None and v[chiave]["titolo"] > v[chiave]["mondo"]]
    tondo = lambda x: round(x, 4) if x is not None else None
    return {
        "segnali": len(con_dato),
        "media": tondo(sum(mio) / len(mio)),
        "mediana": tondo(median(mio)),
        "inGuadagno": tondo(sum(1 for x in mio if x > 0) / len(mio)),
        "mondo": tondo(sum(mondo) / len(mondo)) if mondo else None,
        "lista": tondo(sum(lista) / len(lista)) if lista else None,
        "meglioDelMondo": tondo(len(meglio) / len(mondo)) if mondo else None,
    }


def prova(prezzi, mondo, storie, calo_minimo, oggi):
    """Il backtest completo.
    prezzi = {sigla: (giorni, chiusure)} delle azioni della watchlist (dai file dei grafici, 5 anni)
    mondo = (giorni, chiusure) del FTSE All-World (VWCE), o None
    storie = {sigla: storia dei conti (vedi conti_al)}; può mancare per qualche azione
    Restituisce il riassunto per la pagina, o None se i prezzi non bastano."""
    prezzi = {s: pulisci(*p) for s, p in prezzi.items()}
    prezzi = {s: p for s, p in prezzi.items() if len(p[0]) > SEDUTE_ANNO + SEDUTE_SEI_MESI}
    if not prezzi:
        return None
    mondo = pulisci(*mondo) if mondo else ([], [])
    voci, medie = [], {}
    for s in segnali(prezzi, calo_minimo):
        giorni, chiusure = prezzi[s["sigla"]]
        utili, conti = conti_al(storie.get(s["sigla"]), s["giorno"])
        voce = dict(s, utili=utili, conti=conti)
        for chiave, sedute in ORIZZONTI:
            dopo = rendimento_dopo(giorni, chiusure, s["giorno"], sedute)
            if not dopo:
                continue
            variazione, arrivo = dopo
            inizio_mondo, fine_mondo = chiusura_a(*mondo, s["giorno"]), chiusura_a(*mondo, arrivo)
            if (s["giorno"], sedute) not in medie:
                medie[(s["giorno"], sedute)] = media_lista(prezzi, s["giorno"], sedute)
            voce[chiave] = {
                "titolo": round(variazione, 4),
                "mondo": round(fine_mondo / inizio_mondo - 1, 4) if inizio_mondo and fine_mondo else None,
                "lista": round(medie[(s["giorno"], sedute)], 4) if medie[(s["giorno"], sedute)] is not None else None,
            }
        voci.append(voce)

    # Due gruppi: solo il calo (prezzi precisi) e calo + utili + conti (conti approssimati).
    # Nel secondo entrano solo i segnali con i conti noti e buoni; quelli senza dati non si contano.
    gruppi = []
    for chiave, nome, filtro in (
        ("calo", "Solo il calo dal massimo (−15%)", lambda v: True),
        ("caloConti", "Calo + utili in crescita + azienda in utile (conti approssimati)", lambda v: v["utili"] and v["conti"]),
    ):
        scelti = [v for v in voci if filtro(v)]
        gruppi.append({"chiave": chiave, "nome": nome, "segnali": len(scelti),
                       **{orizzonte: riassumi(scelti, orizzonte) for orizzonte, _ in ORIZZONTI}})
    con_conti = sum(1 for v in voci if v["utili"] is not None and v["conti"] is not None)
    tutti_giorni = [g for giorni, _ in prezzi.values() for g in (giorni[SEDUTE_ANNO],)]
    return {
        "versione": VERSIONE,
        "aggiornato": oggi,
        "caloMinimo": calo_minimo,
        "da": min(tutti_giorni),                       # il primo controllo possibile (serve un anno di prezzi prima)
        "a": max(g for giorni, _ in prezzi.values() for g in giorni[-1:]),
        "azioni": len(prezzi),
        "conConti": con_conti,                         # quanti segnali hanno anche i conti del passato
        "gruppi": gruppi,
        # Gli ultimi segnali di cui si sa già com'è andata dopo 6 mesi, dal più nuovo
        # (quelli di questi mesi sono "in corso": li mostra già la pagina Occasioni)
        "esempi": [v for v in voci if v.get("seiMesi")][-ESEMPI:][::-1],
    }
