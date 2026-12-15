# Portfolio-Investment---Dashboard

Dashboard personale per monitorare un portafoglio di investimenti e ragionare sulle decisioni.
Funziona nel browser, anche da iPad. Sito statico su GitHub Pages, dati aggiornati da GitHub Actions.

## In breve

Una dashboard che non si limita a mostrare i prezzi: una **squadra di agenti** raccoglie dati pubblici,
li analizza da punti di vista diversi e me li riassume, così posso decidere con più informazioni.
**La decisione finale resta sempre mia**: gli agenti segnalano e spiegano, non dicono mai "compra" o "vendi".

> ⚠️ Niente di ciò che mostra questa dashboard è consulenza finanziaria. Sono dati di terzi e regole
> meccaniche, che possono essere sbagliati, incompleti o in ritardo.

## La squadra di agenti

Ogni agente ha un compito solo, un file Python che fa i calcoli (su GitHub, una volta al giorno)
e un file JavaScript che li mostra nella pagina.

| Agente | Domanda | Cosa fa | Calcoli | Pagina |
|---|---|---|---|---|
| 🔎 **Analista fondamentale** | *Se* è una buona azienda | P/E, crescita di ricavi e utili, debito, margini, giudizi degli analisti (positivi, neutri, negativi) e giudizio medio, prossima trimestrale | `scripts/agenti/fondamentale.py` | `agenti/fondamentale.js` |
| 📈 **Analista tecnico** | *Quando* guardarla | Medie mobili a 50 e 200 giorni, RSI a 14 giorni, distanza da massimo e minimo a 52 settimane, supporti e resistenze, una frase di riassunto | `scripts/agenti/tecnico.py` | `agenti/tecnico.js` |
| 🎯 **Cacciatore** | *Dove* sono le occasioni | Applica 4 criteri a una watchlist di grandi aziende e fa la classifica, spiegando il motivo | `scripts/agenti/cacciatore.py` | `agenti/cacciatore.js` |
| 📇 **Biografo** | *Chi* è l'azienda | Cosa fa (da Wikipedia), settore, sede, anno di quotazione, sito, capitalizzazione; confronto con i concorrenti | `scripts/agenti/profilo.py` | `agenti/profilo.js` |
| 📊 **Statistico** | *Come si è mosso* in passato | Volatilità rispetto al FTSE All-World e beta, stagionalità degli ultimi 10 anni, dividendi e split | `scripts/agenti/statistiche.py` | `agenti/statistiche.js` |
| 📰 **Cronista** | *Cosa dicono* le notizie | Una riga sulle notizie della settimana di ogni titolo, scritta dall'AI gratuita di Groq | `scripts/agenti/notiziario.py` | `agenti/notiziario.js` |
| 😈 **Avvocato del diavolo** | *Cosa può andare storto* | Campanelli d'allarme con regole semplici; in più, se accesa, un'analisi pro e contro scritta da un'AI | `scripts/agenti/avvocato.py`, `avvocato_ai.py` | `agenti/avvocato.js` |
| 🧮 **Simulatore delle crisi** | *Cosa succederebbe* in una crisi | Di quanto sono scesi i titoli del portafoglio nelle crisi del 2008, 2020 e 2022 (per la pagina Strumenti) | `scripts/agenti/scenari.py` | `agenti/simulazioni.js` |
| 🧪 **Prova del cacciatore** | *Avrebbe funzionato?* | Rifà i criteri del cacciatore mese per mese negli ultimi anni e confronta i segnali con il FTSE All-World (per la pagina Strumenti) | `scripts/agenti/backtest.py` | `agenti/backtest.js` |
| 📋 **Riepilogo** | *Cosa devo sapere oggi* | La pagina "Oggi" e il testo di "Copia per l'analisi" | – | `agenti/oggi.js` |

Attorno agli agenti:

- **I fattorini** vanno a prendere i dati grezzi: `scripts/agenti/yahoo.py` i prezzi da Yahoo Finance, `scripts/agenti/finnhub.py` i conti delle aziende da Finnhub.
- **Il direttore** (`scripts/aggiorna_analisi.py`) fa lavorare gli agenti in ordine e salva il risultato.
- **Le prove automatiche** (`scripts/prova_agenti.py`) controllano i calcoli con dati finti di cui si conosce il risultato.

```
        GitHub Actions (due volte al giorno)                    Il mio browser
 ┌──────────────────────────────────────────────┐      ┌───────────────────────────────┐
 │ Finnhub + Yahoo ─► fattorini ─► fondamentale │      │ analisi.json + i MIEI dati    │
 │                           ─► tecnico         │      │ (acquisti, tesi: solo qui)    │
 │   watchlist ─► cacciatore ─► avvocato (─► AI)│ ───► │   ─► Oggi · Portafoglio ·     │
 │                    │                         │ sito │      Occasioni · Titolo       │
 │        data/analisi.json, serie.json, ai.json│      │   ─► "Copia per l'analisi"    │
 └──────────────────────────────────────────────┘      └───────────────────────────────┘
        solo dati pubblici, nessuna chiave nel codice        i dati personali non escono mai
```

Scelte di progetto:

- **Dati personali solo in locale.** Gli agenti su GitHub lavorano solo su dati pubblici. Acquisti, tesi e
  titoli tolti dalla watchlist stanno nel browser (`localStorage`) e nel backup.
- **Nessun segreto nel codice.** Le chiavi (`NTFY_TOPIC`, `FINNHUB_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY`, `COINGECKO_API_KEY`) stanno in GitHub Secrets.
- **Pochi minuti di GitHub Actions.** I prezzi si aggiornano ogni 30 minuti; gli agenti lavorano due volte al giorno:
  alle 11:53 UTC (in Italia 12:53 d'inverno, 13:53 d'estate) e alle 21:23 UTC (dopo la chiusura di Wall Street).
  Ogni giro dura circa 8 minuti. Se un giro salta, lavorano al primo giro utile.
- **Se una fonte non risponde, niente si rompe.** Resta la scheda del giorno prima e la pagina Occasioni lo dice.
- **Nessuna libreria da installare** per la pagina e per gli agenti (solo Python e JavaScript "puri");
  la libreria di Anthropic viene installata solo se l'AI è accesa.

## Le pagine

L'aspetto è quello di una piattaforma: menu a icone (a sinistra sull'iPad, in basso sul telefono), striscia dei prezzi
sempre visibile in alto con i miei titoli e gli indici di mercato (DAX, Euro Stoxx 50, S&P 500, euro/dollaro),
riquadri compatti, numeri in carattere a larghezza fissa, tema chiaro o scuro.

La pagina **Oggi**, dall'alto: i 3 numeri (valore, guadagno totale, oggi; sotto il valore
ci sono l'investito e il "netto se vendo tutto", cioè dopo tasse 26% e commissioni, ETF compresi; per un solo titolo
c'è "Se vendo oggi" nella sua pagina), la riga "Mercato oggi" (S&P 500, Euro Stoxx 50 e quanti titoli della watchlist sono
saliti o scesi all'ultima chiusura). A sinistra il grafico e la tabella **Posizioni e tesi**: tocchi una riga e il
grafico mostra quel titolo; sotto ogni nome c'è il motivo della tesi e l'ultima colonna dice quanto manca al target
(o "Scrivi la tesi"). A destra, in cima, l'anello della **disciplina** (voto da 0 a 100, frase breve e prima cosa
da fare: toccandolo si apre la pagina Disciplina), poi i campanelli raggruppati per titolo, le 5 occasioni,
la composizione, le trimestrali e "Copia per l'analisi".
Il grafico del prezzo di ogni titolo (pagina del titolo e pagina Oggi) è fatto con **Lightweight Charts**:
si ingrandisce con due dita, si trascina nel tempo, ha candele o linea per ogni periodo fino a 5 anni
(dettagli più sotto, in "Il grafico del prezzo").

- **Oggi** (pagina iniziale), a riquadri come una piattaforma di trading: quattro numeri chiave (valore, guadagno,
  oggi, netto se vendessi tutto), la riga "Mercato oggi" (e "Nuove quotazioni" la settimana di una quotazione,
  "Dividendo in arrivo" quando un mio titolo stacca il dividendo entro 14 giorni), grafico a candele di un mio titolo, tabella delle posizioni (prezzo, variazione,
  RSI, mini-grafico del mese, avanzamento verso il mio target, rischi), le 5 occasioni, i campanelli d'allarme,
  la composizione del portafoglio, le prossime trimestrali, lo stato delle tesi e **Copia per l'analisi**.
