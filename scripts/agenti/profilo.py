"""
profilo.py = il "BIOGRAFO": racconta chi è l'azienda.

Mette insieme, per la pagina di ogni titolo:
  - cosa fa l'azienda: due o tre frasi da Wikipedia (gratuita, prima in italiano, poi in inglese);
    per gli ETF una descrizione scritta a mano in data/titoli.json (campo "descrizione")
  - settore, sede, Borsa, anno di quotazione, sito e capitalizzazione: dal profilo gratuito di Finnhub
  - i concorrenti (stesso settore, scelti da Finnhub) con tre numeri da confrontare:
    P/E, crescita degli utili e margine netto

Cosa NON può dire: da dove arrivano i ricavi (per attività e per paese). Finnhub lo dà solo a pagamento
e Wikipedia non lo scrive in modo ordinato: la pagina lo dice e suggerisce dove trovarlo.

Questo file fa solo calcoli e controlli sui dati già scaricati (il direttore va a prenderli):
per questo si può provare con dati finti.
"""

import re
import unicodedata
from datetime import datetime, timedelta

from agenti import fondamentale, mercato

GIORNI_PROFILO = 7          # ogni quanto riscaricare il profilo di un'azienda (cambia raramente)
LUNGHEZZA_DESCRIZIONE = 420  # caratteri al massimo: due o tre frasi
QUANTI_CONCORRENTI = 4       # quanti concorrenti nella tabella (ognuno può costare una richiesta a Finnhub)


def da_aggiornare(vecchio, oggi, giorni=GIORNI_PROFILO):
    """Vero se il profilo manca o ha più di "giorni" giorni."""
    fatto = (vecchio or {}).get("aggiornato")
    if not fatto:
        return True
    try:
        return datetime.strptime(oggi, "%Y-%m-%d") - datetime.strptime(fatto, "%Y-%m-%d") >= timedelta(days=giorni)
    except ValueError:
        return True


def pulisci_descrizione(testo):
    """Toglie da un testo di Wikipedia ciò che disturba la lettura: le parentesi (pronunce, nomi in
    altre lingue, date) e gli spazi doppi. Lo accorcia a due o tre frasi."""
    testo = (testo or "").replace("\n", " ")
    # Le parentesi annidate si tolgono dall'interno verso l'esterno
    for _ in range(3):
        testo = re.sub(r"\s*\([^()]*\)", "", testo)
    testo = re.sub(r"\s+", " ", testo).strip()
    testo = re.sub(r"\s+([,.;:])", r"\1", testo)
    if len(testo) <= LUNGHEZZA_DESCRIZIONE:
        return testo
    # Troppo lungo: tagliamo alla fine dell'ultima frase che ci sta, o almeno all'ultima parola
    taglio = testo[:LUNGHEZZA_DESCRIZIONE]
    fine_frase = taglio.rfind(". ")
    if fine_frase > 120:
        return taglio[:fine_frase + 1]
    return taglio.rsplit(" ", 1)[0] + "…"


def senza_accenti(testo):
    """"L'Oréal" → "L'Oreal": senza accenti il confronto tra il nome e il titolo della pagina funziona sempre."""
    return "".join(c for c in unicodedata.normalize("NFKD", testo or "") if not unicodedata.combining(c))


def descrizione_wiki(risposta, nome):
    """Dalla ricerca di Wikipedia, le prime frasi della pagina dell'azienda.
    Come per le nuove quotazioni, la accettiamo solo se il titolo della pagina contiene il nome
    dell'azienda: la ricerca a volte trova tutt'altro."""
    chiave = mercato.nome_proprio(senza_accenti(nome))
    for pagina in ((risposta or {}).get("query") or {}).get("pages") or []:
        titolo = re.sub(r"[^a-z0-9]", "", senza_accenti(pagina.get("title") or "").lower())
        if not chiave or chiave not in titolo:
            continue
        testo = pulisci_descrizione(pagina.get("extract"))
        if len(testo) >= 30:
            return {"testo": testo, "pagina": pagina.get("title") or ""}
    return None


