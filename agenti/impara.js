// agenti/impara.js = la pagina "IMPARA": un mini-corso di 6 lezioni brevi (5 minuti ciascuna).
//
// Le lezioni sono scritte qui sotto come dati (LEZIONI): titolo, riassunto e una serie di "blocchi"
// (paragrafi, sottotitoli, esempi, elenchi). Nel testo, una parola scritta come {etf|ETF} diventa "ETF"
// con accanto la "i" del glossario (agenti/glossario.js): toccandola si apre la spiegazione breve.
// Al contrario, nel riquadro del glossario c'è il collegamento "Leggi la lezione" (il terzo valore delle voci).
//
// Indirizzi: #impara = l'elenco delle lezioni, #impara=etf = una lezione.
// È materiale per capire, NON consulenza: nessuna lezione dice cosa comprare o vendere.
// Le regole fiscali sono quelle italiane come le conosciamo a fine 2026: possono cambiare, vanno sempre verificate.

let lezioneAperta = null;   // l'id della lezione aperta (null = l'elenco)

const LEZIONI = [
  {
    id: "etf",
    titolo: "Gli ETF",
    minuti: 5,
    riassunto: "Cos'è un ETF, cosa vuol dire \"replica un indice\", quanto costa e cosa guardare prima di sceglierne uno.",
    blocchi: [
      ["p", "Un {etf|ETF} è un fondo che si compra e si vende in Borsa come un'azione. Dentro però non c'è una sola azienda: ce ne sono decine, centinaia o migliaia. Comprando una quota di un ETF compri un pezzetto di tutte insieme."],
      ["h", "Replicare un indice"],
      ["p", "La maggior parte degli ETF copia un {indice|indice}: un elenco di titoli scelto con regole fisse, per esempio le 500 aziende più grandi degli Stati Uniti (S&P 500) o circa 4.000 aziende di tutto il mondo (FTSE All-World). Nessuno sceglie i titoli \"a sentimento\": se un'azienda entra nell'indice, l'ETF la compra; se esce, la vende."],
      ["esempio", "Il Vanguard FTSE All-World (VWCE) contiene migliaia di aziende di quasi 50 paesi. Se una di queste fallisce, pesa pochissimo sul totale."],
      ["h", "Quanto costa"],
      ["p", "Ogni ETF ha un costo annuo, il {ter|TER}, che viene tolto un po' ogni giorno dal valore del fondo: non lo vedi addebitato, ma c'è. Un TER dello 0,20% vuol dire 2 € all'anno ogni 1.000 € investiti. Sembra poco, e per gli ETF di solito lo è; ma nel lungo periodo anche i costi piccoli contano (lo vediamo nella lezione sulle tasse e commissioni)."],
      ["h", "Accumulazione o distribuzione"],
      ["p", "Le aziende dentro l'ETF pagano {dividendo|dividendi}. Un ETF ad {accumulazione|accumulazione} (\"Acc\") li reinveste da solo dentro il fondo; uno a distribuzione (\"Dist\") te li versa sul conto, e su quelli paghi subito le tasse. Il contenuto è lo stesso: cambia cosa succede ai dividendi."],
      ["h", "Cosa guardare prima di scegliere"],
      ["punti", [
        "Quale indice copia: tutto il mondo, un solo paese, un settore? Più è stretto, meno è diversificato.",
        "Il TER e la dimensione del fondo (i fondi molto piccoli a volte vengono chiusi).",
        "Che sia \"UCITS\" (le regole europee per i fondi, detti anche \"armonizzati\"): in Italia quelli che non lo sono hanno tasse molto più pesanti.",
        "La valuta: il {rischioCambio|rischio di cambio} dipende da cosa c'è dentro il fondo, non dalla valuta in cui lo compri. Un ETF sulle azioni americane comprato in euro si muove comunque con il dollaro.",
      ]],
      ["dove", "Nella dashboard: il prezzo e il grafico di ogni ETF sono nella pagina del titolo; la pagina Strumenti confronta il tuo portafoglio con il FTSE All-World."],
    ],
    domanda: ["Hai un ETF sull'S&P 500 comprato in euro sulla Borsa tedesca. Se il dollaro si indebolisce rispetto all'euro, cosa succede al suo valore in euro, a parità di prezzi delle azioni?",
      ["Scende", "Non cambia: l'ho comprato in euro", "Sale"], 0,
      "Scende: le aziende dentro il fondo valgono in dollari. Se il dollaro vale meno, in euro valgono meno, anche se lo hai comprato in euro."],
  },
  {
    id: "azioni",
    titolo: "Le azioni e il P/E",
    minuti: 5,
    riassunto: "Cosa compri quando compri un'azione, da dove arriva il guadagno e come leggere il P/E senza farsi ingannare.",
    blocchi: [
      ["p", "Un'azione è un piccolo pezzo di un'azienda. Chi la possiede ha diritto a una parte dei suoi {utili|utili}: una parte arriva come {dividendo|dividendo}, il resto l'azienda lo reinveste per crescere. Nel lungo periodo il prezzo di un'azione segue, più o meno, quanto l'azienda guadagna. Nel breve può fare di tutto."],
      ["h", "Il P/E: quanto costa un'azione"],
      ["p", "Il {pe|P/E} divide il prezzo di un'azione per l'utile di un anno che le spetta (l'utile per azione). Risponde alla domanda: \"quanti anni di utili di oggi sto pagando?\""],
      ["esempio", "Un'azione costa 100 € e l'azienda guadagna 5 € all'anno per azione: P/E = 100 ÷ 5 = 20. Paghi 20 anni di utili di oggi. Con lo stesso utile, a 60 € il P/E sarebbe 12."],
      ["h", "Alto o basso: dipende"],
      ["punti", [
        "Un P/E alto vuol dire che il mercato si aspetta utili in forte crescita, oppure che l'azione è cara. Se la crescita non arriva, il prezzo può scendere molto.",
        "Un P/E basso può essere un'occasione, ma spesso è basso per un motivo: utili che stanno per calare, debiti, un settore in difficoltà.",
        "Va confrontato con aziende simili: un'azienda di software e una banca hanno P/E \"normali\" molto diversi.",
        "Se l'azienda è in perdita il P/E non esiste (non ha senso dividere per un utile negativo).",
        "Il {peAtteso|P/E atteso} usa gli utili previsti dagli analisti: è utile, ma è una previsione.",
      ]],
      ["h", "Non solo il P/E"],
      ["p", "Un solo numero non basta mai. Conviene guardare anche se {ricavi|ricavi} e utili crescono, quanti debiti ha l'azienda ({debitoEbitda|debito netto ÷ EBITDA}) e quanto le resta di ogni 100 € incassati ({margini|margini})."],
      ["dove", "Nella dashboard: nella pagina di ogni azione, il riquadro dell'analista fondamentale mostra P/E, crescita, debiti e margini, ciascuno con la sua \"i\"."],
    ],
    domanda: ["Due aziende hanno P/E 35 e P/E 8. Cosa si può dire con certezza?",
      ["Quella con P/E 8 è un affare", "Il mercato si aspetta molto di più dalla prima che dalla seconda", "Quella con P/E 35 è sicuramente cara"], 1,
      "Solo questo: il prezzo della prima \"sconta\" molta più crescita futura. Se sia un affare o troppo cara dipende da come andranno davvero i suoi utili, e dal settore."],
  },
  {
    id: "tecnica",
    titolo: "L'analisi tecnica",
    minuti: 5,
    riassunto: "Candele, medie mobili, RSI, supporti e resistenze: cosa raccontano del passato e perché non predicono il futuro.",
    blocchi: [
      ["p", "L'analisi tecnica studia solo il grafico del prezzo (e a volte quanto si è scambiato). Non guarda i conti dell'azienda: cerca di capire la tendenza e quanto si è mosso il prezzo di recente. Nella dashboard serve a rispondere a \"quando guardarla\", non a \"se è una buona azienda\"."],
      ["h", "Le candele"],
      ["p", "Ogni {candela|candela} riassume un giorno: dove il prezzo ha aperto, dove ha chiuso, il massimo e il minimo. Il corpo pieno va dall'apertura alla chiusura (verde se ha chiuso più in alto, rosso se più in basso); le linee sottili arrivano al massimo e al minimo."],
      ["h", "Le medie mobili"],
      ["p", "La {mm200|media a 200 giorni} è la media dei prezzi di chiusura degli ultimi 200 giorni di Borsa: \"leviga\" il grafico e mostra la tendenza di fondo. La {mm50|media a 50 giorni} fa lo stesso sugli ultimi mesi. Prezzo sopra la media = tendenza positiva; sotto = negativa."],
      ["h", "L'RSI"],
      ["p", "L'{rsi|RSI} va da 0 a 100 e misura quanto in fretta si è mosso il prezzo nelle ultime 14 sedute. Sopra 70 è salito molto in fretta, sotto 30 è sceso molto in fretta. Non vuol dire che \"deve\" tornare indietro: in una tendenza forte l'RSI può restare alto o basso a lungo."],
      ["h", "Supporti e resistenze"],
      ["p", "Sono prezzi dove in passato il movimento si è fermato più volte: i {supporti|supporti} sotto, le {resistenze|resistenze} sopra. Molti li guardano, e per questo a volte \"funzionano\"; ma possono essere superati in qualunque momento."],
      ["h", "Il limite"],
      ["p", "Tutti questi strumenti descrivono il passato. Possono aiutarti a non comprare d'impulso dopo una corsa verticale, o a notare che un titolo è in calo da mesi. Non dicono cosa farà il prezzo domani, e da soli non sono un buon motivo per comprare o vendere."],
      ["dove", "Nella dashboard: il grafico di ogni titolo ha le medie a 50 e 200 giorni e i disegni (linee orizzontali e di tendenza); l'analista tecnico riassume medie, RSI, supporti e resistenze in una frase."],
    ],
    domanda: ["Un titolo ha l'RSI a 78. Cosa vuol dire?",
      ["Che nelle ultime settimane è salito molto in fretta", "Che domani scenderà", "Che è un'azienda solida"], 0,
      "Solo che è salito molto in fretta di recente. Non dice niente su domani né sulla qualità dell'azienda."],
  },
  {
    id: "rischio",
    titolo: "Rischio e diversificazione",
    minuti: 5,
    riassunto: "Cos'è davvero il rischio, quanto possono scendere le Borse e perché non mettere tutte le uova nello stesso paniere.",
    blocchi: [
      ["p", "In Borsa \"rischio\" vuol dire soprattutto due cose: quanto può scendere quello che hai (e per quanto tempo), e la possibilità di dover vendere proprio nel momento peggiore. Il rendimento più alto delle azioni, nel lungo periodo, è il \"premio\" per sopportare queste discese."],
      ["h", "Quanto possono scendere"],
      ["p", "Il {drawdown|calo massimo} è la discesa più grande dal punto più alto. Nelle grandi crisi le Borse mondiali sono scese molto: circa la metà tra il 2007 e il 2009, circa un terzo in poche settimane nel 2020. Un singolo titolo può perdere anche il 90% o fallire. La {volatilita|volatilità} misura quanto un titolo si muove di solito in un anno; il {beta|beta} quanto si muove rispetto al mercato."],
      ["esempio", "Se perdi il 50%, per tornare in pari serve +100%: da 1.000 € a 500 €, poi da 500 € di nuovo a 1.000 €. Le perdite grandi pesano più di quanto sembri."],
      ["h", "Diversificare"],
      ["p", "La {diversificazione|diversificazione} è non dipendere da una sola cosa: tante aziende, settori diversi, paesi diversi. Funziona perché le cose non scendono tutte insieme e della stessa quantità (in gergo: la {correlazione|correlazione} non è perfetta). Non elimina il rischio, perché nelle crisi quasi tutto scende insieme; ma riduce molto il rischio che un solo problema rovini tutto."],
      ["punti", [
        "Un ETF mondiale contiene già migliaia di aziende: è un modo semplice di diversificare.",
        "Tre azioni dello stesso settore o dello stesso paese sono meno diversificate di quanto sembri.",
        "Si può diversificare anche nel tempo, investendo a rate regolari (un {pac|piano di accumulo}): così non compri tutto al prezzo di un solo giorno.",
        "Il rischio che puoi sopportare dipende da quando ti serviranno i soldi: quelli che servono tra un anno non dovrebbero stare in azioni.",
      ]],
      ["dove", "Nella dashboard: la pagina Strumenti mostra di quanto sarebbe sceso il tuo portafoglio nelle crisi del 2008, 2020 e 2022, e la pagina del titolo volatilità e beta."],
    ],
    domanda: ["Un portafoglio perde il 50%. Di quanto deve salire per tornare al valore iniziale?",
      ["+50%", "+75%", "+100%"], 2,
      "+100%: dopo la perdita il valore è dimezzato, e per tornare all'inizio deve raddoppiare."],
  },
  {
    id: "tasse",
    titolo: "Tasse e commissioni",
    minuti: 6,
    riassunto: "Quanto si paga di tasse in Italia su guadagni e dividendi, il bollo, e perché i costi piccoli diventano grandi col tempo.",
    blocchi: [
      ["avviso", "Regole italiane per una persona fisica, come le conosciamo a fine 2026. Cambiano spesso e hanno eccezioni: per i casi tuoi verifica con il tuo intermediario o un commercialista."],
      ["h", "Le tasse sui guadagni"],
      ["punti", [
        "Sulla {plusvalenza|plusvalenza} (il guadagno quando vendi) e sui {dividendo|dividendi} paghi il 26%.",
        "Sui titoli di Stato italiani e di molti paesi esteri (la \"white list\") l'aliquota è il 12,5%. Per gli ETF di obbligazioni la parte in titoli di Stato è tassata in proporzione di meno.",
        "Sulle criptovalute, dal 2026, il 33%.",
        "Paghi solo quando il guadagno è \"realizzato\": quando vendi o incassi un dividendo. Finché tieni, niente tasse sul guadagno.",
      ]],
      ["h", "Le perdite e la trappola degli ETF"],
      ["p", "Una perdita realizzata (minusvalenza) si può usare per pagare meno tasse su guadagni futuri, entro il quarto anno successivo. Ma c'è un'eccezione importante: i guadagni degli ETF sono \"redditi di capitale\" e <b>non</b> si possono compensare con le perdite. Le perdite sugli ETF invece sì, si possono usare contro i guadagni su azioni, obbligazioni o certificati."],
      ["esempio", "Perdi 300 € vendendo un'azione e poi guadagni 300 € vendendo un ETF: paghi comunque il 26% sui 300 € dell'ETF (78 €). La perdita resta da usare in futuro, contro altri guadagni \"diversi\"."],
      ["h", "Il bollo"],
      ["p", "Ogni anno si paga un'imposta sul valore di quello che hai investito: lo 0,2%. Se l'intermediario è italiano o fa da \"sostituto d'imposta\" ({regimeAmministrato|regime amministrato}) la chiama {bollo|imposta di bollo} e la paga lui per te. Se l'intermediario è estero e non lo fa, si chiama {ivafe|IVAFE} e la paghi tu nella dichiarazione dei redditi, dove vanno indicati anche i guadagni."],
      ["h", "Le commissioni"],
      ["punti", [
        "La {commissione|commissione} di ogni ordine: 1 € su un acquisto da 50 € è il 2%, su uno da 1.000 € lo 0,1%.",
        "Lo {spread|spread}: la differenza tra il prezzo a cui puoi comprare e quello a cui puoi vendere. È un costo nascosto, più alto per i titoli poco scambiati e a Borsa chiusa.",
        "Il {ter|TER} degli ETF, ogni anno.",
        "Il cambio valuta, se compri in dollari o in altre valute.",
      ]],
      ["h", "Perché i costi piccoli diventano grandi"],
      ["p", "Per l'{interesseComposto|interesse composto} i guadagni producono altri guadagni; i costi annui fanno lo stesso al contrario. Con un rendimento del 6% all'anno, un costo in più dell'1% all'anno dopo 30 anni lascia circa un quarto di capitale in meno."],
      ["dove", "Nella dashboard: \"Se vendo oggi\" nella pagina di ogni titolo, e \"netto se vendo tutto\" nella pagina Oggi, tolgono il 26% sul guadagno e la commissione."],
    ],
    domanda: ["Hai una perdita di 500 € su un'azione venduta l'anno scorso. Quest'anno guadagni 500 € vendendo un ETF. Quante tasse paghi sul guadagno dell'ETF?",
      ["Nessuna: la perdita compensa il guadagno", "Il 26% dei 500 €, cioè 130 €", "Il 12,5%"], 1,
      "130 €: i guadagni degli ETF sono redditi di capitale e non si compensano con le perdite. La perdita sull'azione resta utilizzabile contro altri guadagni (azioni, obbligazioni, certificati) entro il quarto anno successivo."],
  },
  {
    id: "disciplina",
    titolo: "Psicologia e disciplina",
    minuti: 5,
    riassunto: "Gli errori che fanno quasi tutti, e tre abitudini semplici per evitarli: la tesi, le regole scritte prima, il diario.",
    blocchi: [
      ["p", "Spesso il nemico più grande di chi investe non è il mercato, ma le proprie reazioni. Le Borse salgono e scendono di continuo, e il cervello non è fatto per restare calmo davanti a numeri rossi o a un titolo che \"vola\"."],
      ["h", "Gli errori più comuni"],
      ["punti", [
        "<b>Paura di perdere</b>: una perdita fa più male di quanto un guadagno uguale faccia piacere. Così si vende per paura dopo un crollo, spesso nel momento peggiore.",
        "<b>Paura di restare fuori</b>: si compra un titolo solo perché è salito tanto e ne parlano tutti, spesso vicino al massimo.",
        "<b>Cercare solo conferme</b>: si leggono solo le notizie che danno ragione a quello che si è già deciso.",
        "<b>Muoversi troppo</b>: comprare e vendere spesso aumenta commissioni e tasse, e di solito peggiora i risultati.",
        "<b>Guardare il prezzo di carico</b>: \"vendo quando torno in pari\" non ha senso per il mercato, che non sa a quanto hai comprato.",
      ]],
      ["h", "Tre abitudini che aiutano"],
      ["punti", [
        "<b>Una tesi prima di comprare</b>: perché lo compri, cosa ti aspetti, e cosa ti farebbe cambiare idea. Scriverla prima rende onesti dopo.",
        "<b>Regole decise a mente fredda</b>: quanto investire in ogni titolo, quando rivedere la tesi, cosa fare se scende del 20%. Decise prima, non durante il panico.",
        "<b>Un diario</b>: per ogni operazione, il motivo e poi il voto. Dopo qualche mese si vedono i propri errori ricorrenti.",
      ]],
      ["p", "Niente di tutto questo garantisce di guadagnare. Serve a prendere decisioni di cui, più avanti, capisci il perché."],
      ["dove", "Nella dashboard: la pagina Disciplina raccoglie tesi, diario delle operazioni con voto ed errori, punteggio e revisione mensile; l'avvocato del diavolo ti mostra cosa potrebbe andare storto."],
    ],
    domanda: ["Un titolo che hai comprato è sceso del 25% e sei in ansia. Cosa suggerisce questa lezione di fare prima di tutto?",
      ["Vendere subito per non perdere altro", "Rileggere la tesi e controllare se il motivo per cui l'hai comprato è ancora valido", "Comprarne altro per abbassare il prezzo medio"], 1,
      "Rileggere la tesi: il prezzo da solo non dice se avevi ragione o torto. Conta se il motivo per cui l'hai comprato vale ancora. La decisione poi resta tua."],
  },
];

