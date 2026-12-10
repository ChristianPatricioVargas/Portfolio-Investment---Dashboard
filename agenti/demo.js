// agenti/demo.js = la pagina "DEMO": un conto con SOLDI FINTI e PREZZI VERI (in inglese "paper trading").
// Puoi comprare e vendere azioni, ETF (e, dal punto 2, criptovalute) per provare un'operazione
// prima di farla con soldi veri, e vedere nel tempo come sarebbe andata.
//
// È una SIMULAZIONE: nessun ordine parte davvero, e non è consulenza finanziaria.
// Il conto demo è SEPARATO dai tuoi dati veri: non tocca acquisti, tesi, disciplina né il totale del portafoglio,
// e non si confronta con il portafoglio vero (sono prove, non c'entrano). L'unico metro di paragone è VWCE:
// "e se gli stessi soldi, negli stessi giorni, li avessi messi nell'indice mondiale?".
// La pagina ha la stessa forma della pagina Portafoglio (valore in alto, grafico, schede) e la cornice rossa "DEMO".
// Toccando una posizione si apre la pagina del titolo in versione demo (#demo-titolo=...), con i soli pallini demo.
// Resta solo nel browser di questo dispositivo (chiave "demo-v1") ed è incluso nel backup.
//
// Le regole del conto, semplici e uguali per tutto:
//   - capitale di partenza: 10.000 € finti (puoi sceglierne un altro quando ricominci);
//   - ogni ordine costa 1 € di commissione, come su Trade Republic;
//   - il prezzo è l'ultimo che la dashboard conosce (Xetra per i tuoi titoli, la Borsa principale per la watchlist,
//     convertito in euro con il cambio del giorno); a Borsa chiusa è quello dell'ultima chiusura;
//   - le vendite usano il costo medio, come nel portafoglio vero.

const CHIAVE_DEMO = "demo-v1";
const CAPITALE_DEMO = 10000;
const COMMISSIONE_DEMO = 1;
const MAX_OPERAZIONI_DEMO = 500;   // oltre, le operazioni più vecchie si dimenticano (il conto resta giusto)

// demo = {
//   scelto: "conto",                          quale parte della pagina stai guardando
//   conto: null | {
//     inizio: "2026-12-03", capitale: 10000, cassa: 8760.5,
//     posizioni: { "titolo:SAP.DE": { nome, tipo, quantita, costo } },     costo = quanto sono costate le quote che hai
//     operazioni: [{ id, quando, chiave, nome, tipo, verso: "compra"|"vendi", quantita, prezzo, commissione, motivo, risultato }],
//     storia: [["2026-12-03", 10000], ...]    il valore del conto, un punto per ogni giorno in cui apri la pagina
//     lavori: [...]                            le tue strategie al lavoro con una parte dei soldi (agenti/strategie.js)
//   },
//   passati: [{ dal, al, capitale, finale }]  i conti demo che hai chiuso con "Ricomincia"
//   disegni: { "SAP.DE": [...] }              le linee disegnate sui grafici della pagina DEMO dei titoli
//                                             (separate da quelle della pagina vera: vedi agenti/grafico.js)
// }
// conto.tagliate = true se le operazioni più vecchie sono state dimenticate (oltre MAX_OPERAZIONI_DEMO)
let demo = { scelto: "conto", conto: null, passati: [], disegni: {} };

const numeroDemo = (n) => (typeof n === "number" && Number.isFinite(n) ? n : 0);
const giornoDemoValido = (g) => typeof g === "string" && /^\d{4}-\d{2}-\d{2}$/.test(g);

// Controlla i dati (letti dal browser o da un backup): tiene solo quelli sensati
function pulisciDemo(dati) {
  const d = dati && typeof dati === "object" ? dati : {};
  const pulito = { scelto: typeof d.scelto === "string" ? d.scelto : "conto", conto: null, passati: [],
                   disegni: pulisciDisegni(d.disegni) };
  pulito.passati = (Array.isArray(d.passati) ? d.passati : [])
    .filter((p) => p && giornoDemoValido(p.dal) && giornoDemoValido(p.al))
    .slice(-50)
    .map((p) => ({ dal: p.dal, al: p.al, capitale: numeroDemo(p.capitale), finale: numeroDemo(p.finale) }));
  const c = d.conto;
  if (c && typeof c === "object" && giornoDemoValido(c.inizio) && numeroDemo(c.capitale) > 0) {
    const posizioni = {};
    for (const [chiave, p] of Object.entries(c.posizioni && typeof c.posizioni === "object" ? c.posizioni : {})) {
      if (!p || !(numeroDemo(p.quantita) > 0)) continue;
      posizioni[chiave] = { nome: String(p.nome || chiave).slice(0, 80), tipo: String(p.tipo || ""), quantita: p.quantita,
                            costo: Math.max(numeroDemo(p.costo), 0) };
    }
    const operazioni = (Array.isArray(c.operazioni) ? c.operazioni : [])
      .filter((o) => o && typeof o.chiave === "string" && (o.verso === "compra" || o.verso === "vendi") && numeroDemo(o.quantita) > 0)
      .slice(-MAX_OPERAZIONI_DEMO)
      .map((o) => ({
        id: String(o.id || ""), quando: String(o.quando || ""), chiave: o.chiave, nome: String(o.nome || o.chiave).slice(0, 80),
        tipo: String(o.tipo || ""), verso: o.verso, quantita: o.quantita, prezzo: numeroDemo(o.prezzo),
        commissione: numeroDemo(o.commissione), motivo: String(o.motivo || "").slice(0, 200),
        risultato: typeof o.risultato === "number" && Number.isFinite(o.risultato) ? o.risultato : null,
        ...(typeof o.lavoro === "string" && o.lavoro ? { lavoro: o.lavoro.slice(0, 20) } : {}),    // fatta da una strategia
      }));
    const storia = (Array.isArray(c.storia) ? c.storia : [])
      .filter((p) => Array.isArray(p) && giornoDemoValido(p[0]) && Number.isFinite(p[1]))
      .slice(-2000);
    pulito.conto = { inizio: c.inizio, capitale: c.capitale, cassa: numeroDemo(c.cassa), posizioni, operazioni, storia,
                     lavori: pulisciLavori(c.lavori),          // le strategie al lavoro (agenti/strategie.js)
                     tagliate: c.tagliate === true || (Array.isArray(c.operazioni) && c.operazioni.length > MAX_OPERAZIONI_DEMO) };
  }
  return pulito;
}

