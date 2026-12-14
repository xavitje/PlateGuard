# PlateGuard als add-on voor MplusKASSA

_14 december 2026. Wat er nu in de code zit, hoe een zaak het installeert, hoe je het test
zonder kassa, en wat we bij Mplus moeten navragen. Gebouwd op de openbare pagina's van
developers.mpluskassa.nl (webhooks). De besloten delen (exacte velden, timeouts) zijn pas
leesbaar met een partneraccount; alles wat daarvan afhangt staat hieronder als **aanname**._

## Wat het doet

| Moment in Mplus            | Event                                                          | Wat PlateGuard doet                                                                                                                                                                                                                                   |
| -------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ober opent een tafel       | `startSession`                                                 | Onthoudt het tafelnummer bij de sessie.                                                                                                                                                                                                               |
| Ober slaat een gerecht aan | `addSessionLine` (blokkerend)                                  | Leest stoel en allergie uit de bereidingswijzen ("Stoel 2", "Allergie: noten"), beoordeelt het bord en antwoordt **binnen 2,5 seconden**. Niet veilig of niet te controleren: een pop-up op de kassa. Veilig: een leeg antwoord, de ober merkt niets. |
| Ober kiest in de pop-up    | `addSessionLine` opnieuw, met `dialog.selectedDialogOptionIds` | Legt de keuze vast in het logboek (Beheer > Koppelingen). Geen tweede bord, geen tweede pop-up.                                                                                                                                                       |
| Ober roept een gang af     | `kitchenStartCourse`                                           | De wachtende allergieborden van die gang aan die tafel gaan op "in de keuken".                                                                                                                                                                        |
| Afrekenen of annuleren     | `completeSession`, `cancelSession`                             | Bestelling dicht; borden blijven zoals ze zijn.                                                                                                                                                                                                       |

**De pop-up** heeft als titel bijvoorbeeld _"Allergie! Pasta pesto, stoel 2: niet serveren"_ en
twee keuzes:

1. _Regel verwijderen, ander gerecht kiezen_
2. _Gast is ingelicht, toch doorgeven_

De kassa wordt **nooit** tegengehouden. PlateGuard kan de regel niet zelf verwijderen; het bord
staat in PlateGuard als "niet serveren" en de keuken moet het eerst goedkeuren, zoals nu.

**Fail-safe.** Is PlateGuard te traag (meer dan 2,5 seconden), valt het uit, of komt hetzelfde
bericht twee keer: dan antwoordt PlateGuard `{}` (alles goed) en gaat de ober door. Het bericht
blijft bewaard en wordt bij het volgende bericht van die zaak opnieuw geprobeerd (Mplus stuurt
steeds de hele bestelling mee). Lukt het niet binnen twee minuten, dan toont **het keukenscherm
een rode melding**: _"Kassabericht niet verwerkt: er kan een allergiebord ontbreken. Kijk op de
kassabon en vraag de bediening."_ In Beheer > Koppelingen staat per bericht wat er gebeurde.

**Artikelen koppelen.** Zonder partneraccount kan PlateGuard de artikellijst niet ophalen.
Daarom op twee manieren:

- Een artikel dat één keer is aangeslagen, verschijnt met zijn naam in Beheer > Koppelingen >
  Gerechten koppelen.
- De zaak exporteert de artikelen uit Mplus en plakt ze in Beheer > Koppelingen (per regel
  `artikelnummer;naam`, ook tab of komma mag). Artikelen met precies dezelfde naam als een
  gerecht op de kaart worden meteen gekoppeld; de rest koppelt de zaak met de hand. **Kijk de
  koppelingen altijd na**: een verkeerde koppeling geeft een verkeerde allergiecheck.

## Installatie in de zaak (ongeveer een uur, samen)

Nodig: MplusKASSA **Q-line** (met webhooks), een PlateGuard-account, de kaart in PlateGuard
gepubliceerd.

