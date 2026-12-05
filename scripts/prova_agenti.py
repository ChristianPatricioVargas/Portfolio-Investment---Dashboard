"""
prova_agenti.py = le PROVE AUTOMATICHE degli agenti.

Controlla che i calcoli degli agenti siano giusti, usando dati finti di cui
conosciamo già il risultato. Non usa internet e non cambia nessun file.

    python3 scripts/prova_agenti.py

Con l'opzione --dal-vivo fa anche una prova vera con Yahoo Finance su pochi titoli
(serve internet): così si vede subito se la fonte dei dati funziona ancora.

    python3 scripts/prova_agenti.py --dal-vivo
"""

import os
import sys

from agenti import avvocato, avvocato_ai, backtest, cacciatore, cripto, fondamentale, mercato, notiziario, profilo, scenari, statistiche, tecnico
from agenti.finnhub import TitoloNonCoperto
from agenti.yahoo import leggi_gruppo

OGGI = "2026-11-14"


def azienda_finta(**modifiche):
    """Una risposta di Finnhub inventata: un'azienda sana, con utili in crescita e analisti positivi.
    Le percentuali sono scritte come le scrive Finnhub: 15.0 vuol dire 15%."""
    grezzi = {
        "metric": {
            "peTTM": 20.0, "forwardPE": 16.0,
            "revenueGrowthQuarterlyYoy": 8.0, "epsGrowthQuarterlyYoy": 12.0, "epsGrowthTTMYoy": 10.0,
            "grossMarginTTM": 55.0, "operatingMarginTTM": 22.0, "netProfitMarginTTM": 15.0, "roeTTM": 18.0,
            "totalDebt/totalEquityQuarterly": 0.45,
            # capitalizzazione 50 miliardi, debito netto 5, EBITDA 5 (valore d'impresa 55 = 11 volte l'EBITDA)
            "marketCapitalization": 50000.0, "enterpriseValue": 55000.0, "evEbitdaTTM": 11.0,
        },
        "recommendation": [
            {"period": "2026-11-01", "strongBuy": 8, "buy": 10, "hold": 5, "sell": 1, "strongSell": 0},
            {"period": "2026-10-01", "strongBuy": 8, "buy": 10, "hold": 5, "sell": 1, "strongSell": 0},
        ],
        "earnings": [
            {"period": "2026-09-30", "actual": 1.4, "estimate": 1.3, "surprisePercent": 7.69},
            {"period": "2026-06-30", "actual": 1.3, "estimate": 1.2, "surprisePercent": 8.33},
        ],
        "calendar": [{"date": "2026-11-26"}, {"date": "2027-02-25"}],
        "profile": {"finnhubIndustry": "Technology", "currency": "USD", "country": "DE"},
    }
    for chiave, valore in modifiche.items():
        if chiave in grezzi:
            grezzi[chiave] = valore             # sostituisce un blocco intero (es. recommendation=[...])
        else:
            grezzi["metric"][chiave.replace("__", "/")] = valore    # oppure un singolo numero di bilancio
    return grezzi


def uguale(a, b, tolleranza=1e-6):
    return a is not None and abs(a - b) < tolleranza


# ---------- Analista fondamentale ----------

def prova_fondamentale():
    f = fondamentale.analizza(azienda_finta(), OGGI)
    assert f["pe"] == 20.0 and f["peAtteso"] == 16.0
    assert uguale(f["crescitaUtiliAttesa"], 0.25)                      # P/E 20 con gli utili di oggi, 16 con quelli attesi
    assert uguale(f["crescitaUtili"], 0.12) and uguale(f["margineNetto"], 0.15)   # percentuali → frazioni
    assert uguale(f["debitoNettoSuEbitda"], 1.0)                       # debito netto 5 miliardi su 5 di EBITDA
    assert uguale(f["debitoSuCapitale"], 0.45)
    assert f["prossimaTrimestrale"] == "2026-11-26"
    assert len(f["sorprese"]) == 2 and f["sorprese"][-1]["effettivo"] == 1.4      # la più recente per ultima
    assert (f["analisti"], f["analistiPositivi"], f["analistiNeutri"], f["analistiNegativi"]) == (24, 18, 5, 1)
    assert uguale(f["raccomandazione"], (8 * 1 + 10 * 2 + 5 * 3 + 1 * 4) / 24, 1e-2)
    assert f["target"] is None and not f["finanziario"]                # il target price gratis non c'è
    assert fondamentale.ha_dati(f)
    assert fondamentale.analizza(azienda_finta(profile={"finnhubIndustry": "Banking"}), OGGI)["finanziario"]
    # Azienda non americana: i due numeri ricavati con un calcolo restano vuoti, gli altri ci sono
    estera = fondamentale.analizza(azienda_finta(), OGGI, quotazione_estera=True)
    assert estera["crescitaUtiliAttesa"] is None and estera["debitoNettoSuEbitda"] is None
    assert uguale(estera["debitoSuCapitale"], 0.45) and uguale(estera["crescitaUtili"], 0.12)
    assert cacciatore.valuta(estera, {"dalMassimo": -0.2})["rispettati"] == 4     # i criteri usano i dati diretti


def prova_fondamentale_dati_mancanti():
    """Spesso mancano dei numeri (o sono scritti "None"): non deve rompersi niente."""
    grezzi = azienda_finta(evEbitdaTTM=None, forwardPE=None, recommendation=[], calendar=[], earnings=[{"period": "x"}])
    f = fondamentale.analizza(grezzi, OGGI)
    assert f["debitoNettoSuEbitda"] is None and f["crescitaUtiliAttesa"] is None
    assert f["analisti"] is None and f["raccomandazione"] is None and f["sorprese"] == []
    assert f["prossimaTrimestrale"] is None
    assert not fondamentale.ha_dati(fondamentale.analizza({}, OGGI))   # risposta vuota
    # Più cassa che debiti: il valore d'impresa è più basso della capitalizzazione
    assert fondamentale.analizza(azienda_finta(enterpriseValue=45000.0), OGGI)["debitoNettoSuEbitda"] < 0


# ---------- Analista tecnico ----------

def giorni_finti(quanti):
    """Una lista di giorni consecutivi che finisce il 13 novembre 2026."""
    from datetime import date, timedelta
    fine = date(2026, 11, 13)
    return [(fine - timedelta(days=quanti - 1 - i)).isoformat() for i in range(quanti)]


def prova_tecnico_medie_e_rsi():
    assert tecnico.media_mobile([1, 2, 3, 4], 2) == [None, 1.5, 2.5, 3.5]
    assert tecnico.rsi(list(range(1, 40))) == 100.0                    # sale sempre: RSI al massimo
    assert uguale(tecnico.rsi(list(range(40, 1, -1))), 0.0)            # scende sempre: RSI a zero
    # Esempio classico del libro di Wilder (l'inventore dell'RSI): il risultato noto è circa 70,5
    wilder = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42, 45.84, 46.08,
              45.89, 46.03, 45.61, 46.28, 46.28]
    assert abs(tecnico.rsi(wilder) - 70.46) < 0.1, tecnico.rsi(wilder)


def prova_tecnico_scheda():
    # Un titolo che sale per 250 giorni da 100 a 200 e poi scende a 150 in 50 giorni
    valori = [100 + 100 * i / 249 for i in range(250)] + [200 - 50 * (i + 1) / 50 for i in range(50)]
    scheda, serie = tecnico.analizza(giorni_finti(300), valori, "EUR")
    assert scheda["massimo52"] == 200.0 and uguale(scheda["dalMassimo"], -0.25)
    assert scheda["sopraMm50"] is False                 # è sotto la media degli ultimi 50 giorni
    assert scheda["rsi"] < 30                           # 50 giorni di ribassi
    assert scheda["resistenze"] and scheda["resistenze"][-1]["prezzo"] == 200.0   # il picco è una resistenza
    assert len(serie["giorni"]) == 252 == len(serie["prezzo"]) == len(serie["mm200"])
    assert "RSI basso" in scheda["frase"] and "25% dal massimo" in scheda["frase"]
    assert tecnico.analizza(giorni_finti(30), valori[:30]) == (None, None)        # troppo pochi dati


def prova_tecnico_candele():
    giorno = lambda g: int(__import__("datetime").datetime(2026, 11, g, 12, tzinfo=__import__("datetime").timezone.utc).timestamp())
    grafico = {"meta": {"gmtoffset": 3600}, "timestamp": [giorno(10), giorno(11), giorno(12)],
               "indicators": {"quote": [{"open": [10, 11, 12], "high": [11, 12.5, 13], "low": [9.5, 10.8, 11.9],
                                          "close": [11, 12, 12.4], "volume": [100, None, 300]}]}}
    c = tecnico.candele(grafico, ["2026-11-10", "2026-11-11", "2026-11-12"])
    assert c["da"] == 0 and c["apertura"] == [10.0, 11.0, 12.0] and c["massimo"][1] == 12.5 and c["volume"] == [100, 0, 300]
    assert tecnico.candele(grafico, ["2026-11-09", "2026-11-10"]) is None        # manca un giorno: niente candele


def prova_tecnico_storia():
    giorno = lambda g: int(__import__("datetime").datetime(2026, 11, g, 12, tzinfo=__import__("datetime").timezone.utc).timestamp())
    grafico = {"meta": {"gmtoffset": 3600, "currency": "EUR"}, "timestamp": [giorno(10), giorno(11), giorno(12), giorno(13)],
               "indicators": {"quote": [{"open": [10, None, 12, 13], "high": [11, 12.5, 13, 14], "low": [9.5, 10.8, 11.9, 12],
                                          "close": [9.876543, 12, None, 13.456], "volume": [100, None, 300, 5]}]}}
    s = tecnico.storia(grafico)
    assert s["giorni"] == ["2026-11-10", "2026-11-11", "2026-11-13"]          # il 12 non ha chiusura: saltato
    assert s["chiusura"] == [9.8765, 12.0, 13.46] and s["valuta"] == "EUR"     # sotto 10: 4 decimali, sopra: 2
    assert s["apertura"] == [10.0, None, 13.0] and s["massimo"][1] is None     # l'11 manca l'apertura: candela piatta
    assert s["volume"] == [100, 0, 5]
    giorni, valori = tecnico.ultimi_anni(giorni_finti(900), list(range(900)))
    assert giorni[0] == "2024-11-14" and len(giorni) == len(valori) == 730     # ultimi 2 anni di calendario


def prova_tecnico_livelli():
    # Il prezzo rimbalza tre volte su 90 e viene respinto tre volte da 110
    onda = [100, 104, 108, 110, 108, 104, 100, 96, 92, 90, 92, 96] * 3 + [100, 101, 101, 101, 101, 101, 101]
    supporti, resistenze = tecnico.livelli(onda, 101)
    assert supporti[0] == {"prezzo": 90.0, "tocchi": 3}, supporti
    # Il primo picco a 110 è troppo vicino all'inizio per essere contato (servono 5 giorni prima)
    assert resistenze[0] == {"prezzo": 110.0, "tocchi": 2}, resistenze


# ---------- Cacciatore ----------

def prova_cacciatore():
    # L'azienda finta: utili attesi +25%, debito 1×EBITDA, 18 analisti positivi su 24 (75%). Il calo viene dalla tecnica.
    f = fondamentale.analizza(azienda_finta(), OGGI)
    esito = cacciatore.valuta(f, {"dalMassimo": -0.23})
    assert esito["rispettati"] == 4, esito
    assert esito["motivo"].startswith("-23% dal massimo"), esito["motivo"]
    assert "18 analisti su 24 sono positivi (75%)" in esito["motivo"]
    assert 0 < esito["punteggio"] <= 100

    # Poco calo: il primo criterio non è rispettato
    poco_calo = cacciatore.valuta(f, {"dalMassimo": -0.02})
    assert poco_calo["rispettati"] == 3 and poco_calo["criteri"][0]["ok"] is False

    # Troppo debito: debito netto 30 miliardi su 5 di EBITDA
    debito = cacciatore.valuta(fondamentale.analizza(azienda_finta(enterpriseValue=80000.0, evEbitdaTTM=16.0), OGGI), None)
    assert debito["criteri"][2]["ok"] is False and "debito alto" in debito["criteri"][2]["testo"]

    # Analisti divisi: solo 10 positivi su 24 → il quarto criterio non è rispettato
    freddi = azienda_finta(recommendation=[{"period": "2026-11-01", "strongBuy": 2, "buy": 8, "hold": 12, "sell": 2, "strongSell": 0}])
    assert cacciatore.valuta(fondamentale.analizza(freddi, OGGI), None)["criteri"][3]["ok"] is False

    # Pochi analisti: il giudizio non conta
    pochi = azienda_finta(recommendation=[{"period": "2026-11-01", "strongBuy": 2, "buy": 1, "hold": 0, "sell": 0, "strongSell": 0}])
    assert cacciatore.valuta(fondamentale.analizza(pochi, OGGI), None)["criteri"][3]["ok"] is False

    # Se un giorno la fonte desse il target price, il quarto criterio userebbe quello
    con_target = dict(f, potenziale=0.25)
    assert "target medio di 24 analisti a +25%" in cacciatore.valuta(con_target, None)["criteri"][3]["testo"]

    # Senza fondamentali resta il solo criterio del calo, preso dall'analisi tecnica
    solo_tecnica = cacciatore.valuta(None, {"dalMassimo": -0.3})
    assert solo_tecnica["rispettati"] == 1 and [c["ok"] for c in solo_tecnica["criteri"]] == [True, None, None, None]

    # Dati mancanti: né sì né no
    assert cacciatore.valuta({}, None)["rispettati"] == 0
    assert cacciatore.valuta({}, None)["criteri"][1]["ok"] is None


def prova_classifica():
    scheda = lambda gruppo, rispettati, punteggio: {"gruppo": gruppo, "cacciatore": {"rispettati": rispettati, "punteggio": punteggio}}
    schede = {"A": scheda("watchlist", 4, 50), "B": scheda("watchlist", 4, 80), "C": scheda("watchlist", 3, 90),
              "D": scheda("portafoglio", 4, 99), "E": scheda("watchlist", 2, 99), "F": {"gruppo": "watchlist"}}
    assert cacciatore.classifica(schede) == (["B", "A"], ["C"])     # solo watchlist, dal punteggio più alto


