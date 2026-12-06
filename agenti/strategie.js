// agenti/strategie.js = le STRATEGIE, nella pagina Strumenti (pulsante "Strategie").
//   - "Le mie strategie": le crei tu, rispondendo a una domanda alla volta (quando entrare, quando uscire, il nome);
//   - "Prova sul passato": scegli una strategia, uno strumento (i tuoi titoli, la watchlist, VWCE, le criptovalute),
//     quanti anni e quanti soldi finti, e la pagina rifà giorno per giorno quello che la regola avrebbe fatto,
//     confrontandolo con "tenere e basta".
// Tutti i calcoli si fanno qui, nel browser, con le candele giornaliere dei grafici (data/grafici/<sigla>.json).
// Le strategie sono PERSONALI: restano nel browser di questo dispositivo e sono nel backup (dalla versione 8).
// GitHub non le vede. Una strategia non è un consiglio: la pagina dice cosa "direbbe la tua regola", la decisione è tua.

// ---------- I dati salvati sul dispositivo ----------

const CHIAVE_STRATEGIE = "strategie-v1";
const MASSIMO_STRATEGIE = 40;
const MINIMO_ENTRATE = 1;       // almeno una condizione per entrare
const MINIMO_USCITE = 2;        // almeno due modi per uscire (una regola e un limite di perdita, per partire)

// strategie = {
//   elenco: [{ id, nome, modo: "regole", per: "azioni" | "cripto" | "tutte", entrate: [condizione], uscite: [condizione],
//              creata, ultimaProva: { ticker, anni, rendimento, tenere, giorno } }],
//   prova: { strategia: "<id>", ticker: "VWCE.DE", anni: 3, capitale: 10000 }
// }
// condizione = { tipo: "sopraMedia", giorni: 50 }   (i tipi e i loro numeri sono in CONDIZIONI, qui sotto)
let strategie = { elenco: [], prova: {} };

// ---------- Le condizioni: tutte quelle che si possono scegliere ----------
// Per ogni tipo: dove si usa (entrata o uscita), come si chiama nel menu, i numeri da scegliere (con il valore
// di partenza e i limiti), la frase che la descrive e il controllo da fare su un giorno.
// d = i dati di quel giorno (vedi provaStrategia): prezzo di chiusura, medie, RSI, massimi e minimi, posizione aperta.

const CONDIZIONI = {
  // ---- Per entrare ----
  sopraMedia: {
    dove: "entrata", menu: "Il prezzo è sopra la sua media",
    numeri: [["giorni", "giorni", 50, 5, 250]],
    frase: (c) => `il prezzo è sopra la media degli ultimi ${c.giorni} giorni`,
    vale: (d, c) => d.media(c.giorni) !== null && d.prezzo > d.media(c.giorni),
  },
  incrocioSu: {
    dove: "entrata", menu: "La media veloce è sopra quella lenta",
    numeri: [["veloce", "giorni (veloce)", 20, 3, 100], ["lenta", "giorni (lenta)", 50, 10, 250]],
    frase: (c) => `la media a ${c.veloce} giorni è sopra quella a ${c.lenta} (il prezzo accelera)`,
    vale: (d, c) => d.media(c.veloce) !== null && d.media(c.lenta) !== null && d.media(c.veloce) > d.media(c.lenta),
  },
  rsiSotto: {
    dove: "entrata", menu: "L'RSI è sotto un valore (è sceso molto in fretta)",
    numeri: [["soglia", "", 30, 5, 60]],
    frase: (c) => `l'RSI a 14 giorni è sotto ${c.soglia} (è sceso molto in fretta)`,
    vale: (d, c) => d.rsi !== null && d.rsi < c.soglia,
  },
  nuovoMassimo: {
    dove: "entrata", menu: "Il prezzo fa un nuovo massimo",
    numeri: [["giorni", "giorni", 20, 5, 250]],
    frase: (c) => `il prezzo supera il massimo degli ultimi ${c.giorni} giorni`,
    vale: (d, c) => d.massimoPrima(c.giorni) !== null && d.prezzo > d.massimoPrima(c.giorni),
  },
  caloDalMassimo: {
    dove: "entrata", menu: "Il prezzo è sceso molto dal suo massimo",
    numeri: [["perc", "%", 20, 3, 90], ["giorni", "giorni", 250, 20, 750]],
    frase: (c) => `il prezzo è almeno il ${c.perc}% sotto il massimo degli ultimi ${c.giorni} giorni`,
    vale: (d, c) => d.massimoPrima(c.giorni) !== null && d.prezzo <= d.massimoPrima(c.giorni) * (1 - c.perc / 100),
  },
  // ---- Per uscire ----
  sottoMedia: {
    dove: "uscita", menu: "Il prezzo torna sotto la sua media",
    numeri: [["giorni", "giorni", 50, 5, 250]],
    frase: (c) => `il prezzo scende sotto la media degli ultimi ${c.giorni} giorni`,
    vale: (d, c) => d.media(c.giorni) !== null && d.prezzo < d.media(c.giorni),
  },
  incrocioGiu: {
    dove: "uscita", menu: "La media veloce scende sotto quella lenta",
    numeri: [["veloce", "giorni (veloce)", 20, 3, 100], ["lenta", "giorni (lenta)", 50, 10, 250]],
    frase: (c) => `la media a ${c.veloce} giorni scende sotto quella a ${c.lenta}`,
    vale: (d, c) => d.media(c.veloce) !== null && d.media(c.lenta) !== null && d.media(c.veloce) < d.media(c.lenta),
  },
  rsiSopra: {
    dove: "uscita", menu: "L'RSI sale sopra un valore (è salito molto in fretta)",
    numeri: [["soglia", "", 70, 40, 95]],
    frase: (c) => `l'RSI a 14 giorni sale sopra ${c.soglia} (è salito molto in fretta)`,
    vale: (d, c) => d.rsi !== null && d.rsi > c.soglia,
  },
  nuovoMinimo: {
    dove: "uscita", menu: "Il prezzo fa un nuovo minimo",
    numeri: [["giorni", "giorni", 10, 3, 250]],
    frase: (c) => `il prezzo scende sotto il minimo degli ultimi ${c.giorni} giorni`,
    vale: (d, c) => d.minimoPrima(c.giorni) !== null && d.prezzo < d.minimoPrima(c.giorni),
  },
  perdita: {
    dove: "uscita", menu: "Perdo una certa percentuale (limite di perdita)",
    numeri: [["perc", "%", 10, 1, 80]],
    frase: (c) => `perdo il ${c.perc}% dal prezzo d'acquisto (limite di perdita)`,
    vale: (d, c) => d.ingresso !== null && d.prezzo <= d.ingresso * (1 - c.perc / 100),
  },
  guadagno: {
    dove: "uscita", menu: "Guadagno una certa percentuale (obiettivo)",
    numeri: [["perc", "%", 25, 1, 500]],
    frase: (c) => `guadagno il ${c.perc}% dal prezzo d'acquisto (obiettivo)`,
    vale: (d, c) => d.ingresso !== null && d.prezzo >= d.ingresso * (1 + c.perc / 100),
  },
  dalPiuAlto: {
    dove: "uscita", menu: "Scende di una percentuale dal punto più alto (protegge il guadagno)",
    numeri: [["perc", "%", 15, 1, 80]],
    frase: (c) => `scende del ${c.perc}% dal punto più alto toccato dopo l'acquisto`,
    vale: (d, c) => d.piuAlto !== null && d.prezzo <= d.piuAlto * (1 - c.perc / 100),
  },
  giorni: {
    dove: "uscita", menu: "È passato un certo numero di giorni",
    numeri: [["giorni", "giorni", 60, 1, 1000]],
    frase: (c) => `sono passati ${c.giorni} giorni dall'acquisto`,
    vale: (d, c) => d.giorniDentro !== null && d.giorniDentro >= c.giorni,
  },
};

const tipiCondizione = (dove) => Object.keys(CONDIZIONI).filter((t) => CONDIZIONI[t].dove === dove);

// Una condizione nuova di un tipo, con i numeri di partenza
function nuovaCondizione(tipo) {
  const c = { tipo };
  for (const [chiave, , iniziale] of CONDIZIONI[tipo].numeri) c[chiave] = iniziale;
  return c;
}

// Tiene solo le condizioni valide di un elenco, con i numeri dentro i limiti
function pulisciCondizioni(lista, dove) {
  return (Array.isArray(lista) ? lista : [])
    .filter((c) => c && CONDIZIONI[c.tipo] && CONDIZIONI[c.tipo].dove === dove)
    .slice(0, 10)
    .map((c) => {
      const pulita = { tipo: c.tipo };
      for (const [chiave, , iniziale, minimo, massimo] of CONDIZIONI[c.tipo].numeri) {
        const n = Math.round(Number(c[chiave]));
        pulita[chiave] = Number.isFinite(n) ? Math.min(massimo, Math.max(minimo, n)) : iniziale;
      }
      return pulita;
    });
}