- **Portafoglio**: totale, grafico, schede dei titoli, backup (com'era prima).
- **Occasioni**: le **prime 20** aziende della watchlist (più segnali e punteggio più alto), con **filtri per area** (Europa, USA, Asia) **e settore**; ogni scheda mette in evidenza ciò che la distingue (calo dal massimo e punteggio) e mostra la direzione recente del prezzo e il rischio principale. Il resto della watchlist sta in elenchi chiusi: altre con 3 o 4 segnali, con 1 o 2, senza segnali. Il modulo per aggiungere un titolo sta nel pannello chiuso **Avanzate**. La pagina Oggi continua a mostrare le prime 5.
- **Mercato** (sotto Occasioni nel menu): la mappa del mercato, l'indice "paura e avidità", i numeri dell'economia
  e le nuove quotazioni (dettagli più sotto, in "La pagina Mercato"). La riga "Mercato oggi" della pagina Oggi porta qui.
- **Disciplina**: punteggio di disciplina, cose da fare, revisione mensile guidata, diario delle operazioni,
  statistiche sugli errori e titoli venduti del tutto (dettagli più sotto, in "Disciplina e tesi").
- **Strumenti** (ultima voce del menu): simulazioni e confronti sul mio portafoglio, uno strumento alla volta
  (dettagli più sotto, in "La pagina Strumenti"). Sono calcoli su ipotesi, non previsioni.
- **Demo**: un **conto con soldi finti e prezzi veri** (paper trading), separato dal portafoglio vero,
  per provare un'operazione prima di farla davvero, con la cornice rossa "DEMO" (dettagli più sotto, in "La pagina Demo").
  È una simulazione.
- **Altro** (ultima voce del menu): la **password che cifra i dati** (con Face ID), il backup e le pagine di servizio
  (dettagli più sotto, in "Sicurezza: password e Face ID").
- **Pagina di un titolo** (mio o della watchlist): profilo dell'azienda, analista tecnico, come si muove (statistico),
  analista fondamentale, concorrenti, criteri del cacciatore, avvocato del diavolo, notizie (dettagli più sotto, in "La pagina del titolo"). Per i miei titoli anche acquisti e vendite, rendimento, **scheda tesi** (solo azioni)
  e **Se vendo oggi**.

### Il glossario

Accanto ai termini tecnici (P/E, RSI, media a 200 giorni, margini, beta, volatilità, stacco del dividendo, split,
tasso BCE...) c'è un piccolo tasto **"i"**: toccandolo si apre un riquadro con **due righe di spiegazione**; si chiude
toccando fuori, toccando di nuovo la "i" o con Esc. Vale in tutta la dashboard: la pagina del titolo, le tabelle
della pagina Oggi, i criteri del cacciatore, "Se vendo oggi" e i numeri dell'economia della pagina Mercato.
Le spiegazioni stanno in `agenti/glossario.js` (`GLOSSARIO`); l'elenco `ETICHETTE_GLOSSARIO` dice quale etichetta
della pagina usa quale spiegazione. Le funzioni che disegnano i numeri (`aggiungiDato`) e le intestazioni delle tabelle
(`intestaTabella`) aggiungono la "i" da sole: per spiegare un termine nuovo basta aggiungerlo lì.

### Il grafico del prezzo

Lo disegna [Lightweight Charts](https://github.com/tradingview/lightweight-charts) di TradingView, una libreria
**gratuita e open source** (licenza Apache 2.0). È salvata nel repository (`librerie/`, con la sua licenza):
la pagina non la scarica da altri siti. La licenza chiede di citare TradingView con un link a tradingview.com:
lo facciamo con una riga in fondo a ogni pagina (al posto del logo sul grafico, che è facoltativo).

- **Zoom e trascinamento**: due dita per ingrandire o rimpicciolire (il grafico segue le dita, anche allargandole
  in orizzontale), oppure i pulsanti **+** e **−** in basso a sinistra; un dito per andare avanti e indietro nel tempo.
  Il grafico si ferma al primo e all'ultimo giorno di prezzi. Scorrendo in verticale si muove la pagina, non il grafico.
  La rapidità dello zoom con le dita si regola con `VELOCITA_ZOOM` in cima alla parte "Lo zoom" di `agenti/grafico.js`.
- **Oggi ›**: compare quando ti sposti indietro nel tempo e riporta all'ultimo prezzo, con lo stesso zoom.
- **Periodi** 2S, 1M, 3M, 6M, 1A, 5A e **Candele / Linea**: passando da candele a linea (e viceversa) resta lo stesso periodo.
  Le candele ci sono per ogni periodo: sono i prezzi giornalieri di Yahoo degli ultimi 5 anni.
- **Medie mobili** a 50 e 200 giorni: i pulsanti MM50 e MM200 le accendono e spengono (la scelta resta salvata).
- **Pallini blu** (sotto il prezzo) nei giorni dei miei acquisti e **pallini rossi** (sopra) nei giorni delle mie vendite,
  letti dai dati salvati nel browser. Toccando quel giorno, la riga sopra il grafico dice quante quote e a che prezzo.
- **Confronta con:** "nessuna" (niente confronto) oppure un secondo titolo, che compare come linea arancione con la scala
  in percentuale. Durante il confronto anche il titolo principale è una linea (due serie di candele sarebbero confuse):
  il pulsante Candele resta spento finché non scegli "nessuna". Le due linee partono da 0% nel primo giorno visibile
  a sinistra (zoomando, la partenza cambia). Si nascondono anche medie, volumi, supporti, resistenze e disegni.
- **Disegni**: "Orizzontale" (un tocco) e "Tendenza" (due tocchi su due giorni diversi). Ogni linea è agganciata a un prezzo
  e a dei giorni, per questo resta al suo posto con zoom e trascinamento. Sono salvate nel browser, per titolo,
  e sono nel backup. Due tocchi troppo veloci (meno di mezzo secondo) contano come uno: meglio toccare con calma.
- Le righe tratteggiate grigie sono i supporti e le resistenze dell'analista tecnico.

Da dove vengono i dati: ogni giro degli agenti salva, per ogni titolo, il file `data/grafici/<sigla>.json`
(apertura, massimo, minimo, chiusura e volume di ogni giorno degli ultimi 5 anni). La pagina scarica solo il file del titolo
che apri. Se il file non c'è ancora, il grafico usa i dati di prima (un anno a linea, candele solo degli ultimi mesi).

### La pagina del titolo

- **Profilo** (il biografo, `scripts/agenti/profilo.py`): due o tre frasi su **cosa fa l'azienda**, da Wikipedia
  (prima in italiano, poi in inglese; si accetta solo una pagina che ha il nome dell'azienda nel titolo, e le parentesi
  con pronunce e nomi stranieri vengono tolte), più settore, sede, anno di quotazione, sito e capitalizzazione dal profilo
  gratuito di Finnhub (`/stock/profile2`, della quotazione americana). Per gli **ETF** la descrizione è scritta a mano
  nel campo `descrizione` di `data/titoli.json`. Il biografo lavora in un **passo a parte** del workflow
  (`aggiorna_analisi.py --solo-profili`, tempo massimo 45 minuti), nei due giri degli agenti: rinnova **tutte insieme**
  le aziende il cui profilo ha più di una settimana (prima quelle del portafoglio). Di solito ci mette pochi secondi;
  la prima volta, e poi una volta a settimana, fino a un quarto d'ora. Per farlo partire subito:
  **Actions → Aggiorna prezzi e pubblica sito → Run workflow** con "Prepara subito profili e concorrenti" spuntato.
  **Wikipedia**: la descrizione cambia di rado, quindi si richiede **ogni 3 mesi** (settore, sito e concorrenti da
  Finnhub ogni settimana); 2 secondi tra una richiesta e l'altra; se risponde "troppe richieste" (errore 429) si aspetta
  quanto chiede (al massimo un minuto) e si riprova; solo se insiste, le aziende rimaste si fanno al giro dopo.
  **Da dove guadagna** (ricavi per attività e per paese) non c'è: Finnhub lo dà solo a pagamento. La pagina lo dice e
  suggerisce la relazione annuale dell'azienda.
- **Concorrenti**: una tabella con l'azienda, fino a 4 concorrenti e la loro **mediana**, con **P/E** (solo se positivo:
  un'azienda in perdita non si confronta), **crescita degli utili** degli ultimi 12 mesi e **margine netto**.
  I concorrenti li sceglie Finnhub (`/stock/peers`, gratuito: stesso settore, quotati in America). I numeri di
  un concorrente che seguiamo già (watchlist) vengono dalla sua scheda; per gli altri basta una richiesta
  (`/stock/metric`), ricordata per tutto il giro. Si rinnovano insieme al profilo, una volta a settimana.
  I nomi arrivano dalla watchlist o dalla mappa del mercato; se mancano si vede la sigla. Toccando un concorrente
  che ha una sua pagina, la si apre.
- **Come si muove** (lo statistico, `scripts/agenti/statistiche.py`), calcolato a ogni giro degli agenti sui prezzi
  che abbiamo già (i file dei grafici), senza richieste in più:
  - **volatilità in un anno** = deviazione standard delle variazioni giornaliere degli ultimi 252 giorni di Borsa × √252,
    per il titolo e per il **FTSE All-World** (rappresentato dall'ETF Vanguard VWCE) negli stessi giorni; la frase dice
    quante volte il titolo si è mosso più (o meno) dell'indice, e due barre lo mostrano;
  - **beta** = di quanto si è mosso in media il titolo quando l'indice si è mosso dell'1%, calcolato su 2 anni di
    variazioni **settimanali** (5 giorni di Borsa): le Borse americane chiudono 6 ore dopo Xetra, e con le variazioni
    giornaliere il beta delle azioni americane verrebbe troppo basso.
  Si usano solo i giorni in cui hanno lavorato entrambe le Borse. Servono almeno 120 giorni (e 40 settimane per il beta).
  - **stagionalità**: per ogni mese dell'anno, la variazione **media** degli ultimi 10 anni (e la mediana), e in quanti
    anni è salito. Si usa la chiusura "aggiustata" di Yahoo (dividendi compresi), un prezzo al mese per 10 anni
    (`range=10y&interval=1mo`): una richiesta per titolo **una volta al mese**, perché cambia solo quando un mese finisce.
    Il mese in corso non conta; un mese con meno di 5 anni di dati non si mostra. Il grafico ha una barra per mese
    (verde in su, rossa in giù, sotto il numero di anni in salita); toccando un mese compaiono i suoi numeri, e
    "Vedi tutti i numeri" apre la tabella. C'è sempre la nota **"statistica del passato, non una previsione"**,
    e compare **solo nella pagina del titolo** (non nelle pagine generali né in "Copia per l'analisi").
- **Dividendi e split**: arrivano da Yahoo nella stessa richiesta dei prezzi (`events=div|split`, nessuna richiesta in più):
  dividendi degli ultimi 5 anni, split degli ultimi 10 (quelli più vecchi di 5 anni arrivano con la richiesta mensile
  della stagionalità). La pagina dice quante volte l'anno paga (dalla distanza tipica tra un dividendo e l'altro),
  quanto in un anno e il rendimento al prezzo di oggi, e mostra gli ultimi pagamenti.
  - Il **prossimo dividendo è una stima**: nessuna fonte gratuita dà la data già annunciata. Ogni dividendo degli
    ultimi 13 mesi "si ripete" un anno dopo nello stesso giorno; si scartano le ripetizioni già avvenute e si prende la
    prima da venire. Importo: l'ultimo pagato per chi paga ogni 3 mesi o più spesso, quello dello stesso periodo
    dell'anno prima per chi paga una o due volte l'anno. Una data stimata passata da meno di 10 giorni resta
    (l'annuncio può slittare); se l'ultimo dividendo ha più di 400 giorni non si stima niente.
  - Per i miei titoli, **incasso netto** = quote di oggi × importo × (1 − 26%), calcolato nel browser (le quote non
    escono dal dispositivo). Sui dividendi esteri può esserci anche una ritenuta del paese dell'azienda: la pagina lo ricorda.
  - Se c'è stato uno **split dopo il mio primo acquisto**, la pagina avvisa di controllare le quote degli acquisti
    (i prezzi di Yahoo sono già "dopo lo split").
  - Nella pagina **Oggi** compare la riga **Dividendo in arrivo** (bordo verde) quando un mio titolo stacca entro
    14 giorni, con il netto stimato.

### La scheda tesi e "Se vendo oggi"

Per ogni **azione** (non per ETF e cripto) c'è una scheda tesi **leggera**, di quattro righe: **perché compro**
(l'unica obbligatoria), **target a 12 mesi**, **quando esco** (una condizione per riga) e **rischio principale**.
Una barra mostra a che punto sono tra il mio prezzo medio e il target. Quando una condizione di uscita si verifica
la spunto io: comparirà nella pagina Oggi e, se non decido niente entro 30 giorni, nella pagina Disciplina.
La tesi ricorda il giorno in cui l'ho scritta: da lì contano i 12 mesi.

**Se vendo oggi** calcola il netto in tasca:

- incasso = quote × prezzo − 1 € di commissione
- plusvalenza = incasso − capitale investito
- tasse = 26% della plusvalenza (zero se in perdita)
- netto in tasca = incasso − tasse

È una stima: non considera minusvalenze passate e usa il prezzo di Xetra, non quello di vendita di Trade Republic.

### Il cacciatore e la watchlist

La watchlist è in `data/watchlist.json`: circa 90 grandi aziende di Europa e Stati Uniti e, per l'Asia, solo nomi
molto noti (Toyota, Sony, Samsung, TSMC...). Niente aziende piccole o poco trasparenti.

I quattro segnali (le soglie sono in cima a `scripts/agenti/cacciatore.py`):

1. **Calo**: almeno −15% dal massimo a 52 settimane
2. **Utili in crescita**: attesi dagli analisti, o nell'ultimo trimestre
3. **Conti solidi**: in utile e con debito netto non oltre 3 volte l'EBITDA (per banche e assicurazioni conta solo l'utile)
4. **Analisti positivi**: almeno il 60% degli analisti (e almeno 5 analisti) ha un giudizio positivo

La pagina Occasioni mette in cima le **prime 20** aziende con almeno 3 segnali, dal maggior numero di segnali e dal punteggio
più alto (la pagina Oggi ne mostra 5). È una selezione da studiare, non una previsione. A destra di ogni scheda: il **calo dal
massimo** dell'anno (grande) e il **punteggio** con la sua barretta. I **filtri** per area e settore valgono per tutti gli elenchi
della pagina e restano scelti su questo dispositivo. Il settore è uno degli 11 grandi settori della mappa del mercato,
ricavato dal settore di Finnhub (lo scrive `aggiorna_analisi.py` nella scheda di ogni titolo, campo `settore`).
Il punteggio (0-100) ordina le aziende a parità di segnali: più calo, più crescita, meno debito e più analisti positivi = più punti.

**Togliere un titolo**: nella pagina Occasioni, "Togli" lo nasconde su questo dispositivo (si può rimettere).
**Aggiungere un titolo**: la pagina Occasioni (pannello **Avanzate**) prepara la riga da incollare in `data/watchlist.json`
(servono la sigla di Yahoo Finance sulla Borsa principale, es. `MC.PA`, e la sigla americana per i fondamentali,
es. `LVMUY`). Deve stare nel repository perché è GitHub, non il browser, a scaricare i dati.
Se non si è sicuri della sigla (o un titolo dà "errore 404"): **Actions → Prova agenti → Run workflow**,
scrivendo le sigle candidate nel campo "Sigle di Yahoo da provare" (es. `RO.SW ROG.SW`). Sotto "Summary" compare
una tabella con quelle che Yahoo riconosce, la borsa e la valuta. Così si è scoperto che Roche è `RO.SW`
(la vecchia `ROG.SW` dà 404).

Per **comprare** un titolo della watchlist e seguirlo nel Portafoglio va aggiunto a `data/titoli.json` con la sigla
di Xetra in euro (es. `NKE.DE`) e, nel campo `usa`, la sigla americana (es. `NKE`):
così i prezzi sono in euro e i fondamentali arrivano da Finnhub.

**Criptovalute nel portafoglio vero** (Bitcoin è già nell'elenco): in `data/titoli.json` con la sigla di Yahoo in euro
(`BTC-EUR`, `ETH-EUR`...) e `"tipo": "Criptovaluta"`. GitHub ne scarica prezzi, storico e notizie con gli altri titoli;
la pagina poi usa il prezzo di CoinGecko (`data/cripto.json`) quando è più recente, così il valore si aggiorna anche nel
fine settimana, e "oggi" vuol dire "ultime 24 ore". "Se vendo oggi" e "netto se vendo tutto" usano il **33%** di tasse
(26% per azioni ed ETF). La pagina della criptovaluta mostra "Le informazioni" della pagina Mercato al posto delle
parti delle aziende (conti, concorrenti, dividendi). L'import di Trade Republic la riconosce dal nome o dalla sigla (`BTC`).

### L'avvocato del diavolo

Campanelli d'allarme, in due livelli (**attenzione** e **da tenere d'occhio**):

- utili o ricavi in calo, ultima trimestrale sotto le attese
- debito alto, azienda in perdita
- giudizio medio degli analisti peggiorato nell'ultimo mese, pochi analisti positivi
- prezzo sotto la media a 200 giorni
- trimestrale in arrivo entro 14 giorni
- notizie con parole negative nel titolo (indagine, richiamo, causa, multa, guidance tagliata, profit warning...)

Nessun campanello **non** vuol dire nessun rischio: le regole guardano solo alcuni numeri.

#### La versione con AI (spenta)

L'avvocato può anche farsi scrivere da Claude (API di Anthropic) un'analisi **pro e contro** leggendo fondamentali,
segnali tecnici, campanelli e titoli delle notizie. **È spenta**: si accende solo creando il segreto `ANTHROPIC_API_KEY`.
All'AI arrivano solo dati pubblici, mai quote, importi o tesi.

Per accenderla:

1. crea una chiave su [console.anthropic.com](https://console.anthropic.com) e carica un piccolo credito;
2. **nella Console imposta un limite di spesa mensile** (è la protezione vera: vale qualunque cosa succeda);
3. su GitHub: **Settings → Secrets and variables → Actions → New repository secret**, nome `ANTHROPIC_API_KEY`.

Per spegnerla basta cancellare il segreto.

I freni alla spesa si regolano dalla scheda **Variables** della stessa pagina (non sono segreti):

| Variabile | A cosa serve | Predefinito |
|---|---|---|
| `AI_CHIAMATE_AL_GIORNO` | quante analisi al massimo in un giorno | `4` |
| `AI_BUDGET_MENSILE_USD` | tetto di spesa del mese, in dollari | `5` |
| `AI_MODELLO` | quale modello usare | `claude-opus-5-5` |

In più un'analisi viene rifatta solo se sono cambiate le notizie o i campanelli del titolo, o dopo una settimana.

**Quanto costa.** Un'analisi usa circa 2.500 token in ingresso e 2.000 in uscita. Con i prezzi di novembre 2026:

| Modello | Costo di un'analisi | Uso normale (1-2 analisi al giorno) | Massimo possibile (4 al giorno, 22 giorni) |
|---|---|---|---|
| `claude-opus-5-5` (predefinito, il più capace) | circa 0,05 $ | 1 - 2,5 $ al mese | circa 4,5 $ (il tetto è 5 $) |
| `claude-sonnet-5-5` | circa 0,025 $ | 0,5 - 1,2 $ al mese | circa 2,2 $ |
| `claude-haiku-5-5` (il più economico) | circa 0,001 $ | pochi centesimi al mese | circa 0,12 $ |

Il contatore della spesa è nel file `data/ai.json` del sito: se un giorno il sito non fosse raggiungibile il contatore
ripartirebbe da zero, per questo il limite nella Console di Anthropic resta consigliato.

### Copia per l'analisi

Nella pagina Oggi, **Copia per l'analisi** mette in un testo semplice portafoglio, tesi, fondamentali, segnali tecnici,
campanelli, occasioni e notizie. Incollandolo in una chat con Claude si ottiene un'analisi critica **gratis**
(senza API) e con tutti i dati, compresi quelli personali, che però escono dal dispositivo solo se li incollo io.

## Disciplina e tesi

Tutto questo è **personale**: resta nel browser (`localStorage`) ed è incluso nel backup. Gli agenti su GitHub e l'AI
non ne vedono niente. Non è consulenza finanziaria: la pagina misura quanto seguo le mie regole, non dice cosa fare.

- **Quando compro** un'azione, il modulo dell'acquisto mostra un **promemoria** (tesi, target, quando esco, rischio).
  Se manca la tesi compare "Tesi non scritta", ma **posso comprare lo stesso**: è un promemoria, non un blocco.
  L'acquisto ricorda se la tesi era già scritta e può avere un motivo in una riga (facoltativo).
- **Quando vendo** (pulsante "− Vendita" nella pagina del titolo) scrivo data, quote, importo incassato e il
  **motivo in una riga** (obbligatorio); le mie condizioni di uscita compaiono come scorciatoie. Posso uscire anche
  **prima del target**: la pagina lo fa notare, ma un'uscita motivata non è un errore e non toglie punti.
  Do anche un voto: **la tesi era giusta?** (Sì, In parte, No, Non so ancora) e, se serve, cosa non ha funzionato.
- Vendendo **tutte** le quote il titolo esce dal portafoglio e passa tra i **titoli venduti del tutto**, con acquisti,
  vendite e la tesi di quel momento (si può annullare l'ultima vendita).
- Il **diario delle operazioni** elenca acquisti e vendite (data, prezzo, motivo); per ogni vendita il voto si può dare
  o cambiare anche dopo. Le **statistiche** contano tesi giuste e sbagliate, uscite prima del target e gli **errori
  più frequenti** (quelli scelti nel voto, più gli acquisti di azioni fatti senza tesi, contati dalla pagina).
- **Da fare**: tesi mancanti; "**la tesi regge ancora?**" dopo ogni trimestrale del titolo; avviso quando una tesi
  **compie 12 mesi** senza aver raggiunto il target (rinnovo per altri 12 mesi, la rivedo, oppure esco);
  condizioni di uscita spuntate; revisione del mese; vendite senza voto.
  Gli agenti conoscono solo la *prossima* trimestrale: la pagina annota le date man mano che le vede e,
  quando una è passata, fa la domanda. Per questo serve aprire la dashboard ogni tanto (basta una volta al mese).
- **Revisione mensile guidata**: 5 domande (le tesi reggono? ho seguito le regole? ho fatto qualcosa d'impulso?
  trimestrali e uscite: cosa ho deciso? cosa faccio di diverso?), con sotto ognuna i miei dati del mese.

### Il punteggio di disciplina (0-100)

È la media pesata di sette regole. Una regola che oggi non si può valutare (per esempio "vendite" se non ho mai
venduto) non conta e il suo peso passa alle altre. **Il guadagno non c'entra.**

| Regola | Peso | Cosa misura |
|---|---|---|
| Tesi scritte | 25 | azioni possedute con la tesi |
| Tesi complete | 10 | tesi con target e "quando esco" (metà se c'è solo uno dei due) |
| Tesi prima di comprare | 15 | acquisti di azioni degli ultimi 12 mesi fatti con la tesi già scritta |
| Vendite ragionate | 10 | vendite degli ultimi 12 mesi: metà per il motivo, metà per il voto (ETF: basta il motivo) |
| Tesi ricontrollate | 15 | trimestrali seguite entro 14 giorni da "regge" o da una modifica della tesi |
| Revisione mensile | 15 | revisioni dei 3 mesi precedenti (da quando uso la pagina), più questo mese se già fatta |
| Avvisi gestiti | 10 | condizioni di uscita spuntate e tesi di 12 mesi gestite entro 30 giorni |

L'anello va dal rosso (0) al verde (100); il voto e la frase dicono la stessa cosa anche senza colori.
Frasi: 85 e più "Stai seguendo bene le tue regole", 65-84 "Quasi", 40-64 "Alcune regole sono rimaste indietro",
sotto 40 "Le regole sono poco seguite".

## La pagina Strumenti

Simulazioni e confronti sul mio portafoglio. In cima alla pagina un pulsante per strumento; se ne vede uno alla volta
e la scelta resta salvata. Il codice è in `agenti/strumenti.js` (la pagina e il primo strumento) e negli altri file
indicati sotto. **Gli importi che scrivo** (quanto investire, acquisti in programma, ripartizioni cambiate a mano,
impostazioni delle simulazioni) **restano nel browser** (`localStorage`, chiave `strumenti-v1`) e sono nel backup.
Nessuno strumento dice "compra" o "vendi": mostrano cosa succederebbe *se*.

### Ho dei soldi da investire

Scrivo un importo (es. 550 €) e la pagina mette insieme:

- la **composizione di oggi** (ETF e azioni, valore e peso di ogni titolo);
- gli **acquisti in programma** (es. MSCI World Small Cap): nome, tipo (ETF o azione) e, se voglio, l'importo previsto.
  Scrivendo il nome di un titolo del portafoglio o della watchlist, tipo e sigla si riempiono da soli;
- le **occasioni del momento** (le prime 5 del cacciatore, con il motivo);
- **quattro modi di dividere l'importo**, con la composizione che ne verrebbe (peso di ogni titolo prima → dopo,
  quota di ETF e azioni, numero di ordini e commissioni a 1 € l'uno).

Le ripartizioni partono dalla composizione di oggi; solo "Più sulle azioni" e la quota dell'occasione usano percentuali fisse.

| Ripartizione | Come divide l'importo |
|---|---|
| Più prudente | tutto negli ETF (che ho o che ho in programma) |
| Equilibrata | ETF e azioni nella stessa proporzione di oggi, così la composizione non cambia |
| Più sulle azioni | 30% negli ETF e 70% nelle azioni (non tutto nelle azioni: una scelta che non farei) |
| Equilibrata + un'occasione | il 20% a un'occasione del cacciatore (la prima, oppure una delle prime 5 scelta dal menu), il resto come l'equilibrata |

Dentro ogni gruppo vanno prima gli importi previsti negli acquisti in programma, poi il resto in proporzione al peso
di oggi (un titolo che non ho ancora conta come la media del suo gruppo); gli importi sono arrotondati all'euro.
**Ogni importo si può cambiare a mano** (il totale avvisa se mancano o avanzano soldi; "Torna all'esempio" annulla);
cambiando l'importo totale o gli acquisti in programma si riparte dagli esempi.
**Copia per l'analisi** mette situazione e ripartizioni in un testo da incollare in una chat con Claude.

### E se…

Un'ipotesi alla volta sul portafoglio di oggi, con le quote salvate nel browser (i conti si fanno nella pagina):

- **Un titolo cambia** (es. "se Airbus scende del 20%"): in grande il valore del titolo prima e dopo e la differenza;
  in piccolo sotto, il portafoglio intero prima e dopo e la differenza in % del portafoglio. Poi il nuovo peso del titolo
  e il guadagno totale prima e dopo.
- **Aggiungo dei soldi** (es. "se aggiungo 100 € di small cap"), a un titolo che ho, a uno di `data/titoli.json`
  o a un acquisto in programma: peso di ogni titolo prima e dopo, quota di ETF e azioni (niente "prima e dopo" in euro:
  aggiungendo 100 € il portafoglio cresce di 100 €, non è un'informazione).
- **Tutto il mercato** (es. "se le Borse mondiali scendono del 10%"): ogni titolo si muove come il suo **beta**
  (lo statistico: 2 anni di variazioni settimanali rispetto al FTSE All-World); senza beta si muove come il mercato.

**Le crisi del passato sul portafoglio di oggi**: tre grandi cadute, dal giorno del massimo a quello del minimo
dell'indice mondiale (MSCI World in euro), applicate alle quote di oggi.

| Crisi | Dal | Al | Borse mondiali in euro |
|---|---|---|---|
| Crisi finanziaria | 31 ottobre 2007 | 9 marzo 2009 | circa −53% |
| Covid | 19 febbraio 2020 | 23 marzo 2020 | circa −34% |
| Inflazione e tassi | 3 gennaio 2022 | 12 ottobre 2022 | circa −14% |

Per ogni titolo del portafoglio il simulatore (`scripts/agenti/scenari.py`) usa la **variazione vera** tra quelle due
date (chiusure di Yahoo, dividendi esclusi). Se il titolo non era ancora quotato (es. VWCE è nato nel 2019, quindi non
ha il 2008) usa una **stima** = caduta dell'indice mondiale × il beta di oggi del titolo, segnata con l'asterisco.
L'indice è `^990100-USD-STRD` di Yahoo (MSCI World in dollari) diviso per il cambio euro/dollaro (`EURUSD=X`) di ogni giorno.
Una richiesta a Yahoo per titolo (2007-2022) e due per l'indice, **una volta sola**: i prezzi del passato non cambiano.
Le crisi non si ripetono uguali: è un modo per immaginare un brutto periodo, non una previsione.

### Piano di accumulo virtuale

Un versamento ogni mese in un ETF del portafoglio (es. 100 € in FTSE All-World), con un capitale di partenza facoltativo,
per una durata da 5 a 30 anni (`agenti/simulazioni.js`). È **interesse composto**: anche i guadagni passati guadagnano.

- rendimento del mese = (1 + rendimento annuo)^(1/12) − 1
- valore a fine mese = (valore di prima + versamento) × (1 + rendimento del mese)

Tre scenari di **rendimento medio annuo**, da cambiare a piacere: 2% pessimistico (circa l'inflazione), 5% medio,
8% ottimistico (vicino alla media di lunghissimo periodo delle Borse mondiali, che però ha avuto anni a −40%).
La pagina mostra versato e valore finale di ogni scenario, il **netto** se vendessi tutto alla fine (26% di tasse sul
guadagno), un grafico, una tabella ogni 5 anni, quanto varrebbe lo scenario medio in euro di oggi con l'inflazione al 2%
e, per confronto, quanto è cresciuto davvero l'ETF negli anni di prezzi che abbiamo. **Non è una previsione**: un
rendimento medio non arriva mai in linea retta, e il conto non considera i costi dell'ETF.

### Contro il mercato: le mie azioni battono il FTSE All-World?

Per ogni acquisto la pagina immagina un **gemello** (`agenti/confronti.js`): gli stessi euro, lo stesso giorno, nell'ETF
del FTSE All-World (VWCE, alla chiusura di quel giorno); quando vendo, il gemello vende la stessa **parte** (se vendo metà
delle quote, lui vende metà delle sue). Così il confronto è giusto anche con acquisti in giorni diversi.

- risultato = valore di oggi + incassato dalle vendite − investito negli acquisti (per me e per il gemello)
- in % = risultato ÷ investito

La pagina mostra una frase di riepilogo per tutte le azioni, un grafico del valore delle mie azioni e del gemello giorno
per giorno (con l'investito tratteggiato) e una tabella per azione, con il loro totale. **Gli ETF non ci sono**: il gemello
del FTSE All-World sarebbe lo stesso ETF, e il confronto misurerebbe solo commissione e prezzo d'acquisto, non una scelta.
Prezzi: i file dei grafici (5 anni di chiusure Xetra). I dividendi incassati dalle azioni non sono contati, mentre l'ETF
li reinveste nel prezzo (il confronto è un po' severo con le azioni); i titoli venduti del tutto non ci sono.

### Il portafoglio contro l'inflazione

100 € di due anni fa comprano meno di 100 € oggi. La pagina porta ogni acquisto e ogni vendita in **euro di oggi** con
l'indice dei prezzi al consumo dell'area euro (Eurostat, `prc_hicp_minr` con `unit=I15`, cioè 2015 = 100, mese per mese
dal 2015; lo scarica `aggiorna_mercato.py` due volte al giorno insieme agli altri numeri dell'economia, in `data/mercato.json`):

- euro di oggi = euro di allora × indice dell'ultimo mese pubblicato ÷ indice del mese del movimento
- guadagno nominale = valore di oggi + incassato − investito (vendite comprese)
- guadagno **reale** = valore di oggi + incassato in euro di oggi − investito in euro di oggi; in % lo divide per l'investito in euro di oggi

Mostra l'inflazione dal primo acquisto, i due guadagni (totale e per titolo) e quanto vale oggi ciò che ho investito.
Eurostat pubblica l'indice di un mese dopo circa due settimane: i movimenti più recenti contano già come euro di oggi.
È l'inflazione media dell'area euro; i titoli venduti del tutto non ci sono.

### Quali settori salgono e quali scendono

Un ETF per ognuno degli **11 grandi settori** (gli stessi della mappa del mercato), tutti sulle aziende grandi e medie dei
paesi sviluppati, in euro su Xetra, più il **FTSE All-World** (VWCE) come metro di paragone:

| Settore | ETF | Sigla |
|---|---|---|
| Tecnologia | Xtrackers MSCI World Information Technology | `XDWT.DE` |
| Salute | Xtrackers MSCI World Health Care | `XDWH.DE` |
| Finanza | Xtrackers MSCI World Financials | `XDWF.DE` |
| Beni voluttuari | Xtrackers MSCI World Consumer Discretionary | `XDWC.DE` |
| Beni di prima necessità | Xtrackers MSCI World Consumer Staples | `XDWS.DE` |
| Comunicazione | Xtrackers MSCI World Communication Services | `XWTS.DE` |
| Industria | Xtrackers MSCI World Industrials | `XDWI.DE` |
| Energia | Xtrackers MSCI World Energy | `XDW0.DE` |
| Servizi pubblici | Xtrackers MSCI World Utilities | `XDWU.DE` |
| Immobiliare | iShares Developed Markets Property Yield (Xtrackers non ne ha uno su Xetra) | `IQQ6.DE` |
| Materiali | Xtrackers MSCI World Materials | `XDWM.DE` |

I prezzi arrivano da Yahoo a ogni giro (ogni 30 minuti, insieme alla mappa: una richiesta in più al massimo) e finiscono
in `data/mercato.json` (`settori`); le sigle sono in `SETTORI_ETF` dentro `scripts/agenti/mercato.py`.
La pagina mette i settori in fila dal migliore al peggiore per il periodo scelto (oggi, 1 settimana, 1 mese, 3 mesi,
da gennaio, 1 anno), con una barra che parte dal centro (a destra sale, a sinistra scende) e, sotto il nome, le mie
azioni di quel settore. È una fotografia del passato: non dice cosa succederà.

### Calendario dei prossimi mesi

`agenti/calendario.js` mette in fila, per 1, 3 o 6 mesi, gli eventi che possono muovere i prezzi:

| Evento | Da dove arriva la data |
|---|---|
| Trimestrali dei miei titoli | Finnhub (`fondamentali.prossimaTrimestrale` nell'analisi degli agenti) |
| Dividendi dei miei titoli | lo statistico (data e importo **stimati**), con il netto per le mie quote calcolato nel browser |
| Riunioni sui tassi della BCE | pagina ufficiale del calendario BCE (`leggi_riunioni_bce`): i giorni della decisione con conferenza stampa |
| Riunioni sui tassi della Fed | pagina ufficiale FOMC di federalreserve.gov (`leggi_riunioni_fed`): l'ultimo giorno di ogni riunione |
| Dati sull'inflazione | **indicativi** (segnati con la ~): area euro l'ultimo giorno lavorativo del mese, USA verso il 12 del mese |
| Eventi "Dalle notizie" dei miei titoli | il cronista (`notiziario.py`, AI gratuita di Groq) li cerca nei titoli delle notizie: audizioni, assemblee, lanci di prodotti, sentenze attese... con il link alla notizia |

Le date delle riunioni le scarica `aggiorna_mercato.py` due volte al giorno (`lento.riunioniBce` e `lento.riunioniFed` in
`data/mercato.json`; se una pagina non risponde restano quelle di prima). Per l'inflazione non esiste una fonte gratuita
con le date in un formato leggibile da un programma (il calendario di Eurostat e quello dell'ufficio statistico americano
non sono scaricabili da GitHub Actions), quindi la pagina mostra il periodo tipico e lo dice. Toccando una trimestrale o
un dividendo si apre la pagina del titolo.

Gli eventi **"Dalle notizie"** non hanno una fonte gratuita già pronta (un'audizione al Senato o un'assemblea non stanno in
nessun calendario scaricabile): li trova il cronista nei titoli delle notizie dei miei titoli, nella stessa domanda a Groq
del riassunto (nessuna richiesta in più). Si tengono solo eventi con una notizia vera, una data vera tra oggi e circa un
anno e una descrizione senza parole da consiglio; restano anche quando le notizie della settimana cambiano, finché la
data non è passata (al massimo 8 per titolo). Ogni evento ha il link alla notizia: l'AI può sbagliare la data, e un
evento che nessuna notizia annuncia non compare.

### La prova del cacciatore: avrebbe funzionato?

Il **backtest** (`scripts/agenti/backtest.py`, mostrato da `agenti/backtest.js`) torna all'ultimo giorno di Borsa di
ogni mese degli ultimi anni e guarda ogni azione della watchlist come l'avrebbe vista il cacciatore quel giorno, senza
sapere il futuro:

- **segnale** = chiusura almeno il 15% sotto il massimo delle 252 sedute prima (`caloMinimo` dei criteri del cacciatore);
  al massimo un segnale per azione ogni 6 mesi (126 sedute), se no un lungo calo conterebbe più volte lo stesso acquisto;
- per ogni segnale: variazione del prezzo dopo 6 mesi e dopo un anno **esatti sul calendario** (dal 29 maggio al
  29 novembre; se quel giorno la Borsa è chiusa vale l'ultima chiusura prima). Non in giorni di Borsa: ogni Borsa ha
  le sue feste, e i segnali dello stesso giorno finirebbero in giorni diversi, con numeri diversi per il FTSE All-World;
- due metri di paragone sugli stessi giorni: il **FTSE All-World** (VWCE) e la **media di tutte le azioni della lista**
  ("e se avessi scelto a caso?");
- due gruppi: *solo il calo* (prezzi precisi) e *calo + utili + conti* (approssimati): utili degli ultimi 4 trimestri
  più alti dei 4 prima e margine netto positivo, dalla storia trimestrale di Finnhub (la parte `series` della stessa
  risposta `metric=all`, senza richieste in più; salvata corta in `fondamentali.storiaConti`), usando solo i
  trimestri finiti da almeno 60 giorni. Il debito non si prova (la storia gratuita non è affidabile), i giudizi degli
  analisti nemmeno (nessuna fonte gratuita del passato).

In cima la pagina dice il risultato **in parole semplici** ("se avessi comprato ogni azione segnalata, un anno dopo
avresti avuto in media X; con gli stessi soldi nel FTSE All-World Y; meglio N volte su 10"), e avvisa quando una media
più alta del mercato arriva da pochi grandi successi (meglio del mercato meno di 5 volte su 10).
Per ogni gruppo e orizzonte: segnali, risultato medio e mediano, quante volte in guadagno, le medie dei due metri di
paragone e quante volte il segnale ha fatto meglio del FTSE All-World; sotto, gli ultimi 15 segnali di cui si sa già
com'è andata a 6 mesi, con in piccolo sotto quanto ha fatto il FTSE All-World negli stessi mesi. Usa i file dei grafici (5 anni di prezzi, quindi circa 4 anni di controlli) e gira insieme agli
agenti, in `analisi.json` (`backtest`).

**Limiti, scritti anche nella pagina:** la watchlist è fatta di aziende grandi *oggi* (quelle fallite o uscite non ci
sono: il passato sembra migliore di com'era); ogni azione è nella sua valuta e il FTSE All-World in euro (i cambi non
sono contati); niente dividendi, commissioni e tasse. Il passato non garantisce il futuro.

### Le strategie: crearle e provarle sul passato

Il pulsante **Strategie** di Strumenti è la "casa" di tutte le strategie (`agenti/strategie.js`). Una strategia è una
regola che vale per **qualsiasi** strumento: si crea una volta e si prova su quello che si vuole. Tutto si calcola
**nel browser**, con le candele giornaliere dei grafici (`data/grafici/<sigla>.json`, 5 anni): GitHub non vede niente.

**Le mie strategie** (la pagina parte vuota: niente strategie già pronte, le crei tu): "+ Crea una strategia" fa **una domanda alla volta**:
1. *Per cosa è pensata?* **Azioni ed ETF**, **Criptovalute** o **Tutte e due** (con l'avviso che è difficile che una
   regola vada bene per entrambe: si muovono in modo molto diverso). Decide su cosa si può provare (il menu "Su cosa"
   mostra solo quegli strumenti) e compare come etichetta nell'elenco. Le strategie salvate prima valgono per tutte e due.
2. *Quando entrare?* Si parte da una condizione; "+ Aggiungi un'altra condizione per entrare" ne aggiunge altre, che
   devono valere **tutte insieme**. Condizioni: il prezzo è sopra la sua media di N giorni; la media veloce è sopra
   quella lenta; l'RSI a 14 giorni è sotto un valore; il prezzo supera il massimo degli ultimi N giorni; il prezzo è
   almeno l'X% sotto il massimo degli ultimi N giorni.
3. *Quando uscire?* Si parte da **due uscite obbligatorie** (una regola e un limite di perdita, così una perdita non può
   crescere senza fine); "+ Aggiungi un altro modo per uscire" ne aggiunge altre, e **basta la prima che succede**.
   Uscite: il prezzo torna sotto la media; la media veloce scende sotto la lenta; l'RSI sale sopra un valore; il
   prezzo scende sotto il minimo di N giorni; perdo l'X% (limite di perdita); guadagno l'X% (obiettivo); scende
   dell'X% dal punto più alto toccato dopo l'acquisto; sono passati N giorni.
4. *Ecco la tua strategia*: la regola in una frase, da controllare.
5. *Come la chiami?* e si salva.

L'elenco mostra ogni strategia con la sua frase, il risultato dell'ultima prova e **dove lavora** (es. "Al lavoro nel conto
demo su Bitcoin (+1,3%), Ethereum (−7,2%)"; vedi "Strategie al lavoro" nella pagina Demo), con **Prova · Modifica ·
Copia · Elimina**. Al massimo 40 strategie. (Gli indicatori sono pochi di proposito, per partire: altri dopo il blocco 9.)

**Prova sul passato**: si scelgono strategia, strumento (i tuoi titoli, la watchlist, VWCE, le criptovalute della
tabella), periodo (**1, 2, 3 o 5 anni**) e soldi finti (**10.000 €**, cambiabili). Regole del conto finto:
- si guarda la **chiusura** di ogni giorno; se la regola scatta si compra o si vende all'**apertura del giorno dopo**
  (non si compra a un prezzo che si conosce solo a fine giornata);
- il **limite di perdita** e l'**obiettivo di guadagno** invece scattano **durante il giorno**, come un ordine stop dal
  broker: se il minimo (o il massimo) del giorno tocca il livello, si vende a quel prezzo; se il prezzo apre già oltre il
  livello (es. dopo una brutta notizia di notte) si vende all'apertura. Se nello stesso giorno sono toccati tutti e due
  si conta il limite di perdita. Nell'elenco delle operazioni queste vendite hanno "— durante il giorno";
- si compra con tutti i soldi e si vende tutto (una posizione alla volta);
- dopo un'uscita si rientra solo quando le condizioni d'entrata sono tornate **false e poi di nuovo vere** (altrimenti,
  dopo un limite di perdita, si ricomprerebbe il giorno dopo);
- **costi**: 1 € a ordine come su Trade Republic e, per le criptovalute, l'**1% di spread** a ogni acquisto e vendita;
- medie e RSI si calcolano anche sui giorni prima del periodo, così sono pronte dal primo giorno;
- **tenere e basta**: tutti i soldi comprati all'apertura del primo giorno, mai venduti.

La pagina mostra la frase grande ("ha fatto meglio di tenere", "ha perso meno che tenere"…), cosa **direbbe oggi la
regola** (entra, resta dentro, esci, resta fuori: è la tua regola che parla, non un consiglio), valore finale,
operazioni e quante in guadagno, tempo investito, calo peggiore, il grafico contro tenere, la tabella **anno per anno**
(se un anno va benissimo e un altro malissimo, il totale può essere fortuna) e l'elenco delle operazioni. Per i titoli
in un'altra valuta i soldi sono in quella valuta (i cambi non sono contati). Niente tasse e dividendi. Sempre visibile
la **regola d'oro**: se cambi i numeri finché il passato viene bello, stai imbrogliando te stesso.

Le strategie stanno in `localStorage` (`strategie-v1`) e nel **backup dalla versione 8**. Eliminando una strategia che
lavora nel conto demo, la pagina avvisa: si ferma, vende al prezzo di adesso e i soldi tornano nella liquidità.

## La pagina Demo

Un **conto con soldi finti e prezzi veri** ("paper trading"): compro e vendo azioni, ETF e criptovalute per provare
un'operazione prima di usare soldi veri, e vedo nel tempo come sarebbe andata. In cima alla pagina c'è sempre l'avviso
giallo: **è una simulazione, non consulenza finanziaria**. Il codice è in `agenti/demo.js`.

Il conto demo è **separato dai dati veri** (non tocca acquisti, tesi, disciplina, totale del portafoglio) e resta nel
browser (`localStorage`, chiave `demo-v1`); è nel backup dalla versione 7. **Non si confronta con il portafoglio
vero**: nel demo si fanno prove che con il portafoglio vero non c'entrano.

Per non confondersi mai, quando sono nella Demo c'è una **cornice rossa** intorno alla pagina e in alto la scritta
**"DEMO · soldi finti"** (classe `in-demo` su `<body>`, messa da `app.js`).

**Le regole del conto**, uguali per tutto:

- capitale di partenza 10.000 € finti (se ne può scegliere un altro, tra 100 € e 10 milioni);
- **1 € di commissione** a ordine, come su Trade Republic (entra nel costo, come nel portafoglio vero);
- il **prezzo** è l'ultimo che la dashboard conosce: Xetra per i titoli del mio elenco (ogni 30 minuti), la Borsa
  principale per la watchlist (il più recente tra la mappa del mercato e l'analisi degli agenti), **portato in euro**
  con il cambio del giorno (`cambi` in `data/mercato.json`, da Yahoo: euro/dollaro, euro/yen, euro/sterlina…;
  i prezzi di Londra in pence sono divisi per 100). A Borsa chiusa vale l'ultima chiusura. Se manca il prezzo o il
  cambio, lo strumento non si può comprare;
- le **vendite** usano il costo medio, come nel portafoglio vero; niente tasse, e per le criptovalute l'1% di spread (scritto nella pagina).

**Cosa mostra**, con la stessa forma della pagina Portafoglio (stesse schede e stesso disegno del grafico, riusati da
`app.js`): in alto il **valore del conto** con il risultato (▲/▼ € e %), il capitale di partenza e la liquidità; il
**grafico del rendimento** (% oppure €, periodi 1S, 1M, Anno, Tutto: niente "1G", perché watchlist e cripto non hanno
i prezzi ogni 5 minuti). I punti sono quelli annotati un giorno alla volta, nei giorni in cui apro la pagina;
rendimento del periodo = valore di oggi ÷ valore all'inizio del periodo − 1 (con "Tutto", il capitale di partenza).
Poi le **schede delle posizioni demo**, il modulo **Compra / Vendi** con l'anteprima ("compreresti 2,6 quote a
188,22 €…") e un campo facoltativo "Perché lo fai?", il diario delle **operazioni finte** e i **conti passati**
("Ricomincia" chiude il conto e ne tiene il risultato).

**La pagina del titolo in versione demo** (`#demo-titolo=SAP.DE`): toccando la scheda di un titolo del conto demo si
apre la sua pagina, con tutte le analisi degli agenti (grafico, tecnica, conti, concorrenti, notizie), ma **senza
niente di vero**: mentre la pagina si disegna, tutte le parti vedono un portafoglio vero vuoto e nessuna tesi, quindi
spariscono acquisti, rendimento, tesi, "Se vendo" e dividendi incassati. Al loro posto c'è **"La mia posizione demo"**
(quote, prezzo medio, valore, risultato) con **Compra ancora** e **Vendi**, che riportano al modulo della Demo già
compilato. Sul grafico ci sono **solo i pallini delle operazioni demo** (blu acquisti, rossi vendite) e le linee
disegnate lì sono **separate** da quelle della pagina vera (stanno in `demo.disegni`, quindi nel backup del conto
demo). Nella pagina vera del titolo, viceversa, non compare mai niente del demo. Lo stesso vale per le criptovalute:
toccando Bitcoin finto si apre la sua scheda (vedi "Le criptovalute nella pagina Mercato") in versione demo.

**E se avessi comprato VWCE?** L'unico metro di paragone: gli stessi soldi, negli stessi giorni, nell'indice mondiale.
Ogni operazione demo ha un **gemello** in VWCE: a ogni acquisto il gemello compra la stessa cifra di VWCE lo stesso
giorno (con la stessa commissione di 1 €); quando vendo una parte di una posizione (es. il 40% di SAP), il gemello vende
**la stessa parte** del VWCE comprato al posto di quella posizione. Così l'unica differenza è *cosa* ho scelto, non
*quando* ero investito. Il prezzo di VWCE è la chiusura del giorno dell'operazione (`data/storico.json`; a Borsa chiusa
quella del giorno prima), per oggi il prezzo di adesso. La pagina scrive di quanti punti le mie scelte hanno fatto
meglio o peggio. Se le operazioni sono più di 500 le più vecchie si dimenticano e il confronto non si può più rifare
(la pagina lo dice).

**Dove sono i soldi.** Sotto il valore del conto, una barra in tre colori e tre numeri (con la parte sul totale):
**liquidità** (pronta per comprare), **investiti da te** (le tue posizioni al valore di oggi), **strategie: investiti**
(le quote comprate dalle strategie al lavoro, al valore di oggi: i loro soldi che rischiano) e **strategie: in attesa**
(i soldi fermi delle strategie, riservati a loro finché la regola non dice di entrare; tornano liquidi solo fermandole).

**Strategie al lavoro.** Sotto le posizioni c'è "Strategie al lavoro": scegli una tua strategia (creata in Strumenti →
Strategie: il bottone "+ Crea una strategia" della Demo porta lì con l'editor già aperto), **su cosa** (solo gli strumenti per cui è pensata: azioni ed ETF o criptovalute) e **quanti soldi** del conto
demo darle (almeno 50 €, escono dalla liquidità). Da quel momento compra e vende da sola, con lo **stesso motore della
prova sul passato** che va avanti un giorno alla volta: guarda la chiusura di ogni giorno già finito e opera
all'apertura del giorno dopo (limite di perdita e obiettivo: il giorno stesso, come uno stop), con 1 € a ordine e
l'1% di spread per le cripto. **Non serve GitHub**: quando apri la
pagina, ogni strategia recupera i giorni passati dall'ultima volta, quindi il risultato è lo stesso che tu la apra ogni
giorno o una volta a settimana (per i titoli in un'altra valuta i prezzi si portano in euro con il cambio di oggi).
La stessa strategia può lavorare su più strumenti insieme, ognuno con i suoi soldi; le regole sono quelle di oggi della
strategia (se la modifichi, dal giorno dopo lavora con le nuove). Ogni lavoro mostra soldi dati, valore di oggi, se è
dentro o fuori (o se comprerà/venderà all'apertura del prossimo giorno) e "tenere e basta" con gli stessi soldi dallo
stesso giorno, con **Vedi grafico** (la pagina demo del titolo, dove le sue operazioni sono pallini come le tue) e
**Ferma** (vende al prezzo di adesso, i soldi tornano nella liquidità). Le sue operazioni finiscono nel diario con
"Strategia «nome»: motivo" e hanno un loro gemello VWCE. Il lavoro sta dentro il conto: chiudendo il conto
("Ricomincia") sparisce con lui, le strategie restano in Strumenti.

**Costi**: 1 € a ordine come su Trade Republic e, per le criptovalute, anche l'**1% di spread** (la differenza tra prezzo
d'acquisto e di vendita), contato come spesa dell'operazione ("costi … (commissione e spread)"), sia per le tue
operazioni sia per quelle delle strategie. Niente tasse.

### Le criptovalute nella pagina Mercato

Le cripto **non stanno più nella Demo**: sono un mercato come le Borse, quindi hanno un blocco **"Criptovalute"** nella
pagina **Mercato**, subito dopo paura e avidità delle azioni. Nella Demo restano solo comprabili con soldi finti (dal
modulo d'acquisto della Demo: in nessun'altra pagina ci sono bottoni per comprare nel demo).

Nel blocco:
- **Paura e avidità delle criptovalute**, con lo stesso quadrante grande di quella delle azioni (vedi "Paura e avidità").
- **Dominanza di Bitcoin ed Ethereum** e **valore di tutte le cripto** (con la variazione in 24 ore), in riquadri.
- **Correlazione Bitcoin–Nasdaq** in un riquadro, con una frase che la spiega a parole (es. "in questo periodo bilancia
  poco un portafoglio di azioni").
- La **tabella delle dieci più grandi**, numerata e **in ordine di valore totale** (capitalizzazione, la più grande in
  cima): prezzo in euro, variazione in 24 ore, 7 e 30 giorni, distanza dal massimo storico. Non ci sono le monete
  "stabili" (USDT, USDC…, valgono sempre un dollaro), le copie "impacchettate" (Wrapped…, Staked…), i "gettoni" di
  prestiti come Figure Heloc e le monete quasi ferme (meno dell'1% in un giorno, del 2% in una settimana e del 3% in un
  mese). **Toccando una riga si apre la scheda** della criptovaluta.

**La scheda di una criptovaluta** (`#titolo=BTC-EUR`) è la pagina del titolo, con le parti che per una moneta hanno senso:
- in alto il **prezzo di adesso** di CoinGecko con la variazione in 24 ore, posto in classifica, valore totale e scambi
  in 24 ore;
- **"Le informazioni"**: cos'è (descrizione di Wikipedia in italiano, o in inglese se manca), quando è nata, monete in
  circolazione e **monete massime possibili** (se non c'è un limite, la pagina spiega che ogni moneta vale una parte
  sempre più piccola del totale), massimo di sempre, algoritmo. Da CoinGecko (`/coins/{id}`);
- **grafico e analisi tecnica** come per le azioni (candele giornaliere di 5 anni da Yahoo, `BTC-EUR`, calcolate dallo
  stesso agente tecnico; per i prezzi sotto 1 € si tengono 4 cifre significative, es. 0,04147 €);
- **notizie** cercate con il nome ("Solana" criptovaluta), con il **riassunto dell'AI** di Groq: le cripto sono in fondo
  alla coda, quindi se il limite gratuito del giorno finisce restano senza riassunto loro, non i tuoi titoli;
- non ci sono conti, concorrenti, dividendi, cacciatore e avvocato: una criptovaluta non è un'azienda.

Se Yahoo non ha una moneta (succede con quelle nuove, es. Hyperliquid), la scheda ha informazioni e notizie ma niente
grafico, e la pagina lo dice.

**Come si aggiornano.** Le criptovalute si scambiano sempre, quindi oltre ai giri dei prezzi c'è un giro leggero ai
minuti 22 e 52 di ogni ora, **tutti i giorni** (anche di notte e nel fine settimana), che aggiorna solo
`data/cripto.json` e ripubblica il sito (circa un minuto; il repository è pubblico, quindi i minuti di GitHub Actions
sono gratuiti). Ogni giro fa una richiesta a CoinGecko per i prezzi e due a Yahoo. **Una volta al giorno** (e quando
cambia la tabella) si rifanno grafico e analisi tecnica delle dieci schede (`data/grafici/<SIGLA>-EUR.json`, che il
giro degli agenti non cancella). **"Le informazioni"** si chiedono a CoinGecko **due schede per giro** (l'accesso
gratuito dice "troppe richieste" già dopo tre o quattro di fila): in un'ora le hanno tutte, poi si rinnovano una volta a
settimana. CoinGecko funziona anche senza chiave; se un giorno rifiutasse le richieste dai server di GitHub, si può
creare la chiave gratuita **"Demo"** (senza carta) e metterla nel segreto `COINGECKO_API_KEY`. Se una fonte non
risponde, resta il dato del giro prima.

**Dominanza.** Quanta parte del valore di tutte le criptovalute è Bitcoin (o Ethereum), da CoinGecko `/global`. Se
quella di Bitcoin sale, i soldi vanno verso Bitcoin (spesso nei periodi di paura); se scende, verso le altre.
Descrive dove sono i soldi oggi, non dove andranno i prezzi. CoinGecko gratuito **non dà la dominanza del passato**:
la raccogliamo noi, un valore al giorno (ultimi 400 giorni, in `dominanza.storia` di `data/cripto.json`); dopo una
settimana compare il confronto ("una settimana fa", poi "un mese fa", in punti) e dopo due settimane il grafico.

**Correlazione Bitcoin–Nasdaq.** Quanto Bitcoin e il Nasdaq 100 si muovono insieme, da −1 (al contrario) a +1 (sempre
insieme): correlazione di Pearson delle variazioni giornaliere di BTC-USD e `^NDX` (Yahoo, tutti e due in dollari),
solo nei giorni in cui sono aperti tutti e due, negli ultimi 90. Parole: **alta** da 0,6, **media** da 0,3, **bassa**
sopra −0,3, **opposta** sotto. Si calcola una volta al giorno; con meno di 30 giorni in comune non si mostra.

I calcoli sono in `scripts/agenti/cripto.py`, il direttore è `scripts/aggiorna_cripto.py`, la pagina `agenti/cripto.js`.

## La pagina Mercato

Uno sguardo d'insieme sulle Borse, con **solo dati pubblici**. Non è consulenza finanziaria: la pagina mostra
cosa è successo, non dice cosa comprare. I dati li prepara `scripts/aggiorna_mercato.py` su GitHub; la pagina
scarica `data/mappa.json` solo quando apro Mercato (o un'azienda della mappa).

### La mappa del mercato

Un grande rettangolo diviso negli **11 settori** dell'economia (tecnologia, finanza, salute...), e ogni settore
diviso nelle sue aziende, come la "heatmap" di TradingView.

- **Indice**: S&P 500 (circa 500 aziende americane), Euro Stoxx 50 (le 50 più grandi dell'area euro) o la mia
  watchlist (senza i titoli che ho tolto con "Togli"). Gli elenchi arrivano da liste pubbliche gratuite e si
  riscaricano una volta a settimana: l'S&P 500 dal file CSV di
  [datasets/s-and-p-500-companies](https://github.com/datasets/s-and-p-500-companies), l'Euro Stoxx 50 dalla
  tabella di Wikipedia. Un elenco che arriva troppo corto (meno di 450 o 45 aziende) viene scartato: resta quello di prima.
- **Periodo**: oggi (ultima seduta), 1 settimana (5 sedute), 1 mese (21 sedute), da inizio anno
  (rispetto all'ultima chiusura dell'anno prima).
- **Colore** dal rosso al verde passando per il grigio. Il colore più acceso vale ±3% per oggi, ±6% per la settimana,
  ±10% per il mese e ±30% da inizio anno (la legenda sotto la mappa lo mostra).
- **Grandezza** dei riquadri: *Smorzata* (predefinita: la radice quadrata della capitalizzazione, così le grandi
  restano grandi ma si vedono anche le piccole), *Capitalizzazione* (pura) o *Uguali*. Un'azienda senza
  capitalizzazione prende quella mediana dell'indice.
- Ogni gruppo di pulsanti (Indice, Periodo, Grandezza) ha il suo **nome** e un tasto **"i"**: toccandolo si apre sotto
  i pulsanti una spiegazione breve di ogni scelta, con quella attiva evidenziata; un secondo tocco la chiude.
  Con il mouse, restando sopra un pulsante compare la spiegazione di quella scelta.
- In ogni riquadro, se c'è posto: **logo** (da Finnhub; se manca, un cerchio con l'iniziale), **sigla** e **variazione**.
  Il carattere si adatta al riquadro (da 24 pixel fino a 7), così la sigla compare quasi ovunque. Sui riquadri dove non
  si legge tutto, il **primo tocco** apre un **fumetto** con nome, settore, capitalizzazione e le variazioni dei quattro
  periodi, più il pulsante "Apri la pagina"; con il mouse il fumetto compare passandoci sopra.
  Toccando un riquadro si apre la **pagina del titolo**. Se gli agenti non seguono quell'azienda (non è nella
  watchlist) la pagina mostra prezzo, variazioni, settore, capitalizzazione e la linea dell'ultimo mese,
  al posto delle analisi.
- **Sul telefono** la mappa mostra prima solo i settori: tocco un settore e si ingrandisce. Su iPad e computer
  si vedono tutti i settori con le loro aziende, e toccando il nome di un settore lo si ingrandisce.

Da dove arrivano i dati:

- **Prezzi**: Yahoo Finance, a **gruppi di 20 titoli** per richiesta (circa 600 titoli, una trentina di richieste),
  a ogni giro (ogni 30 minuti nei giorni di Borsa). Se Yahoo non dà un titolo, restano i suoi numeri del giro prima.
- **Capitalizzazione**: dall'**elenco pubblico del Nasdaq** (`api.nasdaq.com/api/screener/stocks`, gratuito, senza chiave):
  **una sola richiesta** dà tutte le aziende quotate in America, nei due giri degli agenti. Copre quasi tutto l'S&P 500
  (502 su 503) e le europee quotate in America con un ADR "di listino" (ASML, SAP, TotalEnergies...).
  Così l'S&P 500 ha subito le grandezze giuste, senza aspettare Finnhub.
- **Logo** (e capitalizzazione di chi manca al Nasdaq): Finnhub (`/stock/profile2`, gratuito), **una volta a settimana**
  per azienda, nei due giri degli agenti, al massimo 150 aziende per giro e una richiesta al secondo (il limite gratuito
  è 60 al minuto), prima quelle che il Nasdaq non conosce (le europee quotate solo "fuori listino", es. LVMH → `LVMUY`).
  La capitalizzazione è in dollari ed è indicativa. Finché manca, la pagina lo dice e usa la grandezza media.
- Con molte aziende (S&P 500) la mappa è **più alta**, così i riquadri non diventano minuscoli.
- `data/mappa.json` (i riquadri) e `data/anagrafica.json` (elenchi e profili già chiesti, serve solo ai giri
  successivi) non sono nel repository: vivono nel sito pubblicato, come gli altri dati.

### Paura e avidità

Due indicatori a semicerchio (quello delle azioni nel suo riquadro, quello delle cripto nel blocco "Criptovalute"), da 0 (**paura estrema**: si vende) a 100 (**avidità estrema**: si compra), con il valore
di una settimana e di un mese prima. Descrivono l'umore di adesso: non dicono dove andranno i prezzi.
Fasce: sotto 25 paura estrema, 25-46 paura, 47-54 neutrale, 55-75 avidità, da 76 avidità estrema.

- **Criptovalute**: l'indice gratuito di [alternative.me](https://alternative.me/crypto/fear-and-greed-index/)
  (uno al giorno), scaricato nei due giri degli agenti.
- **Azioni**: calcolato da noi a ogni giro (l'indice della CNN non è scaricabile gratis), media di quattro pezzi da 0 a 100:
  1. *Andamento*: l'S&P 500 rispetto alla sua media di 125 sedute (+8% sopra = 100, −8% sotto = 0);
  2. *Volatilità*: il VIX rispetto alla sua media di 50 sedute (30% sotto = 100, 30% sopra = 0);
  3. *Ampiezza*: quante aziende dell'S&P 500 sono sopra la loro media a 50 giorni (20% = 0, 80% = 100);
  4. *Massimi e minimi*: tra le aziende entro il 3% dal massimo o dal minimo di un anno, la quota di quelle vicine al massimo.

  Le soglie stanno in `PAURA` dentro `scripts/agenti/mercato.py`. Con meno di tre pezzi disponibili il numero non viene mostrato.

### I numeri dell'economia

| Numero | Fonte (gratuita, senza chiave) | Quando |
|---|---|---|
| Tasso BCE (sui depositi) | Portale dati della BCE (`FM.B.U2.EUR.4F.KR.DFR.LEV`) | due volte al giorno |
| Tasso Fed (forchetta e tasso effettivo) | Fed di New York (`markets.newyorkfed.org`, EFFR) | due volte al giorno |
| Inflazione area euro | Eurostat (`prc_hicp_minr`, variazione annua) | due volte al giorno |
| Indice dei prezzi area euro, mese per mese dal 2015 (pagina Strumenti) | Eurostat (`prc_hicp_minr`, `unit=I15`) | due volte al giorno |
| Date delle riunioni BCE e Fed (calendario della pagina Strumenti) | pagine ufficiali ecb.europa.eu e federalreserve.gov | due volte al giorno |
| Inflazione USA | Ufficio statistico USA, BLS (indice `CUUR0000SA0`, variazione rispetto allo stesso mese dell'anno prima) | due volte al giorno |
| Euro/dollaro, petrolio Brent, oro | Yahoo Finance (`EURUSD=X`, `BZ=F`, `GC=F`) | a ogni giro |

FRED (la banca dati della Fed di St. Louis) sarebbe stata comoda, ma nelle prove non rispondeva: per questo si usano
direttamente le fonti ufficiali. La vecchia serie dell'inflazione della BCE (`ICP`) è ferma a dicembre 2025, sostituita
da quella di Eurostat. Se una fonte non risponde resta il suo valore di prima. Tutto finisce in `data/mercato.json`
(pochi kB, non nel repository).

### Le nuove quotazioni (IPO)

Dal **calendario gratuito di Finnhub** (`/calendar/ipo`), dalla settimana scorsa al prossimo mese, due volte al giorno
(serve il segreto `FINNHUB_API_KEY`). Restano:

- le **grandi**: almeno **1 miliardo di dollari** raccolto, oppure almeno **10 notizie** nell'ultimo mese (Finnhub `/company-news`);
- le **più piccole** solo nei settori **intelligenza artificiale, tecnologia, difesa, energia** (dal settore di Finnhub,
  se c'è già, o dalle parole del nome: "AI", "Software", "Defense", "Solar"...), segnate **"da osservare"**.

Le SPAC (società di acquisizione, "scatole vuote" quotate per comprare un'altra azienda) e le quotazioni ritirate
vengono saltate. Per ogni quotazione scelta c'è **una riga su cosa fa l'azienda**, presa da Wikipedia (prima in italiano,
poi in inglese, gratuita), perché Finnhub gratis non dà la descrizione. La riga si accetta solo se la pagina trovata
ha nel titolo il nome dell'azienda; altrimenti la scheda dice "descrizione non ancora disponibile".
Per stare nei limiti, settore e notizie si chiedono al massimo per 40 quotazioni a giro e ognuna ogni 3 giorni
(l'archivio sta in `data/anagrafica.json`). Le soglie sono in `IPO` dentro `scripts/agenti/mercato.py`.

Nella pagina **Oggi**, la settimana della quotazione compare la riga **Nuove quotazioni** (bordo giallo), che porta
direttamente al riquadro nella pagina Mercato.

## Le fonti dei dati e i loro limiti

| Dato | Fonte | Note |
|---|---|---|
| Prezzi, storico, analisi tecnica, dividendi e split | Yahoo Finance (grafico) | Senza chiave. Funziona dai server di GitHub |
| Conti delle aziende, giudizi degli analisti, trimestrali | **Finnhub**, con chiave gratuita (`FINNHUB_API_KEY` nei Secrets) | Il piano gratuito copre le aziende quotate negli Stati Uniti: per questo ogni titolo ha una sigla americana (campo `usa`) |
| Notizie | Google News, Bing News, Yahoo Finance | Senza chiave |
| Riassunto delle notizie | Groq (AI gratuita, senza carta di credito) | Con la chiave gratuita `GROQ_API_KEY` nei Secrets |
| Profilo dell'azienda, concorrenti | Wikipedia (cosa fa), Finnhub (settore, sede, sito, capitalizzazione, concorrenti e loro numeri) | Una volta a settimana per titolo |
| Nuove quotazioni (IPO) | Finnhub (calendario, settore, notizie), Wikipedia (descrizione) | Con la chiave gratuita di Finnhub |
| Crisi del passato (pagina Strumenti) | Yahoo Finance (prezzi dei titoli dal 2007, MSCI World e cambio euro/dollaro) | Senza chiave, una volta sola |
| Confronto tra settori (pagina Strumenti) | Yahoo Finance (11 ETF settoriali MSCI World e VWCE, su Xetra) | Senza chiave, a ogni giro |
| Paura e avidità, numeri dell'economia | alternative.me, BCE, Fed di New York, Eurostat, BLS, Yahoo Finance | Senza chiave. Vedi "La pagina Mercato" |
| Cambi delle valute (pagina Demo) | Yahoo Finance (euro/dollaro, euro/yen, euro/sterlina e altre 10) | Senza chiave, a ogni giro |
| Criptovalute (pagina Mercato e Demo) | CoinGecko (prezzi in euro delle più grandi, informazioni delle schede), Yahoo Finance (candele giornaliere delle dieci schede), Wikipedia (descrizioni) | Senza chiave; chiave gratuita "Demo" facoltativa (`COINGECKO_API_KEY`). Ogni 15-30 minuti, tutti i giorni |
| Mappa del mercato | Yahoo Finance (prezzi, a gruppi di 20), Nasdaq (capitalizzazioni), Finnhub (loghi), liste pubbliche (elenchi degli indici) | Vedi "La pagina Mercato" |

**Come ci si è arrivati** (prove dal vivo del 14-15 novembre 2026, fatte dai server di GitHub):

1. *Yahoo Finance* dà i prezzi, ma **rifiuta le richieste dei fondamentali** che partono da GitHub (errore 429).
   Esistono librerie che si fingono un browser per farsi accettare: scelta scartata, perché aggira un rifiuto esplicito.
2. *Alpha Vantage* gratuito: i fondamentali sono diventati a pagamento (resta gratis solo il calendario delle trimestrali).
3. *Finnhub* gratuito: dà circa 130 numeri di bilancio per azienda, i giudizi degli analisti mese per mese,
   le sorprese sulle trimestrali e la data della prossima. **Non dà il target price medio** (a pagamento)
   e non copre le sigle europee dirette, ma copre le stesse aziende con la loro sigla americana
   (SAP → `SAP`, Airbus → `EADSY`, Toyota → `TM`, LVMH → `LVMUY`...).

**Conseguenze sul progetto:**

- Il quarto segnale del cacciatore non è "target almeno +15%" ma "**almeno il 60% degli analisti è positivo**".
  Se un giorno la fonte desse il target, il codice userebbe quello (è già previsto).
- Il mio target lo scrivo io nella scheda tesi (lo si trova su Trade Republic): la barra di avanzamento usa quello.
- I conti sono quelli della quotazione americana: percentuali, margini e giudizi valgono per l'azienda;
  il calo dai massimi è calcolato sui prezzi della Borsa principale (Yahoo).
- Per le aziende non americane due numeri ricavati con un calcolo (utili attesi e debito netto ÷ EBITDA) nella prova
  dal vivo risultavano sbagliati: restano vuoti, e gli agenti usano la crescita degli utili già realizzata e il
  rapporto debito ÷ capitale, che arrivano direttamente dalla fonte.
- Un'azienda senza sigla americana, o non coperta dal piano gratuito, resta nella watchlist con analisi tecnica
  e notizie ma senza fondamentali: la pagina Occasioni le elenca.
- Solo `scripts/agenti/finnhub.py` e `fondamentale.py` conoscono la forma dei dati di Finnhub:
  cambiare fonte non tocca gli altri agenti.

Per ricontrollare le fonti: **Actions → Prova agenti → Run workflow**. La tabella compare sotto "Summary".

## Privacy

Il codice è pubblico, ma **quote, capitale investito, prezzi d'acquisto e tesi non sono nel codice**:
ognuno li inserisce dalla pagina e restano salvati solo nel proprio browser (`localStorage`).
Chi apre il link vede una dashboard vuota e può usarla per sé.
Il backup ("Copia backup" nella pagina Portafoglio o nella pagina Altro) contiene acquisti e vendite, tesi, titoli tolti dalla watchlist,
linee disegnate sui grafici, titoli venduti del tutto, i dati della pagina Disciplina (revisioni mensili, date delle
trimestrali viste), quelli della pagina Strumenti (importi, acquisti in programma, impostazioni delle simulazioni) e il conto
con soldi finti della pagina Demo (dalla versione 7 del backup) e le strategie (dalla versione 8). Un backup più vecchio si può ancora ripristinare: le parti che non conteneva restano come sono.
Con la protezione accesa (vedi sotto) il backup è **cifrato**.

## Sicurezza: password e Face ID

Nella pagina **Altro** si può proteggere tutto ciò che è personale (acquisti e vendite, tesi, diario e revisioni,
conto demo, strategie, importi degli strumenti, disegni, watchlist) con una **password**. Il codice è in `agenti/cassaforte.js`.

- **Cosa succede**: i dati vengono cifrati nel browser e nel `localStorage` resta solo il pacchetto `cassaforte-v1`,
  illeggibile senza la chiave; i cassetti in chiaro vengono cancellati (solo dopo aver controllato di riuscire a rileggere
  il pacchetto). Le preferenze (tema, periodi dei grafici, filtri) restano in chiaro: non sono dati personali.
- **Come**: una chiave casuale AES-GCM a 256 bit cifra i dati; la chiave è chiusa con la password (PBKDF2-SHA256,
  600.000 passaggi, sale casuale) e, se aggiunto, con **Face ID / impronta**: una passkey del dispositivo con l'estensione
  **PRF** di WebAuthn, che dopo il riconoscimento restituisce un segreto da cui nasce un'altra chiave (HKDF). Tutto con
  WebCrypto, già dentro il browser: niente server, niente librerie. Face ID richiede iOS/iPadOS 18 o un browser recente;
  dove non c'è, si usa la password.
- **Sblocco**: all'apertura la pagina mostra solo la schermata di sblocco (prova subito Face ID, se attivo). Dopo
  **5 minuti in secondo piano** si richiude da sola; "Blocca ora" la richiude subito.
- **Backup cifrato**: con la protezione accesa, "Copia backup" dà un testo cifrato (con dentro la chiave chiusa con la
  password di quel momento). Per ripristinarlo serve quella password, anche se poi l'hai cambiata.
- **Se dimentichi la password i dati non si recuperano**: nessuno può aprirli. Sulla schermata di sblocco c'è solo
  "Ho dimenticato la password", che cancella i dati del dispositivo (con due conferme) per ripartire, magari da un backup.
- Togliere la protezione chiede la password e rimette i dati in chiaro.

### Modalità privacy

L'**occhio in alto a destra** (sempre visibile, accanto alla striscia dei prezzi) nasconde con "•••" tutti gli importi
personali e le quote, in ogni pagina: valore, investito, guadagni in euro, "Se vendo oggi", dividendi che incasseresti,
conto demo, importi degli strumenti, assi in euro dei grafici. Restano visibili le **percentuali** e i **prezzi di Borsa**
(sono pubblici e servono a leggere le analisi). Un altro tocco li rimostra; la scelta resta salvata sul dispositivo.
"Copia per l'analisi" copia comunque i numeri veri. Lo stesso interruttore è anche nella pagina Altro.
Come funziona: tutti gli importi passano da `euro()`, `euroTondo` e `quote()` (app.js), che guardano l'interruttore;
i prezzi pubblici usano `formatoEuro` / `prezzoIn`, che non si nascondono mai.

## Com'è fatto

| File | A cosa serve |
|---|---|
| `index.html` | Lo scheletro della pagina: le viste Oggi, Portafoglio, Occasioni, Mercato, Disciplina, Strumenti, Demo, Altro e Titolo, la schermata di sblocco |
| `style.css` | L'aspetto: colori, spazi, tema chiaro e scuro (automatico in base al dispositivo, o scelto dal selettore in fondo alla pagina). I caratteri (IBM Plex Sans e Mono) sono caricati da Google Fonts |
| `app.js` | Il cervello: legge i dati, fa i calcoli del portafoglio, salva sul dispositivo, cambia pagina |
| `agenti/*.js` | La parte di pagina di ogni agente (vedi tabella sopra); `agenti/glossario.js` è il glossario con la "i"; `agenti/grafico.js` è il grafico del prezzo; `agenti/disciplina.js` è la pagina Disciplina (solo dati personali, niente agenti su GitHub); `agenti/mercato.js` è la pagina Mercato; `agenti/strumenti.js` è la pagina Strumenti (con `agenti/simulazioni.js`, `agenti/confronti.js`, `agenti/calendario.js`, `agenti/backtest.js` e `agenti/strategie.js`); `agenti/demo.js` è la pagina Demo (il conto con soldi finti), e `agenti/cripto.js` (il blocco "Criptovalute" di Mercato, la scheda di ogni criptovaluta); `agenti/cassaforte.js` è il "portinaio" dei dati personali (in chiaro, cifrati con la password o finti della modalità ospite) `agenti/altro.js` la pagina Altro, con le pagine di servizio: `agenti/stato.js` (Stato del sistema e avviso "Prezzi fermi"), `agenti/ospite.js` (modalità ospite), `agenti/progetto.js` (Il progetto e feedback), `agenti/impara.js` (il mini-corso); `agenti/esporta.js` e `agenti/importa.js` esportano in CSV/PDF e importano da Trade Republic |
| `sw.js` | Il servizio offline (*service worker*): tiene una copia dei file pubblici per aprire la pagina senza internet |
| `librerie/` | Lightweight Charts di TradingView (la libreria del grafico del prezzo) e la sua licenza |
| `data/titoli.json` | I titoli del portafoglio, con le parole da cercare nelle notizie (e, per gli ETF, la descrizione del profilo) |
| `data/watchlist.json` | Le grandi aziende che il cacciatore tiene d'occhio |
| `data/prezzi.json`, `storico.json`, `intraday.json`, `notizie.json`, `allarmi.json`, `analisi.json`, `serie.json`, `ai.json`, `riassunti.json`, `mappa.json`, `anagrafica.json`, `mercato.json`, `cripto.json`, `stato.json`, `grafici/` | **Non sono nel repository**: li crea GitHub Actions e stanno solo nel sito pubblicato (prezzi, storico, notizie, allarmi inviati, lavoro degli agenti, linee dei grafici tecnici, analisi dell'AI, candele di 5 anni di ogni titolo, criptovalute e strategie con soldi finti) |
| `scripts/aggiorna_prezzi.py` | Scarica prezzi, storico e notizie e manda gli allarmi (ogni 30 minuti) |
| `scripts/aggiorna_analisi.py` | Il direttore degli agenti (due volte al giorno) |
| `scripts/aggiorna_mercato.py` | Il direttore della pagina Mercato: prezzi della mappa, paura e avidità delle azioni, cambio, petrolio e oro a ogni giro; elenchi degli indici, profili Finnhub, tassi, inflazione, paura delle cripto e nuove quotazioni due volte al giorno |
| `scripts/aggiorna_cripto.py` | Il direttore delle criptovalute: prezzi di CoinGecko e le due strategie con soldi finti a ogni giro (anche nel fine settimana); una volta al giorno grafici e analisi tecnica delle dieci schede, e "Le informazioni" due schede per giro |
| `scripts/agenti/*.py` | I calcoli di ogni agente |
| `scripts/stato_sistema.py` | Il quaderno di bordo: alla fine di ogni giro scrive `data/stato.json` (esito di ogni passo, ora dei dati, ultimi 30 giri) per la pagina "Stato del sistema" |
| `scripts/prova_agenti.py` | Le prove automatiche degli agenti |
| `scripts/trova_sigla.py` | Programma di prova: dice quali sigle riconosce Yahoo Finance |
| `scripts/confronta_borse.py` | Programma di prova: confronta i prezzi di Xetra, Francoforte, Stoccarda e Monaco |
| `.github/workflows/pubblica-sito.yml` | Il giro completo: prezzi, allarmi, agenti, cripto, pubblicazione. Lo fa partire il servizio esterno cron-job.org (vedi "Avvio esterno dei giri"); GitHub tiene solo due orari di riserva per gli agenti |
| `.github/workflows/prova-agenti.yml` | Le prove automatiche e la prova dal vivo delle fonti |
| `.github/workflows/confronta-borse.yml` | Il pulsante "Run workflow" per il confronto tra borse |

## Impara: il mini-corso

**Altro → Impara** (`#impara`, una lezione si apre con `#impara=etf`, `azioni`, `tecnica`, `rischio`, `tasse`,
`disciplina`). Sei lezioni da circa 5 minuti, scritte come dati in `agenti/impara.js`:

1. **Gli ETF**: indice, TER, accumulazione e distribuzione, UCITS, rischio di cambio.
2. **Le azioni e il P/E**: utili, dividendi, come leggere il P/E e i suoi limiti.
3. **L'analisi tecnica**: candele, medie mobili, RSI, supporti e resistenze; perché descrivono il passato.
4. **Rischio e diversificazione**: calo massimo, volatilità, beta, correlazione, piano di accumulo.
5. **Tasse e commissioni**: 26% e 12,5%, cripto 33% dal 2026, perdite compensabili per 4 anni (ma non con i guadagni
   degli ETF), bollo/IVAFE 0,2%, regime amministrato, commissioni, spread, effetto dei costi nel tempo.
6. **Psicologia e disciplina**: gli errori più comuni; tesi, regole scritte prima, diario.

Ogni lezione ha un esempio, il rimando alla pagina della dashboard dove si usa quel concetto e una domanda
"Mettiti alla prova" con la spiegazione. Le parole tecniche hanno la "i" del **glossario** (`agenti/glossario.js`,
ora 50 voci); al contrario, il riquadro del glossario ha il link "Leggi la lezione" (terzo valore della voce).
In fondo all'elenco c'è il glossario completo in ordine alfabetico. Le regole fiscali sono quelle italiane note a fine
2026 e la lezione lo dice: vanno ricontrollate quando cambiano. Nessuna lezione dice cosa comprare o vendere.

## Il progetto e il feedback

**Altro → Il progetto** (`#progetto`) è la pagina di presentazione, pensata per chi vede la dashboard la prima volta
(e utile per il CV): cosa fa ogni pagina, com'è fatta (sito statico, agenti su GitHub Actions, dati personali cifrati
solo sul dispositivo), tecnologie, fonti gratuite e principi. Ha il pulsante "Prova con un portafoglio finto" (modalità
ospite) e il collegamento al codice su GitHub, ricavato dall'indirizzo del sito (nessun nome scritto nel codice).

**Lascia un feedback** (nella pagina del progetto e in Altro, codice in `agenti/progetto.js`) apre su GitHub un nuovo
messaggio (issue) già impostato con tre domande guida. Gratuito, senza chiavi; chi scrive deve avere un account GitHub,
e nel repository devono essere attive le Issues. Nel messaggio la pagina aggiunge solo la pagina di provenienza e il tipo
di dispositivo, **mai dati del portafoglio**. Dal computer (localhost) il pulsante avvisa che funziona solo sul sito pubblicato.

## Modalità ospite (portafoglio finto)

Per far provare o mostrare la dashboard senza i propri numeri: **Altro → Modalità ospite → Prova con un portafoglio finto**
(anche dalla schermata di sblocco, "Entra come ospite", e dal messaggio di Oggi quando il portafoglio è vuoto).
Codice in `agenti/ospite.js`. Si chiama "ospite" e non "demo" per non confonderla con la pagina Demo (conto con soldi finti).

- Il portafoglio finto: 4 rate di VWCE, SAP e Airbus comprati nell'ultimo anno **ai prezzi veri di quei giorni**
  (dallo storico), un ETF già venduto (nel diario), due tesi. Si può modificare tutto: acquisti, vendite, tesi, conto demo.
- **I dati veri non vengono mai toccati**: finché sei ospite il "portinaio" (`agenti/cassaforte.js`) legge e scrive solo
  nel `sessionStorage` della scheda (`ospite-v1`), non nel `localStorage` né nella cassaforte cifrata. Da ospite non ci
  sono password, backup e ripristino.
- Una barra viola in alto (che resta visibile scorrendo) ricorda che è finto. **Esci** (o chiudere la scheda) cancella il
  portafoglio finto e riporta ai dati veri (o alla schermata di sblocco). Ricaricando la pagina si resta ospite.

## Stato del sistema

Dalla pagina **Altro → Stato del sistema** (`#stato`, codice in `agenti/stato.js`) si vede se GitHub sta lavorando bene:

- **I dati**: per prezzi, notizie, analisi degli agenti, riassunti, pagina Mercato e criptovalute, l'ora dell'ultimo
  aggiornamento e un pallino: verde = ok, giallo = **in ritardo** (doveva arrivarne uno più recente), grigio = manca.
  "In ritardo" segue gli orari dei giri: prezzi, notizie e mercato ai minuti 7 e 37 dalle 7 alle 20 UTC nei giorni feriali
  (margine 90 minuti, per i ritardi di avvio); agenti alle 11:53 e 21:23 UTC (margine 3 ore); cripto ogni
  mezz'ora, tutti i giorni (margine 2 ore).
- **Il lavoro su GitHub**: l'esito di ogni passo dell'ultimo giro in cui ha lavorato (prezzi e notizie, agenti, profili,
  mercato, cripto) con le sue fonti: ok, errore, interrotto; quando è andato bene l'ultima volta o male l'ultima volta.
- Servizi facoltativi (Groq, AI), gli **ultimi giri** con un pallino per passo, gli avvisi lasciati dagli agenti e il
  collegamento ad Actions (ricavato dall'indirizzo del sito, senza nomi scritti nel codice).
- **Avviso in cima a ogni pagina**: se i prezzi sono fermi oltre il margine, compare il riquadro rosso "Prezzi fermi"
  (toccandolo si apre lo stato del sistema). Senza internet c'è invece l'avviso "Sei offline".
- Da dove arriva: alla fine di ogni giro `scripts/stato_sistema.py` scrive `data/stato.json` (gli esiti dei passi arrivano
  dal workflow, `steps.<passo>.outcome`; tiene gli ultimi 30 giri). Come gli altri file dei dati, non è nel repository.

## Esportare portafoglio e diario (CSV e PDF)

Nella pagina **Altro → I miei dati → Esporta** (codice in `agenti/esporta.js`):

- **Portafoglio (CSV)**: una riga per titolo (nome, sigla, ISIN, tipo, quote, investito, prezzo medio, prezzo, valore,
  guadagno in € e %, già incassato da vendite).
- **Diario (CSV)**: una riga per ogni acquisto e vendita, anche dei titoli venduti del tutto, dalla più vecchia: quote,
  importo, prezzo per quota, guadagno delle vendite, motivo, voto sulla tesi ed errore principale.
- I CSV sono "all'italiana" (punto e virgola, virgola nei decimali, UTF-8 con BOM): Excel e Numbers li aprono già in colonne.
  Sull'iPad/iPhone con la dashboard aperta dalla schermata Home si apre **Condividi** (Salva in File, Mail…).
- **Portafoglio e diario (PDF)**: un rapporto nero su bianco (riepilogo, titoli, diario). Niente librerie: si apre la
  stampa del dispositivo e si sceglie "Salva come PDF" (su iPad/iPhone: Condividi → Salva in File).
- I file hanno i numeri veri anche con la modalità privacy accesa, e restano sul dispositivo finché non li mandi tu.

## Importare i movimenti da Trade Republic

Nella pagina **Altro → Importa da Trade Republic** (codice in `agenti/importa.js`) si carica il file dei movimenti
invece di scrivere a mano ogni acquisto.

- **Che file serve**: il **CSV** dell'"Esportazione transazioni" dell'app di Trade Republic (disponibile dall'aprile 2026,
  solo nell'app per telefono: Profilo → Estratti conto / Documenti → Esportazione transazioni → periodo → crea).
  Gli estratti conto in PDF **non** vanno bene: solo il CSV.
- **Cosa si prende**: acquisti, vendite e rate dei piani di accumulo (categoria `TRADING`, tipi `BUY`/`SELL`/piano;
  anche le varianti tedesche e italiane, es. `Kauf`/`Verkauf`) dei titoli di `data/titoli.json`, riconosciuti da ISIN,
  sigla o nome. Si saltano dividendi, interessi, carta, bonifici e ordini annullati, e la pagina dice quanti.
- **Gli importi**: acquisto = importo + commissione (come "Importo pagato"); vendita = importo − commissione, tasse
  escluse (come "Incassato"). Motivo: "Importato da Trade Republic".
- **Prudenza**: Trade Republic non pubblica il formato esatto, che può cambiare. Le colonne si riconoscono dal nome
  (inglese, tedesco o italiano), con virgola o punto e virgola, decimali col punto o con la virgola. Prima di aggiungere
  c'è sempre un'**anteprima** (con un menu per scegliere il titolo giusto); i movimenti già presenti (stesso titolo,
  giorno e quote) non si doppiano; vendite di quote comprate prima del periodo esportato fanno saltare quel titolo;
  "Annulla l'importazione" rimette tutto com'era finché non ricarichi la pagina. Se il file non è riconosciuto, la pagina
  elenca le colonne trovate.
- Il file si legge sul dispositivo: non viene mandato da nessuna parte.

## Senza internet

La dashboard funziona anche **offline**, con gli ultimi dati scaricati. Lo fa `sw.js`, un *service worker*: un piccolo
programma che il browser tiene accanto alla pagina e che salva una copia di ogni file pubblico scaricato (codice, stile,
`data/*.json`, grafici dei titoli già aperti, caratteri).

- **Con internet** chiede sempre prima il file nuovo al sito ("prima la rete") e aggiorna la copia: la pagina è sempre
  l'ultima versione (niente `app.js` vecchi tenuti in memoria). Delle versioni dello stesso file (`app.js?v=…`) tiene solo l'ultima.
- **Senza internet** passa le copie salvate; in cima alla pagina compare l'avviso giallo "Sei offline", con l'ora dei prezzi.
  Le pagine e i grafici mai aperti prima non ci sono, finché non torna la rete.
- Le copie sono solo di **file pubblici**: i dati personali restano nel `localStorage` (o nella cassaforte cifrata).
- Funziona su https (il sito pubblicato) e su `localhost`; il workflow copia `sw.js` nel sito.

## Come viene pubblicato il sito

Il sito è pubblicato da **GitHub Actions** (non direttamente dal ramo `main`):
il workflow scarica i prezzi, li mette nei file `data/` **del sito pubblicato** e pubblica.
I prezzi quindi non vengono salvati nel repository e la cronologia contiene solo le modifiche al codice.
Tra un giro e l'altro i dati restano nel sito stesso: a ogni giro vengono riscaricati, aggiornati e ripubblicati.
I file dei grafici (uno per titolo) viaggiano da un giro all'altro in un unico pacchetto, `data/grafici.tar.gz`.

### Avvio esterno dei giri (cron-job.org)

**Perché.** All'inizio gli orari li teneva GitHub (gli avvii "programmati" di Actions). Dal 12 dicembre 2026 GitHub ha
cominciato a saltarne quasi tutti: 2-4 giri al giorno invece di 25-30, senza nessun errore. Non è un guasto nostro:
GitHub non garantisce gli avvii programmati e, quando i suoi server sono carichi, li ritarda o li salta.
Il pulsante **Run workflow** invece funziona sempre. Così ora a premerlo, agli orari giusti, è un servizio esterno
gratuito: **cron-job.org**.

**I tipi di giro.** Il pulsante Run workflow ha una scelta "giro":

| giro | cosa fa | quando (ora UTC) |
|---|---|---|
| `prezzi` | prezzi, notizie, allarmi, mappa del Mercato, cripto; gli agenti solo se l'analisi ha più di 30 ore | lun-ven, minuti 7 e 37, dalle 7 alle 20 |
| `agenti` | come `prezzi`, più l'analisi completa degli agenti, i profili delle aziende e il lavoro lento del Mercato | lun-ven alle 11:53 e alle 21:23 |
| `cripto` | solo le criptovalute (circa un minuto) | tutti i giorni, minuti 22 e 52 |

Una modifica al codice unita in `main` fa un giro `prezzi`. GitHub tiene due soli orari suoi, **di riserva**, alle
12:23 e alle 21:53 UTC: se il giro `agenti` di mezz'ora prima non è partito (analisi più vecchia di 8 ore) lo rifanno,
altrimenti aggiornano solo i prezzi. Così, se cron-job.org si ferma, l'analisi arriva lo stesso (quando GitHub ci riesce).

**Come si prepara (una volta sola).**

1. **Il token su GitHub** (la "chiave" che permette a cron-job.org di premere il pulsante):
   Impostazioni del profilo → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token.
   - Repository access: **Only select repositories** → solo questo repository.
   - Permissions → Repository permissions → **Actions: Read and write**. Nient'altro.
   - Scadenza: al massimo un anno. Segnati la data: quando scade, i giri si fermano finché non ne crei uno nuovo.

   Con questo token si può solo far partire (e vedere) i flussi di questo repository: non si legge il codice e non si
   cambia niente. Se cron-job.org venisse violato, il peggio è che qualcuno faccia partire tanti giri: in quel caso
   cancella il token su GitHub e il problema finisce lì.
2. **Su cron-job.org** (account gratuito) crea **quattro** lavori ("cronjob"), tutti uguali tranne orario e giro:
   - URL: `https://api.github.com/repos/<utente>/<repository>/actions/workflows/pubblica-sito.yml/dispatches`
     (con il tuo nome utente e il nome di questo repository, come appaiono nell'indirizzo di GitHub)
   - Schedule: **Custom**, fuso orario **UTC**, con queste espressioni:

     | lavoro | espressione | giro |
     |---|---|---|
     | Prezzi | `7,37 7-20 * * 1-5` | `prezzi` |
     | Agenti pranzo | `53 11 * * 1-5` | `agenti` |
     | Agenti sera | `23 21 * * 1-5` | `agenti` |
     | Cripto | `22,52 * * * *` | `cripto` |

   - Advanced → Request method: **POST**
   - Headers: `Authorization: Bearer <il token>`, `Accept: application/vnd.github+json`,
     `X-GitHub-Api-Version: 2022-11-28`, `Content-Type: application/json`
   - Request body: `{"ref":"main","inputs":{"giro":"prezzi"}}` (con `agenti` o `cripto` al posto di `prezzi`)
   - Notifications: accendi l'email "se il lavoro fallisce", così sai subito se il token è scaduto.
3. **Prova**: nella pagina del lavoro, "Test run". La risposta giusta è **204** (vuol dire "fatto"); in
   Actions deve comparire un giro nuovo. 401 = token sbagliato o scaduto; 403 = al token manca "Actions: Read and
   write"; 404 = indirizzo sbagliato (o il token non vede questo repository); 422 = testo del body sbagliato.

Per controllare nel tempo: la pagina **Stato del sistema** mostra gli ultimi giri con il loro tipo e segna in giallo
i dati in ritardo; se i prezzi restano fermi compare il riquadro rosso "Prezzi fermi".

## Da dove vengono i prezzi

I prezzi sono quelli di **Xetra** (Borsa tedesca, 9:00-17:30) presi da Yahoo Finance.
Sotto il totale la pagina scrive la borsa, l'ora dell'ultimo scambio e quando GitHub ha controllato i prezzi.

Trade Republic invece valuta le posizioni con il **prezzo di vendita (bid) di LS Exchange**, aperta fino alle 23:00:
per questo, soprattutto la sera, i valori possono essere un po' diversi.

## Calcoli

Ogni titolo può avere **più acquisti** (data, quote comprate, importo pagato commissioni incluse).
La pagina li somma da sola:

- **Quote totali** = somma delle quote di tutti gli acquisti
- **Capitale investito** = somma degli importi pagati
- **Prezzo medio di carico** = capitale investito ÷ quote totali
- **Valore attuale** = quote totali × prezzo attuale
- **Guadagno/perdita (€)** = valore attuale − capitale investito
- **Guadagno/perdita (%)** = guadagno/perdita ÷ capitale investito

**Vendite**: si usa il **costo medio ponderato**, come il fisco italiano. Acquisti e vendite vengono letti in ordine
di data; una vendita toglie quote e toglie dall'investito quote vendute × prezzo medio di quel momento, quindi il
prezzo medio delle quote che restano non cambia. Guadagno di una vendita = incassato − quanto erano costate quelle quote
("Già incassato" nella pagina del titolo). Senza vendite i numeri sono la semplice somma degli acquisti.
Nei grafici del rendimento una vendita è un "acquisto al contrario": dal suo giorno la linea segue solo le quote
rimaste, e il guadagno già incassato non è nella linea (lo dice una nota sotto il grafico).

Il grafico della panoramica mostra di default il **rendimento in %** (valore ÷ investito − 1, giorno per giorno):
così i nuovi acquisti non creano "gradini" e si vede come stanno andando davvero i soldi investiti.
Con il selettore **€** si passa al valore in euro.

I pulsanti **1G · 1S · 1M · Anno · Tutto** scelgono il periodo. Il rendimento del periodo è:

- **guadagno nel periodo** = (valore − investito) alla fine − (valore − investito) all'inizio del periodo
- **base** = valore all'inizio del periodo + soldi investiti dopo
- **rendimento** = guadagno nel periodo ÷ base

Così un acquisto fatto durante il periodo non conta come guadagno. Con "Tutto" è il guadagno/perdita dall'inizio.

Toccando un titolo si apre la sua pagina: a sinistra i numeri, il rendimento del titolo dal primo
acquisto (confrontato con quello di tutto il portafoglio) e il lavoro degli agenti; a destra l'elenco degli
acquisti, da aggiungere, modificare o eliminare, e la scheda tesi. Con "‹ Indietro" o il gesto indietro si torna alla pagina di prima.

## Notizie

Nella pagina di ogni titolo, sotto il grafico, compaiono le ultime notizie (ultimi 7 giorni).
Il programma prova tre servizi in ordine e usa il primo che risponde: **Google News** (italiano), **Bing News** (italiano)
e **Yahoo Finance** (inglese, ultima riserva: Google a volte rifiuta le richieste dai server di GitHub). Per ogni notizia:
titolo, giornale e da quanto tempo è uscita; toccandola si apre l'articolo.
Le parole da cercare sono nei campi `notizie` (italiano) e `notizie_en` (inglese, per Yahoo) di `data/titoli.json`.
Per gli ETF si cercano notizie sull'indice e sui mercati, perché di notizie sul singolo ETF ce ne sono poche.

### In breve: il riassunto con l'AI gratuita di Groq

Sopra le notizie di ogni titolo (miei e occasioni), nelle schede della pagina Occasioni e in "Cosa è successo ai miei
titoli" della pagina Oggi c'è **una riga che riassume le notizie della settimana**. La scrive il cronista
(`scripts/agenti/notiziario.py`) nei due giri degli agenti, con l'AI gratuita di **Groq** (GroqCloud: un'azienda
americana che fa girare modelli open source; non è Grok di Elon Musk). Il fattorino è `scripts/agenti/groq.py`.

- **È spenta finché non crei il segreto `GROQ_API_KEY`** (vedi sotto). Senza, la pagina funziona lo stesso.
- **Gratis**: il piano gratuito di Groq non chiede la carta di credito (circa 30 richieste al minuto e un tetto al giorno
  per modello; a noi ne servono una trentina al giorno). Le condizioni del servizio vietano a Groq di usare domande e
  risposte per addestrare i modelli.
- **Quale modello**: i modelli gratuiti di Groq cambiano spesso, quindi a ogni giro il programma chiede quali ci sono e
  prende il primo di una lista di preferenze (`PREFERITI` in `groq.py`). Con la Variable `GROQ_MODELLO` se ne impone uno.
- **Solo dati pubblici**: all'AI arrivano il nome del titolo e i titoli delle notizie (giornale e data), al massimo 15.
- **Dentro i limiti gratuiti**: una richiesta per titolo solo se le sue notizie sono cambiate, al massimo 60 al giorno,
  4,5 secondi tra una e l'altra, prima i miei titoli e poi le occasioni. Al primo rifiuto (limite, chiave sbagliata,
  risposta strana) ci si ferma fino al giro dopo, e il registro di GitHub Actions dice perché.
- **Regole per l'AI**: italiano semplice, una frase, solo ciò che dicono i titoli, nessun consiglio e nessuna previsione.
  Un riassunto con parole da consiglio ("compra", "vendi", "conviene"...) viene scartato.
- **Eventi futuri**: nella stessa risposta l'AI elenca gli eventi annunciati con una data (audizioni, assemblee, lanci,
  sentenze attese); finiscono nel Calendario della pagina Strumenti (vedi lì le regole).
- **Sicurezza della chiave**: sta solo nei Secrets di GitHub, non viene mai scritta nel registro e viaggia solo verso
  `api.groq.com` (il fattorino non segue rimandi verso altri siti).
- **Prova dal vivo**: "Prova agenti" (a ogni pull request sui programmi, o a mano) chiede un riassunto di prova
  e scrive sotto "Summary" il risultato e i modelli disponibili.
- **Se non risponde** restano i riassunti di prima (per 7 giorni) e la pagina funziona lo stesso. Il riassunto dice
  sempre che è automatico e può sbagliare. I riassunti stanno in `data/riassunti.json` (non nel repository).

Perché Groq e non l'AI di GitHub: all'inizio il cronista usava GitHub Models, ma GitHub l'ha chiuso il 30 luglio 2026
([annuncio](https://github.blog/changelog/2026-07-01-github-models-is-being-fully-retired-on-july-30-2026/)):
l'indirizzo risponde solo "OK". Una diagnosi fatta da GitHub Actions l'ha confermato.

**Per accenderla** (5 minuti, gratis, senza carta di credito):

1. vai su [console.groq.com](https://console.groq.com), crea un account (meglio uno solo per questo) e attiva la
   verifica in due passaggi; **non inserire una carta di credito**;
2. in **API Keys → Create API Key** crea una chiave chiamata per esempio `dashboard-notizie` e copiala
   (si vede una volta sola);
3. su GitHub: **Settings → Secrets and variables → Actions → New repository secret**, nome `GROQ_API_KEY`,
   incolla la chiave e salva. Non incollarla mai altrove (codice, chat, messaggi);
4. prova: **Actions → Prova agenti → Run workflow**; sotto "Summary" la riga "AI gratuita di Groq" deve dire "risponde".

Per spegnerla basta cancellare il segreto (o la chiave su console.groq.com).

### Solo notizie importanti

Le notizie **importanti** hanno un'etichetta accanto al titolo: **Trimestrale** (conti appena pubblicati),
**Acquisizione** (acquisizioni, fusioni, offerte), **Indagine** (indagini, cause, multe), **Dirigenti** (cambi di
amministratore delegato, direttore finanziario, presidente), **Previsioni** (guidance tagliate, profit warning).
L'interruttore **"Solo importanti"** (sopra le notizie del titolo e in "Cosa è successo ai miei titoli" della pagina
Oggi) nasconde tutte le altre; la scelta resta salvata su questo dispositivo.

- Le segna **la stessa AI** del riassunto, nella stessa richiesta (nessuna richiesta in più): risponde con il numero
  delle notizie importanti e il loro tipo; numeri inesistenti e tipi inventati si scartano. Opinioni degli analisti e
  commenti sul prezzo non contano come importanti.
- **Riserva**: per le notizie che l'AI non ha visto (arrivate dopo il suo giro, o AI che non ha risposto) decidono
  delle **parole chiave** italiane e inglesi (`PAROLE_IMPORTANTI` in `agenti/notiziario.js`: "trimestrale", "earnings",
  "acquisizione", "antitrust", "CEO", "guidance"...).

## Allarmi (ntfy)

Se un titolo scende troppo in giornata arriva una notifica sull'app **ntfy**:
**−5%** per le azioni, **−3%** per gli ETF (al massimo un avviso al giorno per titolo).

Per attivarli:
1. installa l'app gratuita **ntfy** e iscriviti a un canale con un nome lungo e casuale;
2. salva quel nome in **Settings → Secrets and variables → Actions → New repository secret**
   con nome `NTFY_TOPIC`;
3. prova: **Actions → Aggiorna prezzi e pubblica sito → Run workflow** con "Manda anche una notifica di prova" spuntato.

Gli allarmi contengono solo prezzi pubblici: le tue quote e i tuoi importi non lasciano mai il dispositivo.

## Tabella di marcia

1. ✅ Pagina con totale e schede dei titoli (stile scuro)
2. ✅ Pubblicazione con GitHub Pages
3. ✅ Prezzi automatici da Yahoo Finance con GitHub Actions
4. ✅ Grafico dell'andamento dall'acquisto
5. ✅ Allarmi (−5% giornaliero azioni, −3% ETF) con ntfy
6. ✅ Notizie sui titoli
7. ✅ Analista fondamentale, scheda tesi e "Se vendo oggi"
8. ✅ Analista tecnico
9. ✅ Cacciatore e watchlist
10. ✅ Avvocato del diavolo (regole; versione con AI pronta ma spenta)
11. ✅ Pagina "Oggi" e "Copia per l'analisi"
13. ✅ Aspetto da piattaforma: menu a icone, striscia dei prezzi, grafico a candele, tabelle, tema chiaro e scuro
12. ✅ Fondamentali da Finnhub (dopo aver scartato Yahoo e Alpha Vantage con prove dal vivo), agenti due volte al giorno
14. ✅ Grafico del prezzo con Lightweight Charts: zoom, periodi fino a 5 anni, medie, pallini degli acquisti, confronto, disegni
15. ✅ Grafico più comodo: zoom con le dita più rapido, pulsanti + − e "Oggi ›", bordi fissi, confronto solo a linee, periodo di 2 settimane
16. ⏳ Più strumenti di analisi sul grafico (altri disegni e indicatori), da fare più avanti
17. ✅ Disciplina e tesi: tesi leggera, promemoria quando compro, vendite con motivo, diario con voto ed errori,
    pagina Disciplina (punteggio, revisione mensile, promemoria su trimestrali e tesi di 12 mesi), anello nella pagina Oggi
18. ✅ Pagina Mercato: mappa del mercato (S&P 500, Euro Stoxx 50, watchlist), paura e avidità (azioni e cripto),
    numeri dell'economia, nuove quotazioni con l'avviso in Oggi; Occasioni con le prime 20 e i filtri per area e settore
19. ✅ Pagina del titolo e notizie: profilo dell'azienda (Wikipedia e Finnhub), confronto con i concorrenti, volatilità
    rispetto al FTSE All-World, stagionalità degli ultimi 10 anni, dividendi e split con l'avviso in Oggi, glossario con la "i"
    in tutta la dashboard, riassunto delle notizie in una riga con l'AI gratuita di Groq e interruttore "Solo importanti"
20. ⏳ Da dove guadagna un'azienda (ricavi per attività e per paese): oggi solo con fonti a pagamento, da rivedere
    se ne compare una gratuita
21. ✅ Strumenti personali e simulazioni: "Ho dei soldi da investire" ✅, "E se…" con le crisi del passato ✅, piano di accumulo virtuale ✅, confronto con il FTSE All-World ✅, guadagno reale contro l'inflazione ✅, confronto tra settori ✅, calendario degli eventi ✅, prova del cacciatore sul passato ✅
22. ✅ Paper trading e cripto: conto demo con la forma del Portafoglio e confronto con VWCE ✅, criptovalute nella pagina Mercato con la scheda di ogni moneta ✅, strategie create da te e provate sul passato (Strumenti) ✅, strategie al lavoro nel conto demo ✅
