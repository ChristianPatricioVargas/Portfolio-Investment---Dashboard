// agenti/simulazioni.js = gli strumenti di SIMULAZIONE della pagina Strumenti:
//   - "E se…": un'ipotesi sul portafoglio di oggi (un titolo scende o sale, aggiungo dei soldi,
//     tutto il mercato si muove) e le tre crisi del passato (2008, 2020, 2022) applicate alle quote di oggi
// I conti si fanno qui, nel browser, con le TUE quote: non escono dal dispositivo.
// Le variazioni dei titoli nelle crisi le prepara scripts/agenti/scenari.py (solo prezzi pubblici).
// Sono conti su ipotesi: non dicono cosa succederà.

// ---------- Piccoli aiuti ----------

// Legge un numero con il segno: "-20", "−20" (il meno tipografico) o "+5,5"
function leggiNumeroConSegno(testo) {
  const pulito = String(testo || "").trim().replace(/^−/, "-").replace(/^\+/, "");
  return pulito ? leggiNumero(pulito) : NaN;
}

function impostazioniSimulatore() {
  const s = strumenti.simulatore || {};
  return {
    tipo: ["titolo", "aggiungo", "mercato"].includes(s.tipo) ? s.tipo : "titolo",
    titolo: typeof s.titolo === "string" ? s.titolo : "",
    valori: s.valori && typeof s.valori === "object" ? s.valori : {},
  };
}

function salvaSimulatore(cambi) {
  strumenti.simulatore = { ...impostazioniSimulatore(), ...cambi };
  salvaStrumenti();
}

// Il beta di un titolo (quanto si muove quando le Borse mondiali si muovono dell'1%), o null
function betaDi(ticker) {
  const v = (analisi.titoli[ticker] || {}).volatilita || {};
  if (v.eIndice) return 1;
  return typeof v.beta === "number" ? v.beta : null;
}

// ---------- "E se…": le ipotesi ----------

const IPOTESI = [
  ["titolo", "Un titolo cambia", "Variazione del titolo", "%", "es. -20"],
  ["aggiungo", "Aggiungo dei soldi", "Quanto aggiungi", "€", "es. 100"],
  ["mercato", "Tutto il mercato", "Variazione delle Borse mondiali", "%", "es. -10"],
];

function disegnaEse() {
  const imp = impostazioniSimulatore();
  const selettore = $("tipo-ipotesi");
  selettore.innerHTML = "";
  for (const [chiave, nome] of IPOTESI) {
    const pulsante = crea("button", chiave === imp.tipo ? "attivo" : "", nome);
    pulsante.type = "button";
    pulsante.onclick = () => { salvaSimulatore({ tipo: chiave }); disegnaEse(); };
    selettore.appendChild(pulsante);
  }
  const [, , testoValore, unita, esempio] = IPOTESI.find(([chiave]) => chiave === imp.tipo);
  $("testo-valore-ipotesi").textContent = testoValore;
  $("unita-ipotesi").textContent = unita;
  $("ipotesi-valore").placeholder = esempio;
  if (document.activeElement !== $("ipotesi-valore")) $("ipotesi-valore").value = imp.valori[imp.tipo] || "";

  // Il menu dei titoli: quelli che hai (per "un titolo cambia"); per "aggiungo" anche gli altri dell'elenco e gli acquisti in programma
  const menu = $("ipotesi-titolo");
  menu.innerHTML = "";
  $("etichetta-titolo-ipotesi").hidden = imp.tipo === "mercato";
  $("testo-titolo-ipotesi").textContent = imp.tipo === "aggiungo" ? "Dove li metti" : "Titolo";
  for (const [valore, testo] of sceltePerIpotesi(imp.tipo)) {
    const opzione = document.createElement("option");
    opzione.value = valore;
    opzione.textContent = testo;
    menu.appendChild(opzione);
  }
  if ([...menu.options].some((o) => o.value === imp.titolo)) menu.value = imp.titolo;

  disegnaRisultatoIpotesi();
  disegnaCrisi();
}

