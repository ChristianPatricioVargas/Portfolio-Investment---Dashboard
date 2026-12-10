// agenti/statistiche.js = la parte della pagina dello STATISTICO: come si è mosso il prezzo in passato.
// Nella pagina di un titolo mostra la volatilità (quanto si muove di solito il prezzo in un anno)
// confrontata con quella del FTSE All-World, l'insieme delle Borse mondiali, e la stagionalità
// (come è andato in media ogni mese dell'anno negli ultimi 10 anni).
// I calcoli li fa scripts/agenti/statistiche.py: qui li disegniamo soltanto.
//
// IMPORTANTE: sono statistiche del passato, non previsioni.

// La frase principale: "si è mosso circa 2,3 volte più del FTSE All-World"
function fraseVolatilita(v, nome) {
  if (v.eIndice) return `Questo ETF segue il ${v.nomeIndice}: è il metro di paragone per gli altri titoli. Nell'ultimo anno il suo prezzo ha oscillato di solito di circa ±${Math.round(v.titolo * 100)}%.`;
  if (v.rapporto >= 1.15) return `Nell'ultimo anno ${nome} si è mosso circa ${numeroIt(v.rapporto)} volte più del ${v.nomeIndice}: salite e discese più forti delle Borse mondiali nel loro insieme.`;
  if (v.rapporto <= 0.87) return `Nell'ultimo anno ${nome} si è mosso meno del ${v.nomeIndice} (circa il ${Math.round(v.rapporto * 100)}%): più tranquillo delle Borse mondiali nel loro insieme.`;
  return `Nell'ultimo anno ${nome} si è mosso più o meno quanto il ${v.nomeIndice}, l'insieme delle Borse mondiali.`;
}

// Due barre a confronto: il titolo e l'indice (la lunghezza è la volatilità)
function barreVolatilita(v, nome) {
  const contenitore = crea("div", "barre-volatilita");
  const massimo = Math.max(v.titolo, v.indice);
  for (const [etichetta, valore, classe] of [[nome, v.titolo, "barra-titolo"], [v.nomeIndice, v.indice, "barra-indice"]]) {
    const riga = crea("div", "riga-barra");
    const barra = crea("span", "barra " + classe);
    barra.style.width = Math.max(4, (valore / massimo) * 100) + "%";
    const traccia = crea("span", "traccia");
    traccia.appendChild(barra);
    riga.append(crea("span", "nome-barra", etichetta), traccia, crea("span", "numero valore-barra", "±" + Math.round(valore * 100) + "%"));
    contenitore.appendChild(riga);
  }
  contenitore.setAttribute("role", "img");
  contenitore.setAttribute("aria-label", `Volatilità in un anno: ${nome} ${Math.round(v.titolo * 100)}%, ${v.nomeIndice} ${Math.round(v.indice * 100)}%`);
  return contenitore;
}

function disegnaComeSiMuove() {
  const scheda = analisi.titoli[tickerAperto] || {};
  $("sezione-statistiche").hidden = !scheda.volatilita && !scheda.stagionalita;
  disegnaVolatilita(scheda);
  disegnaStagionalita(scheda);
}

function disegnaVolatilita(scheda) {
  const v = scheda.volatilita;
  const blocco = $("blocco-volatilita");
  blocco.innerHTML = "";
  blocco.hidden = !v;
  if (!v) return;
  const nome = nomeCorto(tickerAperto);
  blocco.append(crea("p", "frase-agente", fraseVolatilita(v, nome)));
  if (!v.eIndice) blocco.appendChild(barreVolatilita(v, nome));
  const griglia = crea("dl", "numeri-agente");
  aggiungiDato(griglia, "Volatilità in un anno", percUno(v.titolo), "", "oscillazione tipica del prezzo, in su o in giù");
  if (!v.eIndice && typeof v.beta === "number") {
    aggiungiDato(griglia, "Beta", numeroIt(v.beta, 2), "",
      `quando il ${v.nomeIndice} si è mosso dell'1%, il titolo si è mosso in media di ${numeroIt(v.beta, 1).replace("-", "−")}% (2 anni, settimana per settimana)`);
  }
  blocco.appendChild(griglia);
  const valuta = (scheda.tecnica || {}).valuta;
  blocco.append(crea("p", "fonte-notizie",
    `Calcolato sulle chiusure dal ${dataBreve(v.da)} al ${dataBreve(v.a)} (${v.sedute} giorni di Borsa, Yahoo Finance). ` +
    `Il ${v.nomeIndice} è rappresentato dall'ETF Vanguard VWCE` + (valuta && valuta !== "EUR" ? `; il titolo è in ${valuta}, l'ETF in euro.` : ".")));
}

