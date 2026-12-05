# Own Words 3.3.0

Read any text aloud in a clear, natural voice, then edit it, speak over it or type your own version.
Windows, Chrome or Edge.

## Install (Windows)
1. Unzip the folder.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose the unzipped `own-words` folder (the one with `manifest.json`).
5. Reload any web page that was already open.

## Use
- **Read:** select text on any page. Click the **Read aloud** chip. Choose Selection, Paragraph or Whole page.
- **After reading:** choose Edit, Speak over, Type or Done.
- **Tilde key (~):**
  - Tap: open or close the panel.
  - Hold: speak. Let go to finish. Check the words, then Insert.
- **Speed, voice and hotkey:** click the toolbar icon.

## New in 3.3.0
- **New panel design:** white card with a header pill that shows "Listening" with moving bars while you speak, large text for the selected words, and tabs for Selection, Paragraph and Whole page.
- **Live text:** words you have settled show in dark ink; words still being recognised show in grey italics, with a blinking cursor.
- **Buttons follow the state:** Speak over, Read aloud, Edit, Type and Done when reading; Finish while listening; Insert, Speak again and Discard in review.
- **No behaviour changes:** the hotkey, reading, speaking over, Undo, paragraph advance and the personal dictionary work as in 3.2.0. The browser checks in docs/ACCEPTANCE-CHROME-EDGE.md still need to be run.

## New in 3.2.0
- **Fixed:** words said earlier in a long hold were lost when Chrome restarted speech recognition. They are now kept.
- **New spoken commands:** "new paragraph", "new line", "open quotation marks" and "close quotation marks".
- **Literal words are protected:** "a long period of time", "the colon cancer study" and "a new line of products" keep their words.
- **Spacing:** words inserted into a text box after a word get a space in between.
- **Language choice:** the recogniser uses the language you chose, or the browser language, or US English.

Known limits in 3.2.0 are listed in docs/AUDIT.md and docs/TEST-RESULTS.md. Self-correction ("scratch that") is not built yet.

## New in 3.1.0
- **Undo:** after an insert, the Undo button in the panel puts your original text back. In text boxes it is exact. In rich-text editors the original is copied to the clipboard, because those editors cannot be restored safely.
- **Next paragraph:** after Insert, the next paragraph is read aloud. Turn this off in the popup (Writing).
- **Original and your version:** the review box has an Original section to compare with.
- **Personal dictionary:** names and terms you list in the popup. They only suggest spellings in the review box. Nothing is changed for you.
- **Spoken punctuation:** can be turned off in the popup.

## Things to know
- The plain ~ key is the hotkey, so it does not type. Shift + ~ still types a tilde.
- The hotkey works while a browser tab has focus. A key that works in every app needs a desktop app (planned later).
- Speech recognition uses Chrome's service and needs internet. The audio is sent to Google to recognise.
- Google Docs hides its text unless screen reader support is on (Tools, Accessibility). Inserting into Docs copies the words to the clipboard for you to paste.
- Ad removal is a best guess. Some ads will still be read.
- Voices come from Windows and the browser. "Natural" Microsoft voices in Edge sound most human.

## Files
- `manifest.json`: extension definition (Manifest V3)
- `background.js`: defaults and message relay between frames
- `lib.js`: text helpers (sentences, transcript clean-up, voice choice, ad patterns)
- `content.js`: panel, hotkey, reading, speaking over, inserting
- `popup.html`, `popup.css`, `popup.js`: toolbar settings
- `icons/`: toolbar and store icons
- `tests/lib.test.js`: unit tests for lib.js (`node tests/lib.test.js`), 28 tests
- `tests/test-phrases.md`: recognition test phrases, including Kenyan English and Swahili
- `docs/AUDIT.md`: audit against the original product
- `docs/ACCEPTANCE-CHROME-EDGE.md`: manual checklist for Chrome and Edge
- `docs/TEST-RESULTS.md`: what ran, what did not, and what is still to do
