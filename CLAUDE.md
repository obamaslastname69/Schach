# Partie-Analyse – Hinweise für Claude Code

Schach-App von Jonathan (Chess.com: `jonathan_carlsen1`). Er analysiert damit seine eigenen Partien:
erst selbst denken und jeden Zug kommentieren, dann Stockfish fragen, am Ende Lektionen festhalten.
Live: https://obamaslastname69.github.io/Schach/ (GitHub Pages, Branch `main`, Ordner `/`).

Antworte Jonathan auf Deutsch, locker und knapp. Die ganze Oberfläche ist Deutsch und duzt.

## Oberste Regel: Alles wird gespeichert
Jonathan will, dass **nichts verloren geht**. Jede neue Funktion legt ihre Daten im Partie-Objekt
(`games[id]`) oder in den Einstellungen (`P`) ab, damit sie lokal gespeichert und über Google Drive
abgeglichen werden. Flüchtige Zustände (`S`) nur für Dinge, die man jederzeit neu berechnen kann.

## Aufbau
Kein Build-Schritt, kein Framework. GitHub Pages liefert die Dateien direkt aus.

| Datei | Inhalt |
|---|---|
| `index.html` | Markup, eingebettete Figuren-SVGs (Satz „Maestro“, `p-wk` … `p-bp`, Lizenz in `LIZENZEN.md`), Leitfaden-Template |
| `app.css` | Alle Styles. Farben nur über die Tokens in `:root` (`light-dark()`), Dark Mode über `html[data-th]` |
| `app.js` | Die ganze App in einem Block `{ … }` (klassisches Script, kein Modul) |
| `kern.js` | Gemeinsamer Kern ohne Oberfläche und Zustand: Notation, Bewertung (`classify`, `wp`), Abtausch, `Eng`, Brett zeichnen, `zugCode()`/`zugLesen()`. Wird vor `coach.js` geladen, auch von der Coach-Seite benutzt |
| `claude-coach/` | Der Schach-Coach, eine eigene Seite in Claude (siehe unten). Gehört nicht zur App auf GitHub Pages |
| `coach.js` | `Coach` – reine Logik ohne Oberfläche: Taktikmotive, Erklärsätze, Muster über viele Partien, Rätsel, Wochenplan. Wird vor `app.js` geladen |
| `config.js` | `window.SCHACH_CLIENT_ID` – Google-OAuth-Client, derselbe wie beim Planer; `window.SCHACH_COACH` – Adresse der Coach-Seite (leer = Rückfall auf `claudeAsk()`) |
| `eroeffnungen.js` | `window.THEORIE` – Stellungen für die Stufe „Theorie“. Erzeugt mit `tests/theorie-bauen.html` (dort stehen die Zugfolgen), nicht von Hand ändern |
| `vendor/chess.js` | chess.js 0.10.3 (globale `Chess`) |
| `vendor/stockfish/` | Stockfish 19 Lite (WASM, ein Thread) + asm.js-Notlösung |
| `sw.js` | Offline-Cache. **Bei jeder Änderung an App-Dateien `VERSION` hochzählen.** |
| `manifest.webmanifest`, `icon*` | Installierbar als App |

### Wichtige Teile in `app.js`
- **Zustand:** `S` (aktuelle Partie, Stellung `S.i`, Variante `S.v = {base, moves, k}`, Engine `S.eng`),
  `games` (alle Partien), `P` (Einstellungen), `dirty` (ungespeicherte Partien).
- **Speichern:** `IDB` (IndexedDB `schach`, Stores `games` und `kv`), `Store`, `markDirty(g)` →
  `saveGame(g)` (setzt `g.updated`), `quietSave(g)` (speichert ohne `updated` zu ändern – für
  abgeleitete Daten wie letzte Stellung und Engine-Zeilen), `savePrefs()` (setzt `P.pu`).
- **Google Drive:** `Sync` – Datei `schach-daten.json` im versteckten `appDataFolder`.
  Abgleich je Partie nach `updated` (neuer gewinnt), gelöschte Partien als Grabsteine in `tomb`,
  Einstellungen nach `P.pu`. `mergeRemote()` / `applyMerge()`. Der Planer nutzt im selben
  `appDataFolder` die Datei `planer-daten.json` – **die niemals anfassen.**
  Ein Google-Zugang gilt 1 Stunde; danach zeigt der Drive-Knopf „Drive verbinden“ und ein Tipp genügt.