// ---------- La stagionalità: come è andato in media ogni mese negli ultimi 10 anni ----------
// Solo nella pagina del titolo (non nelle pagine generali): è una curiosità statistica, non una previsione.

const ALTEZZA_MEZZA_STAGIONALITA = 54;   // pixel per la metà alta (e per quella bassa) del grafico
const NOMI_MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const maiuscola = (testo) => testo.charAt(0).toUpperCase() + testo.slice(1);

// La riga sotto il grafico con i numeri di un mese (cambia toccando o passando sopra una barra)
function testoMese(m) {
  if (m.media === null) return `${maiuscola(NOMI_MESI[m.mese - 1])}: troppi pochi anni di prezzi (${m.anni}).`;
  return `${maiuscola(NOMI_MESI[m.mese - 1])}: in media ${percUno(m.media, true)} · salito ${m.salito} anni su ${m.anni}` +
    ` · mediana ${percUno(m.mediana, true)}`;
}

function disegnaStagionalita(scheda) {
  const s = scheda.stagionalita;
  $("blocco-stagionalita").hidden = !s;
  if (!s) return;
  const validi = s.mesi.filter((m) => m.media !== null);
  const migliore = validi.reduce((a, b) => (b.media > a.media ? b : a));
  const peggiore = validi.reduce((a, b) => (b.media < a.media ? b : a));
  $("frase-stagionalita").textContent =
    `Dal ${dataBreve(s.da + "-01").replace(/^1 /, "")} al ${dataBreve(s.a + "-01").replace(/^1 /, "")}, il mese andato meglio in media è stato ` +
    `${NOMI_MESI[migliore.mese - 1]} (${percUno(migliore.media, true)}, salito ${migliore.salito} anni su ${migliore.anni}), ` +
    `quello andato peggio ${NOMI_MESI[peggiore.mese - 1]} (${percUno(peggiore.media, true)}).`;

  // Il grafico: una colonna per mese, la barra sale sopra la linea dello zero (verde) o scende sotto (rossa).
  // Tutte le barre usano la stessa scala: la più lunga è il mese con la media più lontana da zero.
  const grafico = $("grafico-stagionalita");
  grafico.innerHTML = "";
  const massimo = Math.max(...validi.map((m) => Math.abs(m.media)), 0.001);
  const meseOggi = new Date().getMonth() + 1;
  const lettura = $("lettura-stagionalita");
  const mostra = (m) => {
    lettura.textContent = testoMese(m);
    grafico.querySelectorAll(".colonna-mese").forEach((c) => c.classList.toggle("scelta", Number(c.dataset.mese) === m.mese));
  };
  for (const m of s.mesi) {
    const colonna = crea("button", "colonna-mese" + (m.mese === meseOggi ? " mese-corrente" : ""));
    colonna.type = "button";
    colonna.dataset.mese = m.mese;
    colonna.setAttribute("aria-label", testoMese(m));
    const sopra = crea("span", "meta-sopra");
    const sotto = crea("span", "meta-sotto");
    if (m.media !== null) {
      const barra = crea("span", "barra-mese " + (m.media >= 0 ? "sale" : "scende"));
      barra.style.height = Math.max(2, Math.round((Math.abs(m.media) / massimo) * (ALTEZZA_MEZZA_STAGIONALITA - 2))) + "px";
      (m.media >= 0 ? sopra : sotto).appendChild(barra);
    }
    colonna.append(sopra, sotto, crea("span", "nome-mese", NOMI_MESI[m.mese - 1].slice(0, 3)),
      crea("span", "anni-mese", m.salito === null ? "–" : `${m.salito}/${m.anni}`));
    colonna.addEventListener("pointerenter", () => mostra(m));
    colonna.addEventListener("focus", () => mostra(m));
    colonna.onclick = () => mostra(m);
    grafico.appendChild(colonna);
  }
  // All'inizio la riga mostra il mese in corso
  mostra(s.mesi[meseOggi - 1]);

  // La tabella con tutti i numeri (per chi preferisce leggerli)
  const corpo = intestaTabella($("tabella-stagionalita"), [["Mese", ""], ["Media", "destra"], ["Mediana", "destra"], ["Anni in salita", "destra"]]);
  for (const m of s.mesi) {
    const riga = corpo.insertRow();
    riga.append(crea("td", "", maiuscola(NOMI_MESI[m.mese - 1])),
      crea("td", "destra numero", m.media === null ? "–" : percUno(m.media, true)),
      crea("td", "destra numero", m.mediana === null || m.mediana === undefined ? "–" : percUno(m.mediana, true)),
      crea("td", "destra numero", m.salito === null ? "–" : `${m.salito} su ${m.anni}`));
  }
}

