// agenti/confronti.js = gli strumenti di CONFRONTO della pagina Strumenti:
//   - "Contro il mercato": le mie azioni battono il FTSE All-World?
//   - "Inflazione": il guadagno reale del portafoglio, al netto dell'inflazione dell'area euro
//   - "Settori": quali settori salgono e quali scendono, con gli ETF settoriali (dati pubblici, data/mercato.json)
// I conti si fanno qui, nel browser, con i TUOI acquisti e vendite: non escono dal dispositivo.
// I prezzi sono quelli dei file dei grafici (data/grafici/<sigla>.json, 5 anni di chiusure di Yahoo).

const SIGLA_INDICE_MONDO = "VWCE.DE";     // l'ETF del FTSE All-World: il metro di paragone (come per lo statistico)

// La chiusura di un giorno (o dell'ultimo giorno di Borsa prima). storia = { giorni: [...], chiusura: [...] }
// Ricerca "a metà" (binaria): le liste sono lunghe, così è veloce.
function chiusuraAl(storia, giorno) {
  const giorni = storia.giorni;
  let basso = 0, alto = giorni.length - 1, trovato = -1;
  while (basso <= alto) {
    const mezzo = (basso + alto) >> 1;
    if (giorni[mezzo] <= giorno) { trovato = mezzo; basso = mezzo + 1; } else alto = mezzo - 1;
  }
  // Prima del primo giorno: usiamo il primo prezzo che c'è (succede solo per acquisti più vecchi di 5 anni)
  for (let i = Math.max(trovato, 0); i < giorni.length; i++) if (storia.chiusura[i] > 0) return storia.chiusura[i];
  return null;
}

// ---------- Contro il mercato: il "gemello" ----------
// Per ogni acquisto il gemello compra l'ETF del FTSE All-World con gli stessi euro, lo stesso giorno.
// Per ogni vendita il gemello vende la stessa PARTE (se vendi metà delle quote, il gemello vende metà delle sue).
// Risultato = valore di oggi + incassato dalle vendite − investito negli acquisti (per te e per il gemello).

function gemello(posizione, indice) {
  const eventi = [
    ...posizione.acquisti.map((a) => ({ tipo: "acquisto", data: a.data || "", a })),
    ...(posizione.vendite || []).map((v) => ({ tipo: "vendita", data: v.data || "", v })),
  ].sort((x, y) => x.data.localeCompare(y.data) || (x.tipo === "acquisto" ? -1 : 1));
  let quote = 0, quoteGemello = 0, investito = 0, incassato = 0, incassatoGemello = 0, primo = null;
  for (const e of eventi) {
    const prezzoIndice = chiusuraAl(indice, e.data || "0000");
    if (!prezzoIndice) return null;
    if (e.tipo === "acquisto") {
      quote += e.a.quote;
      quoteGemello += e.a.investito / prezzoIndice;
      investito += e.a.investito;
      if (!primo || e.data < primo) primo = e.data;
    } else {
      const parte = quote > 0 ? Math.min(e.v.quote / quote, 1) : 0;
      incassato += e.v.incassato;
      incassatoGemello += quoteGemello * parte * prezzoIndice;
      quote -= e.v.quote;
      quoteGemello -= quoteGemello * parte;
    }
  }
  const c = calcola(posizione);
  const valore = c ? c.valore : null;
  const valoreGemello = quoteGemello * indice.chiusura[indice.chiusura.length - 1];
  return {
    investito, primo,
    mio: valore === null ? null : valore + incassato - investito,
    suo: valoreGemello + incassatoGemello - investito,
  };
}