- **Engine:** `Eng` (Web Worker, UCI). `runLive()` für die Live-Analyse (MultiPV 3),
  `runFull()` für die ganze Partie, danach Nachprüfung der kritischen Züge mit mehr Tiefe.
  Genauigkeit wie Lichess über Gewinnchance (`accuracy`).
- **Zugbewertung:** Stufen wie bei Chess.com in `KL` (Namen, Farbe, Erklärung), eigene Symbole in `MARK`/`KI`.
  `classify()` misst nur den Verlust an Gewinnchance (Grenzen 2/5/10/20 Prozentpunkte), `rate()` macht daraus
  Theorie, einziger Zug, brillant (Figurenopfer), großartig (zweitbester Zug ≥ 10 Punkte schlechter) und verpasst.
  `klass(k)` = Stufe des k-ten Partiezugs, `varRate(j)` = Stufe in der offenen Variante, `curMove()` = gezeigter Zug.
  Für Varianten und nicht analysierte Partien kommen die Bewertungen aus `EV` (nur im Arbeitsspeicher); fehlende
  Stellungen rechnen `runLive()` (kurz, vorab) und `fillRate()` (gründlicher, im Leerlauf) nach.
  In Schritt 1 bleibt alles verborgen (`engineVisible()`).
- **Erklärungen:** `explain()`/`renderWhy()` (Option `why`) sagen, was nach einem Fehler passiert, `askThreat()` = „Was droht?“
  (Stellung mit vertauschtem Zugrecht). Ein Motiv steht nur da, wenn die Engine-Variante Materialgewinn oder Matt
  bestätigt – **nie eine Begründung erfinden**, sonst nur die stärkste Antwort nennen.
- **Training** (Ansicht `tr`, Zustand `TR`): `renderTraining()` → `renderBatch()`, `renderReport()`, `renderPz()`.
  `runBatch()` analysiert alle offenen Partien nacheinander (`runFull(depth, g0)`), jede wird sofort gespeichert,
  Verlassen der Ansicht bricht ab. `prepPuzzles()` sucht danach im Hintergrund Rätsel aus eigenen Fehlern.
  Offene Rätsel füllen den ganzen Bildschirm (`pzVoll()`). Prüft ein Rätsel einen Zug, wartet die Partie-Analyse (`evalPos()`).
  Unter 50 Partien immer als „erste Anzeichen“ kennzeichnen. Vorbild: GrandMind Lite und Chess Explainer (MIT).
- **Pfeile und Kreise** (Rechtsklick, am Handy der Stift): `curDraw()`/`setDraw()` in der Partie (gespeichert), `pzForm()`/`pzSetForm()` im Rätsel
  (nur solange es offen ist). Gemeinsam: `pen`, `mitForm()`, `formenSvg()`. Linksklick auf ein leeres Feld löscht alle, wie auf Chess.com
  (`pfeileWeg()`, `pzPfeileWeg()`); nur der Vorschlag der Engine bleibt.
- **Richtig ist im Rätsel nur der beste Zug** (Wunsch des Nutzers), dazu höchstens ein sofortiges Matt. Darum nimmt `Coach.puzzle()` nur Stellungen, in denen
  der zweitbeste Zug mindestens 6 Prozentpunkte schlechter ist, geprüft in Tiefe 18 und gleich wie in der Partie-Analyse (`pzGilt()`).
- **Weiterspielen im Rätsel** (`q.sp`, `spAct()`/`spWeiter()`): ab der gezeigten Stellung gegen den Bot (`BOT`, drei Stärken) oder für beide Seiten,
  Wahl in `P.wsp`. `botZug()` würfelt unter den besten Zügen von `multi()`; nie `Skill Level`/`UCI_Elo` setzen, das würde die Analyse verfälschen.
  Die Sonne folgt dabei der Gewinnchance. Der Rätselstand bleibt unberührt.
