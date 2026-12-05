// agenti/strumenti.js = la pagina "STRUMENTI": simulazioni e confronti sul TUO portafoglio.
// Un pulsante per strumento, in cima alla pagina; se ne vede uno alla volta (la scelta resta salvata).
// Qui ci sono la pagina e il primo strumento, "Ho dei soldi da investire".
//
// Gli importi che scrivi (quanto investire, acquisti in programma, ripartizioni cambiate a mano)
// sono PERSONALI: restano solo nel browser di questo dispositivo e sono inclusi nel backup.
// Gli agenti su GitHub non ne vedono niente.
// Nessuno strumento dice "compra" o "vendi": mostrano cosa succederebbe SE, la decisione resta tua.

// ---------- I dati salvati sul dispositivo ----------

const CHIAVE_STRUMENTI = "strumenti-v1";

// strumenti = {
//   scelto: "investire",                quale strumento stai guardando
//   importo: 550,                       quanto vuoi investire (strumento "Ho dei soldi da investire")
//   programma: [{ id, nome, tipo, ticker, importo }],   gli acquisti che hai in programma
//   ripartizioni: { prudente: { "VWCE.DE": 300, ... } } gli importi che hai cambiato a mano
//   occasione: "NOVO-B.CO"              l'occasione scelta nella ripartizione "Equilibrata + un'occasione"
// }
let strumenti = { scelto: "investire", importo: 0, programma: [], ripartizioni: {}, occasione: "" };

const numeroPositivo = (n) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);

// Controlla i dati (letti dal browser o da un backup): tiene solo quelli sensati
function pulisciStrumenti(dati) {
  const d = dati && typeof dati === "object" ? dati : {};
  const programma = (Array.isArray(d.programma) ? d.programma : [])
    .filter((v) => v && typeof v.nome === "string" && v.nome.trim())
    .slice(0, 30)
    .map((v, i) => ({
      id: String(v.id || Date.now() + "-" + i),
      nome: v.nome.trim().slice(0, 80),
      tipo: v.tipo === "Azione" ? "Azione" : "ETF",
      ticker: typeof v.ticker === "string" ? v.ticker : "",
      importo: numeroPositivo(Number(v.importo)),
    }));
  const ripartizioni = {};
  for (const chiave of ["prudente", "equilibrata", "azioni", "occasione"]) {
    const importi = d.ripartizioni && d.ripartizioni[chiave];
    if (!importi || typeof importi !== "object") continue;
    const puliti = {};
    for (const [dove, quanto] of Object.entries(importi)) {
      if (typeof dove === "string" && Number.isFinite(Number(quanto)) && Number(quanto) >= 0) puliti[dove] = Number(quanto);
    }
    ripartizioni[chiave] = puliti;
  }
  // Le impostazioni degli altri strumenti (vedi i loro file): si tengono così come sono, se sono un oggetto
  const altri = {};
  for (const chiave of ["simulatore", "accumulo", "settori", "calendario", "backtest"]) {
    if (d[chiave] && typeof d[chiave] === "object" && !Array.isArray(d[chiave])) altri[chiave] = d[chiave];
  }
  return {
    scelto: typeof d.scelto === "string" ? d.scelto : "investire",
    importo: numeroPositivo(Number(d.importo)),
    programma,
    ripartizioni,
    occasione: typeof d.occasione === "string" ? d.occasione.slice(0, 40) : "",
    ...altri,
  };
}

function caricaStrumenti() {
  try {
    return pulisciStrumenti(JSON.parse(localStorage.getItem(CHIAVE_STRUMENTI) || "{}"));
  } catch (errore) {
    return pulisciStrumenti({});
  }
}

function salvaStrumenti() {
  try { localStorage.setItem(CHIAVE_STRUMENTI, JSON.stringify(strumenti)); } catch (errore) { /* pazienza */ }
}

// ---------- La pagina e i pulsanti degli strumenti ----------

// [chiave, nome sul pulsante, funzione che lo disegna]. Gli altri strumenti si aggiungono qui.
const STRUMENTI = [
  ["investire", "Da investire", () => disegnaInvestire()],
  ["ese", "E se…", () => disegnaEse()],                 // agenti/simulazioni.js
  ["accumulo", "Accumulo", () => disegnaAccumulo()],     // agenti/simulazioni.js
  ["mercato", "Contro il mercato", () => disegnaConfrontoMercato()],   // agenti/confronti.js
  ["inflazione", "Inflazione", () => disegnaInflazione()],              // agenti/confronti.js
  ["settori", "Settori", () => disegnaSettori()],                       // agenti/confronti.js
  ["calendario", "Calendario", () => disegnaCalendario()],              // agenti/calendario.js
  ["passato", "Prova del cacciatore", () => disegnaBacktest()],         // agenti/backtest.js
];

