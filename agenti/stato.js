// agenti/stato.js = la pagina "STATO DEL SISTEMA" e l'avviso "prezzi fermi" in cima alla dashboard.
//
// Il lavoro vero lo fa GitHub (.github/workflows/pubblica-sito.yml): ogni 30 minuti nei giorni di Borsa i prezzi,
// due volte al giorno gli agenti, ogni mezz'ora le criptovalute. Alla fine di ogni giro scripts/stato_sistema.py
// scrive data/stato.json: com'è andato ogni passo (ok, errore, saltato) e quando sono stati aggiornati i dati.
// Questa pagina lo legge e lo spiega, con un pallino per riga:
//   verde = tutto bene · giallo = in ritardo (doveva aggiornarsi e non l'ha fatto) · rosso = l'ultimo giro è andato male
//
// "In ritardo" si calcola con gli orari dei giri: per esempio i prezzi si controllano ai minuti 7 e 37,
// dalle 7 alle 20 (ora di Londra, UTC), dal lunedì al venerdì. Se l'ultimo controllo è di più di un'ora e mezza
// prima del giro che doveva esserci, i prezzi sono "fermi" e in cima a ogni pagina compare l'avviso.
// (GitHub a volte parte con mezz'ora o un'ora di ritardo nelle ore di punta: per questo il margine è largo.)

let statoSistema = null;          // il contenuto di data/stato.json (null = non ancora scaricato o non c'è)
const MARGINE_PREZZI = 90;        // minuti di tolleranza oltre il giro atteso, per prezzi, notizie e mercato
const MARGINE_AGENTI = 180;       // per gli agenti (lavorano più a lungo, due volte al giorno)
const MARGINE_CRIPTO = 120;       // minuti senza aggiornamenti delle criptovalute (giri tutti i giorni)

// ---------- Quando DOVEVA esserci l'ultimo giro ----------

// L'ultimo giro dei prezzi previsto prima di "adesso": ai minuti 7 e 37, ore 7-20 UTC, lunedì-venerdì
function ultimoGiroPrezziAtteso(adesso = new Date()) {
  const t = new Date(adesso);
  t.setUTCSeconds(0, 0);
  t.setUTCMinutes(t.getUTCMinutes() >= 37 ? 37 : t.getUTCMinutes() >= 7 ? 7 : -23);   // -23 = il :37 dell'ora prima
  for (let i = 0; i < 7 * 48; i++) {
    const giorno = t.getUTCDay(), ora = t.getUTCHours();
    if (giorno >= 1 && giorno <= 5 && ora >= 7 && ora <= 20) return t;
    t.setUTCMinutes(t.getUTCMinutes() - 30);
  }
  return t;
}

// L'ultimo giro degli agenti previsto: 11:53 e 21:23 UTC, lunedì-venerdì
function ultimoGiroAgentiAtteso(adesso = new Date()) {
  for (let giorni = 0; giorni < 8; giorni++) {
    const giorno = new Date(adesso);
    giorno.setUTCDate(giorno.getUTCDate() - giorni);
    if (giorno.getUTCDay() === 0 || giorno.getUTCDay() === 6) continue;
    for (const [ora, minuto] of [[21, 23], [11, 53]]) {
      const giro = new Date(Date.UTC(giorno.getUTCFullYear(), giorno.getUTCMonth(), giorno.getUTCDate(), ora, minuto));
      if (giro <= adesso) return giro;
    }
  }
  return new Date(adesso);
}

// È in ritardo? tipo = "prezzi" (anche notizie e mercato), "agenti" o "cripto"
function inRitardo(testoISO, tipo, adesso = new Date()) {
  if (!testoISO) return true;
  const quando = new Date(testoISO);
  if (tipo === "cripto") return adesso - quando > MARGINE_CRIPTO * 60000;
  const atteso = tipo === "agenti" ? ultimoGiroAgentiAtteso(adesso) : ultimoGiroPrezziAtteso(adesso);
  const margine = tipo === "agenti" ? MARGINE_AGENTI : MARGINE_PREZZI;
  return quando < atteso - margine * 60000;
}

// ---------- L'avviso in cima alla dashboard ----------

