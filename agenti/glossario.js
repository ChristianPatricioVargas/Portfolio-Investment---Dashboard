// agenti/glossario.js = il GLOSSARIO della dashboard.
// Accanto ai termini tecnici (P/E, RSI, media a 200 giorni...) compare un piccolo tasto "i":
// toccandolo si apre un riquadro con due righe di spiegazione; si chiude toccando fuori, di nuovo la "i" o con Esc.
//
// Come si usa in tutta la dashboard senza toccare ogni pagina: la funzione aggiungiDato (agenti/fondamentale.js)
// e le intestazioni delle tabelle (intestaTabella, agenti/oggi.js) guardano se l'etichetta è nell'elenco
// ETICHETTE_GLOSSARIO qui sotto e, se c'è, aggiungono la "i" da sole. Per un termine nuovo basta aggiungerlo qui.

// Ogni voce: chiave: [titolo, spiegazione, lezione della pagina Impara dove se ne parla (facoltativa)]
const GLOSSARIO = {
  pe: ["P/E (prezzo ÷ utili)", "Quanti anni di utili \"costa\" un'azione: prezzo diviso utile per azione degli ultimi 12 mesi. Alto = cara o con molta crescita attesa; basso = economica o in difficoltà.", "azioni"],
  peAtteso: ["P/E atteso", "Come il P/E, ma con gli utili che gli analisti prevedono per i prossimi 12 mesi. Se è più basso del P/E di oggi, si aspettano utili in crescita.", "azioni"],
  rsi: ["RSI (indice di forza relativa)", "Un numero da 0 a 100 che dice quanto in fretta si è mosso il prezzo nelle ultime 14 sedute. Sopra 70 è salito molto in fretta, sotto 30 è sceso molto in fretta.", "tecnica"],
  mm50: ["Media a 50 giorni", "La media dei prezzi di chiusura degli ultimi 50 giorni di Borsa: mostra la tendenza degli ultimi mesi. Prezzo sopra la media = tendenza recente positiva.", "tecnica"],
  mm200: ["Media a 200 giorni", "La media dei prezzi di chiusura degli ultimi 200 giorni di Borsa (circa 10 mesi): la tendenza di fondo. Prezzo sopra = tendenza positiva, sotto = negativa.", "tecnica"],
  dalMassimo: ["Distanza dal massimo dell'anno", "Quanto è sotto il prezzo di oggi rispetto al più alto delle ultime 52 settimane. −20% vuol dire che vale un quinto in meno del suo massimo.", "tecnica"],
  dalMinimo: ["Distanza dal minimo dell'anno", "Quanto è sopra il prezzo di oggi rispetto al più basso delle ultime 52 settimane.", "tecnica"],
  supporti: ["Supporti", "Prezzi dove in passato la discesa si è fermata più volte. Non sono un pavimento sicuro: possono essere sfondati.", "tecnica"],
  resistenze: ["Resistenze", "Prezzi dove in passato la salita si è fermata più volte. Non sono un tetto sicuro: possono essere superati.", "tecnica"],
  ricavi: ["Ricavi", "Quanto ha incassato l'azienda vendendo prodotti e servizi, prima di togliere i costi. Qui: l'ultimo trimestre rispetto allo stesso trimestre di un anno prima.", "azioni"],
  utili: ["Utili", "Quanto resta all'azienda dopo tutti i costi, gli interessi e le tasse: il guadagno vero, diviso per il numero di azioni (utile per azione).", "azioni"],
  utiliAttesi: ["Utili attesi", "La crescita degli utili che gli analisti prevedono per i prossimi 12 mesi. È una previsione: spesso sbaglia.", "azioni"],
  debitoEbitda: ["Debito netto ÷ EBITDA", "Quanti anni di guadagni operativi (EBITDA) servirebbero per ripagare i debiti meno la cassa. Sotto 2 è tranquillo, sopra 3-4 è pesante.", "azioni"],
  debitoCapitale: ["Debito ÷ capitale", "I debiti dell'azienda confrontati con i soldi dei soci (il patrimonio). 50% vuol dire 50 centesimi di debito per ogni euro dei soci.", "azioni"],
  margini: ["Margini", "Quanto resta di ogni 100 € incassati: lordo dopo i costi di produzione, operativo dopo tutti i costi dell'attività, netto dopo anche interessi e tasse.", "azioni"],
  margineNetto: ["Margine netto", "Quanti euro di utile restano ogni 100 € di ricavi, dopo tutti i costi, gli interessi e le tasse.", "azioni"],
  giudizi: ["Giudizi degli analisti", "Quanti analisti delle banche consigliano il titolo (positivi), sono neutri o lo sconsigliano. Sono opinioni, non promesse: spesso sbagliano."],
  giudizioMedio: ["Giudizio medio", "La media dei giudizi degli analisti, da 1 (tutti molto positivi) a 5 (tutti molto negativi). 3 è neutrale."],
  trimestrale: ["Trimestrale", "Ogni tre mesi l'azienda pubblica i suoi conti. È il momento in cui il prezzo si muove di più, in su o in giù."],
  sorprese: ["Sorprese sulle trimestrali", "La differenza tra l'utile annunciato e quello che si aspettavano gli analisti. Positiva = è andata meglio del previsto."],
  target: ["Target price", "Il prezzo che gli analisti si aspettano tra 12 mesi. È una stima, spesso sbagliata."],
  capitalizzazione: ["Capitalizzazione", "Quanto vale in Borsa tutta l'azienda: prezzo di un'azione × numero di azioni.", "azioni"],
  volatilita: ["Volatilità", "Quanto si muove di solito il prezzo in un anno, in su o in giù. 30% vuol dire che oscillazioni di ±30% in un anno sono normali per quel titolo.", "rischio"],
  beta: ["Beta", "Di quanto si muove in media il titolo quando le Borse mondiali si muovono dell'1%. 1 = come il mercato, 2 = il doppio, 0,5 = la metà.", "rischio"],
  stagionalita: ["Stagionalità", "Come è andato in media un titolo in ciascun mese dell'anno, negli anni passati. È statistica del passato, non una previsione."],
  stacco: ["Stacco del dividendo", "Il giorno in cui il dividendo viene tolto dal prezzo dell'azione: lo riceve chi aveva l'azione la sera prima. Il pagamento arriva qualche giorno dopo."],
  dividendo: ["Dividendo", "La parte degli utili che l'azienda distribuisce ai soci, in euro (o dollari) per azione. In Italia si paga il 26% di tasse.", "azioni"],
  split: ["Split", "L'azienda divide ogni azione in più azioni (es. 10 per 1): il prezzo scende in proporzione e il valore di ciò che hai non cambia."],
  plusvalenza: ["Plusvalenza", "Il guadagno quando vendi: incasso meno quanto avevi pagato. In Italia si paga il 26% di tasse; una perdita (minusvalenza) si può usare per pagarne meno in futuro.", "tasse"],
  tassoBce: ["Tasso BCE", "Il tasso che la Banca centrale europea paga alle banche sui depositi: guida il costo del denaro nell'area euro. Più è alto, più costano prestiti e mutui."],
  tassoFed: ["Tasso Fed", "Il tasso guida della banca centrale americana (una forchetta, es. 4,25-4,50%). Muove il dollaro e le Borse di tutto il mondo."],
  inflazione: ["Inflazione", "Di quanto sono saliti i prezzi rispetto allo stesso mese di un anno prima. Le banche centrali puntano a circa il 2%."],
  calo: ["Scesa dai massimi", "Segnale del cacciatore: il prezzo è almeno il 15% sotto il massimo dell'ultimo anno. Può essere un'occasione o il segno di un problema."],
  conti: ["Conti solidi", "Segnale del cacciatore: l'azienda è in utile e non ha troppi debiti (debito netto non oltre 3 volte l'EBITDA)."],
  // Le voci delle lezioni della pagina Impara (agenti/impara.js). Il terzo valore è la lezione dove se ne parla.
  etf: ["ETF", "Un fondo quotato in Borsa che contiene molti titoli insieme, di solito copiando un indice. Si compra e si vende come un'azione.", "etf"],
  indice: ["Indice", "Un elenco di titoli scelto con regole fisse (es. le 500 aziende più grandi degli USA) e il suo valore medio. Gli ETF lo copiano.", "etf"],
  ter: ["TER (costo annuo)", "Il costo di un fondo in un anno, in percentuale. 0,20% = 2 € all'anno ogni 1.000 €. Viene tolto dal valore del fondo, non addebitato a parte.", "etf"],
  accumulazione: ["Accumulazione (Acc)", "Un fondo che reinveste da solo i dividendi invece di versarteli. Il contrario è \"a distribuzione\" (Dist).", "etf"],
  rischioCambio: ["Rischio di cambio", "Se quello che possiedi vale in un'altra valuta (es. dollari), il suo valore in euro cambia anche quando cambia il cambio, non solo il prezzo.", "etf"],
  candela: ["Candela", "Il disegno di un giorno di Borsa: il corpo va dall'apertura alla chiusura (verde se sale, rosso se scende), le linee sottili al massimo e al minimo.", "tecnica"],
  drawdown: ["Calo massimo (drawdown)", "La discesa più grande dal punto più alto al punto più basso. −50% vuol dire che a un certo punto si è perso metà del valore.", "rischio"],
  diversificazione: ["Diversificazione", "Dividere i soldi tra tante aziende, settori e paesi, così che un solo problema non rovini tutto. Riduce il rischio, non lo elimina.", "rischio"],
  correlazione: ["Correlazione", "Quanto due titoli si muovono insieme. Se salgono e scendono sempre insieme, tenerli tutti e due diversifica poco.", "rischio"],
  pac: ["Piano di accumulo (PAC)", "Investire una cifra fissa a intervalli regolari (es. 100 € al mese), invece che tutto in una volta.", "rischio"],
  commissione: ["Commissione", "Quello che paghi all'intermediario per ogni ordine. Pesa di più sugli ordini piccoli: 1 € su 50 € è il 2%.", "tasse"],
  spread: ["Spread (denaro-lettera)", "La differenza tra il prezzo a cui puoi comprare e quello a cui puoi vendere in quel momento. È un costo nascosto di ogni operazione.", "tasse"],
  bollo: ["Imposta di bollo", "Una tassa annua dello 0,2% sul valore degli investimenti, che l'intermediario italiano (o che fa da sostituto d'imposta) paga per te.", "tasse"],
  ivafe: ["IVAFE", "La stessa tassa dello 0,2% annuo, ma per investimenti tenuti presso un intermediario estero che non la paga per te: va nella dichiarazione dei redditi.", "tasse"],
  regimeAmministrato: ["Regime amministrato", "L'intermediario calcola e paga per te le tasse su guadagni e dividendi. Nel regime dichiarativo invece lo fai tu nella dichiarazione dei redditi.", "tasse"],
  interesseComposto: ["Interesse composto", "I guadagni che producono altri guadagni: il 5% su 1.000 € il primo anno, poi il 5% su 1.050 €, e così via. Vale anche per i costi, al contrario.", "tasse"],
};

