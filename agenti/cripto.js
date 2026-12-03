// agenti/cripto.js = la sezione CRIPTO della pagina Demo (i calcoli li fa scripts/agenti/cripto.py su GitHub):
//   - "Cripto": le criptovalute più grandi, con i prezzi in euro di CoinGecko (aggiornati più spesso delle azioni);
//     ognuna si può "provare" nel conto demo;
//   - "Strategie automatiche": due strategie con soldi finti e regole fisse, una intraday e una a più giorni,
//     ognuna con il suo conto virtuale, per confrontarle nel tempo tra loro e con "tenere e basta".
// Solo dati pubblici e soldi finti (data/cripto.json). Non è consulenza finanziaria.

let datiCripto = null;            // il contenuto di data/cripto.json
let caricamentoCripto = null;
let scaricatoCriptoIl = 0;        // quando l'abbiamo scaricato: dopo 5 minuti lo riscarichiamo (le cripto cambiano spesso)

function caricaCripto() {
  if (!caricamentoCripto || Date.now() - scaricatoCriptoIl > 5 * 60 * 1000) {
    scaricatoCriptoIl = Date.now();
    caricamentoCripto = fetch("data/cripto.json", { cache: "no-store" })
      .then((risposta) => (risposta.ok ? risposta.json() : null))
      .catch(() => null)
      .then((dati) => { if (dati) datiCripto = dati; else if (!datiCripto) datiCripto = {}; });
  }
  return caricamentoCripto;
}

// I nomi delle due criptovalute delle strategie (sigle di Yahoo)
const NOMI_STRATEGIE_CRIPTO = { "BTC-EUR": "Bitcoin", "ETH-EUR": "Ethereum" };

// Le criptovalute per il conto demo (agenti/demo.js). Se CoinGecko non ha risposto, almeno Bitcoin ed Ethereum da Yahoo
function strumentiCripto() {
  const d = datiCripto || {};
  const mercati = Array.isArray(d.mercati) ? d.mercati : [];
  if (mercati.length) {
    return mercati.map((m) => ({ chiave: "cripto:" + m.id, nome: `${m.nome} (${m.sigla})`, tipo: "Cripto", gruppo: "Cripto",
                                 prezzo: m.prezzo, quando: d.mercatiAggiornati || d.aggiornato || null, nota: "prezzo di CoinGecko" }));
  }
  const prezziYahoo = d.prezzi || {};
  return [["bitcoin", "Bitcoin (BTC)", "BTC-EUR"], ["ethereum", "Ethereum (ETH)", "ETH-EUR"]]
    .filter(([, , sigla]) => prezziYahoo[sigla] > 0)
    .map(([id, nome, sigla]) => ({ chiave: "cripto:" + id, nome, tipo: "Cripto", gruppo: "Cripto", prezzo: prezziYahoo[sigla],
                                   quando: d.aggiornato || null, nota: "prezzo di Yahoo Finance" }));
}

// Il prezzo di Bitcoin adesso (CoinGecko, o Yahoo)
function prezzoBitcoin() {
  const d = datiCripto || {};
  const btc = (d.mercati || []).find((m) => m.id === "bitcoin");
  return btc ? btc.prezzo : (d.prezzi || {})["BTC-EUR"] || null;
}

// Per il "Confronto con la realtà" del conto demo: quanto ha fatto Bitcoin dal giorno "inizio"
function rendimentoBitcoinDal(inizio) {
  const storia = ((datiCripto || {}).giornaliero || {}).storiaBtc || {};
  const giorni = Object.keys(storia).filter((g) => g <= inizio).sort();
  const allora = giorni.length ? storia[giorni[giorni.length - 1]] : null;
  const adesso = prezzoBitcoin();
  return allora && adesso ? adesso / allora - 1 : null;
}

// Le due nuove parti della pagina Demo
PARTI_DEMO.push(
  ["cripto", "Cripto", () => disegnaCripto()],
  ["strategie", "Strategie automatiche", () => disegnaStrategie()],
);

// Un prezzo in euro con le cifre giuste: 47.923 € ma anche 0,7819 € o 0,05102 €
function euroCripto(numero) {
  const cifre = numero >= 1000 ? 0 : numero >= 1 ? 2 : numero >= 0.01 ? 4 : 6;
  return numero.toLocaleString("it-IT", { style: "currency", currency: "EUR", minimumFractionDigits: cifre, maximumFractionDigits: cifre });
}