- **Coach fragen:** `askMove()`/`coachOpen()` öffnen die Coach-Seite mit dem Zug als `zugCode()` hinter dem `#` (nur Züge, Farbe,
  Wertungszahl) und legen denselben Code in die Zwischenablage, falls Claude den Teil nach dem `#` nicht durchreicht.
- **Claude fragen** (ganze Partie, Training): `claudeAsk()` öffnet `claude.ai/new?q=…` mit fertiger Frage und kopiert sie. Es gehen nur Züge,
  Bewertungen, Wertungszahl und die eigene Notiz mit, keine Spielernamen (Ausnahme: eigener Chess.com-Name im Training).
- **Import:** `loadOnline()` holt Monatsarchive direkt von Chess.com (JSON, inkl. Chess.com-Genauigkeit)
  oder Lichess (PGN). Danach `handleText()` → Auswahl-Dialog (`PK`) → `pgnToGame()`.
  Datei-Import `handleFile()` (PGN oder Chess.com-JSON), Backup `bkSave`/`bkLoad`.
- **Oberfläche:** `renderLib()`/`gameRow()` (Partienliste), `update()` → `renderBoard()`,
  `renderEngine()`, `renderEvalBar()`, `renderMoves()`; Optionen über `O()`/`on(k)`.

### Der Schach-Coach (`claude-coach/`)
Ein Claude-Artifact (Slug `b8f6eb04-74a4-4cf2-8f5a-8e2c970462c6`, privat), weil nur dort Claude ohne API-Schlüssel antwortet;
der Verbrauch läuft über Jonathans Claude-Abo. `seite.js` sammelt mit Stockfish im Browser die Fakten (`fakten()`), schickt sie mit
`sample` an Claude und zeigt die Antwort. Züge schreibt Claude als `[[vor|…]]`, `[[nach|…]]` oder `[[droht|…]]`; die Seite spielt jede
Folge nach (`pruefe()`), macht sie anklickbar und lässt Claude unmögliche einmal korrigieren. Mit `stellung_pruefen` kann Claude
selbst Stockfish fragen. Erklärungen liegen in der Artifact-Datenbank (`zuege/<id>`, nur Eigentümer), die letzten Merksätze gehen in
den nächsten Prompt. Ohne Stockfish gibt es keine Erklärung.
**Ändern:** `sh claude-coach/bauen.sh ZIEL` stellt alle Dateien zusammen, dann den Ordner als neue Version desselben Artifacts
veröffentlichen (Capabilities: `sample`, `db` mit Regel `zuege` owner/owner, `ui` claims `all`). Ändert sich `kern.js`, `coach.js`
oder `app.css`, die Seite ebenfalls neu veröffentlichen.

### Datenmodell einer Partie
```
id, created, updated, manual, start (FEN oder null), me ('w'|'b'|'')
headers { Event, Site, Date, White, Black, Result, WhiteElo, BlackElo, TimeControl, ECO, Opening,
          Termination, Link, StartTime, EndTime, UTCTime }
sans [SAN…], clk [Sekunden je Halbzug]
notes { ply: { th (Gedanke), an (Analyse), tags [], sym ('!','?'…), crit (Wendepunkt) } }
phase 1|2|3, fz { op, mg, eg, why, les [3], task } (Fazit)
ana { e [Bewertung je Stellung], d, v, s, at } (Engine-Analyse der ganzen Partie; e[i] = { cp|m, b, p, s },
                                              e[i].s = zweitbester Zug, ana.s = Suche nach starken Zügen erledigt)
pz { ply: { t, a [bester Zug], v, p, w, r } }  (Rätsel aus eigenen Fehlern: t = mate|win|def|x (ungeeignet),
                                              r = Wiederholung { b, n, ok, t, due }; bei geänderten Zügen löschen)
cc { w, b }                                   (Genauigkeit laut Chess.com)
draw { ply: ['Ge2e4','Rd4'] }                 (Pfeile/Kreise, Lichess-Format)
vdraw { fen: [...] }                          (Pfeile in Varianten)
vars { ply: ['e2e4 e7e5', …] }                (ausprobierte Varianten ab dieser Stellung, UCI)
el { ply: { d, l: [{ e, pv }] } }             (gespeicherte Engine-Zeilen)
ply                                           (zuletzt angesehene Stellung)
```
Einstellungen `P`: `P.plan { s, d [7 Haken], t [7 Einträge] }` (Wochenplan), `P.tcf` (Bedenkzeit-Filter für Liste, Muster,
Training und Import; fehlt er, gilt `rapid`, denn Jonathan will nur Schnellschach; `''` = alle).