// Le etichette usate nella dashboard (come compaiono nella pagina) e il termine del glossario che spiegano
const ETICHETTE_GLOSSARIO = {
  "P/E": "pe", "P/E atteso": "peAtteso", "RSI a 14 giorni": "rsi", "RSI": "rsi",
  "Media a 50 giorni": "mm50", "Media a 200 giorni": "mm200",
  "Dal massimo dell'anno": "dalMassimo", "Dal minimo dell'anno": "dalMinimo", "Calo": "dalMassimo",
  "Supporti": "supporti", "Resistenze": "resistenze",
  "Ricavi": "ricavi", "Utili": "utili", "Utili, ultimi 12 mesi": "utili", "Utili 12 mesi": "utili", "Utili attesi": "utiliAttesi",
  "Debito netto ÷ EBITDA": "debitoEbitda", "Debito ÷ capitale": "debitoCapitale",
  "Margini": "margini", "Margine netto": "margineNetto",
  "Giudizi positivi": "giudizi", "Analisti": "giudizi", "Giudizio medio": "giudizioMedio",
  "Prossima trimestrale": "trimestrale", "Ultime trimestrali": "sorprese",
  "Target medio a 12 mesi": "target", "Capitalizzazione": "capitalizzazione",
  "Volatilità in un anno": "volatilita", "Beta": "beta", "Stagionalità": "stagionalita",
  "Prossimo stacco": "stacco", "Importo previsto": "dividendo", "Ultimi dividendi": "dividendo", "Split": "split",
  "Plusvalenza (guadagno tassabile)": "plusvalenza", "Minusvalenza (perdita)": "plusvalenza",
  "Tasso BCE (depositi)": "tassoBce", "Tasso Fed": "tassoFed", "Inflazione area euro": "inflazione", "Inflazione USA": "inflazione",
  "Scesa dai massimi": "calo", "Utili in crescita": "utili", "Conti solidi": "conti", "Analisti positivi": "giudizi",
};