def prova_watchlist():
    """La watchlist nel repository deve essere scritta bene: niente doppioni, ogni voce completa."""
    import json
    from pathlib import Path
    cartella = Path(__file__).resolve().parent.parent / "data"
    watchlist = json.loads((cartella / "watchlist.json").read_text(encoding="utf-8"))
    sigle = [t["ticker"] for t in watchlist]
    assert len(sigle) == len(set(sigle)), "doppioni nella watchlist"
    assert all(t.get("nome") and t.get("area") in ("Europa", "USA", "Asia") for t in watchlist)
    americane = [t["usa"] for t in watchlist if t.get("usa")]
    assert len(americane) == len(set(americane)), "due titoli con la stessa sigla americana"
    assert len(americane) >= len(watchlist) - 5, "troppi titoli senza sigla americana: resterebbero senza fondamentali"


# ---------- Avvocato del diavolo ----------

def tipi(campanelli):
    return [c["titolo"] for c in campanelli]


def prova_avvocato_azienda_sana():
    """L'azienda finta è sana: l'unico campanello è la trimestrale del 26 novembre (tra 12 giorni)."""
    scheda = {"tipo": "Azione", "fondamentali": fondamentale.analizza(azienda_finta(), OGGI),
              "tecnica": {"sopraMm200": True}}
    assert tipi(avvocato.controlla(scheda, [], OGGI)) == ["Trimestrale in arrivo"]
    assert avvocato.controlla(scheda, [], "2026-10-01") == []          # a ottobre la trimestrale è lontana


def prova_avvocato_campanelli():
    grezzi = azienda_finta(
        epsGrowthQuarterlyYoy=-30.0, forwardPE=25.0,                   # utili in calo, e attesi in calo
        enterpriseValue=80000.0, evEbitdaTTM=16.0,                     # debito netto 6 volte l'EBITDA
        recommendation=[{"period": "2026-11-01", "strongBuy": 0, "buy": 4, "hold": 10, "sell": 8, "strongSell": 2},
                        {"period": "2026-10-01", "strongBuy": 2, "buy": 8, "hold": 10, "sell": 4, "strongSell": 0}],
        earnings=[{"period": "2026-09-30", "actual": 1.0, "estimate": 1.3}, {"period": "2026-06-30", "actual": 1.3, "estimate": 1.2}])
    scheda = {"tipo": "Azione", "fondamentali": fondamentale.analizza(grezzi, OGGI),
              "tecnica": {"sopraMm200": False, "incrocio": "ribasso"}}
    notizie = [{"titolo": "Azienda Finta: indagine dell'antitrust"}, {"titolo": "Azienda Finta taglia le stime per il 2027"},
               {"titolo": "A causa del maltempo slitta la presentazione"}]
    trovati = avvocato.controlla(scheda, notizie, OGGI)
    for atteso in ["Utili attesi in calo", "Utili in calo", "Trimestrale sotto le attese", "Debito alto",
                   "Analisti più freddi", "Pochi analisti positivi", "Analisti freddi",
                   "Sotto la media a 200 giorni", "Trimestrale in arrivo", "Notizie da leggere"]:
        assert atteso in tipi(trovati), f"manca: {atteso} in {tipi(trovati)}"
    assert trovati[0]["livello"] == "alto" and trovati[-1]["livello"] == "medio"   # prima i più gravi
    notizia = next(c for c in trovati if c["tipo"] == "notizie")
    assert notizia["livello"] == "alto" and "maltempo" not in notizia["testo"]      # "a causa di" non è una causa legale


def prova_avvocato_target_e_etf():
    storia = avvocato.aggiorna_storia_target({"2026-01-01": 50.0, "2026-10-14": 100.0}, 93.0, OGGI)
    assert list(storia) == ["2026-10-14", "2026-11-14"]                           # i target troppo vecchi spariscono
    assert uguale(avvocato.variazione_target(storia, OGGI), -0.07)
    assert avvocato.variazione_target({"2026-11-12": 100.0, OGGI: 80.0}, OGGI) is None   # storia troppo corta
    # Un ETF non ha fondamentali: contano solo tecnica e notizie
    etf = {"tipo": "ETF", "tecnica": {"sopraMm200": False}}
    assert tipi(avvocato.controlla(etf, [], OGGI)) == ["Sotto la media a 200 giorni"]


# ---------- Avvocato con AI (con un Claude finto: nessuna chiamata vera, nessuna spesa) ----------

class ClaudeFinto:
    """Si comporta come la libreria di Anthropic, ma risponde sempre la stessa cosa e conta le chiamate."""

    def __init__(self, motivo="end_turn"):
        import json
        from types import SimpleNamespace as Oggetto
        self.richieste = []
        testo = json.dumps({"sintesi": "Quadro misto.", "pro": ["Conti solidi"], "contro": ["Utili in calo"],
                            "daVerificare": ["La guidance è confermata?"]})
        self.risposta = Oggetto(stop_reason=motivo, content=[Oggetto(type="thinking"), Oggetto(type="text", text=testo)],
                                usage=Oggetto(input_tokens=2000, output_tokens=1500))
        crea = lambda **richiesta: self.richieste.append(richiesta) or self.risposta
        self.messages = Oggetto(create=crea)
        self.beta = Oggetto(messages=Oggetto(create=crea))


def prova_ai_spenta_senza_chiave():
    os.environ.pop("ANTHROPIC_API_KEY", None)
    stato = avvocato_ai.lavora({}, ["A"], {"A": {"nome": "A"}}, {}, OGGI)
    assert stato["attiva"] is False and stato["analisi"] == {}


def prova_ai_freni():
    try:
        import anthropic   # noqa: F401  (serve la libreria vera per riconoscere gli errori)
    except ImportError:
        print("    (libreria anthropic non installata: prova saltata)")
        return
    for nome in ("AI_MODELLO", "AI_CHIAMATE_AL_GIORNO", "AI_BUDGET_MENSILE_USD"):
        os.environ.pop(nome, None)
    schede = {t: {"nome": t, "campanelli": []} for t in "ABCDEF"}
    finto = ClaudeFinto()

    # 1. Limite giornaliero: 6 titoli da analizzare, ma al massimo 4 chiamate al giorno
    stato = avvocato_ai.lavora({}, list("ABCDEF"), schede, {}, OGGI, cliente=finto)
    assert len(finto.richieste) == 4 and sorted(stato["analisi"]) == list("ABCD")
    assert stato["analisi"]["A"]["contro"] == ["Utili in calo"] and stato["analisi"]["A"]["modello"] == "claude-opus-5-5"
    # 2000 token in ingresso a 4 $ + 1500 in uscita a 20 $ al milione = 0,038 $ a chiamata
    assert uguale(stato["spesa"]["2026-11"], 4 * 0.038, 1e-3)
    # La richiesta: modello predefinito, riserva attiva, risposta in formato fisso, nessun dato personale possibile
    richiesta = finto.richieste[0]
    assert richiesta["model"] == "claude-opus-5-5" and richiesta["fallbacks"] == "default"
    assert richiesta["output_config"]["format"]["type"] == "json_schema"

    # 2. Lo stesso giorno non riparte: il limite di oggi è già raggiunto
    stato = avvocato_ai.lavora(stato, list("ABCDEF"), schede, {}, OGGI, cliente=finto)
    assert len(finto.richieste) == 4

    # 3. Il giorno dopo fa solo i titoli mancanti: quelli già analizzati e non cambiati si saltano
    stato = avvocato_ai.lavora(stato, list("ABCDEF"), schede, {}, "2026-11-15", cliente=finto)
    assert len(finto.richieste) == 6 and sorted(stato["analisi"]) == list("ABCDEF")
    stato = avvocato_ai.lavora(stato, list("ABCDEF"), schede, {}, "2026-11-16", cliente=finto)
    assert len(finto.richieste) == 6
    # ...ma se arriva una notizia nuova su A, A viene rifatto
    stato = avvocato_ai.lavora(stato, list("ABCDEF"), schede, {"A": [{"titolo": "Novità"}]}, "2026-11-17", cliente=finto)
    assert len(finto.richieste) == 7

    # 4. Tetto mensile: con 0,10 $ di budget non parte nemmeno una chiamata (una può costare fino a 0,12 $)
    os.environ["AI_BUDGET_MENSILE_USD"] = "0.10"
    finto2 = ClaudeFinto()
    stato2 = avvocato_ai.lavora({}, list("ABC"), schede, {}, OGGI, cliente=finto2)
    assert finto2.richieste == [] and stato2["analisi"] == {}
    os.environ.pop("AI_BUDGET_MENSILE_USD")

    # 5. Risposta rifiutata o tagliata: non viene salvata, ma la spesa viene contata
    rifiuto = ClaudeFinto(motivo="refusal")
    stato3 = avvocato_ai.lavora({}, ["A"], schede, {}, OGGI, cliente=rifiuto)
    assert stato3["analisi"] == {} and stato3["spesa"]["2026-11"] > 0

    # 6. Un modello economico senza riserva usa la chiamata normale
    os.environ["AI_MODELLO"] = "claude-haiku-5-5"
    economico = ClaudeFinto()
    stato4 = avvocato_ai.lavora({}, ["A"], schede, {}, OGGI, cliente=economico)
    assert "fallbacks" not in economico.richieste[0] and stato4["spesa"]["2026-11"] < 0.002
    os.environ.pop("AI_MODELLO")


# ---------- La pagina Mercato: la mappa ----------

def prova_mercato_elenchi():
    # S&P 500: il punto della sigla diventa trattino per Yahoo, ma resta per Finnhub; il settore si traduce
    testo = ("Symbol,Security,GICS Sector,GICS Sub-Industry\n"
             "AAPL,Apple Inc.,Information Technology,Tech Hardware\n"
             "BRK.B,Berkshire Hathaway,Financials,Multi-Sector Holdings\n"
             ",riga vuota,,\n")
    elenco = mercato.leggi_sp500(testo)
    assert [v["ticker"] for v in elenco] == ["AAPL", "BRK-B"]
    assert elenco[1]["usa"] == "BRK.B" and elenco[0]["settore"] == "Tecnologia" and elenco[1]["settore"] == "Finanza"

    # Euro Stoxx 50: la tabella di Wikipedia, con celle su righe diverse e comandi da pulire
    wiki = ('intro\n{| class="wikitable" id="constituents"\n! Ticker !! Main listing !! Name !! Form !! Office !! Sector\n'
            '|-\n| ADS.DE || [[Xetra]] || [[Adidas]] || AG || {{Flagicon|Germany}} Herzogenaurach || Consumer Discretionary\n'
            '|-\n| SU.PA\n| Euronext\n| [[Schneider Electric|Schneider]]\n| SE\n| Rueil\n| Industrials\n'
            '|-\n| sbagliata || x || y || z || w || Energy\n|}\naltro testo')
    elenco = mercato.leggi_eurostoxx50(wiki, {"SU.PA": "SBGSY-PROVA"})
    assert [v["ticker"] for v in elenco] == ["ADS.DE", "SU.PA"]
    assert elenco[0]["nome"] == "Adidas" and elenco[0]["usa"] == "ADDYY" and elenco[0]["settore"] == "Beni voluttuari"
    assert elenco[1]["nome"] == "Schneider" and elenco[1]["usa"] == "SBGSY-PROVA" and elenco[1]["settore"] == "Industria"
    assert mercato.leggi_eurostoxx50("pagina senza tabella") == []

    # I settori di Finnhub finiscono negli stessi 11 grandi settori; quelli sconosciuti in "Altro"
    assert mercato.settore_italiano("Semiconductors") == "Tecnologia"
    assert mercato.settore_italiano("Banking") == "Finanza"
    assert mercato.settore_italiano("Qualcosa di nuovo") == mercato.ALTRO


def prova_mercato_nasdaq():
    # L'elenco del Nasdaq: capitalizzazione in dollari → miliardi; la barra delle classi diventa punto; i vuoti si saltano
    risposta = {"data": {"rows": [
        {"symbol": "AAPL", "marketCap": "5167353275560.00"},
        {"symbol": "BRK/B", "marketCap": "1278072050993.00"},
        {"symbol": "VUOTA", "marketCap": ""},
        {"symbol": "STRANA", "marketCap": "NA"},
    ]}}
    assert mercato.leggi_nasdaq(risposta) == {"AAPL": 5167.4, "BRK.B": 1278.1}
    assert mercato.leggi_nasdaq({}) == {}


def prova_mercato_variazioni():
    # 300 sedute: dal 2 gennaio 2025, un giorno di Borsa dopo l'altro, prezzo che sale di 1 al giorno
    from datetime import datetime, timedelta, timezone
    inizio = datetime(2025, 1, 2, 21, tzinfo=timezone.utc)
    giorni, tempi = [], []
    giorno = inizio
    while len(tempi) < 300:
        if giorno.weekday() < 5:
            tempi.append(int(giorno.timestamp()))
            giorni.append(giorno.date())
        giorno += timedelta(days=1)
    chiusure = [100.0 + i for i in range(300)]
    chiusure[150] = None                       # un buco nei dati di Yahoo non deve rompere i conti
    v = mercato.variazioni(tempi, chiusure)
    assert v["giorno"] == giorni[-1].isoformat() and v["prezzo"] == 399
    assert uguale(v["oggi"], round(399 / 398 - 1, 5)) and uguale(v["settimana"], round(399 / 394 - 1, 5))
    assert uguale(v["mese"], round(399 / 378 - 1, 5)) and len(v["linea"]) == mercato.PUNTI_LINEA
    # Da inizio anno: rispetto all'ultima chiusura dell'anno prima
    ultima_2025 = max(i for i, g in enumerate(giorni) if g.year == 2025)
    assert uguale(v["anno"], round(399 / chiusure[ultima_2025] - 1, 5))
    # Pochi dati: niente variazioni lunghe, ma niente errori
    corto = mercato.variazioni(tempi[-3:], [10, 11, 12])
    assert corto["settimana"] is None and corto["anno"] is None and uguale(corto["oggi"], round(12 / 11 - 1, 5))
    assert mercato.variazioni([], []) is None