function disegnaStrumenti() {
  if (!STRUMENTI.some(([chiave]) => chiave === strumenti.scelto)) strumenti.scelto = STRUMENTI[0][0];
  const pillole = $("pillole-strumenti");
  pillole.innerHTML = "";
  for (const [chiave, nome] of STRUMENTI) {
    const pulsante = crea("button", chiave === strumenti.scelto ? "attivo" : "", nome);
    pulsante.type = "button";
    pulsante.setAttribute("aria-pressed", String(chiave === strumenti.scelto));
    pulsante.onclick = () => {
      strumenti.scelto = chiave;
      salvaStrumenti();
      disegnaStrumenti();
    };
    pillole.appendChild(pulsante);
  }
  document.querySelectorAll("#vista-strumenti .strumento").forEach((s) => (s.hidden = s.dataset.strumento !== strumenti.scelto));
  STRUMENTI.find(([chiave]) => chiave === strumenti.scelto)[2]();
}

// Copia un testo negli appunti; se il browser non lo permette, lo mostra da selezionare a mano
async function copiaTestoStrumento(testo, idEsito, idArea) {
  const esito = $(idEsito);
  try {
    await navigator.clipboard.writeText(testo);
    esito.textContent = `✓ Copiato (${testo.length.toLocaleString("it-IT")} caratteri). Incollalo in una chat con Claude.`;
    $(idArea).hidden = true;
  } catch (errore) {
    esito.textContent = "Non riesco a copiare da solo: tieni premuto sul testo qui sotto, scegli \"Seleziona tutto\" e poi \"Copia\".";
    $(idArea).value = testo;
    $(idArea).hidden = false;
    $(idArea).select();
  }
  esito.hidden = false;
}

// Il valore di oggi di ogni titolo del portafoglio. Se manca il prezzo usiamo l'investito (e lo diciamo).
function valoriPortafoglio() {
  return posizioni.map((p) => {
    const c = calcola(p);
    const info = infoTitolo(p.ticker);
    return { ticker: p.ticker, nome: nomeCorto(p.ticker), tipo: info.tipo === "ETF" ? "ETF" : "Azione",
             valore: c ? c.valore : totali(p).investito, senzaPrezzo: !c };
  });
}

// Quota degli ETF su un elenco di { tipo, valore } (null se il totale è zero)
function quotaEtf(voci) {
  const totale = voci.reduce((s, v) => s + v.valore, 0);
  return totale > 0 ? voci.filter((v) => v.tipo === "ETF").reduce((s, v) => s + v.valore, 0) / totale : null;
}

// Una barra orizzontale a due colori: ETF (blu) e azioni (arancio), con le percentuali scritte
function barraEtfAzioni(quota) {
  const barra = crea("div", "barra-due");
  const etf = crea("span", "parte-etf");
  etf.style.width = (quota * 100).toFixed(1) + "%";
  const azioni = crea("span", "parte-azioni");
  azioni.style.width = ((1 - quota) * 100).toFixed(1) + "%";
  barra.append(etf, azioni);
  barra.setAttribute("role", "img");
  barra.setAttribute("aria-label", `ETF ${percUno(quota)}, azioni ${percUno(1 - quota)}`);
  return barra;
}

const testoEtfAzioni = (quota) => `ETF ${percUno(quota)} · azioni ${percUno(1 - quota)}`;

