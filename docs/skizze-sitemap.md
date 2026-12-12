# Skizze: Sitemap alt → neu

Stand: 12.12.2026. Vorschau: https://markusbaechler.github.io/anlage-app/skizze/ (nicht in der echten App verlinkt, Beispieldaten). Diese Datei wird aus `app/skizze/mapping.js` erzeugt; dieselbe Tabelle steht in der Skizze unter «Karte».

## Vier Bereiche statt neun

| Bereich | Leitfrage |
|---|---|
| **Heute** | Bin ich auf Kurs, und was ist der eine nächste Schritt? |
| **Mein Depot** | Was besitze ich, und wie halte ich es im Gleichgewicht? |
| **Ideen** | Was könnte ich kaufen, und was spricht dagegen? |
| **Verstehen** | Warum sagt mir die App das, und was bedeutet es? |

Daneben drei geführte Abläufe (kurze Schritte mit Fortschrittsbalken): **Kauf erfassen** (4 Schritte), **Monat abschliessen** (3), **Mix neu rechnen** (3). Einstellungen sind ein Zahnrad, kein Bereich. Die **Fachansicht** (Schalter oben, standardmässig aus) klappt überall alle «Details» auf.

## Wo ist was geblieben?

| Alt | Neu | Wie |
|---|---|---|
| Start: Ampeln, «Was soll ich jetzt tun?» | Heute | Eine Ampel, eine Zahl, ein nächster Schritt. Weitere offene Punkte stehen klein darunter und verschwinden, sobald sie erledigt sind. |
| Start: Warnungen, Alerts, Thesen-Wächter | Heute | Nur Hinweise, bei denen du etwas tun kannst (gehaltene Titel, fällige Termine). Alles andere nur unter Verstehen. |
| Start: Teaser Ideen, Entdecken, Genius | Ideen / Verstehen | Keine Werbekarten mehr auf Heute. Die Ideen haben ihren eigenen Bereich. |
| Aufbauplan: Tranchen, Checkliste | Mein Depot › Aufbau, Ablauf «Monat abschliessen» | Die Tranche des Monats als Ablauf in drei Schritten; der ganze Plan bleibt unter Aufbau. |
| Portfolio: Positionen, CSV-Import, Wechselkurse, Liquidität | Mein Depot › Positionen | Karten statt Tabelle; Tabelle, CSV und Kurse unter «Details» bzw. Fachansicht. |
| Rebalancing: Einzahlung, ordentlich, Checkliste für Saxo | Mein Depot › Gleichgewicht, Ablauf «Monat abschliessen» | Eine Aussage («nichts nötig» oder «das tun»), Rechenweg und Wasserfall hinter «Details». |
| Themen & Ideen: Themen, Steckbriefe, Idee des Monats, Beobachtungsliste (Stern) | Ideen | Themen-Kacheln, Idee des Monats oben, Stern wird zur Merkliste. |
| Entdecken: Top 10, Tabelle, Score-Zerlegung, Top 3, 3 über-/unterbewertet | Ideen › Thema und Ideen › Entdecken | Standard ist die Top 3 mit Begründung; Alle 10, Tabelle und Score-Balken hinter «Details». Über-/unterbewertet gesamt unter Ideen › Entdecken. |
| Rüstungs-Hinweis (BWXT, Teledyne, Japan Steel Works) | Ideen und Ablauf «Kauf erfassen» | Bleibt sichtbar, an der Karte und vor dem Kauf als Bestätigung. |
| Kaufen erfassen, Advocatus Diaboli, Pre-Mortem, Durchblick-Prüfung | Ablauf «Kauf erfassen» (4 Schritte) | Gegenargumente und Look-through erscheinen von selbst in Schritt 2; Pre-Mortem ist Schritt 4. |
| Lage: Lagebild, Markttendenz, Geopolitik | Verstehen › Lage | Leitsatz und drei Punkte; Quellen und Tilt-Tabelle hinter «Details». |
| Fundament-Genius: Fragebogen, Mix, Szenarien, Kostenrechner, Als Basisplan übernehmen | Ablauf «Mix neu rechnen» (3 Schritte) | Fragebogen bleibt ein Ablauf; Annahmen, Kosten und Szenarien in der Fachansicht. |
| Analyse › Übersicht | Heute und Verstehen | Die Übersicht ist überflüssig, weil Heute sie ersetzt. |
| Analyse › Ziel (Monte-Carlo) | Verstehen › Ziel | «In x von 10 Szenarien erreichst du dein Ziel»; Fächer und Schieberegler hinter «Details». |
| Analyse › Blick (Durchblick, Look-through, Überlappung) | Verstehen › Was steckt drin, und im Kauf-Ablauf | Regionen und grösste Titel in Klartext; Überlappung in der Fachansicht. |
| Analyse › Performance, Scoreboard abgelehnter Ideen | Verstehen › Rückblick | Wie ist es gelaufen, und was hat ein Nein gekostet. |
| Analyse › Risiko: Stress, VaR/CVaR, Taiwan | Verstehen › Risiko | «In einem schlechten Jahr wären etwa CHF … weg»; Fachbegriffe per Tipp, Taiwan-Annahmen in der Fachansicht. |
| Analyse › Kosten & Steuer-Ampel (KS 36) | Verstehen › Kosten & Steuern | Ampel und ein Satz; die fünf Kriterien hinter «Details». |
| Analyse › Journal, Verhaltens-Spiegel, Reviews | Verstehen › Journal | Liste der Entscheide; Reviews erscheinen auf Heute, wenn sie fällig sind. |
| Analyse › Bericht: Monatsbrief, Druck, CSV | Verstehen › Monatsbrief | Drei Dinge für den Monat; Druck und CSV hinter «Details». |
| Einstellungen: Ziele, Limiten, ETF-Vorschläge, JSON-Import, Dropbox, Sicherung, Darstellung | Zahnrad oben rechts (kein Bereich) | Bleibt unverändert, ist aber nicht mehr Teil der Navigation. Dazu kommt der Schalter «Fachansicht». |

## Regeln, die überall gelten

- Pro Bildschirm eine Zahl, eine Aussage, ein Knopf; Tabellen, Wasserfall und Score-Zerlegung hinter «Details».
- Grün ✓ nichts zu tun, Gelb ! bald prüfen, Rot ✕ jetzt handeln: immer Farbe, Symbol und Wort.
- Fachbegriffe in Klartext (CVaR → «In einem schlechten Jahr wären etwa CHF … weg»); Tipp auf den Begriff zeigt den Fachnamen.
- Hinweise nur, wenn du etwas tun kannst; Erledigtes verschwindet.
- Persönliche Zahlen bleiben im Browser (localStorage), nie im Repository.

