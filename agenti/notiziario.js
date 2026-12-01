// agenti/notiziario.js = la parte della pagina del CRONISTA: una riga sulle notizie della settimana.
// Il riassunto lo scrive due volte al giorno l'AI gratuita di GitHub (scripts/agenti/notiziario.py),
// leggendo solo i titoli delle notizie. Qui lo mostriamo: sopra le notizie del titolo, nelle schede
// delle occasioni e nella pagina Oggi. Se il file non c'è (o l'AI non ha risposto) non compare niente.

let riassunti = { titoli: {} };   // da data/riassunti.json

// Il riassunto di un titolo, solo se è ancora "fresco" (le notizie coprono 7 giorni: oltre, non vale più)
function riassuntoDi(ticker) {
  const r = (riassunti.titoli || {})[ticker];
  if (!r || !r.riassunto || !r.fatto) return null;
  return Date.now() - new Date(r.fatto) < 7 * 86400000 ? r : null;
}

function disegnaRiassuntoNotizie() {
  const r = riassuntoDi(tickerAperto);
  const blocco = $("riassunto-notizie");
  blocco.hidden = !r;
  if (!r) return;
  $("testo-riassunto").textContent = r.riassunto;
  $("fonte-riassunto").textContent = `Riassunto automatico dei titoli delle notizie (AI gratuita di GitHub, ${momento(r.fatto)}): può sbagliare o semplificare, leggi le notizie.`;
}

// ---------- Le notizie importanti e l'interruttore "solo notizie importanti" ----------
// Importanti = trimestrali, acquisizioni, indagini, cambi di dirigenti, previsioni tagliate.
// Le segna l'AI (nel suo giro); per le notizie che l'AI non ha visto (arrivate dopo, o AI spenta)
// decidono le parole chiave qui sotto, come riserva.

const TIPI_NOTIZIA = { trimestrale: "Trimestrale", acquisizione: "Acquisizione", indagine: "Indagine", dirigenti: "Dirigenti", previsioni: "Previsioni" };
const PAROLE_IMPORTANTI = [
  ["previsioni", /guidance|profit warning|taglia (le |la )?(stime|previsioni|outlook)|rivede al ribasso|abbassa (le )?(stime|previsioni)|outlook (cut|lowered)|cuts? (its )?(forecast|guidance|outlook)|lowers? (its )?(forecast|guidance|outlook)|warns/i],
  ["trimestrale", /trimestral|semestral|conti (del|dei|di) |risultati (del|di|annuali|trimestrali)|utile netto|bilancio 20|earnings|quarterly results|\bQ[1-4]\b|beats? (estimates|expectations)|miss(es)? (estimates|expectations)/i],
  ["acquisizione", /acquisizion|acquisisce|acquisirà|fusione|\bOPA\b|offerta pubblica|rileva il|merger|acquires?\b|acquisition|takeover|buyout|to buy\b/i],
  ["indagine", /indagin|inchiesta|antitrust|procura|class action|sanzion|\bmulta\b|multata|causa legale|investigation|probe|lawsuit|\bsued\b|\bfined?\b|\bSEC\b|regulator/i],
  ["dirigenti", /amministratore delegato|\bCEO\b|\bCFO\b|direttore finanziario|dimission|si dimette|lascia (la guida|l'incarico)|nuovo presidente|nominat[oa]|steps? down|resign|appoint|names new/i],
];
const CHIAVE_SOLO_IMPORTANTI = "notizie-solo-importanti";   // la scelta resta salvata su questo dispositivo (non è un dato personale)

function soloImportanti() {
  try { return localStorage.getItem(CHIAVE_SOLO_IMPORTANTI) === "1"; } catch (errore) { return false; }
}

// Il tipo di una notizia importante ("trimestrale"...), o null se non è importante
function tipoNotizia(ticker, notizia) {
  const r = (riassunti.titoli || {})[ticker];
  if (r && Array.isArray(r.valutate) && r.valutate.includes(notizia.link)) {
    const trovata = (r.importanti || []).find((i) => i.link === notizia.link);
    return trovata && TIPI_NOTIZIA[trovata.tipo] ? trovata.tipo : null;
  }
  const regola = PAROLE_IMPORTANTI.find(([, parole]) => parole.test(notizia.titolo || ""));
  return regola ? regola[0] : null;
}

// L'etichetta da mettere accanto al titolo di una notizia importante (null se non lo è)
function etichettaNotizia(ticker, notizia) {
  const tipo = tipoNotizia(ticker, notizia);
  return tipo ? crea("span", "etichetta-notizia", TIPI_NOTIZIA[tipo]) : null;
}

// Gli interruttori (pagina del titolo e pagina Oggi) mostrano la stessa scelta
function collegaInterruttoriNotizie() {
  for (const id of ["solo-importanti", "solo-importanti-oggi"]) {
    const casella = $(id);
    if (!casella) continue;
    casella.checked = soloImportanti();
    casella.addEventListener("change", () => {
      try { localStorage.setItem(CHIAVE_SOLO_IMPORTANTI, casella.checked ? "1" : "0"); } catch (errore) { /* non importa */ }
      for (const altro of ["solo-importanti", "solo-importanti-oggi"]) if ($(altro)) $(altro).checked = casella.checked;
      notizieTutte = false;
      disegnaVista();
    });
  }
}