function sceltePerIpotesi(tipo) {
  const mie = posizioni.map((p) => [p.ticker, nomeCorto(p.ticker)]);
  if (tipo !== "aggiungo") return mie;
  const scelte = [...mie];
  for (const t of titoli) if (!posizioni.some((p) => p.ticker === t.ticker)) scelte.push([t.ticker, nomeCorto(t.ticker)]);
  for (const v of strumenti.programma) {
    if (!v.ticker || !scelte.some(([valore]) => valore === v.ticker)) scelte.push(["programma:" + v.id, v.nome + " (in programma)"]);
  }
  return scelte;
}

function disegnaRisultatoIpotesi() {
  const imp = impostazioniSimulatore();
  const area = $("risultato-ipotesi");
  area.innerHTML = "";
  const voci = valoriPortafoglio();
  if (voci.length === 0 && imp.tipo !== "aggiungo") {
    area.appendChild(crea("p", "vuoto", "Non hai ancora titoli nel portafoglio: inseriscili nella pagina Portafoglio."));
    return;
  }
  const numero = leggiNumeroConSegno(imp.valori[imp.tipo]);
  if (!Number.isFinite(numero)) {
    area.appendChild(crea("p", "vuoto", "Scrivi un numero qui sopra."));
    return;
  }
  if (imp.tipo === "titolo") risultatoTitolo(area, voci, $("ipotesi-titolo").value, numero / 100);
  else if (imp.tipo === "mercato") risultatoMercato(area, voci, numero / 100);
  else risultatoAggiungo(area, voci, $("ipotesi-titolo").value, numero);
}

// I tre numeri: valore oggi, valore dopo, differenza
function numeriPrimaDopo(area, prima, dopo, etichettaDopo = "Dopo") {
  const riga = crea("div", "numeri-ipotesi");
  const cella = (etichetta, valore, classe = "", nota = "") => {
    const c = crea("div", "numero-ipotesi");
    c.append(crea("span", "etichetta", etichetta), crea("b", classe, valore));
    if (nota) c.appendChild(crea("small", classe, nota));
    return c;
  };
  const differenza = dopo - prima;
  riga.append(cella("Oggi", euro(prima)), cella(etichettaDopo, euro(dopo)),
    cella("Differenza", euro(differenza, true), classeColore(differenza), prima > 0 ? percUno(differenza / prima, true) + " del portafoglio" : ""));
  area.appendChild(riga);
}

function risultatoTitolo(area, voci, ticker, variazione) {
  const voce = voci.find((v) => v.ticker === ticker);
  if (!voce) return;
  if (variazione < -1) {
    area.appendChild(crea("p", "vuoto", "Un titolo non può scendere più del 100%."));
    return;
  }
  const prima = voci.reduce((s, v) => s + v.valore, 0);
  const dopo = prima + voce.valore * variazione;
  numeriPrimaDopo(area, prima, dopo);
  const investito = posizioni.reduce((s, p) => s + totali(p).investito, 0);
  area.appendChild(crea("p", "nota-barra",
    `${voce.nome}: da ${euro(voce.valore)} a ${euro(voce.valore * (1 + variazione))}; il suo peso passerebbe da ` +
    `${percUno(voce.valore / prima)} a ${percUno((voce.valore * (1 + variazione)) / dopo)}. ` +
    `Guadagno totale del portafoglio: da ${euro(prima - investito, true)} a ${euro(dopo - investito, true)}.`));
}

