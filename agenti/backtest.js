// agenti/backtest.js = la PROVA DEL CACCIATORE sul passato, nella pagina Strumenti.
// I conti li fa scripts/agenti/backtest.py (due volte al giorno, con i prezzi dei grafici): qui li mostriamo.
// Domanda: "se negli ultimi anni avessi seguito i criteri del cacciatore, come sarebbe andata?"
// Racconta il passato: non promette niente sul futuro e non dice cosa comprare.

const ORIZZONTI_BACKTEST = [["seiMesi", "Dopo 6 mesi"], ["unAnno", "Dopo un anno"]];

function disegnaBacktest() {
  const b = analisi.backtest;
  const scelto = ORIZZONTI_BACKTEST.some(([k]) => k === (strumenti.backtest || {}).orizzonte) ? strumenti.backtest.orizzonte : "unAnno";
  const selettore = $("orizzonte-backtest");
  selettore.innerHTML = "";
  for (const [chiave, nome] of ORIZZONTI_BACKTEST) {
    const pulsante = crea("button", chiave === scelto ? "attivo" : "", nome);
    pulsante.type = "button";
    pulsante.onclick = () => { strumenti.backtest = { orizzonte: chiave }; salvaStrumenti(); disegnaBacktest(); };
    selettore.appendChild(pulsante);
  }
  const frase = $("frase-backtest"), tabella = $("tabella-backtest"), esempi = $("esempi-backtest");
  tabella.innerHTML = esempi.innerHTML = "";
  if (!b || !b.gruppi) {
    frase.textContent = "La prova sul passato arriverà con il prossimo giro degli agenti.";
    return;
  }
  const [calo, conti] = b.gruppi;
  const r = calo[scelto];
  const quando = scelto === "unAnno" ? "un anno dopo" : "sei mesi dopo";
  frase.textContent = !r ? "Non ci sono ancora abbastanza segnali con il futuro già noto." :
    `Dal ${dataBreve(b.da)} al ${dataBreve(b.a)} il criterio del calo (−${Math.round(b.caloMinimo * 100)}% dal massimo dell'anno) ` +
    `ha dato ${calo.segnali} segnali sulle ${b.azioni} azioni della watchlist. ` +
    `${r.segnali} hanno già ${quando === "un anno dopo" ? "un anno" : "sei mesi"} di futuro: ${quando} erano in media a ${percUno(r.media, true)} ` +
    `(metà sopra ${percUno(r.mediana, true)}), ` +
    (r.mondo !== null ? `contro ${percUno(r.mondo, true)} del FTSE All-World negli stessi mesi ` : "") +
    (r.lista !== null ? `e ${percUno(r.lista, true)} della media di tutte le azioni della lista. ` : ". ") +
    (r.meglioDelMondo !== null ? `Hanno fatto meglio del FTSE All-World ${Math.round(r.meglioDelMondo * 10)} volte su 10.` : "");

  // La tabella: una colonna per gruppo di criteri
  const t = crea("table", "tabella tabella-backtest");
  const corpo = intestaTabella(t, [["", ""], ["Solo il calo", "destra"], ["Calo + conti *", "destra"]]);
  const valore = (g, chiave, forma) => {
    const v = g[scelto] ? g[scelto][chiave] : null;
    return v === null || v === undefined ? "–" : forma(v);
  };
  const percento = (v) => percUno(v, true);
  const quota = (v) => Math.round(v * 100) + "%";
  const righe = [
    ["Segnali con il futuro noto", "segnali", (v) => String(v), ""],
    ["Risultato medio", "media", percento, "colore"],
    ["Risultato a metà (mediana)", "mediana", percento, "colore"],
    ["Quante volte in guadagno", "inGuadagno", quota, ""],
    ["FTSE All-World, stessi mesi", "mondo", percento, "colore"],
    ["Tutte le azioni della lista, stessi mesi", "lista", percento, "colore"],
    ["Quante volte meglio del FTSE All-World", "meglioDelMondo", quota, ""],
  ];
  for (const [nome, chiave, forma, colore] of righe) {
    const riga = corpo.insertRow();
    riga.appendChild(crea("td", "", nome));
    for (const g of [calo, conti]) {
      const v = g[scelto] ? g[scelto][chiave] : null;
      riga.appendChild(crea("td", "numero destra " + (colore && typeof v === "number" ? classeColore(v) : ""), valore(g, chiave, forma)));
    }
  }
  const scorri = crea("div", "scorri");
  scorri.appendChild(t);
  tabella.appendChild(scorri);
  tabella.appendChild(crea("p", "nota-barra", b.conConti > 0
    ? `* Calo + utili in crescita (ultimi 4 trimestri contro i 4 prima) + azienda in utile, con i conti trimestrali di Finnhub: ` +
      `numeri approssimati, noti per ${b.conConti} segnali su ${calo.segnali}. I giudizi degli analisti del passato non si trovano gratis: non sono provati.`
    : "* Calo + utili in crescita + azienda in utile: la storia dei conti di Finnhub arriverà con il prossimo giro degli agenti. " +
      "I giudizi degli analisti del passato non si trovano gratis: non sono provati."));

  // Gli ultimi segnali, dal più recente
  esempi.appendChild(crea("h3", "titoletto", "Gli ultimi segnali di cui si sa com'è andata"));
  const te = crea("table", "tabella");
  const ce = intestaTabella(te, [["Azione", ""], ["6 mesi", "destra"], ["1 anno", "destra"]]);
  const testoConti = (e) => e.utili === null || e.conti === null ? "conti non noti"
    : e.utili && e.conti ? "utili e conti buoni" : !e.conti ? "in perdita" : "utili in calo";
  for (const e of b.esempi || []) {
    const riga = ce.insertRow();
    const nome = crea("td", "nome-cella", (analisi.titoli[e.sigla] || {}).nome ? nomeCorto(e.sigla) : e.sigla);
    nome.appendChild(crea("small", "tenue", `${dataBreve(e.giorno)} · ${percUno(e.calo, true)} dal massimo · ${testoConti(e)}`));
    riga.appendChild(nome);
    for (const chiave of ["seiMesi", "unAnno"]) {
      const v = e[chiave];
      const cella = crea("td", "numero destra " + (v ? classeColore(v.titolo) : "tenue"), v ? percUno(v.titolo, true) : "in corso");
      if (v && v.mondo !== null) cella.appendChild(crea("small", "tenue", "mondo " + percUno(v.mondo, true)));
      riga.appendChild(cella);
    }
  }
  const scorriEsempi = crea("div", "scorri");
  scorriEsempi.appendChild(te);
  esempi.appendChild(scorriEsempi);
}
