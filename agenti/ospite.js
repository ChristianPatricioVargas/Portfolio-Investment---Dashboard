// agenti/ospite.js = la MODALITÀ OSPITE: la dashboard con un portafoglio FINTO, per farla provare a qualcuno
// (o per mostrarla, per esempio in un colloquio) senza far vedere i tuoi dati.
//
// Come funziona:
//   - entrando, la pagina prepara un portafoglio inventato (alcuni ETF e azioni comprati nei mesi scorsi ai prezzi
//     veri di quei giorni, due tesi, un titolo già venduto) e lo mette nel "cassetto della scheda" (sessionStorage);
//   - finché sei ospite il portinaio (agenti/cassaforte.js) legge e scrive SOLO lì: puoi aggiungere acquisti,
//     vendere, scrivere tesi, aprire il conto demo... e niente tocca i dati veri (né in chiaro né nella cassaforte);
//   - quando esci (pulsante "Esci" nella barra in alto, oppure chiudendo la scheda del browser) il portafoglio finto
//   sparisce e torna tutto come prima.
// Si chiama "ospite" e non "demo" per non confonderla con la pagina Demo (il conto con soldi finti).

// Gli acquisti finti: [titolo, quanti giorni fa, quanti euro]
const ACQUISTI_OSPITE = [
  ["VWCE.DE", 350, 500], ["VWCE.DE", 260, 300], ["VWCE.DE", 170, 300], ["VWCE.DE", 60, 200],
  ["SAP.DE", 300, 400], ["AIR.DE", 220, 300], ["IUSN.DE", 330, 200],
];

// Il prezzo di chiusura di un titolo circa "giorni" giorni fa (dallo storico già scaricato), oppure null
function prezzoDiGiorniFa(ticker, giorni) {
  const serie = storico[ticker];
  if (!serie || typeof serie !== "object") return null;
  const date = Object.keys(serie).sort();
  if (!date.length) return null;
  const obiettivo = new Date(Date.now() - giorni * 86400000).toISOString().slice(0, 10);
  const data = date.filter((d) => d <= obiettivo).pop() || date[0];
  return { data, prezzo: Number(serie[data]) };
}

// Prepara i dati finti, nello stesso formato dei dati veri
function datiOspite() {
  const posizioni = {};
  for (const [ticker, giorni, euro] of ACQUISTI_OSPITE) {
    const p = prezzoDiGiorniFa(ticker, giorni) || { data: new Date(Date.now() - giorni * 86400000).toISOString().slice(0, 10), prezzo: 100 };
    if (!(p.prezzo > 0)) continue;
    const posizione = posizioni[ticker] || (posizioni[ticker] = { ticker, acquisti: [] });
    posizione.acquisti.push({ data: p.data, quote: Math.round((euro - 1) / p.prezzo * 1e6) / 1e6, investito: euro,
      motivo: ticker === "VWCE.DE" ? "Rata del piano di accumulo" : "Acquisto di prova" });
  }
  const elenco = Object.values(posizioni);
  // IUSN venduto del tutto: va nelle operazioni chiuse (si vede nel diario della pagina Disciplina)
  const chiuse = [];
  const iusn = posizioni["IUSN.DE"];
  const vendita = prezzoDiGiorniFa("IUSN.DE", 90);
  if (iusn && vendita) {
    const quote = iusn.acquisti[0].quote;
    chiuse.push({ ticker: "IUSN.DE", nome: "iShares MSCI World Small Cap (Acc)", tipo: "ETF", chiusa: vendita.data,
      acquisti: iusn.acquisti, vendite: [{ data: vendita.data, quote, incassato: Math.round((quote * vendita.prezzo - 1) * 100) / 100,
        motivo: "Prova: tengo solo un ETF mondiale", voto: "in-parte", errore: "impulso" }], tesi: null });
  }
  const aperte = elenco.filter((p) => p.ticker !== "IUSN.DE" || chiuse.length === 0);
  const oggi = new Date().toISOString().slice(0, 10);
  const prezzo = (t) => (prezzi[t] && prezzi[t].prezzo) || null;
  const tesi = {
    "SAP.DE": { motivo: "Software gestionale usato da migliaia di aziende: ricavi che si ripetono ogni anno",
      target: prezzo("SAP.DE") ? Math.round(prezzo("SAP.DE") * 1.25) : null,
      uscita: [{ testo: "Se i ricavi del cloud smettono di crescere per due trimestri" }], rischio: "Concorrenza dei software più nuovi",
      scritta: (posizioni["SAP.DE"] || { acquisti: [{ data: oggi }] }).acquisti[0].data },
    "AIR.DE": { motivo: "Ordini di aerei per molti anni già firmati",
      target: prezzo("AIR.DE") ? Math.round(prezzo("AIR.DE") * 1.2) : null,
      uscita: [{ testo: "Se i ritardi nelle consegne durano oltre un anno" }], rischio: "Problemi dei fornitori di motori",
      scritta: (posizioni["AIR.DE"] || { acquisti: [{ data: oggi }] }).acquisti[0].data },
  };
  return {
    "portafoglio-v2": JSON.stringify(aperte),
    "chiuse-v1": JSON.stringify(chiuse),
    "tesi-v1": JSON.stringify(tesi),
  };
}

// Entra: prepara i dati finti nella scheda e ricarica la pagina (il portinaio li vedrà da solo)
async function entraComeOspite() {
  // Dalla schermata di sblocco i prezzi non sono ancora scaricati: li prendiamo ora (servono per gli acquisti finti)
  if (!Object.keys(storico).length) {
    try {
      const [s, p] = await Promise.all([fetch("data/storico.json"), fetch("data/prezzi.json")]);
      if (s.ok) storico = await s.json();
      if (p.ok) prezzi = (await p.json()).prezzi || {};
    } catch (errore) { /* useremo prezzi di ripiego */ }
  }
  try {
    sessionStorage.setItem(CHIAVE_OSPITE, JSON.stringify(datiOspite()));
  } catch (errore) {
    alert("Questo browser non permette la modalità ospite (navigazione privata?).");
    return;
  }
  location.hash = "oggi";
  location.reload();
}

// Esci: butta il portafoglio finto e ricarica (tornano i dati veri, o la schermata di sblocco)
function esciDaOspite() {
  try { sessionStorage.removeItem(CHIAVE_OSPITE); } catch (errore) { /* pazienza */ }
  location.hash = "oggi";
  location.reload();
}

// La barra in alto e le parti da nascondere quando sei ospite
function preparaOspite() {
  const ospite = modoMemoria === "ospite";
  document.body.classList.toggle("ospite", ospite);
  $("barra-ospite").hidden = !ospite;
  // Da ospite non hanno senso password, backup e ripristino (riguardano i dati veri di questo dispositivo)
  for (const id of ["sezione-sicurezza", "sezione-backup", "piede-backup"]) $(id).hidden = ospite;
  $("ospite-attivo").hidden = !ospite;
  $("ospite-spento").hidden = ospite;
}

function collegaOspite() {
  $("esci-ospite").onclick = esciDaOspite;
  $("esci-ospite-altro").onclick = esciDaOspite;
  $("entra-ospite").onclick = () => {
    if (confirm("Entri nella modalità ospite: vedrai un portafoglio finto che puoi modificare. I tuoi dati restano dove sono, " +
      "senza essere toccati. Quando esci (o chiudi la scheda) il portafoglio finto si cancella.")) entraComeOspite();
  };
  preparaOspite();
}