// ---------- Salvare, leggere, controllare ----------

function pulisciStrategia(s, i) {
  if (!s || typeof s.nome !== "string" || !s.nome.trim()) return null;
  const base = { id: String(s.id || Date.now() + "-" + i).slice(0, 40), nome: s.nome.trim().slice(0, 60),
                 creata: typeof s.creata === "string" ? s.creata.slice(0, 10) : oggiISO() };
  if (s.ultimaProva && typeof s.ultimaProva === "object" && typeof s.ultimaProva.rendimento === "number") {
    const u = s.ultimaProva;
    base.ultimaProva = { ticker: String(u.ticker || "").slice(0, 30), anni: Number(u.anni) || 0, rendimento: u.rendimento,
                         tenere: typeof u.tenere === "number" ? u.tenere : null, giorno: String(u.giorno || "").slice(0, 10) };
  }
  const entrate = pulisciCondizioni(s.entrate, "entrata"), uscite = pulisciCondizioni(s.uscite, "uscita");
  if (entrate.length < MINIMO_ENTRATE || uscite.length < 1) return null;
  const per = PER_COSA.some(([k]) => k === s.per) ? s.per : "tutte";
  return { ...base, modo: "regole", per, entrate, uscite };
}

function pulisciStrategie(dati) {
  const d = dati && typeof dati === "object" ? dati : {};
  const elenco = (Array.isArray(d.elenco) ? d.elenco : []).map(pulisciStrategia).filter(Boolean).slice(0, MASSIMO_STRATEGIE);
  const p = d.prova && typeof d.prova === "object" ? d.prova : {};
  const prova = {
    strategia: typeof p.strategia === "string" ? p.strategia : "",
    ticker: typeof p.ticker === "string" ? p.ticker : "",
    anni: [1, 2, 3, 5].includes(p.anni) ? p.anni : 3,
    capitale: numeroPositivo(Number(p.capitale)) || 10000,
  };
  return { elenco, prova };
}

function caricaStrategie() {
  try {
    return pulisciStrategie(JSON.parse(localStorage.getItem(CHIAVE_STRATEGIE) || "{}"));
  } catch (errore) {
    return pulisciStrategie({});
  }
}

function salvaStrategie() {
  try { localStorage.setItem(CHIAVE_STRATEGIE, JSON.stringify(strategie)); } catch (errore) { /* pazienza */ }
}

// Per cosa è pensata una strategia: azioni ed ETF, criptovalute o tutte e due. Le due cose si muovono in modo molto
// diverso (le cripto anche del 10% in un giorno), quindi una regola che va bene per una raramente va bene per l'altra.
const PER_COSA = [["azioni", "Azioni ed ETF"], ["cripto", "Criptovalute"], ["tutte", "Tutte e due"]];
const nomePerCosa = (per) => (PER_COSA.find(([k]) => k === per) || PER_COSA[2])[1];

const trovaStrategia = (id) => strategie.elenco.find((s) => s.id === id) || null;

// La strategia in una frase: "Entra quando ... e ...; esce quando ..., oppure ..."
function fraseStrategia(s) {
  const entrate = s.entrate.map((c) => CONDIZIONI[c.tipo].frase(c));
  const uscite = s.uscite.map((c) => CONDIZIONI[c.tipo].frase(c));
  const unisci = (lista, parola) => (lista.length < 2 ? lista.join("") : lista.slice(0, -1).join(", ") + ` ${parola} ` + lista.at(-1));
  return `Entra quando ${unisci(entrate, "e")}. Esce quando ${unisci(uscite, "oppure")}.`;
}

// ---------- La prova sul passato (il motore) ----------
// Regole del conto finto, uguali per tutte le strategie:
//   - si guarda la CHIUSURA di ogni giorno; se la regola scatta, si compra o si vende all'APERTURA del giorno dopo
//     (non si può comprare a un prezzo che si conosce solo a fine giornata);
//   - il limite di perdita e l'obiettivo di guadagno invece scattano DURANTE IL GIORNO, come un ordine stop dal broker
//     (si guardano il minimo e il massimo del giorno);
//   - si compra con tutti i soldi disponibili e si vende tutto (una posizione alla volta);
//   - dopo un'uscita si rientra solo quando le condizioni d'entrata sono tornate false almeno un giorno e poi di nuovo
//     vere (altrimenti, dopo un limite di perdita, si ricomprerebbe subito il giorno dopo);
//   - costi: 1 € a ordine e, per le criptovalute, l'1% di "spread" (la differenza tra prezzo d'acquisto e di vendita);
//   - le medie e l'RSI si calcolano anche sui giorni PRIMA del periodo scelto, così sono pronte dal primo giorno.

const SPREAD_CRIPTO = 0.01;

// L'RSI a 14 giorni (metodo di Wilder), giorno per giorno: lo stesso dell'analista tecnico
function rsiGiornoPerGiorno(valori, giorni = 14) {
  const risultato = new Array(valori.length).fill(null);
  if (valori.length <= giorni) return risultato;
  let rialzi = 0, ribassi = 0;
  for (let i = 1; i <= giorni; i++) {
    const v = valori[i] - valori[i - 1];
    rialzi += Math.max(v, 0) / giorni;
    ribassi += Math.max(-v, 0) / giorni;
  }
  for (let i = giorni; i < valori.length; i++) {
    if (i > giorni) {
      const v = valori[i] - valori[i - 1];
      rialzi = (rialzi * (giorni - 1) + Math.max(v, 0)) / giorni;
      ribassi = (ribassi * (giorni - 1) + Math.max(-v, 0)) / giorni;
    }
    risultato[i] = ribassi === 0 ? 100 : 100 - 100 / (1 + rialzi / ribassi);
  }
  return risultato;
}

// Il primo giorno del periodo: "anni" anni prima dell'ultimo giorno disponibile
function inizioProva(giorni, anni) {
  const ultimo = new Date(giorni.at(-1) + "T12:00:00Z");
  ultimo.setUTCFullYear(ultimo.getUTCFullYear() - anni);
  const limite = ultimo.toISOString().slice(0, 10);
  const i = giorni.findIndex((g) => g >= limite);
  return i < 0 ? 0 : i;
}

// candele = il file del grafico ({ giorni, apertura, chiusura, ... }); restituisce il racconto della prova
// I dati di un grafico pronti per le regole: medie, RSI, massimi e minimi si calcolano solo quando servono.
// fattore = per quanto moltiplicare i prezzi (1, oppure il cambio di oggi per portare in euro un titolo in dollari).
function preparaDati(candele, fattore = 1) {
  const chiusure = candele.chiusura.map((c) => c * fattore);
  const aperture = candele.apertura.map((a, i) => (a > 0 ? a * fattore : chiusure[i]));    // se manca l'apertura, la chiusura
  // Minimo e massimo del giorno (per il limite di perdita e l'obiettivo): se mancano, apertura e chiusura
  const minimi = chiusure.map((c, i) => (candele.minimo && candele.minimo[i] > 0 ? Math.min(candele.minimo[i] * fattore, c, aperture[i]) : Math.min(c, aperture[i])));
  const massimi = chiusure.map((c, i) => (candele.massimo && candele.massimo[i] > 0 ? Math.max(candele.massimo[i] * fattore, c, aperture[i]) : Math.max(c, aperture[i])));
  const medie = {};
  const media = (n, i) => { if (!medie[n]) medie[n] = mediaMobile(chiusure, n); return medie[n][i]; };
  const rsi = rsiGiornoPerGiorno(chiusure);
  const estremo = (n, i, funzione) => (i < n ? null : funzione(...chiusure.slice(i - n, i)));
  return { giorni: candele.giorni, chiusure, aperture, minimi, massimi, media, rsi, estremo };
}

// Il "conto" di una strategia su uno strumento: tutto quello che serve per andare avanti di un giorno.
// Si salva così com'è (le strategie al lavoro nel conto demo lo tengono da un giorno all'altro).
function nuovoStatoStrategia(capitale) {
  return { cassa: capitale, quote: 0, ingresso: null, piuAlto: null, giornoIngresso: null, speso: 0,
           ordine: null, motivo: "", pronto: true };
}

// Cosa vede la regola alla chiusura del giorno i
function vistaDelGiorno(stato, dati, i) {
  const entrata = stato.giornoIngresso === null ? -1 : dati.giorni.indexOf(stato.giornoIngresso);
  return {
    prezzo: dati.chiusure[i], rsi: dati.rsi[i], media: (n) => dati.media(n, i),
    massimoPrima: (n) => dati.estremo(n, i, Math.max), minimoPrima: (n) => dati.estremo(n, i, Math.min),
    ingresso: stato.ingresso, piuAlto: stato.piuAlto, giorniDentro: entrata < 0 ? null : i - entrata,
  };
}

