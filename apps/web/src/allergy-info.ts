/**
 * What an allergy means, for the waiter at the table: a line of explanation and foods it is often
 * hidden in. Examples, not a complete list: the recipe check and the kitchen stay leading.
 * Keyed like ALLERGY_NAMES (ALLERGY_OPTIONS keys, plus the old GLUTEN and MILK codes).
 */
export interface AllergyInfo {
  about: string;
  examples: string[];
}

type Lang = 'en' | 'nl';

const NUT_NL =
  'Allergie voor alleen deze noot. Vraag of andere noten wel goed zijn; zo niet, kies Notenallergie.';
const NUT_EN =
  'An allergy to this nut only. Ask whether other nuts are fine; if not, pick Tree nut allergy.';
const HAND_NL =
  'Geen wettelijk allergeen, dus niet in de receptuur: de keuken controleert met de hand.';
const HAND_EN = 'Not a legal allergen, so not in the recipes: the kitchen checks by hand.';

const GLUTEN_FOODS_NL = [
  'brood, pizza, pasta',
  'couscous, bulgur, seitan',
  'paneermeel en beslag (schnitzel, tempura)',
  'bloem in sauzen en soep (roux)',
  'sojasaus (meestal met tarwe)',
  'bier en mout',
  'spelt, rogge, gerst, khorasantarwe',
  'haver, tenzij glutenvrij',
];
const GLUTEN_FOODS_EN = [
  'bread, pizza, pasta',
  'couscous, bulgur, seitan',
  'breadcrumbs and batter (schnitzel, tempura)',
  'flour in sauces and soups (roux)',
  'soy sauce (usually with wheat)',
  'beer and malt',
  'spelt, rye, barley, khorasan wheat',
  'oats, unless gluten-free',
];
const MILK_FOODS_NL = [
  'melk, room, boter, ghee',
  'kaas, yoghurt, kwark, crème fraîche',
  'roomijs, pudding, gebak',
  'roomsaus, puree, soep',
  'chocolade',
  'wei of caseïne in vleeswaren en sauzen',
];
const MILK_FOODS_EN = [
  'milk, cream, butter, ghee',
  'cheese, yoghurt, quark, crème fraîche',
  'ice cream, custard, pastries',
  'cream sauce, mash, soup',
  'chocolate',
  'whey or casein in cold cuts and sauces',
];

