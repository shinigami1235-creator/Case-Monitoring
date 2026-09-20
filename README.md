# Case Monitor

Case Monitor is a phone and desktop app for doctors in hands-on training who need to submit a case log to their institution. Each case is logged with its photos as it is done, the app counts what the program still needs, and one export builds the whole submission. It is made by Cygnus Solutions in partnership with the Medical Skin Health Training Foundation, Inc.

## What it does

1. The doctor enters their name once, then a program with its deadline and the list of required procedures with how many cases each needs.
2. Log a case opens a form for the procedure, date, patient initials or record number, age, sex, area treated, supervising doctor and notes. Other fields covers anything else the institution asks for.
3. Photos come from the camera or the gallery and each one is marked Before, During, After, Proof or Other. The date performed is set from the photo date when the photo has one.
4. The Tally screen shows done against needed for every procedure and how many cases a week are needed to finish by the deadline.
5. Export builds one ZIP with the case log in Excel, a PDF report with one page per case and its photos, and the original photos in folders by procedure and case number.

## Where the photos live

The app keeps its own copy of every photo in the phone's app storage since a web app cannot link back to a photo in the gallery. Deleting the photo from the gallery afterwards does not remove it from the case.

Back up often since the cases are stored only on that phone. Settings > Back up now saves one ZIP file with every program, case and photo. Save it to Google Drive or send it to the desktop.

## Using it on a desktop

Open the same link on the desktop and install it from the browser's address bar. On the first screen press Import a backup and pick the backup file from the phone. Importing a newer backup later adds the new cases and updates edited ones without making duplicates.

## Opening it on this computer

Double-click `index.html` to open it in Chrome or Edge. Installing it and using it offline on a phone only works once it is online.

## Putting it online

The app has to be served over https for installing and offline use to work. It is a folder of static files, so GitHub Pages works the same way as the other Cygnus apps: push the contents of this folder to a repository and turn on Pages for it.

Change `VERSION` in `sw.js` every time any file changes, or installed copies keep showing the old version.

The code lives in `js/` and the page loads `app.bundle.js`, which is those files joined into one. Run `build.sh` after editing anything in `js/` since the page never reads `js/` directly.

## Files

| File | What it holds |
|---|---|
| `index.html` | Page shell |
| `app.bundle.js` | Everything in `js/` joined into one file for the page to load |
| `build.sh` | Rebuilds `app.bundle.js` |
| `styles.css` | Layout and the Cygnus Solutions colour tokens |
| `js/app.js` | Screens, forms and navigation |
| `js/store.js` | Cases, programs and photos in memory, and every save |
| `js/db.js` | Browser database (IndexedDB) |
| `js/export.js` | Excel log, PDF report, submission ZIP, backup and import |
| `js/util.js` | Dates, photo resizing, file names |
| `js/seal-data.js` | MSHTFI seal for the PDF cover |
| `sw.js` | Offline cache |
| `vendor/` | ExcelJS, jsPDF, client-zip and JSZip, kept local so export works offline |
| `assets/` | Cygnus Solutions logo and the MSHTFI seal |

## Planned next

Submissions going straight into the institution's Google Drive, with a folder per doctor and cases tagged by procedure, date, age and sex so the foundation can pull them for research.