function aggiornaAvvisoFermo() {
  const avviso = $("avviso-fermo");
  // Senza internet c'è già l'avviso giallo "sei offline": non serve un secondo avviso
  const fermi = navigator.onLine && Boolean(controllatiIl) && inRitardo(controllatiIl, "prezzi");
  avviso.hidden = !fermi;
  if (!fermi) return;
  avviso.textContent = "";
  avviso.append(crea("b", "", "Prezzi fermi: "),
    `l'ultimo aggiornamento è di ${tempoFa(controllatiIl)} (${momento(controllatiIl)}), ma doveva essercene uno più recente. ` +
    "I numeri potrebbero essere vecchi. ", crea("span", "link-avviso", "Vedi lo stato del sistema ›"));
}

// ---------- La pagina ----------

async function caricaStato() {
  try {
    const risposta = await fetch("data/stato.json", { cache: "no-store" });
    statoSistema = risposta.ok ? await risposta.json() : null;
  } catch (errore) {
    statoSistema = null;
  }
}

// L'indirizzo del progetto su GitHub, ricavato dall'indirizzo del sito (utente.github.io/progetto → github.com/utente/progetto).
// Così non c'è nessun nome scritto nel codice. Sul computer (localhost) non si sa: null.
function indirizzoRepository() {
  const utente = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i);
  const progetto = location.pathname.split("/").filter(Boolean)[0];
  return utente && progetto ? `https://github.com/${utente[1]}/${progetto}` : null;
}

// Un pallino colorato con la sua parola accanto (la parola c'è sempre: il colore da solo non basta)
function pallinoStato(livello, testo) {
  const cella = crea("span", "stato-riga " + livello);
  cella.append(crea("span", "pallino-stato"), testo);
  return cella;
}

function righeDati() {
  const d = (statoSistema && statoSistema.dati) || {};
  return [
    ["Prezzi dei tuoi titoli", d.prezzi || controllatiIl, "prezzi", "ogni 30 minuti nei giorni di Borsa"],
    ["Notizie", d.notizie || notizieAggiornateIl, "prezzi", "con i prezzi"],
    ["Analisi degli agenti", d.analisi || analisi.aggiornato, "agenti", "verso le 13 e le 22, lun-ven"],
    ["Riassunti delle notizie", d.riassunti || (riassunti && riassunti.aggiornato), "agenti", "con gli agenti (se Groq è acceso)"],
    ["Pagina Mercato", d.mercato || (datiMercato && datiMercato.aggiornato), "prezzi", "con i prezzi"],
    ["Criptovalute", d.cripto || (datiCripto && datiCripto.aggiornato), "cripto", "ogni 30 minuti, tutti i giorni"],
  ];
}

const ESITI_STATO = {
  ok: ["verde", "ok"], errore: ["rosso", "errore"], interrotto: ["giallo", "interrotto"], saltato: ["grigio", "non ancora"],
};

