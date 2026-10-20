# Prompts Google Stitch — écrans de l'étape 8

Mode d'emploi :

1. Dans Stitch, créer **un projet par plateforme** (Back-office web, Mobile, Site public).
2. Coller d'abord le **PROMPT MAÎTRE** (partie 1) dans chaque projet, une seule fois.
3. Coller ensuite les **lots d'écrans** de la plateforme, un lot à la fois (parties 3 à 6). Ne pas tout coller d'un coup.
4. Exporter vers Figma. **Nommer chaque cadre Figma exactement avec son identifiant** (`A1`, `B3`, `C5`…) et sa variante d'état (`A1 / vide`, `A1 / erreur`). Ces identifiants sont ceux de la liste « Tous les écrans à faire » : c'est ce qui me permet de relier chaque maquette à son code sans confusion.
5. Me renvoyer le lien Figma lot par lot, avec la liste des identifiants contenus.

---

## 1. PROMPT MAÎTRE (à coller en premier, dans chaque projet)

```
You are designing screens for "Covoiturage Bénin", a ride-sharing (cost-sharing) platform in Benin, West Africa (Cotonou, Porto-Novo, Parakou, Abomey-Calavi…). It is NOT a taxi service: a driver publishes a trip he is already making, passengers share the cost. Never use the words "taxi", "course", "chauffeur à la demande". Use: "trajet", "place disponible", "point de rendez-vous", "conducteur", "passager", "participation aux frais".

ALL UI TEXT MUST BE IN FRENCH (Benin). Currency: FCFA (XOF), no decimals, thousands separated by a thin space, e.g. "2 500 FCFA". Dates: "lun. 12 mai · 07:30". Phone: "+229 01 97 00 00 00".

STRICT DESIGN SYSTEM — do not invent anything outside it.

Mode: LIGHT ONLY. No dark mode. Reference: Omarchy / Flexoki Light.

Colors (use these exact hex values, nothing else):
- Page background #FFFCF0 · subtle section/secondary button #F2EFE4 · input background #FFFFFF · disabled/muted surface #E5E2D8 · exceptional dark band #100F0F
- Text #100F0F · secondary text #403E3C · muted text #575653 · disabled text #878580
- Borders #D6D3C8 (default), #A8A59B (dense tables), #878580 (input borders)
- Action / links / active selection / focus: #205EA6 (hover #17477F, pressed #12365F, soft tint #E4EFFB), text on it #FFFFFF
- Rare editorial detail only: #BC5215 (NEVER a status)
- Status (dark text on light tint, always WITH a text label, never color alone):
  success #48631F on #E8EEDC · warning #805B00 on #FFF0C2 · danger #A22E27 on #FCE7E3 · info #205EA6 on #E4EFFB · neutral #403E3C on #F2EFE4
- Blue is the color of ACTION, not a decorative fill. Primary button = blue fill. One primary action per screen.

Typography:
- Headings: Geist. Body, UI and data (prices, times, seats, IDs): JetBrains Mono. Long legal reading text: Geist.
- Mobile scale: screen title 28/34, section title 22/28, component title 18/24, body 16/24, label 13, caption 12. Web: h1 40–64, h2 38, h3 30, h4 24, body 16, body-sm 14.
- No uppercase headings. Tabular numerals.

Layout & shape:
- 4 px spacing grid (4, 8, 12, 16, 20, 24, 32, 40, 48, 64). Mobile margin 16, one-column forms. Web container 1280, back-office denser.
- Corner radius: 0 for cards and tables, 4 for inputs and buttons, 8 maximum (bottom sheets, modals), full pill only for small badges/filters.
- 1 px borders to separate surfaces. NO shadows except on popovers, modals, bottom sheets.
- Touch targets: 48 dp minimum on mobile, 44 px on web. Buttons 44/48 high, inputs 48 high with visible label ABOVE the field.

FORBIDDEN: gradients, glassmorphism/blur, glow, thick or decorative shadows, 3D illustrations, mixing emojis with icons, rounded-everything "bubbly" style, dark mode, stock photos of taxis. Use one consistent outline icon set (e.g. Lucide). Photos/examples must feel local (Cotonou, Porto-Novo, zémidjan-free, minibus and private cars).

Components to reuse consistently (same names in every screen): Button (primary, secondary, outline, quiet, danger, icon), Input (label above, helper, precise error below in danger color), StatusBadge (verified, pending, expired, cancelled, confirmed, full, blocked, reported + label), RideCard, RouteSummary (departure = blue dot, arrival = black dot), DriverTrustSummary (verification + rating), VehicleSummary, SeatAvailability, MeetingPoint, FareBreakdown, InlineAlert, Dialog, BottomSheet, Toast, SegmentedControl, Skeleton, Avatar (initials fallback). Back-office adds: MetricTile, DataTable, VerificationQueue, ModerationPanel, AuditLog.

EVERY screen must come with these states as separate frames when relevant: normal, loading (skeleton), empty ("aucun résultat" with a next action), network error with a retry button, permission denied, and — for any destructive action — a confirmation dialog.

Accessibility: AA contrast, visible 3 px blue focus ring, every control has a visible label, state never conveyed by color alone.

Keep names stable: name each frame "<ID> – <Screen name> / <state>" (example: "B3 – Déposer une pièce / erreur"). I will send you the screens by batches with their IDs; never renumber.
```