// 1234567890 → "1,23 mld €"
function miliardiEuro(numero) {
  if (!(numero > 0)) return "–";
  return numeroIt(numero / 1e9, numero >= 1e11 ? 0 : 1) + " mld €";
}

// ---------- "Cripto": le criptovalute più grandi ----------

function disegnaCripto() {
  const d = datiCripto || {};
  const area = $("elenco-cripto");
  area.innerHTML = "";
  const mercati = Array.isArray(d.mercati) ? d.mercati : [];
  $("fonte-cripto").textContent = d.mercatiAggiornati
    ? `Prezzi di CoinGecko, aggiornati: ${momento(d.mercatiAggiornati)} (le criptovalute si scambiano sempre: la pagina si aggiorna anche di notte e nel fine settimana).`
    : "";
  if (!mercati.length) {
    area.appendChild(crea("p", "vuoto", "I prezzi delle criptovalute arriveranno con il prossimo giro automatico."));
  } else {
    const tabella = crea("table", "tabella tabella-cripto");
    const corpo = intestaTabella(tabella, [["Criptovaluta", ""], ["Prezzo", "destra"], ["24 ore", "destra"], ["7 giorni", "destra"],
                                           ["30 giorni", "destra"], ["Dal massimo", "destra"]]);
    for (const m of mercati) {
      const riga = corpo.insertRow();
      const nome = crea("td", "nome-cella");
      nome.append(crea("b", "", m.nome), crea("small", "tenue", `${m.sigla} · vale ${miliardiEuro(m.cap)}`));
      const variazione = (v) => crea("td", "numero destra " + (v === null || v === undefined ? "" : classeColore(v)),
                                     v === null || v === undefined ? "–" : testoVariazione(v));
      const dalMassimo = crea("td", "numero destra tenue", m.dalMassimo === null || m.dalMassimo === undefined ? "–" : percUno(m.dalMassimo));
      if (m.dataMassimo) dalMassimo.appendChild(crea("small", "", "massimo del " + dataBreve(m.dataMassimo)));
      // "Prova" sta sotto il nome: così si vede anche sul telefono, dove la tabella scorre di lato
      const pulsante = crea("button", "link prova-cripto", "Prova nel demo ›");
      pulsante.type = "button";
      pulsante.onclick = () => provaNelContoDemo("cripto:" + m.id);
      nome.appendChild(pulsante);
      riga.append(nome, crea("td", "numero destra", euroCripto(m.prezzo)), variazione(m.oggi), variazione(m.settimana),
                  variazione(m.mese), dalMassimo);
    }
    const scorri = crea("div", "scorri");
    scorri.appendChild(tabella);
    area.appendChild(scorri);
  }
  // Paura e avidità delle criptovalute (alternative.me, già nella pagina Mercato)
  const paura = datiMercato && datiMercato.lento && datiMercato.lento.cripto;
  $("paura-cripto-demo").textContent = paura
    ? `Paura e avidità delle criptovalute: ${paura.valore} su 100 (${paura.umore.toLowerCase()}). Descrive l'umore di oggi, non dove andranno i prezzi.`
    : "";
  if (typeof disegnaNumeriCripto === "function") disegnaNumeriCripto();   // dominanza e correlazione (punti 3 e 4)
}

