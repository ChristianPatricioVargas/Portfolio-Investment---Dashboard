// agenti/calendario.js = il CALENDARIO della pagina Strumenti: i prossimi eventi che possono muovere i prezzi.
//   - trimestrali dei tuoi titoli (la prossima data la dà Finnhub, nell'analisi degli agenti)
//   - dividendi dei tuoi titoli (data e importo STIMATI dallo statistico, con il netto per le tue quote)
//   - riunioni sui tassi della BCE e della Fed (date ufficiali, le scarica scripts/aggiorna_mercato.py)
//   - eventi annunciati nelle notizie dei tuoi titoli (un'audizione al Senato, un'assemblea, un lancio...): li trova
//     l'AI gratuita di Groq leggendo i titoli delle notizie (scripts/agenti/notiziario.py), con il link alla notizia
//   - dati sull'inflazione (area euro e USA): nessuna fonte gratuita dà le date in un formato leggibile da un
//     programma, quindi mettiamo il periodo di solito (fine mese per l'area euro, metà mese per gli USA) e lo diciamo
// Il calendario segnala e spiega: non dice cosa fare.

const PERIODI_CALENDARIO = [[30, "1 mese"], [90, "3 mesi"], [180, "6 mesi"]];

const TIPI_EVENTO = {
  trimestrale: "Trimestrale",
  evento: "Dalle notizie",
  dividendo: "Dividendo",
  bce: "BCE",
  fed: "Fed",
  inflazione: "Inflazione",
};