// Un grafico a linee semplice (SVG), per gli strumenti: tempo in orizzontale, valore in verticale.
// serie = [{ nome, classe, punti: [[x, y], ...], tratteggiata }]   (la classe dà il colore, vedi style.css)
// opzioni = { testoX(x) per le date sotto, testoY(y) per i valori a destra, zero: true se l'asse parte da 0 }
function graficoStrumento(contenitore, serie, opzioni) {
  contenitore.innerHTML = "";
  const tutti = serie.flatMap((s) => s.punti);
  if (tutti.length < 2) return;
  const larghezza = Math.max(contenitore.clientWidth || 0, 300);
  const altezza = 210, margini = { sinistra: 6, destra: 70, sopra: 10, sotto: 24 };
  const xs = tutti.map((p) => p[0]), ys = tutti.map((p) => p[1]);
  const xMin = Math.min(...xs), xMax = Math.max(...xs);
  let yMin = opzioni.zero ? Math.min(0, ...ys) : Math.min(...ys), yMax = Math.max(...ys);
  if (yMax === yMin) { yMax += 1; yMin -= 1; }
  const margine = (yMax - yMin) * 0.06;
  if (!opzioni.zero) yMin -= margine;
  yMax += margine;
  const X = (x) => margini.sinistra + ((x - xMin) / (xMax - xMin || 1)) * (larghezza - margini.sinistra - margini.destra);
  const Y = (y) => margini.sopra + (1 - (y - yMin) / (yMax - yMin)) * (altezza - margini.sopra - margini.sotto);
  let disegno = "";
  for (let i = 0; i <= 4; i++) {
    const y = yMin + ((yMax - yMin) * i) / 4;
    disegno += `<line class="griglia" x1="${margini.sinistra}" x2="${larghezza - margini.destra}" y1="${Y(y).toFixed(1)}" y2="${Y(y).toFixed(1)}"/>`;
    disegno += `<text class="asse" x="${larghezza - margini.destra + 6}" y="${(Y(y) + 4).toFixed(1)}"></text>`;
  }
  // Le date sotto: 5 sugli schermi larghi, 3 sul telefono (altrimenti si sovrappongono)
  const tacche = larghezza < 520 ? 2 : 4;
  for (let i = 0; i <= tacche; i++) {
    const x = xMin + ((xMax - xMin) * i) / tacche;
    disegno += `<text class="asse" x="${X(x).toFixed(1)}" y="${altezza - 6}" text-anchor="${i === 0 ? "start" : i === tacche ? "end" : "middle"}"></text>`;
  }
  for (const s of serie) {
    const d = s.punti.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join(" ");
    disegno += `<path class="linea-strumento ${s.classe}${s.tratteggiata ? " tratteggiata" : ""}" d="${d}"/>`;
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${larghezza} ${altezza}`);
  svg.setAttribute("class", "grafico-strumento");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", opzioni.descrizione || "Grafico");
  svg.innerHTML = disegno;
  // I testi degli assi si scrivono come testo semplice (per sicurezza)
  const testi = svg.querySelectorAll("text");
  for (let i = 0; i <= 4; i++) testi[i].textContent = opzioni.testoY(yMin + ((yMax - yMin) * i) / 4);
  for (let i = 0; i <= tacche; i++) testi[5 + i].textContent = opzioni.testoX(xMin + ((xMax - xMin) * i) / tacche);
  contenitore.appendChild(svg);
  // La legenda sotto
  const legenda = crea("div", "legenda-strumento");
  for (const s of serie) {
    const voce = crea("span", "");
    voce.append(crea("i", `segno-linea ${s.classe}${s.tratteggiata ? " tratteggiata" : ""}`), document.createTextNode(s.nome));
    legenda.appendChild(voce);
  }
  contenitore.appendChild(legenda);
}

// 12345 → "12.345 €", 1234567 → "1,23 mln €" (per gli assi stretti)
function euroCompatto(numero) {
  if (Math.abs(numero) >= 1e6) return numeroIt(numero / 1e6, 2) + " mln €";
  return euroTondo.format(numero);
}

// ---------- 1. "Ho dei soldi da investire" ----------
// Le ripartizioni NON usano percentuali fisse: partono dalla tua composizione di oggi.
//   - Più prudente: tutto negli ETF (che hai o che hai in programma)
//   - Equilibrata: ETF e azioni nella stessa proporzione di oggi, così la composizione non cambia
//   - Più sulle azioni: 30% negli ETF e 70% nelle azioni (questa sì, con percentuali fisse)
//   - Equilibrata + un'occasione: il 20% a un'occasione del cacciatore (la scegli tu), il resto come l'equilibrata
// Dentro ogni gruppo: prima gli importi che hai scritto negli acquisti in programma, poi il resto
// in proporzione al peso di oggi (un titolo che non hai ancora conta come la media del suo gruppo).
// Ogni importo si può cambiare a mano.

const COMMISSIONE_ORDINE = 1;   // Trade Republic: 1 € per ordine (0 € con un piano di accumulo)

const QUOTA_ETF_PIU_AZIONI = 0.3;   // "Più sulle azioni": 30% dei soldi nuovi negli ETF, 70% nelle azioni
const QUOTA_OCCASIONE = 0.2;       // "Equilibrata + un'occasione": all'occasione va il 20% (si cambia a mano)

const RIPARTIZIONI = [
  ["prudente", "Più prudente", "Tutto negli ETF: cresce la parte più diversificata del portafoglio."],
  ["equilibrata", "Equilibrata", "ETF e azioni nella stessa proporzione di oggi: la composizione resta com'è."],
  ["azioni", "Più sulle azioni", "30% negli ETF e 70% nelle azioni: le azioni crescono, ma una parte continua ad andare negli ETF."],
  ["occasione", "Equilibrata + un'occasione", "Il 20% a un'azienda tra le occasioni del cacciatore, il resto come l'equilibrata. " +
    "Puoi scegliere un'altra occasione e cambiare gli importi: è una selezione da studiare, non un consiglio."],
];

// Le occasioni tra cui scegliere (le prime 5 del cacciatore) e quella scelta: la tua, se è ancora nell'elenco, o la prima
const elencoOccasioniInvestire = () => occasioni(3).slice(0, 5);
function occasioneScelta() {
  const elenco = elencoOccasioniInvestire();
  return elenco.includes(strumenti.occasione) ? strumenti.occasione : elenco[0] || null;
}

// Le destinazioni di una ripartizione: per "Equilibrata + un'occasione" c'è anche l'occasione scelta
function destinazioniRipartizione(chiave, destinazioni) {
  const ticker = chiave === "occasione" ? occasioneScelta() : null;
  if (!ticker || destinazioni.some((d) => d.chiave === ticker)) return destinazioni;
  return [...destinazioni, { chiave: ticker, nome: nomeCorto(ticker), tipo: "Azione", valore: 0, previsto: 0, inProgramma: false, occasione: true }];
}

// I posti dove possono andare i soldi: i titoli che hai e gli acquisti in programma
function destinazioniInvestire() {
  const lista = valoriPortafoglio().map((v) => ({ chiave: v.ticker, nome: v.nome, tipo: v.tipo, valore: v.valore, previsto: 0, inProgramma: false }));
  for (const voce of strumenti.programma) {
    const gia = voce.ticker && lista.find((d) => d.chiave === voce.ticker);
    if (gia) {
      gia.inProgramma = true;
      gia.previsto += voce.importo;
      continue;
    }
    lista.push({ chiave: "programma:" + voce.id, nome: voce.nome, tipo: voce.tipo, valore: 0, previsto: voce.importo, inProgramma: true });
  }
  return lista;
}

// Arrotonda gli importi all'euro, senza cambiare il totale: la differenza va al più grande
function arrotondaImporti(importi, totale) {
  const chiavi = Object.keys(importi);
  if (chiavi.length === 0) return importi;
  const tondi = {};
  for (const k of chiavi) tondi[k] = Math.round(importi[k]);
  const differenza = Math.round((totale - chiavi.reduce((s, k) => s + tondi[k], 0)) * 100) / 100;
  const piuGrande = chiavi.reduce((a, b) => (tondi[b] > tondi[a] ? b : a));
  tondi[piuGrande] = Math.round((tondi[piuGrande] + differenza) * 100) / 100;
  return tondi;
}

// Divide un importo tra le destinazioni di un gruppo (vedi la spiegazione sopra)
function dividiImporto(importo, gruppo) {
  const risultato = {};
  if (importo <= 0 || gruppo.length === 0) return risultato;
  let resto = importo;
  for (const d of gruppo) {
    if (d.previsto > 0 && resto > 0) {
      const parte = Math.min(d.previsto, resto);
      risultato[d.chiave] = parte;
      resto -= parte;
    }
  }
  if (resto > 0.004) {
    const conValore = gruppo.filter((d) => d.valore > 0);
    const media = conValore.length ? conValore.reduce((s, d) => s + d.valore, 0) / conValore.length : 1;
    const pesi = gruppo.map((d) => (d.valore > 0 ? d.valore : media));
    const somma = pesi.reduce((s, p) => s + p, 0);
    gruppo.forEach((d, i) => (risultato[d.chiave] = (risultato[d.chiave] || 0) + resto * pesi[i] / somma));
  }
  return arrotondaImporti(risultato, importo);
}

// Gli importi di esempio di una ripartizione (null se non si può fare: es. nessun ETF)
function importiDiEsempio(chiave, importo, destinazioni) {
  const etf = destinazioni.filter((d) => d.tipo === "ETF");
  const azioni = destinazioni.filter((d) => d.tipo !== "ETF");
  if (chiave === "prudente") return etf.length ? dividiImporto(importo, etf) : null;
  if (chiave === "azioni") {
    if (!azioni.length) return null;
    if (!etf.length) return dividiImporto(importo, azioni);
    const parteEtf = Math.round(importo * QUOTA_ETF_PIU_AZIONI);
    return { ...dividiImporto(parteEtf, etf), ...dividiImporto(importo - parteEtf, azioni) };
  }
  if (chiave === "occasione") {
    const ticker = occasioneScelta();
    if (!ticker) return null;
    // All'occasione il 20%; il resto come l'equilibrata, tra i titoli che hai e quelli in programma
    const parte = Math.round(importo * QUOTA_OCCASIONE);
    const resto = destinazioni.filter((d) => d.chiave !== ticker);
    const base = resto.length ? importiDiEsempio("equilibrata", importo - parte, resto) : {};
    const importi = { ...base };
    importi[ticker] = (importi[ticker] || 0) + (resto.length ? parte : importo);
    return importi;
  }
  // Equilibrata: la proporzione di oggi (se il portafoglio è vuoto, metà e metà tra ciò che hai in programma)
  if (!etf.length || !azioni.length) return dividiImporto(importo, etf.length ? etf : azioni);
  const quota = quotaEtf(destinazioni) ?? 0.5;
  const parteEtf = Math.round(importo * quota);
  return { ...dividiImporto(parteEtf, etf), ...dividiImporto(importo - parteEtf, azioni) };
}

// Gli importi di una ripartizione: quelli cambiati a mano, se ci sono, altrimenti l'esempio
function importiRipartizione(chiave, importo, destinazioni) {
  const aMano = strumenti.ripartizioni[chiave];
  if (aMano) {
    const importi = {};
    for (const d of destinazioni) if (aMano[d.chiave] > 0) importi[d.chiave] = aMano[d.chiave];
    return { importi, aMano: true };
  }
  return { importi: importiDiEsempio(chiave, importo, destinazioni), aMano: false };
}

// La composizione che risulterebbe: per ogni destinazione il peso prima e dopo, e la quota di ETF
function composizioneDopo(destinazioni, importi) {
  const prima = destinazioni.reduce((s, d) => s + d.valore, 0);
  const aggiunto = Object.values(importi).reduce((s, v) => s + v, 0);
  const dopo = prima + aggiunto;
  const righe = destinazioni.map((d) => ({
    ...d,
    aggiunta: importi[d.chiave] || 0,
    pesoPrima: prima > 0 ? d.valore / prima : 0,
    pesoDopo: dopo > 0 ? (d.valore + (importi[d.chiave] || 0)) / dopo : 0,
  }));
  const quotaDopo = quotaEtf(righe.map((r) => ({ tipo: r.tipo, valore: r.valore + r.aggiunta })));
  return { righe, aggiunto, quotaPrima: quotaEtf(destinazioni), quotaDopo, ordini: righe.filter((r) => r.aggiunta > 0).length };
}

function leggiImportoInvestire() {
  const testo = $("importo-investire").value;
  const numero = testo.trim() ? leggiNumero(testo) : 0;
  return Number.isFinite(numero) && numero > 0 ? Math.round(numero * 100) / 100 : 0;
}

function disegnaInvestire() {
  if (document.activeElement !== $("importo-investire")) {
    $("importo-investire").value = strumenti.importo ? String(strumenti.importo).replace(".", ",") : "";
  }
  disegnaComposizioneInvestire();
  disegnaProgramma();
  disegnaOccasioniInvestire();
  disegnaRipartizioni();
}

function disegnaComposizioneInvestire() {
  const contenitore = $("investire-composizione");
  contenitore.innerHTML = "";
  const voci = valoriPortafoglio().sort((a, b) => b.valore - a.valore);
  if (voci.length === 0) {
    contenitore.appendChild(crea("p", "vuoto", "Non hai ancora titoli nel portafoglio: le ripartizioni useranno gli acquisti in programma."));
    return;
  }
  const totale = voci.reduce((s, v) => s + v.valore, 0);
  const quota = quotaEtf(voci);
  contenitore.append(barraEtfAzioni(quota), crea("p", "nota-barra", `${testoEtfAzioni(quota)} · totale ${euro(totale)}`));
  const tabella = crea("table", "tabella");
  const corpo = intestaTabella(tabella, [["Titolo", ""], ["Tipo", ""], ["Valore", "destra"], ["Peso", "destra"]]);
  for (const v of voci) {
    const riga = corpo.insertRow();
    riga.className = "si-tocca";
    riga.onclick = () => vaiAlTitolo(v.ticker);
    riga.append(crea("td", "nome-cella", v.nome), crea("td", "tenue", v.tipo), crea("td", "numero destra", euro(v.valore)),
      crea("td", "numero destra", percUno(v.valore / totale)));
  }
  const scorri = crea("div", "scorri");
  scorri.appendChild(tabella);
  contenitore.appendChild(scorri);
  if (voci.some((v) => v.senzaPrezzo)) contenitore.appendChild(crea("p", "avvertenza", "Per qualche titolo manca il prezzo: al suo posto c'è l'investito."));
}

function disegnaProgramma() {
  const elenco = $("elenco-programma");
  elenco.innerHTML = "";
  if (strumenti.programma.length === 0) elenco.appendChild(crea("p", "vuoto", "Nessun acquisto in programma."));
  strumenti.programma.forEach((voce, indice) => {
    const riga = crea("div", "riga-programma");
    const testo = crea("span", "", voce.nome);
    testo.appendChild(crea("small", "tenue", ` · ${voce.tipo}${voce.importo ? " · " + euro(voce.importo) : ""}`));
    const togli = crea("button", "link pericolo", "Togli");
    togli.type = "button";
    togli.setAttribute("aria-label", "Togli " + voce.nome + " dagli acquisti in programma");
    togli.onclick = () => {
      strumenti.programma.splice(indice, 1);
      strumenti.ripartizioni = {};   // le destinazioni sono cambiate: si riparte dagli esempi
      salvaStrumenti();
      disegnaInvestire();
    };
    riga.append(testo, togli);
    elenco.appendChild(riga);
  });
  // I suggerimenti del campo "Cosa": i titoli del portafoglio e della watchlist
  const nomi = $("nomi-programma");
  nomi.innerHTML = "";
  for (const voce of suggerimentiProgramma()) {
    const opzione = document.createElement("option");
    opzione.value = voce.nome;
    nomi.appendChild(opzione);
  }
}

// I titoli che conosciamo, per riempire da soli sigla e tipo quando scrivi il nome
function suggerimentiProgramma() {
  const visti = new Set();
  const lista = [];
  for (const t of titoli) {
    lista.push({ nome: t.nome, ticker: t.ticker, tipo: t.tipo === "ETF" ? "ETF" : "Azione" });
    visti.add(t.ticker);
  }
  for (const [ticker, s] of Object.entries(analisi.titoli || {})) {
    if (!visti.has(ticker) && s.gruppo === "watchlist") lista.push({ nome: s.nome, ticker, tipo: "Azione" });
  }
  return lista.sort((a, b) => a.nome.localeCompare(b.nome, "it"));
}

function aggiungiProgramma(evento) {
  evento.preventDefault();
  const nome = $("programma-nome").value.trim();
  if (!nome) return;
  const testoImporto = $("programma-importo").value.trim();
  const importo = testoImporto ? leggiNumero(testoImporto) : 0;
  if (testoImporto && !(importo > 0)) {
    alert("L'importo previsto non è un numero valido (es. 100 oppure 99,50).");
    return;
  }
  const conosciuto = suggerimentiProgramma().find((v) => v.nome.toLowerCase() === nome.toLowerCase());
  strumenti.programma.push({
    id: String(Date.now()),
    nome: conosciuto ? conosciuto.nome : nome,
    tipo: conosciuto ? conosciuto.tipo : $("programma-tipo").value,
    ticker: conosciuto ? conosciuto.ticker : "",
    importo: importo > 0 ? Math.round(importo * 100) / 100 : 0,
  });
  strumenti.ripartizioni = {};
  salvaStrumenti();
  $("modulo-programma").reset();
  disegnaInvestire();
}

function disegnaOccasioniInvestire() {
  const contenitore = $("investire-occasioni");
  contenitore.innerHTML = "";
  const elenco = occasioni(3).slice(0, 5);
  if (elenco.length === 0) {
    contenitore.appendChild(crea("p", "vuoto", analisi.aggiornato ? "Oggi nessuna azienda ha almeno 3 segnali su 4." : "Le occasioni arriveranno con il prossimo giro degli agenti."));
    return;
  }
  for (const ticker of elenco) {
    const s = analisi.titoli[ticker];
    // Il motivo comincia già con il calo dal massimo dell'anno (se è uno dei segnali)
    contenitore.appendChild(creaRigaOggi(ticker, `${s.cacciatore.rispettati}/4`, "in-evidenza", [s.cacciatore.motivo]));
  }
}

function disegnaRipartizioni() {
  const contenitore = $("investire-ripartizioni");
  contenitore.innerHTML = "";
  const importo = strumenti.importo;
  const destinazioni = destinazioniInvestire();
  $("spiega-ripartizioni").textContent = "Esempi calcolati dalla tua composizione di oggi: dentro ogni gruppo vanno prima gli importi " +
    "previsti negli acquisti in programma, poi il resto in proporzione al peso attuale (un titolo che non hai ancora conta " +
    "come la media del suo gruppo). Tocca un importo per cambiarlo; cambiando l'importo totale si riparte dagli esempi.";
  if (!importo) {
    contenitore.appendChild(crea("p", "vuoto", "Scrivi qui sopra quanto vuoi investire."));
    return;
  }
  if (destinazioni.length === 0) {
    contenitore.appendChild(crea("p", "vuoto", "Aggiungi un acquisto in programma (o un titolo nel Portafoglio): le ripartizioni dividono l'importo tra questi."));
    return;
  }
  for (const [chiave, nome, spiegazione] of RIPARTIZIONI) {
    contenitore.appendChild(schedaRipartizione(chiave, nome, spiegazione, importo, destinazioniRipartizione(chiave, destinazioni)));
  }
}

// Il menu per scegliere l'occasione (ripartizione "Equilibrata + un'occasione")
function menuOccasione() {
  const etichetta = crea("label", "scelta-occasione", "Occasione ");
  const menu = document.createElement("select");
  for (const ticker of elencoOccasioniInvestire()) {
    const s = analisi.titoli[ticker];
    const opzione = document.createElement("option");
    opzione.value = ticker;
    opzione.textContent = `${nomeCorto(ticker)} · ${s.cacciatore.rispettati}/4 segnali`;
    menu.appendChild(opzione);
  }
  menu.value = occasioneScelta();
  menu.onchange = () => {
    strumenti.occasione = menu.value;
    delete strumenti.ripartizioni.occasione;   // altra azienda: si riparte dall'esempio
    salvaStrumenti();
    disegnaRipartizioni();
  };
  etichetta.appendChild(menu);
  return etichetta;
}

function schedaRipartizione(chiave, nome, spiegazione, importo, destinazioni) {
  const scheda = crea("div", "ripartizione");
  scheda.appendChild(crea("h3", "", nome));
  scheda.appendChild(crea("p", "tenue", spiegazione));
  if (chiave === "occasione" && occasioneScelta()) scheda.appendChild(menuOccasione());
  const { importi, aMano } = importiRipartizione(chiave, importo, destinazioni);
  if (!importi) {
    scheda.appendChild(crea("p", "vuoto", chiave === "prudente"
      ? "Non hai ETF né ETF in programma: aggiungine uno agli acquisti in programma per vedere questa ripartizione."
      : chiave === "occasione"
        ? (analisi.aggiornato ? "Oggi il cacciatore non ha occasioni con almeno 3 segnali su 4." : "Le occasioni arriveranno con il prossimo giro degli agenti.")
        : "Non hai azioni né azioni in programma: aggiungine una agli acquisti in programma per vedere questa ripartizione."));
    return scheda;
  }
  const c = composizioneDopo(destinazioni, importi);
  const tabella = crea("table", "tabella tabella-ripartizione");
  const corpo = intestaTabella(tabella, [["Dove", ""], ["Importo", "destra"], ["Peso", "destra"]]);
  for (const r of c.righe) {
    const riga = corpo.insertRow();
    const nomeCella = crea("td", "nome-cella", r.nome);
    if (r.inProgramma) nomeCella.appendChild(crea("small", "tenue", r.valore > 0 ? " · in programma" : " · nuovo"));
    else if (r.occasione) nomeCella.appendChild(crea("small", "tenue", " · occasione"));
    const cellaImporto = crea("td", "destra");
    const campo = document.createElement("input");
    campo.type = "text";
    campo.inputMode = "decimal";
    campo.className = "campo-importo-riga";
    campo.value = r.aggiunta ? String(r.aggiunta).replace(".", ",") : "";
    campo.placeholder = "0";
    campo.setAttribute("aria-label", `Importo per ${r.nome} (${nome})`);
    campo.onchange = () => cambiaImportoRipartizione(chiave, destinazioni, importi, r.chiave, campo.value);
    cellaImporto.appendChild(campo);
    const peso = crea("td", "numero destra tenue", `${percUno(r.pesoPrima)} → `);
    peso.appendChild(crea("b", "", percUno(r.pesoDopo)));
    riga.append(nomeCella, cellaImporto, peso);
  }
  const scorri = crea("div", "scorri");
  scorri.appendChild(tabella);
  scheda.appendChild(scorri);

  // Il totale: deve tornare con l'importo che vuoi investire
  const differenza = Math.round((importo - c.aggiunto) * 100) / 100;
  const totale = crea("p", "nota-barra", `Totale ${euro(c.aggiunto)}`);
  if (differenza > 0) totale.appendChild(crea("b", "negativo", ` · mancano ${euro(differenza)}`));
  if (differenza < 0) totale.appendChild(crea("b", "negativo", ` · ${euro(-differenza)} in più dell'importo`));
  totale.appendChild(document.createTextNode(` · ${c.ordini} ${c.ordini === 1 ? "ordine" : "ordini"}, circa ${euro(c.ordini * COMMISSIONE_ORDINE)} di commissioni (0 € con un piano di accumulo)`));
  scheda.appendChild(totale);

  if (c.quotaDopo !== null) {
    scheda.appendChild(barraEtfAzioni(c.quotaDopo));
    scheda.appendChild(crea("p", "nota-barra", `Dopo: ${testoEtfAzioni(c.quotaDopo)}` + (c.quotaPrima !== null ? ` (oggi ${testoEtfAzioni(c.quotaPrima)})` : "")));
  }
  if (aMano) {
    const ripristina = crea("button", "link", "Torna all'esempio");
    ripristina.type = "button";
    ripristina.onclick = () => {
      delete strumenti.ripartizioni[chiave];
      salvaStrumenti();
      disegnaRipartizioni();
    };
    scheda.appendChild(ripristina);
  }
  return scheda;
}

// Hai cambiato a mano un importo: da qui in poi questa ripartizione usa i tuoi numeri
function cambiaImportoRipartizione(chiave, destinazioni, importi, dove, testo) {
  const numero = testo.trim() ? leggiNumero(testo) : 0;
  if (!Number.isFinite(numero) || numero < 0) {
    alert("Scrivi un importo valido (es. 100 oppure 99,50), oppure lascia vuoto per zero.");
    disegnaRipartizioni();
    return;
  }
  const nuovi = { ...importi, [dove]: Math.round(numero * 100) / 100 };
  strumenti.ripartizioni[chiave] = Object.fromEntries(destinazioni.map((d) => [d.chiave, nuovi[d.chiave] || 0]));
  salvaStrumenti();
  disegnaRipartizioni();
}

// Il testo da incollare in una chat con Claude: situazione e ripartizioni (contiene i TUOI importi)
function testoInvestire() {
  const righe = [];
  const titolo = (testo) => righe.push("", "=== " + testo.toUpperCase() + " ===");
  const importo = strumenti.importo;
  righe.push(`HO DEI SOLDI DA INVESTIRE – ${new Date().toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" })}`);
  righe.push(`Importo: ${importo ? euro(importo) : "non ancora scritto"}`);
  righe.push("Ti chiedo di aiutarmi a ragionare su come dividere questo importo. Non voglio un ordine \"compra\": voglio pro, contro, rischi che non vedo e domande da farmi. La decisione finale resta mia.");

  titolo("La mia strategia");
  for (const riga of STRATEGIA) righe.push("- " + riga);

  titolo("Composizione di oggi");
  const voci = valoriPortafoglio().sort((a, b) => b.valore - a.valore);
  const totale = voci.reduce((s, v) => s + v.valore, 0);
  if (voci.length === 0) righe.push("Nessun titolo nel portafoglio.");
  else {
    righe.push(`Totale ${euro(totale)} · ${testoEtfAzioni(quotaEtf(voci))}`);
    for (const v of voci) righe.push(`- ${v.nome} (${v.ticker}, ${v.tipo}): ${euro(v.valore)}, ${percUno(v.valore / totale)}${v.senzaPrezzo ? " (prezzo mancante: è l'investito)" : ""}`);
  }

  titolo("Acquisti in programma");
  if (strumenti.programma.length === 0) righe.push("Nessuno.");
  for (const v of strumenti.programma) righe.push(`- ${v.nome} (${v.tipo}${v.ticker ? ", " + v.ticker : ""})${v.importo ? `: previsti ${euro(v.importo)}` : ""}`);

  titolo("Occasioni del cacciatore (selezione da studiare, non consigli)");
  const elenco = occasioni(3).slice(0, 5);
  if (elenco.length === 0) righe.push("Nessuna azienda ha oggi almeno 3 segnali su 4.");
  for (const ticker of elenco) {
    const s = analisi.titoli[ticker];
    righe.push(`- ${s.nome} (${ticker}, ${s.area || "?"}): ${s.cacciatore.rispettati} segnali su 4, ${s.cacciatore.punteggio} punti. ${s.cacciatore.motivo}`);
  }

  titolo("Quattro ripartizioni possibili (esempi calcolati dalla composizione di oggi)");
  const destinazioni = destinazioniInvestire();
  if (!importo || destinazioni.length === 0) righe.push("Nessuna: manca l'importo o non ci sono titoli e acquisti in programma.");
  else {
    for (const [chiave, nome, spiegazione] of RIPARTIZIONI) {
      const dove = destinazioniRipartizione(chiave, destinazioni);
      const { importi, aMano } = importiRipartizione(chiave, importo, dove);
      righe.push("", `--- ${nome}${aMano ? " (importi cambiati da me)" : ""} ---`, spiegazione);
      if (!importi) { righe.push("Non disponibile (mancano titoli di questo tipo o occasioni)."); continue; }
      const c = composizioneDopo(dove, importi);
      for (const r of c.righe.filter((x) => x.aggiunta > 0)) righe.push(`- ${r.nome}: ${euro(r.aggiunta)} (peso ${percUno(r.pesoPrima)} → ${percUno(r.pesoDopo)})`);
      if (c.quotaDopo !== null) righe.push(`Dopo: ${testoEtfAzioni(c.quotaDopo)}${c.quotaPrima !== null ? ` (oggi ${testoEtfAzioni(c.quotaPrima)})` : ""}. ${c.ordini} ordini.`);
    }
  }

  titolo("Note");
  righe.push("Le ripartizioni sono esempi meccanici, non consigli: partono dalla mia composizione di oggi (tranne \"Più sulle azioni\", 30% ETF e 70% azioni, e la quota del 20% all'occasione).");
  righe.push("Prezzi: Xetra (Yahoo Finance). Occasioni: regole meccaniche del cacciatore su dati pubblici (Finnhub, Yahoo).");
  return righe.join("\n");
}

// Collega i pulsanti della pagina Strumenti (lo chiama app.js all'avvio)
function collegaStrumenti() {
  $("importo-investire").addEventListener("input", () => {
    const nuovo = leggiImportoInvestire();
    if (nuovo === strumenti.importo) return;
    strumenti.importo = nuovo;
    strumenti.ripartizioni = {};   // importo nuovo: si riparte dagli esempi
    salvaStrumenti();
    disegnaRipartizioni();
  });
  $("modulo-programma").addEventListener("submit", aggiungiProgramma);
  // Se scrivi il nome di un titolo che conosciamo, il tipo si sceglie da solo
  $("programma-nome").addEventListener("change", () => {
    const conosciuto = suggerimentiProgramma().find((v) => v.nome.toLowerCase() === $("programma-nome").value.trim().toLowerCase());
    if (conosciuto) $("programma-tipo").value = conosciuto.tipo;
  });
  $("copia-investire").onclick = () => copiaTestoStrumento(testoInvestire(), "esito-copia-investire", "testo-investire");
  collegaSimulazioni();   // agenti/simulazioni.js
}