// "Prova": apre il conto demo con la criptovaluta già scelta nel modulo d'acquisto
async function provaNelContoDemo(chiave) {
  demo.scelto = "conto";
  versoOrdineDemo = "compra";
  salvaDemo();
  await disegnaDemo();
  if (!demo.conto) {
    $("demo-inizia").scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  $("demo-strumento").value = chiave;
  aggiornaAnteprimaDemo();
  $("demo-ordine").scrollIntoView({ behavior: "smooth", block: "start" });
  $("demo-quanto").focus({ preventScroll: true });
}

// ---------- "Strategie automatiche" ----------

function disegnaStrategie() {
  const d = datiCripto || {};
  const strategie = d.strategie || {};
  const regole = d.regole || {};
  $("regole-comuni").innerHTML = "";
  for (const r of regole.comuni || []) $("regole-comuni").appendChild(crea("li", "", r));
  const area = $("schede-strategie");
  area.innerHTML = "";
  if (!strategie.intraday && !strategie.giorni) {
    area.appendChild(crea("p", "vuoto", "Le strategie partiranno con il prossimo giro automatico."));
    $("frase-strategie").textContent = "";
    return;
  }
  // La frase che le confronta
  const ri = (strategie.intraday || {}).riepilogo, rg = (strategie.giorni || {}).riepilogo;
  $("frase-strategie").textContent = ri && rg
    ? `Da quando sono partite: intraday ${percUno(ri.rendimento, true)} (tenere ${percUno(ri.tenere, true)}), ` +
      `più giorni ${percUno(rg.rendimento, true)} (tenere ${percUno(rg.tenere, true)}).`
    : "";
  for (const [chiave, nome, sottotitolo] of [["intraday", "Intraday", "compra e rivende nello stesso giorno"],
                                              ["giorni", "Più giorni", "tiene per giorni o settimane"]]) {
    area.appendChild(schedaStrategia(nome, sottotitolo, strategie[chiave], regole[chiave] || {}, chiave));
  }
}

function schedaStrategia(nome, sottotitolo, s, regole, chiave) {
  const scheda = crea("section", "riquadro scheda-strategia");
  const titolo = crea("h2", "", nome);
  scheda.append(titolo, crea("p", "suggerimento", `${sottotitolo}, con ${regole.candele || "le candele"} di Bitcoin ed Ethereum.`));
  if (!s || !s.conto) {
    scheda.appendChild(crea("p", "vuoto", "Partirà con il prossimo giro automatico."));
    return scheda;
  }
  const conto = s.conto;
  const r = s.riepilogo || {};
  const dal = new Date(conto.inizio * 1000);

  // I numeri: valore, risultato e confronto con "tenere"
  const numeri = crea("div", "numeri-ipotesi");
  const numero = (etichetta, testo, classe, sotto) => {
    const box = crea("div", "numero-ipotesi");
    box.append(crea("span", "etichetta", etichetta), crea("b", classe || "", testo));
    if (sotto) box.appendChild(crea("small", "tenue", sotto));
    numeri.appendChild(box);
  };
  if (r.valore !== undefined) {
    numero("Valore", euroTondo.format(r.valore), "", `partita il ${dal.toLocaleDateString("it-IT", { day: "numeric", month: "short" })}`);
    numero("Risultato", percUno(r.rendimento, true), classeColore(r.rendimento), `tenere: ${percUno(r.tenere, true)}`);
    numero("Operazioni", String(r.chiuse || 0), "", r.chiuse ? `${r.vincenti} in guadagno · media ${percUno(r.medio, true)}` : "nessuna chiusa");
  }
  scheda.appendChild(numeri);

  // Adesso: dentro o fuori?
  const stato = Object.entries(conto.tasche).map(([sigla, t]) => {
    const n = NOMI_STRATEGIE_CRIPTO[sigla] || sigla;
    return t.quantita > 0 ? `${n}: dentro da ${euroCripto(t.prezzo)}` : `${n}: fuori (in liquidità)`;
  });
  scheda.appendChild(crea("p", "nota-barra", "Adesso — " + stato.join(" · ")));

  // Il grafico: la strategia contro "tenere e basta"
  const grafico = crea("div", "area-grafico-strumento");
  scheda.appendChild(grafico);
  const valori = conto.valori || [];
  if (valori.length >= 2) {
    const tempo = (g) => new Date(g + "T12:00:00Z").getTime();
    requestAnimationFrame(() => graficoStrumento(grafico, [
      { nome: nome, classe: "medio", punti: valori.map((v) => [tempo(v[0]), v[1]]) },
      { nome: "Tenere e basta", classe: "confronto", punti: valori.map((v) => [tempo(v[0]), v[2]]) },
    ], { zero: false, testoY: euroCompatto, descrizione: `Valore della strategia ${nome} e di "tenere e basta"`,
         testoX: (x) => new Date(x).toLocaleDateString("it-IT", { day: "numeric", month: "short" }) }));
  } else {
    grafico.appendChild(crea("p", "suggerimento", "Il grafico comparirà da domani (un punto al giorno)."));
  }

  // Le regole
  const dettagli = crea("details", "glossario");
  dettagli.appendChild(crea("summary", "", "Le regole"));
  for (const [titoloRegole, lista] of [["Entra quando", regole.entra], ["Esce quando", regole.esce]]) {
    dettagli.appendChild(crea("p", "", titoloRegole + ":"));
    const elenco = crea("ul", "");
    for (const voce of lista || []) elenco.appendChild(crea("li", "", voce));
    dettagli.appendChild(elenco);
  }
  scheda.appendChild(dettagli);

  // Le ultime operazioni
  const operazioni = [...(conto.operazioni || [])].reverse().slice(0, 8);
  scheda.appendChild(crea("p", "titoletto", "Ultime operazioni"));
  if (!operazioni.length) scheda.appendChild(crea("p", "vuoto", "Ancora nessuna: aspetta che le regole diano un segnale."));
  for (const o of operazioni) {
    const riga = crea("div", "operazione-demo");
    const testa = crea("div", "testa-operazione");
    testa.append(crea("span", "tag-evento " + (o.verso === "compra" ? "compra" : "vendi"), o.verso === "compra" ? "Compra" : "Vendi"),
                 crea("b", "", NOMI_STRATEGIE_CRIPTO[o.sigla] || o.sigla),
                 crea("span", "tenue", new Date(o.t * 1000).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })));
    riga.appendChild(testa);
    let testo = `a ${euroCripto(o.prezzo)} · ${o.motivo}`;
    if (typeof o.risultato === "number") testo += ` · ${percUno(o.risultato, true)}`;
    riga.appendChild(crea("small", typeof o.risultato === "number" ? classeColore(o.risultato) : "tenue", testo));
    scheda.appendChild(riga);
  }

  // La prova sul passato: come sarebbe andata con le stesse regole
  const p = s.prova;
  if (p) {
    scheda.appendChild(crea("p", "titoletto", "Con le stesse regole, nel passato"));
    scheda.appendChild(crea("p", "nota-barra",
      `Dal ${dataBreve(p.dal)} al ${dataBreve(p.al)} avrebbe fatto ${percUno(p.rendimento, true)} con ${p.chiuse} operazioni ` +
      `(${p.chiuse ? Math.round((p.vincenti / p.chiuse) * 100) : 0}% in guadagno); tenere Bitcoin ed Ethereum: ${percUno(p.tenere, true)}.` +
      (chiave === "intraday" ? " Le candele di 15 minuti più vecchie di 60 giorni non sono gratuite." : "")));
  }
  return scheda;
}