---

## 2. Format à suivre pour chaque lot

Chaque lot ci-dessous suit ce modèle : identifiant, rôle, contenu exact, actions, états. Si Stitch dérive du design system, répondre : « Reprends strictement le prompt maître, aucune couleur ou composant nouveau. »

---

## 3. Lots Back-office web (projet « Back-office »)

Préambule à coller avant le lot : `Platform: desktop web back-office, 1440 wide, left sidebar navigation, dense tables, same colors and fonts as the master prompt. Destructive actions are visually separated and always confirmed.`

### Lot A-1 · Pays, villes, corridors (rôle Super-admin)
```
A1 – Pays (liste): table of countries: Nom, Code, Devise (XOF), Fuseau, Statut (badge Ouvert/Fermé), Nb de villes, Nb de corridors. Top-right primary button "Ajouter un pays". Row click opens the edit screen.
A2 – Pays: créer / modifier: form with Nom, Code ISO, Devise (select, only currencies without decimals), Fuseau horaire (searchable select), switch "Pays ouvert". Buttons "Enregistrer" (primary) and "Annuler". Danger zone at the bottom: "Fermer ce pays" with a confirmation dialog explaining the impact on published trips.
A3 – Villes (par pays): country selector at top, list of cities with Statut switch, "Ajouter une ville" inline row.
A4 – Corridors (liste): table: Ville de départ → Ville d'arrivée, Pays, Plafond de prix (FCFA), Statut Ouvert/Fermé. Filter by country and status.
A5 – Corridor: créer / modifier: two city selects (départ, arrivée), field "Plafond de prix (FCFA)" with helper "Laisser vide = pas de plafond sur cet axe", switch "Corridor ouvert". An InlineAlert warning if départ = arrivée.
A6 – Réglages par pays: tabs by section. Fields: "Plafond de prix activé" switch, "Prix maximum au km (FCFA)", "Corridors obligatoires" switch, "Rayon de correspondance du corridor (km)", limits. Right column "Valeurs en vigueur" read-only. Each change asks for "Motif" (required) in a confirmation dialog.
A7 – Pièces exigées par pays: list of required documents (Carte grise, Assurance, Permis…) with switches "Obligatoire", current policy version badge "Version 3". Warning InlineAlert (warning color): "Ajouter une pièce obligatoire bloque immédiatement les conducteurs concernés." plus a live counter "42 conducteurs seraient bloqués". Publish button opens a confirmation dialog.
```

### Lot A-2 · Finance (rôle Finance)
```
A8 – Commission: historique des versions: timeline/table of versions: N° de version, Date d'effet, Auteur, Motif, Mode (Pourcentage/Fixe), Valeur, Payée par (Passager/Conducteur), badge "En vigueur" on the active one, badge "Programmée" on a future one. Versions are read-only (append-only), no edit/delete buttons.
A9 – Annulation: historique des versions: same table, with an expandable row showing the refund tiers (ex: "plus de 24 h avant : 100 %", "entre 24 h et 2 h : 50 %", "moins de 2 h : 0 %").
A19 – Réglages finance (modifier): existing settings form, add two fields "Motif de la modification" (required, min 5 chars) and "Date d'effet" (date-time, not in the past), plus a link "Voir l'historique des versions". Show a preview card "Ce qui change pour les nouvelles réservations — les réservations existantes gardent leurs règles".
A21 – Paiement: détail (modifier): add a block "Règles figées de cette réservation": commission version, cancellation version, currency, booking mode snapshot; each as label/value row with link to the version history.
```