// L'andamento nel tempo: giorno per giorno, il valore delle tue azioni e quello del loro gemello.
// Le vendite tolgono quote a entrambi (il gemello vende la stessa parte), come nel conto qui sopra.
function serieConfronto(posizioniAzioni, storie, indice) {
  const inizio = posizioniAzioni.flatMap((p) => p.acquisti.map((a) => a.data || "")).filter(Boolean).sort()[0];
  if (!inizio) return null;
  const giorni = indice.giorni.filter((g) => g >= inizio);
  const punti = { mio: [], suo: [], investito: [] };
  // Per ogni titolo: gli eventi in ordine, consumati man mano che passano i giorni
  const stati = posizioniAzioni.map((p) => ({
    p, storia: storie[p.ticker], quote: 0, gemello: 0, investito: 0, posto: 0,
    eventi: [...p.acquisti.map((a) => ({ data: a.data || "", a })), ...(p.vendite || []).map((v) => ({ data: v.data || "", v }))]
      .sort((x, y) => x.data.localeCompare(y.data) || (x.a ? -1 : 1)),
  }));
  for (const giorno of giorni) {
    let mio = 0, suo = 0, investito = 0;
    const prezzoIndice = chiusuraAl(indice, giorno);
    for (const s of stati) {
      while (s.posto < s.eventi.length && s.eventi[s.posto].data <= giorno) {
        const e = s.eventi[s.posto++];
        const prezzoGiorno = chiusuraAl(indice, e.data);
        if (e.a) {
          s.quote += e.a.quote;
          s.gemello += e.a.investito / prezzoGiorno;
          s.investito += e.a.investito;
        } else {
          const parte = s.quote > 0 ? Math.min(e.v.quote / s.quote, 1) : 0;
          s.investito -= s.investito * parte;     // il costo delle quote vendute (prezzo medio)
          s.quote -= e.v.quote;
          s.gemello -= s.gemello * parte;
        }
      }
      if (s.quote <= 0 && s.gemello <= 0) continue;
      const prezzo = chiusuraAl(s.storia, giorno);
      if (!prezzo) continue;
      mio += s.quote * prezzo;
      suo += s.gemello * prezzoIndice;
      investito += s.investito;
    }
    const tempo = new Date(giorno + "T12:00:00Z").getTime();
    punti.mio.push([tempo, mio]);
    punti.suo.push([tempo, suo]);
    punti.investito.push([tempo, investito]);
  }
  return punti;
}

async function disegnaConfrontoMercato() {
  const frase = $("frase-confronto");
  const grafico = $("grafico-confronto");
  const area = $("tabella-confronto");
  const azioni = posizioni.filter((p) => infoTitolo(p.ticker).tipo !== "ETF");
  if (azioni.length === 0) {
    frase.textContent = "Non hai ancora azioni nel portafoglio: quando ne avrai, qui vedrai se fanno meglio o peggio del FTSE All-World.";
    grafico.innerHTML = area.innerHTML = "";
    return;
  }
  frase.textContent = "Sto caricando i prezzi…";
  const indice = await caricaGrafico(SIGLA_INDICE_MONDO);
  const storie = {};
  for (const p of posizioni) storie[p.ticker] = await caricaGrafico(p.ticker);
  if (strumenti.scelto !== "mercato") return;     // nel frattempo hai cambiato strumento
  grafico.innerHTML = area.innerHTML = "";
  if (!indice) {
    frase.textContent = "I prezzi del FTSE All-World arriveranno con il prossimo giro degli agenti.";
    return;
  }

  // La tabella: un titolo per riga, poi il totale delle azioni e quello di tutto il portafoglio
  const righe = posizioni.map((p) => ({ p, azione: infoTitolo(p.ticker).tipo !== "ETF", g: gemello(p, indice) })).filter((r) => r.g);
  const somma = (lista) => lista.reduce((t, r) => ({
    investito: t.investito + r.g.investito,
    mio: t.mio === null || r.g.mio === null ? null : t.mio + r.g.mio,
    suo: t.suo + r.g.suo,
  }), { investito: 0, mio: 0, suo: 0 });
  const totAzioni = somma(righe.filter((r) => r.azione));
  const totTutto = somma(righe);

  if (totAzioni.mio === null) frase.textContent = "Manca il prezzo di qualche azione: riprova dopo il prossimo aggiornamento dei prezzi.";
  else {
    const differenza = totAzioni.mio - totAzioni.suo;
    frase.textContent = `Le tue azioni: ${euro(totAzioni.mio, true)} (${percUno(totAzioni.mio / totAzioni.investito, true)} sull'investito). ` +
      `Con gli stessi soldi, negli stessi giorni, nel FTSE All-World: ${euro(totAzioni.suo, true)} (${percUno(totAzioni.suo / totAzioni.investito, true)}). ` +
      (Math.abs(differenza) < 1 ? "Finora sono pari." : `Finora le tue azioni hanno fatto ${differenza > 0 ? "meglio" : "peggio"} di ${euro(Math.abs(differenza))}.`);
  }

  const serie = serieConfronto(azioni, storie, indice);
  if (serie && serie.mio.length > 1) {
    graficoStrumento(grafico, [
      { nome: "Le mie azioni", classe: "medio", punti: serie.mio },
      { nome: "Il gemello nel FTSE All-World", classe: "confronto", punti: serie.suo },
      { nome: "Investito", classe: "versato", tratteggiata: true, punti: serie.investito },
    ], { zero: false, testoY: euroCompatto, descrizione: "Valore delle mie azioni e del loro gemello nel FTSE All-World",
         testoX: (x) => new Date(x).toLocaleDateString("it-IT", { month: "short", year: "2-digit" }) });
  }

  const tabella = crea("table", "tabella");
  const corpo = intestaTabella(tabella, [["Titolo", ""], ["Io", "destra"], ["Mercato", "destra"], ["Differenza", "destra"]]);
  const aggiungi = (nome, dal, t, classe = "") => {
    const riga = corpo.insertRow();
    if (classe) riga.className = classe;
    const differenza = t.mio === null ? null : t.mio - t.suo;
    const cellaEuro = (valore) => {
      const cella = crea("td", "numero destra " + (valore === null ? "" : classeColore(valore)), valore === null ? "–" : (valore > 0 ? "+" : "") + euroTondo.format(valore));
      if (valore !== null && t.investito > 0) cella.appendChild(crea("small", "", percUno(valore / t.investito, true)));
      return cella;
    };
    // Sotto il nome: da quando e quanto hai investito
    const cellaNome = crea("td", "nome-cella", nome);
    cellaNome.appendChild(crea("small", "tenue", (dal ? "dal " + dataBreve(dal) + " · " : "") + euro(t.investito) + " investiti"));
    riga.append(cellaNome, cellaEuro(t.mio), cellaEuro(t.suo), cellaEuro(differenza));
  };
  for (const r of righe.filter((x) => x.azione)) aggiungi(nomeCorto(r.p.ticker), r.g.primo, r.g);
  aggiungi("Tutte le azioni", "", totAzioni, "riga-totale");
  for (const r of righe.filter((x) => !x.azione)) aggiungi(nomeCorto(r.p.ticker), r.g.primo, r.g);
  aggiungi("Tutto il portafoglio", "", totTutto, "riga-totale");
  const scorri = crea("div", "scorri");
  scorri.appendChild(tabella);
  area.appendChild(scorri);
  area.appendChild(crea("p", "avvertenza",
    "Io = il risultato dei tuoi titoli; Mercato = quello del gemello nel FTSE All-World. " +
    "Risultato = valore di oggi + incassato dalle vendite − investito, in euro e in % dell'investito. Prezzi di chiusura di Xetra (Yahoo). " +
    "I dividendi incassati dalle azioni non sono contati, mentre l'ETF li reinveste nel prezzo: il confronto è un po' severo con le azioni. " +
    "Su pochi mesi il risultato dice poco: conta il confronto su anni. I titoli venduti del tutto non ci sono."));
}

