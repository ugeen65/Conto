# Conto · family expenses / spese di famiglia

**[English](#english)** · **[Italiano](#italiano)**

# English

A web app for iPhone to keep track of your family's income and expenses.
It runs in the browser, installs on the Home Screen like an app, works offline
too, and needs no server: your data stays on the iPhone.

The app's interface is in Italian; the names of its screens are given here in brackets.

## What it does

- **Transactions** (*Movimenti*): every income or expense has an amount, date, description,
  **category**, one or more **tags** and a **folder**.
- **Swipe left** on a transaction to delete it (an undo button, “Annulla”, appears for a few seconds).
- **Swipe right** on a transaction to choose **which folder, category and tag** to give it.
  You can also create a new folder from there.
- **Tap** a transaction to open and edit it.
- **Folders** (*Cartelle*): create, rename and delete them; tap a folder to see its transactions.
- **Categories**: ready to use (groceries, home, bills, salary…); you can edit them and add
  more in Settings (*Impostazioni*), each with its own icon.
- **Tags**: type them freely (Enter or comma to confirm), with suggestions from those already used.
  You can rename or delete them in Settings.
- **Summary** (*Riepilogo*) by month, by year or for all time: totals, plus expenses and income
  by category, folder and tag.
- **Search** and filters by folder, category and tag.
- **Backup**: each time, the app asks where to save it:
  - **iCloud Drive**: the iOS Share menu opens; choose *Save to Files* → *iCloud Drive*.
  - **iPhone**: the file is downloaded to the Files app (*Downloads* folder).
- **Restore** from a backup file and **CSV export** for Numbers or Excel.
- Automatic light and dark theme.

> A web page cannot write to iCloud by itself: that is why the iCloud option goes
> through the iOS Share menu, where you choose the iCloud Drive folder.

## Publishing it with GitHub Pages

1. Merge the pull request into the `main` branch.
2. On GitHub, open **Settings → Pages**.
3. Under *Build and deployment*, choose **Source: Deploy from a branch**,
   then the **`main`** branch and the **`/ (root)`** folder, and press **Save**.
4. After a minute the app is at `https://ugeen65.github.io/conto/`.

## Installing it on the iPhone

1. Open the address above in **Safari**.
2. Tap the **Share** button (the square with the arrow).
3. Choose **Add to Home Screen** and confirm.
4. Open *Conto* from its icon: it opens full screen, like an app.

## Where the data is stored (important)

The data is saved in the iPhone's browser (`localStorage`), not on a server.

- Always use the app from its Home Screen icon: iOS does not clear unused data
  for installed apps.
- If you delete the app from the Home Screen or clear Safari's data, your transactions are lost.
- Data does not sync between phones: each iPhone has its own.
  To move it to another phone, make a backup and restore it there.
- **Make a backup every now and then.** Settings shows the date of the last one.

## Trying it on a computer

There is nothing to install. From the project folder:

```sh
python3 -m http.server 8000
```

then open `http://localhost:8000`. To simulate the iPhone, use the device mode
in your browser's Developer Tools.

## Project files

| File | Contents |
| --- | --- |
| `index.html` | Structure of the screens |
| `styles.css` | Appearance (iOS style, light/dark theme) |
| `app.js` | All the logic: data, swipes, folders, categories, tags, backup |
| `sw.js` | Service worker for offline use |
| `manifest.webmanifest`, `icons/` | Name and icons for installation |

When you change the app, increase `VERSION` in `sw.js` (and `APP_VERSION` in `app.js`)
so that iPhones download the new version.

---

# Italiano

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