function caricaDemo() {
  try {
    return pulisciDemo(JSON.parse(memoria.leggi(CHIAVE_DEMO) || "{}"));
  } catch (errore) {
    return pulisciDemo({});
  }
}

function salvaDemo() {
  try { memoria.scrivi(CHIAVE_DEMO, JSON.stringify(demo)); } catch (errore) { /* pazienza */ }
}

// ---------- Che cosa si può comprare, e a che prezzo (in euro) ----------

// Da una valuta all'euro, con i cambi di data/mercato.json ("cambi": quante unità vale 1 euro).
// Le sterline di Londra arrivano in "pence" (GBp): 100 pence = 1 sterlina.
function inEuro(prezzo, valuta) {
  if (!(prezzo > 0)) return null;
  if (!valuta || valuta === "EUR") return prezzo;
  const cambi = (datiMercato && datiMercato.cambi) || {};
  if (valuta === "GBp" || valuta === "GBX") return cambi.GBP ? prezzo / 100 / cambi.GBP : null;
  return cambi[valuta] ? prezzo / cambi[valuta] : null;
}

// Tutti gli strumenti del conto demo: { chiave, nome, tipo, gruppo, prezzo (€), quando, nota }
// prezzo null = oggi non si può comprare (manca il prezzo o il cambio)
function strumentiDemo() {
  const lista = [];
  // 1. I titoli del tuo elenco (ETF e azioni): prezzi di Xetra, in euro, ogni 30 minuti
  for (const t of titoli) {
    const p = prezzi[t.ticker];
    lista.push({ chiave: "titolo:" + t.ticker, ticker: t.ticker, nome: nomeCorto(t.ticker), tipo: t.tipo === "ETF" ? "ETF" : "Azione",
                 gruppo: "I miei titoli", prezzo: p ? p.prezzo : null, quando: p ? p.orario || controllatiIl : null, nota: "" });
  }
  // 2. Le aziende della watchlist (senza quelle che hai tolto): il prezzo più recente tra la mappa del mercato
  //    (ogni 30 minuti) e l'analisi degli agenti (due volte al giorno), portato in euro
  const giaDentro = new Set(lista.map((s) => s.ticker));
  for (const [ticker, a] of Object.entries(analisi.titoli || {})) {
    if (a.gruppo !== "watchlist" || giaDentro.has(ticker) || nascosto(ticker)) continue;
    const tecnica = a.tecnica || {};
    const dallaMappa = mappa && mappa.titoli ? mappa.titoli[ticker] : null;
    let prezzo = tecnica.prezzo, giorno = tecnica.data;
    if (dallaMappa && dallaMappa.prezzo > 0 && (!giorno || (dallaMappa.giorno || "") >= giorno)) {
      prezzo = dallaMappa.prezzo;
      giorno = dallaMappa.giorno;
    }
    const valuta = tecnica.valuta || "EUR";
    const euroPrezzo = inEuro(prezzo, valuta);
    lista.push({ chiave: "titolo:" + ticker, ticker, nome: a.nome || ticker, tipo: a.tipo === "ETF" ? "ETF" : "Azione",
                 gruppo: "Watchlist", prezzo: euroPrezzo, quando: giorno || null,
                 nota: valuta === "EUR" ? "" : euroPrezzo ? `in ${valuta === "GBp" ? "GBP" : valuta}, convertito in euro` : `manca il cambio ${valuta}` });
  }
  // 3. Le criptovalute (punto 2 del blocco: agenti/cripto.js)
  if (typeof strumentiCripto === "function") lista.push(...strumentiCripto());
  return lista;
}

function trovaStrumentoDemo(chiave) {
  return strumentiDemo().find((s) => s.chiave === chiave) || null;
}

// ---------- I conti del conto demo ----------

// Valore di oggi di ogni posizione. Se oggi manca il prezzo, usiamo quanto è costata (e lo diciamo)
function valutaContoDemo() {
  const conto = demo.conto;
  const strumenti = new Map(strumentiDemo().map((s) => [s.chiave, s]));
  let investito = 0, senzaPrezzo = 0;
  const righe = Object.entries(conto.posizioni).map(([chiave, p]) => {
    const s = strumenti.get(chiave);
    const prezzo = s && s.prezzo > 0 ? s.prezzo : null;
    const valore = prezzo ? p.quantita * prezzo : p.costo;
    if (!prezzo) senzaPrezzo++;
    investito += valore;
    return { chiave, ...p, prezzo, valore, risultato: valore - p.costo, strumento: s };
  });
  righe.sort((a, b) => b.valore - a.valore);
  // I soldi dati alle strategie al lavoro (le loro quote e la loro liquidità) fanno parte del conto
  const lavori = lavoriAttivi().reduce((somma, l) => somma + valoreLavoro(l), 0);
  const lavoriInvestiti = lavoriAttivi().reduce((somma, l) => somma + (valoreLavoro(l) - l.stato.cassa), 0);
  const valore = conto.cassa + investito + lavori;
  return { righe, investito, lavori, lavoriInvestiti, valore, senzaPrezzo, risultato: valore - conto.capitale, rendimento: valore / conto.capitale - 1 };
}

// "Dove sono i soldi": una barra divisa in tre colori e i tre numeri sotto, con la parte di ognuno sul totale.
//   liquidità = soldi fermi, pronti per comprare;
//   investiti da te = il valore di oggi delle posizioni che hai comprato tu;
//   strategie: investiti = le quote che le strategie al lavoro hanno comprato, al valore di oggi (soldi che rischiano);
//   strategie: in attesa = i soldi fermi delle strategie, riservati a loro finché la regola non dice di entrare.
function disegnaSoldiDemo(v) {
  const lavoriDentro = lavoriAttivi().filter((l) => l.stato.quote > 0).length;
  const parti = [
    ["Liquidità", demo.conto.cassa, "liquidi", "pronti per comprare"],
    ["Investiti da te", v.investito, "investiti", `${v.righe.length} ${v.righe.length === 1 ? "posizione" : "posizioni"}, al valore di oggi`],
    ["Strategie: investiti", v.lavoriInvestiti, "strategie", `${lavoriDentro} dentro un titolo o una cripto, al valore di oggi`],
    ["Strategie: in attesa", v.lavori - v.lavoriInvestiti, "attesa", `${lavoriAttivi().length - lavoriDentro} fuori, pronte a entrare`],
  ];
  const barra = $("barra-soldi-demo"), griglia = $("numeri-soldi-demo");
  barra.innerHTML = "";
  griglia.innerHTML = "";
  for (const [nome, soldi, classe, nota] of parti) {
    const parte = v.valore > 0 ? soldi / v.valore : 0;
    if (parte > 0.001) {
      const pezzo = crea("span", "pezzo-" + classe);
      pezzo.style.width = (parte * 100).toFixed(2) + "%";
      barra.appendChild(pezzo);
    }
    aggiungiDato(griglia, nome, `${euro(soldi)} · ${percUno(parte)}`, "", nota);
    griglia.lastElementChild.classList.add("soldi-" + classe);
  }
}