def prova_mercato_riquadri():
    # Il profilo di Finnhub: la capitalizzazione arriva in milioni, la teniamo in miliardi
    profilo = mercato.profilo_breve({"marketCapitalization": 2_500_000, "logo": "https://logo/x.png",
                                     "finnhubIndustry": "Technology"}, OGGI)
    assert profilo == {"cap": 2500.0, "logo": "https://logo/x.png", "industria": "Technology", "giorno": OGGI}
    scheda = mercato.scheda_mappa({"ticker": "AAPL", "nome": "Apple", "settore": "Tecnologia", "usa": "AAPL"},
                                  {"prezzo": 10, "oggi": 0.01}, profilo)
    assert scheda["cap"] == 2500.0 and scheda["logo"] and scheda["oggi"] == 0.01 and "industria" not in scheda
    # Senza profilo e senza prezzo il riquadro c'è lo stesso (grandezza media, cerchio con l'iniziale)
    vuota = mercato.scheda_mappa({"ticker": "X", "nome": "X", "settore": ""}, None, None)
    assert vuota == {"nome": "X", "settore": mercato.ALTRO}

    # Yahoo risponde ai gruppi di 20 titoli in due forme diverse: le leggiamo tutte e due
    nuova = {"AAPL": {"timestamp": [1, 2], "close": [10, 11]}, "nota": "non è un titolo"}
    vecchia = {"spark": {"result": [{"symbol": "SAP.DE", "response": [
        {"timestamp": [1, 2], "indicators": {"quote": [{"close": [5, 6]}]}}]}]}}
    assert leggi_gruppo(nuova) == {"AAPL": {"tempi": [1, 2], "chiusure": [10, 11]}}
    assert leggi_gruppo(vecchia) == {"SAP.DE": {"tempi": [1, 2], "chiusure": [5, 6]}}


# ---------- La pagina Mercato: paura e avidità, numeri dell'economia ----------

def prova_mercato_paura():
    # Mercato calmo e in salita: indice 10% sopra la sua media, VIX più basso del solito, tutti i titoli ai massimi
    salita = [100 + i * 0.1 for i in range(250)]
    vix = [20.0] * 249 + [14.0]
    titoli = [[50 + i * 0.2 for i in range(250)] for _ in range(60)]
    p = mercato.paura_azioni(salita, vix, titoli)
    assert len(p["pezzi"]) == 4 and p["valore"] >= 76 and p["umore"] == "Avidità estrema"
    assert {x["chiave"]: x["valore"] for x in p["pezzi"]}["massimi"] == 100

    # Mercato in caduta: indice sotto la media, VIX che schizza, titoli ai minimi
    discesa = [125 - i * 0.1 for i in range(250)]
    titoli_giu = [[90 - i * 0.2 for i in range(250)] for _ in range(60)]
    p = mercato.paura_azioni(discesa, [15.0] * 249 + [30.0], titoli_giu)
    assert p["valore"] < 25 and p["umore"] == "Paura estrema"

    # Una settimana fa: si tolgono le ultime 5 sedute (qui il VIX era ancora normale)
    prima = mercato.paura_azioni(discesa, [15.0] * 245 + [30.0] * 5, titoli_giu, indietro=5)
    assert prima["valore"] > p["valore"]

    # Senza i titoli (meno di 50) restano due pezzi su quattro: troppo pochi, nessun numero
    assert mercato.paura_azioni(salita, vix, []) is None
    assert mercato.umore(50) == "Neutrale" and mercato.umore(None) is None

    # Le criptovalute: dal più recente al più vecchio, con la parola tradotta
    giorni = [{"value": str(20 + i), "value_classification": "Fear", "timestamp": str(1_790_000_000 - i * 86400)}
              for i in range(31)]
    c = mercato.paura_cripto({"data": giorni})
    assert c["valore"] == 20 and c["umore"] == "Paura" and c["ieri"] == 21 and c["settimana"] == 27 and c["mese"] == 50
    assert mercato.paura_cripto({"data": []}) is None


def prova_mercato_macro():
    bce = mercato.leggi_bce("KEY,TIME_PERIOD,OBS_VALUE\nFM.DFR,2026-06-17,2.25\nFM.DFR,2026-09-16,2.5\n")
    assert bce == {"valore": 2.5, "data": "2026-09-16", "prima": 2.25}
    assert mercato.leggi_bce("KEY,TIME_PERIOD,OBS_VALUE\n") is None

    fed = mercato.leggi_fed({"refRates": [{"effectiveDate": "2026-11-24", "percentRate": 3.88,
                                           "targetRateFrom": 3.75, "targetRateTo": 4.0}]})
    assert fed == {"da": 3.75, "a": 4.0, "effettivo": 3.88, "data": "2026-11-24"}
    assert mercato.leggi_fed({}) is None

    euro = mercato.leggi_eurostat({"value": {"0": 3.8, "1": 4.0},
                                   "dimension": {"time": {"category": {"index": {"2026-09": 0, "2026-10": 1}}}}})
    assert euro == {"valore": 4.0, "mese": "2026-10", "prima": 3.8}

    # USA: l'inflazione è la crescita dell'indice rispetto allo stesso mese dell'anno prima.
    # Ottobre 2025 manca (succede): ottobre 2026 non si può calcolare, si usa settembre.
    dati = [{"year": "2026", "period": "M10", "value": "340"}, {"year": "2026", "period": "M09", "value": "330"},
            {"year": "2026", "period": "M08", "value": "320"}, {"year": "2025", "period": "M09", "value": "300"},
            {"year": "2025", "period": "M08", "value": "300"}, {"year": "2025", "period": "M13", "value": "999"}]
    usa = mercato.leggi_bls({"Results": {"series": [{"data": dati}]}})
    assert usa == {"valore": 10.0, "mese": "2026-09", "prima": 6.7}
    assert mercato.leggi_bls({"status": "errore"}) is None

    # L'indice dei prezzi dell'area euro, mese per mese (per il guadagno "reale" della pagina Strumenti).
    # Un mese senza valore (l'ultimo, non ancora pubblicato) si salta
    tempi = {f"2025-{m:02d}": m - 1 for m in range(1, 13)} | {"2026-01": 12, "2026-02": 13}
    valori = {str(i): 100.0 + i for i in range(13)}
    indice = mercato.leggi_indice_prezzi({"value": valori, "dimension": {"time": {"category": {"index": tempi}}}})
    assert indice["ultimo"] == "2026-01" and indice["mesi"]["2025-01"] == 100.0 and "2026-02" not in indice["mesi"]
    assert list(indice["mesi"])[0] == "2025-01" and indice["base"] == "2015 = 100"
    assert mercato.leggi_indice_prezzi({"value": {"0": 1.0}, "dimension": {"time": {"category": {"index": {"2025-01": 0}}}}}) is None

    # Le riunioni della BCE: solo quelle sui tassi con la conferenza stampa (il giorno della decisione)
    voce = lambda giorno, testo: f"<dt> \n{giorno}\n</dt>\n<dd>\n{testo}<br>\n</dd>"
    pagina = "".join([
        voce("16/12/2026", "Governing Council of the ECB: monetary policy meeting in Frankfurt (Day 1)"),
        voce("17/12/2026", "Governing Council of the ECB: monetary policy meeting in Frankfurt (Day 2), followed by press conference"),
        voce("24/02/2027", "Governing Council of the ECB: non-monetary policy meeting (virtual)"),
        voce("18/03/2027", "Governing Council: monetary policy meeting, followed by press conference"),
        voce("29/04/2027", "Governing Council: monetary policy meeting (Day 2), followed by <b>press conference</b>"),
    ])
    assert mercato.leggi_riunioni_bce(pagina)["date"] == ["2026-12-17", "2027-03-18", "2027-04-29"]
    assert mercato.leggi_riunioni_bce("<html>pagina cambiata</html>") is None      # meno di 3 date: meglio niente
    # Le riunioni della Fed: l'ultimo giorno di ogni riunione, anche a cavallo di due mesi; le straordinarie si saltano
    riunione = lambda mese, giorni: (f'<div class="fomc-meeting__month col-xs-5"><strong>{mese}</strong></div>'
                                     f'<div class="fomc-meeting__date col-xs-4">{giorni}</div>')
    pagina = ("<h4>2026 FOMC Meetings</h4>" + riunione("January", "27-28") + riunione("March", "17-18*")
              + riunione("Apr/May", "30-1") + riunione("August", "5 (unscheduled)")
              + "<h4>2027 FOMC Meetings</h4>" + riunione("January", "26-27"))
    assert mercato.leggi_riunioni_fed(pagina)["date"] == ["2026-01-28", "2026-03-18", "2026-05-01", "2027-01-27"]
    assert mercato.leggi_riunioni_fed("") is None


# ---------- La pagina Mercato: le nuove quotazioni ----------

def calendario_finto():
    """Un calendario delle quotazioni inventato, nella forma di Finnhub (/calendar/ipo)."""
    voce = lambda nome, sigla, data, valore, stato="expected": {
        "name": nome, "symbol": sigla, "date": data, "exchange": "NASDAQ Global", "price": "15.00-17.00",
        "numberOfShares": 1e7, "totalSharesValue": valore, "status": stato}
    return [
        voce("Gigante Pagamenti Inc", "GIGA", "2026-11-20", 2.5e9, "priced"),   # grande per la raccolta
        voce("Famosa Bevande Corp", "FAMO", "2026-11-28", 3e8),                 # grande per le notizie
        voce("Acme AI Labs Inc", "ACME", "2026-12-02", 1.2e8),                  # piccola, intelligenza artificiale (dal nome)
        voce("Scudo Systems Inc", "SCUD", "2026-12-03", 9e7),                   # piccola, difesa (dal settore di Finnhub)
        voce("Panetteria Rossi Inc", "PANE", "2026-12-04", 5e7),                # piccola, settore che non seguiamo
        voce("Futuro Acquisition Corp", "FUTU", "2026-12-04", 2e9),             # SPAC: saltata anche se grande
        voce("Ritirata Energy Inc", "RITI", "2026-12-05", 5e8, "withdrawn"),    # ritirata
        voce("Troppo Lontana Tech", "LONT", "2027-02-01", 5e9),                 # fuori dal periodo
    ]


def prova_mercato_quotazioni():
    assert mercato.settore_seguito("Thai Food Co") is None and mercato.settore_seguito("Acme AI Labs") == "Intelligenza artificiale"
    assert mercato.settore_seguito("Qualcosa", "Aerospace & Defense") == "Difesa"
    assert mercato.e_spac("Futuro Acquisition Corp") and not mercato.e_spac("Acme AI Labs")

    dettagli = {"FAMO": {"notizie": 25}, "SCUD": {"industria": "Aerospace & Defense", "descrizione": "Fa scudi"}}
    scelte = mercato.scegli_quotazioni(calendario_finto(), dettagli, OGGI)
    assert [q["sigla"] for q in scelte] == ["GIGA", "FAMO", "ACME", "SCUD"]
    assert [q["tipo"] for q in scelte] == ["grande", "grande", "piccola", "piccola"]
    assert scelte[0]["motivo"] == "raccoglie 2,5 miliardi di dollari" and scelte[1]["motivo"].startswith("molto seguita")
    assert scelte[3]["settore"] == "Difesa" and scelte[3]["descrizione"] == "Fa scudi"

    # Wikipedia: la descrizione vale solo se la pagina trovata è proprio quella dell'azienda
    giusta = {"query": {"pages": [{"title": "Figma", "description": "editor grafico collaborativo online", "extract": "..."}]}}
    sbagliata = {"query": {"pages": [{"title": "NVIDIA", "description": "azienda di processori"}]}}
    assert mercato.descrizione_wiki(giusta, "Figma Inc") == "Editor grafico collaborativo online"
    assert mercato.descrizione_wiki(sbagliata, "CoreWeave Inc") is None
    assert mercato.descrizione_wiki({}, "Figma Inc") is None
    corta = {"query": {"pages": [{"title": "Figma", "description": "app", "extract": "figma è un'applicazione web per il design."}]}}
    assert mercato.descrizione_wiki(corta, "Figma") == "Figma è un'applicazione web per il design."


class FinnhubFinto:
    """Un Finnhub inventato per le quotazioni: conta le richieste, senza internet."""
    def __init__(self):
        self.richieste = []

    def quotazioni(self, da, a):
        self.richieste.append(("calendario", da, a))
        return calendario_finto()

    def profilo(self, sigla):
        self.richieste.append(("profilo", sigla))
        if sigla == "SCUD":
            return {"finnhubIndustry": "Aerospace & Defense"}
        raise TitoloNonCoperto(sigla)

    def notizie(self, sigla, da, a):
        self.richieste.append(("notizie", sigla))
        return [{}] * (30 if sigla == "FAMO" else 1)


def prova_mercato_quotazioni_giro():
    import aggiorna_mercato
    cercate = []
    vera = aggiorna_mercato.cerca_descrizione
    aggiorna_mercato.cerca_descrizione = lambda nome: (cercate.append(nome) or ("Riga di prova", "Wikipedia"))
    try:
        finto, archivio, errori = FinnhubFinto(), {}, []
        scelte = aggiorna_mercato.aggiorna_quotazioni(finto, archivio, OGGI, errori)
        assert [q["sigla"] for q in scelte] == ["GIGA", "FAMO", "ACME", "SCUD"] and errori == []
        assert all(q["descrizione"] == "Riga di prova" for q in scelte) and len(cercate) == 4
        # Settore e notizie solo per le candidate: niente SPAC né ritirate (5 su 8 nel periodo, più quella lontana)
        sigle_chieste = {r[1] for r in finto.richieste if r[0] == "profilo"}
        assert "FUTU" not in sigle_chieste and "RITI" not in sigle_chieste and "PANE" in sigle_chieste

        # Il giro dopo, lo stesso giorno: niente richieste nuove di settore, notizie e descrizioni
        prima = len(finto.richieste)
        aggiorna_mercato.aggiorna_quotazioni(finto, archivio, OGGI, errori)
        assert len(finto.richieste) == prima + 1 and len(cercate) == 4   # solo il calendario
    finally:
        aggiorna_mercato.cerca_descrizione = vera

# ---------- Il biografo: il profilo dell'azienda ----------

