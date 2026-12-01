// agenti/statistiche.js = la parte della pagina dello STATISTICO: come si è mosso il prezzo in passato.
// Nella pagina di un titolo mostra la volatilità (quanto si muove di solito il prezzo in un anno)
// confrontata con quella del FTSE All-World, l'insieme delle Borse mondiali.
// I calcoli li fa scripts/agenti/statistiche.py: qui li disegniamo soltanto.
//
// IMPORTANTE: sono statistiche del passato, non previsioni.

// La frase principale: "si è mosso circa 2,3 volte più del FTSE All-World"
function fraseVolatilita(v, nome) {
  if (v.eIndice) return `Questo ETF segue il ${v.nomeIndice}: è il metro di paragone per gli altri titoli. Nell'ultimo anno il suo prezzo ha oscillato di solito di circa ±${Math.round(v.titolo * 100)}%.`;
  if (v.rapporto >= 1.15) return `Nell'ultimo anno ${nome} si è mosso circa ${numeroIt(v.rapporto)} volte più del ${v.nomeIndice}: salite e discese più forti delle Borse mondiali nel loro insieme.`;
  if (v.rapporto <= 0.87) return `Nell'ultimo anno ${nome} si è mosso meno del ${v.nomeIndice} (circa il ${Math.round(v.rapporto * 100)}%): più tranquillo delle Borse mondiali nel loro insieme.`;
  return `Nell'ultimo anno ${nome} si è mosso più o meno quanto il ${v.nomeIndice}, l'insieme delle Borse mondiali.`;
}

// Due barre a confronto: il titolo e l'indice (la lunghezza è la volatilità)
function barreVolatilita(v, nome) {
  const contenitore = crea("div", "barre-volatilita");
  const massimo = Math.max(v.titolo, v.indice);
  for (const [etichetta, valore, classe] of [[nome, v.titolo, "barra-titolo"], [v.nomeIndice, v.indice, "barra-indice"]]) {
    const riga = crea("div", "riga-barra");
    const barra = crea("span", "barra " + classe);
    barra.style.width = Math.max(4, (valore / massimo) * 100) + "%";
    const traccia = crea("span", "traccia");
    traccia.appendChild(barra);
    riga.append(crea("span", "nome-barra", etichetta), traccia, crea("span", "numero valore-barra", "±" + Math.round(valore * 100) + "%"));
    contenitore.appendChild(riga);
  }
  contenitore.setAttribute("role", "img");
  contenitore.setAttribute("aria-label", `Volatilità in un anno: ${nome} ${Math.round(v.titolo * 100)}%, ${v.nomeIndice} ${Math.round(v.indice * 100)}%`);
  return contenitore;
}

function disegnaComeSiMuove() {
  const scheda = analisi.titoli[tickerAperto] || {};
  const v = scheda.volatilita;
  $("sezione-statistiche").hidden = !v;
  if (!v) return;
  const nome = nomeCorto(tickerAperto);

  const blocco = $("blocco-volatilita");
  blocco.innerHTML = "";
  blocco.append(crea("p", "frase-agente", fraseVolatilita(v, nome)));
  if (!v.eIndice) blocco.appendChild(barreVolatilita(v, nome));
  const griglia = crea("dl", "numeri-agente");
  aggiungiDato(griglia, "Volatilità in un anno", percUno(v.titolo), "", "oscillazione tipica del prezzo, in su o in giù");
  if (!v.eIndice && typeof v.beta === "number") {
    aggiungiDato(griglia, "Beta", numeroIt(v.beta, 2), "",
      `quando il ${v.nomeIndice} si è mosso dell'1%, il titolo si è mosso in media di ${numeroIt(v.beta, 1).replace("-", "−")}% (2 anni, settimana per settimana)`);
  }
  blocco.appendChild(griglia);
  const valuta = (scheda.tecnica || {}).valuta;
  blocco.append(crea("p", "fonte-notizie",
    `Calcolato sulle chiusure dal ${dataBreve(v.da)} al ${dataBreve(v.a)} (${v.sedute} giorni di Borsa, Yahoo Finance). ` +
    `Il ${v.nomeIndice} è rappresentato dall'ETF Vanguard VWCE` + (valuta && valuta !== "EUR" ? `; il titolo è in ${valuta}, l'ETF in euro.` : ".")));
}