// Annota il valore di oggi nella storia del conto (un punto al giorno: quello di oggi si aggiorna)
function annotaValoreDemo(valore) {
  const conto = demo.conto;
  if (!conto || !Number.isFinite(valore)) return;
  const oggi = oggiISO();
  const ultimo = conto.storia[conto.storia.length - 1];
  const tondo = Math.round(valore * 100) / 100;
  if (ultimo && ultimo[0] === oggi) ultimo[1] = tondo;
  else conto.storia.push([oggi, tondo]);
  salvaDemo();
}

function apriContoDemo(capitale) {
  demo.conto = { inizio: oggiISO(), capitale, cassa: capitale, posizioni: {}, operazioni: [], storia: [[oggiISO(), capitale]], lavori: [] };
  salvaDemo();
}

// Le criptovalute costano anche lo "spread" (la differenza tra prezzo d'acquisto e di vendita, circa l'1% su Trade
// Republic): si conta come una spesa in più, nella commissione dell'operazione. Azioni ed ETF: solo 1 €.
const spreadDemo = (strumento) => (strumento.tipo === "Cripto" ? SPREAD_CRIPTO : 0);

// Compra: spendi "importo" euro (commissione esclusa) al prezzo di adesso
function compraDemo(strumento, importo, motivo) {
  const conto = demo.conto;
  const spread = importo * spreadDemo(strumento);
  const quantita = (importo - spread) / strumento.prezzo;
  conto.cassa -= importo + COMMISSIONE_DEMO;
  const p = conto.posizioni[strumento.chiave] || { nome: strumento.nome, tipo: strumento.tipo, quantita: 0, costo: 0 };
  p.quantita += quantita;
  p.costo += importo + COMMISSIONE_DEMO;      // come nel portafoglio vero: la commissione entra nel costo
  p.nome = strumento.nome;
  conto.posizioni[strumento.chiave] = p;
  registraOperazioneDemo(strumento, "compra", quantita, motivo, null, spread);
}

// Vendi "quantita" quote: incassi quantità × prezzo − commissione; il costo esce in proporzione (costo medio)
function vendiDemo(strumento, quantita, motivo) {
  const conto = demo.conto;
  const p = conto.posizioni[strumento.chiave];
  const parte = Math.min(quantita / p.quantita, 1);
  const costoVenduto = p.costo * parte;
  const spread = quantita * strumento.prezzo * spreadDemo(strumento);
  const incassato = quantita * strumento.prezzo - spread - COMMISSIONE_DEMO;
  conto.cassa += incassato;
  p.quantita -= quantita;
  p.costo -= costoVenduto;
  if (parte >= 0.999999 || p.quantita <= 1e-9) delete conto.posizioni[strumento.chiave];
  registraOperazioneDemo(strumento, "vendi", quantita, motivo, incassato - costoVenduto, spread);
}

function registraOperazioneDemo(strumento, verso, quantita, motivo, risultato, spread = 0) {
  const conto = demo.conto;
  conto.operazioni.push({
    id: Date.now().toString(36), quando: new Date().toISOString(), chiave: strumento.chiave, nome: strumento.nome,
    tipo: strumento.tipo, verso, quantita, prezzo: strumento.prezzo, commissione: COMMISSIONE_DEMO + spread,
    motivo: (motivo || "").trim().slice(0, 200), risultato,
  });
  if (conto.operazioni.length > MAX_OPERAZIONI_DEMO) {
    conto.operazioni.splice(0, conto.operazioni.length - MAX_OPERAZIONI_DEMO);
    conto.tagliate = true;     // il confronto con VWCE non si può più rifare: lo diciamo nella pagina
  }
  annotaValoreDemo(valutaContoDemo().valore);
}

// ---------- La pagina ----------

// [chiave, nome sul pulsante, funzione che disegna]. Le parti delle criptovalute si aggiungono in agenti/cripto.js
const PARTI_DEMO = [
  ["conto", "Il mio conto demo", () => disegnaContoDemo()],
];

let versoOrdineDemo = "compra";   // il modulo dell'ordine: "compra" o "vendi"

async function disegnaDemo() {
  // La watchlist prende i prezzi più freschi dalla mappa del mercato, e i cambi da data/mercato.json
  const attese = [caricaDatiMercato(), caricaMappa()];
  if (typeof caricaCripto === "function") attese.push(caricaCripto());
  await Promise.all(attese);
  if (demo.conto) await aggiornaLavori();       // le strategie al lavoro recuperano i giorni passati (agenti/strategie.js)
  if (vistaAperta !== "demo") return;
  if (!PARTI_DEMO.some(([chiave]) => chiave === demo.scelto)) demo.scelto = PARTI_DEMO[0][0];
  const pillole = $("pillole-demo");
  pillole.innerHTML = "";
  for (const [chiave, nome] of PARTI_DEMO) {
    const pulsante = crea("button", chiave === demo.scelto ? "attivo" : "", nome);
    pulsante.type = "button";
    pulsante.setAttribute("aria-pressed", String(chiave === demo.scelto));
    pulsante.onclick = () => { demo.scelto = chiave; salvaDemo(); disegnaDemo(); };
    pillole.appendChild(pulsante);
  }
  pillole.hidden = PARTI_DEMO.length < 2;
  document.querySelectorAll("#vista-demo .parte-demo").forEach((s) => (s.hidden = s.dataset.parte !== demo.scelto));
  PARTI_DEMO.find(([chiave]) => chiave === demo.scelto)[2]();
}