// Cosa direbbe la regola alla chiusura del giorno i: { stato: "entra" | "dentro" | "esce" | "fuori", motivo }
function decisioneStrategia(stato, strategia, dati, i) {
  const d = vistaDelGiorno(stato, dati, i);
  if (stato.quote > 0) {
    const scattata = strategia.uscite.find((c) => CONDIZIONI[c.tipo].vale(d, c));
    return scattata ? { stato: "esce", motivo: CONDIZIONI[scattata.tipo].frase(scattata) } : { stato: "dentro" };
  }
  const tutte = strategia.entrate.every((c) => CONDIZIONI[c.tipo].vale(d, c));
  if (tutte && stato.pronto) return { stato: "entra", motivo: strategia.entrate.map((c) => CONDIZIONI[c.tipo].frase(c)).join(" e ") };
  return { stato: "fuori", attesa: tutte && !stato.pronto, tutte };
}

// Le uscite che funzionano come un ORDINE STOP dal broker: scattano durante il giorno, appena il prezzo tocca il livello,
// senza aspettare la chiusura. Le altre (medie, RSI, minimi, giorni, calo dal punto più alto) guardano la chiusura.
const USCITE_SUBITO = ["perdita", "guadagno"];

// Vende tutte le quote a "prezzo": restituisce l'operazione
function vendiStrategia(stato, giorno, prezzo, motivo, spread, subito = false) {
  const lordo = stato.quote * prezzo;
  stato.cassa = Math.max(lordo * (1 - spread) - COMMISSIONE_ORDINE, 0);
  const fatta = { giorno, verso: "vendi", prezzo, quantita: stato.quote, motivo, subito,
                  costi: COMMISSIONE_ORDINE + lordo * spread, risultato: stato.cassa / stato.speso - 1,
                  guadagnoEuro: stato.cassa - stato.speso };
  stato.quote = 0;
  stato.ingresso = stato.piuAlto = stato.giornoIngresso = null;
  return fatta;
}

// Il limite di perdita o l'obiettivo di guadagno toccati durante il giorno i, come un ordine stop:
// si guarda il minimo e il massimo del giorno. Se il prezzo APRE già oltre il livello (es. dopo una brutta notizia
// di notte), si vende all'apertura, come succede davvero con uno stop. Se nello stesso giorno sono toccati tutti e
// due, si conta il limite di perdita (la cosa peggiore: con i soli prezzi del giorno non si sa quale è venuto prima).
function usciteDuranteIlGiorno(stato, strategia, dati, i) {
  if (!(stato.quote > 0) || stato.ingresso === null) return null;
  const apertura = dati.aperture[i];
  const perdita = strategia.uscite.filter((c) => c.tipo === "perdita").map((c) => [c, stato.ingresso * (1 - c.perc / 100)])
    .sort((x, y) => y[1] - x[1])[0];                      // il limite più vicino
  if (perdita && dati.minimi[i] <= perdita[1]) {
    return { prezzo: Math.min(apertura, perdita[1]), motivo: CONDIZIONI.perdita.frase(perdita[0]) };
  }
  const guadagno = strategia.uscite.filter((c) => c.tipo === "guadagno").map((c) => [c, stato.ingresso * (1 + c.perc / 100)])
    .sort((x, y) => x[1] - y[1])[0];
  if (guadagno && dati.massimi[i] >= guadagno[1]) {
    return { prezzo: Math.max(apertura, guadagno[1]), motivo: CONDIZIONI.guadagno.frase(guadagno[0]) };
  }
  return null;
}

// Un giorno di lavoro:
//   1. all'APERTURA si esegue l'ordine deciso ieri;
//   2. DURANTE IL GIORNO possono scattare il limite di perdita e l'obiettivo di guadagno (come un ordine stop);
//   3. alla CHIUSURA la regola decide per domani.
// spread = 0 (azioni, ETF) o SPREAD_CRIPTO. Restituisce le operazioni fatte nel giorno (0, 1 o 2).
// valuta = false: esegue l'ordine ma non guarda altro (serve per l'ultimo giorno, che non è ancora finito).
function giornoStrategia(stato, strategia, dati, i, spread, valuta = true) {
  const fatte = [];
  const prezzo = dati.aperture[i];
  if (stato.ordine === "compra" && stato.cassa > COMMISSIONE_ORDINE) {
    const spesa = stato.cassa;
    stato.quote = Math.max(spesa - COMMISSIONE_ORDINE, 0) * (1 - spread) / prezzo;
    fatte.push({ giorno: dati.giorni[i], verso: "compra", prezzo, quantita: stato.quote, motivo: stato.motivo,
                 costi: COMMISSIONE_ORDINE + (spesa - COMMISSIONE_ORDINE) * spread });
    stato.speso = spesa;
    stato.cassa = 0;
    stato.ingresso = stato.piuAlto = prezzo;
    stato.giornoIngresso = dati.giorni[i];
  } else if (stato.ordine === "vendi" && stato.quote > 0) {
    fatte.push(vendiStrategia(stato, dati.giorni[i], prezzo, stato.motivo, spread));
  }
  stato.ordine = null;
  stato.motivo = "";
  if (!valuta) return fatte;
  const stop = usciteDuranteIlGiorno(stato, strategia, dati, i);
  if (stop) {
    fatte.push(vendiStrategia(stato, dati.giorni[i], stop.prezzo, stop.motivo, spread, true));
    stato.pronto = false;                                  // si rientra solo dopo che l'entrata è tornata falsa
  }
  if (stato.quote > 0) stato.piuAlto = Math.max(stato.piuAlto, dati.chiusure[i]);
  const decisione = decisioneStrategia(stato, strategia, dati, i);
  if (decisione.stato === "esce") { stato.ordine = "vendi"; stato.motivo = decisione.motivo; stato.pronto = false; }
  else if (decisione.stato === "entra") { stato.ordine = "compra"; stato.motivo = decisione.motivo; }
  else if (decisione.stato === "fuori" && !decisione.tutte) stato.pronto = true;
  return fatte;
}

// La prova sul passato. candele = il file del grafico ({ giorni, apertura, chiusura, ... })
function provaStrategia(strategia, candele, { anni, capitale, cripto }) {
  const dati = preparaDati(candele);
  const { giorni, chiusure, aperture } = dati;
  const inizio = inizioProva(giorni, anni);
  const spread = cripto ? SPREAD_CRIPTO : 0;
  const ultimo = giorni.length - 1;

  // "Tenere e basta": tutto il capitale comprato all'apertura del primo giorno, mai venduto
  const quoteTenere = Math.max(capitale - COMMISSIONE_ORDINE, 0) * (1 - spread) / aperture[inizio];

  const stato = nuovoStatoStrategia(capitale);
  const operazioni = [], valori = [], tenere = [];
  let giorniDentro = 0, chiuse = 0, vincenti = 0;
  for (let i = inizio; i <= ultimo; i++) {
    for (const fatta of giornoStrategia(stato, strategia, dati, i, spread, i < ultimo)) {
      operazioni.push(fatta);
      if (fatta.verso === "vendi") { chiuse++; if (fatta.risultato > 0) vincenti++; }
    }
    if (stato.quote > 0) giorniDentro++;
    valori.push([giorni[i], stato.cassa + stato.quote * chiusure[i]]);
    tenere.push([giorni[i], quoteTenere * chiusure[i]]);
  }

  // Cosa direbbe la regola oggi (con la chiusura dell'ultimo giorno)
  const decisione = decisioneStrategia(stato, strategia, dati, ultimo);
  const oggi = decisione.stato === "fuori" ? { stato: "fuori", attesa: decisione.attesa } : decisione;

  // Il calo peggiore: la discesa più grande dal punto più alto del conto
  const caloPeggiore = caloMassimo(valori), caloTenere = caloMassimo(tenere);

  // Anno per anno: da fine anno precedente (o dal primo giorno) a fine anno (o all'ultimo giorno)
  const anniRighe = [];
  let partenza = 0;
  for (let k = 0; k < valori.length; k++) {
    const anno = valori[k][0].slice(0, 4);
    if (k === valori.length - 1 || valori[k + 1][0].slice(0, 4) !== anno) {
      const base = partenza === 0 ? capitale : valori[partenza - 1][1];
      const baseT = partenza === 0 ? capitale : tenere[partenza - 1][1];
      anniRighe.push({ anno, dal: valori[partenza][0], al: valori[k][0],
                       strategia: valori[k][1] / base - 1, tenere: tenere[k][1] / baseT - 1 });
      partenza = k + 1;
    }
  }

  return {
    dal: giorni[inizio], al: giorni[ultimo], valuta: candele.valuta || "EUR",
    finale: valori.at(-1)[1], rendimento: valori.at(-1)[1] / capitale - 1,
    finaleTenere: tenere.at(-1)[1], rendimentoTenere: tenere.at(-1)[1] / capitale - 1,
    caloPeggiore, caloTenere, operazioni, chiuse, vincenti, dentro: stato.quote > 0,
    tempoDentro: giorniDentro / valori.length, anni: anniRighe, valori, tenere, oggi,
  };
}

