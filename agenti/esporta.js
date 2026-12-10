// agenti/esporta.js = ESPORTARE portafoglio e diario, in CSV (per Excel/Numbers) e in PDF (da stampare o conservare).
//
// CSV: un file di testo a colonne. Lo scriviamo "all'italiana" (punto e virgola tra le colonne, virgola nei decimali),
// così Excel e Numbers in italiano lo aprono già in colonne. Due file:
//   - portafoglio-AAAA-MM-GG.csv  una riga per titolo che hai: quote, investito, prezzo medio, valore, guadagno
//   - diario-AAAA-MM-GG.csv       una riga per ogni acquisto e vendita (anche dei titoli venduti del tutto),
//                                 con il motivo e, per le vendite, il voto sulla tesi e l'errore
// PDF: niente librerie. Prepariamo un "rapporto" pulito (riepilogo, titoli, diario) e apriamo la stampa del
// dispositivo: da lì si sceglie "Salva come PDF" (computer) oppure, su iPad/iPhone, Condividi → Salva in File.
//
// I file contengono i tuoi dati personali VERI (anche con la modalità privacy accesa: li stai esportando tu).
// Restano sul dispositivo finché non li mandi tu da qualche parte.

// ---------- I numeri nel formato italiano, senza simbolo (per le colonne) ----------

function numeroCsv(numero, decimali = 2) {
  if (typeof numero !== "number" || !Number.isFinite(numero)) return "";
  return numero.toLocaleString("it-IT", { minimumFractionDigits: decimali, maximumFractionDigits: decimali, useGrouping: false });
}

