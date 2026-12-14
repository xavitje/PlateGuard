import { TERMS_VERSION } from '@plateguard/contracts';

/**
 * The legal pages of the site, in Dutch (the Dutch text applies). Concept: a lawyer still has to
 * review them, see docs/juridisch/onderzoek-en-open-punten.md.
 *
 * Markup per line: "## " heading, "- " list item, a blank line ends a paragraph. A word such as
 * {naam} is filled from COMPANY below; a value still in [HAKEN] shows highlighted on the page.
 */
export const DRAFT = true;

/** Fill these in once there is a KvK registration: every page follows. */
export const COMPANY: Record<string, string> = {
  naam: '[BEDRIJFSNAAM]',
  rechtsvorm: '[RECHTSVORM, bijvoorbeeld eenmanszaak]',
  adres: '[ADRES, POSTCODE EN PLAATS]',
  kvk: '[KVK-NUMMER]',
  btw: '[BTW-IDENTIFICATIENUMMER]',
  email: '[E-MAILADRES]',
  telefoon: '[TELEFOONNUMMER]',
  rechtbank: '[RECHTBANK, bijvoorbeeld Rechtbank Amsterdam]',
  versie: TERMS_VERSION,
};

export const LEGAL_DOCS = [
  'voorwaarden',
  'verwerkersovereenkomst',
  'privacy',
  'cookies',
  'disclaimer',
] as const;
export type LegalDoc = (typeof LEGAL_DOCS)[number];

export const LEGAL_TITLES: Record<LegalDoc, string> = {
  voorwaarden: 'Algemene voorwaarden',
  verwerkersovereenkomst: 'Verwerkersovereenkomst',
  privacy: 'Privacyverklaring',
  cookies: 'Cookieverklaring',
  disclaimer: 'Disclaimer',
};

const SUBPROCESSORS = `- Vercel Inc. (Verenigde Staten): hosting van de website en de applicatie. De servers waarop PlateGuard draait staan in Frankfurt (Duitsland). Doorgifte naar de VS op basis van het EU-VS Data Privacy Framework en de modelcontractbepalingen van de Europese Commissie.
- Supabase Inc. (Verenigde Staten): database. De database staat in Frankfurt (Duitsland, Amazon Web Services eu-central-1). Doorgifte op basis van de modelcontractbepalingen van de Europese Commissie.
- Anthropic PBC (Verenigde Staten): alleen voor het inlezen van een foto of bestand van de menukaart, als de Klant die functie gebruikt. Er gaan geen gastgegevens naar Anthropic. Doorgifte op basis van de modelcontractbepalingen van de Europese Commissie.`;