function disegnaContoDemo() {
  const conto = demo.conto;
  $("demo-inizia").hidden = Boolean(conto);
  $("demo-aperto").hidden = !conto;
  disegnaContiPassati();
  if (!conto) return;

  const v = valutaContoDemo();
  if (!v.senzaPrezzo) annotaValoreDemo(v.valore);    // un punto al giorno nella storia (solo con tutti i prezzi)

  // In alto, come nella pagina Portafoglio: valore, risultato, da quanto e con quanto sei partito
  $("demo-valore").textContent = euro(v.valore);
  const chip = $("demo-risultato");
  chip.textContent = (v.risultato >= 0 ? "▲ " : "▼ ") + euro(v.risultato, true) + " · " + percentuale(v.rendimento);
  chip.className = "chip " + classeColore(v.risultato);
  $("demo-sotto").textContent = `Partito con ${euro(conto.capitale)} il ${dataBreve(conto.inizio)}`;
  disegnaSoldiDemo(v);
  $("demo-nota-prezzi").textContent = v.senzaPrezzo
    ? `Per ${v.senzaPrezzo === 1 ? "un titolo" : v.senzaPrezzo + " titoli"} oggi manca il prezzo: vale quanto è costato.` : "";

  disegnaSchedeDemo(v);
  disegnaLavoriDemo();                             // agenti/strategie.js
  disegnaRendimentoDemo();
  disegnaConfrontoDemo(v);
  disegnaOperazioniDemo();
  // Se sei arrivato dalla pagina demo di un titolo ("Compra ancora" o "Vendi"), il modulo è già pronto
  if (ordineInSospesoDemo) {
    const chiave = ordineInSospesoDemo;
    ordineInSospesoDemo = null;
    disegnaOrdineDemo(chiave);
    $("demo-ordine").scrollIntoView({ behavior: "smooth", block: "start" });
    $("demo-quanto").focus({ preventScroll: true });
  } else disegnaOrdineDemo();
}

// Le schede delle posizioni finte: le stesse della pagina Portafoglio (creaScheda, in app.js)
function disegnaSchedeDemo(v) {
  const area = $("demo-schede");
  area.innerHTML = "";
  $("demo-vuoto").hidden = v.righe.length > 0;
  for (const r of v.righe) {
    const ticker = r.chiave.startsWith("titolo:") ? r.chiave.slice(7) : null;
    let sigla, colori;
    if (ticker) {
      const info = infoTitolo(ticker);
      sigla = ticker.split(".")[0].slice(0, 6);
      colori = info.colori;
    } else {
      // Una criptovaluta: "Bitcoin (BTC)" → "BTC"
      const trovata = r.nome.match(/\(([^)]+)\)$/);
      sigla = (trovata ? trovata[1] : r.nome).slice(0, 6);
      colori = COLORI_SIGLA[[...sigla].reduce((somma, c) => somma + c.charCodeAt(0), 0) % COLORI_SIGLA.length];
    }
    // La pagina da aprire: quella del titolo, o la scheda della criptovaluta ("cripto:bitcoin" → "BTC-EUR")
    const pagina = ticker || (r.chiave.startsWith("cripto:") ? siglaDaIdCripto(r.chiave.slice(7)) : null);
    const riga2 = r.tipo + (r.prezzo ? " · ora " + euro(r.prezzo) : " · prezzo di oggi mancante");
    area.appendChild(creaScheda({
      sigla, colori, nome: r.nome.replace(/ \([^)]+\)$/, ""), tipo: r.tipo,
      riga1: `${quantitaDemo(r.quantita)} ${r.tipo === "Cripto" ? "" : "quote "}· prezzo medio ${euro(r.costo / r.quantita)}`,
      riga2, valore: euro(r.valore), chip: r.costo > 0 ? percentuale(r.risultato / r.costo) : "",
      classeChip: classeColore(r.risultato),
      // Si apre la pagina del titolo (o la scheda della criptovaluta) in versione demo
      tocco: pagina ? () => { arrivatoDaDentro = true; location.hash = "demo-titolo=" + encodeURIComponent(pagina); } : null,
    }));
  }
}

// 0.001234 → "0,001234"; 12.5 → "12,5": quante quote, senza zeri inutili
function quantitaDemo(n) {
  if (privacy) return NASCOSTO;   // modalità privacy (app.js)
  const cifre = n >= 100 ? 2 : n >= 1 ? 4 : 6;
  return n.toLocaleString("it-IT", { maximumFractionDigits: cifre });
}

// ---------- Il modulo dell'ordine (compra o vendi) ----------

function disegnaOrdineDemo(sceltaVendita = null) {
  const conto = demo.conto;
  document.querySelectorAll("#verso-demo button").forEach((b) => {
    b.classList.toggle("attivo", b.dataset.verso === versoOrdineDemo);
    b.setAttribute("aria-pressed", String(b.dataset.verso === versoOrdineDemo));
  });
  const scelta = $("demo-strumento");
  const prima = sceltaVendita || scelta.value;
  scelta.innerHTML = "";
  if (versoOrdineDemo === "compra") {
    // I gruppi del menu: i miei titoli, la watchlist, le criptovalute
    const gruppi = new Map();
    for (const s of strumentiDemo()) {
      if (!gruppi.has(s.gruppo)) gruppi.set(s.gruppo, []);
      gruppi.get(s.gruppo).push(s);
    }
    for (const [gruppo, lista] of gruppi) {
      const insieme = document.createElement("optgroup");
      insieme.label = gruppo;
      for (const s of lista.sort((a, b) => a.nome.localeCompare(b.nome, "it"))) {
        const opzione = new Option(s.prezzo ? `${s.nome} · ${euro(s.prezzo)}` : `${s.nome} (prezzo non disponibile)`, s.chiave);
        opzione.disabled = !s.prezzo;
        insieme.appendChild(opzione);
      }
      scelta.appendChild(insieme);
    }
    $("etichetta-quanto-demo").textContent = "Quanto investire (€, commissione esclusa)";
    $("demo-quanto").placeholder = "es. 500";
  } else {
    for (const [chiave, p] of Object.entries(conto.posizioni)) scelta.appendChild(new Option(p.nome, chiave));
    if (!scelta.options.length) scelta.appendChild(new Option("Non hai niente da vendere", ""));
    $("etichetta-quanto-demo").textContent = "Quante quote vendere";
    $("demo-quanto").placeholder = "tutte";
  }
  if ([...scelta.options].some((o) => o.value === prima && !o.disabled)) scelta.value = prima;
  if (sceltaVendita) $("demo-quanto").value = "";
  aggiornaAnteprimaDemo();
}

