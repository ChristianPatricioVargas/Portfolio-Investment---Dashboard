// agenti/simulazioni.js = gli strumenti di SIMULAZIONE della pagina Strumenti:
//   - "E se…": un'ipotesi sul portafoglio di oggi (un titolo scende o sale, aggiungo dei soldi,
//     tutto il mercato si muove) e le tre crisi del passato (2008, 2020, 2022) applicate alle quote di oggi
//   - "Accumulo": un piano di accumulo virtuale su un ETF, con l'interesse composto e tre scenari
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

// Una casella con un numero grande e, se serve, una riga piccola sotto
function cellaIpotesi(etichetta, valore, classe = "", nota = "", classeNota = classe) {
  const c = crea("div", "numero-ipotesi");
  c.append(crea("span", "etichetta", etichetta), crea("b", classe, valore));
  if (nota) c.appendChild(crea("small", classeNota, nota));
  return c;
}

// I tre numeri del portafoglio: valore oggi, valore dopo, differenza
function numeriPrimaDopo(area, prima, dopo, etichettaDopo = "Dopo") {
  const riga = crea("div", "numeri-ipotesi");
  const differenza = dopo - prima;
  riga.append(cellaIpotesi("Oggi", euro(prima)), cellaIpotesi(etichettaDopo, euro(dopo)),
    cellaIpotesi("Differenza", euro(differenza, true), classeColore(differenza), prima > 0 ? percUno(differenza / prima, true) + " del portafoglio" : ""));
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
  // In grande il titolo, in piccolo sotto il portafoglio intero
  const titoloDopo = voce.valore * (1 + variazione);
  const differenza = titoloDopo - voce.valore;
  const riga = crea("div", "numeri-ipotesi");
  riga.append(
    cellaIpotesi(`${voce.nome} oggi`, euro(voce.valore), "", `portafoglio ${euro(prima)}`, "tenue"),
    cellaIpotesi(`${voce.nome} dopo`, euro(titoloDopo), "", `portafoglio ${euro(dopo)}`, "tenue"),
    cellaIpotesi("Differenza", euro(differenza, true), classeColore(differenza),
      prima > 0 ? `portafoglio ${percUno(differenza / prima, true)}` : ""));
  area.appendChild(riga);
  const investito = posizioni.reduce((s, p) => s + totali(p).investito, 0);
  area.appendChild(crea("p", "nota-barra",
    `Il peso di ${voce.nome} nel portafoglio passerebbe da ` +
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
  // Niente "prima e dopo" in euro (aggiungendo 100 € il portafoglio cresce di 100 €): conta come cambiano i pesi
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

// "-1.586 €" / "+12 €": senza centesimi, così le tre colonne delle crisi stanno anche sullo schermo del telefono
const euroConSegnoTondo = (n) => (n > 0 ? "+" : n < 0 ? "-" : "") + euroTondo.format(Math.abs(n));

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
      cella.appendChild(crea("small", "", euroConSegnoTondo(v.valore * x.variazione)));
      riga.appendChild(cella);
    });
  }
  const somma = corpo.insertRow();
  somma.className = "riga-totale";
  somma.appendChild(crea("td", "nome-cella", "Portafoglio"));
  somme.forEach((t) => {
    const cella = crea("td", "numero destra " + classeColore(t.euro), prima > 0 ? percUno(t.euro / prima, true) : "–");
    cella.appendChild(crea("small", "", euroConSegnoTondo(t.euro)));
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

// ---------- Il piano di accumulo virtuale ----------
// Ogni mese versi la stessa cifra; il capitale cresce del rendimento del mese, versamenti già fatti compresi
// (è l'interesse composto: anche i guadagni passati guadagnano).
//   rendimento del mese = (1 + rendimento annuo)^(1/12) − 1
//   valore a fine mese  = (valore di prima + versamento) × (1 + rendimento del mese)
// I tre rendimenti annui sono ESEMPI che cambi tu: 2% (pessimistico, circa l'inflazione), 5% (medio),
// 8% (ottimistico, vicino alla media di lunghissimo periodo delle Borse mondiali, che però ha avuto anni a −40%).

const TASSI_ESEMPIO = [2, 5, 8];
const NOMI_SCENARI = [["Pessimistico", "pessimistico"], ["Medio", "medio"], ["Ottimistico", "ottimistico"]];
const INFLAZIONE_ESEMPIO = 0.02;   // l'obiettivo della BCE: per dire quanto varrebbe la cifra in euro di oggi

function impostazioniAccumulo() {
  const a = strumenti.accumulo || {};
  const etf = titoli.filter((t) => t.tipo === "ETF");
  const tassi = Array.isArray(a.tassi) && a.tassi.length === 3 && a.tassi.every((x) => Number.isFinite(x) && x > -50 && x < 50)
    ? a.tassi : TASSI_ESEMPIO;
  return {
    etf: etf.some((t) => t.ticker === a.etf) ? a.etf : (etf[0] || {}).ticker || "",
    mensile: numeroPositivo(a.mensile) || 100,
    iniziale: Number.isFinite(a.iniziale) && a.iniziale >= 0 ? a.iniziale : 0,
    anni: Number.isInteger(a.anni) && a.anni >= 5 && a.anni <= 30 ? a.anni : 20,
    tassi,
  };
}

function salvaAccumulo(cambi) {
  strumenti.accumulo = { ...impostazioniAccumulo(), ...cambi };
  salvaStrumenti();
}

// Anno per anno: quanto hai versato e quanto varrebbe con un certo rendimento annuo
function simulaAccumulo(iniziale, mensile, anni, tassoAnnuo) {
  const mese = Math.pow(1 + tassoAnnuo, 1 / 12) - 1;
  let valore = iniziale, versato = iniziale;
  const anniPassati = [{ anno: 0, valore, versato }];
  for (let m = 1; m <= anni * 12; m++) {
    valore = (valore + mensile) * (1 + mese);
    versato += mensile;
    if (m % 12 === 0) anniPassati.push({ anno: m / 12, valore, versato });
  }
  return anniPassati;
}

// Netto se vendi tutto alla fine: 26% di tasse sul guadagno (zero se in perdita)
const nettoDopoTasse = (valore, versato) => valore - Math.max(valore - versato, 0) * TASSA_PLUSVALENZE;

function disegnaAccumulo() {
  const imp = impostazioniAccumulo();
  const menu = $("accumulo-etf");
  if (menu.options.length === 0) {
    for (const t of titoli.filter((x) => x.tipo === "ETF")) {
      const opzione = document.createElement("option");
      opzione.value = t.ticker;
      opzione.textContent = nomeCorto(t.ticker);
      menu.appendChild(opzione);
    }
  }
  menu.value = imp.etf;
  const scrivi = (id, testo) => { if (document.activeElement !== $(id)) $(id).value = testo; };
  scrivi("accumulo-mensile", String(imp.mensile).replace(".", ","));
  scrivi("accumulo-iniziale", imp.iniziale ? String(imp.iniziale).replace(".", ",") : "");
  imp.tassi.forEach((t, i) => scrivi("accumulo-tasso-" + i, String(t).replace(".", ",")));
  $("accumulo-anni").value = imp.anni;
  $("testo-anni-accumulo").textContent = imp.anni + " anni";
  disegnaRisultatoAccumulo(imp);
  disegnaStoriaAccumulo(imp.etf);
}

function disegnaRisultatoAccumulo(imp) {
  const area = $("risultato-accumulo");
  area.innerHTML = "";
  const scenari = imp.tassi.map((t) => simulaAccumulo(imp.iniziale, imp.mensile, imp.anni, t / 100));
  const fine = scenari.map((s) => s[s.length - 1]);
  const versato = fine[0].versato;

  // I numeri alla fine: versato e i tre scenari
  const riga = crea("div", "numeri-ipotesi numeri-accumulo");
  const cella = (etichetta, valore, nota, classe = "") => {
    const c = crea("div", "numero-ipotesi");
    c.append(crea("span", "etichetta", etichetta), crea("b", classe, valore));
    if (nota) c.appendChild(crea("small", "tenue", nota));
    return c;
  };
  riga.appendChild(cella(`Versato in ${imp.anni} anni`, euroTondo.format(versato), ""));
  fine.forEach((f, i) => riga.appendChild(cella(`${NOMI_SCENARI[i][0]} (${numeroIt(imp.tassi[i], 1)}%)`, euroTondo.format(f.valore),
    `netto ${euroTondo.format(nettoDopoTasse(f.valore, f.versato))}`)));
  area.appendChild(riga);

  // Il grafico: le tre linee e il versato (tratteggiato)
  const grafico = crea("div", "area-grafico-strumento");
  area.appendChild(grafico);
  graficoStrumento(grafico, [
    ...scenari.map((s, i) => ({ nome: NOMI_SCENARI[i][0], classe: NOMI_SCENARI[i][1], punti: s.map((x) => [x.anno, x.valore]) })),
    { nome: "Versato", classe: "versato", tratteggiata: true, punti: scenari[0].map((x) => [x.anno, x.versato]) },
  ], { zero: true, testoX: (x) => (Math.round(x) === 0 ? "oggi" : Math.round(x) + " anni"), testoY: euroCompatto,
       descrizione: `Piano di accumulo: ${euroTondo.format(versato)} versati in ${imp.anni} anni` });

  // La tabella ogni 5 anni
  const tabella = crea("table", "tabella");
  const corpo = intestaTabella(tabella, [["Dopo", ""], ["Versato", "destra"], ...NOMI_SCENARI.map(([nome]) => [nome, "destra"])]);
  for (let anno = 5; anno <= imp.anni; anno += 5) {
    const r = corpo.insertRow();
    r.append(crea("td", "", anno + " anni"), crea("td", "numero destra tenue", euroTondo.format(scenari[0][anno].versato)),
      ...scenari.map((s) => crea("td", "numero destra", euroTondo.format(s[anno].valore))));
  }
  const scorri = crea("div", "scorri");
  scorri.appendChild(tabella);
  area.appendChild(scorri);

  const medio = fine[1].valore;
  const oggiEuro = medio / Math.pow(1 + INFLAZIONE_ESEMPIO, imp.anni);
  area.appendChild(crea("p", "avvertenza",
    `"Netto" = dopo il 26% di tasse sul guadagno, se vendessi tutto alla fine. Con l'inflazione al 2% l'anno (l'obiettivo della BCE), ` +
    `i ${euroTondo.format(medio)} dello scenario medio fra ${imp.anni} anni comprerebbero quanto ${euroTondo.format(oggiEuro)} di oggi. ` +
    "Il conto non considera i costi dell'ETF (di solito 0,1-0,4% l'anno, già tolti dal prezzo) né gli anni negativi: un rendimento medio non arriva mai in linea retta."));
}

// Per confronto: quanto è cresciuto davvero l'ETF negli anni di prezzi che abbiamo (il grafico di 5 anni)
function disegnaStoriaAccumulo(ticker) {
  const nota = $("storia-accumulo");
  nota.textContent = "";
  if (!ticker) return;
  caricaGrafico(ticker).then((storia) => {
    if (!storia || impostazioniAccumulo().etf !== ticker) return;
    const giorni = storia.giorni, chiusure = storia.chiusura;
    const primo = chiusure.findIndex((c) => c > 0);
    const ultimo = chiusure.length - 1;
    const anni = (new Date(giorni[ultimo]) - new Date(giorni[primo])) / (365.25 * 24 * 3600 * 1000);
    if (primo < 0 || anni < 1) return;
    const annuo = Math.pow(chiusure[ultimo] / chiusure[primo], 1 / anni) - 1;
    nota.textContent = `Per confronto: dal ${dataBreve(giorni[primo])} al ${dataBreve(giorni[ultimo])} ${nomeCorto(ticker)} è cresciuto ` +
      `in media del ${percUno(annuo)} l'anno (prezzi di Xetra). Pochi anni di Borsa dicono poco: il passato non è una previsione.`;
  });
}

// ---------- Collegamenti (li chiama agenti/strumenti.js all'avvio) ----------

function collegaSimulazioni() {
  // Il piano di accumulo: ogni campo salva e ridisegna
  $("accumulo-etf").addEventListener("change", () => { salvaAccumulo({ etf: $("accumulo-etf").value }); disegnaAccumulo(); });
  $("accumulo-anni").addEventListener("input", () => { salvaAccumulo({ anni: Number($("accumulo-anni").value) }); disegnaAccumulo(); });
  for (const [id, chiave] of [["accumulo-mensile", "mensile"], ["accumulo-iniziale", "iniziale"]]) {
    $(id).addEventListener("input", () => {
      const numero = $(id).value.trim() ? leggiNumero($(id).value) : 0;
      if (Number.isFinite(numero) && numero >= 0 && numero < 1e8) { salvaAccumulo({ [chiave]: numero }); disegnaRisultatoAccumulo(impostazioniAccumulo()); }
    });
  }
  for (let i = 0; i < 3; i++) {
    $("accumulo-tasso-" + i).addEventListener("input", () => {
      const numero = leggiNumeroConSegno($("accumulo-tasso-" + i).value);
      if (!Number.isFinite(numero) || numero <= -50 || numero >= 50) return;
      const tassi = [...impostazioniAccumulo().tassi];
      tassi[i] = numero;
      salvaAccumulo({ tassi });
      disegnaRisultatoAccumulo(impostazioniAccumulo());
    });
  }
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
