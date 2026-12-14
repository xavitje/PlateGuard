# Plan: PlateGuard als volledige kassa

_December 2026. Achtergrond en onderzoek: `kassasysteem-onderzoek.md` in de projectmap. Keuze van
rafi (14 dec): eerst een volledige kassa bouwen; Mollie pas na de KvK, maar er klaar voor zijn._

## Uitgangspunten

- **Geld los van allergie.** Rekeningen, betalingen en het journaal noemen nooit een allergie en
  wijzen nooit naar een gast. Alleen een stoelnummer. Zo kunnen gastgegevens na 24 uur weg, terwijl
  de omzet 7 jaar blijft (art. 52 AWR).
- **Nooit wissen, alleen tegenboeken.** Regels, betalingen en journaal zijn append-only (trigger,
  net als het logboek). Een fout is een nieuwe regel met een min-aantal en een reden.
- **Doorlopend genummerd.** Elk journaalregel krijgt per locatie 1, 2, 3 … zonder gaten (trigger
  met lock). Het bonnummer is het journaalnummer van het moment van betalen.
- **Prijzen inclusief btw** (9, 21 of 0 per artikel). Btw per tarief wordt één keer over het
  totaal berekend, zodat de delen altijd optellen tot het totaal (`packages/domain/src/till.ts`).
- **Mollie later.** Nu: contant en "PIN (losse terminal)", waarbij de ober het bedrag zelf op de
  terminal tikt. Mollie komt erbij als derde betaalwijze: een betaling krijgt dan een status
  (wacht/betaald/mislukt) en een Mollie-id, en de bestaande webhook-ingang zet hem op betaald.
  Daarvoor hoeft de rekening zelf niet te veranderen.

## PR's

1. **Fundament** (PR 78): tabellen `bill`, `bill_line`, `payment`, `till_journal` met
   tenant-isolatie, append-only en nummering; btw-tarief per gerecht in Receptuur; rekenregels
   (totaal, btw per tarief, per stoel, gelijk delen, wisselgeld) met tests.
2. **Rekening per tafel:** elk besteld bord komt op de rekening van het bezoek (prijs en btw van
   dat moment, per stoel); een geannuleerd bord gaat eraf met een correctieregel. Bij een
   gekoppelde kassa blijft het geld in die kassa en maakt PlateGuard geen rekening. De rekening
   staat onder de tafel.
3. **Dranken:** een gerecht kan "drank" zijn (kind `DRINK`): geen recept, niet op de
   allergenenkaart, geen bord en geen allergiecheck. De ober slaat het aan per stoel; een
   verkeerd aangeslagen drankje gaat eraf als negatieve regel met reden. Allergiecheck op dranken
   (`drinksInScope`) en losse barverkoop zonder tafel schuiven naar PR 4.
4. **Afrekenen en barverkoop:** betaalscherm met contant (wisselgeld), PIN (losse terminal), fooi, splitsen
   per stoel, per regel of gelijk; bon met btw per tarief; tafel sluit bij volledig betaald.
   Nieuwe rol "Kassa/bar".
5. **Dagafsluiting (Z-rapport):** omzet per btw-tarief en betaalwijze, correcties, fooien,
   kastelling en kasverschil; daarna is die dag dicht. Export CSV.
6. **Bar en keuken:** artikelen naar bar of keuken routeren; barscherm; gewone productiebonnen
   naast de allergiebon.
7. Daarna: Auditfile Afrekensystemen-export, kassalade en lokaal printen, offline werken,
   omzetrapporten, boekhoudkoppeling, Mollie.
