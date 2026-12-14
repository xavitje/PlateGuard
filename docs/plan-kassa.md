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
   (`drinksInScope`) en losse barverkoop zonder tafel schuiven naar PR 5.
4. **Afrekenen aan tafel:** contant (met wisselgeld), PIN (losse terminal), fooi; in delen
   betalen: gelijk (÷ 2, 3, 4) of wat een stoel had. Volledig betaald: de rekening krijgt een
   bonnummer (het journaalnummer van die betaling) en het bezoek sluit, de tafel is weer vrij.
   Bon op scherm en printbaar. Recht `bill.pay` voor obers en hoger.
5. **Barverkoop en rol Kassa/bar:** scherm Bar: drankjes aantikken en meteen afrekenen (contant of
   pin, fooi, bon). Pas bij betalen wordt iets opgeslagen (rekening "Bar" zonder tafel, regels en
   betaling in één transactie), dus geen open barrekeningen. Nieuwe rol Kassa/bar (`CASHIER`):
   tafels zien en afrekenen en aan de bar verkopen, geen bestellingen of allergieën. Obers mogen
   ook aan de bar verkopen. Nog niet: open barrekeningen (tab), allergiecheck op dranken
   (`drinksInScope`, vraagt recepten voor dranken), apart recht om te corrigeren.
6. **Dagafsluiting (Z-rapport):** scherm Bar › Dagafsluiting. Telt de rekeningen die sinds de
   vorige afsluiting betaald zijn (bonnummer na die afsluiting): omzet en btw per tarief,
   betaalwijzen, fooien, correcties, verwacht contant tegen geteld en het kasverschil. Open
   rekeningen worden genoemd en tellen op de dag dat ze afgerekend zijn. Afsluiten schrijft een
   CLOSE in het journaal en een vaste `till_close` (append-only, met het rapport); printen en
   CSV (puntkomma, komma-decimalen). Recht `till.close` voor manager en Kassa/bar.
7. **Drankjes naar de bar:** wat de ober aan tafel aanslaat, verschijnt op het Bar-scherm onder
   "Van de tafels" (tafel, stoel, drankje) tot de bar op Klaar tikt (`bar_pour`, append-only).
   Een gecorrigeerd of afgerekend drankje verdwijnt vanzelf. Borden gaan al naar het
   keukenscherm. Nog niet: eten dat aan de bar wordt gemaakt, en een productiebon op papier.
8. **Offline werken:** zonder internet verkoopt de bar door. De verkoop blijft op het apparaat
   (`pg.outbox`) met een eigen id (`bill.client_ref`) en gaat mee zodra er verbinding is; de
   server boekt hem één keer. De bon zegt "offline, nummer volgt". Kaart en profiel blijven op
   het apparaat, zodat de app offline opent. Bestellingen naar de keuken en afrekenen aan tafel
   blijven online, zodat geen allergiecheck wordt overgeslagen. Dagafsluiting kan pas als het
   apparaat niets meer te versturen heeft.
9. **Auditfile Afrekensystemen:** de eigenaar downloadt bij Dagafsluiting een XAA 3.2-bestand
   over een periode (`GET till/auditfile`, recht `org.export`): elke betaalde rekening met regels,
   btw en betalingen, en elke dagafsluiting als Z-event. Gecontroleerd tegen het officiële XSD
   (`XAA_XSD=… pnpm test`). Een offline verkoop houdt zijn verkoopmoment (`soldAt`); de boeking
   staat als bookDate. Het btw-nummer vul je bij het downloaden in.
10. **Bonprinter en kassalade:** een Star CloudPRNT-printer kan bij Koppelingen als bonprinter
    aan de kassa worden toegevoegd (capability `print.receipt`; keukenprinters houden
    `print.ticket`, allergiebonnen gaan alleen daarheen). Bij elke contante betaling gaat de lade
    open (`[drawer]`, job DRAWER) en dat staat in het journaal (DRAWER), ook "Lade openen" zonder
    verkoop. Afdrukken op de bon gaat naar de bonprinter, zonder printer naar de browser. De
    Auditfile toont elke opening als event 18003.
11. Omzetrapporten: `GET till/revenue?from&to` (recht dashboard.view, eigenaar en manager), uit
    de bonnen die in die dagen (Amsterdamse tijd) zijn afgerekend. Totaal, btw per tarief,
    betaalwijze, fooien, correcties, per dag (of per maand boven twee maanden) en per product.
    Scherm Admin › Kassa › Omzet met vaste periodes en een CSV.
12. Later: boekhoudkoppeling, Mollie.