// Il tasto "i" per un termine (chiave di GLOSSARIO). Restituisce null se il termine non c'è.
function tastoGlossario(chiave) {
  const voce = GLOSSARIO[chiave];
  if (!voce) return null;
  const tasto = document.createElement("button");
  tasto.type = "button";
  tasto.className = "tasto-info tasto-glossario";
  tasto.textContent = "i";
  tasto.dataset.glossario = chiave;
  tasto.setAttribute("aria-label", `Cosa vuol dire ${voce[0]}?`);
  tasto.setAttribute("aria-expanded", "false");
  tasto.setAttribute("aria-controls", "fumetto-glossario");
  return tasto;
}

// Aggiunge la "i" in fondo a un elemento se la sua etichetta è nel glossario (lo usano aggiungiDato e le tabelle)
function aggiungiGlossario(elemento, etichetta) {
  const tasto = tastoGlossario(ETICHETTE_GLOSSARIO[etichetta]);
  if (tasto) elemento.append(" ", tasto);
}

let tastoGlossarioAperto = null;

function chiudiGlossario() {
  const fumetto = $("fumetto-glossario");
  if (fumetto) fumetto.hidden = true;
  if (tastoGlossarioAperto) {
    tastoGlossarioAperto.setAttribute("aria-expanded", "false");
    tastoGlossarioAperto.classList.remove("attivo");
  }
  tastoGlossarioAperto = null;
}