// La discesa più grande dal punto più alto: [[giorno, valore], ...] → −0,38
function caloMassimo(serie) {
  let massimo = -Infinity, calo = 0;
  for (const [, v] of serie) {
    massimo = Math.max(massimo, v);
    calo = Math.min(calo, v / massimo - 1);
  }
  return calo;
}

// ---------- La pagina: il pulsante "Strategie" di Strumenti ----------

STRUMENTI.push(["strategie", "Strategie", () => disegnaPaginaStrategie()]);

let bozzaStrategia = null;      // la strategia che stai creando o cambiando (null = editor chiuso)
let passoBozza = 1;             // a che domanda sei: 1 per cosa, 2 entrare, 3 uscire, 4 riepilogo, 5 nome
let provaInCorso = 0;           // per ignorare le prove vecchie se nel frattempo hai cambiato scelta

function disegnaPaginaStrategie() {
  const editor = bozzaStrategia !== null;
  $("editor-strategia").hidden = !editor;
  $("sezione-mie-strategie").hidden = editor;
  // La prova compare solo quando hai almeno una strategia
  $("sezione-prova-strategia").hidden = editor || !strategie.elenco.length;
  if (editor) { disegnaEditorStrategia(); return; }
  disegnaSceltaProva();
  disegnaMieStrategie();
  disegnaProvaStrategia();
}

// Gli strumenti su cui provare: i tuoi titoli, la watchlist e le criptovalute (quelli con i prezzi passati)
// (solo quelli per cui è pensata la strategia: azioni ed ETF, criptovalute o tutti)
function strumentiDaProvare(per = "tutte") {
  const gruppi = [["portafoglio", "I tuoi titoli"], ["watchlist", "Watchlist"], ["cripto", "Criptovalute"]]
    .filter(([gruppo]) => per === "tutte" || (per === "cripto") === (gruppo === "cripto"));
  return gruppi.map(([gruppo, nome]) => [nome, Object.entries(analisi.titoli || {})
    .filter(([, v]) => v.gruppo === gruppo && v.tecnica)
    .map(([ticker, v]) => [ticker, v.nome || ticker])
    .sort((a, b) => a[1].localeCompare(b[1], "it"))]).filter(([, lista]) => lista.length);
}

function disegnaSceltaProva() {
  const p = strategie.prova;
  if (!trovaStrategia(p.strategia)) p.strategia = strategie.elenco.length ? strategie.elenco[0].id : "";
  const scelta = $("strategia-scelta");
  scelta.innerHTML = "";
  for (const s of strategie.elenco) {
    const voce = crea("option", "", s.nome);
    voce.value = s.id;
    scelta.appendChild(voce);
  }
  scelta.value = p.strategia;

  const titolo = $("strategia-titolo");
  titolo.innerHTML = "";
  const elenchi = strumentiDaProvare((trovaStrategia(p.strategia) || {}).per);
  const tutti = elenchi.flatMap(([, lista]) => lista.map(([t]) => t));
  if (!tutti.includes(p.ticker)) {
    p.ticker = tutti.includes(SIGLA_INDICE_MONDO) ? SIGLA_INDICE_MONDO : tutti.includes("BTC-EUR") ? "BTC-EUR" : tutti[0] || "";
  }
  for (const [nome, lista] of elenchi) {
    const gruppo = crea("optgroup");
    gruppo.label = nome;
    for (const [ticker, nomeTitolo] of lista) {
      const voce = crea("option", "", nomeTitolo);
      voce.value = ticker;
      gruppo.appendChild(voce);
    }
    titolo.appendChild(gruppo);
  }
  titolo.value = p.ticker;

  const anni = $("strategia-anni");
  anni.innerHTML = "";
  for (const n of [1, 2, 3, 5]) {
    const pulsante = crea("button", n === p.anni ? "attivo" : "", n === 1 ? "1 anno" : `${n} anni`);
    pulsante.type = "button";
    pulsante.setAttribute("aria-pressed", String(n === p.anni));
    pulsante.onclick = () => { p.anni = n; salvaStrategie(); disegnaPaginaStrategie(); };
    anni.appendChild(pulsante);
  }
  if (document.activeElement !== $("strategia-capitale")) $("strategia-capitale").value = numeroIt(p.capitale, 0);
}

// "Ha fatto meglio di tenere", "ha perso meno che tenere"...
function confrontoConTenere(r) {
  const punti = (r.rendimento - r.rendimentoTenere) * 100;
  const differenza = `${numeroIt(Math.abs(punti), 1)} punti`;
  if (Math.abs(punti) < 0.05) return "È andata come tenere.";
  if (r.rendimento < 0 && r.rendimentoTenere < 0) {
    return punti > 0 ? `Ha perso meno che tenere (${differenza} in meno di perdita).` : `Ha perso più che tenere (${differenza} in più).`;
  }
  if (r.rendimento >= 0 && r.rendimentoTenere < 0) return "Ha guadagnato mentre tenere perdeva.";
  if (r.rendimento < 0 && r.rendimentoTenere >= 0) return "Ha perso mentre tenere guadagnava.";
  return punti > 0 ? `Ha fatto meglio di tenere (${differenza} in più).` : `Ha fatto peggio di tenere (${differenza} in meno).`;
}

// Cosa direbbe la regola oggi
function testoOggiStrategia(oggi) {
  if (!oggi) return null;
  if (oggi.stato === "entra") return ["Entra", "tutte le condizioni d'entrata sono vere all'ultima chiusura."];
  if (oggi.stato === "dentro") return ["Resta dentro", "nessuna condizione d'uscita è scattata."];
  if (oggi.stato === "esce") return ["Esci", oggi.motivo + "."];
  if (oggi.attesa) return ["Resta fuori", "le condizioni d'entrata sono vere, ma dopo l'ultima uscita la regola aspetta che diventino false e poi di nuovo vere."];
  return ["Resta fuori", "le condizioni d'entrata non sono tutte vere."];
}

