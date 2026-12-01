// agenti/statistiche.js = la parte della pagina dello STATISTICO: come si è mosso il prezzo in passato.
// Nella pagina di un titolo mostra la volatilità (quanto si muove di solito il prezzo in un anno)
// confrontata con quella del FTSE All-World, l'insieme delle Borse mondiali, e la stagionalità
// (come è andato in media ogni mese dell'anno negli ultimi 10 anni).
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
  $("sezione-statistiche").hidden = !scheda.volatilita && !scheda.stagionalita;
  disegnaVolatilita(scheda);
  disegnaStagionalita(scheda);
}

function disegnaVolatilita(scheda) {
  const v = scheda.volatilita;
  const blocco = $("blocco-volatilita");
  blocco.innerHTML = "";
  blocco.hidden = !v;
  if (!v) return;
  const nome = nomeCorto(tickerAperto);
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

// ---------- La stagionalità: come è andato in media ogni mese negli ultimi 10 anni ----------
// Solo nella pagina del titolo (non nelle pagine generali): è una curiosità statistica, non una previsione.

const ALTEZZA_MEZZA_STAGIONALITA = 54;   // pixel per la metà alta (e per quella bassa) del grafico
const NOMI_MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const maiuscola = (testo) => testo.charAt(0).toUpperCase() + testo.slice(1);

// La riga sotto il grafico con i numeri di un mese (cambia toccando o passando sopra una barra)
function testoMese(m) {
  if (m.media === null) return `${maiuscola(NOMI_MESI[m.mese - 1])}: troppi pochi anni di prezzi (${m.anni}).`;
  return `${maiuscola(NOMI_MESI[m.mese - 1])}: in media ${percUno(m.media, true)} · salito ${m.salito} anni su ${m.anni}` +
    ` · mediana ${percUno(m.mediana, true)}`;
}

function disegnaStagionalita(scheda) {
  const s = scheda.stagionalita;
  $("blocco-stagionalita").hidden = !s;
  if (!s) return;
  const validi = s.mesi.filter((m) => m.media !== null);
  const migliore = validi.reduce((a, b) => (b.media > a.media ? b : a));
  const peggiore = validi.reduce((a, b) => (b.media < a.media ? b : a));
  $("frase-stagionalita").textContent =
    `Dal ${dataBreve(s.da + "-01").replace(/^1 /, "")} al ${dataBreve(s.a + "-01").replace(/^1 /, "")}, il mese andato meglio in media è stato ` +
    `${NOMI_MESI[migliore.mese - 1]} (${percUno(migliore.media, true)}, salito ${migliore.salito} anni su ${migliore.anni}), ` +
    `quello andato peggio ${NOMI_MESI[peggiore.mese - 1]} (${percUno(peggiore.media, true)}).`;

  // Il grafico: una colonna per mese, la barra sale sopra la linea dello zero (verde) o scende sotto (rossa).
  // Tutte le barre usano la stessa scala: la più lunga è il mese con la media più lontana da zero.
  const grafico = $("grafico-stagionalita");
  grafico.innerHTML = "";
  const massimo = Math.max(...validi.map((m) => Math.abs(m.media)), 0.001);
  const meseOggi = new Date().getMonth() + 1;
  const lettura = $("lettura-stagionalita");
  const mostra = (m) => {
    lettura.textContent = testoMese(m);
    grafico.querySelectorAll(".colonna-mese").forEach((c) => c.classList.toggle("scelta", Number(c.dataset.mese) === m.mese));
  };
  for (const m of s.mesi) {
    const colonna = crea("button", "colonna-mese" + (m.mese === meseOggi ? " mese-corrente" : ""));
    colonna.type = "button";
    colonna.dataset.mese = m.mese;
    colonna.setAttribute("aria-label", testoMese(m));
    const sopra = crea("span", "meta-sopra");
    const sotto = crea("span", "meta-sotto");
    if (m.media !== null) {
      const barra = crea("span", "barra-mese " + (m.media >= 0 ? "sale" : "scende"));
      barra.style.height = Math.max(2, Math.round((Math.abs(m.media) / massimo) * (ALTEZZA_MEZZA_STAGIONALITA - 2))) + "px";
      (m.media >= 0 ? sopra : sotto).appendChild(barra);
    }
    colonna.append(sopra, sotto, crea("span", "nome-mese", NOMI_MESI[m.mese - 1].slice(0, 3)),
      crea("span", "anni-mese", m.salito === null ? "–" : `${m.salito}/${m.anni}`));
    colonna.addEventListener("pointerenter", () => mostra(m));
    colonna.addEventListener("focus", () => mostra(m));
    colonna.onclick = () => mostra(m);
    grafico.appendChild(colonna);
  }
  // All'inizio la riga mostra il mese in corso
  mostra(s.mesi[meseOggi - 1]);

  // La tabella con tutti i numeri (per chi preferisce leggerli)
  const corpo = intestaTabella($("tabella-stagionalita"), [["Mese", ""], ["Media", "destra"], ["Mediana", "destra"], ["Anni in salita", "destra"]]);
  for (const m of s.mesi) {
    const riga = corpo.insertRow();
    riga.append(crea("td", "", maiuscola(NOMI_MESI[m.mese - 1])),
      crea("td", "destra numero", m.media === null ? "–" : percUno(m.media, true)),
      crea("td", "destra numero", m.mediana === null || m.mediana === undefined ? "–" : percUno(m.mediana, true)),
      crea("td", "destra numero", m.salito === null ? "–" : `${m.salito} su ${m.anni}`));
  }
}