// Legge il modulo e dice cosa succederebbe, o cosa non va. Restituisce l'ordine pronto (o null)
function leggiOrdineDemo() {
  const conto = demo.conto;
  const strumento = trovaStrumentoDemo($("demo-strumento").value);
  const testo = $("demo-quanto").value.trim();
  if (!strumento) return { errore: versoOrdineDemo === "vendi" && !Object.keys(conto.posizioni).length ? "Non hai posizioni da vendere." : "Scegli uno strumento." };
  if (!(strumento.prezzo > 0)) return { errore: "Oggi manca il prezzo di questo strumento: riprova dopo il prossimo aggiornamento." };
  if (versoOrdineDemo === "compra") {
    const importo = leggiNumero(testo);
    if (!testo) return { strumento, vuoto: true };
    if (!(importo > 0)) return { errore: "Scrivi un importo in euro, es. 500." };
    if (importo + COMMISSIONE_DEMO > conto.cassa + 1e-9) {
      return { errore: `Non bastano i soldi finti: hai ${euro(conto.cassa)} di liquidità (1 € va alla commissione).` };
    }
    return { strumento, importo, quantita: importo * (1 - spreadDemo(strumento)) / strumento.prezzo };
  }
  const posizione = conto.posizioni[strumento.chiave];
  if (!posizione) return { errore: "Non hai questo strumento nel conto demo." };
  const quantita = testo ? leggiNumero(testo) : posizione.quantita;
  if (!(quantita > 0)) return { errore: "Scrivi quante quote vendere, oppure lascia vuoto per venderle tutte." };
  if (quantita > posizione.quantita * 1.000001) return { errore: `Ne hai solo ${quantitaDemo(posizione.quantita)}.` };
  const incasso = Math.min(quantita, posizione.quantita) * strumento.prezzo * (1 - spreadDemo(strumento)) - COMMISSIONE_DEMO;
  if (incasso <= 0) return { errore: "La vendita non coprirebbe nemmeno la commissione di 1 €." };
  return { strumento, quantita: Math.min(quantita, posizione.quantita), posizione, incasso };
}

function aggiornaAnteprimaDemo() {
  const anteprima = $("demo-anteprima");
  const o = leggiOrdineDemo();
  anteprima.className = "anteprima-demo";
  $("demo-conferma").disabled = Boolean(o.errore || o.vuoto);
  $("demo-conferma").textContent = versoOrdineDemo === "compra" ? "Compra (finto)" : "Vendi (finto)";
  if (o.errore) {
    anteprima.textContent = o.errore;
    anteprima.classList.add("attenzione");
    return;
  }
  const s = o.strumento;
  const quando = s.quando ? ` (prezzo ${s.quando.includes("T") ? "delle " + new Date(s.quando).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }) + " del " + dataBreve(s.quando.slice(0, 10)) : "di chiusura del " + dataBreve(s.quando)})` : "";
  const nota = s.nota ? `, ${s.nota}` : "";
  if (o.vuoto) {
    anteprima.textContent = `${s.nome}: ${euro(s.prezzo)}${quando}${nota}.`;
    return;
  }
  if (versoOrdineDemo === "compra") {
    anteprima.textContent = `Compreresti ${quantitaDemo(o.quantita)} ${s.tipo === "Cripto" ? s.nome : "quote"} a ${euro(s.prezzo)}${quando}${nota}, ` +
      `più 1 € di commissione${spreadDemo(s) ? " (e l'1% di spread, già tolto dalle quote)" : ""}. Resterebbero ${euro(demo.conto.cassa - o.importo - COMMISSIONE_DEMO)} di liquidità.`;
  } else {
    const costo = o.posizione.costo * Math.min(o.quantita / o.posizione.quantita, 1);
    const risultato = o.incasso - costo;
    anteprima.textContent = `Venderesti ${quantitaDemo(o.quantita)} a ${euro(s.prezzo)}${quando}: incasseresti ${euro(o.incasso)} ` +
      `(commissione di 1 €${spreadDemo(s) ? " e 1% di spread" : ""} già tolti), con un risultato di ${euro(risultato, true)} su quelle quote.`;
  }
}

function confermaOrdineDemo(evento) {
  evento.preventDefault();
  const o = leggiOrdineDemo();
  if (o.errore || o.vuoto) return aggiornaAnteprimaDemo();
  const motivo = $("demo-motivo").value;
  if (versoOrdineDemo === "compra") compraDemo(o.strumento, o.importo, motivo);
  else vendiDemo(o.strumento, o.quantita, motivo);
  $("demo-quanto").value = "";
  $("demo-motivo").value = "";
  disegnaContoDemo();
  const esito = $("demo-esito");
  esito.textContent = `✓ Fatto (per finta): ${versoOrdineDemo === "compra" ? "comprato" : "venduto"} ${o.strumento.nome}. Nessun ordine vero è partito.`;
  esito.hidden = false;
}

// ---------- Il grafico del rendimento (lo stesso disegno della pagina Portafoglio) ----------
// I punti sono quelli che la pagina annota, uno al giorno, nei giorni in cui la apri (conto.storia).
// Niente "1G": il conto demo non ha i prezzi ogni 5 minuti di watchlist e cripto.
// Rendimento del periodo = valore di oggi ÷ valore all'inizio del periodo − 1
// (con "Tutto" l'inizio è il capitale di partenza). Nel conto demo non si aggiungono soldi dopo, quindi basta così.

const PERIODI_DEMO = [
  ["1s", "1S", "Ultima settimana"],
  ["1m", "1M", "Ultimo mese"],
  ["anno", "Anno", "Da inizio anno"],
  ["tutto", "Tutto", "Da quando hai aperto il conto"],
];
let periodoDemo = "tutto";
let unitaDemo = "perc";            // "perc" = rendimento %, "euro" = valore in €

function inizioPeriodoDemo() {
  const d = new Date();
  if (periodoDemo === "1s") d.setDate(d.getDate() - 7);
  else if (periodoDemo === "1m") d.setMonth(d.getMonth() - 1);
  else if (periodoDemo === "anno") return `${d.getFullYear()}-01-01`;
  else return null;
  return d.toISOString().slice(0, 10);
}