// "2026-12-17" → oggetto Date a mezzogiorno (così il fuso orario non sposta il giorno)
const giornoInData = (giorno) => new Date(giorno + "T12:00:00");
const giornoIso = (data) => `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;

// I dati sull'inflazione dei prossimi mesi, con la data indicativa:
//   - area euro: la "stima rapida" di Eurostat esce di solito l'ultimo giorno lavorativo del mese o il primo del mese dopo
//   - USA: l'indice dei prezzi (CPI) dell'ufficio statistico esce di solito verso metà del mese dopo
function eventiInflazione(oggi, fine) {
  const eventi = [];
  const nomeMese = (anno, mese) => new Date(anno, mese, 15).toLocaleDateString("it-IT", { month: "long" });
  for (let i = 0; i <= 7; i++) {
    const base = new Date(oggi.getFullYear(), oggi.getMonth() + i, 1);
    const anno = base.getFullYear(), mese = base.getMonth();
    // Area euro: l'ultimo giorno lavorativo del mese (sabato e domenica si torna indietro)
    const fineMese = new Date(anno, mese + 1, 0, 12);
    while (fineMese.getDay() === 0 || fineMese.getDay() === 6) fineMese.setDate(fineMese.getDate() - 1);
    eventi.push({ giorno: giornoIso(fineMese), tipo: "inflazione", indicativo: true,
      titolo: `Inflazione area euro di ${nomeMese(anno, mese)} (stima rapida di Eurostat)`,
      testo: "Di solito esce l'ultimo giorno lavorativo del mese o il primo del mese dopo: data indicativa." });
    // USA: verso il giorno 12 del mese, per il mese prima
    const meta = new Date(anno, mese, 12, 12);
    while (meta.getDay() === 0 || meta.getDay() === 6) meta.setDate(meta.getDate() + 1);
    eventi.push({ giorno: giornoIso(meta), tipo: "inflazione", indicativo: true,
      titolo: `Inflazione USA di ${nomeMese(anno, mese - 1)} (CPI)`,
      testo: "Di solito esce verso metà mese: data indicativa." });
  }
  return eventi.filter((e) => e.giorno >= giornoIso(oggi) && e.giorno <= giornoIso(fine));
}

function eventiCalendario(giorniAvanti) {
  const oggi = new Date();
  oggi.setHours(12, 0, 0, 0);
  const fine = new Date(oggi.getTime() + giorniAvanti * 86400000);
  const da = giornoIso(oggi), a = giornoIso(fine);
  const eventi = [];
  const lento = (datiMercato || {}).lento || {};

  for (const p of posizioni) {
    const scheda = analisi.titoli[p.ticker] || {};
    const f = scheda.fondamentali || {};
    if (f.prossimaTrimestrale) {
      eventi.push({ giorno: f.prossimaTrimestrale, tipo: "trimestrale", ticker: p.ticker,
        titolo: `${nomeCorto(p.ticker)} presenta i conti del trimestre`,
        testo: "Dopo la trimestrale chiediti se la tua tesi regge ancora (pagina Disciplina)." });
    }
    const d = (scheda.dividendi || {}).prossimo;
    if (d && d.data) {
      const incasso = incassoDividendo(p.ticker);
      eventi.push({ giorno: d.data, tipo: "dividendo", ticker: p.ticker, indicativo: Boolean(d.stima),
        titolo: `${nomeCorto(p.ticker)} stacca il dividendo`,
        testo: `${d.stima ? "Stima" : "Annunciato"}: ${prezzoIn(d.importo, (scheda.dividendi || {}).valuta)} per azione` +
          (incasso ? `, per te circa ${importoMio(incasso.netto, incasso.valuta)} netti.` : ".") });
    }
  }
  // Gli eventi trovati dall'AI nelle notizie dei tuoi titoli (data/riassunti.json)
  for (const p of posizioni) {
    for (const ev of ((riassunti.titoli || {})[p.ticker] || {}).eventi || []) {
      if (!ev || typeof ev.data !== "string" || typeof ev.evento !== "string") continue;
      eventi.push({ giorno: ev.data, tipo: "evento", ticker: p.ticker, titolo: `${nomeCorto(p.ticker)}: ${ev.evento}`,
        testo: "Trovato dall'AI nei titoli delle notizie: controlla la notizia, la data può cambiare.",
        link: typeof ev.link === "string" && ev.link.startsWith("https://") ? ev.link : "", fonte: ev.fonte || "" });
    }
  }
  const bce = lento.bce || {};
  for (const giorno of (lento.riunioniBce || {}).date || []) {
    eventi.push({ giorno, tipo: "bce", titolo: "La BCE decide i tassi dell'area euro",
      testo: typeof bce.valore === "number" ? `Oggi il tasso sui depositi è ${numeroIt(bce.valore, 2)}%. Alle 14:15, poi la conferenza stampa.` : "Alle 14:15, poi la conferenza stampa." });
  }
  const fed = lento.fed || {};
  for (const giorno of (lento.riunioniFed || {}).date || []) {
    eventi.push({ giorno, tipo: "fed", titolo: "La Fed decide i tassi americani",
      testo: (typeof fed.da === "number" ? `Oggi la forchetta è ${numeroIt(fed.da, 2)}-${numeroIt(fed.a, 2)}%. ` : "") +
        "La decisione arriva alle 20:00 ora italiana (di solito), quando Xetra è già chiusa." });
  }
  eventi.push(...eventiInflazione(oggi, fine));
  const ordine = Object.keys(TIPI_EVENTO);
  return eventi.filter((e) => e.giorno >= da && e.giorno <= a)
    .sort((x, y) => x.giorno.localeCompare(y.giorno) || ordine.indexOf(x.tipo) - ordine.indexOf(y.tipo));
}

function disegnaCalendario() {
  const scelta = (strumenti.calendario || {}).giorni;
  const giorni = PERIODI_CALENDARIO.some(([g]) => g === scelta) ? scelta : 90;
  const selettore = $("periodo-calendario");
  selettore.innerHTML = "";
  for (const [g, nome] of PERIODI_CALENDARIO) {
    const pulsante = crea("button", g === giorni ? "attivo" : "", nome);
    pulsante.type = "button";
    pulsante.onclick = () => { strumenti.calendario = { giorni: g }; salvaStrumenti(); disegnaCalendario(); };
    selettore.appendChild(pulsante);
  }
  caricaDatiMercato().then(() => {
    if (strumenti.scelto === "calendario") disegnaElencoCalendario(giorni);
  });
}

function disegnaElencoCalendario(giorni) {
  const area = $("elenco-calendario");
  area.innerHTML = "";
  const eventi = eventiCalendario(giorni);
  if (eventi.length === 0) area.appendChild(crea("p", "vuoto", "Nessun evento in questo periodo."));
  let meseCorrente = "";
  for (const e of eventi) {
    const data = giornoInData(e.giorno);
    const mese = data.toLocaleDateString("it-IT", { month: "long", year: "numeric" });
    if (mese !== meseCorrente) {
      area.appendChild(crea("h3", "mese-calendario", mese));
      meseCorrente = mese;
    }
    // Gli eventi dalle notizie hanno un link dentro: la riga non può essere un pulsante
    const riga = crea(e.ticker && !e.link ? "button" : "div", "evento-calendario tipo-" + e.tipo);
    if (e.ticker && !e.link) {
      riga.type = "button";
      riga.onclick = () => vaiAlTitolo(e.ticker);
    }
    const quando = crea("div", "giorno-evento");
    quando.append(crea("b", "", e.indicativo && e.tipo === "inflazione" ? "~" + data.getDate() : String(data.getDate())),
      crea("small", "", data.toLocaleDateString("it-IT", { weekday: "short" })));
    const testo = crea("div", "testo-evento");
    const testa = crea("div", "");
    testa.append(crea("span", "tag-evento", TIPI_EVENTO[e.tipo]), document.createTextNode(" " + e.titolo));
    testo.append(testa, crea("small", "", e.testo));
    if (e.link) {
      const notizia = crea("a", "link-evento", "Leggi la notizia" + (e.fonte ? ` (${e.fonte})` : "") + " ›");
      notizia.href = e.link;
      notizia.target = "_blank";
      notizia.rel = "noopener noreferrer";
      testo.appendChild(notizia);
    }
    riga.append(quando, testo);
    area.appendChild(riga);
  }
  const lento = (datiMercato || {}).lento || {};
  const mancano = [];
  if (!(lento.riunioniBce || {}).date) mancano.push("BCE");
  if (!(lento.riunioniFed || {}).date) mancano.push("Fed");
  $("nota-calendario").textContent =
    (mancano.length ? `Le date delle riunioni ${mancano.join(" e ")} arriveranno con il prossimo giro degli agenti. ` : "") +
    "Fonti: trimestrali da Finnhub; dividendi stimati dallo statistico (nessuna fonte gratuita dà la data annunciata); " +
    "riunioni dalle pagine ufficiali di BCE e Federal Reserve; eventi \"Dalle notizie\" trovati dall'AI gratuita di Groq nei titoli " +
    "delle notizie dei tuoi titoli (compaiono solo se una notizia li annuncia con una data). Le date dell'inflazione (con la ~) sono indicative: " +
    "Eurostat e l'ufficio statistico americano non le danno in un formato gratuito leggibile da un programma. " +
    "Le date possono cambiare: per una decisione importante controlla la fonte.";
}