function risultatoMercato(area, voci, variazione) {
  const prima = voci.reduce((s, v) => s + v.valore, 0);
  const tabella = crea("table", "tabella");
  const corpo = intestaTabella(tabella, [["Titolo", ""], ["Beta", "destra"], ["Variazione", "destra"], ["Euro", "destra"]]);
  let dopo = 0, senzaBeta = false;
  for (const v of voci) {
    const beta = betaDi(v.ticker);
    if (beta === null) senzaBeta = true;
    const sua = Math.max((beta ?? 1) * variazione, -1);
    dopo += v.valore * (1 + sua);
    const riga = corpo.insertRow();
    riga.append(crea("td", "nome-cella", v.nome), crea("td", "numero destra tenue", beta === null ? "1 *" : numeroIt(beta, 2)),
      crea("td", "numero destra " + classeColore(sua), percUno(sua, true)), crea("td", "numero destra " + classeColore(sua), euro(v.valore * sua, true)));
  }
  numeriPrimaDopo(area, prima, dopo);
  const scorri = crea("div", "scorri");
  scorri.appendChild(tabella);
  area.appendChild(scorri);
  area.appendChild(crea("p", "avvertenza", "Ogni titolo si muove come il suo beta (calcolato dallo statistico su 2 anni di prezzi settimanali rispetto al FTSE All-World): " +
    "beta 1,2 vuol dire che di solito si muove il 20% più delle Borse mondiali. È una media del passato: in una crisi vera i titoli possono comportarsi in modo diverso." +
    (senzaBeta ? " * Beta non ancora disponibile: si muove come il mercato." : "")));
}

function risultatoAggiungo(area, voci, dove, importo) {
  if (!(importo > 0)) {
    area.appendChild(crea("p", "vuoto", "Scrivi un importo maggiore di zero."));
    return;
  }
  // Le destinazioni: quelle di "Ho dei soldi da investire" più i titoli dell'elenco che non hai ancora
  const destinazioni = destinazioniInvestire();
  if (!destinazioni.some((d) => d.chiave === dove)) {
    const info = infoTitolo(dove);
    destinazioni.push({ chiave: dove, nome: nomeCorto(dove), tipo: info.tipo === "ETF" ? "ETF" : "Azione", valore: 0, previsto: 0, inProgramma: false });
  }
  const c = composizioneDopo(destinazioni, { [dove]: importo });
  const prima = destinazioni.reduce((s, d) => s + d.valore, 0);
  numeriPrimaDopo(area, prima, prima + importo, "Dopo l'acquisto");
  const tabella = crea("table", "tabella");
  const corpo = intestaTabella(tabella, [["Titolo", ""], ["Peso oggi", "destra"], ["Peso dopo", "destra"]]);
  for (const r of c.righe.filter((x) => x.valore > 0 || x.aggiunta > 0)) {
    const riga = corpo.insertRow();
    if (r.aggiunta > 0) riga.className = "scelta";
    riga.append(crea("td", "nome-cella", r.nome), crea("td", "numero destra tenue", percUno(r.pesoPrima)), crea("td", "numero destra", percUno(r.pesoDopo)));
  }
  const scorri = crea("div", "scorri");
  scorri.appendChild(tabella);
  area.appendChild(scorri);
  if (c.quotaDopo !== null) {
    area.appendChild(barraEtfAzioni(c.quotaDopo));
    area.appendChild(crea("p", "nota-barra", `Dopo: ${testoEtfAzioni(c.quotaDopo)}` + (c.quotaPrima !== null ? ` (oggi ${testoEtfAzioni(c.quotaPrima)})` : "")));
  }
  area.appendChild(crea("p", "avvertenza", "Aggiungere soldi non è un guadagno: cambia solo quanto pesa ogni titolo. Commissione: 1 € per ordine (0 € con un piano di accumulo)."));
}

// ---------- "E se…": le crisi del passato ----------