// ---------- Il portafoglio contro l'inflazione ----------
// Ogni movimento di soldi si porta in "euro di oggi" con l'indice dei prezzi dell'area euro (Eurostat, 2015 = 100):
//   euro di oggi = euro di allora × indice dell'ultimo mese ÷ indice del mese del movimento
// Guadagno nominale = valore di oggi + incassato − investito            (vendite comprese)
// Guadagno reale    = valore di oggi + incassato in euro di oggi − investito in euro di oggi
// I mesi più recenti dell'ultimo indice pubblicato (Eurostat lo pubblica dopo circa due settimane) contano come oggi.

function fattoreInflazione(indice, giorno) {
  const mese = (giorno || "").slice(0, 7);
  const valore = indice.mesi[mese];
  const ultimo = indice.mesi[indice.ultimo];
  if (!mese || mese >= indice.ultimo) return 1;
  // Un mese prima del 2015 (non c'è nell'indice): usiamo il primo che c'è
  return ultimo / (valore || Object.values(indice.mesi)[0]);
}

function realeDi(posizione, indice) {
  let investito = 0, investitoOggi = 0, incassato = 0, incassatoOggi = 0, primo = null;
  for (const a of posizione.acquisti) {
    investito += a.investito;
    investitoOggi += a.investito * fattoreInflazione(indice, a.data);
    if (a.data && (!primo || a.data < primo)) primo = a.data;
  }
  for (const v of posizione.vendite || []) {
    incassato += v.incassato;
    incassatoOggi += v.incassato * fattoreInflazione(indice, v.data);
  }
  const c = calcola(posizione);
  const valore = c ? c.valore : null;
  return {
    investito, investitoOggi, primo,
    nominale: valore === null ? null : valore + incassato - investito,
    reale: valore === null ? null : valore + incassatoOggi - investitoOggi,
  };
}