// ---------- La dominanza di Bitcoin (e, dal punto 4, la correlazione con il Nasdaq) ----------
// Dominanza = quanta parte del valore di TUTTE le criptovalute è Bitcoin. Se sale, i soldi vanno verso Bitcoin
// (di solito nei periodi di paura: è la cripto "più solida"); se scende, verso le altre (di solito quando c'è
// voglia di rischiare). Descrive dove sono i soldi oggi: non dice dove andranno i prezzi.

function disegnaNumeriCripto() {
  const area = $("numeri-cripto");
  area.innerHTML = "";
  const d = (datiCripto || {}).dominanza;
  if (!d || typeof d.bitcoin !== "number") return;
  const numeri = crea("div", "numeri-ipotesi numeri-cripto");
  const numero = (etichetta, testo, classe, sotto) => {
    const box = crea("div", "numero-ipotesi");
    box.append(crea("span", "etichetta", etichetta), crea("b", classe || "", testo));
    if (sotto) box.appendChild(crea("small", "tenue", sotto));
    numeri.appendChild(box);
    return box;
  };
  // Il confronto con un mese (o una settimana) fa, dalla storia che la pagina raccoglie un giorno dopo l'altro
  const prima = typeof d.meseFa === "number" ? ["un mese fa", d.meseFa] : typeof d.settimanaFa === "number" ? ["una settimana fa", d.settimanaFa] : null;
  let sotto = "la storia si raccoglie da oggi, un giorno dopo l'altro";
  if (prima) {
    const punti = d.bitcoin - prima[1];
    sotto = `${prima[0]} ${numeroIt(prima[1], 1)}% (${punti >= 0 ? "+" : "−"}${numeroIt(Math.abs(punti), 1)} punti)`;
  }
  numero("Dominanza di Bitcoin", numeroIt(d.bitcoin, 1) + "%", "", sotto);
  if (typeof d.ethereum === "number") numero("Ethereum", numeroIt(d.ethereum, 1) + "%", "", "la seconda per valore");
  if (d.capTotale) numero("Tutte le cripto", miliardiEuro(d.capTotale), "", d.capOggi === null || d.capOggi === undefined ? "" : `24 ore: ${percUno(d.capOggi, true)}`);
  area.appendChild(numeri);
  if (typeof disegnaCorrelazione === "function") disegnaCorrelazione(area);     // punto 4: una riga piccola

  // La barra: Bitcoin, Ethereum e tutte le altre
  const barra = crea("div", "barra-due barra-dominanza");
  const altre = Math.max(0, 100 - d.bitcoin - (d.ethereum || 0));
  for (const [classe, quota, nome] of [["parte-btc", d.bitcoin, "Bitcoin"], ["parte-eth", d.ethereum || 0, "Ethereum"], ["parte-altre", altre, "Altre"]]) {
    const parte = crea("span", classe);
    parte.style.width = quota + "%";
    parte.title = `${nome}: ${numeroIt(quota, 1)}%`;
    barra.appendChild(parte);
  }
  barra.setAttribute("role", "img");
  barra.setAttribute("aria-label", `Bitcoin ${numeroIt(d.bitcoin, 1)}%, Ethereum ${numeroIt(d.ethereum || 0, 1)}%, altre ${numeroIt(altre, 1)}%`);
  area.appendChild(barra);
  const legenda = crea("div", "legenda-strumento legenda-dominanza");
  for (const [classe, nome] of [["parte-btc", "Bitcoin"], ["parte-eth", "Ethereum"], ["parte-altre", "Tutte le altre"]]) {
    const voce = crea("span", "");
    voce.append(crea("i", "quadratino " + classe), document.createTextNode(nome));
    legenda.appendChild(voce);
  }
  area.appendChild(legenda);

  // La linea della dominanza nel tempo, quando ci sono almeno due settimane di storia
  const storia = Object.entries(d.storia || {}).sort(([a], [b]) => a.localeCompare(b));
  if (storia.length >= 14) {
    const grafico = crea("div", "area-grafico-strumento");
    area.appendChild(grafico);
    requestAnimationFrame(() => graficoStrumento(grafico, [
      { nome: "Dominanza di Bitcoin (%)", classe: "medio", punti: storia.map(([g, v]) => [new Date(g + "T12:00:00Z").getTime(), v]) },
    ], { zero: false, testoY: (y) => numeroIt(y, 1) + "%", descrizione: "La dominanza di Bitcoin nel tempo",
         testoX: (x) => new Date(x).toLocaleDateString("it-IT", { day: "numeric", month: "short" }) }));
  }

  const spiega = crea("details", "glossario");
  spiega.appendChild(crea("summary", "", (datiCripto || {}).correlazione ? "Cosa vogliono dire dominanza e correlazione?" : "Cosa vuol dire dominanza?"));
  spiega.appendChild(crea("p", "", "È quanta parte del valore di tutte le criptovalute è Bitcoin. Se sale, i soldi si spostano verso " +
    "Bitcoin (succede spesso nei periodi di paura: è la criptovaluta più grande e più scambiata); se scende, verso le altre " +
    "(succede spesso quando c'è voglia di rischiare). Descrive dove sono i soldi oggi: non dice dove andranno i prezzi."));
  spiega.appendChild(crea("p", "", "Il dato è di CoinGecko. La versione gratuita non dà la dominanza del passato: la pagina la " +
    "raccoglie da sola, un valore al giorno, e il grafico compare dopo due settimane."));
  if ((datiCripto || {}).correlazione) {
    spiega.appendChild(crea("p", "", "Correlazione con il Nasdaq: quanto Bitcoin e le grandi aziende tecnologiche americane (Nasdaq 100) " +
      "si muovono insieme negli ultimi 90 giorni di Borsa, da −1 (al contrario) a +1 (sempre insieme). Alta (da 0,6) vuol dire che " +
      "spesso salgono e scendono insieme: in quei periodi Bitcoin non bilancia un portafoglio di azioni. Media da 0,3, bassa sotto."));
  }
  area.appendChild(spiega);
}