function disegnaRendimentoDemo() {
  const conto = demo.conto;
  const svg = $("grafico-demo");
  if (!conto || vistaAperta !== "demo") return;
  nascondiFumetto(svg);
  document.querySelectorAll("#periodi-demo button").forEach((b) => b.classList.toggle("attivo", b.dataset.periodo === periodoDemo));
  $("demo-perc").classList.toggle("attivo", unitaDemo === "perc");
  $("demo-euro").classList.toggle("attivo", unitaDemo === "euro");

  let punti = conto.storia.map(([giorno, valore]) => ({ giorno, valore, investito: conto.capitale }));
  let base = { valore: conto.capitale };
  const inizio = inizioPeriodoDemo();
  if (inizio) {
    const prima = punti.filter((p) => p.giorno < inizio);
    if (prima.length) {
      base = prima[prima.length - 1];                         // l'ultimo punto prima del periodo
      punti = [base, ...punti.filter((p) => p.giorno >= inizio)];
    }
  }
  punti = punti.map((p) => ({ ...p, gpP: p.valore - base.valore, rendP: p.valore / base.valore - 1 }));

  const nome = PERIODI_DEMO.find(([chiave]) => chiave === periodoDemo)[2];
  const riepilogo = $("riepilogo-demo");
  const area = $("area-grafico-demo");
  const nota = $("nota-grafico-demo");
  if (punti.length < 2) {
    riepilogo.textContent = nome;
    riepilogo.className = "riepilogo-periodo";
    area.hidden = true;
    nota.hidden = false;
    nota.textContent = "Il grafico comparirà da domani: la pagina annota il valore del conto ogni giorno in cui la apri.";
    $("legenda-demo").innerHTML = "";
    return;
  }
  const ultimo = punti[punti.length - 1];
  riepilogo.textContent = `${nome}: ${euro(ultimo.gpP, true)} · ${percentuale(ultimo.rendP)}`;
  riepilogo.className = "riepilogo-periodo " + classeColore(ultimo.gpP);
  area.hidden = false;
  nota.hidden = false;
  nota.textContent = "Un punto per ogni giorno in cui hai aperto la pagina: nei giorni in cui non l'hai aperta la linea va dritta.";
  const linee = unitaDemo === "perc"
    ? [{ campo: "rendP", classe: "linea-valore", nome: "Rendimento" }]
    : [{ campo: "valore", classe: "linea-valore", nome: "Valore" },
       { campo: "investito", classe: "linea-investito", nome: "Capitale di partenza" }];
  $("titolo-grafico-demo").textContent = unitaDemo === "perc" ? "Rendimento del conto demo" : "Valore del conto demo";
  scriviLegenda($("legenda-demo"), linee);
  disegnaLinee(svg, area, punti, linee, unitaDemo);
}

// ---------- Il confronto con VWCE: "e se gli stessi soldi li avessi messi nell'indice mondiale?" ----------
// Ogni operazione demo ha un "gemello" che fa la stessa cosa con VWCE (FTSE All-World), lo stesso giorno:
//   - compri 500 € di SAP  → il gemello compra 500 € di VWCE (con la stessa commissione di 1 €);
//   - vendi il 40% di SAP  → il gemello vende il 40% del VWCE comprato al posto di SAP.
// Così l'unica differenza tra i due è COSA hai scelto, non QUANDO eri investito o quanti soldi tenevi fermi.
// Il prezzo di VWCE di ogni giorno è la chiusura (data/storico.json); per oggi è il prezzo di adesso.