### Lot A-3 · Vérification des conducteurs et véhicules (rôle Vérification)
```
A10 – Revue des pièces d'un véhicule: split view. Left: document viewer (zoom, rotate, download) of Carte grise or Assurance. Right: extracted data, "Date d'expiration" editable field (correct what was read), decision buttons: "Valider" (primary), "Refuser" (danger, requires a motif select + free text), "Demander un complément". Under it a history of decisions with reviewer and date. Previous/next document navigation.
A11 – File des pièces à examiner: VerificationQueue: table sorted by waiting time: Conducteur, Véhicule, Type de pièce, Pays, Reçue il y a (badge warning after 48 h), "Examiner" button. Filters: pays, type, ancienneté.
A12 – Véhicules bloqués: table of drivers whose vehicles are blocked: Conducteur, Véhicule, Raison (Pièce manquante / expirée / refusée) as StatusBadge, Depuis, Action "Voir le dossier". Counter MetricTile on top.
A15 – Conducteurs (liste, modifier): add column "Statut du dossier" with badges: Brouillon (neutral), En examen (info), Approuvé (success), Refusé (danger), Suspendu (danger), Expiré (warning); status filter chips.
A16 – Conducteur (détail, modifier): header with status badge and cause of suspension if any; "Version des règles vérifiée : N" ; sections: Identité, Véhicules (each with its documents and state), Historique. Action buttons "Suspendre" (danger, confirmation) and "Réactiver".
A17 – Véhicule (détail, modifier): add "Pièces" block: Carte grise, Assurance each with statut, date d'expiration (warning if < 30 days), motif de refus, link "Examiner".
```

### Lot A-4 · Modération, support, tableau de bord
```
A13 – Trajets annulés par suspension: table: Date, Conducteur, Trajet (départ → arrivée), Nb de réservations, Remplacement (Trouvé/Remboursé/Échec à reprendre) as StatusBadge, "Voir". Filter by outcome. Failed rows highlighted with danger badge and a "Reprendre" button.
A14 – Bilan d'une suspension: shown as a Dialog/result screen right after suspending: counters "Trajets annulés : 4", "Réservations notifiées : 9", "Remplacements trouvés : 5", "Remboursements : 3", "Échecs à reprendre : 1" with a link to the list A13.
A18 – Utilisateur (détail, modifier): add a block "Bilan des trajets annulés à la suspension" below the suspension info.
A20 – Trajets (liste et détail, modifier): add columns/rows "Mode de réservation" (Immédiate / Sur demande), "Devise", "Corridor", "Distance figée (km)".
A22 – Tableau de bord (modifier): add 3 MetricTiles: "Pièces à examiner", "Conducteurs bloqués", "Pièces expirant sous 30 jours"; each links to its list.
A23 – Menu et permissions (modifier): sidebar with new entries "Pays", "Corridors", "Pièces exigées" under "Configuration" (visible only to Super-admin) and "Pièces à examiner" under "Vérification". Show the sidebar in three role variants.
```

---

## 4. Lots Mobile conducteur (projet « Mobile »)

Préambule : `Platform: native mobile app, 390x844 frame, safe areas respected, bottom tab bar (Accueil, Réservations, Conduire, Profil), 16 margin, one-column forms, 48 dp touch targets. Same colors and fonts as the master prompt.`

### Lot B-1 · Dossier et pièces
```
B1 – Mon dossier: screen title "Mon dossier conducteur". Big StatusBadge of the dossier (Brouillon, En examen, Approuvé, Refusé, Suspendu, Expiré) with one-sentence explanation. Below, checklist titled "Pourquoi je ne peux pas publier" with items (identité vérifiée, véhicule actif, carte grise validée, assurance valide), each with check/cross icon AND text, tappable to fix. Primary button "Compléter mon dossier" when something is missing.
B2 – Mes pièces: grouped by vehicle (VehicleSummary header). Each document row: Carte grise / Assurance, StatusBadge (En attente, Validée, Refusée, Expire bientôt, Expirée), expiry date. Tap opens details. Empty state: "Aucune pièce déposée" with a "Déposer une pièce" button.
B3 – Déposer une pièce: choose document type, take photo or pick from gallery (two outline buttons), image preview with "Reprendre", date field "Date d'expiration" with date picker, helper "Visible sur le document". Primary "Envoyer pour vérification". States: uploading (progress), upload error with retry, camera permission denied.
B4 – Pièce refusée: danger InlineAlert with the reviewer's reason, the rejected photo thumbnail, primary button "Redéposer la pièce", quiet link "Contacter le support".
B10 – Mes véhicules (liste et détail, modifier): each vehicle card gets a StatusBadge: Actif, Pièces manquantes, Pièce expirée, Bloqué; tap shows what to fix.
B11 – Ajouter un véhicule (modifier): stepper 1 Informations · 2 Photos · 3 Pièces (carte grise, assurance with expiry dates) · 4 Récapitulatif.
B12 – Candidature conducteur (modifier): intro screen listing the documents required in the user's country as a checklist before starting.
```

