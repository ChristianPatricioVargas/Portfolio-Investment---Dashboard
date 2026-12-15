"""
stato_sistema.py = il "QUADERNO DI BORDO" della dashboard: com'è andato l'ultimo giro su GitHub.

Lo lancia il workflow (.github/workflows/pubblica-sito.yml) alla fine di ogni giro, dopo tutti gli altri passi.
Scrive data/stato.json, che la pagina "Stato del sistema" legge per dire:
  - per ogni parte (prezzi e notizie, agenti, profili, mercato, criptovalute): l'esito dell'ultimo giro
    (ok, errore, saltato), l'ultima volta che è andata bene e l'ultima che è andata male;
  - quando sono stati aggiornati davvero i file dei dati (l'ora scritta dentro ognuno);
  - i piccoli avvisi scritti dagli agenti (es. "una criptovaluta non ha il grafico");
  - se i servizi facoltativi (riassunti con Groq, avvocato con AI) sono accesi;
  - gli ultimi 30 giri, per vedere se un problema si ripete.

Gli esiti arrivano dal workflow come variabili d'ambiente (ESITO_PREZZI=success, failure, skipped...).
Non legge niente di personale: solo i file pubblici di data/.
Se qualcosa manca (primo giro, file rotto), scrive comunque quello che sa: non deve mai far fallire il giro.
"""
import json
import os
from datetime import datetime, timezone
from pathlib import Path

CARTELLA = Path(__file__).resolve().parent.parent / "data"
GIRI_DA_TENERE = 30

# Le parti del lavoro su GitHub: la variabile con l'esito, il nome per la pagina, le fonti che usa
PASSI = {
    "prezzi": ("ESITO_PREZZI", "Prezzi, notizie e allarmi", "Yahoo Finance, Google News, Bing, ntfy"),
    "agenti": ("ESITO_AGENTI", "Agenti (analisi due volte al giorno)", "Yahoo Finance, Finnhub, Groq"),
    "profili": ("ESITO_PROFILI", "Profili e concorrenti delle aziende", "Finnhub, Wikipedia"),
    "mercato": ("ESITO_MERCATO", "Pagina Mercato", "Yahoo Finance, Finnhub, Nasdaq, BCE, Fed, Eurostat, BLS, alternative.me"),
    "cripto": ("ESITO_CRIPTO", "Criptovalute", "CoinGecko, Yahoo Finance, Wikipedia"),
}

# I file dei dati e dove tengono l'ora dell'ultimo aggiornamento
FILE_DATI = {
    "prezzi": "prezzi.json",
    "notizie": "notizie.json",
    "analisi": "analisi.json",
    "riassunti": "riassunti.json",
    "mercato": "mercato.json",
    "mappa": "mappa.json",
    "cripto": "cripto.json",
}

# Gli esiti di GitHub Actions, detti in italiano
ESITI = {"success": "ok", "failure": "errore", "cancelled": "interrotto", "skipped": "saltato"}