// ---------- La correlazione tra Bitcoin e il Nasdaq (punto 4): solo un numero piccolo ----------
// Quanto Bitcoin e le grandi aziende tecnologiche americane (Nasdaq 100) si muovono insieme, negli ultimi 90 giorni
// di Borsa. Alta = spesso salgono e scendono insieme, quindi Bitcoin non "protegge" un portafoglio di azioni.

function disegnaCorrelazione(area) {
  const c = (datiCripto || {}).correlazione;
  if (!c || typeof c.valore !== "number") return;
  const riga = crea("p", "riga-correlazione");
  riga.append(document.createTextNode("Correlazione Bitcoin–Nasdaq: "), crea("b", "", c.giudizio),
              crea("span", "tenue", ` (${c.valore.toLocaleString("it-IT")}, ultimi ${c.giorni} giorni di Borsa)`));
  riga.title = "Da −1 (si muovono al contrario) a +1 (sempre insieme). Alta: Bitcoin tende a salire e scendere con le azioni tecnologiche.";
  area.appendChild(riga);
}

// ---------- La classifica dei backtest (punto 5) ----------
// Regole semplici provate sugli ultimi 2 anni di Bitcoin (calcoli in scripts/agenti/cripto.py, classifica_regole),
// messe in fila dal risultato migliore al peggiore e confrontate con "tenere Bitcoin".