// ---------- Dividendi e split ----------
// Lo storico arriva da Yahoo; il PROSSIMO dividendo è una stima ricavata dalla storia (nessuna fonte gratuita
// dà la data già annunciata). L'incasso netto lo calcoliamo qui, nel browser, perché usa le TUE quote:
// le quote non escono mai dal dispositivo.

const TASSA_DIVIDENDI = 0.26;            // in Italia: 26% sui dividendi
const GIORNI_AVVISO_DIVIDENDO = 14;      // la pagina Oggi avvisa quando lo stacco stimato è entro 14 giorni
const NOMI_FREQUENZA = { 1: "una volta all'anno", 2: "due volte all'anno", 3: "tre volte all'anno", 4: "ogni tre mesi", 6: "ogni due mesi", 12: "ogni mese" };

// Il prossimo dividendo di un titolo che possiedi: lordo e netto con le quote di oggi
function incassoDividendo(ticker) {
  const d = ((analisi.titoli[ticker] || {}).dividendi || {});
  const posizione = posizioni.find((p) => p.ticker === ticker);
  if (!d.prossimo || !posizione) return null;
  const quoteOggi = totali(posizione).quote;
  if (!(quoteOggi > 0)) return null;
  const lordo = quoteOggi * d.prossimo.importo;
  return { quote: quoteOggi, lordo, netto: lordo * (1 - TASSA_DIVIDENDI), valuta: d.valuta };
}

// Gli split dopo il tuo primo acquisto: le quote che hai scritto potrebbero essere quelle di prima dello split
function splitDopoAcquisto(ticker) {
  const posizione = posizioni.find((p) => p.ticker === ticker);
  const primo = posizione ? posizione.acquisti.map((a) => a.data).filter(Boolean).sort()[0] : null;
  return primo ? (((analisi.titoli[ticker] || {}).split) || []).filter((s) => s.data > primo) : [];
}

function testoSplit(s) {
  const a = numeroIt(s.a, Number.isInteger(s.a) ? 0 : 2), da = numeroIt(s.da, Number.isInteger(s.da) ? 0 : 2);
  return s.a > s.da ? `${a} per ${da}: ogni ${da === "1" ? "azione è diventata" : da + " azioni sono diventate"} ${a}`
    : `raggruppamento ${a} per ${da}: ogni ${da} azioni ne è rimasta ${a}`;
}