async function disegnaInflazione() {
  const frase = $("frase-inflazione");
  const numeri = $("numeri-inflazione");
  const area = $("tabella-inflazione");
  numeri.innerHTML = area.innerHTML = "";
  if (posizioni.length === 0) {
    frase.textContent = "Non hai ancora titoli nel portafoglio.";
    return;
  }
  frase.textContent = "Sto caricando l'indice dei prezzi…";
  await caricaDatiMercato();
  if (strumenti.scelto !== "inflazione") return;
  const indice = ((datiMercato || {}).lento || {}).prezziEuro;
  if (!indice || !indice.mesi || !indice.ultimo) {
    frase.textContent = "L'indice dei prezzi di Eurostat arriverà con il prossimo giro degli agenti.";
    return;
  }
  const righe = posizioni.map((p) => ({ p, r: realeDi(p, indice) }));
  const tot = righe.reduce((t, { r }) => ({
    investito: t.investito + r.investito, investitoOggi: t.investitoOggi + r.investitoOggi,
    nominale: t.nominale === null || r.nominale === null ? null : t.nominale + r.nominale,
    reale: t.reale === null || r.reale === null ? null : t.reale + r.reale,
    primo: !t.primo || (r.primo && r.primo < t.primo) ? r.primo : t.primo,
  }), { investito: 0, investitoOggi: 0, nominale: 0, reale: 0, primo: null });

  const meseLungo = (mese) => new Date(mese + "-15").toLocaleDateString("it-IT", { month: "long", year: "numeric" });
  const inflazionePeriodo = tot.primo ? fattoreInflazione(indice, tot.primo) - 1 : 0;
  if (tot.nominale === null) frase.textContent = "Manca il prezzo di qualche titolo: riprova dopo il prossimo aggiornamento dei prezzi.";
  else {
    frase.textContent = `Dal tuo primo acquisto (${dataBreve(tot.primo)}) i prezzi dell'area euro sono saliti del ${percUno(inflazionePeriodo)}. ` +
      `I ${euro(tot.investito)} che hai investito valgono come ${euro(tot.investitoOggi)} di oggi. ` +
      (tot.reale >= 0 ? `Al netto dell'inflazione il portafoglio ha guadagnato ${euro(tot.reale)}` +
        (tot.reale < tot.nominale ? `, contro ${euro(tot.nominale)} senza contare l'inflazione.` : ".")
        : `Al netto dell'inflazione il portafoglio è in perdita di ${euro(-tot.reale)}` +
          (tot.nominale >= 0 ? `, anche se senza contare l'inflazione è in guadagno di ${euro(tot.nominale)}.` : "."));
    const riga = crea("div", "numeri-ipotesi");
    const cella = (etichetta, valore, nota, classe) => {
      const c = crea("div", "numero-ipotesi");
      c.append(crea("span", "etichetta", etichetta), crea("b", classe, valore));
      if (nota) c.appendChild(crea("small", classe, nota));
      return c;
    };
    riga.append(cella("Inflazione nel periodo", percUno(inflazionePeriodo, true), "dal " + dataBreve(tot.primo), ""),
      cella("Guadagno nominale", euro(tot.nominale, true), percUno(tot.nominale / tot.investito, true), classeColore(tot.nominale)),
      cella("Guadagno reale", euro(tot.reale, true), percUno(tot.reale / tot.investitoOggi, true), classeColore(tot.reale)));
    numeri.appendChild(riga);
  }

  const tabella = crea("table", "tabella");
  const corpo = intestaTabella(tabella, [["Titolo", ""], ["Nominale", "destra"], ["Reale", "destra"]]);
  const aggiungi = (nome, r, classe = "") => {
    const riga = corpo.insertRow();
    if (classe) riga.className = classe;
    const cellaNome = crea("td", "nome-cella", nome);
    cellaNome.appendChild(crea("small", "tenue", `${euro(r.investito)} investiti = ${euro(r.investitoOggi)} di oggi`));
    const cellaEuro = (valore, base) => {
      const cella = crea("td", "numero destra " + (valore === null ? "" : classeColore(valore)), valore === null ? "–" : euro(valore, true));
      if (valore !== null && base > 0) cella.appendChild(crea("small", "", percUno(valore / base, true)));
      return cella;
    };
    riga.append(cellaNome, cellaEuro(r.nominale, r.investito), cellaEuro(r.reale, r.investitoOggi));
  };
  for (const { p, r } of righe) aggiungi(nomeCorto(p.ticker), r);
  aggiungi("Tutto il portafoglio", tot, "riga-totale");
  const scorri = crea("div", "scorri");
  scorri.appendChild(tabella);
  area.appendChild(scorri);
  const annua = ((datiMercato.lento || {}).inflazioneEuro || {});
  area.appendChild(crea("p", "avvertenza",
    `Indice dei prezzi al consumo dell'area euro (Eurostat, ${indice.base}), ultimo mese pubblicato: ${meseLungo(indice.ultimo)}; ` +
    "i movimenti dei mesi successivi contano già come euro di oggi. " +
    (typeof annua.valore === "number" ? `Inflazione dell'ultimo anno: ${numeroIt(annua.valore, 1)}% (${meseLungo(annua.mese)}). ` : "") +
    "Reale in % = guadagno reale ÷ investito in euro di oggi. È l'inflazione media dell'area euro: quella che senti tu può essere diversa. " +
    "I titoli venduti del tutto non ci sono."));
}

