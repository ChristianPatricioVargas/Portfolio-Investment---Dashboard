// agenti/demo.js = la pagina "DEMO": un conto con SOLDI FINTI e PREZZI VERI (in inglese "paper trading").
// Puoi comprare e vendere azioni, ETF (e, dal punto 2, criptovalute) per provare un'operazione
// prima di farla con soldi veri, e vedere nel tempo come sarebbe andata.
//
// È una SIMULAZIONE: nessun ordine parte davvero, e non è consulenza finanziaria.
// Il conto demo è SEPARATO dai tuoi dati veri: non tocca acquisti, tesi, disciplina né il totale del portafoglio.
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
//   },
//   passati: [{ dal, al, capitale, finale }]  i conti demo che hai chiuso con "Ricomincia"
// }
let demo = { scelto: "conto", conto: null, passati: [] };

const numeroDemo = (n) => (typeof n === "number" && Number.isFinite(n) ? n : 0);
const giornoDemoValido = (g) => typeof g === "string" && /^\d{4}-\d{2}-\d{2}$/.test(g);

// Controlla i dati (letti dal browser o da un backup): tiene solo quelli sensati
function pulisciDemo(dati) {
  const d = dati && typeof dati === "object" ? dati : {};
  const pulito = { scelto: typeof d.scelto === "string" ? d.scelto : "conto", conto: null, passati: [] };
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
      }));
    const storia = (Array.isArray(c.storia) ? c.storia : [])
      .filter((p) => Array.isArray(p) && giornoDemoValido(p[0]) && Number.isFinite(p[1]))
      .slice(-2000);
    pulito.conto = { inizio: c.inizio, capitale: c.capitale, cassa: numeroDemo(c.cassa), posizioni, operazioni, storia };
  }
  return pulito;
}

function caricaDemo() {
  try {
    return pulisciDemo(JSON.parse(localStorage.getItem(CHIAVE_DEMO) || "{}"));
  } catch (errore) {
    return pulisciDemo({});
  }
}

function salvaDemo() {
  try { localStorage.setItem(CHIAVE_DEMO, JSON.stringify(demo)); } catch (errore) { /* pazienza */ }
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
  const valore = conto.cassa + investito;
  return { righe, investito, valore, senzaPrezzo, risultato: valore - conto.capitale, rendimento: valore / conto.capitale - 1 };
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
  demo.conto = { inizio: oggiISO(), capitale, cassa: capitale, posizioni: {}, operazioni: [], storia: [[oggiISO(), capitale]] };
  salvaDemo();
}

// Compra: spendi "importo" euro (commissione esclusa) al prezzo di adesso
function compraDemo(strumento, importo, motivo) {
  const conto = demo.conto;
  const quantita = importo / strumento.prezzo;
  conto.cassa -= importo + COMMISSIONE_DEMO;
  const p = conto.posizioni[strumento.chiave] || { nome: strumento.nome, tipo: strumento.tipo, quantita: 0, costo: 0 };
  p.quantita += quantita;
  p.costo += importo + COMMISSIONE_DEMO;      // come nel portafoglio vero: la commissione entra nel costo
  p.nome = strumento.nome;
  conto.posizioni[strumento.chiave] = p;
  registraOperazioneDemo(strumento, "compra", quantita, motivo, null);
}

// Vendi "quantita" quote: incassi quantità × prezzo − commissione; il costo esce in proporzione (costo medio)
function vendiDemo(strumento, quantita, motivo) {
  const conto = demo.conto;
  const p = conto.posizioni[strumento.chiave];
  const parte = Math.min(quantita / p.quantita, 1);
  const costoVenduto = p.costo * parte;
  const incassato = quantita * strumento.prezzo - COMMISSIONE_DEMO;
  conto.cassa += incassato;
  p.quantita -= quantita;
  p.costo -= costoVenduto;
  if (parte >= 0.999999 || p.quantita <= 1e-9) delete conto.posizioni[strumento.chiave];
  registraOperazioneDemo(strumento, "vendi", quantita, motivo, incassato - costoVenduto);
}