function disegnaDividendi() {
  const scheda = analisi.titoli[tickerAperto] || {};
  const d = scheda.dividendi;
  $("sezione-dividendi").hidden = !d;
  if (!d) return;
  const valuta = d.valuta;
  const corpo = $("corpo-dividendi");
  corpo.innerHTML = "";

  // La frase principale
  if (d.frequenza) {
    corpo.append(crea("p", "frase-agente", `Paga un dividendo ${NOMI_FREQUENZA[d.frequenza] || d.frequenza + " volte all'anno"}: ` +
      `in un anno ${prezzoIn(d.ultimi12, valuta)} per azione` + (d.rendimento ? ` (rendimento: ${percUno(d.rendimento)} del prezzo di oggi).` : ".")));
  } else if (scheda.tipo === "ETF") {
    corpo.append(crea("p", "frase-agente", "Questo ETF non ha pagato dividendi negli ultimi 5 anni: è ad accumulazione, cioè li reinveste nel fondo."));
  } else {
    corpo.append(crea("p", "frase-agente", d.storia.length
      ? `Nessun dividendo nell'ultimo anno (l'ultimo è del ${dataBreve(d.storia[d.storia.length - 1].data)}).`
      : "Nessun dividendo negli ultimi 5 anni."));
  }

  // Il prossimo (stimato) e, se hai il titolo, quanto incasseresti
  if (d.prossimo) {
    const giorni = giorniA(d.prossimo.data);
    const griglia = crea("dl", "numeri-agente");
    aggiungiDato(griglia, "Prossimo stacco", (giorni < 0 ? "circa " : "circa il ") + dataBreve(d.prossimo.data), giorni >= 0 && giorni <= GIORNI_AVVISO_DIVIDENDO ? "attenzione" : "",
      giorni < 0 ? "la data stimata è appena passata: forse l'annuncio è in ritardo" : giorni === 0 ? "oggi" : `tra ${giorni} giorni · stima`);
    aggiungiDato(griglia, "Importo previsto", prezzoIn(d.prossimo.importo, valuta), "", "per azione, prima delle tasse · stima");
    const incasso = incassoDividendo(tickerAperto);
    if (incasso) {
      aggiungiDato(griglia, "Con le tue quote", importoMio(incasso.netto, valuta), "positivo",
        `netto: ${privacy ? NASCOSTO : numeroIt(incasso.quote, incasso.quote % 1 ? 2 : 0)} quote × ${prezzoIn(d.prossimo.importo, valuta)} = ${importoMio(incasso.lordo, valuta)} lordi, meno il 26% di tasse`);
    }
    corpo.appendChild(griglia);
    corpo.append(crea("p", "suggerimento", `Data e importo sono stimati dalla storia (${d.prossimo.come.replace(/(\d{4}-\d{2}-\d{2})/, (x) => dataBreve(x))}): ` +
      "l'azienda annuncia quelli veri qualche settimana prima. Per ricevere il dividendo bisogna avere l'azione la sera prima dello stacco."));
  }

  // Gli ultimi dividendi pagati
  if (d.storia.length) {
    const titolo = crea("h3", "", "Ultimi dividendi");
    aggiungiGlossario(titolo, "Ultimi dividendi");
    corpo.append(titolo);
    const elenco = crea("div", "righe-brevi");
    for (const x of d.storia.slice(-6).reverse()) {
      const riga = crea("div");
      riga.append(crea("span", "", dataBreve(x.data)), crea("span", "numero", prezzoIn(x.importo, valuta)));
      elenco.appendChild(riga);
    }
    corpo.appendChild(elenco);
  }

  // Gli split degli ultimi 10 anni
  const titoloSplit = crea("h3", "", "Split");
  aggiungiGlossario(titoloSplit, "Split");
  corpo.append(titoloSplit);
  const split = scheda.split || [];
  if (split.length === 0) corpo.append(crea("p", "vuoto", "Nessuno split negli ultimi 10 anni."));
  const elencoSplit = crea("div", "righe-brevi");
  for (const s of split.slice().reverse()) {
    const riga = crea("div");
    riga.append(crea("span", "", dataBreve(s.data)), crea("span", "", testoSplit(s)));
    elencoSplit.appendChild(riga);
  }
  if (split.length) corpo.appendChild(elencoSplit);
  // Uno split dopo il tuo primo acquisto: le quote vanno ricontrollate (i prezzi di Yahoo sono già "dopo lo split")
  const dopo = splitDopoAcquisto(tickerAperto);
  if (dopo.length) {
    corpo.append(crea("p", "suggerimento avviso-split",
      `⚠ C'è stato uno split il ${dataBreve(dopo[dopo.length - 1].data)}, dopo il tuo primo acquisto: controlla che le quote dei tuoi acquisti ` +
      "siano quelle di oggi (dopo lo split), altrimenti valore e guadagno risultano sbagliati."));
  }

  $("fonte-dividendi").textContent = "Fonte: Yahoo Finance (dividendi degli ultimi 5 anni, split degli ultimi 10)" +
    (valuta && valuta !== "EUR" ? ` · importi in ${valuta}` : "") + ".";
}

// ---------- L'avviso nella pagina Oggi ----------
// Una riga (come quella delle nuove quotazioni) quando un tuo titolo stacca il dividendo entro 14 giorni.
function disegnaAvvisoDividendi() {
  const vicini = posizioni
    .map((p) => ({ ticker: p.ticker, d: ((analisi.titoli[p.ticker] || {}).dividendi || {}).prossimo }))
    .filter((x) => x.d && giorniA(x.d.data) >= 0 && giorniA(x.d.data) <= GIORNI_AVVISO_DIVIDENDO)
    .sort((a, b) => a.d.data.localeCompare(b.d.data));
  const voci = $("voci-dividendi");
  voci.innerHTML = "";
  for (const { ticker, d } of vicini) {
    const incasso = incassoDividendo(ticker);
    const giorni = giorniA(d.data);
    const voce = crea("span", "voce-mercato");
    voce.append(crea("b", "", nomeCorto(ticker)),
      crea("span", "tenue", `circa ${dataBreve(d.data).replace(/ \d{4}$/, "")} (${giorni === 0 ? "oggi" : giorni === 1 ? "domani" : "tra " + giorni + " giorni"})` +
        (incasso ? ` · netto stimato ${importoMio(incasso.netto, incasso.valuta)}` : "")));
    voce.onclick = (evento) => { evento.preventDefault(); vaiAlTitolo(ticker); };
    voci.appendChild(voce);
  }
  $("oggi-dividendi").hidden = vicini.length === 0;
  // La riga porta alla pagina del primo titolo dell'elenco
  if (vicini.length) $("oggi-dividendi").href = "#titolo=" + encodeURIComponent(vicini[0].ticker);
}