// ---------- Il testo con le parole del glossario ----------

// Trasforma "un {etf|ETF} ..." in testo + parola + "i" del glossario. Il testo è nostro (scritto qui sopra),
// quindi possiamo permettere il grassetto <b>; tutto il resto è testo semplice.
function testoConGlossario(testo) {
  const frammento = document.createDocumentFragment();
  const pezzi = testo.split(/(\{[a-zA-Z]+\|[^}]+\})/);
  for (const pezzo of pezzi) {
    const termine = pezzo.match(/^\{([a-zA-Z]+)\|([^}]+)\}$/);
    if (termine) {
      const parola = crea("span", "termine-lezione", termine[2]);
      const tasto = tastoGlossario(termine[1]);
      frammento.appendChild(parola);
      if (tasto) frammento.append(" ", tasto);
    } else if (pezzo) {
      for (const parte of pezzo.split(/(<b>[^<]+<\/b>)/)) {
        const grassetto = parte.match(/^<b>([^<]+)<\/b>$/);
        if (grassetto) frammento.appendChild(crea("strong", "", grassetto[1]));
        else if (parte) frammento.appendChild(document.createTextNode(parte));
      }
    }
  }
  return frammento;
}

function paragrafo(classe, testo) {
  const p = crea("p", classe);
  p.appendChild(testoConGlossario(testo));
  return p;
}

