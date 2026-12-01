// agenti/profilo.js = la parte della pagina del BIOGRAFO: chi è l'azienda.
// Nella pagina di un titolo mostra cosa fa l'azienda (da Wikipedia, o la descrizione scritta a mano
// per gli ETF), il settore, la sede, da quando è in Borsa, il sito e la capitalizzazione.
// I dati li prepara una volta a settimana scripts/agenti/profilo.py: qui li disegniamo soltanto.

// "DE" → "Germania": il nome del paese lo sa già il browser, in italiano
function nomePaese(sigla) {
  try {
    return new Intl.DisplayNames(["it"], { type: "region" }).of(sigla) || sigla;
  } catch (errore) {
    return sigla;
  }
}

// Il nome della Borsa come lo scrive Finnhub ("NASDAQ NMS - GLOBAL MARKET") → un nome breve
function nomeBorsa(testo) {
  if (/nasdaq/i.test(testo)) return "Nasdaq";
  if (/new york/i.test(testo)) return "Borsa di New York";
  if (/otc/i.test(testo)) return "fuori listino (OTC)";
  return testo;
}

function disegnaProfilo() {
  const scheda = analisi.titoli[tickerAperto] || {};
  const p = scheda.profilo;
  $("sezione-profilo").hidden = !p;
  if (!p) return;
  const etf = scheda.tipo === "ETF";

  $("profilo-descrizione").textContent = p.descrizione ||
    "La descrizione non è ancora disponibile: arriverà con uno dei prossimi giri degli agenti.";

  // I numeri: si vede solo quello che la fonte ha dato
  const griglia = $("numeri-profilo");
  griglia.innerHTML = "";
  if (p.settore || p.industria) aggiungiDato(griglia, "Settore", p.settore || p.industria, "", p.settore && p.industria ? p.industria : "");
  if (p.paese) aggiungiDato(griglia, "Sede", nomePaese(p.paese));
  if (p.quotataDal) aggiungiDato(griglia, "In Borsa dal", p.quotataDal, "", p.borsa ? nomeBorsa(p.borsa) : "");
  if (p.capitalizzazione) aggiungiDato(griglia, "Capitalizzazione", capitalizzazione(p.capitalizzazione / 1000), "", "valore di tutte le azioni (indicativo)");
  if (p.sito) {
    // Il sito è un link: lo costruiamo a mano (aggiungiDato scrive solo testo)
    aggiungiDato(griglia, "Sito", "");
    const link = crea("a", "", p.sito.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, ""));
    link.href = p.sito;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    griglia.lastElementChild.querySelector("dd").appendChild(link);
  }
  griglia.hidden = griglia.children.length === 0;

  // Da dove guadagna: le fonti gratuite non lo danno, diciamo dove trovarlo
  $("profilo-ricavi").hidden = etf;

  // La fonte della descrizione (con il link alla pagina di Wikipedia, se c'è)
  const fonte = $("fonte-profilo");
  fonte.innerHTML = "";
  const parti = [];
  if (p.descrizione && p.fonteDescrizione) parti.push(p.fonteDescrizione === "data/titoli.json" ? "descrizione scritta a mano" : p.fonteDescrizione);
  if (p.industria || p.paese || p.sito) parti.push("profilo Finnhub (della quotazione americana)");
  if (parti.length) fonte.append("Fonte: " + parti.join(", ") + " · aggiornato " + (p.aggiornato ? dataBreve(p.aggiornato) : "–"));
  if (p.linkDescrizione) {
    const link = crea("a", "", "Leggi su Wikipedia");
    link.href = p.linkDescrizione;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    fonte.append(" · ", link);
  }
}

// ---------- Il confronto con i concorrenti ----------
// Una piccola tabella: l'azienda e i suoi concorrenti (scelti da Finnhub: stesso settore) con P/E,
// crescita degli utili e margine netto. In fondo la mediana del gruppo, il "valore di mezzo".

function mediana(valori) {
  const ordinati = valori.filter((v) => typeof v === "number").sort((a, b) => a - b);
  if (ordinati.length === 0) return null;
  const mezzo = Math.floor(ordinati.length / 2);
  return ordinati.length % 2 ? ordinati[mezzo] : (ordinati[mezzo - 1] + ordinati[mezzo]) / 2;
}

function disegnaConcorrenti() {
  const scheda = analisi.titoli[tickerAperto] || {};
  const elenco = (scheda.concorrenti || {}).elenco || [];
  $("sezione-concorrenti").hidden = elenco.length === 0;
  if (elenco.length === 0) return;

  const f = scheda.fondamentali || {};
  const righe = [
    { nome: scheda.nome, sigla: scheda.usa || "", pe: f.pe > 0 ? f.pe : null, crescitaUtili: f.crescitaUtiliAnno, margineNetto: f.margineNetto, questa: true },
    ...elenco.map((c) => ({ ...c, nome: c.nome || c.sigla })),
  ];
  const corpo = intestaTabella($("tabella-concorrenti"), [["Azienda", ""], ["P/E", "destra"], ["Utili 12 mesi", "destra"], ["Margine netto", "destra"]]);
  const cella = (valore, crea2, colore = false) => {
    const td = crea("td", "destra numero", typeof valore === "number" ? crea2(valore) : "–");
    if (colore && typeof valore === "number") td.classList.add(classeColore(valore));
    return td;
  };
  for (const r of righe) {
    const riga = corpo.insertRow();
    if (r.questa) riga.className = "scelta";
    // Le aziende che seguiamo già hanno una loro pagina: toccandole si apre
    else if (r.ticker && analisi.titoli[r.ticker]) {
      riga.className = "si-tocca";
      riga.onclick = () => vaiAlTitolo(r.ticker);
    }
    const nome = crea("td", "nome-cella");
    nome.append(crea("b", "", r.nome));
    if (r.sigla && r.sigla !== r.nome) nome.append(crea("span", "motivo-tesi", r.questa ? "questa azienda" : r.sigla));
    else if (r.questa) nome.append(crea("span", "motivo-tesi", "questa azienda"));
    riga.append(nome, cella(r.pe, (v) => numeroIt(v)), cella(r.crescitaUtili, (v) => percUno(v, true), true), cella(r.margineNetto, (v) => percUno(v)));
  }
  // La mediana dei soli concorrenti: un termine di paragone per l'azienda
  const riga = corpo.insertRow();
  riga.className = "riga-mediana";
  riga.append(crea("td", "nome-cella tenue", "Mediana dei concorrenti"),
    cella(mediana(elenco.map((c) => c.pe)), (v) => numeroIt(v)),
    cella(mediana(elenco.map((c) => c.crescitaUtili)), (v) => percUno(v, true)),
    cella(mediana(elenco.map((c) => c.margineNetto)), (v) => percUno(v)));

  const c = scheda.concorrenti;
  $("fonte-concorrenti").textContent = `Fonte: ${c.fonte || "Finnhub"} (concorrenti dello stesso settore, quotati in America) · aggiornato ${dataBreve(c.aggiornato)}`;
}