async function disegnaProvaStrategia() {
  const p = strategie.prova;
  const strategia = trovaStrategia(p.strategia);
  const area = $("risultato-strategia");
  $("frase-regola-strategia").textContent = strategia ? fraseStrategia(strategia) : "";
  area.innerHTML = "";
  if (!strategia || !p.ticker) return;
  const numero = ++provaInCorso;
  const candele = await caricaGrafico(p.ticker);
  if (numero !== provaInCorso) return;            // nel frattempo hai cambiato scelta
  area.innerHTML = "";
  if (!candele || candele.giorni.length < 60) {
    area.appendChild(crea("p", "vuoto", "Per questo strumento non ci sono abbastanza prezzi passati."));
    return;
  }
  const voce = analisi.titoli[p.ticker] || {};
  const r = provaStrategia(strategia, candele, { anni: p.anni, capitale: p.capitale, cripto: voce.gruppo === "cripto" });
  const nomeTitolo = voce.nome || p.ticker;
  const soldi = (n) => (r.valuta === "EUR" ? euro(n) : numeroIt(n, 0) + " " + r.valuta);

  // La frase grande
  area.appendChild(crea("p", "frase-agente",
    `${strategia.nome} su ${nomeTitolo}, dal ${dataBreve(r.dal)}: ${percUno(r.rendimento, true)}. ` +
    `Tenere e basta: ${percUno(r.rendimentoTenere, true)}. ${confrontoConTenere(r)}`));

  // Cosa direbbe oggi
  const oggi = testoOggiStrategia(r.oggi);
  if (oggi) {
    const box = crea("div", "oggi-strategia");
    box.append(crea("span", "etichetta", `Oggi la regola direbbe (chiusura del ${dataBreve(r.al)})`), crea("b", "", oggi[0]),
               crea("span", "", ": " + oggi[1]), crea("small", "tenue", " È la tua regola che parla, non un consiglio."));
    area.appendChild(box);
  }

  // I numeri
  const numeri = crea("div", "numeri-ipotesi");
  const dato = (etichetta, valore, sotto, classe = "") => {
    const b = crea("div", "numero-ipotesi");
    b.append(crea("span", "etichetta", etichetta), crea("b", classe, valore));
    if (sotto) b.appendChild(crea("small", "tenue", sotto));
    numeri.appendChild(b);
  };
  dato("La strategia", soldi(r.finale), `partendo da ${soldi(p.capitale)}`, classeColore(r.rendimento));
  dato("Tenere e basta", soldi(r.finaleTenere), "comprato il primo giorno, mai venduto", classeColore(r.rendimentoTenere));
  dato("Operazioni", `${r.operazioni.length}`, r.chiuse ? `${r.vincenti} su ${r.chiuse} vendite in guadagno` : "nessuna vendita");
  dato("Tempo investito", percUno(r.tempoDentro), "il resto del tempo i soldi erano fermi");
  dato("Calo peggiore", percUno(r.caloPeggiore), `tenere: ${percUno(r.caloTenere)}`);
  area.appendChild(numeri);

  // Il grafico: la strategia contro tenere
  const grafico = crea("div", "area-grafico-strumento");
  area.appendChild(grafico);
  const punti = (lista) => lista.map(([g, v]) => [new Date(g + "T12:00:00Z").getTime(), v]);
  requestAnimationFrame(() => graficoStrumento(grafico, [
    { nome: "La strategia", classe: "medio", punti: punti(r.valori) },
    { nome: "Tenere e basta", classe: "confronto", tratteggiata: true, punti: punti(r.tenere) },
  ], { testoY: (y) => (r.valuta === "EUR" ? euroCompatto(y) : numeroIt(y, 0)), descrizione: "La strategia contro tenere e basta",
       testoX: (x) => new Date(x).toLocaleDateString("it-IT", { month: "short", year: "2-digit" }) }));

  // Anno per anno
  area.appendChild(crea("p", "titoletto", "Anno per anno"));
  const tabella = crea("table", "tabella");
  const corpo = intestaTabella(tabella, [["Anno", ""], ["La strategia", "destra"], ["Tenere", "destra"], ["Differenza", "destra"]]);
  for (const a of r.anni) {
    const riga = corpo.insertRow();
    // Anni non interi: il primo (se non parte a inizio gennaio) e l'ultimo (se non arriva a fine dicembre)
    const parziale = a === r.anni[0] && a.dal.slice(5) > "01-07" ? ` (dal ${dataBreve(a.dal)})` :
      a === r.anni.at(-1) && a.al.slice(5) < "12-24" ? ` (fino al ${dataBreve(a.al)})` : "";
    const punti = (a.strategia - a.tenere) * 100;
    riga.append(crea("td", "", a.anno + parziale), crea("td", "numero destra " + classeColore(a.strategia), percUno(a.strategia, true)),
                crea("td", "numero destra " + classeColore(a.tenere), percUno(a.tenere, true)),
                crea("td", "numero destra " + classeColore(punti), `${punti >= 0 ? "+" : "−"}${numeroIt(Math.abs(punti), 1)} punti`));
  }
  const scorri = crea("div", "scorri");
  scorri.appendChild(tabella);
  area.appendChild(scorri);
  area.appendChild(crea("p", "suggerimento",
    "Se un anno va benissimo e un altro malissimo, il risultato totale può essere fortuna: guarda se la strategia regge in anni diversi."));

  // Le operazioni
  if (r.operazioni.length) {
    const dettagli = crea("details", "glossario");
    dettagli.appendChild(crea("summary", "", `Le operazioni (${r.operazioni.length})`));
    const t = crea("table", "tabella");
    const c = intestaTabella(t, [["Giorno", ""], ["Cosa", ""], ["Prezzo", "destra"], ["Perché", ""], ["Risultato", "destra"]]);
    for (const o of r.operazioni.slice(-100).reverse()) {
      const riga = c.insertRow();
      riga.append(crea("td", "", dataBreve(o.giorno)), crea("td", "", o.verso === "compra" ? "Compra" : "Vende"),
                  crea("td", "numero destra", prezzoIn(o.prezzo, r.valuta)), crea("td", "tenue", o.motivo + (o.subito ? " — durante il giorno" : "")),
                  crea("td", "numero destra " + (o.risultato === undefined ? "" : classeColore(o.risultato)),
                       o.risultato === undefined ? "" : percUno(o.risultato, true)));
    }
    const s = crea("div", "scorri");
    s.appendChild(t);
    dettagli.appendChild(s);
    if (r.operazioni.length > 100) dettagli.appendChild(crea("p", "suggerimento", "Qui ci sono le ultime 100."));
    area.appendChild(dettagli);
  }

  const note = [];
  if (r.dal > inizioAnniFa(p.anni)) note.push(`I prezzi di questo strumento partono dal ${dataBreve(r.dal)}: la prova copre meno anni.`);
  if (r.valuta !== "EUR") note.push(`Prezzi in ${r.valuta}: capitale e risultati sono nella valuta del titolo (i cambi non sono contati).`);
  note.push(voce.gruppo === "cripto" ? "Costi contati: 1 € a ordine e l'1% di spread a ogni acquisto e vendita." : "Costi contati: 1 € a ordine.");
  area.appendChild(crea("p", "fonte-notizie", note.join(" ") + " Niente tasse e dividendi. Prezzi giornalieri di Yahoo Finance."));

  // Le tue strategie ricordano l'ultima prova (si vede nell'elenco)
  const mia = strategie.elenco.find((s) => s.id === strategia.id);
  if (mia) {
    mia.ultimaProva = { ticker: p.ticker, anni: p.anni, rendimento: r.rendimento, tenere: r.rendimentoTenere, giorno: oggiISO() };
    salvaStrategie();
    disegnaMieStrategie();
  }
}

// Il giorno di "anni" anni fa (per capire se i prezzi partono più tardi)
function inizioAnniFa(anni) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - anni);
  d.setDate(d.getDate() + 10);       // un po' di margine: weekend e festivi all'inizio
  return d.toISOString().slice(0, 10);
}

function provaQuesta(id) {
  strategie.prova.strategia = id;
  salvaStrategie();
  disegnaPaginaStrategie();
  $("sezione-prova-strategia").scrollIntoView({ behavior: "smooth", block: "start" });
}

// Un pulsante piccolo
function pulsanteStrategia(testo, azione, classe = "pulsante secondario") {
  const b = crea("button", classe, testo);
  b.type = "button";
  b.onclick = azione;
  return b;
}

function disegnaMieStrategie() {
  const area = $("elenco-mie-strategie");
  area.innerHTML = "";
  if (!strategie.elenco.length) {
    area.appendChild(crea("p", "vuoto", "Non hai ancora strategie. Creane una: la pagina ti fa una domanda alla volta."));
    return;
  }
  for (const s of strategie.elenco) {
    const scheda = crea("div", "scheda-strategia");
    const titolo = crea("div", "titolo-strategia");
    titolo.append(crea("b", "", s.nome), crea("span", "chip per-" + s.per, nomePerCosa(s.per)));
    scheda.append(titolo, crea("p", "", fraseStrategia(s)));
    const u = s.ultimaProva;
    if (u) {
      const nome = (analisi.titoli[u.ticker] || {}).nome || u.ticker;
      scheda.appendChild(crea("small", "tenue",
        `Ultima prova: ${nome}, ${u.anni === 1 ? "1 anno" : u.anni + " anni"}: ${percUno(u.rendimento, true)}` +
        (u.tenere === null ? "" : ` (tenere ${percUno(u.tenere, true)})`) + "."));
    }
    scheda.appendChild(crea("small", "tenue dove-lavora", doveLavora(s.id)));
    const pulsanti = crea("div", "pulsanti-strategia");
    pulsanti.append(
      pulsanteStrategia("Prova", () => provaQuesta(s.id), "pulsante"),
      pulsanteStrategia("Modifica", () => apriEditorStrategia(s, s.id)),
      pulsanteStrategia("Copia", () => apriEditorStrategia({ ...s, nome: s.nome + " (copia)" }, null)),
      pulsanteStrategia("Elimina", () => {
        // Se sta lavorando nel conto demo, eliminandola si ferma (vende al prezzo di adesso)
        const alLavoro = lavoriAttivi().filter((l) => l.strategia === s.id);
        if (!confirm(`Eliminare la strategia "${s.nome}"?` + (alLavoro.length ? ` Sta lavorando nel conto demo su ${alLavoro.length === 1 ? "uno strumento" : alLavoro.length + " strumenti"}: ` +
                     "si ferma, vende al prezzo di adesso e i soldi tornano nella liquidità del conto demo." : ""))) return;
        alLavoro.forEach(fermaLavoro);
        strategie.elenco = strategie.elenco.filter((x) => x.id !== s.id);
        salvaStrategie();
        disegnaPaginaStrategie();
      }),
    );
    scheda.appendChild(pulsanti);
    area.appendChild(scheda);
  }
}

// ---------- L'editor: una domanda alla volta ----------

