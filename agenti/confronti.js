// agenti/confronti.js = gli strumenti di CONFRONTO della pagina Strumenti:
//   - "Contro il mercato": le mie azioni battono il FTSE All-World?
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