def prova_profilo():
    # Wikipedia: si accetta solo la pagina che ha il nome dell'azienda nel titolo; le parentesi spariscono
    risposta = {"query": {"pages": [{"title": "Samsung Electronics", "extract":
                "La Samsung Electronics Co. Ltd. (삼성전자?, Samseong Jeonja) è una società sudcoreana di elettronica (fondata nel 1969)."}]}}
    trovata = profilo.descrizione_wiki(risposta, "Samsung Electronics")
    assert trovata["testo"] == "La Samsung Electronics Co. Ltd. è una società sudcoreana di elettronica."
    assert trovata["pagina"] == "Samsung Electronics"
    sbagliata = {"query": {"pages": [{"title": "FTSE MIB", "extract": "Il FTSE MIB è il principale indice della Borsa Italiana."}]}}
    assert profilo.descrizione_wiki(sbagliata, "Airbus") is None
    # I nomi con gli accenti (L'Oréal) si riconoscono lo stesso
    oreal = {"query": {"pages": [{"title": "L'Oréal", "extract": "L'Oréal è un'azienda francese di cosmetici, la più grande al mondo."}]}}
    assert profilo.descrizione_wiki(oreal, "L'Oréal")["testo"].startswith("L'Oréal è")
    # Un testo lungo si taglia alla fine di una frase
    lungo = "Prima frase abbastanza lunga da contare qualcosa nel conto dei caratteri, " * 3 + ". " + "Seconda frase. " * 40
    assert profilo.pulisci_descrizione(lungo).endswith(".") and len(profilo.pulisci_descrizione(lungo)) <= profilo.LUNGHEZZA_DESCRIZIONE
    # Il profilo di Finnhub: anno di quotazione, sito sicuro, settore in italiano
    scheda = profilo.scheda_profilo({"finnhubIndustry": "Semiconductors", "country": "DE", "exchange": "OTC",
                                     "ipo": "2000-03-14", "weburl": "http://www.infineon.com/", "marketCapitalization": 51234.7,
                                     "logo": "https://static.finnhub.io/logo.png"}, "Fa semiconduttori.", "Wikipedia", OGGI)
    assert scheda["quotataDal"] == "2000" and scheda["sito"] == "https://www.infineon.com/"
    assert scheda["settore"] == mercato.settore_italiano("Semiconductors") and scheda["capitalizzazione"] == 51235
    assert scheda["descrizione"] == "Fa semiconduttori." and scheda["aggiornato"] == OGGI
    # Profilo vuoto (ETF): niente errori, solo campi vuoti
    vuoto = profilo.scheda_profilo({}, None, None, OGGI)
    assert vuoto["settore"] is None and vuoto["sito"] is None and vuoto["quotataDal"] is None
    # Si rinnova dopo una settimana
    assert profilo.da_aggiornare(None, OGGI)
    assert not profilo.da_aggiornare({"aggiornato": "2026-11-10"}, OGGI)
    assert profilo.da_aggiornare({"aggiornato": "2026-11-07"}, OGGI)


class FinnhubConcorrentiFinto:
    """Un Finnhub inventato per i concorrenti: ricorda quali numeri gli sono stati chiesti."""
    def __init__(self):
        self.chiesti = []

    def concorrenti(self, sigla):
        return [sigla, "BBB", "CCC", "AAA", "DDD", "EEE", "FFF"]

    def numeri(self, sigla):
        self.chiesti.append(sigla)
        if sigla == "DDD":
            raise TitoloNonCoperto("DDD non coperto")
        return {"peTTM": -5.0 if sigla == "CCC" else 18.5, "epsGrowthTTMYoy": 12.0, "netProfitMarginTTM": 21.0,
                "operatingMarginTTM": 30.0}


def prova_concorrenti():
    import aggiorna_analisi
    assert profilo.scegli_concorrenti(["SAP", "ORCL", "orcl", "", "CRM", "INTU", "ADBE", "NOW"], "SAP") == ["ORCL", "CRM", "INTU", "ADBE"]
    numeri = profilo.numeri_concorrente({"peTTM": 25.123, "epsGrowthTTMYoy": -8.0, "netProfitMarginTTM": 15.0})
    assert numeri == {"pe": 25.12, "crescitaUtili": -0.08, "margineNetto": 0.15, "margineOperativo": None}
    # Un'azienda in perdita ha un P/E negativo: non si confronta
    assert profilo.numeri_concorrente({"peTTM": -3.0})["pe"] is None
    # AAA la seguiamo già (watchlist): i suoi numeri vengono dalla scheda, senza chiederli a Finnhub
    conosciute = {"AAA": {"nome": "Azienda A", "ticker": "AAA.DE",
                          "numeri": profilo.numeri_da_scheda({"pe": 30.0, "crescitaUtiliAnno": 0.2, "margineNetto": 0.1, "margineOperativo": 0.2})},
                  "BBB": {"nome": "Azienda B"}}
    finto = FinnhubConcorrentiFinto()
    risultato = aggiorna_analisi.cerca_concorrenti(finto, "SAP", conosciute, OGGI)
    assert [c["sigla"] for c in risultato["elenco"]] == ["BBB", "CCC", "AAA", "DDD"]
    assert finto.chiesti == ["BBB", "CCC", "DDD"]          # AAA no: la conoscevamo già
    b, c, a, d = risultato["elenco"]
    assert b["nome"] == "Azienda B" and b["pe"] == 18.5 and uguale(b["crescitaUtili"], 0.12) and uguale(b["margineNetto"], 0.21)
    assert c["pe"] is None and c["nome"] is None
    assert a["ticker"] == "AAA.DE" and a["pe"] == 30.0
    assert d["pe"] is None and d["margineNetto"] is None     # non coperto: riga senza numeri, nessun errore
    # Un secondo titolo con gli stessi concorrenti non richiede di nuovo i numeri (restano in memoria per il giro)
    aggiorna_analisi.cerca_concorrenti(finto, "XYZ", conosciute, OGGI)
    assert finto.chiesti == ["BBB", "CCC", "DDD"]


# ---------- Lo statistico ----------

def prova_volatilita():
    import random
    caso = random.Random(7)
    giorni = [f"{2024 + i // 336}-{1 + i // 28 % 12:02d}-{1 + i % 28:02d}" for i in range(600)]
    # L'indice si muove a caso; il titolo fa esattamente il doppio di ogni movimento dell'indice
    indice, titolo = [100.0], [50.0]
    for _ in giorni[1:]:
        r = caso.gauss(0, 0.01)
        indice.append(indice[-1] * (1 + r))
        titolo.append(titolo[-1] * (1 + 2 * r))
    v = statistiche.volatilita(giorni, titolo, giorni, indice)
    assert v["rapporto"] == 2.0 and v["beta"] == 2.0 and v["sedute"] == statistiche.SEDUTE_ANNO
    assert uguale(v["titolo"], 2 * v["indice"], 1e-3) and 0.10 < v["indice"] < 0.22   # circa 1% al giorno = 16% all'anno
    assert v["a"] == giorni[-1] and v["nomeIndice"] == "FTSE All-World"
    # Festività diverse: i giorni che mancano a uno dei due vengono saltati, senza errori
    v2 = statistiche.volatilita(giorni[::2], titolo[::2], giorni, indice)
    assert v2["sedute"] == statistiche.SEDUTE_ANNO and v2["rapporto"] > 1.5
    # Il beta settimanale: con meno di 40 settimane non c'è
    assert statistiche.volatilita(giorni[-150:], titolo[-150:], giorni, indice)["beta"] is None
    # Troppi pochi giorni: niente numero
    assert statistiche.volatilita(giorni[:50], titolo[:50], giorni, indice) is None



def prova_stagionalita():
    from datetime import datetime, timezone
    # Un titolo finto dal 2014: sale del 2% a gennaio e scende dell'1% a settembre, gli altri mesi è fermo.
    # Yahoo segna ogni mese con la mezzanotte del primo giorno nell'ora della Borsa (qui Francoforte, 23:00 UTC del giorno prima)
    tempi, prezzi, prezzo = [], [], 100.0
    for anno in range(2014, 2027):
        for mese in range(1, 13):
            if (anno, mese) > (2026, 12):
                break
            prezzo *= 1.02 if mese == 1 else 0.99 if mese == 9 else 1.0
            tempi.append(int(datetime(anno, mese, 1, tzinfo=timezone.utc).timestamp()) - 3600)
            prezzi.append(prezzo)
    grafico = {"timestamp": tempi, "indicators": {"quote": [{"close": [p * 2 for p in prezzi]}], "adjclose": [{"adjclose": prezzi}]}}
    mesi = statistiche.chiusure_mensili(grafico)
    assert "2014-01" in mesi and "2013-12" not in mesi and mesi["2014-01"] == prezzi[0]   # le chiusure aggiustate, nel mese giusto
    s = statistiche.stagionalita(mesi, "2026-12-01")
    gennaio, settembre, marzo = s["mesi"][0], s["mesi"][8], s["mesi"][2]
    assert uguale(gennaio["media"], 0.02) and gennaio["salito"] == 10 and gennaio["anni"] == 10
    assert uguale(settembre["media"], -0.01) and settembre["salito"] == 0 and uguale(settembre["mediana"], -0.01)
    assert uguale(marzo["media"], 0.0) and marzo["salito"] == 0
    # Il mese in corso (dicembre 2026) non conta: dicembre ha i 10 anni dal 2016 al 2025
    assert s["mesi"][11]["anni"] == 10 and s["a"] == "2026-11" and s["da"] == "2016-12" and s["calcolata"] == "2026-12"
    # Un titolo quotato da 3 anni: troppo pochi per la stagionalità
    recenti = {m: v for m, v in mesi.items() if m >= "2024-01"}
    assert statistiche.stagionalita(recenti, "2026-12-01") is None



def prova_dividendi():
    from datetime import datetime, timezone
    momento = lambda giorno: int(datetime.strptime(giorno, "%Y-%m-%d").replace(hour=7, tzinfo=timezone.utc).timestamp())
    # Gli eventi come li manda Yahoo: alle 7 UTC, cioè alle 8 a Francoforte (gmtoffset 3600)
    grafico = {"meta": {"gmtoffset": 3600}, "events": {
        "dividends": {"1": {"amount": 2.2, "date": momento("2024-05-16")}, "2": {"amount": 2.35, "date": momento("2025-05-14")},
                      "3": {"amount": 2.5, "date": momento("2026-05-06")}, "4": {"amount": 0, "date": momento("2026-06-01")}},
        "splits": {"1": {"date": momento("2024-06-10"), "numerator": 10.0, "denominator": 1.0, "splitRatio": "10:1"}}}}
    storia, split = statistiche.eventi(grafico)
    assert storia == [{"data": "2024-05-16", "importo": 2.2}, {"data": "2025-05-14", "importo": 2.35}, {"data": "2026-05-06", "importo": 2.5}]
    assert split == [{"data": "2024-06-10", "da": 1.0, "a": 10.0}]
    assert statistiche.unisci_split(split, [{"data": "2019-01-02", "da": 1, "a": 2}], split)[0]["data"] == "2019-01-02"
    # Una volta all'anno: il prossimo è stimato un anno dopo l'ultimo, con lo stesso importo
    d = statistiche.dividendi(storia, "2026-12-01", "EUR", 189.0)
    assert d["frequenza"] == 1 and d["ultimi12"] == 2.5 and uguale(d["rendimento"], 2.5 / 189, 1e-4)
    assert d["prossimo"]["data"] == "2027-05-06" and d["prossimo"]["importo"] == 2.5 and d["prossimo"]["stima"] is True
    # Ogni 3 mesi: il prossimo è quello di febbraio, con l'ultimo importo (non quello di un anno fa)
    trimestrali = [{"data": g, "importo": v} for g, v in [("2025-11-12", 0.25), ("2026-02-11", 0.26), ("2026-05-12", 0.26),
                                                          ("2026-08-11", 0.26), ("2026-11-10", 0.27)]]
    d = statistiche.dividendi(trimestrali, "2026-12-01")
    assert d["frequenza"] == 4 and d["prossimo"]["data"] == "2027-02-11" and d["prossimo"]["importo"] == 0.27
    assert uguale(d["ultimi12"], 0.26 + 0.26 + 0.26 + 0.27)
    # Un dividendo appena oltre i 12 mesi non fa sembrare 3 i dividendi di chi ne paga 4
    a_cavallo = [{"data": g, "importo": 0.5} for g in ("2024-12-02", "2025-03-14", "2025-06-13", "2025-09-15", "2025-11-30",
                                                       "2026-03-13", "2026-06-12", "2026-09-15")]
    assert statistiche.dividendi(a_cavallo, "2026-12-01")["frequenza"] == 4
    # Acconto e saldo diversi (due volte l'anno): il prossimo prende l'importo dello stesso periodo dell'anno prima
    semestrali = [{"data": "2025-12-03", "importo": 1.0}, {"data": "2026-06-02", "importo": 3.0}]
    d = statistiche.dividendi(semestrali, "2026-11-20")
    assert d["prossimo"]["data"] == "2026-12-03" and d["prossimo"]["importo"] == 1.0
    # Una data stimata appena passata (l'annuncio può slittare) resta prevista per qualche giorno
    assert statistiche.dividendi(semestrali, "2026-12-08")["prossimo"]["data"] == "2026-12-03"
    # Un'azienda che non paga più da oltre un anno, o un ETF ad accumulazione: nessuna stima
    assert statistiche.dividendi([{"data": "2024-05-02", "importo": 1.0}], "2026-12-01")["prossimo"] is None
    vuoto = statistiche.dividendi([], "2026-12-01")
    assert vuoto["frequenza"] == 0 and vuoto["prossimo"] is None and vuoto["ultimi12"] is None



# ---------- Il cronista: riassunti delle notizie con l'AI di GitHub ----------

def notizie_finte(quante, inizio=0):
    return [{"titolo": f"Notizia numero {i}", "fonte": "Giornale", "link": f"https://esempio.it/{i}", "data": "2026-11-13T08:00:00Z"}
            for i in range(inizio, inizio + quante)]