let idInModifica = null;        // null = strategia nuova (o copia)

function apriEditorStrategia(base, id) {
  bozzaStrategia = JSON.parse(JSON.stringify(base));
  delete bozzaStrategia.ultimaProva;
  idInModifica = id;
  passoBozza = 1;
  disegnaPaginaStrategie();
  $("editor-strategia").scrollIntoView({ block: "start" });
}

function chiudiEditorStrategia() {
  bozzaStrategia = null;
  disegnaPaginaStrategie();
}

const PASSI_STRATEGIA = ["Per cosa è pensata?", "Quando entrare?", "Quando uscire?", "Ecco la tua strategia", "Come la chiami?"];

// Una riga dell'editor: il tipo di condizione e i suoi numeri, scritti come una frase
function rigaCondizione(lista, indice, dove, minimo) {
  const c = lista[indice];
  const riga = crea("div", "condizione-strategia");
  const tipo = crea("select");
  tipo.setAttribute("aria-label", dove === "entrata" ? "Condizione per entrare" : "Modo per uscire");
  for (const t of tipiCondizione(dove)) {
    const voce = crea("option", "", CONDIZIONI[t].menu);
    voce.value = t;
    tipo.appendChild(voce);
  }
  tipo.value = c.tipo;
  tipo.onchange = () => { lista[indice] = nuovaCondizione(tipo.value); disegnaEditorStrategia(); };
  riga.appendChild(tipo);
  const numeri = crea("div", "numeri-condizione");
  for (const [chiave, unita, , min, max] of CONDIZIONI[c.tipo].numeri) {
    const etichetta = crea("label", "");
    const campo = crea("input");
    campo.type = "number";
    campo.inputMode = "numeric";
    campo.min = min;
    campo.max = max;
    campo.value = c[chiave];
    campo.oninput = () => {
      const n = Math.round(Number(campo.value));
      if (Number.isFinite(n)) c[chiave] = Math.min(max, Math.max(min, n));
      $("frase-bozza").textContent = fraseCondizioni(lista, dove);
    };
    etichetta.append(campo, document.createTextNode(" " + unita));
    numeri.appendChild(etichetta);
  }
  riga.appendChild(numeri);
  const togli = pulsanteStrategia("✕", () => { lista.splice(indice, 1); disegnaEditorStrategia(); }, "pulsante-togli");
  togli.setAttribute("aria-label", "Togli questa condizione");
  togli.disabled = lista.length <= minimo;
  riga.appendChild(togli);
  return riga;
}

function fraseCondizioni(lista, dove) {
  const frasi = lista.map((c) => CONDIZIONI[c.tipo].frase(c));
  return (dove === "entrata" ? "Entra quando " + frasi.join(" e ") : "Esce quando " + frasi.join(", oppure ")) + ".";
}

// Controlla il passo: restituisce il problema da mostrare, o "" se si può andare avanti
function problemaPasso() {
  const b = bozzaStrategia;
  const lista = passoBozza === 2 ? b.entrate : passoBozza === 3 ? b.uscite : [];
  const incrocio = lista.find((c) => (c.tipo === "incrocioSu" || c.tipo === "incrocioGiu") && c.veloce >= c.lenta);
  if (incrocio) return "Nella condizione delle medie, la media veloce deve avere meno giorni di quella lenta.";
  if (passoBozza === 3 && b.uscite.length < MINIMO_USCITE) return `Servono almeno ${MINIMO_USCITE} modi per uscire.`;
  return "";
}

function disegnaEditorStrategia() {
  const b = bozzaStrategia;
  const passi = PASSI_STRATEGIA;
  const ultimo = passi.length;
  $("titolo-editor-strategia").textContent = `${idInModifica ? "Modifica la strategia" : "Nuova strategia"} · domanda ${passoBozza} di ${ultimo}`;
  $("domanda-strategia").textContent = passi[passoBozza - 1];
  const area = $("corpo-editor-strategia");
  area.innerHTML = "";
  const spiega = (testo) => area.appendChild(crea("p", "suggerimento", testo));
  const passoNome = passoBozza === ultimo;

  if (passoBozza === 1) {
    spiega("Azioni e criptovalute si muovono in modo molto diverso (le cripto anche del 10% in un giorno): una regola " +
      "che funziona per le une raramente funziona per le altre. La scelta decide su cosa puoi provarla.");
    const scelte = crea("div", "selettore selettore-ipotesi");
    scelte.setAttribute("role", "group");
    for (const [chiave, nome] of PER_COSA) {
      const pulsante = crea("button", chiave === b.per ? "attivo" : "", nome);
      pulsante.type = "button";
      pulsante.setAttribute("aria-pressed", String(chiave === b.per));
      pulsante.onclick = () => { b.per = chiave; disegnaEditorStrategia(); };
      scelte.appendChild(pulsante);
    }
    area.appendChild(scelte);
    if (b.per === "tutte") spiega("Attenzione: è difficile che la stessa regola vada bene per tutte e due. Provala su entrambe prima di fidarti.");
  } else if (passoBozza === 2 || passoBozza === 3) {
    const entrata = passoBozza === 2;
    const lista = entrata ? b.entrate : b.uscite;
    spiega(entrata
      ? "Scegli quando la strategia compra. Se metti più condizioni, devono essere vere tutte nello stesso giorno."
      : "Scegli quando la strategia vende. Se metti più modi, basta il primo che succede. Ne servono almeno due: per " +
        "esempio una regola e un limite di perdita, così una perdita non può crescere senza fine.");
    lista.forEach((_, i) => area.appendChild(rigaCondizione(lista, i, entrata ? "entrata" : "uscita", entrata ? MINIMO_ENTRATE : MINIMO_USCITE)));
    const aggiungi = pulsanteStrategia(entrata ? "+ Aggiungi un'altra condizione per entrare (devono valere tutte)"
                                               : "+ Aggiungi un altro modo per uscire (basta il primo che succede)", () => {
      const usati = new Set(lista.map((c) => c.tipo));
      const tipo = tipiCondizione(entrata ? "entrata" : "uscita").find((t) => !usati.has(t)) || tipiCondizione(entrata ? "entrata" : "uscita")[0];
      lista.push(nuovaCondizione(tipo));
      disegnaEditorStrategia();
    }, "pulsante secondario aggiungi-condizione");
    aggiungi.disabled = lista.length >= 10;
    area.appendChild(aggiungi);
    area.appendChild(crea("p", "frase-bozza", fraseCondizioni(lista, entrata ? "entrata" : "uscita"))).id = "frase-bozza";
  } else if (passoBozza === 4) {
    area.appendChild(crea("p", "frase-agente", fraseStrategia(b)));
    spiega("Controlla che dica quello che vuoi. Nella prova sul passato: la regola guarda la chiusura di ogni giorno e " +
      "compra o vende all'apertura del giorno dopo, con tutti i soldi; il limite di perdita e l'obiettivo di guadagno " +
      "invece vendono il giorno stesso, appena il prezzo li tocca (come un ordine stop); dopo un'uscita rientra solo quando le condizioni " +
      "d'entrata sono tornate false e poi di nuovo vere.");
  }
  if (passoNome) {
    if (!b.nome) b.nome = "La mia strategia";
    const etichetta = crea("label", "campo-nome-strategia", "Nome ");
    const campo = crea("input");
    campo.type = "text";
    campo.maxLength = 60;
    campo.value = b.nome;
    campo.oninput = () => { b.nome = campo.value; };
    etichetta.appendChild(campo);
    area.appendChild(etichetta);
    area.appendChild(crea("small", "tenue", fraseStrategia(b)));
  }

  const problema = $("problema-strategia");
  problema.textContent = "";
  const pulsanti = $("pulsanti-editor-strategia");
  pulsanti.innerHTML = "";
  pulsanti.append(
    pulsanteStrategia("Annulla", chiudiEditorStrategia),
    pulsanteStrategia("‹ Indietro", () => { passoBozza--; disegnaEditorStrategia(); }),
    pulsanteStrategia(passoNome ? "Salva la strategia" : "Avanti ›", () => {
      const testo = problemaPasso();
      if (testo) { problema.textContent = testo; return; }
      if (!passoNome) { passoBozza++; disegnaEditorStrategia(); return; }
      salvaBozzaStrategia();
    }, "pulsante"),
  );
  pulsanti.children[1].disabled = passoBozza === 1;
}

