// agenti/importa.js = IMPORTARE i movimenti da TRADE REPUBLIC, da un file esportato dall'app.
//
// Dal 2026 l'app di Trade Republic ha l'"Esportazione transazioni" in CSV (Profilo → Estratti conto / Documenti →
// Esportazione transazioni, scegli il periodo, crea il file). Il file ha una riga per ogni movimento del conto:
// acquisti, vendite, piani di accumulo, dividendi, interessi, carta, bonifici...
// Qui teniamo SOLO acquisti e vendite (piani di accumulo compresi) dei titoli che la dashboard conosce
// (data/titoli.json): li riconosciamo dall'ISIN, dalla sigla o dal nome. Il resto si salta, e lo diciamo.
//
// Prudenza, perché il formato esatto non è documentato da Trade Republic e può cambiare tra una versione
// dell'app e l'altra:
//   - le colonne si riconoscono dal NOME (in inglese, tedesco o italiano), non dalla posizione;
//   - va bene sia la virgola sia il punto e virgola tra le colonne, sia il punto sia la virgola nei decimali;
//   - prima di toccare qualcosa la pagina mostra un'ANTEPRIMA: cosa verrà aggiunto, cosa salta e perché;
//   - un movimento già presente (stesso titolo, stesso giorno, stesse quote) non si aggiunge due volte;
//   - finché non ricarichi la pagina c'è "Annulla l'importazione".
// Il file si legge sul dispositivo: non viene mandato da nessuna parte.
//
// Gli importi: per un acquisto "Importo pagato" = importo + commissione (come nel modulo "+ Aggiungi");
// per una vendita "Incassato" = importo − commissione, tasse escluse (come nel modulo della vendita).

const MOTIVO_IMPORTATO = "Importato da Trade Republic";

// I nomi possibili di ogni colonna (scritti in minuscolo, senza spazi né accenti)
const COLONNE_TR = {
  data: ["date", "datum", "data", "bookingdate", "buchungsdatum", "valuedate", "valuta", "timestamp", "datetime", "zeitstempel", "dataora"],
  categoria: ["category", "kategorie", "categoria"],
  tipo: ["type", "typ", "tipo", "transactiontype", "transaktionstyp", "tipooperazione", "subtype"],
  nome: ["name", "instrument", "instrumentname", "asset", "assetname", "wertpapier", "titolo", "strumento", "security"],
  isin: ["isin"],
  simbolo: ["symbol", "ticker", "sigla"],
  quote: ["shares", "quantity", "qty", "units", "anzahl", "stuck", "stueck", "quantita", "quote"],
  prezzo: ["price", "kurs", "preis", "prezzo", "priceperunit"],
  importo: ["amount", "betrag", "importo", "total", "totale", "value"],
  commissione: ["fee", "fees", "gebuhr", "gebuehr", "gebuhren", "gebuehren", "commissione", "commissioni", "commission"],
  tasse: ["tax", "taxes", "steuer", "steuern", "tasse", "imposte"],
  id: ["transactionid", "id", "reference", "referenz", "bookingid", "riferimento"],
};

let importazione = null;        // l'anteprima del file letto: { gruppi, saltati, avvisi }
let primaDellImportazione = null;   // la copia dei dati PRIMA dell'ultima importazione (per "Annulla")

// ---------- Leggere il CSV ----------

