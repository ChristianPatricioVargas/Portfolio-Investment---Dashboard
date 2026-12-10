// agenti/cripto.js = le CRIPTOVALUTE (i calcoli li fa scripts/agenti/cripto.py su GitHub):
//   - nella pagina MERCATO, il blocco "Criptovalute": paura e avidità delle cripto, dominanza di Bitcoin ed Ethereum,
//     valore di tutte le cripto, correlazione con il Nasdaq e la tabella delle dieci più grandi (prezzi di CoinGecko);
//   - la SCHEDA di ogni criptovaluta (#titolo=BTC-EUR): è la pagina del titolo, con grafico, analisi tecnica e notizie,
//     più "Le informazioni" al posto delle parti delle aziende (conti, concorrenti, dividendi...);
//   - per la pagina Demo, le criptovalute che si possono comprare con soldi finti.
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

// ---------- Le schede delle criptovalute dentro l'analisi ----------
// Ogni criptovaluta con una scheda (data/cripto.json → "schede") entra in analisi.titoli con gruppo "cripto":
// così la pagina del titolo, il grafico e le notizie funzionano come per le azioni. Tutti i punti della pagina che
// scorrono analisi.titoli guardano il gruppo ("portafoglio", "watchlist"), quindi le cripto non finiscono altrove.
function unisciSchedeCripto() {
  for (const [sigla, s] of Object.entries((datiCripto || {}).schede || {})) {
    const vera = analisi.titoli[sigla];
    // Una criptovaluta del TUO portafoglio (data/titoli.json): la sua scheda degli agenti resta, e in più
    // riceve le informazioni della pagina Mercato (descrizione, monete in circolazione...)
    if (vera && vera.gruppo === "portafoglio" && /^cripto/i.test(vera.tipo || "")) {
      vera.cripto = s;
      if (!vera.tecnica) vera.tecnica = s.tecnica;
      continue;
    }
    if (vera && vera.gruppo !== "cripto") continue;     // mai sopra un titolo vero
    analisi.titoli[sigla] = { nome: s.nome || sigla, tipo: "Cripto", gruppo: "cripto", tecnica: s.tecnica, cripto: s };
  }
}

// I dati di oggi di una criptovaluta (CoinGecko) dalla sua sigla: "BTC-EUR" → { prezzo, oggi, cap, ... }
function mercatoCripto(sigla) {
  const s = ((datiCripto || {}).schede || {})[sigla];
  return s ? ((datiCripto || {}).mercati || []).find((m) => m.id === s.id) || null : null;
}

// Le criptovalute del TUO portafoglio: GitHub ne scarica il prezzo con quelli delle azioni, ma solo nei giorni
// di Borsa. Le cripto si scambiano sempre: se il prezzo di CoinGecko (aggiornato ogni 30 minuti, anche nel fine
// settimana) è più recente, usiamo quello. "chiusuraIeri" diventa il prezzo di 24 ore fa, così "oggi" = ultime 24 ore.
function aggiornaPrezziCripto() {
  const d = datiCripto || {};
  if (!d.mercatiAggiornati) return;
  for (const t of titoli.filter((x) => eCripto(x.ticker))) {
    const m = (d.mercati || []).find((x) => `${String(x.sigla).toUpperCase()}-EUR` === t.ticker);
    const vecchio = prezzi[t.ticker];
    if (!m || !(m.prezzo > 0) || (vecchio && vecchio.orario && vecchio.orario >= d.mercatiAggiornati)) continue;
    prezzi[t.ticker] = {
      prezzo: m.prezzo,
      chiusuraIeri: typeof m.oggi === "number" && m.oggi > -1 ? m.prezzo / (1 + m.oggi) : (vecchio || {}).chiusuraIeri || m.prezzo,
      borsa: "CoinGecko",
      orario: d.mercatiAggiornati,
    };
  }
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
  const cripto = eCripto(tickerAperto);
  $("sezione-info-cripto").hidden = !cripto || !voce || !voce.cripto;
  if (!cripto) return;
  for (const id of SEZIONI_SOLO_AZIENDE) $(id).hidden = true;
  // Se la possiedi, in alto ci sono il TUO valore e i tuoi numeri (app.js): qui aggiungiamo solo "Le informazioni"
  if (!voce || !voce.cripto || posizioni.some((p) => p.ticker === tickerAperto)) {
    if (voce && voce.cripto) disegnaInfoCripto(voce.cripto);
    return;
  }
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
  disegnaInfoCripto(s);
}

// Il riquadro "Le informazioni" di una criptovaluta: descrizione, monete, massimo di sempre
function disegnaInfoCripto(s) {
  const info = s.info || {};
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