### Lot B-2 · Trajets et blocages
```
B7 – Créer un trajet (modifier): add (a) SegmentedControl "Mode de réservation": "Immédiate" / "Sur demande" with a one-line explanation under each, defaulting to the driver's preference; (b) price field showing the legal maximum as helper ("Maximum autorisé : 3 500 FCFA") and an inline danger error when exceeded: "Ce prix dépasse le plafond autorisé sur cet axe (3 500 FCFA)."; (c) "Corridor" select shown only when the country requires it; (d) amounts in the country's currency.
B8 – Modifier un trajet (modifier): same fields; booking mode locked with the note "Les réservations déjà acceptées gardent leur mode".
B9 – Détail d'un trajet conducteur (modifier): show booking mode badge; for "Sur demande", a list of pending requests, each passenger card with trust summary and two buttons "Accepter" (primary) / "Refuser" (outline), seats left counter.
B5 – Compte suspendu: full-screen blocked state: danger-tinted InlineAlert "Votre compte est suspendu", cause, "Ce qui est arrivé à vos trajets" summary, primary "Contacter le support", secondary "Voir mes trajets annulés".
B6 – Trajets annulés par mon blocage: list of cancelled trips (RideCard with "Annulé" badge), reason line under each, and the consequence ("3 passagers remboursés").
```

---

## 5. Lots Mobile passager (même projet « Mobile »)

```
C1 – Règles d'annulation de ma réservation: screen showing the cancellation tiers frozen at booking time (table of "Si j'annule… / Je récupère…"), highlight the tier that applies NOW with an info badge and the exact amount ("Si j'annule maintenant : 1 250 FCFA remboursés"). Footer note "Ces règles sont celles du jour de votre réservation". Danger button "Annuler ma réservation".
C2 – Trajet annulé (suspension du conducteur): neutral screen, explanation without blaming, then either "Un trajet de remplacement est proposé" (RideCard + primary "Accepter le remplacement") or "Vous êtes remboursé" with amount and refund timing.
C3 – Demande en attente: for "Sur demande" bookings. Status StatusBadge "En attente du conducteur", progress timeline (Demande envoyée → Réponse du conducteur → Paiement), time limit, RideCard, quiet button "Annuler ma demande".
C4 – Choix du pays: list of open countries with flag-less text rows (name + currency), radio selection, primary "Continuer". Reused in Profil.
C5 – Recherche (modifier): add SegmentedControl/filter chip "Confirmation immédiate" / "Sur demande" / "Tous".
C6 – Résultats (modifier): RideCard shows a small badge "Confirmation immédiate" or "Sur demande" and prices in the country's currency.
C7 – Fiche trajet (modifier): add a section "Réservation" explaining the mode, and a collapsed "Règles d'annulation" row that opens C1-like preview BEFORE booking.
C8 – Réservation (modifier): confirmation message differs: "Réservation confirmée" (immediate) vs "Demande envoyée au conducteur" (on request).
C9 – Paiement et reçu (modifier): FareBreakdown with currency, a line "Règles appliquées : commission v2".
C10 – Annulation (modifier): amount refunded according to the frozen version, confirmation dialog.
C11 – Notifications (modifier): new item types with icons+labels: "Trajet annulé (suspension du conducteur)", "Pièce validée", "Pièce refusée", "Véhicule bloqué".
```

---

## 6. Lots Site public (projet « Site public »)

Préambule : `Platform: responsive marketing/product website, 1440 desktop and 390 mobile frames, container 1280, editorial sections spaced 64–128, same colors and fonts.`

```
D1 – Où nous roulons: hero, then country cards with open corridors list ("Cotonou → Porto-Novo"), light desaturated map (land #F7F4EA, water #E4EFFB, roads ivory) with a text equivalent list.
D2 – Règles d'annulation: readable page (Geist reading text) with the public tiers table and "Version N, en vigueur depuis le …".
D3 – Mode de réservation expliqué: two columns "Confirmation immédiate" / "Sur demande", what changes for passenger and driver, small flow diagram.
D4 – Pièces demandées aux conducteurs: per-country accordion list of documents and why they are required.
D5 – Recherche et fiche trajet (modifier): show booking mode badge and price in local currency.
D6 – Devenir conducteur (modifier): add the country-specific required documents checklist.
```

---

## 7. Après l'export Figma — ce que je vous demande

- Un lien Figma par plateforme, avec **les identifiants contenus** (ex. « Mobile : B1–B6, B10–B12 »).
- Les composants réutilisés nommés comme dans le design system (`RideCard`, `StatusBadge`…).
- Aucune couleur hors palette : si Stitch en introduit une, la signaler plutôt que de la corriger à la main.
- J'implémente écran par écran, dans l'ordre des lots, en recopiant la structure Figma mais avec **les jetons du design system** (jamais les valeurs de Figma). En cas d'écart entre la maquette et le design system, le design system gagne et je vous le signale.
