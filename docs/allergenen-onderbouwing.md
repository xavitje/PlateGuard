# Allergieënlijst: onderbouwing

December 2026. Waarom de lijst voor de bediening er zo uitziet, en hoe de motor hem controleert.

## Het onderscheid: wat een recept bevat en wat een gast heeft

De wet (EU-verordening 1169/2011, bijlage II) gaat over **wat in het eten zit**: 14 allergenen,
zoals "glutenbevattende granen" en "melk en producten op basis van melk (inclusief lactose)".
Daarom blijven de recepten in PlateGuard zo gelabeld. Dat is juridisch verplicht en klopt.

Een gast heeft geen "gluten" of "melk", maar een **aandoening**. Die verschillen medisch:

| Wat de gast heeft                    | Wat het is                                                                                     | Wat de keuken vermijdt                                             | Ernst als startpunt |
| ------------------------------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------- |
| Coeliakie                            | Auto-immuunziekte. Ook een spoor gluten beschadigt de darm.                                    | Alle glutenbevattende granen                                       | Ernstig             |
| Glutensensitiviteit (geen coeliakie) | Klachten door gluten, coeliakie en tarweallergie uitgesloten. Geen afweerreactie.              | Alle glutenbevattende granen                                       | Intolerantie        |
| Tarweallergie                        | Allergie (afweerreactie) op tarwe-eiwit, ook spelt en khorasantarwe.                           | Tarwe, spelt, khorasantarwe                                        | Ernstig             |
| Koemelkallergie                      | Allergie op melk**eiwit**. Kan zwaar verlopen.                                                 | Melk en alles van melk                                             | Ernstig             |
| Lactose-intolerantie                 | Kan melk**suiker** slecht verteren. Geen afweerreactie, klachten hangen af van de hoeveelheid. | Melk (PlateGuard rekent lactosevrije zuivel voor de zekerheid mee) | Intolerantie        |

Let op: "melk is geen allergie" klopt niet helemaal. Koemelkallergie bestaat echt. Het is de meest
voorkomende voedselallergie bij baby's (2 tot 3% in het eerste levensjaar), bij volwassenen zeldzaam.
Daarom staan koemelkallergie en lactose-intolerantie allebei apart in de lijst.

Sulfiet heet vaak "sulfietallergie", maar is officieel een intolerantie. Het kan bij astma toch een
zware aanval geven, dus het start op Ernstig.

## Wat het meest voorkomt in Nederland

- Voedselallergie of -intolerantie: ongeveer 1 tot 4% van de bevolking, bij kinderen 4 tot 6% (Voedingscentrum).
  EuroPrevall schat voedselallergie in Nederland op 2 tot 3% (UMC Utrecht).
- Kinderen: vooral koemelk, kippenei en pinda (RIVM volgt juist deze drie in Nederland).
- Volwassenen in Noord-Europa: veel kruisallergie via berkenpollen, voor fruit (appel, perzik, kiwi),
  groente (wortel, selderij) en hazelnoot. Graspollen gaan samen met onder meer tomaat, pinda en boekweit.
- Glutensensitiviteit: 6,2% van 785 Nederlanders noemde zichzelf glutensensitief; de echte omvang is onbekend.

### Standaard zichtbaar (knoppen)

Coeliakie, lactose-intolerantie, koemelkallergie, pinda, noten, ei, schaaldieren, vis. Dat zijn de
aandoeningen die een ober in Nederland het vaakst hoort, plus de zware allergieën (pinda, noten,
schaaldieren, vis) die meestal op volwassen leeftijd blijven. De eigenaar kan dit in Beheer aanpassen.

### De volledige lijst (dropdown, elk restaurant)

- **Gecontroleerd tegen de receptuur:** coeliakie, glutensensitiviteit, tarweallergie, koemelkallergie,
  lactose-intolerantie, en een allergie voor elk ander EU-allergeen: ei, pinda, noten (en apart amandel,
  hazelnoot, walnoot, cashew, pecan, paranoot, pistache, macadamia), vis, schaaldieren, weekdieren,
  soja, selderij, mosterd, sesam, lupine, sulfiet.
- **Overig, de keuken controleert met de hand:** appel, steenfruit, kiwi, wortel, tomaat, peulvruchten,
  boekweit, maanzaad, zonnebloempitten, rood vlees (alfa-gal). Deze staan niet in de wettelijke lijst,
  dus recepten zijn er niet op gelabeld. PlateGuard kan ze daarom niet automatisch uitsluiten en
  zet het bord op "met de hand controleren".

De ober kan altijd zelf iets typen. Komt het overeen met een ingrediënt uit de receptuur, dan wordt
het tegen de recepten gecontroleerd; anders controleert de keuken het met de hand.

## Hoe de motor fail-safe blijft

- Een aandoening wordt gecontroleerd **als het allergeen waar hij voor staat**: coeliakie als gluten,
  lactose-intolerantie als melk. Er wordt niets minder streng; alleen de naam en de start-ernst kloppen nu.
- Spelt en khorasantarwe vallen nu onder tarwe, zoals in de wet ("tarwe, zoals spelt en khorasantarwe").
  Een tarweallergie blokkeert dus ook spelt. Dat was eerder niet zo.
- Een code die de motor niet kent, leest nooit meer als veilig: hij wordt een handmatige controle,
  en de server weigert hem bij het opslaan.
- Bestaande gegevens: oude stoelen met "GLUTEN" of "MELK" blijven werken en worden streng gecontroleerd.
  Ze heten nu "Gluten (soort onbekend)" en "Melk (soort onbekend)", omdat niet bekend is welke aandoening de gast had.
- Motorversie 0.2.0 staat bij elke nieuwe beoordeling, zodat later te zien is welke regels golden.

## Bronnen

- [Verordening (EU) 1169/2011, bijlage II](https://www.legislation.gov.uk/eur/2011/1169/annex/II)
- [Voedingscentrum: allergenen](https://www.voedingscentrum.nl/encyclopedie/allergenen.aspx)
- [Voedingscentrum: voedselovergevoeligheid](https://www.voedingscentrum.nl/encyclopedie/voedselovergevoeligheid.aspx)
- [Voedingscentrum: koemelkallergie](https://www.voedingscentrum.nl/encyclopedie/koemelkallergie.aspx)
- [Richtlijn coeliakie: glutensensitiviteit zonder coeliakie](https://richtlijnendatabase.nl/richtlijn/coeliakie_en_glutengerelateerde_aandoeningen/glutensensitiviteit_zonder_coeliakie.html)
- [UMC Utrecht: locatie in Europa beïnvloedt type voedselallergie](https://www.umcutrecht.nl/nieuws/locatie-europa-beinvloedt-type-voedselallergie)
- [RIVM: trends in sensibilisatie voor melk, ei en pinda in Nederland](https://www.rivm.nl/publicaties/time-trends-in-prevalence-of-sensitization-to-milk-egg-and-peanut-in-netherlands)
- [Thuisarts: kruisallergie](https://www.thuisarts.nl/kruis-allergie/ik-krijg-jeuk-of-branderig-gevoel-in-mijn-mond-of-keel-door-sommige-groenten-fruit)

Dit is onderzoek voor een softwareproduct, geen medisch advies. Laat de lijst bij voorkeur nog
nakijken door een diëtist of de Nederlandse Voedselallergie Vereniging.