## Regeln für Änderungen
- **Design (Impeccable-Regeln):** Textkontrast mindestens 4,5:1 in hell und dunkel, keine
  Emoji/Unicode-Zeichen als Icons (eigene SVGs), keine einseitigen Farbbalken, keine
  Kennzahl-Kacheln, Bewegung nur bei den Figuren (lebendig wie auf großen Schachseiten, überall über `setzeBrett`/`Hand` in `kern.js`) und bei der Sonne, „weniger Bewegung“ respektieren.
  Neue Farben als Token in `:root`, nicht hart im Code.
- **Sonnen-Look (vom Nutzer ausgesucht):** eine auffällige Idee – die Sonne –, sonst Ruhe. Figuren: der fertige Satz
  „Maestro“ (vom Nutzer aus sechs Sätzen gewählt; eigene Zeichnungen überzeugten ihn nicht, also nicht selbst nachzeichnen).
  Ohne Weichzeichner einbetten, sonst ruckelt die Bewegung. Größe wie im Original, gut 80 % der Feldhöhe.
  Farben passend zum Brett über `--fw1` … `--fsl` in `:root` (Tag Elfenbein/Dunkelbraun, Nacht Helllila/Dunkelviolett); ändert sich das Brett, die Figuren mit anpassen. Schrift Outfit. `sonne()` in `app.js`
  setzt `--w` (deine Gewinnchance, hebt die Sonne) und `html[data-z]` (`tag`/`nacht`, schaltet über `color-scheme` alle Farben);
  `satz()` schreibt den Satz darunter. In Schritt 1 und bei ausgeschalteter Bewertung bleibt sie neutral und verrät nichts.
  In Listen steht sie still am Horizont, im Rätsel geht sie beim Lösen auf.
- **Chess.com:** Keine Brettfarben, Figuren, Sounds oder Bewertungssymbole von Chess.com übernehmen.
  API-Anfragen nacheinander, nicht parallel.
- **Geheimnisse:** Nichts Geheimes in dieses öffentliche Repo. Die Client-ID ist öffentlich und okay.
- Keine Abhängigkeiten von CDNs außer Google Fonts und der Google-Anmeldung (`accounts.google.com/gsi/client`).

## Testen
```
python3 -m http.server 8790        # im Repo-Ordner
python3 tests/e2e.py               # Playwright; Google Drive und Chess.com werden darin nachgestellt
```
Vor jedem Push: Test laufen lassen, in der Konsole keine Fehler, `sw.js`-VERSION erhöht.

## Offene Punkte (Jonathans Wünsche)
1. **Dauerhafte Google-Anmeldung** wie im Planer (Cloudflare-Worker tauscht den Erneuerungsschlüssel,
   siehe Planer-Repo `push-worker/`). Bis dahin läuft der Zugang nach 1 Stunde ab.
2. **Schnellsuche mit Cmd+K / Strg+K** über alle Partien (Gegner, Eröffnung, Datum) und Befehle.
3. **Meldungen** stapeln sich, bleiben beim Drüberfahren stehen und verdecken nie die Zug-Buttons.
4. **Handy:** Kommentar als Bottom-Sheet über dem Brett, damit man beim Schreiben die Stellung sieht.
5. **PGN-Export mit Varianten** (`vars` als Klammer-Varianten ausgeben).
6. **Claude direkt in der App** (statt auf der eigenen Coach-Seite): ginge über den Cloudflare-Worker mit
   eigenem API-Schlüssel – der Schlüssel darf nie in dieses Repo.
7. Wenn die Drive-Datei groß wird (viele Partien mit Analyse): auf mehrere Dateien aufteilen.
8. `app.js` bei Gelegenheit in ES-Module aufteilen (Speicher, Engine, Import, Brett, Oberfläche).
