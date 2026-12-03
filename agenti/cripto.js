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
  if (numero >= 1e12) return numeroIt(numero / 1e12, 2) + " mila mld €";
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
      const pulsante = crea("button", "link prova-cripto", "Prova nel conto demo ›");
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