const BODY: Record<LegalDoc, string> = {
  voorwaarden: `Versie {versie}. Deze voorwaarden zijn van {naam}, {rechtsvorm}, gevestigd aan {adres}, ingeschreven bij de Kamer van Koophandel onder nummer {kvk}, btw-nummer {btw}, bereikbaar via {email} en {telefoon} ("PlateGuard", "wij").

## 1. Begrippen
- Dienst: de online software PlateGuard, met de bijbehorende website, apps, koppelingen en ondersteuning.
- Klant: de onderneming of organisatie die een account aanmaakt of een overeenkomst met ons sluit.
- Gebruiker: iedere persoon die via het account van de Klant de Dienst gebruikt, zoals eigenaar, bediening en keuken.
- Gast: een bezoeker van de Klant van wie allergie-informatie in de Dienst wordt vastgelegd of die het gastmenu bekijkt.
- Klantgegevens: alle gegevens die de Klant of zijn Gebruikers in de Dienst zetten, zoals recepten, ingrediënten, menukaarten, tafels, gastallergieën en incidenten.
- Overeenkomst: de afspraak tussen de Klant en PlateGuard over het gebruik van de Dienst, waarvan deze voorwaarden en de Verwerkersovereenkomst deel uitmaken.

## 2. Toepasselijkheid
2.1 Deze voorwaarden gelden voor elk aanbod van PlateGuard en elke Overeenkomst.
2.2 De Dienst is alleen bedoeld voor ondernemingen en organisaties, niet voor consumenten. Wie een account aanmaakt, verklaart dat hij handelt namens een onderneming of organisatie en bevoegd is die te binden.
2.3 Algemene voorwaarden van de Klant gelden niet, tenzij wij die schriftelijk aanvaarden.
2.4 Bij strijd gaat een schriftelijke afspraak voor, daarna de Verwerkersovereenkomst (voor zover het om persoonsgegevens gaat), daarna deze voorwaarden.
2.5 Is een bepaling nietig of wordt die vernietigd, dan blijven de andere bepalingen gelden. Partijen vervangen de bepaling dan door een geldige bepaling die zo dicht mogelijk bij de bedoeling ligt.

## 3. Totstandkoming
3.1 De Overeenkomst komt tot stand zodra de Klant een account aanmaakt en daarbij deze voorwaarden en de Verwerkersovereenkomst aanvaardt, of zodra de Klant een aanbod van ons schriftelijk of elektronisch aanvaardt.
3.2 Deze voorwaarden staan voor en bij het aanmaken van het account op onze website en kunnen worden opgeslagen en geprint. Op verzoek sturen wij ze kosteloos toe.

## 4. De Dienst
4.1 PlateGuard is een hulpmiddel dat de Klant ondersteunt bij het vastleggen en doorgeven van allergeneninformatie: van recept en menukaart tot de allergie van een Gast aan tafel en de controle in de keuken.
4.2 Het gratis pakket omvat ten minste het gastmenu en de allergenenkaart. Betaalde pakketten (zoals "Keuken" en "Compleet") en hun prijs worden in een apart aanbod vastgelegd.
4.3 Wij mogen de Dienst verbeteren en wijzigen. Halen wij een wezenlijke functie van een betaald pakket weg, dan melden wij dat ten minste 30 dagen vooraf en mag de Klant de Overeenkomst opzeggen tegen de datum van de wijziging.
4.4 Wij spannen ons in om de Dienst goed beschikbaar te houden, maar garanderen geen ononderbroken of foutloze werking. Voor het gratis pakket geldt geen beschikbaarheidsafspraak. Gepland onderhoud doen wij zoveel mogelijk buiten de gebruikelijke openingstijden van de horeca.

## 5. Verantwoordelijkheid van de Klant voor allergeneninformatie
5.1 De Klant is en blijft als exploitant van een levensmiddelenbedrijf zelf verantwoordelijk voor juiste en volledige allergeneninformatie aan zijn Gasten (Verordening (EU) nr. 1169/2011) en voor de veiligheid van het eten dat hij serveert. PlateGuard neemt die verantwoordelijkheid niet over.
5.2 De uitkomst van PlateGuard is zo goed als de gegevens die de Klant invoert. De Klant zorgt ervoor dat recepten, ingrediënten, samenstellingen, vervangingen, apparatuur en menukaarten juist, volledig en actueel zijn, en controleert de informatie van zijn leveranciers.
5.3 Ingrediënten en allergenen die de Dienst automatisch inleest, bijvoorbeeld uit een foto van de menukaart, kunnen fout zijn. Zij staan als "niet gecontroleerd" in de Dienst tot een Gebruiker ze heeft nagekeken. De Klant controleert deze gegevens voordat hij ze publiceert of gebruikt.
5.4 De Dienst zegt nooit dat een gerecht "veilig" of "allergeenvrij" is. Een uitkomst "onbekend" of "niet serveren" betekent dat het gerecht niet zonder nadere controle aan de Gast mag worden geserveerd.
5.5 De Klant blijft zelf de Gast vragen naar allergieën, zorgt voor voldoende opgeleid personeel, maatregelen tegen kruisbesmetting en een eigen werkwijze voor wanneer de Dienst niet beschikbaar is (bijvoorbeeld een papieren allergenenoverzicht of een geprinte bon).
5.6 De Dienst is geen medisch hulpmiddel en geeft geen medisch advies.

## 6. Accounts en gebruik
6.1 De Klant houdt inloggegevens en pincodes geheim, geeft Gebruikers alleen de rechten die zij nodig hebben, en is verantwoordelijk voor wat er via zijn account gebeurt.
6.2 De Klant gebruikt de Dienst niet in strijd met de wet of deze voorwaarden, probeert de beveiliging niet te omzeilen en zet geen schadelijke code of gegevens van anderen zonder grondslag in de Dienst.
6.3 Bij misbruik, een ernstig beveiligingsrisico of een betalingsachterstand van meer dan 30 dagen na aanmaning mogen wij de toegang tijdelijk beperken. Wij melden dat vooraf, tenzij dat redelijkerwijs niet kan.

## 7. Prijzen en betaling
7.1 Het gratis pakket is kosteloos. Voor betaalde pakketten gelden de prijzen uit het aanbod, exclusief btw.
7.2 Wij factureren per maand of per jaar vooraf. Betaling binnen 14 dagen na factuurdatum.
7.3 Wij mogen prijzen eens per jaar aanpassen en melden dat ten minste 30 dagen vooraf. De Klant mag de Overeenkomst dan opzeggen tegen de datum van de wijziging.

## 8. Duur, opzegging en overstappen
8.1 De Overeenkomst geldt voor onbepaalde tijd, tenzij in het aanbod een looptijd staat.
8.2 De Klant kan het gratis pakket op elk moment beëindigen. Een betaald pakket kan de Klant opzeggen per het einde van de lopende maand, met een opzegtermijn van ten hoogste één maand.
8.3 Wij kunnen de Overeenkomst opzeggen met een termijn van drie maanden, of direct als de Klant zijn verplichtingen ernstig niet nakomt, failliet gaat of surseance van betaling krijgt.
8.4 De Klant kan zijn gegevens tijdens de Overeenkomst en tot 30 dagen na het einde ervan exporteren in een gangbaar, machineleesbaar formaat. Wil de Klant naar een andere aanbieder overstappen, dan helpen wij daarbij zoals de Dataverordening (Verordening (EU) 2023/2854) voorschrijft: een opzegtermijn van ten hoogste twee maanden, een overgangsperiode van ten hoogste 30 dagen, en geen overstapkosten.
8.5 Na afloop van die termijn verwijderen wij de Klantgegevens, behalve wat wij wettelijk moeten bewaren. Reservekopieën worden binnen de vaste rotatietermijn van [AANTAL] dagen overschreven.

## 9. Gegevens en privacy
9.1 De Klantgegevens zijn van de Klant. Wij gebruiken ze alleen om de Dienst te leveren, te beveiligen en te verbeteren, en volgens de Verwerkersovereenkomst.
9.2 Voor persoonsgegevens die wij voor de Klant verwerken (zoals allergieën van Gasten, die gezondheidsgegevens kunnen zijn) is de Klant verwerkingsverantwoordelijke en PlateGuard verwerker. De Verwerkersovereenkomst op onze website is daarvoor deel van de Overeenkomst.
9.3 De Klant zorgt voor een geldige grondslag om allergiegegevens van Gasten vast te leggen, in de regel de uitdrukkelijke toestemming van de Gast, en informeert zijn Gasten daarover.
9.4 Wij mogen geanonimiseerde en geaggregeerde gegevens, die niet tot een Klant, Gebruiker of Gast herleidbaar zijn, gebruiken om de Dienst te verbeteren en om statistieken te maken.

## 10. Intellectueel eigendom
10.1 Alle rechten op de Dienst, de software, de vormgeving en de documentatie blijven bij PlateGuard of haar licentiegevers. De Klant krijgt voor de duur van de Overeenkomst een niet-exclusief, niet-overdraagbaar recht om de Dienst te gebruiken.
10.2 De Klant geeft ons het recht om de Klantgegevens te gebruiken voor zover dat nodig is om de Dienst te leveren, zoals het tonen van het gastmenu en het maken van de allergenenkaart.

## 11. Aansprakelijkheid
11.1 Onze totale aansprakelijkheid voor een toerekenbare tekortkoming of onrechtmatige daad is beperkt tot vergoeding van directe schade, tot ten hoogste het bedrag dat de Klant in de 12 maanden vóór de schadeveroorzakende gebeurtenis aan ons heeft betaald, met een maximum van € [BEDRAG] per gebeurtenis. Voor het gratis pakket is onze aansprakelijkheid beperkt tot € [BEDRAG].
11.2 Wij zijn niet aansprakelijk voor indirecte schade, zoals gevolgschade, gederfde winst, gemiste besparingen, reputatieschade en schade door bedrijfsstagnatie.
11.3 Wij zijn niet aansprakelijk voor schade die het gevolg is van onjuiste of onvolledige gegevens van de Klant of zijn leveranciers, van niet-gecontroleerde automatisch ingelezen gegevens, of van het niet volgen van de uitkomst of de werkwijze van de Dienst.
11.4 De beperkingen in dit artikel gelden niet bij opzet of bewuste roekeloosheid van PlateGuard of haar leidinggevenden, en laten dwingend recht onverlet, zoals de wettelijke productaansprakelijkheid tegenover benadeelden.
11.5 De Klant vrijwaart PlateGuard voor aanspraken van Gasten en andere derden die verband houden met de allergeneninformatie of de gerechten van de Klant, behalve voor zover de schade is veroorzaakt door een toerekenbare tekortkoming van PlateGuard.
11.6 Een recht op schadevergoeding ontstaat alleen als de Klant de schade zo snel mogelijk, en uiterlijk binnen 30 dagen na ontdekking, schriftelijk bij ons meldt. Een vordering vervalt één jaar na het ontstaan ervan.

## 12. Overmacht
12.1 Wij zijn niet gehouden tot nakoming bij overmacht, zoals storingen bij hosting-, internet- of energieleveranciers, cyberaanvallen ondanks redelijke beveiliging, en maatregelen van overheden.
12.2 Duurt de overmacht langer dan 60 dagen, dan mogen beide partijen de Overeenkomst schriftelijk beëindigen.

## 13. Wijziging van deze voorwaarden
13.1 Wij mogen deze voorwaarden wijzigen. Wij melden een wijziging ten minste 30 dagen voordat die ingaat. Gaat de Klant niet akkoord, dan mag hij de Overeenkomst opzeggen tegen de ingangsdatum.

## 14. Toepasselijk recht en geschillen
14.1 Op de Overeenkomst is Nederlands recht van toepassing. Het Weens Koopverdrag is niet van toepassing.
14.2 Geschillen worden voorgelegd aan de bevoegde rechter van de {rechtbank}, tenzij de wet anders bepaalt.`,

  verwerkersovereenkomst: `Versie {versie}. Deze verwerkersovereenkomst hoort bij de Overeenkomst tussen de Klant (verwerkingsverantwoordelijke) en {naam}, {adres}, KvK {kvk} (PlateGuard, verwerker). Zij voldoet aan artikel 28 van de Algemene verordening gegevensbescherming (AVG). Begrippen hebben de betekenis uit de AVG en de Algemene voorwaarden.

## 1. Onderwerp en duur
1.1 PlateGuard verwerkt persoonsgegevens alleen in opdracht van de Klant, om de Dienst te leveren. Bijlage 1 beschrijft welke gegevens, van wie en waarvoor.
1.2 Deze verwerkersovereenkomst geldt zolang PlateGuard persoonsgegevens voor de Klant verwerkt.

## 2. Instructies
2.1 PlateGuard verwerkt de persoonsgegevens alleen op schriftelijke instructie van de Klant, waaronder het gebruik van de Dienst zelf en deze verwerkersovereenkomst, tenzij een wettelijke plicht anders vereist. In dat geval meldt PlateGuard die plicht vooraf, tenzij de wet dat verbiedt.
2.2 PlateGuard meldt het direct als een instructie naar haar oordeel in strijd is met de AVG.

## 3. Bijzondere persoonsgegevens
3.1 Allergieën en intoleranties van Gasten zijn gegevens over gezondheid (artikel 9 AVG). Partijen houden daar rekening mee:
- De Klant legt alleen de allergie vast met tafel en stoelnummer, niet de naam van de Gast, en zet geen namen of andere herleidbare gegevens in vrije tekstvelden.
- De Klant zorgt voor een geldige uitzondering op het verwerkingsverbod, in de regel de uitdrukkelijke toestemming van de Gast, en informeert de Gast.
- De Dienst anonimiseert gastgegevens automatisch 24 uur na het bezoek. Is aan het bezoek een incident gekoppeld, dan blijven de gegevens bewaard tot de Klant het incident verwijdert of tot [TERMIJN] na sluiting van het incident.

## 4. Geheimhouding
4.1 PlateGuard houdt de persoonsgegevens geheim. Iedereen die namens PlateGuard toegang heeft, is aan geheimhouding gebonden en krijgt alleen toegang voor zover dat nodig is.

## 5. Beveiliging
5.1 PlateGuard neemt passende technische en organisatorische maatregelen (artikel 32 AVG). Bijlage 2 beschrijft deze maatregelen. PlateGuard mag ze aanpassen, zolang het beveiligingsniveau niet daalt.

## 6. Subverwerkers
6.1 De Klant geeft algemene toestemming voor de inzet van de subverwerkers uit Bijlage 3.
6.2 PlateGuard meldt een nieuwe of vervangende subverwerker ten minste 30 dagen vooraf. De Klant kan binnen die termijn met redenen bezwaar maken. Komen partijen er niet uit, dan mag de Klant de Overeenkomst kosteloos opzeggen.
6.3 PlateGuard legt subverwerkers ten minste dezelfde verplichtingen op als in deze verwerkersovereenkomst en blijft tegenover de Klant aansprakelijk voor hen.
6.4 Kassasystemen, printers of andere diensten die de Klant zelf aan de Dienst koppelt, zijn geen subverwerkers van PlateGuard. Voor de gegevens die de Klant daarmee uitwisselt, sluit de Klant zelf de nodige afspraken met die leveranciers.

## 7. Doorgifte buiten de EER
7.1 PlateGuard slaat de gegevens op in de Europese Economische Ruimte. Doorgifte naar een land buiten de EER gebeurt alleen met een geldig doorgiftemechanisme uit hoofdstuk V AVG, zoals een adequaatheidsbesluit of de modelcontractbepalingen van de Europese Commissie.

## 8. Rechten van betrokkenen
8.1 PlateGuard helpt de Klant met passende maatregelen om verzoeken van betrokkenen (inzage, rectificatie, wissing, beperking, bezwaar, overdraagbaarheid) te beantwoorden. Komt een verzoek bij PlateGuard binnen, dan stuurt PlateGuard het zonder onnodige vertraging door aan de Klant.

## 9. Datalekken
9.1 PlateGuard meldt een inbreuk in verband met persoonsgegevens zonder onnodige vertraging en uiterlijk binnen 24 uur na ontdekking aan de Klant, via het e-mailadres van de eigenaar van het account.
9.2 De melding bevat, voor zover bekend: de aard van de inbreuk, de betrokken categorieën en het geschatte aantal betrokkenen en gegevens, de waarschijnlijke gevolgen, en de genomen en voorgestelde maatregelen. PlateGuard vult de informatie aan zodra meer bekend is.
9.3 De Klant beslist of hij de inbreuk meldt aan de Autoriteit Persoonsgegevens en aan betrokkenen. PlateGuard houdt een register bij van alle inbreuken.

## 10. Bijstand
10.1 PlateGuard helpt de Klant, rekening houdend met de aard van de verwerking en de informatie die zij heeft, bij de beveiliging, het melden van datalekken, een gegevensbeschermingseffectbeoordeling (DPIA) en een voorafgaande raadpleging van de toezichthouder.

## 11. Audit
11.1 PlateGuard stelt de Klant alle informatie ter beschikking die nodig is om naleving van deze verwerkersovereenkomst aan te tonen.
11.2 De Klant mag ten hoogste eens per jaar, en daarnaast na een ernstig datalek, een audit laten uitvoeren door een onafhankelijke deskundige met geheimhoudingsplicht. De Klant meldt een audit ten minste 30 dagen vooraf en draagt de kosten, tenzij de audit een wezenlijke tekortkoming van PlateGuard aantoont.

## 12. Einde
12.1 Na het einde van de Overeenkomst kan de Klant zijn gegevens nog 30 dagen exporteren. Daarna verwijdert PlateGuard de persoonsgegevens, tenzij de wet bewaren verplicht. Reservekopieën worden binnen de vaste rotatietermijn van [AANTAL] dagen overschreven. Op verzoek bevestigt PlateGuard de verwijdering.

## 13. Aansprakelijkheid
13.1 Voor de aansprakelijkheid van partijen geldt artikel 11 van de Algemene voorwaarden, voor zover de AVG niet anders bepaalt (artikel 82 AVG).

## Bijlage 1: Beschrijving van de verwerking
- Doel: het leveren van de Dienst: allergeneninformatie bij recepten en menukaarten, het vastleggen van allergieën per gast aan tafel, de controle in de keuken, meldingen, incidentregistratie, koppelingen met kassasystemen en het tonen van het gastmenu.
- Aard: opslaan, ordenen, raadplegen, beoordelen tegen recepten, tonen, doorgeven aan gekoppelde systemen van de Klant, anonimiseren en verwijderen.
- Categorieën betrokkenen: Gasten van de Klant, en Gebruikers (eigenaar en medewerkers van de Klant).
- Gegevens van Gasten: tafel, stoelnummer, tijdstip van het bezoek, allergieën en intoleranties met ernst (gezondheidsgegevens), bestelde gerechten, en bij een incident een beschrijving en een momentopname van de bestelling.
- Gegevens van Gebruikers: voornaam, e-mailadres (eigenaar), rol en rechten, gehashte pincode, en een logboek van handelingen in de Dienst (wie wat wanneer deed).
- Bewaartermijnen: gastgegevens 24 uur na het bezoek, tenzij gekoppeld aan een incident (zie artikel 3). Gebruikersgegevens en logboek zolang de Overeenkomst loopt plus 30 dagen, tenzij de Klant ze eerder verwijdert.

## Bijlage 2: Beveiligingsmaatregelen
- Versleutelde verbindingen (TLS/HTTPS) en beveiligingsheaders, waaronder een strikt Content-Security-Policy.
- Gegevens per Klant strikt gescheiden in de database (row-level security met een eigen beperkte databaserol).
- Pincodes en wachtwoorden alleen als hash opgeslagen; blokkade na herhaald foute pogingen.
- Sleutels van kassakoppelingen versleuteld opgeslagen; berichten van koppelingen ondertekend en gecontroleerd.
- Beheer van het platform alleen met tweestapsverificatie.
- Een logboek dat niet achteraf kan worden gewijzigd, met de versie en invoer van elke beoordeling.
- Rollen en rechten per Gebruiker: iedere medewerker ziet alleen wat hij nodig heeft.
- Automatische anonimisering van gastgegevens na 24 uur.
- Hosting en opslag in de EU (Frankfurt), met reservekopieën bij de hostingpartij.
- [AANVULLEN: procedure voor datalekken, toegangsbeheer van eigen medewerkers, periodieke test van het terugzetten van back-ups.]

## Bijlage 3: Subverwerkers
${SUBPROCESSORS}`,

  privacy: `Versie {versie}. In deze verklaring lees je welke persoonsgegevens {naam} ("PlateGuard", "wij") verwerkt, waarom, en welke rechten je hebt.

## 1. Wie zijn wij
{naam}, {rechtsvorm}, {adres}, KvK {kvk}. Vragen over privacy: {email}.

## 2. Twee rollen
PlateGuard heeft twee rollen:
- Voor de gegevens van onze klanten (restaurants) en van bezoekers van onze website zijn wij verwerkingsverantwoordelijke. Daarover gaat deze privacyverklaring vooral.
- Voor de gegevens die een restaurant in PlateGuard zet, zoals de allergie van een gast aan tafel en de namen van medewerkers, is het restaurant verantwoordelijk. Wij verwerken die gegevens alleen in opdracht van het restaurant, volgens onze verwerkersovereenkomst. Met vragen daarover kun je het beste bij het restaurant terecht.

## 3. Ben je gast in een restaurant dat PlateGuard gebruikt?
- Vertel je de bediening over een allergie, dan kan die worden vastgelegd bij je tafel en stoelnummer. Je naam wordt daarbij niet gevraagd of opgeslagen.
- Een allergie is een gegeven over je gezondheid. Het restaurant legt het alleen vast als jij het zelf vertelt, om je een passend gerecht te kunnen serveren. Je mag altijd vragen om het niet vast te leggen of om het te verwijderen.
- Gastgegevens worden 24 uur na je bezoek automatisch geanonimiseerd. Alleen als er bij je bezoek een incident is gemeld, bewaart het restaurant ze langer om dat incident te onderzoeken.
- Bekijk je het gastmenu van een restaurant, dan slaan wij geen gegevens over jou op, behalve de technische gegevens uit artikel 4.

## 4. Welke gegevens, waarvoor en op welke grondslag
- Account van het restaurant: naam van het restaurant, voornaam en e-mailadres van de eigenaar, gehashte pincode. Om het account aan te maken en de dienst te leveren (uitvoering van de overeenkomst).
- Gebruik van de dienst: wie wanneer inlogt en welke handelingen doet. Voor beveiliging, het opsporen van misbruik en het oplossen van fouten (gerechtvaardigd belang).
- Technische gegevens bij elk bezoek aan de website en het gastmenu: IP-adres, browser, tijdstip en opgevraagde pagina, in de logbestanden van onze hostingpartij. Voor beveiliging en het goed laten werken van de site (gerechtvaardigd belang).
- Anonieme tellingen van gebruik en fouten: per dag hoe vaak een onderdeel van de app wordt geopend (bijvoorbeeld het gastmenu of het keukenscherm), en bij een fout de foutmelding en de plek in de code. Zonder IP-adres, gebruiker, cookie of apparaatkenmerk. Om storingen te vinden en de dienst te verbeteren (gerechtvaardigd belang). Wij bewaren deze tellingen 90 dagen in onze eigen database in de EU.
- Contact: wat je ons stuurt als je mailt of belt. Om je te antwoorden (gerechtvaardigd belang, of de overeenkomst).
- Facturatie, zodra je een betaald pakket hebt: bedrijfsgegevens en betaalgegevens. Om te factureren en omdat de belastingwet ons verplicht dit 7 jaar te bewaren (wettelijke plicht).

Wij verkopen geen gegevens, gebruiken ze niet voor advertenties en nemen geen besluiten over jou die alleen op geautomatiseerde verwerking berusten en rechtsgevolgen hebben. De beoordeling van gerechten in PlateGuard is een hulpmiddel voor het restaurant; een medewerker beslist.

## 5. Bewaartermijnen
- Accountgegevens: zolang het account bestaat, plus 30 dagen om gegevens te exporteren.
- Logbestanden voor beveiliging: [TERMIJN, bijvoorbeeld 90 dagen].
- Tellingen van gebruik en fouten: 90 dagen.
- Factuurgegevens: 7 jaar (fiscale bewaarplicht).
- Contact: tot de vraag is afgehandeld, plus ten hoogste één jaar.

## 6. Met wie wij gegevens delen
Wij schakelen alleen dienstverleners in die wij nodig hebben om PlateGuard te laten werken, met wie wij afspraken hebben gemaakt over beveiliging en geheimhouding:
${SUBPROCESSORS}

Koppelt een restaurant zijn kassasysteem of printer aan PlateGuard, dan gaan bestellingen en allergieën naar dat systeem van het restaurant zelf. Wij geven gegevens verder alleen door als de wet ons daartoe verplicht.

## 7. Beveiliging
Wij beveiligen gegevens met onder meer versleutelde verbindingen, strikte scheiding tussen restaurants in de database, gehashte pincodes, blokkade na foute inlogpogingen, tweestapsverificatie voor beheer en een logboek dat niet te wijzigen is.

## 8. Je rechten
Je hebt recht op inzage, correctie, verwijdering, beperking, bezwaar en overdraagbaarheid van je gegevens, en je kunt gegeven toestemming altijd intrekken. Stuur je verzoek naar {email}; wij reageren binnen een maand. Gaat het om gegevens die een restaurant over jou heeft vastgelegd, dan sturen wij je verzoek door naar dat restaurant.

Ben je het niet eens met hoe wij met je gegevens omgaan, dan kun je een klacht indienen bij de Autoriteit Persoonsgegevens (autoriteitpersoonsgegevens.nl).

## 9. Cookies
Wij plaatsen geen tracking- of advertentiecookies. Zie de cookieverklaring.

## 10. Wijzigingen
Wij kunnen deze verklaring aanpassen. De datum bovenaan laat zien welke versie geldt. Belangrijke wijzigingen melden wij aan klanten per e-mail.`,

  cookies: `Versie {versie}.

## Kort
PlateGuard plaatst geen cookies voor tracking, statistieken of advertenties, en gebruikt geen diensten van derden die dat doen. Daarom vragen wij ook geen toestemming met een cookiebanner.

## Wat wij wel op je apparaat opslaan
De app bewaart een paar gegevens in de lokale opslag van je browser (localStorage). Dat is nodig om de dienst te laten werken die je zelf gebruikt, en daarvoor is geen toestemming nodig (artikel 11.7a, derde lid, Telecommunicatiewet):
- pg.session: je inlogsessie, zodat je tijdens je dienst ingelogd blijft (ten hoogste 12 uur).
- pg.location: de locatie waarop je inlogt, zodat het apparaat die onthoudt.
- pg.platform: de sessie van beheerders van PlateGuard zelf.
- pg.locale: de taal die je kiest.
- pg.theme: licht of donker thema.
- pg.dishPicker: of je gerechten als lijst of als raster ziet.
- pg.cache.: de kaart en je profiel van de laatste keer, zodat de app ook zonder internet opent. Weg zodra je uitlogt.
- pg.outbox: barverkopen die zonder internet zijn gedaan en nog naar PlateGuard moeten. Ze blijven staan tot ze verstuurd zijn, ook na uitloggen, omdat het betaalde verkopen zijn.

Deze gegevens blijven op je apparaat staan tot je uitlogt of ze wist via de instellingen van je browser. Wij gebruiken ze niet om je te volgen.

## Tellingen van gebruik en fouten
De app telt per dag hoe vaak een onderdeel wordt geopend en welke fouten optreden. Daarvoor slaan wij niets op je apparaat op en gebruiken wij geen cookie of apparaatkenmerk, dus ook hiervoor is geen toestemming nodig. Zie de privacyverklaring.

## Als dit verandert
Gaan wij ooit andere statistieken of andere niet-noodzakelijke technieken gebruiken, dan passen wij deze verklaring aan en vragen wij vooraf toestemming als de wet dat vereist.

Vragen? Mail naar {email}.`,

  disclaimer: `Versie {versie}.

## Allergeneninformatie
- De allergeneninformatie op een gastmenu of allergenenkaart komt van het restaurant zelf. Het restaurant is verantwoordelijk voor de juistheid ervan. PlateGuard is alleen het hulpmiddel waarmee het restaurant die informatie beheert en toont.
- PlateGuard zegt nooit dat een gerecht "veilig" of "allergeenvrij" is. Recepten, leveranciers en bereiding kunnen veranderen, en sporen door kruisbesmetting zijn nooit volledig uit te sluiten.
- Heb je een allergie of intolerantie? Meld die altijd bij de bediening voordat je bestelt, ook als je het gastmenu al hebt bekeken.
- Krijg je een ernstige allergische reactie, bel dan direct 112.

## Deze website
Wij doen ons best om de informatie op deze website juist en actueel te houden, maar geven geen garantie dat die altijd volledig en foutloos is. Aan de informatie op de website kun je geen rechten ontlenen; voor klanten gelden de algemene voorwaarden en het aanbod.

Wij zijn niet verantwoordelijk voor de inhoud van websites van anderen waarnaar wij linken.

## Intellectueel eigendom
De teksten, vormgeving, logo's en software op deze website zijn van {naam} of haar licentiegevers en mogen niet zonder toestemming worden overgenomen.

## Contact
{naam}, {adres}, KvK {kvk}, {email}.`,
};

/** The document as plain text, company details filled in. */
export function legalText(doc: LegalDoc): string {
  return BODY[doc].replace(/\{(\w+)\}/g, (m, k: string) => COMPANY[k] ?? m);
}