function disegnaCrisi() {
  const area = $("crisi-portafoglio");
  area.innerHTML = "";
  const crisi = (analisi.crisi || {}).elenco;
  if (!Array.isArray(crisi) || crisi.length === 0) {
    area.appendChild(crea("p", "vuoto", "I dati delle crisi arriveranno con il prossimo giro degli agenti."));
    return;
  }
  const voci = valoriPortafoglio();
  if (voci.length === 0) {
    area.appendChild(crea("p", "vuoto", "Non hai ancora titoli nel portafoglio."));
    return;
  }
  // Le tre crisi, in breve
  const elenco = crea("div", "righe-crisi");
  for (const c of crisi) {
    const riga = crea("p", "");
    riga.appendChild(crea("b", "", c.nome));
    riga.appendChild(document.createTextNode(` (${dataBreve(c.da)} → ${dataBreve(c.a)}): ${c.spiega}` +
      (typeof c.indice === "number" ? ` Borse mondiali (${analisi.crisi.indice || "MSCI World"}): ${percUno(c.indice, true)}.` : "")));
    elenco.appendChild(riga);
  }
  area.appendChild(elenco);

  const tabella = crea("table", "tabella tabella-crisi");
  const corpo = intestaTabella(tabella, [["Titolo", ""], ...crisi.map((c) => [c.chiave, "destra"])]);
  const somme = crisi.map(() => ({ euro: 0 }));
  const prima = voci.reduce((s, v) => s + v.valore, 0);
  let stime = false, senzaDati = false;
  for (const v of voci) {
    const riga = corpo.insertRow();
    riga.appendChild(crea("td", "nome-cella", v.nome));
    const sue = ((analisi.titoli[v.ticker] || {}).crisi || {}).voci || {};
    crisi.forEach((c, i) => {
      const x = sue[c.chiave];
      if (!x) {
        // Un titolo appena aggiunto: gli agenti lo calcolano al prossimo giro. Intanto si muove come l'indice
        senzaDati = true;
        const stima = typeof c.indice === "number" ? c.indice : 0;
        somme[i].euro += v.valore * stima;
        riga.appendChild(crea("td", "numero destra tenue", "– †"));
        return;
      }
      if (x.come === "stima") stime = true;
      somme[i].euro += v.valore * x.variazione;
      const cella = crea("td", "numero destra " + classeColore(x.variazione), percUno(x.variazione, true) + (x.come === "stima" ? " *" : ""));
      cella.appendChild(crea("small", "", euro(v.valore * x.variazione, true)));
      riga.appendChild(cella);
    });
  }
  const somma = corpo.insertRow();
  somma.className = "riga-totale";
  somma.appendChild(crea("td", "nome-cella", "Portafoglio"));
  somme.forEach((t) => {
    const cella = crea("td", "numero destra " + classeColore(t.euro), prima > 0 ? percUno(t.euro / prima, true) : "–");
    cella.appendChild(crea("small", "", euro(t.euro, true)));
    somma.appendChild(cella);
  });
  const scorri = crea("div", "scorri");
  scorri.appendChild(tabella);
  area.appendChild(scorri);
  const note = [];
  if (stime) note.push("* Il titolo non era ancora quotato: stima = caduta delle Borse mondiali × il suo beta di oggi.");
  if (senzaDati) note.push("† Titolo aggiunto da poco: nel totale si muove come le Borse mondiali; i suoi dati arrivano con il prossimo giro degli agenti.");
  note.push("Variazione dal giorno del massimo a quello del minimo delle Borse mondiali, con i prezzi di chiusura (Yahoo Finance), dividendi esclusi. Per le azioni è il prezzo della Borsa di oggi (Xetra) di allora.");
  for (const n of note) area.appendChild(crea("p", "avvertenza", n));
}

// ---------- Collegamenti (li chiama agenti/strumenti.js all'avvio) ----------

function collegaSimulazioni() {
  $("ipotesi-titolo").addEventListener("change", () => {
    salvaSimulatore({ titolo: $("ipotesi-titolo").value });
    disegnaRisultatoIpotesi();
  });
  $("ipotesi-valore").addEventListener("input", () => {
    const imp = impostazioniSimulatore();
    salvaSimulatore({ valori: { ...imp.valori, [imp.tipo]: $("ipotesi-valore").value.slice(0, 20) } });
    disegnaRisultatoIpotesi();
  });
}