// Una cella: se contiene ; " o un a capo va tra virgolette (e le virgolette interne si raddoppiano)
function cellaCsv(valore) {
  const testo = valore === null || valore === undefined ? "" : String(valore);
  return /[;"\n\r]/.test(testo) ? `"${testo.replace(/"/g, '""')}"` : testo;
}

function testoCsv(righe) {
  return righe.map((riga) => riga.map(cellaCsv).join(";")).join("\r\n") + "\r\n";
}

// ---------- Cosa c'è dentro ----------

// Una riga per titolo posseduto
function righePortafoglio() {
  const righe = [["Titolo", "Sigla", "ISIN", "Tipo", "Quote", "Investito (€)", "Prezzo medio (€)", "Prezzo attuale (€)",
    "Valore (€)", "Guadagno/perdita (€)", "Guadagno/perdita (%)", "Già incassato da vendite (€)"]];
  for (const p of posizioni) {
    const info = infoTitolo(p.ticker);
    const t = totali(p);
    const r = calcola(p);
    righe.push([info.nome, p.ticker, info.isin || "", info.tipo || "", numeroCsv(t.quote, 6), numeroCsv(t.investito),
      numeroCsv(t.prezzoMedio, 4), r ? numeroCsv(r.prezzo, 4) : "", r ? numeroCsv(r.valore) : "", r ? numeroCsv(r.gp) : "",
      r ? numeroCsv(r.gpPerc * 100) : "", numeroCsv(t.realizzato || 0)]);
  }
  return righe;
}

// Una riga per ogni operazione del diario (le più vecchie in alto: è più comodo in un foglio di calcolo)
function righeDiario() {
  const righe = [["Data", "Operazione", "Titolo", "Sigla", "Tipo", "Quote", "Importo (€)", "Prezzo per quota (€)",
    "Guadagno/perdita (€)", "Motivo", "La tesi era giusta?", "Errore principale", "Titolo venduto del tutto"]];
  for (const o of operazioniDiario().reverse()) {
    const vendita = o.tipo === "vendita";
    righe.push([o.data, vendita ? "Vendita" : "Acquisto", o.nome, o.ticker, o.tipoTitolo, numeroCsv(o.quote, 6),
      numeroCsv(o.importo), numeroCsv(o.prezzo, 4), vendita ? numeroCsv(o.guadagno) : "", o.motivo,
      vendita ? VOTI[o.vendita.voto] || "Non so ancora" : "", vendita && o.vendita.errore ? ERRORI[o.vendita.errore] || "" : "",
      o.chiusa ? "sì" : ""]);
  }
  return righe;
}

// ---------- Il file: scaricato oppure condiviso ----------

// Sull'iPad/iPhone con la dashboard aperta dalla schermata Home il "download" non c'è: usiamo Condividi
// (da lì: Salva in File, Mail, AirDrop...). Altrove il file si scarica nella cartella Download.
async function consegnaFile(nome, testo, tipo) {
  // Il "BOM" all'inizio dice a Excel che il file è in UTF-8: senza, le lettere accentate escono storte
  const file = new File(["﻿" + testo], nome, { type: tipo });
  const daHome = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (daHome && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: nome });
      return;
    } catch (errore) {
      if (errore && errore.name === "AbortError") return;   // hai chiuso Condividi: va bene così
    }
  }
  const collegamento = document.createElement("a");
  collegamento.href = URL.createObjectURL(file);
  collegamento.download = nome;
  document.body.appendChild(collegamento);
  collegamento.click();
  collegamento.remove();
  setTimeout(() => URL.revokeObjectURL(collegamento.href), 10000);
}

function esportaPortafoglioCsv() {
  if (posizioni.length === 0) return alert("Non hai ancora titoli nel portafoglio.");
  consegnaFile(`portafoglio-${oggiISO()}.csv`, testoCsv(righePortafoglio()), "text/csv");
}

function esportaDiarioCsv() {
  if (posizioni.length === 0 && chiuse.length === 0) return alert("Il diario è vuoto: non ci sono ancora acquisti né vendite.");
  consegnaFile(`diario-${oggiISO()}.csv`, testoCsv(righeDiario()), "text/csv");
}

// ---------- Il PDF: un rapporto da stampare ----------

// Una tabella semplice da una lista di righe (la prima è l'intestazione); colonneNumeri = quali allineare a destra
function tabellaRapporto(righe, colonneNumeri = []) {
  const tabella = crea("table", "tabella-rapporto");
  const testa = crea("tr");
  righe[0].forEach((t, i) => testa.appendChild(crea("th", colonneNumeri.includes(i) ? "destra" : "", t)));
  tabella.appendChild(crea("thead")).appendChild(testa);
  const corpo = tabella.appendChild(crea("tbody"));
  for (const riga of righe.slice(1)) {
    const tr = crea("tr");
    riga.forEach((t, i) => tr.appendChild(crea("td", colonneNumeri.includes(i) ? "destra" : "", t)));
    corpo.appendChild(tr);
  }
  return tabella;
}

function preparaRapporto() {
  const rapporto = $("rapporto-stampa");
  rapporto.innerHTML = "";
  rapporto.appendChild(crea("h1", "", "Il mio portafoglio"));
  rapporto.appendChild(crea("p", "sotto-rapporto", "Rapporto del " + new Date().toLocaleString("it-IT", { dateStyle: "long", timeStyle: "short" }) +
    (controllatiIl ? ` · prezzi controllati ${momento(controllatiIl)}` : "")));

  // Il riepilogo: valore, investito, guadagno
  let investito = 0, valore = 0, completo = true;
  for (const p of posizioni) {
    investito += totali(p).investito;
    const r = calcola(p);
    if (r) valore += r.valore;
    else completo = false;
  }
  if (posizioni.length) {
    const gp = valore - investito;
    rapporto.appendChild(crea("p", "riepilogo-rapporto", completo
      ? `Valore ${euro(valore)} · investito ${euro(investito)} · guadagno/perdita ${euro(gp, true)} (${percentuale(gp / investito)})`
      : `Investito ${euro(investito)} (manca il prezzo di qualche titolo)`));
  }

  rapporto.appendChild(crea("h2", "", "I miei titoli"));
  if (posizioni.length) {
    const righe = [["Titolo", "Quote", "Investito", "Prezzo medio", "Prezzo", "Valore", "Guadagno"]];
    for (const p of posizioni) {
      const t = totali(p), r = calcola(p);
      righe.push([infoTitolo(p.ticker).nome, quote(t.quote), euro(t.investito), euro(t.prezzoMedio), r ? euro(r.prezzo) : "–",
        r ? euro(r.valore) : "–", r ? `${euro(r.gp, true)} (${percentuale(r.gpPerc)})` : "–"]);
    }
    rapporto.appendChild(tabellaRapporto(righe, [1, 2, 3, 4, 5, 6]));
  } else {
    rapporto.appendChild(crea("p", "", "Nessun titolo nel portafoglio."));
  }

  rapporto.appendChild(crea("h2", "", "Diario delle operazioni"));
  const operazioni = operazioniDiario();
  if (operazioni.length) {
    const righe = [["Data", "Operazione", "Titolo", "Quote", "Importo", "Motivo e voto"]];
    for (const o of operazioni) {
      const vendita = o.tipo === "vendita";
      let nota = o.motivo || "—";
      if (vendita) {
        nota += ` · ${o.guadagno >= 0 ? "guadagno" : "perdita"} ${euro(o.guadagno, true)} · tesi giusta? ${VOTI[o.vendita.voto] || "non so ancora"}`;
        if (o.vendita.errore) nota += ` · errore: ${ERRORI[o.vendita.errore] || ""}`;
      }
      if (o.chiusa) nota += " · titolo venduto del tutto";
      righe.push([dataBreve(o.data), vendita ? "Vendita" : "Acquisto", o.nome, quote(o.quote), euro(o.importo), nota]);
    }
    rapporto.appendChild(tabellaRapporto(righe, [3, 4]));
  } else {
    rapporto.appendChild(crea("p", "", "Nessuna operazione."));
  }
  rapporto.appendChild(crea("p", "piede-rapporto", "Dati inseriti a mano e prezzi pubblici (Yahoo Finance): " +
    "non è un documento ufficiale né consulenza finanziaria."));
}

function esportaPdf() {
  // Nel rapporto i numeri veri, anche con la modalità privacy accesa
  senzaPrivacy(preparaRapporto);
  document.body.classList.add("in-stampa");
  // Dopo la stampa (o se la annulli) la pagina torna com'era
  // (con un attimo di attesa: su iPad la stampa "fotografa" la pagina mentre si apre)
  window.addEventListener("afterprint", () => setTimeout(() => {
    document.body.classList.remove("in-stampa");
    $("rapporto-stampa").innerHTML = "";
  }, 1000), { once: true });
  window.print();
}

function collegaEsporta() {
  $("esporta-portafoglio-csv").onclick = esportaPortafoglioCsv;
  $("esporta-diario-csv").onclick = esportaDiarioCsv;
  $("esporta-pdf").onclick = esportaPdf;
}
