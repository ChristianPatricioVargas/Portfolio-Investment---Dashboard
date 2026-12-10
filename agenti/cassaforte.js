// agenti/cassaforte.js = la CASSAFORTE dei tuoi dati personali.
//
// I dati personali (acquisti e vendite, tesi, diario e revisioni, conto demo, strategie, importi degli
// strumenti, disegni sui grafici, watchlist) stanno nel "cassetto" del browser (localStorage).
// Senza protezione ci stanno IN CHIARO: chi prende in mano l'iPad sbloccato e sa dove guardare li legge.
//
// Con la protezione accesa, nel cassetto resta solo un pacchetto CIFRATO: senza la chiave è un mucchio di
// lettere senza senso. La chiave esiste solo mentre la pagina è aperta e sbloccata; chiudendo la pagina sparisce.
//
// Come funziona (in parole semplici):
//   - c'è una CHIAVE DEI DATI, casuale, che cifra tutto (AES-GCM a 256 bit, lo standard delle banche);
//   - questa chiave è chiusa a sua volta con la tua PASSWORD (trasformata in chiave con PBKDF2: 600.000
//     passaggi apposta lenti, così chi prova a indovinarla ci mette un'eternità);
//   - se vuoi, la stessa chiave è chiusa anche con FACE ID / impronta (una "passkey" del dispositivo, con
//     l'estensione PRF di WebAuthn: è il dispositivo a dare il segreto, solo dopo averti riconosciuto).
//   Tutto succede nel browser con le funzioni crittografiche già dentro Safari/Chrome (WebCrypto): niente
//   server, niente librerie, niente dati che escono dal dispositivo.
//
// ATTENZIONE: se dimentichi la password (e Face ID non funziona più, per esempio su un iPad nuovo),
// i dati NON si possono recuperare in nessun modo: nessuno, nemmeno GitHub o chi ha scritto il codice,
// può aprirli. Per questo la pagina ti chiede di fare un backup e di scrivere la password in un posto sicuro.
//
// Questo file fa anche da "portinaio" per tutta la pagina: gli altri file non leggono più il cassetto
// direttamente, ma chiedono a memoria.leggi(...) e memoria.scrivi(...). Il portinaio sa se i dati sono:
//   "normale"  → nel cassetto in chiaro (come prima, se non hai messo la password)
//   "cifrata"  → nella cassaforte: li tiene in memoria mentre la pagina è aperta e a ogni modifica
//                richiude il pacchetto cifrato
//   "ospite"   → la MODALITÀ OSPITE (agenti/ospite.js): un portafoglio finto che vive solo in questa scheda
//                del browser. I tuoi dati veri non vengono né letti né toccati.

// I nomi dei cassetti con i dati personali (gli stessi di app.js e agenti/*.js)
const CHIAVI_PERSONALI = [
  "portafoglio-v2", "portafoglio-v1", "chiuse-v1", "tesi-v1", "watchlist-v1", "disegni-v1",
  "disciplina-v1", "strumenti-v1", "demo-v1", "strategie-v1",
];
const CHIAVE_CASSAFORTE = "cassaforte-v1";    // il pacchetto cifrato (al posto dei cassetti in chiaro)
const CHIAVE_OSPITE = "ospite-v1";            // i dati finti della modalità ospite (in sessionStorage: solo questa scheda)
const PASSAGGI_PASSWORD = 600000;             // quante volte PBKDF2 "rimescola" la password (consiglio OWASP)
const MINUTI_BLOCCO = 5;                      // dopo quanti minuti con la pagina in secondo piano si richiude da sola
const LUNGHEZZA_MINIMA_PASSWORD = 8;

let modoMemoria = "normale";   // "normale", "cifrata" o "ospite" (vedi sopra)
let contenuto = {};            // i dati personali in memoria (solo nei modi "cifrata" e "ospite")
let chiaveDati = null;         // la chiave dei dati: esiste solo mentre la pagina è aperta e sbloccata
let cassaforte = null;         // il pacchetto salvato: { versione, password, passkey, dati }
let codaSalvataggi = Promise.resolve();   // i salvataggi cifrati, uno dopo l'altro, nell'ordine giusto

// ---------- Il portinaio: tutta la pagina passa da qui ----------