def prova_cronista():
    import json as _json
    from agenti import groq
    domande = []
    def ai_finta(messaggi):
        domande.append(messaggi)
        return _json.dumps({"riassunto": "L'azienda ha presentato i conti del trimestre, con ricavi in crescita."})
    titoli = {"A.DE": {"nome": "Azienda A", "tipo": "Azione"}, "E.DE": {"nome": "ETF Mondo", "tipo": "ETF"}, "Z": {"nome": "Zeta", "tipo": "Azione"}}
    notizie = {"A.DE": notizie_finte(20), "E.DE": notizie_finte(2), "Z": [{"titolo": "Senza link sicuro", "link": "http://x"}]}
    stato = notiziario.lavora({}, titoli, notizie, "2026-11-14T12:00:00Z", chiedi=ai_finta, pausa=0)
    assert len(domande) == 2 and sorted(stato["titoli"]) == ["A.DE", "E.DE"]     # Z non ha notizie valide
    testo = domande[0][1]["content"]
    assert "Azienda A" in testo and "15. Notizia numero 14" in testo and "Notizia numero 15" not in testo   # al massimo 15
    assert "l'ETF ETF Mondo" in domande[1][1]["content"]
    assert "consigli" in domande[0][0]["content"] and stato["chiamate"] == {"2026-11-14": 2} and stato["attiva"] is True
    assert stato["titoli"]["A.DE"]["riassunto"].startswith("L'azienda ha presentato")
    # Le notizie importanti: si ricordano con il link; numeri inesistenti, doppioni e tipi inventati si scartano
    risposta = _json.dumps({"riassunto": "Conti del trimestre e nuovo amministratore delegato per l'azienda.",
                            "importanti": [{"n": 2, "tipo": "trimestrale"}, {"n": 2, "tipo": "dirigenti"}, {"n": 4, "tipo": "Dirigenti"},
                                           {"n": 99, "tipo": "trimestrale"}, {"n": 1, "tipo": "gossip"}, {"n": True, "tipo": "indagine"}]})
    letto = notiziario.leggi_risposta(risposta, notizie_finte(5))
    assert letto["importanti"] == [{"link": "https://esempio.it/1", "tipo": "trimestrale"}, {"link": "https://esempio.it/3", "tipo": "dirigenti"}]
    assert len(letto["valutate"]) == 5
    assert "previsioni" in domande[0][0]["content"] and '"importanti"' in domande[0][0]["content"]
    assert stato["titoli"]["A.DE"]["importanti"] == [] and len(stato["titoli"]["A.DE"]["valutate"]) == 15
    # Stesse notizie: nessuna nuova domanda. Notizie cambiate: una sola domanda, per quel titolo
    stato = notiziario.lavora(stato, titoli, notizie, "2026-11-14T21:00:00Z", chiedi=ai_finta, pausa=0)
    assert len(domande) == 2
    notizie["E.DE"] = notizie_finte(3, 50)
    stato = notiziario.lavora(stato, titoli, notizie, "2026-11-14T21:00:00Z", chiedi=ai_finta, pausa=0)
    assert len(domande) == 3 and stato["chiamate"] == {"2026-11-14": 3}
    # Le risposte con consigli, vuote o senza JSON si scartano (e resta il riassunto di prima)
    assert notiziario.leggi_risposta('{"riassunto": "Titolo in calo: forse è il momento di comprare."}') is None
    assert notiziario.leggi_risposta("non so") is None and notiziario.leggi_risposta('{"riassunto": ""}') is None
    assert notiziario.leggi_risposta('Ecco: {"riassunto": "Nominato un nuovo consiglio di amministrazione dopo le dimissioni del presidente."}')
    lungo = notiziario.leggi_risposta(_json.dumps({"riassunto": "parola " * 80}))
    assert len(lungo["riassunto"]) <= notiziario.LUNGHEZZA_MASSIMA and lungo["riassunto"].endswith("…")
    notizie["A.DE"] = notizie_finte(4, 100)
    vecchio = stato["titoli"]["A.DE"]
    stato = notiziario.lavora(stato, titoli, notizie, "2026-11-15T12:00:00Z", chiedi=lambda m: '{"riassunto": "Da vendere subito, conviene."}', pausa=0)
    assert stato["titoli"]["A.DE"] == vecchio
    # GitHub dice "basta" (limite gratuito): ci si ferma, i riassunti di prima restano, la pagina lo sa
    def ai_chiusa(messaggi):
        raise groq.AiNonDisponibile("limite raggiunto")
    notizie["A.DE"], notizie["E.DE"] = notizie_finte(2, 200), notizie_finte(2, 300)
    stato = notiziario.lavora(stato, titoli, notizie, "2026-11-16T12:00:00Z", chiedi=ai_chiusa, pausa=0)
    assert stato["errore"] == "limite raggiunto" and stato["chiamate"] == {"2026-11-16": 1}
    assert sorted(stato["titoli"]) == ["A.DE", "E.DE"]
    # Limite giornaliero: oltre MASSIMO_AL_GIORNO domande non se ne fanno
    molti = {f"T{i}": {"nome": f"T{i}", "tipo": "Azione"} for i in range(notiziario.MASSIMO_AL_GIORNO + 5)}
    domande.clear()
    stato = notiziario.lavora({}, molti, {t: notizie_finte(1, i) for i, t in enumerate(molti)}, "2026-11-17T12:00:00Z", chiedi=ai_finta, pausa=0)
    assert len(domande) == notiziario.MASSIMO_AL_GIORNO
    # Senza chiave (es. in locale) il cronista resta spento e tiene quello che c'era
    # (la chiave vera, se c'è, si rimette a posto subito dopo: serve alla prova dal vivo)
    gettone = os.environ.pop("GROQ_API_KEY", None)
    try:
        spento = notiziario.lavora({"titoli": {"A.DE": vecchio}}, titoli, notizie, "2026-11-18T12:00:00Z")
    finally:
        if gettone is not None:
            os.environ["GROQ_API_KEY"] = gettone
    assert spento["attiva"] is False and spento["titoli"] == {"A.DE": vecchio}
    prova_eventi_cronista()


def prova_eventi_cronista():
    """Gli eventi futuri trovati nelle notizie (Calendario): date vere e future, notizie che esistono,
    niente consigli; restano anche quando le notizie cambiano, finché la data non passa."""
    import json as _json
    from datetime import date
    oggi = date(2026, 12, 5)
    risposta = _json.dumps({"riassunto": "Il capo dell'azienda sarà ascoltato dal Senato americano sui chip.",
                            "eventi": [{"n": 1, "data": "2026-12-10", "evento": "Il CEO testimonia al Senato USA"},
                                       {"n": 1, "data": "2026-12-10", "evento": "Il CEO testimonia al Senato USA"},   # doppione
                                       {"n": 2, "data": "2026-11-20", "evento": "Assemblea degli azionisti"},         # già passato
                                       {"n": 9, "data": "2026-12-20", "evento": "Evento di una notizia che non c'è"},
                                       {"n": 3, "data": "2026-13-45", "evento": "Data impossibile da leggere"},
                                       {"n": 3, "data": "2029-01-01", "evento": "Troppo lontano per essere vero"},
                                       {"n": 4, "data": "2027-01-15", "evento": "Momento giusto per comprare le azioni"},
                                       {"n": 2, "data": "2027-02-03", "evento": "Assemblea straordinaria degli azionisti"}]})
    letto = notiziario.leggi_risposta(risposta, notizie_finte(5), oggi)
    assert [e["data"] for e in letto["eventi"]] == ["2026-12-10", "2027-02-03"], letto["eventi"]
    assert letto["eventi"][0]["link"] == "https://esempio.it/0" and letto["eventi"][0]["fonte"] == "Giornale"
    assert '"eventi"' in notiziario.ISTRUZIONI
    # Un evento resta anche quando le notizie della settimana cambiano; sparisce quando la data è passata
    titoli = {"N": {"nome": "Nvidia", "tipo": "Azione"}}
    stato = notiziario.lavora({}, titoli, {"N": notizie_finte(3)}, "2026-12-05T12:00:00Z", chiedi=lambda m: risposta, pausa=0)
    assert len(stato["titoli"]["N"]["eventi"]) == 2
    senza = _json.dumps({"riassunto": "Nuovi chip presentati dall'azienda alla fiera di Las Vegas."})
    stato = notiziario.lavora(stato, titoli, {"N": notizie_finte(3, 40)}, "2026-12-08T12:00:00Z", chiedi=lambda m: senza, pausa=0)
    assert [e["data"] for e in stato["titoli"]["N"]["eventi"]] == ["2026-12-10", "2027-02-03"]
    stato = notiziario.lavora(stato, titoli, {"N": notizie_finte(3, 40)}, "2026-12-11T12:00:00Z", chiedi=lambda m: senza, pausa=0)
    assert [e["data"] for e in stato["titoli"]["N"]["eventi"]] == ["2027-02-03"]



def prova_groq():
    """Il fattorino dell'AI di Groq, con un finto server: scelta del modello, richiesta giusta,
    secondo tentativo senza formato JSON, chiave rifiutata, rimandi (la chiave non li segue), risposte strane."""
    import io
    import json as _json
    import urllib.error
    from agenti import groq
    # La scelta del modello: quello imposto se esiste, poi i preferiti, mai uno per la voce o la moderazione
    assert groq.scegli_modello(["whisper-large-v3", "openai/gpt-oss-20b", "llama-3.1-8b-instant"]) == "llama-3.1-8b-instant"
    assert groq.scegli_modello(["whisper-large-v3", "openai/gpt-oss-20b"], "qwen/qwen3-32b") == "openai/gpt-oss-20b"
    assert groq.scegli_modello(["nuovo-modello-x", "llama-guard-4"], "nuovo-modello-x") == "nuovo-modello-x"
    assert groq.scegli_modello(["whisper-large-v3", "playai-tts"]) is None
    richieste = []
    def finto_server(richiesta, timeout=None):
        corpo = _json.loads(richiesta.data) if richiesta.data else None
        richieste.append((richiesta, corpo))
        if richiesta.full_url.endswith("/models"):
            return io.BytesIO(_json.dumps({"data": [{"id": "openai/gpt-oss-20b", "active": True},
                                                    {"id": "llama-3.1-8b-instant", "active": False}]}).encode())
        if "response_format" in corpo:
            raise urllib.error.HTTPError(richiesta.full_url, 400, "formato non accettato", {}, io.BytesIO(b""))
        return io.BytesIO(_json.dumps({"choices": [{"message": {"content": '{"riassunto": "ok"}'}}]}).encode())
    originale = groq.apri
    groq.apri = finto_server
    try:
        assert groq.modelli("chiave-finta") == ["openai/gpt-oss-20b"]          # quelli non attivi non contano
        testo = groq.chiedi([{"role": "user", "content": "ciao"}], "chiave-finta", "openai/gpt-oss-20b")
    finally:
        groq.apri = originale
    assert testo == '{"riassunto": "ok"}'
    assert [r.full_url for r, _ in richieste] == ["https://api.groq.com/openai/v1/models"] + ["https://api.groq.com/openai/v1/chat/completions"] * 2
    richiesta, corpo = richieste[1]
    assert richiesta.get_method() == "POST" and richiesta.get_header("Authorization") == "Bearer chiave-finta"
    assert corpo["model"] == "openai/gpt-oss-20b" and corpo["reasoning_effort"] == "low" and corpo["max_tokens"] >= 1500
    assert "response_format" not in richieste[2][1]                       # il secondo tentativo, senza formato JSON

    def errore_atteso(server, parola):
        groq.apri = server
        try:
            groq.chiedi([{"role": "user", "content": "ciao"}], "chiave-finta", "llama-3.1-8b-instant")
            assert False, "doveva fermarsi"
        except groq.AiNonDisponibile as errore:
            assert "chiave-finta" not in str(errore) and parola in str(errore), str(errore)
        finally:
            groq.apri = originale
    errore = lambda codice, intestazioni=None: (lambda r, timeout=None: (_ for _ in ()).throw(
        urllib.error.HTTPError(r.full_url, codice, "errore", intestazioni or {}, io.BytesIO(b""))))
    errore_atteso(errore(401), "GROQ_API_KEY")
    errore_atteso(errore(429), "limite")
    errore_atteso(errore(307, {"Location": "https://sito-strano.example/"}), "rimanda")
    errore_atteso(errore(500), "500")
    errore_atteso(lambda r, timeout=None: io.BytesIO(b"OK"), "formato inatteso")


def prova_biografo_wikipedia():
    """Il biografo: la descrizione di Wikipedia si riusa per 3 mesi; se Wikipedia dice "rallenta" si aspetta e si riprova."""
    import io
    import json as _json
    import urllib.error
    import aggiorna_analisi
    richieste, attese = [], []
    risposte = []
    def finta_scarica(indirizzo):
        richieste.append(indirizzo)
        risposta = risposte.pop(0)
        if isinstance(risposta, Exception):
            raise risposta
        return _json.dumps(risposta)
    originali = aggiorna_analisi.scarica_testo, aggiorna_analisi.time.sleep
    aggiorna_analisi.scarica_testo, aggiorna_analisi.time.sleep = finta_scarica, attese.append
    try:
        pagina = {"query": {"pages": [{"title": "Azienda Alfa", "extract": "Azienda Alfa è un'azienda che produce cose utili da molti anni."}]}}
        rallenta = urllib.error.HTTPError("https://it.wikipedia.org", 429, "troppe richieste", {"Retry-After": "7"}, io.BytesIO(b""))
        # 1. "Rallenta" (429) e poi risponde: si aspettano i 7 secondi chiesti e la descrizione arriva
        risposte[:] = [rallenta, pagina]
        voce = {"ticker": "ALFA.DE", "nome": "Azienda Alfa", "tipo": "Azione", "gruppo": "portafoglio", "usa": ""}
        schede = {"ALFA.DE": {}}
        aggiorna_analisi.aggiorna_profili(None, [voce], schede, "2026-11-14", [])
        p = schede["ALFA.DE"]["profilo"]
        assert p["descrizione"].startswith("Azienda Alfa") and p["descrizioneDel"] == "2026-11-14" and 7 in attese
        # 2. Una settimana dopo il profilo si rinnova, ma la descrizione (meno di 3 mesi) no: nessuna richiesta a Wikipedia
        richieste.clear()
        aggiorna_analisi.aggiorna_profili(None, [voce], schede, "2026-11-22", [])
        assert richieste == [] and schede["ALFA.DE"]["profilo"]["aggiornato"] == "2026-11-22"
        assert schede["ALFA.DE"]["profilo"]["descrizioneDel"] == "2026-11-14"
        # 3. Dopo 3 mesi la descrizione si richiede
        risposte[:] = [pagina]
        aggiorna_analisi.aggiorna_profili(None, [voce], schede, "2027-02-20", [])
        assert len(richieste) == 1 and schede["ALFA.DE"]["profilo"]["descrizioneDel"] == "2027-02-20"
        # 4. Wikipedia insiste con "rallenta": si tiene la descrizione di prima e si riprova al giro dopo
        nuova = {"ALFA.DE": {}}
        risposte[:] = [rallenta, rallenta]
        aggiorna_analisi.aggiorna_profili(None, [voce], nuova, "2026-11-14", [])
        assert nuova["ALFA.DE"]["profilo"]["aggiornato"] is None     # None = da rifare al prossimo giro
    finally:
        aggiorna_analisi.scarica_testo, aggiorna_analisi.time.sleep = originali


# ---------- Il confronto tra settori (pagina Strumenti) ----------