function registraOperazioneDemo(strumento, verso, quantita, motivo, risultato) {
  const conto = demo.conto;
  conto.operazioni.push({
    id: Date.now().toString(36), quando: new Date().toISOString(), chiave: strumento.chiave, nome: strumento.nome,
    tipo: strumento.tipo, verso, quantita, prezzo: strumento.prezzo, commissione: COMMISSIONE_DEMO,
    motivo: (motivo || "").trim().slice(0, 200), risultato,
  });
  if (conto.operazioni.length > MAX_OPERAZIONI_DEMO) conto.operazioni.splice(0, conto.operazioni.length - MAX_OPERAZIONI_DEMO);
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

  // I numeri in cima
  const numeri = $("demo-numeri");
  numeri.innerHTML = "";
  const numero = (etichetta, testo, classe, sotto) => {
    const box = crea("div", "numero-ipotesi");
    box.append(crea("span", "etichetta", etichetta), crea("b", classe || "", testo));
    if (sotto) box.appendChild(crea("small", "tenue", sotto));
    numeri.appendChild(box);
  };
  numero("Valore del conto", euro(v.valore), "", `partito con ${euro(conto.capitale)} il ${dataBreve(conto.inizio)}`);
  numero("Risultato", euro(v.risultato, true), classeColore(v.risultato), percUno(v.rendimento, true));
  numero("Liquidità", euro(conto.cassa), "", `${percUno(conto.cassa / v.valore)} del conto`);
  $("demo-nota-prezzi").textContent = v.senzaPrezzo
    ? `Per ${v.senzaPrezzo === 1 ? "un titolo" : v.senzaPrezzo + " titoli"} oggi manca il prezzo: vale quanto è costato.` : "";

  disegnaPosizioniDemo(v);
  disegnaOrdineDemo();
  disegnaGraficoDemo();
  disegnaConfrontoDemo(v);
  disegnaOperazioniDemo();
}

function disegnaPosizioniDemo(v) {
  const area = $("demo-posizioni");
  area.innerHTML = "";
  if (!v.righe.length) {
    area.appendChild(crea("p", "vuoto", "Nessuna posizione: il conto è tutto in liquidità. Prova un acquisto qui sotto."));
    return;
  }
  const tabella = crea("table", "tabella");
  const corpo = intestaTabella(tabella, [["Strumento", ""], ["Valore", "destra"], ["Risultato", "destra"], ["", "destra"]]);
  for (const r of v.righe) {
    const riga = corpo.insertRow();
    const nome = crea("td", "nome-cella");
    nome.append(crea("b", "", r.nome), crea("small", "tenue",
      `${r.tipo} · ${quantitaDemo(r.quantita)} ${r.tipo === "Cripto" ? "" : "quote "}a ${r.prezzo ? euro(r.prezzo) : "–"}`));
    // Se hai lo stesso titolo anche nel portafoglio vero, mettiamo i due risultati vicini
    const ticker = r.chiave.startsWith("titolo:") ? r.chiave.slice(7) : null;
    const vera = ticker ? posizioni.find((p) => p.ticker === ticker) : null;
    const c = vera ? calcola(vera) : null;
    if (c) nome.appendChild(crea("small", "tenue", `nel portafoglio vero: ${percUno(c.gpPerc, true)}`));
    const valore = crea("td", "numero destra", euro(r.valore));
    const risultato = crea("td", "numero destra " + classeColore(r.risultato), euro(r.risultato, true));
    risultato.appendChild(crea("small", "", r.costo > 0 ? percUno(r.risultato / r.costo, true) : ""));
    const azioni = crea("td", "destra");
    const vendi = crea("button", "pulsante secondario piccolo", "Vendi");
    vendi.type = "button";
    vendi.onclick = () => {
      versoOrdineDemo = "vendi";
      disegnaOrdineDemo(r.chiave);
      $("demo-ordine").scrollIntoView({ behavior: "smooth", block: "start" });
    };
    azioni.appendChild(vendi);
    riga.append(nome, valore, risultato, azioni);
  }
  const scorri = crea("div", "scorri");
  scorri.appendChild(tabella);
  area.appendChild(scorri);
}