function salvaBozzaStrategia() {
  const b = bozzaStrategia;
  b.nome = (b.nome || "").trim() || "La mia strategia";
  const id = idInModifica || "s" + Date.now();
  const vecchia = strategie.elenco.find((s) => s.id === id);
  const pulita = pulisciStrategia({ ...b, id, creata: vecchia ? vecchia.creata : oggiISO() }, 0);
  if (!pulita) { $("problema-strategia").textContent = "La strategia non è completa."; return; }
  if (vecchia) strategie.elenco[strategie.elenco.indexOf(vecchia)] = pulita;
  else if (strategie.elenco.length >= MASSIMO_STRATEGIE) { $("problema-strategia").textContent = `Al massimo ${MASSIMO_STRATEGIE} strategie.`; return; }
  else strategie.elenco.unshift(pulita);
  strategie.prova.strategia = id;           // la provi subito
  salvaStrategie();
  bozzaStrategia = null;
  disegnaPaginaStrategie();
  $("sezione-prova-strategia").scrollIntoView({ block: "start" });
}

function collegaStrategie() {
  $("strategia-scelta").onchange = (e) => { strategie.prova.strategia = e.target.value; salvaStrategie(); disegnaPaginaStrategie(); };
  $("strategia-titolo").onchange = (e) => { strategie.prova.ticker = e.target.value; salvaStrategie(); disegnaPaginaStrategie(); };
  $("strategia-capitale").onchange = (e) => {
    const n = Number(String(e.target.value).replace(/\./g, "").replace(",", "."));
    strategie.prova.capitale = n >= 100 ? Math.min(n, 10000000) : 10000;
    salvaStrategie();
    disegnaPaginaStrategie();
  };
  $("nuova-strategia").onclick = () => apriEditorStrategia(bozzaNuovaStrategia(), null);
}

// Una strategia nuova parte da: azioni ed ETF, una condizione per entrare e le due uscite obbligatorie
function bozzaNuovaStrategia() {
  return { nome: "", modo: "regole", per: "azioni", entrate: [nuovaCondizione("sopraMedia")],
           uscite: [nuovaCondizione("sottoMedia"), nuovaCondizione("perdita")] };
}

// ---------- Le strategie al lavoro nel conto demo ----------
// Nella pagina Demo scegli una tua strategia, su cosa farla lavorare e quanti soldi del conto demo darle.
// Da quel momento compra e vende da sola con quei soldi, seguendo la sua regola (lo stesso motore della prova sul
// passato, che invece di guardare indietro va avanti un giorno alla volta). Non serve GitHub: quando apri la pagina,
// ogni strategia RECUPERA i giorni passati dall'ultima volta (chiusure dei grafici), quindi il risultato è lo stesso
// che tu apra la pagina ogni giorno o una volta a settimana. Si guardano solo i giorni GIÀ FINITI (prima di oggi).
// La stessa strategia può lavorare su più strumenti insieme, ognuno con i suoi soldi. Le regole sono quelle di oggi
// della strategia: se la modifichi in Strumenti, dal giorno dopo lavora con le regole nuove.
// Il lavoro sta dentro il conto demo (demo.conto.lavori): se chiudi il conto, sparisce con lui.
//
// lavoro = { id, strategia (id), ticker ("BTC-EUR", "SAP.DE"), chiave del conto demo, nome, importo, dal, prezzoInizio,
//            ultimo (l'ultimo giorno già guardato), ultimoPrezzo, stato (vedi nuovoStatoStrategia), fermato: null | { giorno, valore } }

const MINIMO_LAVORO = 50;          // con meno di 50 € la commissione di 1 € pesa troppo

function pulisciLavori(lista) {
  return (Array.isArray(lista) ? lista : [])
    .filter((l) => l && typeof l.ticker === "string" && typeof l.chiave === "string" && numeroDemo(l.importo) > 0 && l.stato)
    .slice(-40)
    .map((l) => ({
      id: String(l.id || Date.now()).slice(0, 20), strategia: String(l.strategia || ""), ticker: l.ticker.slice(0, 30),
      chiave: l.chiave.slice(0, 60), nome: String(l.nome || l.ticker).slice(0, 80), importo: l.importo,
      dal: giornoDemoValido(l.dal) ? l.dal : oggiISO(), prezzoInizio: numeroDemo(l.prezzoInizio),
      ultimo: giornoDemoValido(l.ultimo) ? l.ultimo : null, ultimoPrezzo: numeroDemo(l.ultimoPrezzo),
      stato: { ...nuovoStatoStrategia(0), ...l.stato },
      fermato: l.fermato && giornoDemoValido(l.fermato.giorno) ? { giorno: l.fermato.giorno, valore: numeroDemo(l.fermato.valore) } : null,
    }));
}

const lavoriAttivi = () => ((demo.conto && demo.conto.lavori) || []).filter((l) => !l.fermato);
const spreadDi = (chiave) => (chiave.startsWith("cripto:") ? SPREAD_CRIPTO : 0);

// I prezzi di un grafico in euro: il fattore per cui moltiplicarli (il cambio di oggi), o null se manca il cambio
function fattoreEuro(candele) {
  return !candele.valuta || candele.valuta === "EUR" ? 1 : inEuro(1, candele.valuta);
}

// Il valore di oggi di un lavoro: i suoi soldi fermi più le quote al prezzo di adesso (o all'ultima chiusura)
function valoreLavoro(l) {
  if (l.fermato) return l.fermato.valore;
  const s = trovaStrumentoDemo(l.chiave);
  const prezzo = s && s.prezzo > 0 ? s.prezzo : l.ultimoPrezzo;
  return l.stato.cassa + l.stato.quote * prezzo;
}

// "Tenere e basta" con gli stessi soldi dallo stesso giorno, al prezzo di adesso
function tenereLavoro(l) {
  const s = trovaStrumentoDemo(l.chiave);
  const prezzo = s && s.prezzo > 0 ? s.prezzo : l.ultimoPrezzo;
  if (!(l.prezzoInizio > 0) || !(prezzo > 0)) return null;
  return Math.max(l.importo - COMMISSIONE_ORDINE, 0) * (1 - spreadDi(l.chiave)) / l.prezzoInizio * prezzo;
}

// Scrive un'operazione della strategia nel diario del conto demo (con i pallini sul grafico della pagina demo)
function registraOperazioneLavoro(l, fatta, quando, risultatoEuro) {
  const strategia = trovaStrategia(l.strategia);
  demo.conto.operazioni.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), quando, chiave: l.chiave, nome: l.nome,
    tipo: l.chiave.startsWith("cripto:") ? "Cripto" : "Azione", verso: fatta.verso, quantita: fatta.quantita,
    prezzo: fatta.prezzo, commissione: fatta.costi, risultato: risultatoEuro, lavoro: l.id,
    motivo: `Strategia «${strategia ? strategia.nome : "eliminata"}»: ${fatta.motivo}`.slice(0, 200),
  });
}

// Fa recuperare a ogni strategia al lavoro i giorni passati. Restituisce true se è cambiato qualcosa.
async function aggiornaLavori() {
  const attivi = lavoriAttivi();
  if (!attivi.length) return false;
  const oggi = oggiISO();
  let cambiato = false;
  for (const l of attivi) {
    const strategia = trovaStrategia(l.strategia);
    const candele = await caricaGrafico(l.ticker);
    const fattore = candele && fattoreEuro(candele);
    if (!strategia || !candele || !fattore) continue;
    const dati = preparaDati(candele, fattore);
    for (let i = 0; i < dati.giorni.length; i++) {
      const giorno = dati.giorni[i];
      if (giorno <= l.ultimo || giorno >= oggi) continue;     // solo i giorni nuovi e già finiti
      for (const fatta of giornoStrategia(l.stato, strategia, dati, i, spreadDi(l.chiave))) {
        // All'apertura (le 9:00) oppure durante il giorno (limite di perdita o obiettivo: le 13:00, l'ora vera non si sa)
        registraOperazioneLavoro(l, fatta, giorno + (fatta.subito ? "T13:00:00" : "T09:00:00"),
                                 fatta.verso === "vendi" ? fatta.guadagnoEuro : null);
      }
      l.ultimo = giorno;
      l.ultimoPrezzo = dati.chiusure[i];
      cambiato = true;
    }
  }
  if (cambiato) {
    demo.conto.operazioni.sort((a, b) => new Date(a.quando) - new Date(b.quando));
    if (demo.conto.operazioni.length > MAX_OPERAZIONI_DEMO) {
      demo.conto.operazioni.splice(0, demo.conto.operazioni.length - MAX_OPERAZIONI_DEMO);
      demo.conto.tagliate = true;
    }
    salvaDemo();
  }
  return cambiato;
}