const memoria = {
  leggi(chiave) {
    if (modoMemoria === "normale") return localStorage.getItem(chiave);
    return Object.prototype.hasOwnProperty.call(contenuto, chiave) ? contenuto[chiave] : null;
  },
  // Come localStorage.setItem: se il cassetto è pieno, dà errore (chi chiama decide cosa fare)
  scrivi(chiave, valore) {
    if (modoMemoria === "normale") return localStorage.setItem(chiave, valore);
    contenuto[chiave] = String(valore);
    salvaContenuto();
  },
  togli(chiave) {
    if (modoMemoria === "normale") return localStorage.removeItem(chiave);
    delete contenuto[chiave];
    salvaContenuto();
  },
};

// Salva il contenuto in memoria: nella scheda (ospite) oppure cifrato nella cassaforte
function salvaContenuto() {
  if (modoMemoria === "ospite") {
    try { sessionStorage.setItem(CHIAVE_OSPITE, JSON.stringify(contenuto)); } catch (errore) { /* resta in memoria */ }
    return;
  }
  if (modoMemoria !== "cifrata") return;
  const istantanea = JSON.stringify(contenuto);   // la fotografia di ADESSO: le modifiche dopo avranno il loro giro
  codaSalvataggi = codaSalvataggi
    .then(async () => {
      cassaforte.dati = await cifra(chiaveDati, istantanea);
      localStorage.setItem(CHIAVE_CASSAFORTE, JSON.stringify(cassaforte));
    })
    .catch(() => alert("Non riesco a salvare i dati cifrati su questo dispositivo (memoria piena?). L'ultima modifica potrebbe andare persa."));
}

// ---------- Piccoli attrezzi: testo ↔ byte ↔ base64 ----------

const testoInByte = (testo) => new TextEncoder().encode(testo);
const byteInTesto = (byte) => new TextDecoder().decode(byte);
const casuali = (quanti) => crypto.getRandomValues(new Uint8Array(quanti));

function inBase64(byte) {
  let binario = "";
  for (const b of new Uint8Array(byte)) binario += String.fromCharCode(b);
  return btoa(binario);
}
function daBase64(testo) {
  return Uint8Array.from(atob(testo), (c) => c.charCodeAt(0));
}

// ---------- Cifrare e decifrare ----------

// Cifra un testo con una chiave AES-GCM: ogni volta un "iv" nuovo (un numero casuale che non si ripete mai)
async function cifra(chiave, testo) {
  const iv = casuali(12);
  const cifrato = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, chiave, testoInByte(testo));
  return { iv: inBase64(iv), testo: inBase64(cifrato) };
}

// Il contrario. Se la chiave è sbagliata o il pacchetto è stato manomesso, AES-GCM dà errore
async function decifra(chiave, pacchetto) {
  const chiaro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: daBase64(pacchetto.iv) }, chiave, daBase64(pacchetto.testo));
  return byteInTesto(chiaro);
}

// Dalla password a una chiave: PBKDF2 con SHA-256, il "sale" casuale e tanti passaggi
async function chiaveDaPassword(password, sale, passaggi) {
  const base = await crypto.subtle.importKey("raw", testoInByte(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: sale, iterations: passaggi },
    base, { name: "AES-GCM", length: 256 }, false, ["wrapKey", "unwrapKey"]);
}

// Dal segreto che dà Face ID (PRF, 32 byte) a una chiave, con HKDF
async function chiaveDaSegreto(segreto) {
  const base = await crypto.subtle.importKey("raw", segreto, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: testoInByte("portafoglio-cassaforte-v1") },
    base, { name: "AES-GCM", length: 256 }, false, ["wrapKey", "unwrapKey"]);
}

// "Chiude" la chiave dei dati dentro un'altra chiave (password o Face ID)
async function chiudiChiave(chiaveChiusura) {
  const iv = casuali(12);
  const chiusa = await crypto.subtle.wrapKey("raw", chiaveDati, chiaveChiusura, { name: "AES-GCM", iv });
  return { iv: inBase64(iv), chiave: inBase64(chiusa) };
}

// La riapre: se la password (o Face ID) è sbagliata, dà errore
function apriChiave(chiaveChiusura, scrigno) {
  return crypto.subtle.unwrapKey("raw", daBase64(scrigno.chiave), chiaveChiusura, { name: "AES-GCM", iv: daBase64(scrigno.iv) },
    { name: "AES-GCM" }, true, ["encrypt", "decrypt"]);
}