async function disegnaStato() {
  if (!statoSistema) await caricaStato();
  // Se stato.json non c'è ancora, le date le prendiamo dai file che la pagina sa già leggere (qui: data/mercato.json)
  await caricaDatiMercato();

  // ---- I dati: quando sono arrivati e se sono in ritardo ----
  const dati = $("tabella-dati-stato");
  dati.innerHTML = "";
  let ritardi = 0;
  for (const [nome, quando, tipo, ritmo] of righeDati()) {
    const riga = crea("tr");
    const cellaNome = crea("td", "nome-cella");
    cellaNome.append(crea("b", "", nome), crea("span", "motivo-tesi", ritmo));
    const tardi = Boolean(quando) && inRitardo(quando, tipo);
    if (tardi) ritardi++;
    const stato = crea("td");
    stato.appendChild(!quando ? pallinoStato("grigio", "manca") : tardi ? pallinoStato("giallo", "in ritardo") : pallinoStato("verde", "ok"));
    riga.append(cellaNome, crea("td", "numero", quando ? `${momento(quando)} · ${tempoFa(quando)}` : "–"), stato);
    dati.appendChild(riga);
  }

  // ---- Il lavoro su GitHub: l'esito di ogni passo nell'ultimo giro ----
  const passi = $("tabella-passi-stato");
  passi.innerHTML = "";
  let errori = 0;
  const elenco = statoSistema && statoSistema.passi ? Object.values(statoSistema.passi) : [];
  for (const p of elenco) {
    const [livello, parola] = ESITI_STATO[p.esito] || ESITI_STATO.saltato;
    if (p.esito === "errore") errori++;
    const riga = crea("tr");
    const cellaNome = crea("td", "nome-cella");
    cellaNome.append(crea("b", "", p.nome), crea("span", "motivo-tesi", p.fonti));
    const esito = crea("td");
    esito.appendChild(pallinoStato(livello, parola));
    const storia = [];
    if (p.quando) storia.push("ultimo giro " + tempoFa(p.quando));
    if (p.esito === "errore" && p.ultimoOk) storia.push("ultima volta bene " + tempoFa(p.ultimoOk));
    if (p.esito === "ok" && p.ultimoErrore) storia.push("ultimo errore " + tempoFa(p.ultimoErrore));
    riga.append(cellaNome, esito, crea("td", "tenue", storia.join(" · ") || "–"));
    passi.appendChild(riga);
  }
  $("passi-vuoti").hidden = elenco.length > 0;

  // ---- La frase in cima ----
  const frase = $("frase-stato");
  frase.className = "frase-stato " + (errori ? "rosso" : ritardi ? "giallo" : "verde");
  frase.textContent = errori
    ? `Qualcosa non va: ${errori === 1 ? "una parte del lavoro è andata male" : `${errori} parti del lavoro sono andate male`} nell'ultimo giro. ` +
      "Di solito una fonte non ha risposto: il giro dopo riprova da solo, e intanto restano i dati di prima."
    : ritardi
      ? (statoSistema ? "Tutto è andato bene, ma qualche dato è in ritardo: forse GitHub non è ancora partito (succede nelle ore di punta)."
        : "Qualche dato è in ritardo. L'esito dei giri di GitHub si vedrà qui dopo il prossimo giro.")
      : "Tutto funziona: i dati sono aggiornati" + (statoSistema ? " e l'ultimo giro è andato bene." : ".");

  // ---- Servizi facoltativi ----
  const servizi = $("servizi-stato");
  servizi.innerHTML = "";
  // Senza stato.json usiamo i file che la pagina ha già (data/riassunti.json e data/ai.json)
  const s = (statoSistema && statoSistema.servizi) || { riassunti: riassunti || {}, avvocatoAi: ai || {} };
  const groq = s.riassunti || {};
  servizi.append(
    crea("li", "", groq.attiva ? `Riassunti delle notizie con Groq: accesi${groq.modello ? ` (${groq.modello})` : ""}.`
      : "Riassunti delle notizie con Groq: spenti (manca il segreto GROQ_API_KEY)."),
    crea("li", "", (s.avvocatoAi || {}).attiva ? "Avvocato del diavolo con AI: acceso." : "Avvocato del diavolo con AI: spento (è normale: serve ANTHROPIC_API_KEY)."),
    crea("li", "", navigator.onLine ? "Questo dispositivo è online." : "Questo dispositivo è offline: vedi i dati salvati."));

  // ---- Gli ultimi giri ----
  const giri = $("giri-stato");
  giri.innerHTML = "";
  for (const g of ((statoSistema && statoSistema.giri) || []).slice(0, 12)) {
    const riga = crea("li", "giro-stato");
    riga.append(crea("span", "numero", momento(g.quando)), crea("span", "tenue", g.giro));
    const pallini = crea("span", "pallini-giro");
    for (const [chiave, esito] of Object.entries(g.esiti || {})) {
      const [livello] = ESITI_STATO[esito] || ESITI_STATO.saltato;
      const p = crea("span", "pallino-stato " + livello);
      p.title = `${chiave}: ${esito}`;
      pallini.appendChild(p);
    }
    riga.appendChild(pallini);
    giri.appendChild(riga);
  }
  $("giri-vuoti").hidden = giri.children.length > 0;

  // ---- Gli avvisi lasciati dagli agenti ----
  const avvisi = $("avvisi-stato");
  avvisi.innerHTML = "";
  for (const a of ((statoSistema && statoSistema.avvisi) || []).slice(0, 12)) avvisi.appendChild(crea("li", "", a));
  $("sezione-avvisi-stato").hidden = avvisi.children.length === 0;

  // Dove guardare su GitHub
  const repository = indirizzoRepository();
  const dove = $("dove-guardare");
  dove.textContent = "";
  if (repository) {
    const link = crea("a", "", "Actions su GitHub");
    link.href = repository + "/actions";
    link.target = "_blank";
    link.rel = "noopener";
    dove.append("Per i dettagli di ogni giro apri ", link, " → \"Aggiorna prezzi e pubblica sito\". ");
  }
  dove.append("Se una parte resta rossa per più giri di fila, una fonte ha cambiato qualcosa: va guardata.");
}