// Metti al lavoro una strategia: i soldi escono dalla liquidità del conto demo
async function mettiAlLavoro(idStrategia, ticker, importo) {
  const conto = demo.conto;
  const strategia = trovaStrategia(idStrategia);
  const chiave = chiaveDemoDi(ticker);
  const strumento = trovaStrumentoDemo(chiave);
  if (!strategia || !strumento || !(strumento.prezzo > 0)) return "Oggi manca il prezzo di questo strumento: riprova più tardi.";
  if (!(importo >= MINIMO_LAVORO)) return `Dai alla strategia almeno ${euro(MINIMO_LAVORO)}.`;
  if (importo > conto.cassa) return `Nel conto demo hai solo ${euro(conto.cassa)} di liquidità.`;
  const candele = await caricaGrafico(ticker);
  const fattore = candele && fattoreEuro(candele);
  if (!candele || !fattore) return "Per questo strumento mancano i prezzi passati (o il cambio): non può lavorare.";
  const dati = preparaDati(candele, fattore);
  // L'ultimo giorno già finito: la regola lo guarda subito, così se dice "entra" compra all'apertura del prossimo
  const oggi = oggiISO();
  let i = dati.giorni.length - 1;
  while (i > 0 && dati.giorni[i] >= oggi) i--;
  const stato = nuovoStatoStrategia(importo);
  giornoStrategia(stato, strategia, dati, i, spreadDi(chiave));
  conto.cassa -= importo;
  conto.lavori = conto.lavori || [];
  conto.lavori.push({ id: "l" + Date.now().toString(36), strategia: strategia.id, ticker, chiave, nome: strumento.nome, importo,
                      dal: oggi, prezzoInizio: strumento.prezzo, ultimo: dati.giorni[i], ultimoPrezzo: dati.chiusure[i],
                      stato, fermato: null });
  salvaDemo();
  return "";
}

// Ferma un lavoro: se ha quote le vende al prezzo di adesso, e i soldi tornano nella liquidità del conto demo
function fermaLavoro(l) {
  const conto = demo.conto;
  if (l.stato.quote > 0) {
    const s = trovaStrumentoDemo(l.chiave);
    const prezzo = s && s.prezzo > 0 ? s.prezzo : l.ultimoPrezzo;
    const lordo = l.stato.quote * prezzo, spread = spreadDi(l.chiave);
    const incasso = Math.max(lordo * (1 - spread) - COMMISSIONE_ORDINE, 0);
    registraOperazioneLavoro(l, { verso: "vendi", prezzo, quantita: l.stato.quote, costi: COMMISSIONE_ORDINE + lordo * spread,
                                  motivo: "l'hai fermata tu" }, new Date().toISOString(), incasso - l.stato.speso);
    l.stato.cassa += incasso;
    l.stato.quote = 0;
  }
  conto.cassa += l.stato.cassa;
  l.fermato = { giorno: oggiISO(), valore: Math.round(l.stato.cassa * 100) / 100 };
  salvaDemo();
}

// Dove lavora una strategia (per l'elenco in Strumenti): "Nel conto demo su Bitcoin (+3,2%), SAP (−1,0%)"
function doveLavora(idStrategia) {
  const lista = lavoriAttivi().filter((l) => l.strategia === idStrategia);
  if (!lista.length) return "Dove lavora: da nessuna parte (puoi metterla al lavoro nella pagina Demo).";
  return "Al lavoro nel conto demo su " + lista.map((l) => `${l.nome.replace(/ \([^)]+\)$/, "")} (${percUno(valoreLavoro(l) / l.importo - 1, true)})`).join(", ") + ".";
}

// ---------- La parte "Strategie al lavoro" della pagina Demo ----------

function disegnaLavoriDemo() {
  const area = $("demo-lavori");
  area.innerHTML = "";
  const modulo = $("modulo-lavoro");
  const sceltaStrategia = $("lavoro-strategia");
  modulo.hidden = !strategie.elenco.length;
  if (!strategie.elenco.length) {
    area.appendChild(crea("p", "vuoto", "Non hai ancora strategie. Tocca + Crea una strategia: si apre Strumenti → Strategie, " +
      "dove la crei a domande; poi torna qui per metterla al lavoro."));
  } else {
    const scelta = sceltaStrategia.value;
    sceltaStrategia.innerHTML = "";
    for (const s of strategie.elenco) {
      const voce = crea("option", "", `${s.nome} (${nomePerCosa(s.per).toLowerCase()})`);
      voce.value = s.id;
      sceltaStrategia.appendChild(voce);
    }
    if (trovaStrategia(scelta)) sceltaStrategia.value = scelta;
    disegnaSceltaStrumentoLavoro();
  }

  const lavori = (demo.conto.lavori || []);
  for (const l of [...lavori].reverse()) {
    const strategia = trovaStrategia(l.strategia);
    const valore = valoreLavoro(l), tenere = l.fermato ? null : tenereLavoro(l);
    const scheda = crea("div", "scheda-strategia scheda-lavoro" + (l.fermato ? " fermato" : ""));
    const titolo = crea("div", "titolo-strategia");
    titolo.append(crea("b", "", `${strategia ? strategia.nome : "Strategia eliminata"} su ${l.nome.replace(/ \([^)]+\)$/, "")}`),
                  crea("span", "chip " + classeColore(valore - l.importo), percUno(valore / l.importo - 1, true)));
    scheda.appendChild(titolo);
    if (l.fermato) {
      scheda.appendChild(crea("small", "tenue", `Fermata il ${dataBreve(l.fermato.giorno)}: dati ${euro(l.importo)}, tornati ${euro(l.fermato.valore)}.`));
    } else {
      const stato = l.stato.ordine === "compra" ? "comprerà all'apertura del prossimo giorno di Borsa"
        : l.stato.ordine === "vendi" ? "venderà all'apertura del prossimo giorno di Borsa"
        : l.stato.quote > 0 ? `dentro dal ${dataBreve(l.stato.giornoIngresso)}` : "fuori: aspetta che la regola dica di entrare";
      scheda.appendChild(crea("p", "", `Dal ${dataBreve(l.dal)} · dati ${euro(l.importo)} · oggi vale ${euro(valore)} · ${stato}.`));
      if (tenere !== null) {
        scheda.appendChild(crea("small", "tenue", `Tenere e basta, con gli stessi soldi dallo stesso giorno: ${euro(tenere)} ` +
          `(${percUno(tenere / l.importo - 1, true)}).`));
      }
      scheda.appendChild(crea("small", "tenue", `Ha guardato i giorni fino al ${dataBreve(l.ultimo)} (i giorni di oggi si guardano quando sono finiti).`));
      const pulsanti = crea("div", "pulsanti-strategia");
      pulsanti.append(
        pulsanteStrategia("Vedi grafico", () => { arrivatoDaDentro = true; location.hash = "demo-titolo=" + encodeURIComponent(l.ticker); }, "pulsante"),
        pulsanteStrategia("Ferma", () => {
          if (!confirm(`Fermare la strategia su ${l.nome}? ` + (l.stato.quote > 0 ? "Vende tutto al prezzo di adesso e " : "") +
                       "i soldi tornano nella liquidità del conto demo.")) return;
          fermaLavoro(l);
          disegnaDemo();
        }),
      );
      scheda.appendChild(pulsanti);
    }
    area.appendChild(scheda);
  }
}

// Su cosa: solo gli strumenti per cui è pensata la strategia scelta
function disegnaSceltaStrumentoLavoro() {
  const strategia = trovaStrategia($("lavoro-strategia").value);
  const select = $("lavoro-titolo");
  const scelto = select.value;
  select.innerHTML = "";
  for (const [nome, lista] of strumentiDaProvare(strategia ? strategia.per : "tutte")) {
    const gruppo = crea("optgroup");
    gruppo.label = nome;
    for (const [ticker, nomeTitolo] of lista) {
      const voce = crea("option", "", nomeTitolo);
      voce.value = ticker;
      gruppo.appendChild(voce);
    }
    select.appendChild(gruppo);
  }
  if ([...select.options].some((o) => o.value === scelto)) select.value = scelto;
}

function collegaLavori() {
  // "+ Crea una strategia" nella Demo: le strategie si creano in Strumenti (valgono per tutta la dashboard),
  // quindi il bottone porta lì con l'editor già aperto
  $("demo-crea-strategia").onclick = () => {
    strumenti.scelto = "strategie";
    salvaStrumenti();
    bozzaStrategia = bozzaNuovaStrategia();
    idInModifica = null;
    passoBozza = 1;
    location.hash = "strumenti";
  };
  $("lavoro-strategia").onchange = disegnaSceltaStrumentoLavoro;
  $("modulo-lavoro").onsubmit = async (evento) => {
    evento.preventDefault();
    const importo = leggiNumero($("lavoro-importo").value);
    const problema = await mettiAlLavoro($("lavoro-strategia").value, $("lavoro-titolo").value, importo);
    $("esito-lavoro").hidden = !problema;
    $("esito-lavoro").textContent = problema;
    if (!problema) { $("lavoro-importo").value = ""; disegnaDemo(); }
  };
}
