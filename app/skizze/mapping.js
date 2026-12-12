// Zuordnung alt -> neu. Einzige Quelle für die Karte in der Skizze und für docs/skizze-sitemap.md.
export const AREAS = [
  { id: 'heute', name: 'Heute', frage: 'Bin ich auf Kurs, und was ist der eine nächste Schritt?', href: '#heute' },
  { id: 'depot', name: 'Mein Depot', frage: 'Was besitze ich, und wie halte ich es im Gleichgewicht?', href: '#depot' },
  { id: 'ideen', name: 'Ideen', frage: 'Was könnte ich kaufen, und was spricht dagegen?', href: '#ideen' },
  { id: 'verstehen', name: 'Verstehen', frage: 'Warum sagt mir die App das, und was bedeutet es?', href: '#verstehen' },
];

// [alt, neu, wie]
export const MAPPING = [
  ['Start: Ampeln, «Was soll ich jetzt tun?»', 'Heute', 'Eine Ampel, eine Zahl, ein nächster Schritt. Weitere offene Punkte stehen klein darunter und verschwinden, sobald sie erledigt sind.'],
  ['Start: Warnungen, Alerts, Thesen-Wächter', 'Heute', 'Nur Hinweise, bei denen du etwas tun kannst (gehaltene Titel, fällige Termine). Alles andere nur unter Verstehen.'],
  ['Start: Teaser Ideen, Entdecken, Genius', 'Ideen / Verstehen', 'Keine Werbekarten mehr auf Heute. Die Ideen haben ihren eigenen Bereich.'],
  ['Aufbauplan: Tranchen, Checkliste', 'Mein Depot › Aufbau, Ablauf «Monat abschliessen»', 'Die Tranche des Monats als Ablauf in drei Schritten; der ganze Plan bleibt unter Aufbau.'],
  ['Portfolio: Positionen, CSV-Import, Wechselkurse, Liquidität', 'Mein Depot › Positionen', 'Karten statt Tabelle; Tabelle, CSV und Kurse unter «Details» bzw. Fachansicht.'],
  ['Rebalancing: Einzahlung, ordentlich, Checkliste für Saxo', 'Mein Depot › Gleichgewicht, Ablauf «Monat abschliessen»', 'Eine Aussage («nichts nötig» oder «das tun»), Rechenweg und Wasserfall hinter «Details».'],
  ['Themen & Ideen: Themen, Steckbriefe, Idee des Monats, Beobachtungsliste (Stern)', 'Ideen', 'Themen-Kacheln, Idee des Monats oben, Stern wird zur Merkliste.'],
  ['Entdecken: Top 10, Tabelle, Score-Zerlegung, Top 3, 3 über-/unterbewertet', 'Ideen › Thema und Ideen › Entdecken', 'Standard ist die Top 3 mit Begründung; Alle 10, Tabelle und Score-Balken hinter «Details». Über-/unterbewertet gesamt unter Ideen › Entdecken.'],
  ['Rüstungs-Hinweis (BWXT, Teledyne, Japan Steel Works)', 'Ideen und Ablauf «Kauf erfassen»', 'Bleibt sichtbar, an der Karte und vor dem Kauf als Bestätigung.'],
  ['Kaufen erfassen, Advocatus Diaboli, Pre-Mortem, Durchblick-Prüfung', 'Ablauf «Kauf erfassen» (4 Schritte)', 'Gegenargumente und Look-through erscheinen von selbst in Schritt 2; Pre-Mortem ist Schritt 4.'],
  ['Lage: Lagebild, Markttendenz, Geopolitik', 'Verstehen › Lage', 'Leitsatz und drei Punkte; Quellen und Tilt-Tabelle hinter «Details».'],
  ['Fundament-Genius: Fragebogen, Mix, Szenarien, Kostenrechner, Als Basisplan übernehmen', 'Ablauf «Mix neu rechnen» (3 Schritte)', 'Fragebogen bleibt ein Ablauf; Annahmen, Kosten und Szenarien in der Fachansicht.'],
  ['Analyse › Übersicht', 'Heute und Verstehen', 'Die Übersicht ist überflüssig, weil Heute sie ersetzt.'],
  ['Analyse › Ziel (Monte-Carlo)', 'Verstehen › Ziel', '«In x von 10 Szenarien erreichst du dein Ziel»; Fächer und Schieberegler hinter «Details».'],
  ['Analyse › Blick (Durchblick, Look-through, Überlappung)', 'Verstehen › Was steckt drin, und im Kauf-Ablauf', 'Regionen und grösste Titel in Klartext; Überlappung in der Fachansicht.'],
  ['Analyse › Performance, Scoreboard abgelehnter Ideen', 'Verstehen › Rückblick', 'Wie ist es gelaufen, und was hat ein Nein gekostet.'],
  ['Analyse › Risiko: Stress, VaR/CVaR, Taiwan', 'Verstehen › Risiko', '«In einem schlechten Jahr wären etwa CHF … weg»; Fachbegriffe per Tipp, Taiwan-Annahmen in der Fachansicht.'],
  ['Analyse › Kosten & Steuer-Ampel (KS 36)', 'Verstehen › Kosten & Steuern', 'Ampel und ein Satz; die fünf Kriterien hinter «Details».'],
  ['Analyse › Journal, Verhaltens-Spiegel, Reviews', 'Verstehen › Journal', 'Liste der Entscheide; Reviews erscheinen auf Heute, wenn sie fällig sind.'],
  ['Analyse › Bericht: Monatsbrief, Druck, CSV', 'Verstehen › Monatsbrief', 'Drei Dinge für den Monat; Druck und CSV hinter «Details».'],
  ['Einstellungen: Ziele, Limiten, ETF-Vorschläge, JSON-Import, Dropbox, Sicherung, Darstellung', 'Zahnrad oben rechts (kein Bereich)', 'Bleibt unverändert, ist aber nicht mehr Teil der Navigation. Dazu kommt der Schalter «Fachansicht».'],
];