def leggi_json(percorso):
    try:
        with open(percorso, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def calcola_stato(precedente, esiti, dati, adesso, giro):
    """Il cuore del quaderno, senza file né rete (così si può provare con dati finti).

    precedente = il vecchio stato.json (o None); esiti = {"prezzi": "success", ...} dal workflow;
    dati = {"prezzi.json": {...contenuto...}, ...}; adesso = testo ISO dell'ora; giro = che giro era.
    """
    precedente = precedente if isinstance(precedente, dict) else {}
    vecchi_passi = precedente.get("passi") if isinstance(precedente.get("passi"), dict) else {}

    passi = {}
    for chiave, (_, nome, fonti) in PASSI.items():
        vecchio = vecchi_passi.get(chiave) if isinstance(vecchi_passi.get(chiave), dict) else {}
        esito = ESITI.get(esiti.get(chiave, ""), "saltato")
        passo = {
            "nome": nome,
            "fonti": fonti,
            "esito": esito,
            "quando": adesso if esito != "saltato" else vecchio.get("quando"),
            "ultimoOk": adesso if esito == "ok" else vecchio.get("ultimoOk"),
            "ultimoErrore": adesso if esito == "errore" else vecchio.get("ultimoErrore"),
        }
        # Un passo saltato in questo giro (es. i giri "solo cripto") tiene l'esito di quando ha lavorato davvero
        if esito == "saltato" and vecchio.get("esito") in ("ok", "errore", "interrotto"):
            passo["esito"] = vecchio["esito"]
            passo["saltatoOra"] = True
        passi[chiave] = passo

    # L'ora scritta dentro ogni file dei dati, e i piccoli avvisi che gli agenti hanno lasciato
    aggiornati = {}
    avvisi = []
    for chiave, nome_file in FILE_DATI.items():
        contenuto = dati.get(nome_file)
        if not isinstance(contenuto, dict):
            aggiornati[chiave] = None
            continue
        aggiornati[chiave] = contenuto.get("aggiornato")
        errori = contenuto.get("errori")
        if isinstance(errori, list):
            avvisi += [f"{nome_file}: {str(e)[:200]}" for e in errori[:10]]
    riassunti = dati.get("riassunti.json") if isinstance(dati.get("riassunti.json"), dict) else {}
    if riassunti.get("errore"):
        avvisi.append(f"riassunti.json: {str(riassunti['errore'])[:200]}")
    ai = dati.get("ai.json") if isinstance(dati.get("ai.json"), dict) else {}

    servizi = {
        "riassunti": {"attiva": bool(riassunti.get("attiva")), "modello": riassunti.get("modello"), "errore": riassunti.get("errore")},
        "avvocatoAi": {"attiva": bool(ai.get("attiva"))},
    }

    # La storia dei giri: il più recente per primo
    giri = precedente.get("giri") if isinstance(precedente.get("giri"), list) else []
    questo = {"quando": adesso, "giro": giro, "esiti": {k: ESITI.get(esiti.get(k, ""), "saltato") for k in PASSI}}
    giri = [questo] + [g for g in giri if isinstance(g, dict)][: GIRI_DA_TENERE - 1]

    return {
        "aggiornato": adesso,
        "giro": giro,
        "passi": passi,
        "dati": aggiornati,
        "avvisi": avvisi[:30],
        "servizi": servizi,
        "giri": giri,
    }


def che_giro(evento, giro):
    """Che giro era, da come è partito il workflow.

    evento = chi l'ha fatto partire (EVENTO: push, schedule, workflow_dispatch);
    giro = il tipo deciso in pubblica-sito.yml (GIRO: prezzi, agenti, cripto, riserva).
    Con il pulsante Run workflow (premuto a mano o dal servizio esterno cron-job.org) conta il tipo scelto.
    """
    if evento == "push":
        return "modifica al codice"
    if evento == "schedule":
        return "riserva agenti"
    if evento == "workflow_dispatch":
        return {"cripto": "solo cripto", "agenti": "agenti", "prezzi": "prezzi"}.get(giro, "a mano")
    return evento or "sconosciuto"


def main():
    adesso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    esiti = {chiave: os.environ.get(variabile, "") for chiave, (variabile, _, _) in PASSI.items()}
    dati = {nome: leggi_json(CARTELLA / nome) for nome in list(FILE_DATI.values()) + ["ai.json"]}
    precedente = leggi_json(CARTELLA / "stato.json")
    stato = calcola_stato(precedente, esiti, dati, adesso, che_giro(os.environ.get("EVENTO", ""), os.environ.get("GIRO", "")))
    with open(CARTELLA / "stato.json", "w", encoding="utf-8") as f:
        json.dump(stato, f, ensure_ascii=False, separators=(",", ":"))
    problemi = [p["nome"] for p in stato["passi"].values() if p["esito"] == "errore" and not p.get("saltatoOra")]
    print("Stato del sistema scritto." + (f" In errore: {', '.join(problemi)}." if problemi else " Nessun passo in errore."))


if __name__ == "__main__":
    main()