// ---------- Quali settori salgono e quali scendono ----------
// I numeri li prepara scripts/aggiorna_mercato.py a ogni giro (11 ETF settoriali e il FTSE All-World).
// Qui li mettiamo in fila dal migliore al peggiore, per il periodo che scegli.

const PERIODI_SETTORI = [
  ["oggi", "Oggi"], ["settimana", "1S"], ["mese", "1M"], ["treMesi", "3M"], ["anno", "Da gennaio"], ["unAnno", "1A"],
];

function disegnaSettori() {
  const periodo = PERIODI_SETTORI.some(([k]) => k === (strumenti.settori || {}).periodo) ? strumenti.settori.periodo : "mese";
  const selettore = $("periodo-settori");
  selettore.innerHTML = "";
  for (const [chiave, nome] of PERIODI_SETTORI) {
    const pulsante = crea("button", chiave === periodo ? "attivo" : "", nome);
    pulsante.type = "button";
    pulsante.onclick = () => { strumenti.settori = { periodo: chiave }; salvaStrumenti(); disegnaSettori(); };
    selettore.appendChild(pulsante);
  }
  caricaDatiMercato().then(() => {
    if (strumenti.scelto === "settori") disegnaBarreSettori(periodo);
  });
}

function disegnaBarreSettori(periodo) {
  const area = $("barre-settori");
  area.innerHTML = "";
  const elenco = (((datiMercato || {}).settori || {}).elenco || []).filter((e) => typeof e[periodo] === "number");
  if (elenco.length === 0) {
    area.appendChild(crea("p", "vuoto", "I prezzi degli ETF settoriali arriveranno con il prossimo aggiornamento dei prezzi."));
    $("nota-settori").textContent = "";
    return;
  }
  elenco.sort((a, b) => b[periodo] - a[periodo]);
  // I settori delle tue azioni (dal settore che gli agenti scrivono nella scheda di ogni titolo)
  const miei = {};
  for (const p of posizioni) {
    const settore = (analisi.titoli[p.ticker] || {}).settore;
    if (settore && infoTitolo(p.ticker).tipo !== "ETF") (miei[settore] = miei[settore] || []).push(nomeCorto(p.ticker));
  }
  const massimo = Math.max(...elenco.map((e) => Math.abs(e[periodo])), 0.001);
  for (const e of elenco) {
    const riga = crea("div", "riga-settore" + (e.riferimento ? " riferimento" : ""));
    const nome = crea("div", "nome-settore", e.settore);
    if (miei[e.settore]) nome.appendChild(crea("small", "", "i tuoi: " + miei[e.settore].join(", ")));
    else if (e.riferimento) nome.appendChild(crea("small", "", "metro di paragone"));
    const barra = crea("div", "barra-settore");
    const pezzo = crea("span", e[periodo] >= 0 ? "sale" : "scende");
    const quota = Math.abs(e[periodo]) / massimo * 50;      // metà barra = il settore che si è mosso di più
    pezzo.style.width = quota.toFixed(1) + "%";
    pezzo.style.left = (e[periodo] >= 0 ? 50 : 50 - quota).toFixed(1) + "%";
    barra.appendChild(pezzo);
    const valore = crea("div", "numero valore-settore " + classeColore(e[periodo]), testoVariazione(e[periodo]));
    riga.title = `${e.nome} (${e.sigla}) · ${euro(e.prezzo)} al ${dataBreve(e.giorno)}`;
    riga.append(nome, barra, valore);
    area.appendChild(riga);
  }
  const quando = (datiMercato.settori || {}).aggiornato;
  $("nota-settori").textContent = "ETF: Xtrackers MSCI World di ogni settore (per l'immobiliare iShares Developed Markets Property Yield) " +
    "e Vanguard FTSE All-World, prezzi di Xetra da Yahoo Finance" + (quando ? `, aggiornati ${momento(quando)}` : "") + ". " +
    "\"Da gennaio\" = dall'ultima chiusura dell'anno scorso. Un settore che è salito molto non continua per forza a salire, " +
    "e uno sceso molto non risale per forza: è una fotografia del passato.";
}