def prova_settori():
    from datetime import datetime, timezone
    # Un anno e qualche giorno di Borsa, un giorno ogni 1,45 giorni di calendario (circa 260 sedute in 375 giorni)
    inizio = datetime(2025, 11, 20, tzinfo=timezone.utc).timestamp()
    tempi = [int(inizio + i * 1.45 * 86400) for i in range(260)]
    salita = [100.0 + i for i in range(260)]                      # sale sempre di 1 al giorno
    serie = {"XDWT.DE": {"tempi": tempi, "chiusure": salita},
             "XDWH.DE": {"tempi": tempi[-30:], "chiusure": salita[-30:]},     # solo 30 giorni: niente 3 mesi né anno
             "XDWF.DE": {"tempi": [], "chiusure": []}}                         # nessun prezzo: si salta
    elenco = mercato.settori(serie)
    assert [e["sigla"] for e in elenco] == ["XDWT.DE", "XDWH.DE"] and not elenco[0]["riferimento"]
    serie["VWCE.DE"] = {"tempi": tempi, "chiusure": salita}
    assert mercato.settori(serie)[-1]["riferimento"] is True and mercato.settori(serie)[-1]["settore"] == "Tutto il mondo"
    t = elenco[0]
    assert t["settore"] == "Tecnologia" and t["prezzo"] == 359.0
    assert uguale(t["oggi"], 359 / 358 - 1, 1e-5) and uguale(t["treMesi"], 359 / (359 - 63) - 1, 1e-5)
    assert uguale(t["unAnno"], 359 / 100 - 1, 1e-5) and t["anno"] is not None
    assert elenco[1]["treMesi"] is None and elenco[1]["unAnno"] is None and elenco[1]["mese"] is not None
    # Gli 11 settori sono quelli della mappa, scritti uguali
    assert {s for _, s, _ in mercato.SETTORI_ETF} == set(mercato.SETTORI.values())


# ---------- Il simulatore delle crisi (pagina Strumenti) ----------

def prova_crisi():
    from datetime import date, timedelta
    giorni = [(date(2007, 10, 1) + timedelta(days=i)).isoformat() for i in range(0, 5500)]
    giorni = [g for g in giorni if g <= "2022-10-31"]
    # Indice in dollari: 100, poi 50 durante il 2008 (−50%); il cambio euro/dollaro passa da 1,5 a 1,25
    # → in euro l'indice va da 66,67 a 40: −40%
    def indice(g):
        return 50.0 if "2008-01-01" <= g <= "2009-03-09" else 80.0 if "2020-03-01" <= g <= "2020-03-23" else 100.0
    def cambio(g):
        return 1.25 if g >= "2008-01-01" else 1.5
    elenco = scenari.cadute_indice(giorni, [indice(g) for g in giorni], giorni, [cambio(g) for g in giorni])
    per_chiave = {c["chiave"]: c for c in elenco}
    assert uguale(per_chiave["2008"]["indice"], -0.4) and uguale(per_chiave["2020"]["indice"], -0.2)
    assert per_chiave["2022"]["indice"] == 0 and per_chiave["2008"]["da"] == "2007-10-31"
    # Un titolo quotato solo dal 2015: il 2008 manca (None), il 2020 è reale (−30%)
    recenti = [g for g in giorni if g >= "2015-06-01"]
    prezzi = [70.0 if "2020-03-01" <= g <= "2020-03-23" else 100.0 for g in recenti]
    reali = scenari.crisi_titolo(recenti, prezzi)
    assert reali["2008"] is None and uguale(reali["2020"], -0.3) and reali["2022"] == 0
    voci = scenari.voci_titolo(reali, 1.5, elenco)
    assert voci["2020"] == {"variazione": -0.3, "come": "reale"}
    assert voci["2008"]["come"] == "stima" and uguale(voci["2008"]["variazione"], -0.6) and voci["2008"]["beta"] == 1.5
    # Senza beta il titolo si muove come l'indice, e lo si dice; una stima non scende mai sotto −95%
    assert scenari.voci_titolo({}, None, elenco)["2008"]["senzaBeta"] is True
    assert scenari.voci_titolo({}, 5.0, elenco)["2008"]["variazione"] == -0.95
    # Una festività all'inizio della crisi: vale l'ultimo prezzo prima (entro una settimana)
    assert uguale(scenari.variazione(["2020-02-17", "2020-03-23"], [100.0, 60.0], "2020-02-19", "2020-03-23"), -0.4)
    assert scenari.variazione(["2020-01-02", "2020-03-23"], [100.0, 60.0], "2020-02-19", "2020-03-23") is None
    # L'indice di Yahoo: la data si legge senza fuso orario (mezzanotte UTC = quel giorno)
    grafico = {"timestamp": [1584921600], "indicators": {"quote": [{"close": [1602.1]}]}, "meta": {"gmtoffset": -14400}}
    assert scenari.chiusure_indice(grafico) == (["2020-03-23"], [1602.1])


def prova_crisi_direttore():
    import aggiorna_analisi

    class YahooFinto:
        def __init__(self):
            self.chiesti = []

        def tra_date(self, ticker, da, a):
            self.chiesti.append(ticker)
            if ticker == "NUOVO.DE":
                raise ValueError("nessun dato")
            # 1° ottobre 2007 e 9 marzo 2009, mezzanotte UTC: prezzo da 100 a 50
            return {"timestamp": [1191196800, 1193788800, 1236556800], "meta": {"gmtoffset": 0},
                    "indicators": {"quote": [{"close": [1.0, 100.0, 50.0]}]}}

    yahoo = YahooFinto()
    schede = {"VECCHIO.DE": {"gruppo": "portafoglio", "volatilita": {"beta": 1.2}},
              "NUOVO.DE": {"gruppo": "portafoglio"}, "ALTRO.DE": {"gruppo": "watchlist", "crisi": {"x": 1}}}
    errori = []
    crisi = aggiorna_analisi.aggiorna_crisi(yahoo, None, schede, errori)
    assert errori == [] and crisi["versione"] == scenari.VERSIONE and len(crisi["elenco"]) == 3
    assert uguale(schede["VECCHIO.DE"]["crisi"]["voci"]["2008"]["variazione"], -0.5)
    assert schede["NUOVO.DE"]["crisi"]["voci"]["2008"]["come"] == "stima"     # non quotato: stima con beta 1
    assert "crisi" not in schede["ALTRO.DE"]                                  # solo i titoli del portafoglio
    # Al giro dopo si richiede solo il titolo che non aveva risposto: il passato degli altri non cambia
    yahoo.chiesti.clear()
    aggiorna_analisi.aggiorna_crisi(yahoo, crisi, schede, errori)
    assert yahoo.chiesti == ["NUOVO.DE"]


# ---------- La prova del cacciatore sul passato (pagina Strumenti) ----------

def giorni_di_borsa(quanti, inizio="2022-01-03"):
    """Giorni dal lunedì al venerdì, uno dopo l'altro (come i giorni di Borsa, senza le feste)."""
    from datetime import date, timedelta
    giorno, elenco = date.fromisoformat(inizio), []
    while len(elenco) < quanti:
        if giorno.weekday() < 5:
            elenco.append(giorno.isoformat())
        giorno += timedelta(days=1)
    return elenco


def prova_backtest():
    giorni = giorni_di_borsa(800)
    # A: 100 per 300 giorni, poi crolla a 80 (−20%), poi dal giorno 400 sale a 120.
    # B: sempre 100, non scende mai: nessun segnale, ma conta nella media della lista.
    a = [100.0 if i < 300 else 80.0 if i < 400 else 120.0 for i in range(800)]
    b = [100.0] * 800
    mondo = [100.0 + i * 0.1 for i in range(800)]
    risultato = backtest.prova({"A": (giorni, a), "B": (giorni, b)}, (giorni, mondo), {}, 0.15, "2025-01-31")
    calo = risultato["gruppi"][0]
    # Il primo segnale è l'ultimo giorno del mese in cui A è crollata; poi al massimo uno ogni 6 mesi
    fine_mesi = backtest.fine_mese(giorni)
    primo = next(i for i in fine_mesi if i >= 300)
    segnali = [e for e in risultato["esempi"] if e["sigla"] == "A"]
    assert segnali[-1]["giorno"] == giorni[primo] and uguale(segnali[-1]["calo"], -0.2)
    date_segnali = sorted(giorni.index(e["giorno"]) for e in segnali)
    assert all(dopo - prima >= backtest.PAUSA_SEGNALI for prima, dopo in zip(date_segnali, date_segnali[1:]))
    assert all(e["sigla"] == "A" and e["seiMesi"] for e in risultato["esempi"])   # B non dà mai segnali
    # Sei mesi dopo il primo segnale A vale 120: +50%; la lista in media (A +50%, B 0%) +25%
    voce = segnali[-1]["seiMesi"]
    assert uguale(voce["titolo"], 0.5) and uguale(voce["lista"], 0.25)
    # 6 mesi esatti sul calendario: il FTSE All-World si misura fino all'ultima chiusura entro quel giorno
    arrivo = backtest.piu_mesi(giorni[primo], 6)
    fine = max(i for i, g in enumerate(giorni) if g <= arrivo)
    assert uguale(voce["mondo"], mondo[fine] / mondo[primo] - 1, 1e-4)
    # Mesi più corti: dal 31 agosto, 6 mesi dopo è l'ultimo giorno di febbraio
    assert backtest.piu_mesi("2025-08-31", 6) == "2026-02-28" and backtest.piu_mesi("2023-08-31", 6) == "2024-02-29"
    assert backtest.piu_mesi("2026-05-29", 6) == "2026-11-29" and backtest.piu_mesi("2026-12-15", 12) == "2027-12-15"
    assert calo["seiMesi"]["segnali"] >= 1 and risultato["azioni"] == 2 and risultato["conConti"] == 0
    # Senza la storia dei conti il secondo gruppo è vuoto (non si inventa niente)
    assert risultato["gruppi"][1]["segnali"] == 0 and risultato["gruppi"][1]["seiMesi"] is None
    # Senza abbastanza prezzi: nessun risultato
    assert backtest.prova({"A": (giorni[:100], a[:100])}, None, {}, 0.15, "2025-01-31") is None


def prova_backtest_conti():
    # Gli utili degli ultimi 4 trimestri noti contro i 4 prima; un trimestre è noto 60 giorni dopo la sua fine
    trimestri = ["2023-03-31", "2023-06-30", "2023-09-30", "2023-12-31", "2024-03-31", "2024-06-30", "2024-09-30", "2024-12-31", "2025-03-31"]
    storia = {"eps": [[t, 1.0 if t < "2024" else 1.5] for t in trimestri],
              "margine": [[t, 0.1] for t in trimestri[:-1]] + [[trimestri[-1], -0.05]]}
    assert backtest.conti_al(storia, "2025-03-15") == (True, True)       # noti fino a dicembre 2024: utili saliti, in utile
    assert backtest.conti_al(storia, "2025-06-15") == (True, False)      # ora è noto marzo 2025: margine negativo
    assert backtest.conti_al(storia, "2024-06-15") == (None, True)       # meno di 8 trimestri noti: utili "non si sa"
    assert backtest.conti_al(None, "2025-06-15") == (None, None)
    # Utili in calo: 4 trimestri a 1,5 poi 4 a 1,0
    giu = {"eps": [[t, 1.5 if t < "2024" else 1.0] for t in trimestri[:8]], "margine": []}
    assert backtest.conti_al(giu, "2025-03-15") == (False, None)

    # Dalla risposta di Finnhub ("series") alla storia corta: solo gli ultimi 6 anni, dal più vecchio
    serie = {"quarterly": {"eps": [{"period": "2025-06-30", "v": 2.0}, {"period": "2018-03-31", "v": 1.0},
                                   {"period": "2025-03-31", "v": "x"}],
                           "netMargin": [{"period": "2025-06-30", "v": 0.25}]}}
    assert fondamentale.storia_conti(serie, "2026-12-02") == {"eps": [["2025-06-30", 2.0]], "margine": [["2025-06-30", 0.25]]}
    assert fondamentale.storia_conti({}, "2026-12-02") is None and fondamentale.storia_conti(None, "2026-12-02") is None

    # Con la storia dei conti il secondo gruppo conta solo i segnali con utili e conti buoni
    giorni = giorni_di_borsa(800)
    a = [100.0 if i < 300 else 80.0 if i < 400 else 120.0 for i in range(800)]
    buona = {"eps": [[f"{anno}-{mese}", 1.0 + anno - 2020] for anno in range(2020, 2026) for mese in ("03-31", "06-30", "09-30", "12-31")],
             "margine": [["2020-03-31", 0.1]]}
    risultato = backtest.prova({"A": (giorni, a), "C": (giorni, a)}, None, {"A": buona}, 0.15, "2025-01-31")
    calo, conti = risultato["gruppi"]
    assert conti["segnali"] == calo["segnali"] // 2 and risultato["conConti"] == conti["segnali"]
    assert calo["seiMesi"]["mondo"] is None          # senza il FTSE All-World il confronto resta vuoto


def prova_cambi():
    # I cambi per la pagina Demo: l'ultima chiusura valida di ogni valuta; quelle senza prezzo mancano
    serie = {"EURUSD=X": {"tempi": [1, 2, 3], "chiusure": [1.08, 1.09, None]},
             "EURJPY=X": {"tempi": [1], "chiusure": [170.123456789]},
             "EURGBP=X": {"tempi": [], "chiusure": []}}
    c = mercato.cambi(serie)
    assert c == {"USD": 1.09, "JPY": 170.123}, c     # 6 cifre significative bastano
    assert mercato.sigla_cambio("CHF") == "EURCHF=X" and mercato.cambi({}) == {}


def prova_cripto_mercati():
    moneta = lambda id_, sigla, nome, prezzo, oggi, sett, mese: {
        "id": id_, "symbol": sigla, "name": nome, "current_price": prezzo, "market_cap": 1e9,
        "price_change_percentage_24h_in_currency": oggi, "price_change_percentage_7d_in_currency": sett,
        "price_change_percentage_30d_in_currency": mese, "ath": 100000, "ath_change_percentage": -50.0,
        "ath_date": "2025-10-06T10:57:42.000Z"}
    dati = [moneta("bitcoin", "btc", "Bitcoin", 48000, -12.5, -14.0, -33.0),
            moneta("tether", "usdt", "Tether", 0.92, 0.1, 0.0, 0.0),                 # stabile: fuori
            moneta("wrapped-bitcoin", "wbtc", "Wrapped Bitcoin", 48000, -12, -14, -33),  # copia: fuori
            moneta("prestito", "xyz", "Prestito", 0.97, -0.4, -1.0, 0.9),            # quasi ferma: fuori
            moneta("ethereum", "eth", "Ethereum", 1450, -5.0, -6.0, -31.0),
            {"id": "rotta", "symbol": "r", "name": "Senza prezzo", "current_price": None}]
    m = cripto.leggi_mercati(dati)
    assert [v["sigla"] for v in m] == ["BTC", "ETH"], m
    assert uguale(m[0]["oggi"], -0.125) and uguale(m[0]["mese"], -0.33) and m[0]["dataMassimo"] == "2025-10-06"
    assert uguale(m[0]["dalMassimo"], -0.5)
    assert len(cripto.leggi_mercati(dati, quante=1)) == 1 and cripto.leggi_mercati(None) == []