// "2026-12-05T09:14:00Z" → "2026-12-05", nel giorno del tuo dispositivo
function giornoLocale(testoISO) {
  const d = new Date(testoISO);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Rifà tutte le operazioni del conto con il gemello in VWCE.
// Restituisce { valore, rendimento, usatoGiornoPrima } oppure { problema: "testo" } se non si può fare
function gemelloVwce() {
  const conto = demo.conto;
  const storia = storico[SIGLA_INDICE_MONDO];
  const adesso = prezzi[SIGLA_INDICE_MONDO];
  if (!storia || !adesso) return { problema: "mancano i prezzi di VWCE: riprova dopo il prossimo aggiornamento." };
  if (conto.tagliate) return { problema: `hai fatto più di ${MAX_OPERAZIONI_DEMO} operazioni e le più vecchie sono state dimenticate: il confronto non si può rifare.` };
  const giorni = Object.keys(storia).sort();
  const oggi = oggiISO();
  let usatoGiornoPrima = false;
  // Il prezzo di VWCE in un giorno: la chiusura di quel giorno, o dell'ultimo giorno di Borsa prima (weekend, feste)
  const prezzoDel = (giorno) => {
    if (giorno >= oggi) return adesso.prezzo;
    let trovato = null;
    for (const g of giorni) {
      if (g > giorno) break;
      trovato = g;
    }
    if (trovato && trovato !== giorno) usatoGiornoPrima = true;
    return trovato ? storia[trovato] : null;
  };

  let cassa = conto.capitale;
  const quoteGemello = {};      // per strumento: quante quote di VWCE ha comprato il gemello al suo posto
  const quoteDemo = {};         // per strumento: quante quote avevi nel conto demo (servono a sapere "che parte" vendi)
  for (const operazione of conto.operazioni) {
    // Le operazioni di una strategia al lavoro hanno un gemello tutto loro (non si mescolano con le tue sullo stesso titolo)
    const o = { ...operazione, chiave: operazione.lavoro ? "lavoro:" + operazione.lavoro : operazione.chiave };
    const prezzo = prezzoDel(giornoLocale(o.quando));
    if (!prezzo) return { problema: "per qualche giorno mancano i prezzi di VWCE." };
    if (o.verso === "compra") {
      const spesa = o.quantita * o.prezzo;
      cassa -= spesa + o.commissione;
      quoteGemello[o.chiave] = (quoteGemello[o.chiave] || 0) + spesa / prezzo;
      quoteDemo[o.chiave] = (quoteDemo[o.chiave] || 0) + o.quantita;
    } else {
      const avevi = quoteDemo[o.chiave] || 0;
      if (!(avevi > 0)) continue;
      const parte = Math.min(o.quantita / avevi, 1);
      const vendute = (quoteGemello[o.chiave] || 0) * parte;
      cassa += vendute * prezzo - o.commissione;
      quoteGemello[o.chiave] -= vendute;
      quoteDemo[o.chiave] = avevi - o.quantita;
    }
  }
  const valore = cassa + Object.values(quoteGemello).reduce((somma, q) => somma + q * adesso.prezzo, 0);
  return { valore, rendimento: valore / conto.capitale - 1, usatoGiornoPrima };
}

function disegnaConfrontoDemo(v) {
  const conto = demo.conto;
  const area = $("demo-confronto");
  area.innerHTML = "";
  if (!conto.operazioni.length) {
    area.appendChild(crea("p", "vuoto", "Quando farai il primo acquisto, qui vedrai come sarebbero andati gli stessi soldi, negli stessi giorni, in VWCE."));
    return;
  }
  const g = gemelloVwce();
  if (g.problema) {
    area.appendChild(crea("p", "vuoto", "Il confronto con VWCE non è disponibile: " + g.problema));
    return;
  }
  const scarto = (v.rendimento - g.rendimento) * 100;
  area.appendChild(crea("p", "frase-agente",
    `Con gli stessi soldi negli stessi giorni, VWCE avrebbe fatto ${percUno(g.rendimento, true)}: ` +
    (Math.abs(scarto) < 0.05 ? "finora le tue scelte sono pari all'indice mondiale."
      : `le tue scelte hanno fatto ${numeroIt(Math.abs(scarto), 1)} punti ${scarto > 0 ? "meglio" : "peggio"}.`)));
  const righe = crea("div", "confronto-demo");
  for (const [nome, valore, rendimento] of [["Il mio conto demo", v.valore, v.rendimento], ["Gli stessi soldi in VWCE", g.valore, g.rendimento]]) {
    const riga = crea("div", "");
    riga.append(crea("span", "", nome), crea("b", "numero " + classeColore(rendimento), `${euro(valore)} (${percUno(rendimento, true)})`));
    righe.appendChild(riga);
  }
  area.appendChild(righe);
  const giorni = Math.round((Date.now() - new Date(conto.inizio + "T00:00:00").getTime()) / 86400000);
  area.appendChild(crea("p", "avvertenza", (giorni < 30 ? `Il conto è aperto da ${giorni} ${giorni === 1 ? "giorno" : "giorni"}: su così poco tempo il confronto dice poco. ` : "") +
    "Ogni acquisto (tuo o delle strategie al lavoro) ha un gemello che compra la stessa cifra di VWCE lo stesso giorno; quando vendi una parte, il gemello vende la stessa parte. " +
    (g.usatoGiornoPrima ? "Per le operazioni fatte a Borsa chiusa si usa la chiusura di VWCE del giorno prima. " : "") +
    "Niente tasse: nella realtà il risultato sarebbe un po' più basso."));
}

// ---------- Il diario delle operazioni finte ----------

function disegnaOperazioniDemo() {
  const area = $("demo-operazioni");
  area.innerHTML = "";
  const lista = [...demo.conto.operazioni].reverse();
  if (!lista.length) {
    area.appendChild(crea("p", "vuoto", "Ancora nessuna operazione."));
    return;
  }
  for (const o of lista.slice(0, 50)) {
    const riga = crea("div", "operazione-demo");
    const testa = crea("div", "testa-operazione");
    testa.append(crea("span", "tag-evento " + (o.verso === "compra" ? "compra" : "vendi"), o.verso === "compra" ? "Compra" : "Vendi"),
                 crea("b", "", o.nome),
                 crea("span", "tenue", new Date(o.quando).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })));
    riga.appendChild(testa);
    const importo = o.quantita * o.prezzo;
    // Per le criptovalute la spesa comprende anche lo spread (1%), non solo la commissione di 1 €
    const costi = o.commissione > COMMISSIONE_DEMO + 0.005 ? `costi ${euro(o.commissione)} (commissione e spread)` : `commissione ${euro(o.commissione)}`;
    let dettaglio = `${quantitaDemo(o.quantita)} a ${euro(o.prezzo)} = ${euro(importo)} · ${costi}`;
    if (o.risultato !== null) dettaglio += ` · risultato ${euro(o.risultato, true)}`;
    riga.appendChild(crea("small", o.risultato === null ? "tenue" : classeColore(o.risultato), dettaglio));
    if (o.motivo) riga.appendChild(crea("small", "motivo-operazione", "Perché: " + o.motivo));
    area.appendChild(riga);
  }
  if (lista.length > 50) area.appendChild(crea("p", "suggerimento", `Sono le ultime 50 operazioni su ${lista.length}.`));
}

// ---------- Aprire, ricominciare, i conti passati ----------

function iniziaContoDemo() {
  const capitale = leggiNumero($("demo-capitale").value) || CAPITALE_DEMO;
  if (!(capitale >= 100 && capitale <= 10000000)) {
    alert("Scegli un capitale finto tra 100 € e 10 milioni di €.");
    return;
  }
  apriContoDemo(capitale);
  versoOrdineDemo = "compra";
  disegnaDemo();
}

function ricominciaDemo() {
  const conto = demo.conto;
  if (!conto) return;
  const v = valutaContoDemo();
  if (!confirm(`Chiudere il conto demo (valore di oggi ${euro(v.valore)}) e ricominciare da zero? ` +
               "Il risultato resta nell'elenco dei conti passati; posizioni, operazioni e strategie al lavoro si cancellano " +
               "(le strategie restano in Strumenti).")) return;
  demo.passati.push({ dal: conto.inizio, al: oggiISO(), capitale: conto.capitale, finale: Math.round(v.valore * 100) / 100 });
  demo.conto = null;
  salvaDemo();
  disegnaDemo();
}

function disegnaContiPassati() {
  const area = $("demo-passati");
  area.innerHTML = "";
  $("sezione-demo-passati").hidden = !demo.passati.length;
  for (const p of [...demo.passati].reverse()) {
    const risultato = p.finale - p.capitale;
    const riga = crea("div", "");
    riga.append(crea("span", "", `dal ${dataBreve(p.dal)} al ${dataBreve(p.al)} · partito con ${euro(p.capitale)}`),
                crea("b", "numero " + classeColore(risultato), `${euro(risultato, true)} (${percUno(risultato / p.capitale, true)})`));
    area.appendChild(riga);
  }
}

// ---------- La pagina del titolo in versione DEMO (#demo-titolo=SAP.DE) ----------
// app.js disegna la pagina del titolo con le analisi degli agenti (senza nessun dato vero);
// qui aggiungiamo il riquadro "La mia posizione demo" e diamo al grafico i soli pallini demo.

let ordineInSospesoDemo = null;   // lo strumento da mettere nel modulo quando torni alla Demo

// La chiave del conto demo di una pagina: "SAP.DE" → "titolo:SAP.DE"; la criptovaluta "BTC-EUR" → "cripto:bitcoin"
function chiaveDemoDi(ticker) {
  const voce = analisi.titoli[ticker];
  return voce && voce.gruppo === "cripto" && voce.cripto ? "cripto:" + voce.cripto.id : "titolo:" + ticker;
}

