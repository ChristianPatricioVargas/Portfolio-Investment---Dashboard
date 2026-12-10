// agenti/progetto.js = la pagina "IL PROGETTO" (presentazione) e il pulsante del FEEDBACK.
// Il testo della presentazione è fisso, in index.html. Qui prepariamo solo i collegamenti:
//   - "Il codice su GitHub": l'indirizzo si ricava da quello del sito (agenti/stato.js, indirizzoRepository),
//     così nel codice non c'è scritto nessun nome;
//   - "Lascia un feedback": apre la pagina GitHub per scrivere un messaggio (una "issue") già impostato, con
//     qualche domanda guida. È gratuito e non serve nessuna chiave; chi scrive ha bisogno di un account GitHub.
//     Nel messaggio mettiamo solo la pagina da cui arriva e il tipo di dispositivo: MAI dati del portafoglio.

function testoFeedback() {
  const schermo = `${window.innerWidth}×${window.innerHeight}`;
  const dispositivo = /iPad/.test(navigator.userAgent) ? "iPad" : /iPhone/.test(navigator.userAgent) ? "iPhone"
    : /Android/.test(navigator.userAgent) ? "Android" : "computer";
  return [
    "**Cosa hai provato?**", "", "",
    "**Cosa ti è piaciuto?**", "", "",
    "**Cosa non era chiaro, o cosa cambieresti?**", "", "",
    "---",
    `Pagina: ${vistaAperta} · dispositivo: ${dispositivo} (${schermo})${modoMemoria === "ospite" ? " · modalità ospite" : ""}`,
  ].join("\n");
}

function apriFeedback() {
  const repository = indirizzoRepository();
  if (!repository) {
    $("feedback-locale").hidden = false;
    alert("Il feedback funziona sul sito pubblicato: qui sul computer non si sa qual è la pagina GitHub del progetto.");
    return;
  }
  const indirizzo = `${repository}/issues/new?title=${encodeURIComponent("Feedback: ")}&body=${encodeURIComponent(testoFeedback())}`;
  window.open(indirizzo, "_blank", "noopener");
}

function collegaProgetto() {
  const repository = indirizzoRepository();
  if (repository) {
    $("codice-progetto").href = repository;
    $("codice-progetto").hidden = false;
  }
  $("feedback-progetto").onclick = apriFeedback;
  $("feedback-progetto-2").onclick = apriFeedback;
  $("feedback-altro").onclick = apriFeedback;
  $("prova-progetto").onclick = () => {
    if (modoMemoria === "ospite") location.hash = "oggi";   // sei già ospite: vai a vedere
    else entraComeOspite();
  };
}