def prova_cripto_candele():
    grafico = {"timestamp": [300, 100, 200, 400],
               "indicators": {"quote": [{"open": [3, 1, None, 4], "high": [3.5, 1.5, 2.5, 4.5],
                                         "low": [2.5, 0.5, 1.5, 3.5], "close": [3.2, 1.2, 2.2, None]}]}}
    lista = cripto.candele(grafico)
    # In ordine di tempo; senza chiusura si salta; un'apertura mancante prende la chiusura
    assert [c[0] for c in lista] == [100, 200, 300] and lista[1] == [200, 2.2, 2.5, 1.5, 2.2]
    assert cripto.candele(None) == [] and cripto.candele({}) == []
    # La candela che non è ancora finita resta al giro dopo
    assert [c[0] for c in cripto.solo_chiuse(lista, 100, 350)] == [100, 200]
    assert cripto.per_giorno([[1796256000, 1, 1, 1, 50.0]]) == {"2026-12-03": 50.0}


def candele_quindici(prezzi, inizio):
    """Candele finte di 15 minuti con massimo e minimo uguali alla chiusura."""
    return [[inizio + i * cripto.QUINDICI_MINUTI, p, p, p, p] for i, p in enumerate(prezzi)]


def prova_strategia_intraday():
    from datetime import datetime, timezone
    # 16 novembre 2026, da mezzanotte UTC: 60 candele ferme a 100, poi una rottura a 101 (chiude alle 16:15 italiane)
    inizio = int(datetime(2026, 11, 16, 0, 0, tzinfo=timezone.utc).timestamp())
    s = cripto.STRATEGIE["intraday"]
    c = cripto.COSTO

    # 1. Obiettivo +2%: si entra a 101 e si esce alla prima chiusura sopra 103,02
    lista = candele_quindici([100.0] * 60 + [101.0, 102.0, 103.5, 103.0], inizio)
    conto = cripto.nuovo_conto(inizio, {"BTC-EUR": 100.0})
    cripto.esegui(conto, "BTC-EUR", lista, s)
    versi = [(o["verso"], o["prezzo"]) for o in conto["operazioni"]]
    assert versi == [("compra", 101.0), ("vendi", 103.5)], versi
    atteso = 103.5 * (1 - c) ** 2 / 101 - 1
    assert uguale(conto["operazioni"][-1]["risultato"], round(atteso, 5)) and conto["chiuse"] == 1 and conto["vincenti"] == 1
    assert uguale(cripto.valore(conto, {"BTC-EUR": 999}), 10000 * (1 + atteso), 1e-6)   # tutto in cassa: il prezzo non conta
    # Rifare il giro con le stesse candele non cambia niente (ricorda l'ultima candela guardata)
    prima = len(conto["operazioni"])
    cripto.esegui(conto, "BTC-EUR", lista, s)
    assert len(conto["operazioni"]) == prima

    # 2. Stop −1%: si entra a 101 e si esce a 99,9
    lista = candele_quindici([100.0] * 60 + [101.0, 100.5, 99.9], inizio)
    conto = cripto.nuovo_conto(inizio, {"BTC-EUR": 100.0})
    cripto.esegui(conto, "BTC-EUR", lista, s)
    assert conto["operazioni"][-1]["motivo"].startswith("stop") and conto["vincenti"] == 0

    # 3. Fine giornata. Dalle 8:00 UTC (9:00 italiane): la candela numero 51 chiude alle 22:00 italiane,
    #    quando non si entra più; la numero 50 chiude alle 21:45 e si entra, poi alle 23:45 si vende tutto
    sera = int(datetime(2026, 11, 16, 8, 0, tzinfo=timezone.utc).timestamp())
    lista = candele_quindici([100.0] * 51 + [101.0] + [101.0] * 12, sera)
    conto = cripto.nuovo_conto(sera, {"BTC-EUR": 100.0})
    cripto.esegui(conto, "BTC-EUR", lista, s)
    assert conto["operazioni"] == [], "alle 22:00 italiane non si entra più"
    lista = candele_quindici([100.0] * 50 + [101.0] + [101.0] * 12, sera)
    conto = cripto.nuovo_conto(sera, {"BTC-EUR": 100.0})
    cripto.esegui(conto, "BTC-EUR", lista, s)
    uscita = conto["operazioni"][-1]
    assert uscita["verso"] == "vendi" and uscita["motivo"].startswith("fine giornata")
    assert cripto.ora_roma(uscita["t"]).strftime("%H:%M") == "23:45"

    # 4. Prima dell'inizio del conto non si guarda niente (le candele vecchie servono solo alle medie)
    lista = candele_quindici([100.0] * 60 + [101.0, 104.0], inizio)
    conto = cripto.nuovo_conto(lista[-1][0] + cripto.QUINDICI_MINUTI, {"BTC-EUR": 100.0})
    cripto.esegui(conto, "BTC-EUR", lista, s)
    assert conto["operazioni"] == []


def prova_strategia_giorni():
    giorno = 86400
    inizio = 1700000000 - 1700000000 % giorno
    s = cripto.STRATEGIE["giorni"]
    # 60 giorni che salgono piano, poi un balzo (nuovo massimo dei 20 giorni) e poi un crollo sotto il minimo dei 10
    prezzi = [100.0 + i * 0.1 for i in range(60)] + [110.0, 111.0, 112.0, 95.0]
    lista = [[inizio + i * giorno, p, p, p, p] for i, p in enumerate(prezzi)]
    conto = cripto.nuovo_conto(lista[59][0] + giorno, {"BTC-EUR": prezzi[59], "ETH-EUR": prezzi[59]})
    cripto.esegui(conto, "BTC-EUR", lista, s)
    versi = [(o["verso"], o["prezzo"]) for o in conto["operazioni"]]
    assert versi == [("compra", 110.0), ("vendi", 95.0)], versi
    # 95 è sotto il 10% di stop (110 × 0,9 = 99): vince lo stop, che si controlla per primo
    assert conto["operazioni"][-1]["motivo"].startswith("stop")
    # L'altra metà (ETH) non ha lavorato: resta in cassa. Il confronto con "tenere" usa i prezzi d'inizio
    r = cripto.riepilogo(conto, {"BTC-EUR": 95.0, "ETH-EUR": prezzi[59]})
    perdita = 95 * (1 - cripto.COSTO) ** 2 / 110 - 1
    assert uguale(r["valore"], round(5000 * (1 + perdita) + 5000, 2), 0.01)
    assert uguale(r["tenere"], round((5000 * 95 / prezzi[59] + 5000) / 10000 - 1, 5))
    assert r["chiuse"] == 1 and r["aperte"] == []
    # Un punto al giorno nella storia: lo stesso giorno si aggiorna, non si aggiunge
    cripto.annota_valore(conto, "2026-12-03", {"BTC-EUR": 95.0, "ETH-EUR": 100.0})
    cripto.annota_valore(conto, "2026-12-03", {"BTC-EUR": 95.0, "ETH-EUR": 100.0})
    assert len(conto["valori"]) == 1 and conto["valori"][0][0] == "2026-12-03"
    # La prova sul passato: stesso risultato, partendo da un conto nuovo
    prova = cripto.prova_sul_passato({"BTC-EUR": lista, "ETH-EUR": lista}, s, lista[59][0] + giorno)
    assert prova["chiuse"] == 2 and uguale(prova["rendimento"], round(perdita, 5), 1e-4)
    assert cripto.prova_sul_passato({"BTC-EUR": []}, s, 0) is None


def prova_dominanza():
    globale = {"data": {"market_cap_percentage": {"btc": 56.2345, "eth": 9.81}, "total_market_cap": {"eur": 1.7e12},
                        "market_cap_change_percentage_24h_usd": -8.5}}
    g = cripto.leggi_globale(globale)
    assert g == {"bitcoin": 56.23, "ethereum": 9.81, "capTotale": 1.7e12, "capOggi": -0.085}, g
    assert cripto.leggi_globale({}) is None and cripto.leggi_globale(None) is None
    # La storia: un valore al giorno, lo stesso giorno si aggiorna, i giorni troppo vecchi si dimenticano
    storia = {}
    for i, giorno in enumerate(["2026-11-01", "2026-11-20", "2026-11-26", "2026-12-03"]):
        storia = cripto.aggiorna_storia(storia, giorno, 50 + i)
    storia = cripto.aggiorna_storia(storia, "2026-12-03", 60, massimo=3)
    assert storia == {"2026-11-20": 51, "2026-11-26": 52, "2026-12-03": 60}
    assert cripto.valore_giorni_fa(storia, "2026-12-03", 7) == 52       # il 26 novembre è 7 giorni prima
    assert cripto.valore_giorni_fa(storia, "2026-12-03", 10) == 51      # il 23 non c'è: vale l'ultimo prima (il 20)
    assert cripto.valore_giorni_fa(storia, "2026-12-03", 30) is None    # troppo indietro: la storia è appena nata


def prova_correlazione():
    import random
    caso = random.Random(7)
    giorni = [f"2026-{m:02d}-{g:02d}" for m in range(1, 7) for g in range(1, 29)]
    a, b, c = {}, {}, {}
    pa = pb = pc = 100.0
    for g in giorni:
        mossa = caso.uniform(-0.03, 0.03)
        pa *= 1 + mossa
        pb *= 1 + mossa * 0.5            # si muove sempre nella stessa direzione: correlazione +1
        pc *= 1 - mossa                  # sempre al contrario: −1
        a[g], b[g], c[g] = pa, pb, pc
    r = cripto.correlazione(a, b)
    assert uguale(r["valore"], 1.0, 0.011) and r["giudizio"] == "alta" and r["giorni"] == 90 and r["al"] == giorni[-1]
    assert cripto.correlazione(a, c)["giudizio"] == "opposta"
    # Solo i giorni in comune contano (il Bitcoin ha anche i fine settimana, il Nasdaq no)
    meno = {g: v for i, (g, v) in enumerate(b.items()) if i % 7 not in (5, 6)}
    assert uguale(cripto.correlazione(a, meno)["valore"], 1.0, 0.011)
    # Due serie indipendenti: correlazione bassa
    d = {g: 100 * (1 + caso.uniform(-0.2, 0.2)) for g in giorni}
    assert cripto.correlazione(a, d)["giudizio"] in ("bassa", "media", "opposta")
    assert [cripto.giudizio_correlazione(x) for x in (0.7, 0.45, 0.1, -0.5)] == ["alta", "media", "bassa", "opposta"]
    # Troppi pochi giorni in comune, o un prezzo fermo: nessun numero
    assert cripto.correlazione(dict(list(a.items())[:20]), b) is None
    assert cripto.correlazione(a, {g: 5.0 for g in giorni}) is None


def prova_classifica_regole():
    c = cripto.COSTO
    # Tenere: compra il primo giorno (paga il costo una volta) e non vende mai; il calo massimo si vede
    r = cripto.simula_regola([100.0, 200.0, 100.0, 150.0], 0, lambda i, dentro, _: True)
    assert uguale(r["finale"], 1.5 * (1 - c)) and uguale(r["caloMassimo"], -0.5) and r["operazioni"] == 1 and r["tempoDentro"] == 1
    # Dentro e fuori: due operazioni, ognuna paga il costo; fuori dal mercato il valore non si muove
    r = cripto.simula_regola([100.0, 110.0, 50.0], 0, lambda i, dentro, _: i == 0)
    assert uguale(r["finale"], 1.1 * (1 - c) ** 2) and r["operazioni"] == 2 and uguale(r["tempoDentro"], 1 / 3)
    # Le rate a prezzo fermo: si perde solo il costo; 3 rate su 21 giorni (giorni 0, 7, 14)
    r = cripto.simula_rate([100.0] * 21, 0, rate=3)
    assert uguale(r["finale"], 1 - c) and r["operazioni"] == 3
    # L'RSI giorno per giorno, all'ultimo giorno, è lo stesso dell'analista tecnico
    prezzi = [100 + (i % 7) * 3 - (i % 5) * 2 + i * 0.2 for i in range(80)]
    assert uguale(cripto.rsi_giorno_per_giorno(prezzi)[-1], tecnico.rsi(prezzi), 1e-6)
    assert cripto.medie_mobili([1, 2, 3, 4], 2) == [None, 1.5, 2.5, 3.5]

    # La classifica intera su una storia finta: 3 anni che salgono piano, poi un crollo
    giorno = 86400
    chiusure = [100 * 1.002 ** i for i in range(950)] + [100 * 1.002 ** 949 * 0.99 ** k for k in range(1, 151)]
    lista = [[1600000000 + i * giorno, p, p, p, p] for i, p in enumerate(chiusure)]
    k = cripto.classifica_regole(lista)
    regole = {r["chiave"]: r for r in k["regole"]}
    assert set(regole) == {v[0] for v in cripto.REGOLE_CLASSIFICA}
    inizio = len(chiusure) - 2 * 365
    assert uguale(regole["tenere"]["rendimento"], round(chiusure[-1] / chiusure[inizio] * (1 - c) - 1, 5))
    assert [r["rendimento"] for r in k["regole"]] == sorted((r["rendimento"] for r in k["regole"]), reverse=True)
    # Nel crollo la media a 50 giorni fa uscire: perde meno di chi tiene
    assert regole["media50"]["rendimento"] > regole["tenere"]["rendimento"] and regole["media50"]["meglioDiTenere"]
    assert not regole["tenere"]["meglioDiTenere"] and regole["rate"]["operazioni"] == cripto.RATE_SETTIMANALI
    # Storia troppo corta (meno di 2 anni + 200 giorni per le medie): niente classifica
    assert cripto.classifica_regole(lista[:800]) is None


