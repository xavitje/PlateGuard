# Juridische basis PlateGuard: onderzoek en open punten

_Concept, 7 december 2026. Geschreven als eerste juridische basis, niet als advies van een advocaat of jurist. Laat dit nakijken voordat PlateGuard betalende klanten krijgt._

De teksten staan in `apps/web/src/legal/docs.ts` en op de site onder `/legal/voorwaarden`, `/legal/verwerkersovereenkomst`, `/legal/privacy`, `/legal/cookies` en `/legal/disclaimer`. Bedrijfsgegevens staan op één plek (`COMPANY`) en zijn nu placeholders tussen [HAKEN], geel gemarkeerd op de pagina. Zolang `DRAFT = true` staat er boven elke pagina "Concept".

## Wat er gebouwd is

- Vijf pagina's: algemene voorwaarden, verwerkersovereenkomst (met bijlagen: beschrijving, beveiliging, subverwerkers), privacyverklaring (met een deel voor gasten), cookieverklaring, disclaimer.
- Links in de voettekst van de site, onder het gastmenu en bij aanmelden.
- Aanmelden kan alleen met een vinkje "akkoord met voorwaarden en verwerkersovereenkomst, privacyverklaring gelezen, namens mijn bedrijf". De server accepteert alleen de actuele versie (`TERMS_VERSION`) en bewaart per organisatie welke versie wanneer is geaccepteerd (bewijs van aanvaarding en terhandstelling, art. 6:234 BW).
- Restaurants die platformbeheer aanmaakt, hebben geen vinkje: daar horen de voorwaarden in het getekende aanbod te staan.

## Keuzes en waarom

1. **Rolverdeling AVG.** Het restaurant is verwerkingsverantwoordelijke voor gast- en personeelsgegevens, PlateGuard is verwerker (art. 28 AVG). Voor accountgegevens van klanten en websitebezoekers is PlateGuard zelf verantwoordelijke.
2. **Allergie = gezondheidsgegeven (art. 9 AVG).** Gasten staan er alleen met tafel en stoel in, zonder naam, en worden na 24 uur geanonimiseerd. Toch is een gast via tafel, tijdstip en reservering vaak herleidbaar, dus behandelen wij het als persoonsgegeven van een bijzondere categorie. Grondslag voor het restaurant: uitdrukkelijke toestemming van de gast (art. 9 lid 2 sub a). De voorwaarden leggen die plicht bij het restaurant.
3. **Allergeneninformatie blijft verantwoordelijkheid van het restaurant** (art. 8 en 44 Verordening 1169/2011). Voorwaarden art. 5 zegt dat expliciet, inclusief AI-ingelezen ingrediënten ("niet gecontroleerd" tot een mens kijkt) en een eigen terugvalprocedure. Volgens KHN is een restaurant zelf aansprakelijk bij een allergische reactie door verkeerde informatie, en helpt een bordje "op eigen risico" niet; dat ondersteunt deze verdeling.
4. **Aansprakelijkheid** beperkt tot directe schade en het bedrag van 12 maanden, met een maximum per gebeurtenis, plus vrijwaring voor claims van gasten. Niet bij opzet of bewuste roekeloosheid (dat mag in NL niet worden uitgesloten).
5. **Cookies:** de app gebruikt alleen localStorage voor sessie, locatie, taal, thema en weergave. Dat is strikt noodzakelijk (art. 11.7a lid 3 Tw), dus **geen cookiebanner nodig**. Let op bij het analytics-dashboard (thread monitoring): zodra er statistieken of foutmonitoring in de browser bijkomen, deze verklaring bijwerken en kiezen voor een cookieloze, privacyvriendelijke oplossing of alsnog toestemming vragen.
6. **Dataverordening (Data Act, Verordening 2023/2854), van toepassing sinds 12 september 2025.** SaaS valt in principe onder de overstapregels (hoofdstuk VI): opzegtermijn voor overstappen ten hoogste 2 maanden, overgangsperiode ten hoogste 30 dagen, gegevens daarna nog minstens 30 dagen op te halen, en vanaf 12 januari 2027 geen overstapkosten meer. Voorwaarden art. 8.4 volgt dit. Een uitzondering voor kleine aanbieders heb ik niet gevonden.
7. **Alleen zakelijke klanten.** Consumentenrecht (herroepingsrecht, zwarte/grijze lijst) is daarmee niet direct van toepassing. Wel kan een kleine horecaondernemer via reflexwerking een beroep doen op de lijsten; houd de bedingen daarom redelijk.

