"""
server_locale.py = il server per provare la pagina sul tuo computer (http://localhost:8000).

Lo lanci tu, dalla cartella del progetto:
    python3 scripts/server_locale.py

Fa come "python3 -m http.server", con una differenza importante: il browser vede SEMPRE
l'ultima versione dei file. Con il server semplice capita che il browser continui a usare una
copia vecchia di app.js o di agenti/*.js tenuta in memoria: modifichi il codice, ricarichi,
e non cambia niente.

Per evitarlo:
  1. dice al browser di non tenere copie dei file (Cache-Control: no-store);
  2. quando manda index.html aggiunge "?v=<ora dell'ultima modifica>" a style.css, app.js
     e agenti/*.js, come fa GitHub quando pubblica il sito (.github/workflows/pubblica-sito.yml).
     Se un file cambia, cambia il suo indirizzo, e il browser è costretto a riscaricarlo.

Serve solo per le prove in locale: il sito pubblicato non lo usa.
Per vedere qualcosa servono i file data/*.json (vedi CLAUDE.md, "Lavoro in locale").
"""
import http.server
import re
from pathlib import Path

CARTELLA = Path(__file__).resolve().parent.parent   # la cartella del progetto, da dovunque lo lanci
PORTA = 8000
# La stessa regola del rilascio: i riferimenti a style.css, app.js e agenti/<nome>.js in index.html
RIFERIMENTI = re.compile(r'(href="style\.css|src="(?:agenti/[a-z]+|app)\.js)"')


def versione(riferimento):
    """L'ora dell'ultima modifica del file (in secondi): cambia ogni volta che lo salvi."""
    nome = riferimento.split('"', 1)[1]
    try:
        return int((CARTELLA / nome).stat().st_mtime)
    except OSError:
        return 0


class Gestore(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(CARTELLA), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        percorso = self.path.split("?", 1)[0].split("#", 1)[0]
        if percorso not in ("/", "/index.html"):
            return super().do_GET()
        testo = (CARTELLA / "index.html").read_text(encoding="utf-8")
        testo = RIFERIMENTI.sub(lambda m: f'{m.group(1)}?v={versione(m.group(1))}"', testo)
        dati = testo.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(dati)))
        self.end_headers()
        self.wfile.write(dati)


if __name__ == "__main__":
    print(f"Pagina pronta su http://localhost:{PORTA} (Ctrl+C per fermare)")
    http.server.ThreadingHTTPServer(("", PORTA), Gestore).serve_forever()