def prova_tecnico_prezzi_piccoli():
    """I prezzi sotto 1 € (qualche criptovaluta) tengono 4 cifre significative; da 1 € in su 2 decimali, come sempre."""
    assert tecnico.tondo(191.064) == 191.06 and tecnico.tondo(9.357) == 9.36 and tecnico.tondo(None) is None
    assert tecnico.tondo(0.152349) == 0.1523 and tecnico.tondo(0.00012345) == 0.0001234
    # L'analisi di una moneta da 15 centesimi non diventa "0,15" dappertutto
    giorni = [f"2026-{1 + i // 28:02d}-{1 + i % 28:02d}" for i in range(250)]
    valori = [0.15 + 0.0001 * (i % 9) for i in range(250)]
    scheda, _ = tecnico.analizza(giorni, valori, "EUR")
    assert scheda["prezzo"] == tecnico.tondo(valori[-1]) and scheda["prezzo"] != 0.15


def prova_cripto_schede():
    """La scheda di una criptovaluta: sigla di Yahoo, informazioni di CoinGecko, rinnovo settimanale,
    e i loro grafici non vengono cancellati dal giro degli agenti."""
    assert cripto.sigla_yahoo("sol") == "SOL-EUR"
    risposta = {"id": "bitcoin", "genesis_date": "2009-01-03", "market_cap_rank": 1, "hashing_algorithm": "SHA-256",
                "links": {"homepage": ["http://vecchio.org", "https://bitcoin.org", ""]},
                "market_data": {"circulating_supply": 19900000, "max_supply": 21000000, "total_supply": 19900000,
                                "ath": {"eur": 99000}, "ath_date": {"eur": "2025-10-06T18:00:00Z"}}}
    info = cripto.leggi_info(risposta)
    assert info["nascita"] == "2009-01-03" and info["massime"] == 21000000 and info["dataMassimo"] == "2025-10-06"
    assert info["sito"] == "https://bitcoin.org" and info["rango"] == 1
    # Senza limite di monete (es. Ethereum): "massime" vuoto
    senza = cripto.leggi_info({"id": "ethereum", "market_data": {"max_supply": None, "circulating_supply": 120000000}})
    assert senza["massime"] is None and senza["inCircolazione"] == 120000000 and senza["nascita"] is None
    assert cripto.leggi_info({}) is None and cripto.leggi_info([]) is None
    assert cripto.info_da_rinnovare({}, "2026-12-05")
    assert not cripto.info_da_rinnovare({"infoDel": "2026-12-01"}, "2026-12-05")
    assert cripto.info_da_rinnovare({"infoDel": "2026-11-28"}, "2026-12-05")
    # Il giro degli agenti tiene i grafici delle criptovalute che hanno una scheda
    import aggiorna_analisi
    originale = aggiorna_analisi.leggi_json
    aggiorna_analisi.leggi_json = lambda percorso, vuoto: {"schede": {"BTC-EUR": {"nome": "Bitcoin"}, "SOL-EUR": {}}}
    try:
        assert aggiorna_analisi.sigle_cripto() == ["BTC-EUR", "SOL-EUR"]
        assert aggiorna_analisi.nomi_cripto() == {"BTC-EUR": "Bitcoin", "SOL-EUR": "SOL-EUR"}
        assert aggiorna_analisi.nome_file_grafico("BTC-EUR") == "BTC-EUR.json"
    finally:
        aggiorna_analisi.leggi_json = originale
    # La domanda del cronista parla di "criptovaluta", non di "azienda"
    domanda = notiziario.messaggi("Solana", "Criptovaluta", [{"titolo": "Solana sale"}])[1]["content"]
    assert "la criptovaluta Solana" in domanda


PROVE = [prova_fondamentale, prova_fondamentale_dati_mancanti,
         prova_tecnico_medie_e_rsi, prova_tecnico_scheda, prova_tecnico_candele, prova_tecnico_storia, prova_tecnico_livelli,
         prova_cacciatore, prova_classifica, prova_watchlist,
         prova_avvocato_azienda_sana, prova_avvocato_campanelli, prova_avvocato_target_e_etf,
         prova_ai_spenta_senza_chiave, prova_ai_freni,
         prova_mercato_elenchi, prova_mercato_nasdaq, prova_mercato_variazioni, prova_mercato_riquadri,
         prova_mercato_paura, prova_mercato_macro, prova_mercato_quotazioni, prova_mercato_quotazioni_giro,
         prova_profilo, prova_concorrenti, prova_volatilita, prova_stagionalita, prova_dividendi,
         prova_cronista, prova_groq, prova_biografo_wikipedia,
         prova_crisi, prova_crisi_direttore, prova_settori, prova_backtest, prova_backtest_conti,
         prova_cambi, prova_cripto_mercati, prova_cripto_candele, prova_strategia_intraday, prova_strategia_giorni,
         prova_dominanza, prova_correlazione, prova_classifica_regole,
         prova_tecnico_prezzi_piccoli, prova_cripto_schede]


# ---------- Prova dal vivo (con internet) ----------

def prova_dal_vivo():
    """Chiede i dati veri di pochi titoli alle due fonti e scrive una tabella.
    Restituisce True se le fonti funzionano."""
    from agenti.finnhub import Finnhub
    from agenti.yahoo import Yahoo
    yahoo = Yahoo()
    chiave = (os.environ.get("FINNHUB_API_KEY") or "").strip()
    finnhub = Finnhub(chiave) if chiave else None
    oggi = __import__("datetime").datetime.now().strftime("%Y-%m-%d")
    righe = ["## Prova dal vivo delle fonti", "",
             "Prezzi storici: Yahoo Finance. Fondamentali: Finnhub (con la sigla americana dell'azienda).", "",
             "| Azienda | Prezzi (Yahoo) | RSI | Dal massimo | Fondamentali (Finnhub) | P/E | Margine netto | Crescita utili | Debito÷capitale | Analisti positivi | Trimestrale | Segnali |",
             "|---|---|---|---|---|---|---|---|---|---|---|---|"]
    # (sigla di Yahoo per i prezzi, sigla americana per i fondamentali)
    campione = [("SAP.DE", "SAP"), ("AIR.PA", "EADSY"), ("AAPL", "AAPL"), ("JPM", "JPM"),
                ("7203.T", "TM"), ("005930.KS", "SSNLF"), ("AZN.L", "AZN"), ("NOVO-B.CO", "NVO")]
    americane = {"AAPL", "JPM"}
    prezzi_ok = conti_ok = 0
    storie = []      # la storia trimestrale dei conti (prova del cacciatore sul passato): quanti trimestri arrivano
    for ticker, usa in campione:
        f, t = {}, None
        try:
            grafico = yahoo.grafico(ticker, "2y")
            t, _ = tecnico.analizza(*tecnico.chiusure(grafico), grafico["meta"].get("currency") or "")
            stato_t = "ok" if t else "pochi dati"
        except Exception as errore:
            stato_t = f"ERRORE {type(errore).__name__}: {errore}"
        try:
            if not finnhub:
                raise RuntimeError("manca il segreto FINNHUB_API_KEY")
            f = fondamentale.analizza(finnhub.grezzi(usa, oggi), oggi, quotazione_estera=usa not in americane)
            stato_f = "ok" if fondamentale.ha_dati(f) else "vuoti"
            storia = f.get("storiaConti") or {}
            storie.append(f"{usa} {len(storia.get('eps') or [])} utili/{len(storia.get('margine') or [])} margini")
        except Exception as errore:
            stato_f = f"ERRORE {type(errore).__name__}: {errore}"
        prezzi_ok += stato_t == "ok"
        conti_ok += stato_f == "ok"
        segnali = f"{cacciatore.valuta(f, t)['rispettati']} su 4" if stato_f == "ok" else "–"
        righe.append(f"| {ticker} / {usa} | {stato_t} | {t['rsi'] if t else '–'} | {t['dalMassimo'] if t else '–'} | {stato_f} "
                     f"| {f.get('pe')} | {f.get('margineNetto')} | {f.get('crescitaUtili')} | {f.get('debitoSuCapitale')} "
                     f"| {f.get('analistiPositivi')} su {f.get('analisti')} | {f.get('prossimaTrimestrale')} | {segnali} |")
    # Il grafico della pagina usa 5 anni di candele giornaliere: Yahoo le dà?
    try:
        storia = tecnico.storia(yahoo.grafico("SAP.DE", "5y"))
        candele = sum(1 for v in storia["apertura"] if v is not None)
        stato_storia = f"{len(storia['giorni'])} giorni dal {storia['giorni'][0]}, {candele} con la candela"
        storia_ok = len(storia["giorni"]) > 1000
    except Exception as errore:
        stato_storia, storia_ok = f"ERRORE {type(errore).__name__}: {errore}", False
    # Le capitalizzazioni della mappa del mercato: il Nasdaq risponde? (solo informativo: se non risponde c'è Finnhub)
    try:
        import aggiorna_mercato
        errori_nasdaq = []
        capitali = aggiorna_mercato.aggiorna_capitalizzazioni({}, ["AAPL", "MSFT", "BRK.B"], oggi, errori_nasdaq)
        stato_nasdaq = f"{len(capitali.get('valori') or {})} su 3 (AAPL {(capitali.get('valori') or {}).get('AAPL')} miliardi $)" \
            if not errori_nasdaq else f"ERRORE {errori_nasdaq[0]}"
    except Exception as errore:
        stato_nasdaq = f"ERRORE {type(errore).__name__}: {errore}"
    # Le fonti della pagina Strumenti (solo informativo: se una non risponde resta il dato di prima)
    try:
        import json as _json
        import aggiorna_mercato
        from agenti.yahoo import Yahoo as _Yahoo
        indice = mercato.leggi_indice_prezzi(_json.loads(aggiorna_mercato.scarica_testo(aggiorna_mercato.INDIRIZZO_EUROSTAT_INDICE)))
        bce = mercato.leggi_riunioni_bce(aggiorna_mercato.scarica_testo(aggiorna_mercato.INDIRIZZO_RIUNIONI_BCE))
        fed = mercato.leggi_riunioni_fed(aggiorna_mercato.scarica_testo(aggiorna_mercato.INDIRIZZO_RIUNIONI_FED))
        settori = mercato.settori(_Yahoo().gruppo([e[0] for e in mercato.SETTORI_ETF], "1y"))
        stato_strumenti = (f"indice dei prezzi Eurostat fino a {(indice or {}).get('ultimo')}, "
                           f"{len((bce or {}).get('date') or [])} riunioni BCE, {len((fed or {}).get('date') or [])} riunioni Fed, "
                           f"{len(settori)} ETF settoriali su {len(mercato.SETTORI_ETF)}")
    except Exception as errore:
        stato_strumenti = f"ERRORE {type(errore).__name__}: {errore}"
    # Le fonti della sezione cripto della pagina Demo (solo informativo: se una non risponde restano i dati di prima)
    try:
        import aggiorna_cripto
        mercati = cripto.leggi_mercati(aggiorna_cripto.scarica_coingecko(aggiorna_cripto.MERCATI_COINGECKO))
        stato_coingecko = f"{len(mercati)} criptovalute (Bitcoin {next((m['prezzo'] for m in mercati if m['id'] == 'bitcoin'), '–')} €)" + \
            (" con la chiave demo" if (os.environ.get("COINGECKO_API_KEY") or "").strip() else " senza chiave")
    except Exception as errore:
        stato_coingecko = f"ERRORE {type(errore).__name__}: {errore}"
    try:
        candele_btc = cripto.candele(yahoo.grafico("BTC-EUR", "5d", "15m"))
        stato_candele = f"{len(candele_btc)} candele di 15 minuti di BTC-EUR in 5 giorni"
    except Exception as errore:
        stato_candele = f"ERRORE {type(errore).__name__}: {errore}"
    # L'AI gratuita di Groq (riassunti delle notizie): risponde? Solo informativo, non fa fallire la prova
    chiave_ai = (os.environ.get("GROQ_API_KEY") or "").strip()
    if chiave_ai:
        from agenti import groq, notiziario
        try:
            disponibili = groq.modelli(chiave_ai)
            modello = groq.scegli_modello(disponibili, (os.environ.get("GROQ_MODELLO") or "").strip())
            prova = [{"titolo": "SAP presenta i conti del terzo trimestre: ricavi in crescita del 10%", "fonte": "Prova",
                      "link": "https://esempio.it/1", "data": oggi}]
            letto = notiziario.leggi_risposta(groq.chiedi(notiziario.messaggi("SAP", "Azione", prova), chiave_ai, modello), prova)
            stato_ai = (f"risponde con {modello}: «{letto['riassunto']}» ({len(letto['importanti'])} notizia importante)" if letto
                        else f"risponde con {modello}, ma la risposta è stata scartata")
            stato_ai += f". Modelli disponibili: {', '.join(sorted(m for m in disponibili if m))}"
        except Exception as errore:
            stato_ai = f"ERRORE {type(errore).__name__}: {errore}"
    else:
        stato_ai = "non provata (manca il segreto GROQ_API_KEY)"
    righe += ["", f"Prezzi storici (analisi tecnica): {prezzi_ok} titoli su {len(campione)}.",
              f"AI gratuita di Groq (riassunti delle notizie): {stato_ai}.",
              f"Capitalizzazioni dal Nasdaq (mappa del mercato): {stato_nasdaq}.",
              f"Fondamentali e analisti: {conti_ok} titoli su {len(campione)}.",
              f"Storia trimestrale dei conti (prova del cacciatore sul passato): {', '.join(storie) or 'non provata'}.",
              f"Fonti della pagina Strumenti: {stato_strumenti}.",
              f"Criptovalute da CoinGecko (pagina Demo): {stato_coingecko}.",
              f"Candele di Bitcoin da Yahoo (strategie della pagina Demo): {stato_candele}.",
              f"Grafico a 5 anni (SAP.DE): {stato_storia}."]
    testo = "\n".join(righe)
    print(testo)
    riepilogo = os.environ.get("GITHUB_STEP_SUMMARY")
    if riepilogo:
        with open(riepilogo, "a", encoding="utf-8") as file:
            file.write(testo + "\n")
    # Tolleriamo un titolo mancante per fonte: un singolo intoppo non deve far scattare l'allarme
    return prezzi_ok >= len(campione) - 1 and conti_ok >= len(campione) - 1 and storia_ok


def main():
    for prova in PROVE:
        prova()
        print(f"OK  {prova.__name__}")
    print(f"Tutte le {len(PROVE)} prove sono riuscite.")
    if "--dal-vivo" in sys.argv and not prova_dal_vivo():
        raise SystemExit("La prova dal vivo NON è riuscita: la fonte dei dati non risponde come previsto.")


if __name__ == "__main__":
    main()