function apriGlossario(tasto) {
  const [titolo, testo, idLezione] = GLOSSARIO[tasto.dataset.glossario];
  let fumetto = $("fumetto-glossario");
  if (!fumetto) {
    fumetto = document.createElement("div");
    fumetto.id = "fumetto-glossario";
    fumetto.className = "fumetto-glossario";
    fumetto.setAttribute("role", "note");
    document.body.appendChild(fumetto);
  }
  fumetto.innerHTML = "";
  fumetto.append(crea("b", "", titolo), crea("p", "", testo));
  // Il collegamento alla lezione (agenti/impara.js), se il termine ne ha una e non la stai già leggendo
  const lezione = typeof LEZIONI !== "undefined" && LEZIONI.find((l) => l.id === idLezione);
  if (lezione && !(vistaAperta === "impara" && lezioneAperta === lezione.id)) {
    const link = crea("a", "link-lezione", `Leggi la lezione "${lezione.titolo}" ›`);
    link.href = "#impara=" + lezione.id;
    fumetto.appendChild(link);
  }
  fumetto.hidden = false;
  // Sotto la "i" (o sopra, se sotto non c'è posto), senza uscire dallo schermo
  const r = tasto.getBoundingClientRect();
  const larghezza = Math.min(300, window.innerWidth - 16);
  fumetto.style.width = larghezza + "px";
  const sinistra = Math.min(Math.max(8, r.left + r.width / 2 - larghezza / 2), window.innerWidth - larghezza - 8);
  const altezza = fumetto.offsetHeight;
  const sotto = r.bottom + 6 + altezza < window.innerHeight || r.top < altezza + 12;
  fumetto.style.left = sinistra + window.scrollX + "px";
  fumetto.style.top = (sotto ? r.bottom + 6 : r.top - altezza - 6) + window.scrollY + "px";
  tasto.setAttribute("aria-expanded", "true");
  tasto.classList.add("attivo");
  tastoGlossarioAperto = tasto;
}

// Un solo "ascoltatore" per tutta la pagina: funziona anche per le "i" create dopo
function collegaGlossario() {
  document.addEventListener("click", (evento) => {
    const tasto = evento.target.closest ? evento.target.closest(".tasto-glossario") : null;
    if (tasto) {
      // La "i" sta a volte dentro una riga che si tocca: il tocco sulla "i" non deve aprire anche la riga
      evento.preventDefault();
      evento.stopPropagation();
      const eraAperto = tasto === tastoGlossarioAperto;
      chiudiGlossario();
      if (!eraAperto) apriGlossario(tasto);
      return;
    }
    if (!evento.target.closest || !evento.target.closest("#fumetto-glossario")) chiudiGlossario();
  }, true);
  document.addEventListener("keydown", (evento) => { if (evento.key === "Escape") chiudiGlossario(); });
  // Si chiude se cambia la larghezza (iPad girato). Non per ogni "resize": su iPhone scatta anche quando
  // la barra di Safari si nasconde scorrendo, e il riquadro si chiuderebbe da solo.
  let larghezza = window.innerWidth;
  window.addEventListener("resize", () => {
    if (window.innerWidth !== larghezza) chiudiGlossario();
    larghezza = window.innerWidth;
  });
  window.addEventListener("hashchange", chiudiGlossario);
}
