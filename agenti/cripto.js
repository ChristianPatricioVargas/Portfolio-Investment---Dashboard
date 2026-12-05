// agenti/cripto.js = le CRIPTOVALUTE (i calcoli li fa scripts/agenti/cripto.py su GitHub):
//   - nella pagina MERCATO, il blocco "Criptovalute": paura e avidità delle cripto, dominanza di Bitcoin ed Ethereum,
//     valore di tutte le cripto, correlazione con il Nasdaq e la tabella delle dieci più grandi (prezzi di CoinGecko);
//   - la SCHEDA di ogni criptovaluta (#titolo=BTC-EUR): è la pagina del titolo, con grafico, analisi tecnica e notizie,
//     più "Le informazioni" al posto delle parti delle aziende (conti, concorrenti, dividendi...);
//   - per la pagina Demo, le criptovalute che si possono comprare con soldi finti, e (fino al pezzo 3 del blocco)
//     "Strategie automatiche" e "Classifica delle regole".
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

// La parte "Strategie automatiche" della pagina Demo (il pezzo 3 del blocco la trasforma)
PARTI_DEMO.push(["strategie", "Strategie automatiche", () => disegnaStrategie()]);

// ---------- Le schede delle criptovalute dentro l'analisi ----------
// Ogni criptovaluta con una scheda (data/cripto.json → "schede") entra in analisi.titoli con gruppo "cripto":
// così la pagina del titolo, il grafico e le notizie funzionano come per le azioni. Tutti i punti della pagina che
// scorrono analisi.titoli guardano il gruppo ("portafoglio", "watchlist"), quindi le cripto non finiscono altrove.
function unisciSchedeCripto() {
  for (const [sigla, s] of Object.entries((datiCripto || {}).schede || {})) {
    if (analisi.titoli[sigla] && analisi.titoli[sigla].gruppo !== "cripto") continue;     // mai sopra un titolo vero
    analisi.titoli[sigla] = { nome: s.nome || sigla, tipo: "Cripto", gruppo: "cripto", tecnica: s.tecnica, cripto: s };
  }
}

// I dati di oggi di una criptovaluta (CoinGecko) dalla sua sigla: "BTC-EUR" → { prezzo, oggi, cap, ... }
function mercatoCripto(sigla) {
  const s = ((datiCripto || {}).schede || {})[sigla];
  return s ? ((datiCripto || {}).mercati || []).find((m) => m.id === s.id) || null : null;
}

// Dal conto demo alla sigla e ritorno: "cripto:bitcoin" ↔ "BTC-EUR" (null se la cripto non ha una scheda)
function siglaDaIdCripto(id) {
  const trovata = Object.entries((datiCripto || {}).schede || {}).find(([, s]) => s.id === id);
  return trovata ? trovata[0] : null;
}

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

// ---------- Il blocco "Criptovalute" della pagina Mercato ----------

