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
