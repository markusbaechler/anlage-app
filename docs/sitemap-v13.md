# Karte v13: alte Funktion → neuer Ort

Erzeugt aus `app/js/sitemap.js` (dieselbe Liste zeigt die App unter *Verstehen › Wo ist was?* und prüft `tests/smoke.py`). Jede Zeile ist ein funktionierender Bildschirm.

| Alt (bis v12) | Neu (v13) | Link | Wie |
|---|---|---|---|
| Start: Ampeln, «Was soll ich jetzt tun?» | Heute | `#heute` | Eine Ampel, eine Zahl, ein nächster Schritt; weitere Punkte klein unter «Danach». |
| Start: Warnungen, Thesen-Wächter | Heute (nur gehaltene Titel) und Verstehen › Journal | `#heute` | Nur Hinweise, bei denen du etwas tun kannst. Gelbe Hinweise zu nicht gehaltenen Titeln stehen unter Ideen. |
| Aufbauplan: Tranchen, Checkliste, Markteinbruch-Regel | Mein Depot › Aufbau | `#depot/aufbau` | Plan erstellen, Tranchen abhaken; die Tranche des Monats auch im Ablauf «Monat abschliessen». |
| Portfolio: Positionen, CSV-Import, Liquidität, Wechselkurse | Mein Depot › Positionen | `#depot/positionen` | Karten statt Tabelle; Tabelle mit Kurseingabe, Schweiz-Anteil und Währungen hinter «Details». |
| Rebalancing: Einzahlung, ordentlich, Checkliste für Saxo | Mein Depot › Ausgleich | `#depot/ausgleich` | Eine Aussage («nichts nötig» oder «das tun»), Rechenweg hinter «Details». |
| Monatliche Einzahlung verteilen | Ablauf «Monat abschliessen» (3 Schritte) | `#monat/1` | Einzahlung festhalten, verteilen, fertig. Danach verschwindet der Punkt von «Heute». |
| Themen & Ideen: Themen, Steckbriefe, Idee des Monats | Ideen › Themen | `#ideen` | Themen-Kacheln und Steckbriefe; Kauf erfassen direkt am Steckbrief. |
| Beobachtungsliste (Stern) | Ideen › Merkliste | `#ideen/merkliste` | Alle gemerkten Ideen aus Themen und Entdecken an einem Ort. |
| Entdecken: Top 10, Tabelle, Score-Zerlegung, über-/unterbewertet | Ideen › Entdecken | `#ideen/entdecken` | Tab innerhalb von Ideen; Tabelle und Score-Balken hinter «Details». |
| Rüstungs-Hinweis (BWXT, Teledyne, Japan Steel Works) | Ideen und Ablauf «Kauf erfassen» | `#ideen/entdecken/energie` | Bleibt sichtbar; der Kauf-Knopf heisst dort «Trotzdem prüfen» und verlangt eine Bestätigung. |
| Kaufen erfassen, Advocatus Diaboli, Pre-Mortem, Durchblick-Prüfung | Ablauf «Kauf erfassen» (4 Schritte) | `#kauf/1` | Gegenargumente und Durchblick erscheinen von selbst in Schritt 2; Pre-Mortem ist Schritt 4. |
| Idee ablehnen (Scoreboard) | Ideen (Knopf «Ablehnen») und Verstehen › Rückblick | `#verstehen/rueckblick` | Abgelehnte Ideen laufen im Scoreboard weiter. |
| Lage: Lagebild, Markttendenz, Geopolitik | Verstehen › Lage | `#verstehen/lage` | Leitsatz zuerst; Quellen und Tabellen darunter. |
| Fundament-Genius: Fragebogen, Mix, Szenarien, Kostenrechner, Übernehmen | Ablauf «Mix neu rechnen» (3 Schritte) | `#mix/1` | Lage, Vorschlag (mit Szenarien und Kosten), Übernehmen. |
| Analyse › Übersicht | Heute und Verstehen | `#verstehen` | Die Übersicht ist durch Heute und die Verstehen-Kacheln ersetzt. |
| Analyse › Ziel (Monte-Carlo, Schieberegler) | Verstehen › Ziel | `#verstehen/ziel` | «In x von 10 Szenarien»; Fächer und Schieberegler hinter «Details». |
| Analyse › Blick (Look-through, Überlappung) | Verstehen › Was steckt drin | `#verstehen/durchblick` | Regionen in Klartext; Währungen, Sektoren, Konzentration hinter «Details». |
| Analyse › Performance, Scoreboard | Verstehen › Rückblick | `#verstehen/rueckblick` | Wert gegen Einstand in einem Satz; XIRR, Dietz und Scoreboard hinter «Details». |
| Analyse › Risiko: Stress, VaR/CVaR, Taiwan, Korrelationen | Verstehen › Risiko | `#verstehen/risiko` | «In einem schlechten Jahr wären etwa CHF … weg»; Fachbegriffe per Tipp, Szenarien hinter «Details». |
| Analyse › Kosten & Steuer-Ampel (KS 36), Erträge | Verstehen › Kosten & Steuern | `#verstehen/steuern` | Ampel und ein Satz; Kriterien und Eingaben darunter. |
| Analyse › Journal, Verhaltens-Spiegel, Reviews, Taktik | Verstehen › Journal | `#verstehen/journal` | Liste der Entscheide; fällige Reviews erscheinen zusätzlich auf «Heute». |
| Analyse › Bericht: Monatsbrief, Drucken/PDF, CSV | Verstehen › Monatsbrief | `#verstehen/brief` | Drei Dinge für den Monat; Drucken/PDF und drei CSV-Exporte. |
| Einstellungen: Ziele, Limiten, ETF, Darstellung | Zahnrad oben rechts | `#einstellungen` | Kein eigener Bereich mehr. |
| Sicherung exportieren/importieren, Dropbox-Sync | Zahnrad › Daten und Sicherung | `#einstellungen` | Unverändert; neu mit Sicherheitskopie vor der Umstellung auf v13. |
| Fachansicht (Kennzahlen, Rechenweg) | Schalter «Fachansicht» auf jedem Bildschirm | `#depot` | Pro Bildschirm gemerkt, standardmässig aus; klappt alle «Details» auf. |

## Alte Links (Weiterleitung)

| Alt | Neu |
|---|---|
| `#start` | `#heute` |
| `#aufbau` | `#depot/aufbau` |
| `#portfolio` | `#depot/positionen` |
| `#rebalancing` | `#depot/ausgleich` |
| `#themen/…` | `#ideen/…` |
| `#entdecken/…` | `#ideen/entdecken/…` |
| `#lage` | `#verstehen/lage` |
| `#journal` | `#verstehen/journal` |
| `#analyse/blick` | `#verstehen/durchblick` |
| `#analyse/risiko` | `#verstehen/risiko` |
| `#analyse/performance, #analyse/scoreboard` | `#verstehen/rueckblick` |
| `#analyse/kosten` | `#verstehen/steuern` |
| `#analyse/bericht` | `#verstehen/brief` |
| `#analyse/thesen` | `#verstehen/journal` |
| `#genius` | `#mix` |
| `#genius/fragen/N` | `#mix/fragen/N` |
| `#genius/mix` | `#mix/2` |
| `#settings` | `#einstellungen` |

## Neu in v14

| Neu | Link | Inhalt |
|---|---|---|
| Mein Depot › Analyse | `#depot/analyse` | Saxo-Bericht (PDF) nur im Browser lesen; Cash, Bausteine, Regionen, Kosten und Aufbau mit dem Plan vergleichen; Übernahme in Mein Depot mit Vorschau. |
