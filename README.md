# Conto · spese di famiglia

Web app per iPhone per tenere traccia di entrate e uscite della famiglia.
Funziona nel browser, si installa sulla schermata Home come un'app, va anche
offline e non ha bisogno di nessun server: i dati restano sull'iPhone.

## Cosa fa

- **Movimenti**: ogni entrata o uscita ha importo, data, descrizione,
  **categoria**, uno o più **tag** e una **cartella**.
- **Swipe a sinistra** su un movimento: lo elimina (compare “Annulla” per qualche secondo).
- **Swipe a destra** su un movimento: chiede **in quale cartella, in quale categoria e con quale tag** metterlo.
  Da lì puoi anche creare una cartella nuova.
- **Tocco** su un movimento: lo apri per modificarlo.
- **Cartelle**: crea, rinomina, elimina; tocca una cartella per vedere i suoi movimenti.
- **Categorie**: già pronte (Spesa alimentare, Casa, Bollette, Stipendio…),
  modificabili e ampliabili dalle Impostazioni, con la loro icona.
- **Tag**: si scrivono liberamente (Invio o virgola per confermare), con i suggerimenti di quelli già usati.
  Dalle Impostazioni si possono rinominare o eliminare.
- **Riepilogo** per mese, anno o di sempre: totali, uscite ed entrate per categoria,
  per cartella e per tag.
- **Ricerca** e filtri per cartella, categoria e tag.
- **Backup**: quando lo fai ti chiede dove salvarlo:
  - **iCloud Drive**: si apre il menu Condividi di iOS; scegli *Salva su File* → *iCloud Drive*.
  - **iPhone**: il file viene scaricato nell'app File (cartella *Download*).
- **Ripristino** da un file di backup ed **esportazione CSV** per Numbers o Excel.
- Tema chiaro e scuro automatico.

> Una pagina web non può scrivere da sola su iCloud: per questo l'opzione iCloud
> passa dal menu Condividi di iOS, dove si sceglie la cartella di iCloud Drive.

## Pubblicarla con GitHub Pages

1. Unisci la pull request nel ramo `main`.
2. Su GitHub apri **Settings → Pages**.
3. In *Build and deployment* scegli **Source: Deploy from a branch**,
   poi ramo **`main`** e cartella **`/ (root)`**, e premi **Save**.
4. Dopo un minuto l'app è su `https://ugeen65.github.io/conto/`.

## Installarla sull'iPhone

1. Apri l'indirizzo qui sopra con **Safari**.
2. Tocca il pulsante **Condividi** (il quadrato con la freccia).
3. Scegli **Aggiungi alla schermata Home** e conferma.
4. Apri *Conto* dall'icona: si apre a schermo intero, come un'app.

## Dove stanno i dati (importante)

I dati sono salvati nel browser dell'iPhone (`localStorage`), non su un server.

- Usa sempre l'app dall'icona sulla schermata Home: per le app installate iOS
  non cancella i dati inutilizzati.
- Se elimini l'app dalla schermata Home o cancelli i dati di Safari, i movimenti si perdono.
- I dati non si sincronizzano tra più telefoni: ogni iPhone ha i suoi.
  Per passarli su un altro telefono fai un backup e ripristinalo lì.
- **Fai un backup ogni tanto.** Nelle Impostazioni vedi la data dell'ultimo.

## Provarla sul computer

Non serve installare nulla. Dalla cartella del progetto:

```sh
python3 -m http.server 8000
```

poi apri `http://localhost:8000`. Per simulare l'iPhone usa la modalità
dispositivo dei Developer Tools del browser.

## File del progetto

| File | Contenuto |
| --- | --- |
| `index.html` | Struttura delle schermate |
| `styles.css` | Aspetto (stile iOS, tema chiaro/scuro) |
| `app.js` | Tutta la logica: dati, swipe, cartelle, categorie, tag, backup |
| `sw.js` | Service worker per l'uso offline |
| `manifest.webmanifest`, `icons/` | Nome e icone per l'installazione |

Quando modifichi l'app, aumenta `VERSION` in `sw.js` (e `APP_VERSION` in `app.js`)
così gli iPhone scaricano la nuova versione.