// Si può aprire la pagina demo di un titolo (o di una criptovaluta) se è (o è stato) nel conto demo
function titoloNelContoDemo(ticker) {
  const conto = demo.conto;
  const chiave = chiaveDemoDi(ticker);
  return Boolean(conto) && (Boolean(conto.posizioni[chiave]) || conto.operazioni.some((o) => o.chiave === chiave) ||
                            (conto.lavori || []).some((l) => l.chiave === chiave));
}

// Le operazioni demo di un titolo, per i pallini del grafico (agenti/grafico.js)
function operazioniDemoDelTitolo(ticker) {
  const conto = demo.conto;
  const chiave = chiaveDemoDi(ticker);
  const lista = conto ? conto.operazioni.filter((o) => o.chiave === chiave) : [];
  const voce = (o) => ({ data: giornoLocale(o.quando), quote: o.quantita, importo: o.quantita * o.prezzo });
  return { acquisti: lista.filter((o) => o.verso === "compra").map(voce), vendite: lista.filter((o) => o.verso === "vendi").map(voce) };
}

function disegnaPosizioneDemoTitolo() {
  const chiave = chiaveDemoDi(tickerAperto);
  const p = demo.conto && demo.conto.posizioni[chiave];
  const strumento = trovaStrumentoDemo(chiave);
  $("sezione-demo-titolo").hidden = false;
  // La riga sotto il prezzo non deve dire "non hai questo titolo in portafoglio": qui conta il conto demo
  const fonte = $("fonte-prezzi-titolo");
  if (!fonte.textContent.includes("versione demo")) {
    fonte.textContent = fonte.textContent.replace(" · non hai questo titolo in portafoglio", "") + " · versione demo";
  }
  const griglia = $("numeri-demo-titolo");
  griglia.innerHTML = "";
  if (p) {
    const prezzo = strumento && strumento.prezzo > 0 ? strumento.prezzo : null;
    const valore = prezzo ? p.quantita * prezzo : p.costo;
    const risultato = valore - p.costo;
    aggiungiDato(griglia, "Quote", quantitaDemo(p.quantita));
    aggiungiDato(griglia, "Prezzo medio", prezzoIn(p.costo / p.quantita, "EUR"));
    aggiungiDato(griglia, "Valore", euro(valore));
    aggiungiDato(griglia, "Risultato", `${euro(risultato, true)} (${percUno(risultato / p.costo, true)})`, classeColore(risultato));
  }
  // Le strategie al lavoro su questo titolo: le loro operazioni sono sul grafico insieme alle tue
  const lavori = lavoriAttivi().filter((l) => l.chiave === chiave);
  const nomiStrategie = lavori.map((l) => "«" + ((trovaStrategia(l.strategia) || {}).nome || "?") + "»").join(", ");
  $("nota-demo-titolo").textContent = (p ? "" : lavori.length ? "Non hai quote comprate da te. " : "Non hai più questo titolo nel conto demo. ") +
    (lavori.length ? `Qui lavora ${lavori.length === 1 ? "la strategia" : "le strategie"} ${nomiStrategie}: le sue operazioni sono sul grafico. ` : "") +
    "Sul grafico vedi solo le operazioni finte: blu gli acquisti, rossi le vendite. Le linee che disegni qui restano separate da quelle della pagina vera." +
    (strumento && strumento.nota ? ` Prezzo: ${strumento.nota.replace(/^prezzo /i, "")}.` : "");
  $("demo-titolo-compra").disabled = !(strumento && strumento.prezzo > 0);
  $("demo-titolo-vendi").hidden = !p;
}

// "Compra ancora" e "Vendi": torni alla Demo con il modulo già pronto
function apriOrdineDemo(verso) {
  demo.scelto = "conto";
  salvaDemo();
  versoOrdineDemo = verso;
  ordineInSospesoDemo = chiaveDemoDi(tickerAperto);
  location.hash = "demo";
}

function collegaDemo() {
  collegaLavori();                                  // agenti/strategie.js
  $("demo-apri").onclick = iniziaContoDemo;
  $("demo-titolo-compra").onclick = () => apriOrdineDemo("compra");
  $("demo-titolo-vendi").onclick = () => apriOrdineDemo("vendi");
  $("demo-vai-ordine").onclick = () => {
    versoOrdineDemo = "compra";
    disegnaOrdineDemo();
    $("demo-ordine").scrollIntoView({ behavior: "smooth", block: "start" });
  };
  // Il grafico del rendimento: % o €, e i periodi (la scelta resta salvata su questo dispositivo)
  try {
    if (localStorage.getItem("unita-demo") === "euro") unitaDemo = "euro";
    const salvato = localStorage.getItem("periodo-demo");
    if (PERIODI_DEMO.some(([k]) => k === salvato)) periodoDemo = salvato;
  } catch (errore) { /* non importa */ }
  for (const [id, unita] of [["demo-perc", "perc"], ["demo-euro", "euro"]]) {
    $(id).onclick = () => {
      unitaDemo = unita;
      try { localStorage.setItem("unita-demo", unita); } catch (errore) { /* non importa */ }
      disegnaRendimentoDemo();
    };
  }
  for (const [chiave, scritta, descrizione] of PERIODI_DEMO) {
    const pulsante = crea("button", "", scritta);
    pulsante.type = "button";
    pulsante.title = descrizione;
    pulsante.dataset.periodo = chiave;
    pulsante.onclick = () => {
      periodoDemo = chiave;
      try { localStorage.setItem("periodo-demo", chiave); } catch (errore) { /* non importa */ }
      disegnaRendimentoDemo();
    };
    $("periodi-demo").appendChild(pulsante);
  }
  $("demo-ricomincia").onclick = ricominciaDemo;
  $("modulo-demo").addEventListener("submit", confermaOrdineDemo);
  for (const id of ["demo-strumento", "demo-quanto"]) {
    $(id).addEventListener("input", () => { $("demo-esito").hidden = true; aggiornaAnteprimaDemo(); });
  }
  document.querySelectorAll("#verso-demo button").forEach((b) => {
    b.onclick = () => { versoOrdineDemo = b.dataset.verso; $("demo-quanto").value = ""; $("demo-esito").hidden = true; disegnaOrdineDemo(); };
  });
}