PARTI_DEMO.push(["classifica", "Classifica delle regole", () => disegnaClassificaRegole()]);

function disegnaClassificaRegole() {
  const k = (datiCripto || {}).classifica;
  const area = $("tabella-classifica");
  area.innerHTML = "";
  $("frase-classifica").textContent = "";
  if (!k || !Array.isArray(k.regole) || !k.regole.length) {
    area.appendChild(crea("p", "vuoto", "La classifica arriverà con il prossimo giro automatico (si aggiorna una volta al giorno)."));
    return;
  }
  const tenere = k.regole.find((r) => r.chiave === "tenere");
  const prima = k.regole[0];
  const meglio = k.regole.filter((r) => r.meglioDiTenere).length;
  const altre = k.regole.length - 1;
  $("frase-classifica").textContent =
    `Dal ${dataBreve(k.dal)} al ${dataBreve(k.al)}: ${prima.chiave === "tenere" ? "nessuna regola ha battuto" : `la prima è "${prima.nome}" (${percUno(prima.rendimento, true)})`}` +
    (tenere ? `; tenere Bitcoin ha fatto ${percUno(tenere.rendimento, true)}. ` : ". ") +
    `${meglio === 0 ? "Nessuna" : meglio === altre ? "Tutte le" : meglio} ${meglio === 1 ? "regola su " + altre + " ha" : (meglio === altre ? altre + " regole hanno" : "regole su " + altre + " hanno")} fatto meglio che tenere.`;

  const tabella = crea("table", "tabella tabella-classifica");
  const corpo = intestaTabella(tabella, [["#", ""], ["Regola", ""], ["Risultato", "destra"], ["Calo massimo", "destra"], ["Operazioni", "destra"], ["Tempo dentro", "destra"]]);
  k.regole.forEach((r, i) => {
    const riga = corpo.insertRow();
    if (r.chiave === "tenere") riga.className = "riga-riferimento";
    const nome = crea("td", "nome-cella");
    nome.append(crea("b", "", r.nome), crea("small", "tenue", r.spiegazione));
    const risultato = crea("td", "numero destra " + classeColore(r.rendimento), percUno(r.rendimento, true));
    if (r.chiave !== "tenere" && tenere) {
      risultato.appendChild(crea("small", "", r.meglioDiTenere ? "▲ batte tenere" : "▼ sotto tenere"));
    } else if (r.chiave === "tenere") risultato.appendChild(crea("small", "", "riferimento"));
    riga.append(crea("td", "numero tenue", String(i + 1)), nome, risultato,
                crea("td", "numero destra", percUno(r.caloMassimo)),
                crea("td", "numero destra", String(r.operazioni)),
                crea("td", "numero destra", Math.round(r.tempoDentro * 100) + "%"));
  });
  const scorri = crea("div", "scorri");
  scorri.appendChild(tabella);
  area.appendChild(scorri);
  area.appendChild(crea("p", "suggerimento", "Risultato = quanto sarebbero cresciuti (o calati) i soldi in 2 anni, costi compresi. " +
    "Calo massimo = la discesa peggiore dal punto più alto, cioè quanto avresti dovuto sopportare. " +
    "Tempo dentro = quanti giorni i soldi erano in Bitcoin invece che fermi in liquidità. " +
    `Ogni acquisto e ogni vendita costano lo ${numeroIt((k.costo || 0.0025) * 100, 2)}%.`));
}