// ---------- L'elenco delle lezioni ----------

function disegnaElencoLezioni() {
  const elenco = $("elenco-lezioni");
  elenco.innerHTML = "";
  LEZIONI.forEach((lezione, i) => {
    const scheda = crea("a", "scheda-lezione");
    scheda.href = "#impara=" + lezione.id;
    scheda.append(crea("span", "numero-lezione", String(i + 1)), crea("b", "", lezione.titolo),
      crea("span", "riassunto-lezione", lezione.riassunto), crea("span", "tenue durata-lezione", `${lezione.minuti} minuti`));
    elenco.appendChild(scheda);
  });

  // Il glossario completo, in ordine alfabetico, con la lezione dove se ne parla
  const glossario = $("glossario-completo");
  glossario.innerHTML = "";
  const voci = Object.entries(GLOSSARIO).sort((a, b) => a[1][0].localeCompare(b[1][0], "it"));
  for (const [, [titolo, testo, idLezione]] of voci) {
    const voce = crea("div", "voce-glossario");
    voce.append(crea("dt", "", titolo));
    const definizione = crea("dd", "", testo + " ");
    const lezione = LEZIONI.find((l) => l.id === idLezione);
    if (lezione) {
      const link = crea("a", "", `Lezione: ${lezione.titolo} ›`);
      link.href = "#impara=" + lezione.id;
      definizione.appendChild(link);
    }
    voce.appendChild(definizione);
    glossario.appendChild(voce);
  }
}