async function disegnaCripto() {
  await caricaCripto();
  if (vistaAperta !== "mercato") return;
  unisciSchedeCripto();
  const d = datiCripto || {};
  const mercati = Array.isArray(d.mercati) ? d.mercati : [];
  const paura = datiMercato && datiMercato.lento && datiMercato.lento.cripto;
  $("sezione-cripto").hidden = !mercati.length && !paura;
  // Paura e avidità delle criptovalute: lo stesso quadrante grande di quella delle azioni
  disegnaIndicatorePaura($("paura-cripto"), "Criptovalute", paura);
  disegnaNumeriCripto();
  const area = $("elenco-cripto");
  area.innerHTML = "";
  if (!mercati.length) {
    area.appendChild(crea("p", "vuoto", "I prezzi delle criptovalute arriveranno con il prossimo giro automatico."));
  } else {
    area.appendChild(crea("p", "titoletto", "In ordine di valore totale (la più grande in cima)"));
    const tabella = crea("table", "tabella tabella-cripto");
    const corpo = intestaTabella(tabella, [["#", ""], ["Criptovaluta", ""], ["Prezzo", "destra"], ["24 ore", "destra"],
                                           ["7 giorni", "destra"], ["30 giorni", "destra"], ["Dal massimo", "destra"]]);
    mercati.forEach((m, i) => {
      const riga = corpo.insertRow();
      const sigla = siglaDaIdCripto(m.id);
      if (sigla) {
        // Tocchi la riga e si apre la scheda della criptovaluta
        riga.className = "apribile";
        riga.tabIndex = 0;
        riga.onclick = () => vaiAlTitolo(sigla);
        riga.onkeydown = (e) => { if (e.key === "Enter") vaiAlTitolo(sigla); };
      }
      const nome = crea("td", "nome-cella");
      nome.append(crea("b", "", m.nome), crea("small", "tenue", `${m.sigla} · vale ${miliardiEuro(m.cap)}`));
      const variazione = (v) => crea("td", "numero destra " + (v === null || v === undefined ? "" : classeColore(v)),
                                     v === null || v === undefined ? "–" : testoVariazione(v));
      const dalMassimo = crea("td", "numero destra tenue", m.dalMassimo === null || m.dalMassimo === undefined ? "–" : percUno(m.dalMassimo));
      if (m.dataMassimo) dalMassimo.appendChild(crea("small", "", "massimo del " + dataBreve(m.dataMassimo)));
      riga.append(crea("td", "numero posto", String(i + 1)), nome, crea("td", "numero destra", euroCripto(m.prezzo)),
                  variazione(m.oggi), variazione(m.settimana), variazione(m.mese), dalMassimo);
    });
    const scorri = crea("div", "scorri");
    scorri.appendChild(tabella);
    area.appendChild(scorri);
  }
  $("fonte-cripto").textContent = [
    d.mercatiAggiornati ? `Prezzi di CoinGecko, aggiornati ${momento(d.mercatiAggiornati)} (le criptovalute si scambiano sempre: si aggiornano anche di notte e nel fine settimana)` : "",
    paura ? `paura e avidità: alternative.me, ${dataBreve(paura.giorno)} (guarda volatilità, volumi e umore sui social del Bitcoin)` : "",
  ].filter(Boolean).join(" · ") + ".";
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

// ---------- Dominanza, valore di tutte le cripto e correlazione con il Nasdaq ----------
// Dominanza = quanta parte del valore di TUTTE le criptovalute è Bitcoin. Se sale, i soldi vanno verso Bitcoin
// (di solito nei periodi di paura: è la cripto "più solida"); se scende, verso le altre (di solito quando c'è
// voglia di rischiare). Descrive dove sono i soldi oggi: non dice dove andranno i prezzi.
// Correlazione = quanto Bitcoin e le grandi aziende tecnologiche americane (Nasdaq 100) si muovono insieme.

// La frase che spiega la correlazione, a parole
function fraseCorrelazione(c) {
  const periodo = `Negli ultimi ${c.giorni} giorni di Borsa`;
  if (c.giudizio === "alta") return `${periodo} Bitcoin è salito e sceso quasi sempre insieme alle azioni tecnologiche americane: in questo periodo non bilancia un portafoglio di azioni.`;
  if (c.giudizio === "media") return `${periodo} Bitcoin si è mosso spesso insieme alle azioni tecnologiche americane, ma non sempre: in questo periodo bilancia poco un portafoglio di azioni.`;
  if (c.giudizio === "bassa") return `${periodo} Bitcoin si è mosso per conto suo rispetto alle azioni tecnologiche americane: in questo periodo i due vanno poco d'accordo.`;
  return `${periodo} quando le azioni tecnologiche americane salivano, Bitcoin tendeva a scendere (e viceversa).`;
}

function disegnaNumeriCripto() {
  const area = $("numeri-cripto");
  area.innerHTML = "";
  const d = (datiCripto || {}).dominanza;
  const c = (datiCripto || {}).correlazione;
  const numeri = crea("div", "numeri-ipotesi numeri-cripto");
  const numero = (etichetta, testo, sotto) => {
    const box = crea("div", "numero-ipotesi");
    box.append(crea("span", "etichetta", etichetta), crea("b", "", testo));
    if (sotto) box.appendChild(crea("small", "tenue", sotto));
    numeri.appendChild(box);
    return box;
  };
  if (d && typeof d.bitcoin === "number") {
    // Il confronto con un mese (o una settimana) fa, dalla storia che la pagina raccoglie un giorno dopo l'altro
    const prima = typeof d.meseFa === "number" ? ["un mese fa", d.meseFa] : typeof d.settimanaFa === "number" ? ["una settimana fa", d.settimanaFa] : null;
    let sotto = "il confronto con il passato arriverà tra qualche giorno";
    if (prima) {
      const punti = d.bitcoin - prima[1];
      sotto = `${prima[0]} ${numeroIt(prima[1], 1)}% (${punti >= 0 ? "+" : "−"}${numeroIt(Math.abs(punti), 1)} punti)`;
    }
    numero("Dominanza di Bitcoin", numeroIt(d.bitcoin, 1) + "%", sotto);
    if (typeof d.ethereum === "number") numero("Dominanza di Ethereum", numeroIt(d.ethereum, 1) + "%", "la seconda per valore");
    if (d.capTotale) numero("Valore di tutte le cripto", miliardiEuro(d.capTotale), d.capOggi === null || d.capOggi === undefined ? "" : `24 ore: ${percUno(d.capOggi, true)}`);
  }
  if (c && typeof c.valore === "number") {
    const box = numero("Correlazione Bitcoin–Nasdaq", `${c.giudizio} (${c.valore.toLocaleString("it-IT")})`, "");
    box.appendChild(crea("p", "frase-correlazione", fraseCorrelazione(c)));
  }
  if (!numeri.children.length) return;
  area.appendChild(numeri);

  // La linea della dominanza nel tempo, quando ci sono almeno due settimane di storia
  const storia = Object.entries((d && d.storia) || {}).sort(([a], [b]) => a.localeCompare(b));
  if (storia.length >= 14) {
    const grafico = crea("div", "area-grafico-strumento");
    area.appendChild(grafico);
    requestAnimationFrame(() => graficoStrumento(grafico, [
      { nome: "Dominanza di Bitcoin (%)", classe: "medio", punti: storia.map(([g, v]) => [new Date(g + "T12:00:00Z").getTime(), v]) },
    ], { zero: false, testoY: (y) => numeroIt(y, 1) + "%", descrizione: "La dominanza di Bitcoin nel tempo",
         testoX: (x) => new Date(x).toLocaleDateString("it-IT", { day: "numeric", month: "short" }) }));
  }

  const spiega = crea("details", "glossario");
  spiega.appendChild(crea("summary", "", "Cosa vogliono dire dominanza e correlazione?"));
  spiega.appendChild(crea("p", "", "Dominanza: quanta parte del valore di tutte le criptovalute è Bitcoin (o Ethereum). Se quella di " +
    "Bitcoin sale, i soldi si spostano verso Bitcoin (succede spesso nei periodi di paura: è la criptovaluta più grande e più " +
    "scambiata); se scende, verso le altre (succede spesso quando c'è voglia di rischiare). Descrive dove sono i soldi oggi: " +
    "non dice dove andranno i prezzi. CoinGecko gratuito non dà la dominanza del passato: la pagina la raccoglie da sola, un " +
    "valore al giorno, e il grafico compare dopo due settimane."));
  spiega.appendChild(crea("p", "", "Correlazione con il Nasdaq: quanto Bitcoin e le grandi aziende tecnologiche americane (Nasdaq 100) " +
    "si muovono insieme negli ultimi 90 giorni di Borsa, da −1 (sempre al contrario) a +1 (sempre insieme). Alta (da 0,6) vuol dire " +
    "che spesso salgono e scendono insieme: in quei periodi Bitcoin non protegge un portafoglio di azioni. Media da 0,3, bassa sotto."));
  area.appendChild(spiega);
}

// ---------- La scheda di una criptovaluta (la pagina del titolo, #titolo=BTC-EUR) ----------
// app.js disegna la pagina come per un titolo osservato; qui togliamo le parti che per una criptovaluta non
// esistono (conti, concorrenti, dividendi, cacciatore, avvocato, profilo dell'azienda) e mettiamo le sue.

const SEZIONI_SOLO_AZIENDE = ["sezione-profilo", "sezione-statistiche", "sezione-fondamentali", "sezione-concorrenti",
                              "sezione-dividendi", "sezione-cacciatore", "sezione-avvocato", "sezione-dalla-mappa"];

function disegnaSchedaCripto() {
  const voce = analisi.titoli[tickerAperto];
  const cripto = voce && voce.gruppo === "cripto";
  $("sezione-info-cripto").hidden = !cripto;
  if (!cripto) return;
  for (const id of SEZIONI_SOLO_AZIENDE) $(id).hidden = true;
  const s = voce.cripto || {};
  const m = mercatoCripto(tickerAperto);
  const d = datiCripto || {};
  $("sigla-titolo").textContent = String(s.sigla || "").toUpperCase().slice(0, 6);     // "BTC", non "BTC-EU"

  // In alto il prezzo di adesso (CoinGecko), non la chiusura di ieri
  if (m) {
    $("valore-titolo").textContent = euroCripto(m.prezzo);
    const chip = $("gp-titolo");
    chip.textContent = m.oggi === null || m.oggi === undefined ? "" : `${testoVariazione(m.oggi)} in 24 ore`;
    chip.className = "chip " + (m.oggi === null || m.oggi === undefined ? "" : classeColore(m.oggi));
    $("fonte-prezzi-titolo").textContent = d.mercatiAggiornati ? `Prezzo di CoinGecko, aggiornato ${momento(d.mercatiAggiornati)}` : "Prezzo di CoinGecko";
  }
  const griglia = $("numeri-titolo");
  griglia.innerHTML = "";
  const info = s.info || {};
  aggiungiDato(griglia, "Classifica", m ? `n° ${((d.mercati || []).indexOf(m)) + 1} della tabella` : info.rango ? `n° ${info.rango}` : "–");
  aggiungiDato(griglia, "Valore totale", m ? miliardiEuro(m.cap) : "–");
  aggiungiDato(griglia, "Scambi in 24 ore", m && m.volume ? miliardiEuro(m.volume) : "–");

  // Senza grafico (Yahoo non ha questa moneta) lo diciamo, invece di promettere che arriverà
  if (!voce.tecnica) $("attesa-tecnico").textContent = "Yahoo Finance non ha i prezzi passati di questa criptovaluta: niente grafico e niente analisi tecnica.";

  // Le informazioni
  $("descrizione-cripto").textContent = s.descrizione || "La descrizione arriverà con uno dei prossimi giri automatici.";
  const numeri = $("numeri-info-cripto");
  numeri.innerHTML = "";
  const monete = (n) => (n ? numeroIt(n >= 1e9 ? n / 1e9 : n >= 1e6 ? n / 1e6 : n, n >= 1e6 ? 2 : 0) + (n >= 1e9 ? " miliardi" : n >= 1e6 ? " milioni" : "") : "–");
  if (info.nascita) aggiungiDato(numeri, "Nata il", dataBreve(info.nascita));
  aggiungiDato(numeri, "Monete in circolazione", monete(info.inCircolazione));
  aggiungiDato(numeri, "Monete massime possibili", info.massime ? monete(info.massime) : info.inCircolazione ? "senza limite" : "–", "",
    info.massime && info.inCircolazione ? `oggi ne esiste il ${percUno(info.inCircolazione / info.massime)}` :
    info.inCircolazione ? "se ne possono creare sempre di nuove: ogni moneta vale una parte più piccola del totale" : "");
  if (info.massimo) aggiungiDato(numeri, "Massimo di sempre", euroCripto(info.massimo), "", info.dataMassimo ? "il " + dataBreve(info.dataMassimo) : "");
  if (info.algoritmo) aggiungiDato(numeri, "Algoritmo", info.algoritmo);
  const fonti = [];
  if (s.fonteDescrizione) fonti.push(`Descrizione: ${s.fonteDescrizione}`);
  if (s.infoDel) fonti.push(`numeri: CoinGecko, aggiornati il ${dataBreve(s.infoDel)}`);
  $("fonte-info-cripto").textContent = fonti.length ? fonti.join(" · ") + "." : "I numeri arriveranno con uno dei prossimi giri automatici.";
  if (s.linkDescrizione) {
    const link = crea("a", "", " Leggi su Wikipedia");
    link.href = s.linkDescrizione;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    $("fonte-info-cripto").appendChild(link);
  }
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