## Open punten voor de jurist

1. **KvK-inschrijving.** De informatieplicht (art. 3:15d BW en 3:15a BW) vraagt naam, adres, KvK-nummer, btw-nummer en e-mail op de site. Zodra PlateGuard als onderneming aan klanten wordt aangeboden, is inschrijving in het Handelsregister in de regel verplicht. Eerst inschrijven, dan `COMPANY` invullen en `DRAFT` op `false`.
2. **Bedragen invullen:** maximum aansprakelijkheid per gebeurtenis en voor het gratis pakket (art. 11.1), back-uprotatie, bewaartermijn logbestanden, bewaartermijn incidenten na sluiting, bevoegde rechtbank.
3. **Nieuwe productaansprakelijkheid (Richtlijn 2024/2853, NL-implementatie wetsvoorstel 36906).** Software, ook SaaS, telt daarin als product. De richtlijn geldt voor producten die vanaf 9 december 2026 in de handel komen. Een gast met letsel door een gebrek in de software kan zich mogelijk rechtstreeks tot PlateGuard wenden, en die aansprakelijkheid is niet contractueel uit te sluiten. Laat beoordelen of PlateGuard hier "fabrikant" is, wat de vrijwaring in art. 11.5 dan nog waard is, en zie punt 4.
4. **Verzekering:** beroeps- en bedrijfsaansprakelijkheid, met dekking voor letselschade door software (product), en eventueel cyber.
5. **DPIA.** Grootschalige verwerking van gezondheidsgegevens kan een DPIA verplicht maken (art. 35 AVG, AP-lijst). Per restaurant is het kleinschalig, maar PlateGuard verwerkt het voor veel restaurants. Laat beoordelen of PlateGuard een model-DPIA voor klanten moet aanbieden.
6. **Doorgifte VS.** Vercel, Supabase en Anthropic zijn Amerikaanse bedrijven (data staat in Frankfurt). Controleer per partij de DPA, DPF-certificering en SCC's en vul Bijlage 3 definitief in.
7. **Toestemming van de gast.** Is "de gast vertelt het zelf aan de ober" voldoende als uitdrukkelijke toestemming, of moet de app de ober iets laten bevestigen of de gast een korte tekst laten zien? Overweeg een regel in het gastmenu en een vinkje bij de eerste allergie per tafel.
8. **Landingspagina.** "Klaar voor de NVWA" en "Eén incident kost meer dan een jaar PlateGuard" zijn claims die je moet kunnen onderbouwen (misleidende reclame, art. 6:194 BW). Laat ze meekijken of zachter formuleren.
9. **AI Act.** Het inlezen van de kaart met AI is laag risico; de markering "niet gecontroleerd" is goed. Controleer of transparantieplichten (art. 50, sinds augustus 2026) iets extra's vragen.
10. **Engelse versie** van de documenten, als er buitenlandse klanten komen. Nu geldt alleen de Nederlandse tekst.

## Bronnen

- AVG art. 9, 28, 32, 35; Telecommunicatiewet art. 11.7a; BW art. 3:15d, 6:194, 6:231 e.v.
- Verordening (EU) 1169/2011 (voedselinformatie), art. 8 en 44.
- [KHN: ben ik aansprakelijk wanneer een gast een allergische reactie krijgt?](https://khn.nl/veelgestelde-vragen/ben-ik-aansprakelijk-wanneer-een-gast-een-allergische-reactie-krijgt)
- [DLA Piper: cloud exit under the EU Data Act (2026)](https://www.dlapiper.com/insights/publications/law-in-tech/2026/cloud-exit-under-the-eu-data-act), [National Law Review: cloud switching for IaaS, PaaS and SaaS](https://natlawreview.com/article/cloud-switching-under-eu-data-act-implications-iaas-paas-and-saas-providers)
- [NJB: wetsvoorstel herziening productaansprakelijkheid (36906)](https://www.njb.nl/wetgeving/wetsvoorstellen/herziening-productaansprakelijkheid/), [Richtlijn (EU) 2024/2853](https://eur-lex.europa.eu/eli/dir/2024/2853/en)