// ---------- Una lezione ----------

function disegnaLezione(lezione) {
  const indice = LEZIONI.indexOf(lezione);
  $("titolo-lezione").textContent = lezione.titolo;
  $("etichetta-lezione").textContent = `Lezione ${indice + 1} di ${LEZIONI.length} · ${lezione.minuti} minuti`;
  const corpo = $("corpo-lezione");
  corpo.innerHTML = "";
  for (const [tipo, contenuto] of lezione.blocchi) {
    if (tipo === "h") corpo.appendChild(crea("h3", "", contenuto));
    else if (tipo === "p") corpo.appendChild(paragrafo("", contenuto));
    else if (tipo === "esempio") {
      const esempio = paragrafo("esempio-lezione", contenuto);
      esempio.prepend(crea("b", "", "Esempio: "));
      corpo.appendChild(esempio);
    } else if (tipo === "avviso") corpo.appendChild(paragrafo("avviso-lezione", contenuto));
    else if (tipo === "dove") corpo.appendChild(paragrafo("dove-lezione", contenuto));
    else if (tipo === "punti") {
      const elenco = crea("ul", "punti-lezione");
      for (const punto of contenuto) {
        const li = crea("li");
        li.appendChild(testoConGlossario(punto));
        elenco.appendChild(li);
      }
      corpo.appendChild(elenco);
    }
  }

  // Mettiti alla prova: una domanda, tre risposte, la spiegazione dopo il tocco
  const [domanda, risposte, giusta, spiegazione] = lezione.domanda;
  $("domanda-lezione").textContent = domanda;
  const scelte = $("risposte-lezione");
  scelte.innerHTML = "";
  const esito = $("esito-lezione");
  esito.hidden = true;
  risposte.forEach((risposta, i) => {
    const tasto = crea("button", "risposta-lezione", risposta);
    tasto.type = "button";
    tasto.onclick = () => {
      for (const altro of scelte.children) {
        altro.disabled = true;
        altro.classList.toggle("giusta", altro === scelte.children[giusta]);
      }
      if (i !== giusta) tasto.classList.add("sbagliata");
      esito.className = "esito-lezione " + (i === giusta ? "giusto" : "sbagliato");
      esito.textContent = (i === giusta ? "Esatto. " : "Non proprio. ") + spiegazione;
      esito.hidden = false;
    };
    scelte.appendChild(tasto);
  });

  // Lezione prima e dopo
  const prima = LEZIONI[indice - 1], dopo = LEZIONI[indice + 1];
  $("lezione-prima").hidden = !prima;
  $("lezione-dopo").hidden = !dopo;
  if (prima) { $("lezione-prima").href = "#impara=" + prima.id; $("lezione-prima").textContent = "‹ " + prima.titolo; }
  if (dopo) { $("lezione-dopo").href = "#impara=" + dopo.id; $("lezione-dopo").textContent = dopo.titolo + " ›"; }
}

function disegnaImpara() {
  const lezione = LEZIONI.find((l) => l.id === lezioneAperta);
  $("impara-elenco").hidden = Boolean(lezione);
  $("impara-lezione").hidden = !lezione;
  if (lezione) disegnaLezione(lezione);
  else disegnaElencoLezioni();
}
