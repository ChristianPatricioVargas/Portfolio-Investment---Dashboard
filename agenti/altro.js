// agenti/altro.js = la pagina "ALTRO": la sicurezza dei tuoi dati, il backup e le pagine di servizio.
// Qui non ci sono agenti né dati pubblici: solo impostazioni che restano su questo dispositivo.
// I calcoli della cifratura sono in agenti/cassaforte.js; qui ci sono i pulsanti e le spiegazioni.

function disegnaAltro() {
  disegnaSicurezza();
  $("interruttore-privacy").textContent = privacy ? "Mostra gli importi" : "Nascondi gli importi";
}

// ---------- 1. Proteggi i tuoi dati ----------

function disegnaSicurezza() {
  const accesa = modoMemoria === "cifrata";
  $("sicurezza-spenta").hidden = accesa;
  $("sicurezza-accesa").hidden = !accesa;
  $("errore-sicurezza").hidden = true;
  $("nota-backup-cifrato").textContent = accesa
    ? "Con la protezione accesa il backup è cifrato: per ripristinarlo serve la password che hai in quel momento."
    : "Senza protezione il backup è in chiaro: chi lo legge vede i tuoi dati. Con una password diventa cifrato.";
  if (!accesa) return;
  const conFaceId = Boolean(cassaforte.passkey);
  $("aggiungi-face-id").hidden = conFaceId || !faceIdDisponibile();
  $("togli-face-id").hidden = !conFaceId;
  $("testo-face-id").textContent = conFaceId
    ? "Face ID (o l'impronta) è acceso: all'apertura la pagina lo chiede da sola. La password resta sempre valida come alternativa."
    : faceIdDisponibile()
      ? "Puoi aggiungere Face ID (o l'impronta): sblocchi con uno sguardo e la password resta come alternativa. " +
        "Serve iOS/iPadOS 18 o più recente, oppure un browser recente."
      : "Questo browser non permette di usare Face ID per la cassaforte: si sblocca con la password.";
}

function erroreSicurezza(testo) {
  $("errore-sicurezza").textContent = testo;
  $("errore-sicurezza").hidden = false;
}

// Accende la protezione con la password scritta nel modulo
async function quandoProteggi(evento) {
  evento.preventDefault();
  const errore = $("errore-protezione");
  errore.hidden = true;
  const problema = problemaPassword($("password-nuova").value, $("password-ripetuta").value) ||
    ($("capito-password").checked ? "" : "Spunta la casella: è importante sapere che senza password i dati sono persi.");
  if (problema) {
    errore.textContent = problema;
    errore.hidden = false;
    return;
  }
  if (!confirm("Hai fatto un backup e scritto la password in un posto sicuro?\n\nSe la dimentichi, i dati non si recuperano.")) return;
  const pulsante = $("attiva-protezione");
  pulsante.disabled = true;
  pulsante.textContent = "Cifro i dati…";
  try {
    await attivaProtezione($("password-nuova").value);
    $("modulo-protezione").reset();
    disegnaSicurezza();
    alert("Fatto: i tuoi dati sono cifrati. Da ora, quando apri la pagina, ti chiederà la password.");
  } catch (e) {
    errore.textContent = "Non sono riuscito a cifrare i dati: non ho cambiato niente (restano come prima).";
    errore.hidden = false;
  } finally {
    pulsante.disabled = false;
    pulsante.textContent = "Proteggi con la password";
  }
}

async function quandoAggiungiFaceId() {
  $("errore-sicurezza").hidden = true;
  try {
    await aggiungiFaceId();
    disegnaSicurezza();
    alert("Face ID aggiunto. La prossima volta la pagina lo chiederà da sola; la password resta valida.");
  } catch (e) {
    if (e && e.message === "senza-prf") {
      erroreSicurezza("Questo dispositivo (o browser) non sa usare Face ID per cifrare: serve iOS/iPadOS 18 o un browser recente. " +
        "Continua a usare la password. Se nel portachiavi è rimasta una passkey \"Il mio portafoglio\", puoi cancellarla.");
    } else if (e && e.name === "NotAllowedError") {
      erroreSicurezza("Face ID annullato o non riuscito: puoi riprovare quando vuoi.");
    } else {
      erroreSicurezza("Non sono riuscito ad aggiungere Face ID su questo dispositivo. La password continua a funzionare.");
    }
  }
}

async function quandoTogliFaceId() {
  if (!confirm("Togliere Face ID? Si sbloccherà solo con la password.")) return;
  await togliFaceId();
  disegnaSicurezza();
}

async function quandoCambiaPassword() {
  const nuova = await chiediPassword({ titolo: "Password nuova", testo: "Almeno 8 caratteri. Scrivila in un posto sicuro.", conferma: true });
  if (!nuova) return;
  await cambiaPassword(nuova);
  alert("Password cambiata. Attenzione: i backup cifrati fatti PRIMA si aprono ancora con la password vecchia.");
}

// Togliere la protezione chiede la password: così chi trova l'iPad sbloccato non la spegne con un tocco
async function quandoTogliProtezione() {
  const password = await chiediPassword({ titolo: "Togli la protezione", testo: "I dati torneranno in chiaro su questo dispositivo. Scrivi la password per confermare." });
  if (!password) return;
  try {
    await apriConPassword(cassaforte.password, password);
  } catch (e) {
    erroreSicurezza("Password sbagliata: la protezione resta accesa.");
    return;
  }
  await disattivaProtezione();
  disegnaSicurezza();
  alert("Protezione tolta: i dati sono di nuovo in chiaro su questo dispositivo.");
}

function collegaAltro() {
  $("modulo-protezione").addEventListener("submit", quandoProteggi);
  $("aggiungi-face-id").onclick = quandoAggiungiFaceId;
  $("togli-face-id").onclick = quandoTogliFaceId;
  $("cambia-password").onclick = quandoCambiaPassword;
  $("blocca-ora").onclick = bloccaOra;
  $("togli-protezione").onclick = quandoTogliProtezione;
  $("interruttore-privacy").onclick = () => { applicaPrivacy(!privacy); disegna(); };   // disegna() ridisegna anche questa pagina
  $("backup-altro").onclick = copiaBackup;
  $("ripristina-altro").onclick = ripristinaBackup;
  collegaBloccoAutomatico();   // agenti/cassaforte.js
  collegaEsporta();            // agenti/esporta.js
  collegaImporta();            // agenti/importa.js
  collegaOspite();             // agenti/ospite.js
  collegaProgetto();           // agenti/progetto.js
}
