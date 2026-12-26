# Lizenzen

Die App selbst ist ein privates Projekt. Sie nutzt diese Bausteine anderer:

| Baustein | Wofür | Lizenz | Datei |
|---|---|---|---|
| [Stockfish](https://stockfishchess.org/) über [stockfish.js](https://github.com/nmrugg/stockfish.js) 19.0.2 | Engine | GPL-3.0 | `vendor/stockfish/` (Lizenztext: `vendor/stockfish/Copying.txt`) |
| [chess.js](https://github.com/jhlywa/chess.js) 0.10.3 | Schachregeln, PGN | BSD-2-Clause | `vendor/chess.js` (Lizenztext: `vendor/chess.js.LICENSE`) |
| [Outfit](https://fonts.google.com/specimen/Outfit) | Schrift | SIL Open Font License 1.1 | von Google Fonts geladen |

Die Figuren stammen aus dem Satz „Maestro“ von sadsnake1, veröffentlicht im Projekt
[Lichess](https://github.com/lichess-org/lila/tree/master/public/piece/maestro) unter
[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) (nur nicht-kommerziell, mit Namensnennung,
Weitergabe unter gleichen Bedingungen). Änderungen: Farben an das Brett angepasst, Weichzeichner und ein Glanzfleck am Pferd entfernt, Code gekürzt.
Sie sind eingebettet in `index.html`; das Pferd steckt auch im App-Symbol (`icon.svg`, `icon-*.png`), der Hintergrund dort ist eigen.

Die Stockfish-Dateien liegen unverändert im Repo. Den Quelltext gibt es unter
https://github.com/nmrugg/stockfish.js (Version 19.0.2) und https://github.com/official-stockfish/Stockfish.

Daten von Chess.com und Lichess kommen über deren öffentliche Schnittstellen. Chess.com bittet darum,
keine Brettfarben, Figuren, Sounds oder Zugbewertungs-Symbole von Chess.com zu übernehmen – die App
verwendet eigene.