// 0.001234 → "0,001234"; 12.5 → "12,5": quante quote, senza zeri inutili
function quantitaDemo(n) {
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
    return { strumento, importo, quantita: importo / strumento.prezzo };
  }
  const posizione = conto.posizioni[strumento.chiave];
  if (!posizione) return { errore: "Non hai questo strumento nel conto demo." };
  const quantita = testo ? leggiNumero(testo) : posizione.quantita;
  if (!(quantita > 0)) return { errore: "Scrivi quante quote vendere, oppure lascia vuoto per venderle tutte." };
  if (quantita > posizione.quantita * 1.000001) return { errore: `Ne hai solo ${quantitaDemo(posizione.quantita)}.` };
  const incasso = Math.min(quantita, posizione.quantita) * strumento.prezzo - COMMISSIONE_DEMO;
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
      `più 1 € di commissione. Resterebbero ${euro(demo.conto.cassa - o.importo - COMMISSIONE_DEMO)} di liquidità.`;
  } else {
    const costo = o.posizione.costo * Math.min(o.quantita / o.posizione.quantita, 1);
    const risultato = o.incasso - costo;
    anteprima.textContent = `Venderesti ${quantitaDemo(o.quantita)} a ${euro(s.prezzo)}${quando}: incasseresti ${euro(o.incasso)} ` +
      `(commissione di 1 € già tolta), con un risultato di ${euro(risultato, true)} su quelle quote.`;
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

// ---------- Il grafico del valore nel tempo ----------

function disegnaGraficoDemo() {
  const conto = demo.conto;
  const area = $("demo-grafico");
  const tempo = (g) => new Date(g + "T12:00:00Z").getTime();
  if (conto.storia.length < 2) {
    area.innerHTML = "";
    area.appendChild(crea("p", "suggerimento", "Il grafico comparirà da domani: la pagina annota il valore del conto ogni giorno in cui la apri."));
    return;
  }
  graficoStrumento(area, [
    { nome: "Valore del conto demo", classe: "medio", punti: conto.storia.map(([g, v]) => [tempo(g), v]) },
    { nome: "Capitale di partenza", classe: "versato", tratteggiata: true,
      punti: [[tempo(conto.storia[0][0]), conto.capitale], [tempo(conto.storia[conto.storia.length - 1][0]), conto.capitale]] },
  ], { zero: false, testoY: euroCompatto, descrizione: "Il valore del conto demo nel tempo",
       testoX: (x) => new Date(x).toLocaleDateString("it-IT", { day: "numeric", month: "short" }) });
}

// ---------- Il confronto con la realtà ----------
// Stesso periodo (dal giorno in cui hai aperto il conto demo a oggi):
//   - il conto demo;
//   - il tuo portafoglio vero, con lo stesso metodo del grafico del Portafoglio
//     (i soldi aggiunti dopo non contano come guadagno: aumentano solo la base);
//   - il FTSE All-World (VWCE), "e se avessi tenuto solo l'indice mondiale?";
//   - il Bitcoin (dal punto 2, se ci sono i suoi prezzi).

function rendimentoVeroDal(inizio) {
  const { punti } = calcolaSerie(lotti(), storico);
  if (!punti.length) return null;
  const prima = punti.filter((p) => p.giorno <= inizio);
  const b = prima.length ? prima[prima.length - 1] : { valore: 0, investito: 0 };
  const ultimo = punti[punti.length - 1];
  const guadagno = ultimo.valore - ultimo.investito - (b.valore - b.investito);
  const base = b.valore + (ultimo.investito - b.investito);
  return base > 0 ? guadagno / base : null;
}

function rendimentoIndiceDal(inizio) {
  const storia = storico[SIGLA_INDICE_MONDO];
  const adesso = prezzi[SIGLA_INDICE_MONDO];
  if (!storia || !adesso) return null;
  const giorni = Object.keys(storia).filter((g) => g <= inizio).sort();
  const allora = giorni.length ? storia[giorni[giorni.length - 1]] : null;
  return allora ? adesso.prezzo / allora - 1 : null;
}

function disegnaConfrontoDemo(v) {
  const conto = demo.conto;
  const area = $("demo-confronto");
  area.innerHTML = "";
  const voci = [["Conto demo", v.rendimento, "Le operazioni finte che hai fatto qui"]];
  const vero = posizioni.length ? rendimentoVeroDal(conto.inizio) : null;
  voci.push(["Il mio portafoglio vero", vero, posizioni.length ? (vero === null ? "servono i prezzi dello storico" : "i titoli che hai davvero, stesso periodo") : "non hai ancora titoli"]);
  voci.push(["FTSE All-World", rendimentoIndiceDal(conto.inizio), "tenere solo l'indice mondiale (VWCE)"]);
  if (typeof rendimentoBitcoinDal === "function") voci.push(["Bitcoin", rendimentoBitcoinDal(conto.inizio), "tenere solo Bitcoin"]);

  const giorni = Math.round((Date.now() - new Date(conto.inizio + "T00:00:00").getTime()) / 86400000);
  const frase = crea("p", "frase-agente");
  if (vero === null) frase.textContent = `Dal ${dataBreve(conto.inizio)} il conto demo ha fatto ${percUno(v.rendimento, true)}.`;
  else {
    const scarto = (v.rendimento - vero) * 100;
    frase.textContent = `Dal ${dataBreve(conto.inizio)} il conto demo ha fatto ${percUno(v.rendimento, true)}, il portafoglio vero ${percUno(vero, true)}: ` +
      (Math.abs(scarto) < 0.05 ? "finora sono pari." : `il demo ha fatto ${scarto > 0 ? "meglio" : "peggio"} di ${numeroIt(Math.abs(scarto), 1)} punti.`);
  }
  area.appendChild(frase);
  const tabella = crea("table", "tabella");
  const corpo = intestaTabella(tabella, [["Stesso periodo", ""], ["Risultato", "destra"]]);
  for (const [nome, valore, spiegazione] of voci) {
    const riga = corpo.insertRow();
    if (nome === "Conto demo") riga.className = "riga-totale";
    const cella = crea("td", "nome-cella", nome);
    cella.appendChild(crea("small", "tenue", spiegazione));
    riga.append(cella, crea("td", "numero destra " + (valore === null ? "" : classeColore(valore)), valore === null ? "–" : percUno(valore, true)));
  }
  area.appendChild(tabella);
  area.appendChild(crea("p", "avvertenza", (giorni < 30 ? `Il conto è aperto da ${giorni} ${giorni === 1 ? "giorno" : "giorni"}: su così poco tempo il confronto dice poco. ` : "") +
    "Il portafoglio vero è calcolato come nel grafico del Portafoglio: i soldi aggiunti dopo non contano come guadagno. " +
    "Il conto demo non paga tasse né spread (la differenza tra prezzo di acquisto e di vendita): nella realtà il risultato sarebbe un po' più basso."));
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
    let dettaglio = `${quantitaDemo(o.quantita)} a ${euro(o.prezzo)} = ${euro(importo)} · commissione ${euro(o.commissione)}`;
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
               "Il risultato resta nell'elenco dei conti passati; posizioni e operazioni si cancellano.")) return;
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

function collegaDemo() {
  $("demo-apri").onclick = iniziaContoDemo;
  $("demo-ricomincia").onclick = ricominciaDemo;
  $("modulo-demo").addEventListener("submit", confermaOrdineDemo);
  for (const id of ["demo-strumento", "demo-quanto"]) {
    $(id).addEventListener("input", () => { $("demo-esito").hidden = true; aggiornaAnteprimaDemo(); });
  }
  document.querySelectorAll("#verso-demo button").forEach((b) => {
    b.onclick = () => { versoOrdineDemo = b.dataset.verso; $("demo-quanto").value = ""; $("demo-esito").hidden = true; disegnaOrdineDemo(); };
  });
}