export const ALLERGY_INFO: Record<string, Record<Lang, AllergyInfo>> = {
  COELIAC: {
    nl: {
      about:
        'Auto-immuunziekte: gluten beschadigen de darm. Ook kruimels tellen, dus aparte plank, pan en frituurvet.',
      examples: GLUTEN_FOODS_NL,
    },
    en: {
      about:
        'An autoimmune disease: gluten damages the gut. Crumbs count too, so a separate board, pan and fryer oil.',
      examples: GLUTEN_FOODS_EN,
    },
  },
  GLUTEN_SENSITIVITY: {
    nl: {
      about:
        'Klachten van gluten of tarwe zonder coeliakie of allergie. Vaak minder streng: vraag de gast of sporen een probleem zijn.',
      examples: GLUTEN_FOODS_NL,
    },
    en: {
      about:
        'Complaints from gluten or wheat without coeliac disease or an allergy. Often less strict: ask whether traces matter.',
      examples: GLUTEN_FOODS_EN,
    },
  },
  GLUTEN_WHEAT: {
    nl: {
      about:
        'Allergie voor eiwit uit tarwe. Spelt en khorasantarwe (kamut) zijn ook tarwe. Rogge, gerst en haver zijn geen tarwe.',
      examples: [
        'brood, pizza, pasta',
        'couscous, bulgur, seitan',
        'paneermeel en beslag',
        'bloem in sauzen en soep',
        'sojasaus (meestal met tarwe)',
        'spelt, khorasantarwe',
      ],
    },
    en: {
      about:
        'An allergy to wheat protein. Spelt and khorasan wheat (kamut) are wheat too. Rye, barley and oats are not wheat.',
      examples: [
        'bread, pizza, pasta',
        'couscous, bulgur, seitan',
        'breadcrumbs and batter',
        'flour in sauces and soups',
        'soy sauce (usually with wheat)',
        'spelt, khorasan wheat',
      ],
    },
  },
  COW_MILK_ALLERGY: {
    nl: {
      about:
        'Allergie voor het eiwit in melk. Lactosevrije melk is óók niet goed, en geiten- en schapenmelk meestal ook niet.',
      examples: MILK_FOODS_NL,
    },
    en: {
      about:
        "An allergy to milk protein. Lactose-free milk is not safe either, and goat's and sheep's milk usually aren't.",
      examples: MILK_FOODS_EN,
    },
  },
  LACTOSE_INTOLERANCE: {
    nl: {
      about:
        'De darm verteert melksuiker slecht: buikklachten, geen allergische reactie. Lactosevrij is wel goed. Harde oude kaas bevat bijna geen lactose.',
      examples: [
        'melk, room, roomijs',
        'yoghurt, kwark, verse en zachte kaas',
        'roomsaus, puree, soep',
        'pudding, chocolademelk, gebak',
      ],
    },
    en: {
      about:
        'The gut digests milk sugar poorly: stomach complaints, no allergic reaction. Lactose-free is fine. Hard aged cheese has hardly any lactose.',
      examples: [
        'milk, cream, ice cream',
        'yoghurt, quark, fresh and soft cheese',
        'cream sauce, mash, soup',
        'custard, chocolate milk, pastries',
      ],
    },
  },
  EGGS: {
    nl: {
      about: 'Allergie voor eiwit uit ei, ook als het ei verhit is.',
      examples: [
        'mayonaise, aioli, hollandaise, bearnaise',
        'verse pasta en eiernoedels',
        'paneerlaag, beslag',
        'gebak, meringue, tiramisu',
        'eistrijksel op brood',
        'gehakt (als bindmiddel)',
      ],
    },
    en: {
      about: 'An allergy to egg protein, also when the egg is cooked.',
      examples: [
        'mayonnaise, aioli, hollandaise, béarnaise',
        'fresh pasta and egg noodles',
        'breading, batter',
        'pastries, meringue, tiramisu',
        'egg wash on bread',
        'meatballs and burgers (as a binder)',
      ],
    },
  },
  PEANUTS: {
    nl: {
      about:
        'Pinda is een peulvrucht, geen noot. Kan heel ernstig zijn (anafylaxie): sporen tellen ook.',
      examples: [
        'pindakaas, satésaus',
        'pinda-olie',
        'Aziatische gerechten (pad thai, gado-gado)',
        'notenmix, muesli',
        'koek en chocolade',
      ],
    },
    en: {
      about: 'Peanut is a legume, not a nut. Can be very severe (anaphylaxis): traces count too.',
      examples: [
        'peanut butter, satay sauce',
        'peanut oil',
        'Asian dishes (pad thai, gado-gado)',
        'nut mixes, muesli',
        'biscuits and chocolate',
      ],
    },
  },
  NUTS: {
    nl: {
      about:
        'Allergie voor noten van bomen: amandel, hazelnoot, walnoot, cashew, pecan, paranoot, pistache, macadamia. Kan ernstig zijn.',
      examples: [
        'marsepein, frangipane (amandel)',
        'hazelnootpasta, praline',
        'pesto (vaak cashew)',
        'curry en roerbak (cashew)',
        'baklava, granola',
        'notenolie, amandelmelk',
      ],
    },
    en: {
      about:
        'An allergy to tree nuts: almond, hazelnut, walnut, cashew, pecan, Brazil nut, pistachio, macadamia. Can be severe.',
      examples: [
        'marzipan, frangipane (almond)',
        'hazelnut spread, praline',
        'pesto (often cashew)',
        'curry and stir-fry (cashew)',
        'baklava, granola',
        'nut oil, almond milk',
      ],
    },
  },
  NUTS_HAZELNUT: {
    nl: {
      about: NUT_NL,
      examples: ['hazelnootpasta, praline', 'gebak en ijs', 'dukkah', 'hazelnootlikeur'],
    },
    en: {
      about: NUT_EN,
      examples: [
        'hazelnut spread, praline',
        'pastries and ice cream',
        'dukkah',
        'hazelnut liqueur',
      ],
    },
  },
  NUTS_WALNUT: {
    nl: {
      about: NUT_NL,
      examples: ['walnotenbrood', 'salades', 'worteltaart, brownies', 'baklava'],
    },
    en: { about: NUT_EN, examples: ['walnut bread', 'salads', 'carrot cake, brownies', 'baklava'] },
  },
  NUTS_ALMOND: {
    nl: {
      about: NUT_NL,
      examples: ['marsepein, frangipane', 'amandelmelk', 'macarons, amaretti', 'romesco'],
    },
    en: {
      about: NUT_EN,
      examples: ['marzipan, frangipane', 'almond milk', 'macarons, amaretti', 'romesco'],
    },
  },
  NUTS_CASHEW: {
    nl: { about: NUT_NL, examples: ['curry en roerbak', 'pesto', 'vegan kaas en roomsaus'] },
    en: {
      about: NUT_EN,
      examples: ['curry and stir-fry', 'pesto', 'vegan cheese and cream sauce'],
    },
  },
  NUTS_PISTACHIO: {
    nl: { about: NUT_NL, examples: ['baklava', 'pistache-ijs', 'mortadella', 'gebak'] },
    en: { about: NUT_EN, examples: ['baklava', 'pistachio ice cream', 'mortadella', 'pastries'] },
  },
  NUTS_PECAN: {
    nl: { about: NUT_NL, examples: ['pecantaart', 'granola', 'brownies, koek'] },
    en: { about: NUT_EN, examples: ['pecan pie', 'granola', 'brownies, cookies'] },
  },
  NUTS_BRAZIL: {
    nl: { about: NUT_NL, examples: ['notenmix', 'muesli', 'chocolade'] },
    en: { about: NUT_EN, examples: ['nut mixes', 'muesli', 'chocolate'] },
  },
  NUTS_MACADAMIA: {
    nl: { about: NUT_NL, examples: ['koekjes', 'notenmix', 'gebak'] },
    en: { about: NUT_EN, examples: ['cookies', 'nut mixes', 'pastries'] },
  },
  FISH: {
    nl: {
      about: 'Allergie voor vis. Ook bouillon en sauzen van vis tellen.',
      examples: [
        'ansjovis (caesardressing, tapenade, pizza)',
        'worcestersaus',
        'vissaus (Aziatisch)',
        'surimi, kuit',
        'dashi, visbouillon',
      ],
    },
    en: {
      about: 'An allergy to fish. Fish stock and sauces count too.',
      examples: [
        'anchovy (Caesar dressing, tapenade, pizza)',
        'Worcestershire sauce',
        'fish sauce (Asian)',
        'surimi, roe',
        'dashi, fish stock',
      ],
    },
  },
  CRUSTACEANS: {
    nl: {
      about:
        'Allergie voor schaaldieren. Kan ernstig zijn. Ook frituurvet waarin ze gebakken zijn.',
      examples: [
        'garnaal, krab, kreeft, langoustine',
        'kroepoek',
        'garnalenpasta (sambal terasi)',
        'bisque, paella, sushi',
      ],
    },
    en: {
      about: 'An allergy to crustaceans. Can be severe. Also fryer oil they were fried in.',
      examples: [
        'shrimp, crab, lobster, langoustine',
        'prawn crackers',
        'shrimp paste',
        'bisque, paella, sushi',
      ],
    },
  },
  MOLLUSCS: {
    nl: {
      about: 'Allergie voor weekdieren: schelpdieren, inktvissen en slakken.',
      examples: [
        'mossel, oester, sint-jakobsschelp',
        'inktvis, calamari, octopus',
        'slakken',
        'oestersaus',
      ],
    },
    en: {
      about: 'An allergy to molluscs: shellfish, squid and snails.',
      examples: ['mussel, oyster, scallop', 'squid, calamari, octopus', 'snails', 'oyster sauce'],
    },
  },
  SOYBEANS: {
    nl: {
      about: 'Allergie voor soja, een peulvrucht.',
      examples: [
        'sojasaus, ketjap, miso',
        'tofu, tempeh, edamame',
        'sojamelk',
        'vleesvervangers',
        'sojalecithine (chocolade)',
      ],
    },
    en: {
      about: 'An allergy to soy, a legume.',
      examples: [
        'soy sauce, kecap, miso',
        'tofu, tempeh, edamame',
        'soy milk',
        'meat substitutes',
        'soy lecithin (chocolate)',
      ],
    },
  },
  CELERY: {
    nl: {
      about: 'Allergie voor selderij: knol, steel, blad en zaad.',
      examples: ['bouillon en fond', 'soep en sauzen', 'selderijzout, kruidenmix', 'salades'],
    },
    en: {
      about: 'An allergy to celery: root, stalk, leaf and seed.',
      examples: ['stock and broth', 'soups and sauces', 'celery salt, spice mixes', 'salads'],
    },
  },
  MUSTARD: {
    nl: {
      about: 'Allergie voor mosterd, ook mosterdzaad en -poeder.',
      examples: ['dressing en vinaigrette', 'mayonaise', 'marinades', 'curry, piccalilly'],
    },
    en: {
      about: 'An allergy to mustard, also mustard seed and powder.',
      examples: ['dressing and vinaigrette', 'mayonnaise', 'marinades', 'curry, piccalilli'],
    },
  },
  SESAME: {
    nl: {
      about: 'Allergie voor sesam. Kan ernstig zijn.',
      examples: [
        'tahin, hummus',
        'sesamolie',
        'broodjes met sesam',
        'sushi, Aziatische sauzen',
        'za’atar, halva',
      ],
    },
    en: {
      about: 'An allergy to sesame. Can be severe.',
      examples: [
        'tahini, hummus',
        'sesame oil',
        'sesame buns',
        'sushi, Asian sauces',
        'za’atar, halva',
      ],
    },
  },
  LUPIN: {
    nl: {
      about: 'Allergie voor lupine, een peulvrucht. Komt vaker voor bij pinda-allergie.',
      examples: ['lupinemeel in brood en gebak', 'glutenvrije producten', 'vleesvervangers'],
    },
    en: {
      about: 'An allergy to lupin, a legume. More common with a peanut allergy.',
      examples: ['lupin flour in bread and pastries', 'gluten-free products', 'meat substitutes'],
    },
  },
  SULPHITES: {
    nl: {
      about: 'Overgevoeligheid, vooral bij mensen met astma. Kan een astma-aanval geven.',
      examples: [
        'wijn, wijnazijn',
        'gedroogd fruit (abrikoos)',
        'voorgebakken aardappel',
        'jam, siroop',
      ],
    },
    en: {
      about: 'A sensitivity, mostly in people with asthma. Can set off an asthma attack.',
      examples: [
        'wine, wine vinegar',
        'dried fruit (apricot)',
        'pre-cooked potato products',
        'jam, syrup',
      ],
    },
  },
  GLUTEN: {
    nl: {
      about:
        'Eerder ingevoerd zonder soort. Vraag de gast wat het is; de keuken controleert streng.',
      examples: GLUTEN_FOODS_NL,
    },
    en: {
      about:
        'Entered earlier without a kind. Ask the guest what it is; the kitchen checks strictly.',
      examples: GLUTEN_FOODS_EN,
    },
  },
  MILK: {
    nl: {
      about:
        'Eerder ingevoerd zonder soort. Vraag de gast wat het is; de keuken controleert streng.',
      examples: MILK_FOODS_NL,
    },
    en: {
      about:
        'Entered earlier without a kind. Ask the guest what it is; the kitchen checks strictly.',
      examples: MILK_FOODS_EN,
    },
  },
  HAND_APPLE: {
    nl: {
      about: `${HAND_NL} Vaak alleen rauw een probleem (hooikoorts).`,
      examples: ['appelmoes, appelsap, cider', 'appeltaart', 'appelazijn', 'chutney'],
    },
    en: {
      about: `${HAND_EN} Often only raw apple (hay fever).`,
      examples: ['apple sauce, apple juice, cider', 'apple pie', 'cider vinegar', 'chutney'],
    },
  },
  HAND_STONE_FRUIT: {
    nl: {
      about: HAND_NL,
      examples: ['perzik, kers, pruim, abrikoos', 'jam, sap, smoothie', 'desserts'],
    },
    en: {
      about: HAND_EN,
      examples: ['peach, cherry, plum, apricot', 'jam, juice, smoothie', 'desserts'],
    },
  },
  HAND_KIWI: {
    nl: { about: HAND_NL, examples: ['fruitsalade', 'smoothie', 'desserts'] },
    en: { about: HAND_EN, examples: ['fruit salad', 'smoothie', 'desserts'] },
  },
  HAND_CARROT: {
    nl: {
      about: HAND_NL,
      examples: ['bouillon en soep', 'saus (soffritto)', 'salade', 'worteltaart'],
    },
    en: {
      about: HAND_EN,
      examples: ['stock and soup', 'sauce base (soffritto)', 'salad', 'carrot cake'],
    },
  },
  HAND_TOMATO: {
    nl: { about: HAND_NL, examples: ['tomatensaus, pizza', 'ketchup', 'soep, salsa', 'chutney'] },
    en: { about: HAND_EN, examples: ['tomato sauce, pizza', 'ketchup', 'soup, salsa', 'chutney'] },
  },
  HAND_LEGUMES: {
    nl: {
      about: `${HAND_NL} Familie van pinda, soja en lupine.`,
      examples: [
        'hummus, falafel',
        'linzen, bonen, erwten',
        'erwteneiwit in vleesvervangers',
        'kikkererwtenmeel',
      ],
    },
    en: {
      about: `${HAND_EN} Same family as peanut, soy and lupin.`,
      examples: [
        'hummus, falafel',
        'lentils, beans, peas',
        'pea protein in meat substitutes',
        'gram flour',
      ],
    },
  },
  HAND_BUCKWHEAT: {
    nl: {
      about: `${HAND_NL} Kan ernstig zijn.`,
      examples: ['soba-noedels', 'galettes, boekweitpannenkoek', 'poffertjes', 'glutenvrij brood'],
    },
    en: {
      about: `${HAND_EN} Can be severe.`,
      examples: ['soba noodles', 'galettes, buckwheat pancakes', 'poffertjes', 'gluten-free bread'],
    },
  },
  HAND_POPPY_SEED: {
    nl: { about: HAND_NL, examples: ['maanzaadbroodjes', 'gebak', 'dressing'] },
    en: { about: HAND_EN, examples: ['poppy seed rolls', 'pastries', 'dressing'] },
  },
  HAND_SUNFLOWER_SEED: {
    nl: { about: HAND_NL, examples: ['zonnebloempitten in brood', 'salade', 'muesli, pittenmix'] },
    en: { about: HAND_EN, examples: ['sunflower seeds in bread', 'salads', 'muesli, seed mixes'] },
  },
  HAND_RED_MEAT: {
    nl: {
      about: `${HAND_NL} Ontstaat na een tekenbeet; de reactie komt vaak pas 3 tot 6 uur na het eten.`,
      examples: ['rund, varken, lam, wild', 'gelatine', 'vleesbouillon', 'soms melk'],
    },
    en: {
      about: `${HAND_EN} Starts after a tick bite; the reaction often comes 3 to 6 hours after eating.`,
      examples: ['beef, pork, lamb, game', 'gelatine', 'meat stock', 'sometimes milk'],
    },
  },
};

export const allergyInfo = (key: string, lang: Lang): AllergyInfo | undefined =>
  ALLERGY_INFO[key]?.[lang];
