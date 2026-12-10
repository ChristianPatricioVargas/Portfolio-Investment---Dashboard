// sw.js = il "SERVIZIO OFFLINE" della dashboard (in inglese "service worker").
//
// È un piccolo programma che il browser tiene accanto alla pagina. Ogni volta che la pagina scarica un file
// (il codice, lo stile, i prezzi in data/*.json, i grafici, i caratteri) lui ne tiene una COPIA.
//   - Con internet: chiede SEMPRE prima il file nuovo al sito ("prima la rete"), aggiorna la copia e lo passa
//     alla pagina. Così vedi sempre l'ultima versione e non torna il vecchio problema del browser che
//     continuava a usare un app.js vecchio.
//   - Senza internet (aereo, metro, montagna): la rete non risponde e lui passa la copia salvata.
//     La dashboard si apre con gli ultimi prezzi e le ultime analisi che avevi visto; la pagina avvisa che sei offline.
//
// Tiene solo file PUBBLICI (gli stessi che chiunque scarica dal sito). I tuoi dati personali non passano da qui:
// stanno nel cassetto del browser (o nella cassaforte cifrata), come prima.
// I caratteri di Google Fonts cambiano di rado: per loro va bene "prima la copia".

const CASSETTO = "portafoglio-offline-v1";

// I file indispensabili per aprire la pagina: li salviamo subito, alla prima visita
const ESSENZIALI = ["./", "style.css", "app.js", "manifest.webmanifest", "librerie/lightweight-charts-5.2.1.js", "icone/icona.svg"];

self.addEventListener("install", (evento) => {
  // Se un file non arriva pazienza: si salverà quando la pagina lo chiede
  evento.waitUntil(caches.open(CASSETTO).then((cassetto) => cassetto.addAll(ESSENZIALI)).catch(() => {}));
  self.skipWaiting();   // la versione nuova di questo file prende servizio subito
});

self.addEventListener("activate", (evento) => {
  // Buttiamo i cassetti delle versioni vecchie di questo file (se un giorno cambia nome)
  evento.waitUntil(caches.keys()
    .then((nomi) => Promise.all(nomi.filter((n) => n !== CASSETTO).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

// Salva la copia di un file. app.js?v=123 e app.js?v=456 sono lo stesso file in due versioni:
// teniamo solo l'ultima, così il cassetto non cresce a ogni aggiornamento del sito.
async function salvaCopia(richiesta, risposta) {
  const cassetto = await caches.open(CASSETTO);
  const indirizzo = new URL(richiesta.url);
  for (const vecchia of await cassetto.keys()) {
    const u = new URL(vecchia.url);
    if (u.origin === indirizzo.origin && u.pathname === indirizzo.pathname && u.search !== indirizzo.search) await cassetto.delete(vecchia);
  }
  await cassetto.put(richiesta, risposta);
}

// Cerca la copia salvata. ignoreSearch: offline, app.js?v=456 va bene anche se avevamo app.js?v=123
async function copiaSalvata(richiesta) {
  const cassetto = await caches.open(CASSETTO);
  const trovata = await cassetto.match(richiesta, { ignoreSearch: true });
  if (trovata) return trovata;
  // Aprendo la pagina (anche con #portafoglio, #titolo=...) basta la copia della pagina principale
  if (richiesta.mode === "navigate") {
    return (await cassetto.match(new URL("./", self.registration.scope).href, { ignoreSearch: true })) ||
      (await cassetto.match(new URL("index.html", self.registration.scope).href, { ignoreSearch: true }));
  }
  return undefined;
}

self.addEventListener("fetch", (evento) => {
  const richiesta = evento.request;
  if (richiesta.method !== "GET") return;
  const indirizzo = new URL(richiesta.url);
  const caratteri = /(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(indirizzo.hostname);
  if (indirizzo.origin !== self.location.origin && !caratteri) return;   // gli altri siti: come se non ci fossimo
  if (indirizzo.pathname.endsWith(".tar.gz")) return;                    // il pacchetto dei grafici serve solo a GitHub

  if (caratteri) {
    // Prima la copia; se non c'è, la rete (e ne teniamo una copia)
    evento.respondWith(caches.match(richiesta).then((copia) => copia || fetch(richiesta).then((risposta) => {
      if (risposta.ok || risposta.type === "opaque") salvaCopia(richiesta, risposta.clone());
      return risposta;
    })));
    return;
  }

  // Prima la rete; se non risponde, la copia salvata
  evento.respondWith(fetch(richiesta)
    .then((risposta) => {
      if (risposta.ok) evento.waitUntil(salvaCopia(richiesta, risposta.clone()));
      return risposta;
    })
    .catch(async () => (await copiaSalvata(richiesta)) || Response.error()));
});