// La chiave dei dati chiusa con la password: { sale, passaggi, iv, chiave }
async function scrignoPassword(password) {
  const sale = casuali(16);
  const chiusa = await chiudiChiave(await chiaveDaPassword(password, sale, PASSAGGI_PASSWORD));
  return { sale: inBase64(sale), passaggi: PASSAGGI_PASSWORD, ...chiusa };
}

async function apriConPassword(scrigno, password) {
  return apriChiave(await chiaveDaPassword(password, daBase64(scrigno.sale), scrigno.passaggi), scrigno);
}

// ---------- Face ID / impronta (passkey con PRF) ----------
// La passkey resta nel portachiavi del dispositivo (su iPhone/iPad: Portachiavi iCloud). Quando la usi, il
// dispositivo ti riconosce e restituisce un segreto che dipende dalla passkey e dal "sale" che gli diamo:
// sempre lo stesso per la stessa passkey, impossibile da calcolare senza. Da quel segreto nasce la chiave.
// Serve un browser recente: Safari da iOS/iPadOS 18, Chrome recente. Se non c'è, resta la password.

function faceIdDisponibile() {
  return Boolean(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
}

// Chiede a Face ID il segreto della passkey "id" con questo sale
async function segretoPasskey(id, sale) {
  const prova = await navigator.credentials.get({
    publicKey: {
      challenge: casuali(32),
      allowCredentials: [{ type: "public-key", id }],
      userVerification: "required",
      timeout: 60000,
      extensions: { prf: { eval: { first: sale } } },
    },
  });
  const risultati = prova.getClientExtensionResults().prf;
  if (!risultati || !risultati.results || !risultati.results.first) throw new Error("senza-prf");
  return risultati.results.first;
}

// Crea la passkey e ci chiude dentro una copia della chiave dei dati (la cassaforte deve essere aperta)
async function aggiungiFaceId() {
  if (!faceIdDisponibile()) throw new Error("non-disponibile");
  // Se il browser sa già dire che PRF non c'è, ci fermiamo prima di creare una passkey inutile
  if (PublicKeyCredential.getClientCapabilities) {
    const capacita = await PublicKeyCredential.getClientCapabilities().catch(() => ({}));
    if (capacita["extension:prf"] === false) throw new Error("senza-prf");
  }
  const sale = casuali(32);
  const credenziale = await navigator.credentials.create({
    publicKey: {
      rp: { name: "Il mio portafoglio" },
      user: { id: casuali(16), name: "Il mio portafoglio", displayName: "Il mio portafoglio" },
      challenge: casuali(32),
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { userVerification: "required", residentKey: "preferred" },
      timeout: 60000,
      extensions: { prf: { eval: { first: sale } } },
    },
  });
  const prf = credenziale.getClientExtensionResults().prf;
  if (!prf || prf.enabled === false) throw new Error("senza-prf");
  // Alcuni dispositivi danno il segreto subito, altri solo al primo uso: allora chiediamo Face ID una seconda volta
  const segreto = prf.results && prf.results.first ? prf.results.first : await segretoPasskey(credenziale.rawId, sale);
  const chiusa = await chiudiChiave(await chiaveDaSegreto(segreto));
  cassaforte.passkey = { id: inBase64(credenziale.rawId), sale: inBase64(sale), ...chiusa };
  await salvaCassaforte();
}

async function apriConFaceId() {
  const p = cassaforte.passkey;
  const segreto = await segretoPasskey(daBase64(p.id), daBase64(p.sale));
  return apriChiave(await chiaveDaSegreto(segreto), p);
}

// ---------- Accendere, cambiare, spegnere la protezione ----------

// Scrive la cassaforte così com'è (dopo i salvataggi già in coda)
function salvaCassaforte() {
  codaSalvataggi = codaSalvataggi.then(() => localStorage.setItem(CHIAVE_CASSAFORTE, JSON.stringify(cassaforte)));
  return codaSalvataggi;
}

// Accende la protezione: prende i dati in chiaro, li cifra, CONTROLLA di poterli rileggere e solo allora
// cancella i cassetti in chiaro. Se qualcosa va storto, si torna come prima (i dati in chiaro restano).
async function attivaProtezione(password) {
  if (modoMemoria !== "normale") throw new Error("già attiva");
  const dati = {};
  for (const chiave of CHIAVI_PERSONALI) {
    const valore = localStorage.getItem(chiave);
    if (valore !== null) dati[chiave] = valore;
  }
  const testo = JSON.stringify(dati);
  try {
    chiaveDati = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
    cassaforte = { versione: 1, password: await scrignoPassword(password), passkey: null, dati: await cifra(chiaveDati, testo) };
    localStorage.setItem(CHIAVE_CASSAFORTE, JSON.stringify(cassaforte));
    // La prova: rileggiamo dal cassetto, riapriamo con la password e confrontiamo
    const salvata = JSON.parse(localStorage.getItem(CHIAVE_CASSAFORTE));
    const riaperta = await apriConPassword(salvata.password, password);
    if (await decifra(riaperta, salvata.dati) !== testo) throw new Error("prova fallita");
  } catch (errore) {
    localStorage.removeItem(CHIAVE_CASSAFORTE);
    chiaveDati = null;
    cassaforte = null;
    throw errore;
  }
  contenuto = dati;
  modoMemoria = "cifrata";
  for (const chiave of CHIAVI_PERSONALI) localStorage.removeItem(chiave);
}

// Cambia la password: la chiave dei dati resta la stessa, cambia solo il "lucchetto" della password
async function cambiaPassword(nuova) {
  cassaforte.password = await scrignoPassword(nuova);
  await salvaCassaforte();
}

async function togliFaceId() {
  cassaforte.passkey = null;
  await salvaCassaforte();
}

// Spegne la protezione: rimette i dati in chiaro nel cassetto e butta la cassaforte
async function disattivaProtezione() {
  await codaSalvataggi;
  for (const [chiave, valore] of Object.entries(contenuto)) localStorage.setItem(chiave, valore);
  localStorage.removeItem(CHIAVE_CASSAFORTE);
  modoMemoria = "normale";
  contenuto = {};
  chiaveDati = null;
  cassaforte = null;
}

// Richiude subito: aspetta che l'ultimo salvataggio sia finito e ricarica la pagina (la chiave sparisce)
async function bloccaOra() {
  await codaSalvataggi;
  location.reload();
}

// ---------- Il backup cifrato ----------
// Con la protezione accesa anche il backup è cifrato: dentro c'è la chiave dei dati chiusa con la password
// di QUEL momento. Per ripristinarlo serve quella password (anche se dopo l'hai cambiata).

async function backupCifrato(testo) {
  return JSON.stringify({ cifrato: true, app: "il-mio-portafoglio", password: cassaforte.password, dati: await cifra(chiaveDati, testo) });
}

async function apriBackupCifrato(pacchetto, password) {
  const chiave = await apriConPassword(pacchetto.password, password);
  return decifra(chiave, pacchetto.dati);
}

// ---------- All'avvio: la schermata di sblocco ----------

// Restituisce una promessa che si risolve quando i dati personali sono pronti da leggere
function preparaMemoria() {
  // La modalità ospite vince su tutto: in questa scheda si vedono solo i dati finti
  try {
    const ospite = sessionStorage.getItem(CHIAVE_OSPITE);
    if (ospite) {
      contenuto = JSON.parse(ospite);
      modoMemoria = "ospite";
      return Promise.resolve();
    }
  } catch (errore) { /* niente ospite */ }
  try { cassaforte = JSON.parse(localStorage.getItem(CHIAVE_CASSAFORTE) || "null"); } catch (errore) { cassaforte = null; }
  if (!cassaforte || !cassaforte.password || !cassaforte.dati) {
    cassaforte = null;
    return Promise.resolve();
  }
  modoMemoria = "cifrata";
  return new Promise((pronta) => mostraSblocco(pronta));
}

function mostraSblocco(pronta) {
  document.body.classList.add("bloccata");
  const schermata = $("schermata-blocco");
  schermata.hidden = false;
  const errore = $("errore-sblocco");
  const conFaceId = Boolean(cassaforte.passkey) && faceIdDisponibile();
  $("sblocca-face-id").hidden = !conFaceId;

  // Con la chiave giusta in mano: apriamo i dati e facciamo partire la pagina
  const entra = async (chiave) => {
    const testo = await decifra(chiave, cassaforte.dati);
    contenuto = JSON.parse(testo);
    chiaveDati = chiave;
    schermata.hidden = true;
    document.body.classList.remove("bloccata");
    $("campo-password-sblocco").value = "";
    pronta();
  };

  $("sblocca-face-id").onclick = async () => {
    errore.hidden = true;
    try {
      await entra(await apriConFaceId());
    } catch (e) {
      errore.textContent = "Face ID non ha funzionato. Riprova, oppure usa la password.";
      errore.hidden = false;
    }
  };

  $("modulo-sblocco").onsubmit = async (evento) => {
    evento.preventDefault();
    errore.hidden = true;
    const pulsante = $("pulsante-sblocco");
    pulsante.disabled = true;
    pulsante.textContent = "Controllo…";
    try {
      await entra(await apriConPassword(cassaforte.password, $("campo-password-sblocco").value));
    } catch (e) {
      errore.textContent = "Password sbagliata. Riprova.";
      errore.hidden = false;
      $("campo-password-sblocco").select();
    } finally {
      pulsante.disabled = false;
      pulsante.textContent = "Sblocca";
    }
  };

  // "Ho dimenticato la password": l'unica strada è cancellare tutto (due conferme, è irreversibile)
  $("dimenticata").onclick = () => {
    const primo = confirm("Senza password i dati cifrati NON si possono recuperare, in nessun modo.\n\n" +
      "Puoi solo cancellarli e ripartire da zero (poi, se hai un backup NON cifrato, puoi ripristinarlo; " +
      "un backup cifrato chiede la stessa password).\n\nVuoi cancellare i dati di questo dispositivo?");
    if (!primo) return;
    if (prompt("Per confermare scrivi CANCELLA") !== "CANCELLA") return;
    localStorage.removeItem(CHIAVE_CASSAFORTE);
    for (const chiave of CHIAVI_PERSONALI) localStorage.removeItem(chiave);
    location.reload();
  };

  // Chi vuole solo dare un'occhiata entra come ospite, con il portafoglio finto (agenti/ospite.js)
  $("ospite-da-blocco").onclick = () => entraComeOspite();

  // Se c'è Face ID proviamo subito (come fanno le app delle banche); altrimenti il cursore va sulla password
  if (conFaceId) $("sblocca-face-id").click();
  else $("campo-password-sblocco").focus();
}

// Dopo qualche minuto con la pagina in secondo piano (hai cambiato app, iPad in tasca), si richiude da sola
function collegaBloccoAutomatico() {
  let nascostaDa = null;
  document.addEventListener("visibilitychange", () => {
    if (modoMemoria !== "cifrata") return;
    if (document.hidden) nascostaDa = Date.now();
    else if (nascostaDa && Date.now() - nascostaDa > MINUTI_BLOCCO * 60000) bloccaOra();
    else nascostaDa = null;
  });
}

// ---------- La finestra che chiede una password ----------
// prompt() mostrerebbe la password in chiaro: questa finestra usa un campo con i pallini.
// conferma = true → due campi (password nuova da ripetere)
function chiediPassword({ titolo, testo = "", conferma = false }) {
  return new Promise((risposta) => {
    const finestra = $("finestra-password");
    $("titolo-finestra-password").textContent = titolo;
    $("testo-finestra-password").textContent = testo;
    $("testo-finestra-password").hidden = !testo;
    const campo = $("campo-finestra-password");
    const ripeti = $("campo-finestra-ripeti");
    campo.value = "";
    ripeti.value = "";
    campo.autocomplete = conferma ? "new-password" : "current-password";
    $("riga-finestra-ripeti").hidden = !conferma;
    $("errore-finestra-password").hidden = true;
    let finito = false;
    const chiudi = (valore) => {
      if (finito) return;
      finito = true;
      finestra.close();
      risposta(valore);
    };
    $("modulo-finestra-password").onsubmit = (evento) => {
      evento.preventDefault();
      const problema = conferma ? problemaPassword(campo.value, ripeti.value) : (campo.value ? "" : "Scrivi la password.");
      if (problema) {
        $("errore-finestra-password").textContent = problema;
        $("errore-finestra-password").hidden = false;
        return;
      }
      chiudi(campo.value);
    };
    $("annulla-finestra-password").onclick = () => chiudi(null);
    finestra.onclose = () => chiudi(null);
    finestra.showModal();
    campo.focus();
  });
}

// Le regole per una password nuova: almeno 8 caratteri, e scritta uguale due volte
function problemaPassword(password, ripetuta) {
  if (password.length < LUNGHEZZA_MINIMA_PASSWORD) return `La password deve avere almeno ${LUNGHEZZA_MINIMA_PASSWORD} caratteri.`;
  if (password !== ripetuta) return "Le due password non sono uguali.";
  return "";
}