// "Stück" → "stuck", "Transaction ID" → "transactionid"
function nomeColonna(testo) {
  return String(testo || "").replace(/^﻿/, "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

// Divide il testo in righe e colonne, rispettando le virgolette ("a;b" resta una cella sola)
function leggiCsv(testo) {
  testo = testo.replace(/^﻿/, "");
  const primaRiga = testo.split(/\r?\n/, 1)[0];
  const contaFuori = (car) => primaRiga.replace(/"[^"]*"/g, "").split(car).length - 1;
  const separatore = contaFuori(";") > contaFuori(",") ? ";" : contaFuori("\t") > contaFuori(",") ? "\t" : ",";
  const righe = [];
  let riga = [], cella = "", virgolette = false;
  for (let i = 0; i < testo.length; i++) {
    const c = testo[i];
    if (virgolette) {
      if (c === '"' && testo[i + 1] === '"') { cella += '"'; i++; }
      else if (c === '"') virgolette = false;
      else cella += c;
    } else if (c === '"') virgolette = true;
    else if (c === separatore) { riga.push(cella); cella = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && testo[i + 1] === "\n") i++;
      riga.push(cella);
      if (riga.some((x) => x.trim() !== "")) righe.push(riga);
      riga = []; cella = "";
    } else cella += c;
  }
  riga.push(cella);
  if (riga.some((x) => x.trim() !== "")) righe.push(riga);
  return righe;
}

// Un numero scritto in qualunque modo: "-53.060000", "1.234,56", "1,234.56", "0,5"
function numeroTr(testo) {
  let t = String(testo || "").trim().replace(/\s|€|EUR/gi, "");
  if (!t) return null;
  const virgola = t.lastIndexOf(","), punto = t.lastIndexOf(".");
  if (virgola > -1 && punto > -1) {
    t = virgola > punto ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  } else if (virgola > -1) {
    t = t.replace(",", ".");
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

// "2026-03-02", "2026-03-02T15:00:04.759491Z", "02.03.2026", "02/03/2026" → "2026-03-02"
function dataTr(testo) {
  const t = String(testo || "").trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return "";
}

// Acquisto, vendita o altro? (gli annullamenti, "CANCELLED"/"Storno", non contano)
function tipoMovimento(categoria, tipo) {
  const c = String(categoria || "").toUpperCase(), t = String(tipo || "").toUpperCase();
  if (/CANCEL|STORNO|ANNULL/.test(t)) return "";
  if (c && !/TRAD|HANDEL|ORDER|NEGOZ|SAVING|SPARPLAN/.test(c)) return "";
  if (/SELL|VERKAUF|VENDITA/.test(t)) return "vendita";
  if (/BUY|KAUF|ACQUISTO|SAVING|SPARPLAN|PIANO/.test(t)) return "acquisto";
  return "";
}

// Quale titolo della dashboard è? Dall'ISIN, poi dalla sigla, poi dal nome
function titoloDaMovimento(isin, simbolo, nome) {
  if (isin) {
    const t = titoli.find((x) => x.isin && x.isin.toUpperCase() === isin.toUpperCase());
    if (t) return t.ticker;
  }
  if (simbolo) {
    const t = titoli.find((x) => x.ticker.split(/[.-]/)[0].toUpperCase() === simbolo.toUpperCase());
    if (t) return t.ticker;
  }
  const n = nomeColonna(nome);
  if (n.length >= 3) {
    const t = titoli.find((x) => {
      const mio = nomeColonna(x.nome.replace(/\s*\([^)]*\)\s*$/, ""));
      return mio.length >= 3 && (n.includes(mio) || mio.includes(n));
    });
    if (t) return t.ticker;
  }
  return "";
}

// ---------- Dal file all'anteprima ----------

function analizzaFileTr(testo) {
  const righe = leggiCsv(testo);
  if (righe.length < 2) throw new Error("Il file è vuoto o non è un CSV.");
  const intestazione = righe[0].map(nomeColonna);
  const colonna = {};
  for (const [campo, nomi] of Object.entries(COLONNE_TR)) {
    // Prima il nome esatto, poi un nome che lo contiene ("Shares (quantity)"). I nomi si provano in ordine di
    // preferenza: "type" vince su "subtype" anche se nel file viene dopo
    let i = -1;
    for (const n of nomi) if (i < 0) i = intestazione.indexOf(n);
    for (const n of nomi) if (i < 0 && n.length >= 4) i = intestazione.findIndex((h) => h.includes(n));
    if (i >= 0) colonna[campo] = i;
  }
  const mancano = ["data", "tipo", "quote"].filter((c) => colonna[c] === undefined);
  if (colonna.importo === undefined && colonna.prezzo === undefined) mancano.push("importo");
  if (mancano.length) {
    throw new Error(`Non riconosco le colonne di questo file (mancano: ${mancano.join(", ")}). ` +
      `Le colonne trovate sono: ${righe[0].slice(0, 25).map((h) => h.trim()).join(" | ")}.`);
  }

  const valore = (riga, campo) => (colonna[campo] === undefined ? "" : String(riga[colonna[campo]] || "").trim());
  const gruppi = {};   // per strumento: { chiave, nome, isin, ticker, movimenti: [...] }
  const saltati = { altri: 0, annullati: 0, illeggibili: 0 };
  for (const riga of righe.slice(1)) {
    const tipo = tipoMovimento(valore(riga, "categoria"), valore(riga, "tipo"));
    if (!tipo) {
      if (/CANCEL|STORNO|ANNULL/i.test(valore(riga, "tipo"))) saltati.annullati++;
      else saltati.altri++;
      continue;
    }
    const data = dataTr(valore(riga, "data"));
    const quote = Math.abs(numeroTr(valore(riga, "quote")) || 0);
    const prezzo = Math.abs(numeroTr(valore(riga, "prezzo")) || 0);
    let importo = Math.abs(numeroTr(valore(riga, "importo")) || 0);
    if (!importo && prezzo && quote) importo = prezzo * quote;
    const commissione = Math.abs(numeroTr(valore(riga, "commissione")) || 0);
    if (!data || !(quote > 0) || !(importo > 0)) { saltati.illeggibili++; continue; }
    const isin = valore(riga, "isin"), simbolo = valore(riga, "simbolo"), nome = valore(riga, "nome");
    const chiave = isin || simbolo || nome || "?";
    if (!gruppi[chiave]) gruppi[chiave] = { chiave, nome: nome || simbolo || isin, isin, ticker: titoloDaMovimento(isin, simbolo, nome), movimenti: [] };
    gruppi[chiave].movimenti.push({
      tipo, data, quote,
      // Come nei moduli della dashboard: l'acquisto con la commissione dentro, la vendita con la commissione tolta
      importo: Math.round((tipo === "acquisto" ? importo + commissione : importo - commissione) * 100) / 100,
    });
  }
  return { gruppi: Object.values(gruppi), saltati };
}

// Il movimento c'è già? (stesso titolo, stesso giorno, stesse quote: anche tra i titoli venduti del tutto)
function giaPresente(ticker, m) {
  const uguale = (x) => x.data === m.data && Math.abs(Number(x.quote) - m.quote) < 1e-6;
  const elenchi = [...posizioni.filter((p) => p.ticker === ticker), ...chiuse.filter((c) => c.ticker === ticker)];
  return elenchi.some((p) => (m.tipo === "acquisto" ? p.acquisti : p.vendite || []).some(uguale));
}

// ---------- L'anteprima nella pagina ----------

function disegnaAnteprimaImport() {
  const area = $("anteprima-import");
  area.innerHTML = "";
  if (!importazione) { area.hidden = true; $("conferma-import").hidden = true; return; }
  area.hidden = false;
  const { gruppi, saltati } = importazione;
  let daAggiungere = 0;
  if (gruppi.length === 0) {
    area.appendChild(crea("p", "vuoto", "Nel file non ci sono acquisti o vendite di titoli."));
  } else {
    const tabella = crea("table", "tabella");
    const testa = crea("tr");
    ["Nel file", "Titolo nella dashboard", "Acquisti", "Vendite", "Già presenti"].forEach((t, i) => testa.appendChild(crea("th", i >= 2 ? "destra" : "", t)));
    tabella.appendChild(crea("thead")).appendChild(testa);
    const corpo = tabella.appendChild(crea("tbody"));
    for (const g of gruppi) {
      const riga = crea("tr");
      const nome = crea("td", "nome-cella");
      nome.append(crea("b", "", g.nome), crea("span", "motivo-tesi", g.isin || ""));
      // Il menu per scegliere il titolo: già scelto se l'abbiamo riconosciuto, altrimenti "Non importare"
      const menu = crea("select", "menu-import");
      menu.setAttribute("aria-label", "Titolo della dashboard per " + g.nome);
      menu.appendChild(new Option("Non importare", ""));
      for (const t of titoli) menu.appendChild(new Option(t.nome, t.ticker));
      menu.value = g.ticker;
      menu.onchange = () => { g.ticker = menu.value; disegnaAnteprimaImport(); };
      const cellaMenu = crea("td");
      cellaMenu.appendChild(menu);
      const presenti = g.ticker ? g.movimenti.filter((m) => giaPresente(g.ticker, m)).length : 0;
      if (g.ticker) daAggiungere += g.movimenti.length - presenti;
      riga.append(nome, cellaMenu,
        crea("td", "numero destra", String(g.movimenti.filter((m) => m.tipo === "acquisto").length)),
        crea("td", "numero destra", String(g.movimenti.filter((m) => m.tipo === "vendita").length)),
        crea("td", "numero destra tenue", String(presenti)));
      corpo.appendChild(riga);
    }
    const scorre = crea("div", "tabella-scorre");
    scorre.appendChild(tabella);
    area.appendChild(scorre);
    if (gruppi.some((g) => !g.ticker)) {
      area.appendChild(crea("p", "suggerimento", "\"Non importare\" = un titolo che la dashboard non segue (non è in data/titoli.json) " +
        "o che non ho riconosciuto: se è uno dei tuoi, sceglilo dal menu."));
    }
  }
  const note = [];
  const quanti = (n, uno, tanti) => `${n} ${n === 1 ? uno : tanti}`;
  if (saltati.altri) note.push(quanti(saltati.altri, "movimento che non è", "movimenti che non sono") + " acquisti o vendite (dividendi, interessi, carta, bonifici...)");
  if (saltati.annullati) note.push(quanti(saltati.annullati, "ordine annullato", "ordini annullati"));
  if (saltati.illeggibili) note.push(quanti(saltati.illeggibili, "riga", "righe") + " senza data, quote o importo leggibili");
  if (note.length) area.appendChild(crea("p", "suggerimento", "Salto: " + note.join("; ") + "."));
  area.appendChild(crea("p", "nota-riquadro", daAggiungere
    ? `${daAggiungere === 1 ? "Verrà aggiunto 1 movimento" : `Verranno aggiunti ${daAggiungere} movimenti`}, con il motivo "${MOTIVO_IMPORTATO}".`
    : "Non c'è niente di nuovo da aggiungere."));
  $("conferma-import").hidden = daAggiungere === 0;
}

// ---------- Importare davvero ----------

function importaMovimenti() {
  if (!importazione) return;
  if (!confirm("Aggiungo i movimenti al portafoglio? Fino a quando non ricarichi la pagina potrai annullare.")) return;
  primaDellImportazione = JSON.stringify({ posizioni, chiuse, tesi });
  const problemi = [];
  let aggiunti = 0;
  // Titolo per titolo; dentro ogni titolo, in ordine di data (prima gli acquisti dello stesso giorno)
  const perTitolo = {};
  for (const g of importazione.gruppi) {
    if (!g.ticker) continue;
    (perTitolo[g.ticker] = perTitolo[g.ticker] || []).push(...g.movimenti.filter((m) => !giaPresente(g.ticker, m)));
  }
  for (const [ticker, movimenti] of Object.entries(perTitolo)) {
    if (!movimenti.length) continue;
    movimenti.sort((a, b) => a.data.localeCompare(b.data) || (a.tipo === "acquisto" ? -1 : 1));
    let posizione = posizioni.find((p) => p.ticker === ticker);
    const nuova = !posizione;
    const prova = posizione ? JSON.parse(JSON.stringify(posizione)) : { ticker, acquisti: [] };
    for (const m of movimenti) {
      if (m.tipo === "acquisto") prova.acquisti.push({ data: m.data, quote: m.quote, investito: m.importo, motivo: MOTIVO_IMPORTATO });
      else (prova.vendite = prova.vendite || []).push({ data: m.data, quote: m.quote, incassato: m.importo, motivo: MOTIVO_IMPORTATO });
    }
    prova.acquisti.sort((a, b) => (a.data || "").localeCompare(b.data || ""));
    const conti = contaOperazioni(prova);
    if (!conti.valida || prova.acquisti.length === 0) {
      // Vendite di quote comprate prima del periodo esportato: non possiamo sapere quanto le avevi pagate
      problemi.push(`${infoTitolo(ticker).nome}: le vendite superano le quote comprate (forse alcuni acquisti sono prima del periodo esportato). Non l'ho importato.`);
      continue;
    }
    aggiunti += movimenti.length;
    if (nuova) posizioni.push(prova);
    else Object.assign(posizione, prova);
    posizione = posizioni.find((p) => p.ticker === ticker);
    if (conti.quote <= 1e-9) chiudiPosizione(posizione);   // venduto tutto: va nelle operazioni chiuse (app.js)
  }
  salvaPosizioni();
  salvaChiuse();
  salvaTesi();
  importazione = null;
  $("file-import").value = "";
  disegnaAnteprimaImport();
  $("annulla-import").hidden = false;
  const esito = $("esito-import");
  esito.textContent = `Fatto: aggiunti ${aggiunti} movimenti.` + (problemi.length ? " " + problemi.join(" ") : "") +
    " Controllali nelle pagine dei titoli (puoi modificarli come quelli scritti a mano).";
  esito.hidden = false;
  disegna();
}

function annullaImportazione() {
  if (!primaDellImportazione || !confirm("Tolgo tutti i movimenti dell'ultima importazione?")) return;
  const prima = JSON.parse(primaDellImportazione);
  posizioni = normalizza(prima.posizioni);
  chiuse = pulisciChiuse(prima.chiuse);
  tesi = pulisciTesi(prima.tesi);
  salvaPosizioni();
  salvaChiuse();
  salvaTesi();
  primaDellImportazione = null;
  $("annulla-import").hidden = true;
  $("esito-import").textContent = "Importazione annullata: i dati sono tornati come prima.";
  disegna();
}

function collegaImporta() {
  $("file-import").addEventListener("change", async () => {
    const file = $("file-import").files[0];
    const esito = $("esito-import");
    esito.hidden = true;
    importazione = null;
    if (file) {
      try {
        importazione = analizzaFileTr(await file.text());
      } catch (errore) {
        esito.textContent = errore.message;
        esito.hidden = false;
      }
    }
    disegnaAnteprimaImport();
  });
  $("conferma-import").onclick = importaMovimenti;
  $("annulla-import").onclick = annullaImportazione;
}