def numero(valore):
    if isinstance(valore, bool) or not isinstance(valore, (int, float)) or valore != valore:
        return None
    return valore


def scheda_profilo(grezzo, descrizione, fonte_descrizione, oggi, link_descrizione="", descrizione_del=None):
    """Il profilo pronto per la pagina. "grezzo" è la risposta di Finnhub (/stock/profile2), anche vuota.
    "descrizione" è il testo su cosa fa l'azienda (o None)."""
    grezzo = grezzo or {}
    industria = grezzo.get("finnhubIndustry") or ""
    anno = (grezzo.get("ipo") or "")[:4]
    sito = grezzo.get("weburl") or ""
    if sito and not sito.startswith("https://"):
        # La pagina apre solo indirizzi sicuri: "http://..." diventa "https://...", il resto si scarta
        sito = "https://" + sito[len("http://"):] if sito.startswith("http://") else ""
    capitalizzazione = numero(grezzo.get("marketCapitalization"))
    return {
        "descrizione": descrizione or None,
        "fonteDescrizione": fonte_descrizione or None,
        # Il giorno in cui la descrizione è stata presa (si richiede ogni 3 mesi: cambia di rado)
        "descrizioneDel": (descrizione_del or oggi) if descrizione else None,
        # Il link alla pagina di Wikipedia da cui viene la descrizione (solo indirizzi sicuri)
        "linkDescrizione": link_descrizione if (link_descrizione or "").startswith("https://") else None,
        "industria": industria or None,          # il settore di Finnhub, in inglese (es. "Semiconductors")
        "settore": mercato.settore_italiano(industria) if industria else None,   # uno degli 11 grandi settori
        "paese": grezzo.get("country") or None,  # sigla del paese della sede (es. "DE"): la pagina scrive il nome
        "borsa": grezzo.get("exchange") or None,
        "quotataDal": anno if anno.isdigit() else None,
        "sito": sito or None,
        # In milioni di dollari, come la dà Finnhub (della quotazione americana: indicativa)
        "capitalizzazione": round(capitalizzazione) if capitalizzazione else None,
        "logo": grezzo.get("logo") if (grezzo.get("logo") or "").startswith("https://") else None,
        "aggiornato": oggi,
    }


def scegli_concorrenti(elenco, sigla, quanti=QUANTI_CONCORRENTI):
    """I primi concorrenti dell'elenco di Finnhub, senza l'azienda stessa e senza doppioni.
    Finnhub li mette già in ordine di somiglianza."""
    scelti = []
    for altra in elenco or []:
        altra = (altra or "").strip().upper()
        if altra and altra != (sigla or "").upper() and altra not in scelti:
            scelti.append(altra)
    return scelti[:quanti]


def numeri_concorrente(metric):
    """Dai numeri di bilancio di Finnhub, i tre da confrontare (più il margine operativo):
    gli stessi campi (e lo stesso formato, frazioni) della scheda dell'analista fondamentale."""
    tondo = lambda v, cifre=4: None if v is None else round(v, cifre)
    pe = fondamentale.numero(metric, "peTTM")
    return {
        "pe": tondo(pe, 2) if pe is not None and pe > 0 else None,   # un P/E negativo (azienda in perdita) non si confronta
        "crescitaUtili": tondo(fondamentale.frazione(metric, "epsGrowthTTMYoy")),     # ultimi 12 mesi sui 12 precedenti
        "margineNetto": tondo(fondamentale.frazione(metric, "netProfitMarginTTM")),
        "margineOperativo": tondo(fondamentale.frazione(metric, "operatingMarginTTM")),
    }


def numeri_da_scheda(f):
    """Gli stessi numeri, presi dalla scheda dei fondamentali di un'azienda che seguiamo già."""
    pe = f.get("pe")
    return {"pe": pe if pe is not None and pe > 0 else None, "crescitaUtili": f.get("crescitaUtiliAnno"),
            "margineNetto": f.get("margineNetto"), "margineOperativo": f.get("margineOperativo")}