1. **PlateGuard:** Beheer > Koppelingen > MplusKASSA > _Koppelen_. Ga daarna naar Beheer > Webhooks en
   kopieer de webhook-URL.
2. **Mplus:** Beheer > Instellingen > Webhooks > nieuwe subscription.
   - Endpoint URL: de URL uit stap 1.
   - Subscription ID: bijvoorbeeld `plateguard`.
   - Secret key: een lange willekeurige sleutel in Base64. Plak dezelfde sleutel in PlateGuard
     (Beheer > Webhooks > Secret key).
   - Events: `startSession`, `addSessionLine`, `kitchenStartCourse`, `completeSession`,
     `cancelSession`.
   - `addSessionLine` op **blokkerend**, anders komt de pop-up niet.
3. **Tafels gelijk zetten.** Het tafelnummer in Mplus moet de tafelnaam in PlateGuard zijn
   (tafel 4 in Mplus = tafel "4" in de plattegrond).
4. **Bereidingswijzen in Mplus.** Een groep "Allergie" met de 14 allergenen ("Allergie:
   noten", "Allergie: melk", …) en een groep "Stoel" ("Stoel 1" t/m "Stoel 8"). Koppel beide
   groepen aan alle gerechten. PlateGuard leest de allergie uit de tekst van
   de knop, dus houd "Allergie:" plus de naam van het allergeen aan.
5. **Artikelen koppelen** (zie boven): artikellijst plakken, dan de rest met de hand.
6. **Gangen.** De gangnummers in Mplus moeten die van PlateGuard zijn: 1 voorgerecht, 2
   hoofdgerecht, 3 nagerecht.
7. **Proefbestelling.** Open een tafel, sla een gerecht aan met "Stoel 1" en "Allergie: …" dat
   die allergie bevat. Verwacht: de pop-up op de kassa, het bord op het keukenscherm en een regel
   in Beheer > Koppelingen > Wat binnenkwam.
8. **Afspraak met de keuken:** staat er een allergie op de bon, kijk dan op het
   PlateGuard-scherm of de PlateGuard-bon. Rode melding op het keukenscherm: navragen bij de
   bediening.

## Testen zonder kassa: de simulator

`scripts/mplus-sim.mjs` doet zich voor als MplusKASSA: het ondertekent elk bericht zoals Mplus,
stuurt een hele tafel (openen, gerecht met stoel en allergie, keuze in de pop-up, gang afroepen,
afrekenen) en laat zien wat de kassa zou tonen, met de tijd per antwoord en of de handtekening
van het antwoord klopt.

```sh
pnpm mplus:sim --url https://<host>/hooks/mplus/<koppeling-id> --secret <dezelfde-base64-sleutel> \
  --table 4 --seat 2 --article 1001 --name "Chicken satay" --allergy pinda --course 2
```

Lokaal (met `pnpm dev:api`) is de URL `http://localhost:3000/hooks/mplus/<koppeling-id>`.
Voorbeelduitvoer:

```
→ addSessionLine: HTTP 200 in 69 ms, signed ok
  POP-UP: Allergie! Chicken satay, stoel 2: niet serveren
    [1] Regel verwijderen, ander gerecht kiezen
    [2] Gast is ingelicht, toch doorgeven
```

De simulator volgt de openbare voorbeelden. Zodra er een Tier 1-testaccount is, eerst met een
echte Mplus testen en de simulator gelijktrekken.

## Aannames in de code (navragen of testen)

| #   | Aanname                                                                                                                                                               | Waar in de code                               |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| A1  | Mplus wacht minstens 2,5 seconden op een blokkerend antwoord.                                                                                                         | `REPLY_BUDGET_MS` in `hooks.service.ts`       |
| A2  | Een leeg antwoord `{}` met HTTP 200 betekent "ga door".                                                                                                               | `replyToWebhook` in `mplus.adapter.ts`        |
| A3  | Een pop-up mag bij `addSessionLine`, met `required`, `allowMultipleOptions`, `dialogTitle`, `dialogOptions[].optionId/optionName`.                                    | idem                                          |
| A4  | Na de keuze stuurt Mplus hetzelfde event opnieuw met `dialog.selectedDialogOptionIds`.                                                                                | `parseWebhook`                                |
| A5  | Ons antwoord moet ondertekend zijn met `X-Mplus-Signature` (HMAC-SHA256 over de body, Base64).                                                                        | `replyToWebhook`                              |
| A6  | `addSessionLine` heeft `session.sessionId` en `session.lines[]`; de tafel staat in `session.table.number`, en zo niet, dan in een eerder bericht van dezelfde sessie. | `toCanonicalOrder`, `InboxRepository.tableOf` |
| A7  | Bereidingswijzen komen mee als `lines[].preparationMethods[].text`.                                                                                                   | `toCanonicalOrder`                            |
| A8  | `kitchenStartCourse` heeft `table.number` en `course.courseNumber`, en die nummers zijn 1/2/3 zoals in PlateGuard.                                                    | `parseWebhook`, `ServiceService.callCourse`   |
| A9  | Een artikellijst uit Mplus is te exporteren als `nummer;naam`.                                                                                                        | `article-list.ts`                             |

## Vragen voor Mplus

Voor de aanvraag (Tier 1) en de workshopdag (Tier 2):

1. **Timeout:** hoe lang wacht de kassa op een antwoord bij een blokkerend `addSessionLine`? Wat
   ziet de ober bij een timeout of een fout (`WEBHOOK_TIMED_OUT`): gaat hij door, of moet hij
   wegklikken?
2. **Mag de pop-up voor een allergiewaarschuwing gebruikt worden?** Het is een
   veiligheidsfunctie, geen verkoop.
3. **Kan een antwoord de regel verwijderen** (`lineDeletions`), of alleen informeren? Zo ja:
   mogen we bij keuze 1 de regel zelf verwijderen?
4. **Hoe ziet het niet-kiezen eruit:** ontbreekt `selectedDialogOptionIds`, of is het een lege
   lijst? Wat gebeurt er als de ober annuleert?
5. **Moet ons antwoord ondertekend zijn**, en controleert de kassa die handtekening? Over welke
   bytes precies?
6. **Staat de tafel in `session` bij `addSessionLine`?** Het openbare voorbeeld heeft geen
   `table`. Zo niet: in welk event wel (`startSession`)?
7. **Bereidingswijzen:** onder welke veldnaam komen ze mee in een regel, en komt de tekst van de
   knop mee of alleen een nummer?
8. **Gangen:** staat het gangnummer ook op een regel? Zijn `kitchenStartCourse`,
   `kitchenCompleteCourse` en `kitchenServeCourse` blokkerend of niet, en welke velden hebben ze?
9. **Artikellijst:** kan een zaak de artikelen exporteren (CSV of Excel), of moeten we de
   SOAP-API gebruiken? Welke rechten heeft PlateGuard daarvoor nodig?
10. **`removeSessionLine`:** komt dit event mee als een regel wordt verwijderd? Dan kan PlateGuard
    het bord daar ook weghalen.
11. **Kosten en commissie:** valt PlateGuard onder de "financiële afspraken"? Moet de betaling via
    Mplus?
12. **Vermelding:** wat is er nodig om op de Mplus-site te komen (Tier 2), en is er een
    testkassa voor de demo?
13. **Q-line:** welke versie of licentie heeft een zaak nodig voor webhooks?

## Nog niet gebouwd

- Allergie invoeren via een pop-up (manier A uit het ontwerp): eerst kijken of obers de knoppen
  gebruiken.
- `removeSessionLine` verwerken (bord weghalen): wacht op vraag 10.
- Artikellijst ophalen via de SOAP-API: wacht op het partneraccount.
- Gangnummers vertalen als een zaak andere nummers gebruikt dan 1/2/3.
