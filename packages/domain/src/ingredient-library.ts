/**
 * A built-in list of ingredients and the allergens they usually contain, so an owner who types
 * "couscous" gets gluten filled in. It only ever adds allergens: a product that differs (a
 * gluten-free couscous) is checked on its label and confirmed by hand. It is never a reason to
 * call anything safe.
 */
import { DEFAULT_TAXONOMY, allergenMatches, type AllergenCode } from './allergens.js';

const CODES = {
  G: 'GLUTEN',
  W: 'GLUTEN_WHEAT',
  SP: 'GLUTEN_SPELT',
  KA: 'GLUTEN_KAMUT',
  R: 'GLUTEN_RYE',
  B: 'GLUTEN_BARLEY',
  O: 'GLUTEN_OATS',
  M: 'MILK',
  E: 'EGGS',
  F: 'FISH',
  C: 'CRUSTACEANS',
  MO: 'MOLLUSCS',
  P: 'PEANUTS',
  S: 'SOYBEANS',
  N: 'NUTS',
  AL: 'NUTS_ALMOND',
  HA: 'NUTS_HAZELNUT',
  WA: 'NUTS_WALNUT',
  CA: 'NUTS_CASHEW',
  PE: 'NUTS_PECAN',
  BR: 'NUTS_BRAZIL',
  PI: 'NUTS_PISTACHIO',
  MA: 'NUTS_MACADAMIA',
  CE: 'CELERY',
  MU: 'MUSTARD',
  SE: 'SESAME',
  SU: 'SULPHITES',
  L: 'LUPIN',
} as const;
type Short = keyof typeof CODES;

/**
 * [names, contains, may contain]. Names are Dutch and English, separated by "|". Codes are the
 * short ones above, separated by spaces. An entry with no codes is there to beat a shorter name
 * inside it: "kokosmelk" is not milk, "bloemkool" is not flour.
 */
const DATA: [string, string, string?][] = [
  // ── Granen, meel en zetmeel ──
  [
    'tarwe|wheat|tarwebloem|tarwemeel|bloem|patentbloem|bakmeel|zelfrijzend bakmeel|meel|flour|wheat flour|plain flour|self raising flour|tarwezetmeel|wheat starch|tarwekiemen|tarwezemelen|zemelen|bran',
    'W',
  ],
  ['volkoren|volkorenmeel|wholemeal|whole wheat|whole grain', 'W'],
  ['spelt|speltbloem|speltmeel|dinkel|speltvlokken', 'SP'],
  ['kamut|khorasan', 'KA'],
  ['rogge|rye|roggemeel|roggebloem|roggevlokken', 'R'],
  [
    'gerst|barley|gort|parelgort|pearl barley|gerstemout|mout|malt|moutextract|malt extract|moutstroop|maltodextrine uit gerst',
    'B',
  ],
  [
    'haver|oats|oat|havermout|oatmeal|havervlokken|oat flakes|rolled oats|havermeel|oat flour|haverzemelen|oat bran|granola|muesli',
    'O',
  ],
  [
    'couscous|parelcouscous|pearl couscous|bulgur|bulghur|freekeh|farro|emmer|einkorn|griesmeel|gries|semolina|durum|durumtarwe|durum wheat|seitan|tarwegluten|gluten|wheat gluten|tabouleh|tabbouleh',
    'W',
  ],
  [
    'maizena|maiszetmeel|cornstarch|corn starch|maismeel|cornmeal|polenta|maisbloem|rijstmeel|rice flour|rijstebloem|aardappelzetmeel|aardappelmeel|potato starch|tapiocameel|tapioca|kikkererwtenmeel|gram flour|besan|boekweit|boekweitmeel|buckwheat|quinoa|amarant|amaranth|gierst|millet|teff|sorghum|kokosmeel|coconut flour|eetbare bloem|eetbare bloemen|edible flower|edible flowers|bloemkool|cauliflower|courgettebloem|courgette flower|bloemkoolrijst',
    '',
  ],
  ['amandelmeel|almond flour|amandelpoeder|ground almonds|amandelschaafsel', 'AL'],
  ['sojameel|soy flour|soja eiwit|soy protein', 'S'],
  ['lupine|lupin|lupinemeel|lupin flour|lupinebonen', 'L'],
  [
    'maltodextrine|dextrose|glucosestroop|glucose syrup|zetmeel|starch|tapiocazetmeel|tapioca starch|pijlwortel|arrowroot',
    '',
  ],

  // ── Pasta en noedels ──
  [
    'pasta|spaghetti|spaghettini|macaroni|penne|fusilli|farfalle|rigatoni|linguine|fettuccine|pappardelle|lasagne|lasagnebladen|lasagna|cannelloni|conchiglie|orecchiette|orzo|risoni|vermicelli|bucatini|paccheri|tortiglioni|gnocchetti|pastina|ditalini|casarecce|trofie',
    'W',
  ],
  [
    'verse pasta|fresh pasta|eierpasta|egg pasta|tagliatelle|tagliolini|ravioli|tortellini|tortelloni|agnolotti|cappelletti|mezzelune',
    'W E',
  ],
  ['gnocchi', 'W', 'E'],
  ['noedels|noodles|ramen|udon|soba|lamian|hokkien', 'W'],
  ['mie|eiermie|egg noodles|eiernoedels|bami|mihoen goreng', 'W E'],
  [
    'rijstnoedels|rice noodles|rijstvermicelli|rice vermicelli|mihoen|glasnoedels|glass noodles|glass vermicelli|pho noedels|rijstpapier|rice paper|shirataki|kelp noodles|courgetti|zucchini noodles',
    '',
  ],
  [
    'wontonvel|wonton wrappers|loempiavel|spring roll pastry|gyozavel|dumpling wrappers|dim sum',
    'W',
  ],

  // ── Brood en deeg ──
  [
    'brood|bread|stokbrood|baguette|ciabatta|focaccia|pistolet|bolletje|broodje|broodjes|bun|buns|bol|witbrood|bruinbrood|volkorenbrood|meergranenbrood|desembrood|zuurdesem|sourdough|toast|toastbrood|casinobrood|boerenbrood|landbrood|flatbread|platbrood|pita|pitabrood|pide|turks brood|lavash|bagel|bagels|ciabattabol|hamburgerbroodje|burger bun|hotdogbroodje|panini|sandwich|tosti|crostini|bruschetta|crackers|cracker|knackebrod|knäckebröd|matze|matzo|grissini|soepstengels|breadsticks|beschuit|rusk|kaiserbroodje|kaiser roll|krentenbol|krentenbrood|suikerbrood',
    'W',
  ],
  ['roggebrood|pumpernickel|ontbijtkoek|kruidkoek|peperkoek', 'R W'],
  ['speltbrood|spelt bread', 'SP'],
  ['naan|naanbrood|chapati|roti|paratha', 'W', 'M'],
  ['tortilla|wrap|wraps|tortillawrap|burrito|quesadilla|fajita', 'W'],
  [
    'maistortilla|corn tortilla|taco shell|taco shells|tacoschelp|tortillachips|tortilla chips|nachos|nacho chips|totopos',
    '',
  ],
  ['brioche|briochebroodje|brioche bun|challe|challah', 'W E M'],
  [
    'croissant|croissants|pain au chocolat|chocoladebroodje|danish|deens gebak|koffiebroodje',
    'W M E',
  ],
  [
    'paneermeel|broodkruim|broodkruimels|breadcrumbs|panko|paneer meel|gepaneerd|breaded|crouton|croutons|kruimels',
    'W',
  ],
  [
    'bladerdeeg|puff pastry|filodeeg|filo|phyllo|yufka|brickdeeg|feuilles de brick|pizzadeeg|pizza dough|pizzabodem|pizza|pizza base|broodeeg|deeg|dough|gist deeg|kruimeldeeg|zanddeeg|shortcrust|shortcrust pastry|taartdeeg|pastry|pate brisee|pâte brisée|pâte sucrée|pate sucree',
    'W',
    'M E',
  ],
  ['beslag|batter|tempurabeslag|tempura|frituurbeslag|beignet|beignets', 'W', 'E M'],
  [
    'pannenkoek|pannenkoeken|pancake|pancakes|poffertjes|crêpe|crepe|crêpes|crepes|flensje|flensjes|wafel|wafels|waffle|waffles|blini|blinis|yorkshire pudding|clafoutis|dutch baby',
    'W M E',
  ],
  ['galette|boekweitpannenkoek|buckwheat crepe', 'E M', 'W'],

  // ── Koek, gebak en zoet ──
  [
    'koek|koekje|koekjes|biscuit|biscuits|cookie|cookies|speculaas|speculoos|stroopwafel|stroopwafels|kletskop|kletskoppen|roomboterkoek|boterkoek|shortbread|zandkoek|zandkoekjes|eierkoek|lange vingers|lange vinger|ladyfingers|savoiardi|digestive|digestives|graham cracker|oreo|bastogne|lotus koekjes',
    'W M',
    'E',
  ],
  [
    'cake|taart|gebak|muffin|muffins|cupcake|cupcakes|brownie|brownies|cheesecake|kwarktaart|appeltaart|vlaai|tompouce|tompoes|soes|soesjes|profiterole|profiteroles|eclair|eclairs|bossche bol|moorkop|bokkenpootjes|madeleine|madeleines|financier|biscuitdeeg|sponge cake|lange vingers|bananenbrood|banana bread|carrot cake|worteltaart|cantuccini|biscotti|macaron|macarons',
    'W M E',
  ],
  [
    'amandelspijs|spijs|marsepein|marzipan|frangipane|frangipanevulling|amaretti|amaretto|bitterkoekje|bitterkoekjes|cantuccini|almond paste',
    'AL E',
  ],
  [
    'nougat|nougatine|praline|praliné|pralines|gianduja|gianduia|nutella|hazelnootpasta|chocoladepasta|hazelnut spread|chocolate spread',
    'HA M',
    'N S',
  ],
  [
    'chocolade|chocolate|pure chocolade|dark chocolate|chocoladeschilfers|chocolate chips|couverture|callets|chocoladehagel|hagelslag|cacao massa',
    'S',
    'M N',
  ],
  [
    'melkchocolade|milk chocolate|witte chocolade|white chocolate|chocolademelk|warme chocolademelk|hot chocolate',
    'M S',
    'N',
  ],
  ['cacao|cacaopoeder|cocoa|cocoa powder|cacaoboter|cocoa butter|cacaonibs|cocoa nibs', ''],
  ['ijs|ijsje|roomijs|ice cream|gelato|vanilleijs|softijs|parfait|semifreddo', 'M E'],
  ['sorbet|sorbetijs|waterijs|granita', ''],
  ['meringue|schuimpje|schuimpjes|pavlova|merengue|eiwitschuim|italiaanse meringue', 'E'],
  [
    'custard|vla|vanillevla|banketbakkersroom|pastry cream|crème pâtissière|creme patissiere|crème brûlée|creme brulee|crème anglaise|creme anglaise|vanillesaus|pudding|griesmeelpudding|bavarois|panna cotta|pannacotta|tiramisu|zabaglione|sabayon|mousse|chocolademousse|chocolate mousse',
    'M E',
  ],
  [
    'toffee|karamel|caramel|karamelsaus|caramel sauce|salted caramel|dulce de leche|fudge|karamelsiroop',
    'M',
  ],
  [
    'suiker|sugar|basterdsuiker|poedersuiker|rietsuiker|honing|honey|ahornsiroop|maple syrup|agavesiroop|stroop|siroop|vanille|vanilla|vanillesuiker|vanille extract|gelatine|gelatin|agar agar|bakpoeder|baking powder|baksoda|baking soda|gist|yeast|zout|salt|peper|pepper',
    '',
  ],
  ['oblaat|ouwel|wafer|ijshoorntje|ijswafel|cone', 'W'],
  [
    'kruidnoten|pepernoten|taai taai|stroopkoek|appelflap|oliebol|oliebollen|donut|donuts|doughnut|churro|churros|berliner|bol met room',
    'W',
    'M E',
  ],

  // ── Zuivel ──
  [
    'melk|milk|volle melk|halfvolle melk|magere melk|karnemelk|buttermilk|koffiemelk|evaporated milk|gecondenseerde melk|condensed milk|melkpoeder|milk powder|milchreis|rijstepap|rice pudding',
    'M',
  ],
  ['lactosevrije melk|lactose free milk|lactosevrij|lactose free', 'M'],
  [
    'boter|butter|roomboter|ongezouten boter|gezouten boter|klarige boter|geklaarde boter|clarified butter|ghee|beurre noisette|bruine boter|brown butter|kruidenboter|herb butter|beurre blanc|beurre blanc saus',
    'M',
  ],
  [
    'room|cream|slagroom|whipped cream|kookroom|cooking cream|zure room|sour cream|crème fraîche|creme fraiche|crème double|double cream|single cream|crème|creme|chantilly|room saus|roomsaus|cream sauce',
    'M',
  ],
  [
    'yoghurt|yogurt|griekse yoghurt|greek yogurt|kwark|quark|skyr|kefir|labneh|hangop|tzatziki|raita|lassi|vla|mascarpone|ricotta|cottage cheese|hüttenkäse|huttenkase|monchou|roomkaas|cream cheese|philadelphia|smeerkaas|zuivel|dairy|wei|whey|weipoeder|whey powder|caseine|casein|caseïnaat|lactose',
    'M',
  ],
  [
    'kaas|cheese|geitenkaas|goat cheese|schapenkaas|sheep cheese|gouda|edammer|edam|leerdammer|maasdammer|oude kaas|jonge kaas|belegen kaas|parmezaan|parmezaanse kaas|parmesan|parmigiano|parmigiano reggiano|grana padano|pecorino|mozzarella|buffelmozzarella|burrata|stracciatella|feta|halloumi|brie|camembert|roquefort|gorgonzola|blauwe kaas|blue cheese|stilton|cheddar|gruyère|gruyere|emmentaler|emmental|comté|comte|raclette|fontina|taleggio|manchego|provolone|scamorza|boerenkaas|paneer|queso|kaassaus|cheese sauce|fonduekaas|fondue|kaasfondue|geraspte kaas|grated cheese|parmesan crisp|kaaskoekje|kaasstengel|kaasstengels|cheese straws',
    'M',
  ],
  [
    'vegan kaas|vegan cheese|plantaardige kaas|vegan boter|plantaardige boter|margarine|halvarine|bak en braad|frituurvet|frituurolie|olie|oil|olijfolie|olive oil|zonnebloemolie|sunflower oil|rapeseed oil|raapzaadolie|koolzaadolie|canola|truffelolie|truffle oil|kokosyoghurt|coconut yogurt|bloemen|flowers|tomatenpasta|fondant|fondant icing|oesterzwam|oesterzwammen|oyster mushroom|oyster mushrooms|nootmuskaat|muskaatnoot|nutmeg|kastanje|kastanjes|chestnut|chestnuts|rijstwafel|rijstwafels|rice cake|rice cakes|gemberbier|ginger beer|ginger ale',
    '',
  ],
  ['chocolate fondant|fondant au chocolat|moelleux|lava cake', 'W M E'],
  ['bechamel|béchamel|bechamelsaus|white sauce|witte saus|mornay|mornaysaus|kaassaus', 'M W'],
  ['hollandaise|hollandaisesaus|bearnaise|béarnaise|bearnaisesaus|béarnaisesaus|mousseline', 'E M'],
  [
    'mayonaise|mayonnaise|mayo|fritessaus|aioli|aïoli|remouladesaus|remoulade|tartaarsaus|tartare sauce|tartar sauce|cocktailsaus|cocktail sauce|whiskeysaus|knoflooksaus|garlic sauce|caesar dressing|caesardressing|ravigote|sauce gribiche',
    'E MU',
  ],
  [
    'eiwit|egg white|eiwitten|egg whites|eidooier|eigeel|egg yolk|egg yolks|dooier|dooiers|ei|eieren|egg|eggs|eggs benedict|eggs royale|scrambled eggs|roerei|omelet|omelette|frittata|tortilla de patatas|spaanse tortilla|quiche|eierkoek|gekookt ei|boiled egg|gepocheerd ei|poached egg|spiegelei|fried egg|kwarteleitjes|kwartelei|quail egg|quail eggs|eiersalade|egg salad|eipoeder|egg powder',
    'E',
  ],
  ['quiche|quiche lorraine', 'E M W'],

  // ── Vis, schaal- en weekdieren ──
  [
    'vis|fish|zalm|salmon|gerookte zalm|smoked salmon|tonijn|tuna|kabeljauw|cod|skrei|schelvis|haddock|koolvis|pollock|heek|hake|zeebaars|sea bass|zeebrasem|sea bream|dorade|tarbot|turbot|griet|brill|sole|zeetong|schol|plaice|schar|bot|flounder|forel|trout|makreel|mackerel|haring|herring|maatjes|maatjesharing|nieuwe haring|zure haring|rolmops|sardine|sardines|sardientjes|ansjovis|anchovy|anchovies|ansjovisfilet|paling|eel|gerookte paling|snoekbaars|pike perch|zander|meerval|catfish|pangasius|tilapia|zwaardvis|swordfish|heilbot|halibut|rog|skate|zeeduivel|monkfish|lotte|poon|gurnard|mul|red mullet|harder|mullet|wijting|whiting|kibbeling|lekkerbekje|vissticks|fish fingers|fish sticks|visfilet|vis filet|surimi|krabsticks|crab sticks|kaviaar|caviar|viskuit|roe|fish roe|tarama|taramasalata|zalmeitjes|ikura|tobiko|masago|bonito|katsuobushi|bonitovlokken|dashi|visbouillon|fish stock|visfond|fumet|vissaus|fish sauce|nam pla|nuoc mam|garum|colatura|bottarga|stokvis|bacalao|bacalhau|klipvis|sushi|sashimi|ceviche|carpaccio van tonijn|tonijnsalade|vitello tonnato|tonnato|tonnatosaus|bouillabaisse|vissoep|fish soup',
    'F',
  ],
  [
    'garnaal|garnalen|shrimp|shrimps|prawn|prawns|gamba|gambas|scampi|hollandse garnalen|grijze garnalen|noordzeegarnalen|tijgergarnalen|tiger prawns|langoustine|langoustines|kreeft|lobster|rivierkreeft|crayfish|krab|crab|krabvlees|crab meat|king crab|sneeuwkrab|spider crab|garnalenpasta|shrimp paste|trassi|terasi|belacan|kapi|garnalenkroket|garnalenkroepoek|kroepoek|prawn crackers|kreeftensoep|bisque|kreeftenbisque|lobster bisque|garnalencocktail|xo saus|xo sauce|gedroogde garnalen|dried shrimp|ebi',
    'C',
  ],
  [
    'mossel|mosselen|mussel|mussels|oester|oesters|oyster|oysters|oestersaus|oyster sauce|kokkel|kokkels|cockle|cockles|venusschelp|venusschelpen|vongole|clam|clams|scheermes|scheermessen|razor clam|sint jakobsschelp|sint-jakobsschelp|sint jakobsschelpen|coquille|coquilles|coquilles saint jacques|scallop|scallops|zeeoor|abalone|alikruik|alikruiken|wulk|wulken|whelk|zeeslak|inktvis|squid|calamaris|calamari|octopus|pulpo|sepia|zeekat|cuttlefish|inktvisinkt|squid ink|sepia inkt|slak|slakken|escargot|escargots|snails|zee egel|zee-egel|sea urchin|uni',
    'MO',
  ],
  ['oestersaus|oyster sauce', 'MO W', 'S'],
  [
    'kokosmelk|coconut milk|kokosroom|coconut cream|kokos|kokosnoot|coconut|geraspte kokos|desiccated coconut|kokosrasp|kokosolie|coconut oil|kokoswater|coconut water',
    '',
  ],

  // ── Noten, pinda's en zaden ──
  [
    'noot|noten|nut|nuts|notenmix|gemengde noten|mixed nuts|studentenhaver|trail mix|notenpasta|nut butter|notenkrokant|notencrunch|notenolie|nut oil|notenmelk|nut milk|notenboter',
    'N',
  ],
  [
    'amandel|amandelen|almond|almonds|amandelmelk|almond milk|amandelpasta|amandelboter|almond butter|amandelolie|almond oil|amandelschaafsel|flaked almonds|amandelspijs|amandelyoghurt|almond yogurt|romesco|romescosaus|ajo blanco|frangipane|picada|dukkah',
    'AL',
  ],
  [
    'hazelnoot|hazelnoten|hazelnut|hazelnuts|hazelnootolie|hazelnut oil|hazelnootpasta|hazelnootpraliné|frangelico|romesco|dukkah',
    'HA',
  ],
  ['dukkah', 'SE'],
  ['walnoot|walnoten|walnut|walnuts|walnotenolie|walnut oil|muhammara', 'WA'],
  [
    'cashew|cashewnoot|cashewnoten|cashews|cashewnut|cashew nuts|cashewpasta|cashew butter|cashewroom|cashew cream|cashewyoghurt',
    'CA',
  ],
  ['pecan|pecannoot|pecannoten|pecans|pecan nuts|pecan pie|pecantaart', 'PE'],
  ['paranoot|paranoten|brazil nut|brazil nuts', 'BR'],
  [
    'pistache|pistaches|pistachenoot|pistachenoten|pistachio|pistachios|pistachepasta|pistachio paste|baklava',
    'PI',
  ],
  ['macadamia|macadamianoot|macadamianoten|macadamia nuts', 'MA'],
  [
    "pinda|pindas|pinda s|pinda's|peanut|peanuts|pindakaas|peanut butter|pindasaus|satésaus|satesaus|saté|sate|satay|satay sauce|gado gado|gado-gado|pecel|bumbu kacang|seroendeng|katjang|arachide|apenootjes|nootjes|borrelnoten|cocktailnoten|pindaolie|peanut oil|arachideolie|pindaboter|grondnoot|groundnut|massaman|pad thai|pad thai saus",
    'P',
  ],
  ['satésaus|satesaus|saté|sate|satay|satay sauce|pindasaus', 'P', 'S W'],
  ['pijnboompit|pijnboompitten|pine nut|pine nuts|pignoli', ''],
  [
    "sesam|sesamzaad|sesamzaadjes|sesame|sesame seeds|sesamolie|sesame oil|geroosterde sesamolie|tahin|tahini|tahina|sesampasta|sesame paste|hummus|houmous|humus|baba ganoush|baba ghanoush|halva|halwa|furikake|gomasio|zaatar|za atar|za'atar|everything bagel seasoning|goma|gomadare",
    'SE',
  ],
  [
    'zonnebloempit|zonnebloempitten|sunflower seeds|pompoenpit|pompoenpitten|pumpkin seeds|lijnzaad|flaxseed|linseed|chiazaad|chia|chia seeds|hennepzaad|hemp seeds|maanzaad|poppy seeds',
    '',
  ],
  [
    'mosterd|mustard|dijon|dijonmosterd|dijon mustard|grove mosterd|wholegrain mustard|graanmosterd|mosterdzaad|mosterdzaadjes|mustard seed|mustard seeds|mosterdpoeder|mustard powder|mosterdsaus|mustard sauce|honingmosterd|honey mustard|honing mosterd dressing|piccalilly|piccalilli|zaanse mosterd|grove mosterd|mosterdsoep|vinaigrette|french dressing|franse dressing|mosterddressing',
    'MU',
  ],
  ['mosterdzaadolie|mustard oil|mosterdblad|mustard greens|mosterdkers', 'MU'],

  // ── Soja en peulvruchten ──
  [
    'soja|soy|soya|sojabonen|soybeans|soy beans|edamame|tofu|tahoe|tempeh|tempé|sojamelk|soy milk|sojadrink|sojayoghurt|soy yogurt|sojaroom|soy cream|sojasaus|soy sauce|ketjap|ketjap manis|kecap manis|kecap|shoyu|tamari|miso|misopasta|miso paste|natto|sojascheuten|yuba|sojalecithine|soy lecithin|lecithine|tvp|sojabrokjes|soy chunks|sojavlees|vegaburger|vegetarische burger|vegaburgers|vegetarisch gehakt|vegan gehakt',
    'S',
  ],
  [
    'sojasaus|soy sauce|ketjap|ketjap manis|kecap manis|kecap|shoyu|teriyaki|teriyakisaus|teriyaki sauce|ponzu|yakitori saus|yakitori sauce|unagi saus|eel sauce|tonkatsu saus|tonkatsu sauce|okonomiyaki saus|okonomi sauce|black bean sauce|zwarte bonensaus|gochujang|doenjang|doubanjiang|bulgogi saus|bulgogi marinade|ssamjang',
    'S W',
  ],
  ['tamari', 'S', 'W'],
  [
    'miso|misopasta|miso paste|witte miso|white miso|rode miso|red miso|misosoep|miso soup',
    'S',
    'B',
  ],
  [
    'hoisin|hoisinsaus|hoisin sauce|pekingeend saus|peking duck sauce|char siu|char siu saus|char siu sauce',
    'S W',
    'SE',
  ],
  [
    'sojascheuten|taugé|tauge|bean sprouts|kikkererwt|kikkererwten|chickpeas|linzen|lentils|bonen|beans|kidneybonen|kidney beans|zwarte bonen|black beans|witte bonen|cannellinibonen|bruine bonen|sperziebonen|green beans|tuinbonen|broad beans|erwten|erwtjes|peas|doperwten|kapucijners|spliterwten|split peas|mungbonen|mung beans|limabonen|lima beans|falafel',
    '',
  ],
  ['falafel', '', 'W SE'],
  ['lupinebonen|lupine bonen|lupini|lupin beans|lupineburger', 'L'],

  // ── Groente, kruiden, specerijen ──
  [
    'selderij|selderie|celery|bleekselderij|bleekselderij|celery stalk|celery stick|knolselderij|knolselder|celeriac|celery root|selderijzout|celery salt|selderijzaad|celery seed|selderijblad|celery leaves|snijselderij|soepselderij|soepgroente|soepgroenten|soup vegetables|mirepoix|soffritto|sofrito|bloody mary|celery juice|selderijsap|waldorfsalade|waldorf salad',
    'CE',
  ],
  [
    'bouillon|bouillonblokje|bouillonblokjes|stock cube|stock cubes|bouillonpoeder|stock powder|bouillonpasta|groentebouillon|vegetable stock|vegetable broth|kippenbouillon|chicken stock|chicken broth|runderbouillon|beef stock|beef broth|kalfsbouillon|veal stock|fond|kalfsfond|kippenfond|wildfond|groentefond|jus|jus de veau|demi glace|demi-glace|demiglace|glace de viande|bouillon de volaille|ramen bouillon|bone broth|juskorrels|gravy|gravy granules|vleesjus|maggi|maggi aroma|aromat|knorr',
    'CE',
  ],
  ['soep|soup|soepbasis|consomme|consommé|currypasta|curry paste', '', 'CE'],
  [
    'bouillon|bouillonblokje|bouillonblokjes|stock cube|stock cubes|bouillonpoeder|stock powder|juskorrels|gravy granules|gravy|maggi|maggi aroma|aromat|knorr|demi glace|demi-glace|demiglace',
    'CE',
    'W M S',
  ],
  [
    'rode currypasta|red curry paste|groene currypasta|green curry paste|gele currypasta|yellow curry paste|massaman currypasta|thaise currypasta|thai curry paste|tom yum pasta|tom yum paste|laksa pasta|laksa paste|rendang pasta|rendangpasta|sambal badjak|sambal goreng',
    'C F',
    'CE',
  ],
  [
    'kerriepoeder|kerrie|curry powder|currypoeder|garam masala|kruidenmix|kruidenmengsel|seasoning mix|spice mix|ras el hanout',
    '',
    'CE MU',
  ],
  [
    'knoflook|garlic|ui|uien|onion|onions|sjalot|sjalotten|shallot|shallots|prei|leek|wortel|wortelen|carrot|carrots|tomaat|tomaten|tomato|tomatoes|aardappel|aardappelen|potato|potatoes|paprika|bell pepper|courgette|zucchini|aubergine|eggplant|spinazie|spinach|sla|lettuce|rucola|arugula|komkommer|cucumber|champignon|champignons|mushroom|mushrooms|paddenstoel|paddenstoelen|rijst|rice|risottorijst|arborio|basmati|jasmijnrijst|sushirijst|sushi rice|wilde rijst|zilvervliesrijst|mais|maïs|corn|sweetcorn|venkel|fennel|biet|bieten|beetroot|rode biet|pastinaak|parsnip|pompoen|pumpkin|squash|butternut|asperge|asperges|asparagus|broccoli|spruitjes|brussels sprouts|boerenkool|kale|zuurkool|sauerkraut|witlof|chicory|andijvie|endive|radijs|radish|gember|ginger|chili|chilipeper|chilli|peterselie|parsley|basilicum|basil|koriander|coriander|cilantro|munt|mint|dille|dill|bieslook|chives|tijm|thyme|rozemarijn|rosemary|salie|sage|oregano|laurier|bay leaf|dragon|tarragon|kervel|chervil|citroen|lemon|limoen|lime|sinaasappel|orange|appel|apple|peer|pear|banaan|banana|aardbei|aardbeien|strawberry|strawberries|framboos|frambozen|raspberry|raspberries|blauwe bes|blauwe bessen|blueberries|avocado|mango|ananas|pineapple|olijf|olijven|olive|olives|kappertjes|capers|augurk|augurken|gherkin|gherkins|cornichon|cornichons|rozijn|rozijnen|raisins|krenten|currants|dadel|dadels|dates|vijg|vijgen|figs|kikkererwten|patat|friet|frites|fries|french fries|aardappelpuree|mashed potatoes|stamppot|rösti|rosti|kroket|kroketten|bitterbal|bitterballen',
    '',
  ],
  [
    'kroket|kroketten|bitterbal|bitterballen|kaassoufflé|kaassouffle|frikandel|frikandellen|loempia|loempia s|springroll|spring roll|spring rolls|kipnuggets|chicken nuggets|nuggets|schnitzel|wienerschnitzel|cordon bleu|kipschnitzel|vischnitzel|fish and chips|kibbeling|lekkerbekje|kipkorn|bamischijf|nasischijf|gehaktbal|gehaktballen|meatball|meatballs|hamburger|burger|slavink|saucijzenbroodje|worstenbroodje|sausage roll|bapao|dim sum',
    'W',
    'M E S CE MU',
  ],
  ['patat|friet|frites|fries|french fries|aardappelpuree|mashed potatoes|stamppot', '', 'M'],
  ['knoflookboter|garlic butter|kruidenboter|herb butter', 'M'],
  [
    'dadels|dates|rozijnen|raisins|gedroogde abrikozen|dried apricots|abrikozen gedroogd|gedroogd fruit|dried fruit|zongedroogde tomaten|sun dried tomatoes|gedroogde vijgen|dried figs|gedroogde pruimen|prunes|pruimen gedroogd|cranberries gedroogd|dried cranberries',
    'SU',
  ],
  [
    'wijn|wine|witte wijn|white wine|rode wijn|red wine|rosé|rose wine|mousserende wijn|sparkling wine|champagne|cava|prosecco|port|porto|sherry|madeira|marsala|vermout|vermouth|noilly prat|cognac|brandy|calvados|wijnazijn|wine vinegar|rode wijnazijn|red wine vinegar|witte wijnazijn|white wine vinegar|balsamico|balsamic|balsamico azijn|balsamic vinegar|balsamicoazijn|balsamico crème|balsamic glaze|sherryazijn|sherry vinegar|azijn|vinegar|ciderazijn|cider vinegar|cider|appelcider|mirin|shaoxing|shaoxing wijn|sake|rijstwijn|rice wine|kookwijn|cooking wine|sangria|glühwein|gluhwein|bisschopswijn|verjus|beurre blanc|wijnsaus|wine sauce|rode wijnsaus|red wine sauce',
    'SU',
  ],
  [
    'rijstazijn|rice vinegar|sushi azijn|sushi vinegar|natuurazijn|spirit vinegar|witte azijn|white vinegar|tafelazijn',
    '',
    'SU',
  ],
  ['moutazijn|malt vinegar', 'B', 'SU'],
  ['shaoxing|shaoxing wijn|shaoxing wine', 'SU W'],
  [
    'bier|beer|pils|pilsner|lager|ale|ipa|stout|porter|bokbier|tripel|dubbel|blond bier|witbier|weizen|weissbier|wheat beer|donker bier|dark beer|bierbeslag|beer batter|stoverij|carbonnade|vlaamse stoof',
    'B',
  ],
  ['witbier|weizen|weissbier|wheat beer|bierbeslag|beer batter', 'W B'],
  [
    'whisky|whiskey|bourbon|wodka|vodka|gin|rum|tequila|jenever|likeur|liqueur|grand marnier|cointreau|amaretto|baileys|kahlua|limoncello',
    '',
  ],
  ['baileys|irish cream|advocaat|eierlikeur|eggnog', 'M E'],
  ['advocaat|eierlikeur|eggnog', 'E'],
  ['amaretto', '', 'AL'],

  // ── Sauzen, dressings, kant-en-klaar ──
  [
    'worcestersaus|worcestershire|worcestershiresaus|worcestershire sauce|worcester sauce|lea perrins|lea & perrins',
    'F B',
    'CE SU',
  ],
  [
    'ketchup|tomatenketchup|tomato ketchup|curry ketchup|curryketchup|currysaus|tomatensaus|tomato sauce|passata|tomatenpuree|tomato paste|pastasaus|pasta sauce|marinara|arrabbiata|pomodoro|salsa|pico de gallo|guacamole|sweet chili saus|sweet chili sauce|sriracha|tabasco|harissa|sambal|sambal oelek|chilisaus|chili sauce|bbq saus|barbecuesaus|bbq sauce|barbecue sauce',
    '',
  ],
  [
    'bbq saus|barbecuesaus|bbq sauce|barbecue sauce|steaksaus|steak sauce|hp saus|hp sauce|brown sauce|jägersaus|jagersaus|champignonsaus|mushroom sauce|pepersaus|peppersauce|pepper sauce|peppercorn sauce|stroganoffsaus',
    '',
    'CE MU M W SU',
  ],
  [
    'pepersaus|peppersauce|pepper sauce|peppercorn sauce|champignonsaus|mushroom sauce|roomsaus|stroganoffsaus|stroganoff|bordelaise|sauce bordelaise|bearnaisesaus',
    'M',
    'CE W SU',
  ],
  [
    'pesto|pesto genovese|pesto alla genovese|basilicumpesto|basil pesto|pesto rosso|rode pesto|groene pesto|green pesto|pistou',
    'M',
    'N CA',
  ],
  ['tapenade|olijventapenade|olive tapenade', '', 'F'],
  [
    'caesarsalade|caesar salad|caesar dressing|caesardressing|salsa verde|anchoïade|anchoiade|bagna cauda|puttanesca|tonnato|vitello tonnato|tonnatosaus|remoulade',
    'F',
  ],
  ['caesarsalade|caesar salad', 'F E M W MU'],
  [
    'dressing|saladedressing|salad dressing|honing mosterd dressing|yoghurtdressing|yogurt dressing|ranch|ranch dressing|thousand island|duizend eilanden saus|knoflookdressing|caesar',
    'MU',
    'E M',
  ],
  [
    'yoghurtdressing|yogurt dressing|knoflooksaus|garlic sauce|ranch|ranch dressing|tzatziki|raita|joppiesaus|joppie|zigeunersaus|zigeuner saus|shoarmasaus|shoarma saus|kebabsaus|kebab sauce|fritessaus|frietsaus|curry saus|currysaus mayo',
    'E',
    'M MU',
  ],
  ['sushi|maki|nigiri|uramaki|california roll|temaki|onigiri', 'F', 'C S SE W'],
  ['tempura', 'W', 'E C F'],
  ['kroepoek|prawn crackers|krupuk', 'C'],
  ['kroepoek ikan|fish crackers|kroepoek ikan', 'F'],
  [
    'nasi|nasi goreng|bami goreng|nasi rames|babi pangang|foe yong hai|fu yong hai|kip ketjap|kip pangang|rendang|rendangsaus|atjar|seroendeng|gado gado|lontong|sajoer|sayur|sambal goreng boontjes',
    '',
    'S W P C F E SE',
  ],
  ['foe yong hai|fu yong hai|egg foo young', 'E', 'S W'],
  [
    'vegaburger|vegetarische burger|vegan burger|beyond burger|plantaardige burger|vegetarisch gehakt|vegan gehakt|vegaballetjes|vega schnitzel|vegetarische schnitzel|vegetarische kipstukjes|vegan kipstukjes|plantaardige kipstukjes|quorn',
    'S',
    'W E M CE MU L',
  ],
  ['quorn|mycoproteïne|mycoprotein', 'E', 'W M'],

  // ── Vlees en worst ──
  [
    'worst|worstje|worstjes|sausage|sausages|braadworst|bratwurst|rookworst|smoked sausage|knakworst|frankfurter|hotdog|hot dog|chorizo|salami|merguez|boerenworst|leverworst|liverwurst|bloedworst|black pudding|boudin|saucijs|saucijzen|chipolata|cervelaat|metworst|droge worst|fuet|nduja|mortadella|paté|pate|pâté|terrine|rillettes|leverpastei|liver pate|gehakt|minced meat|mince|gehaktbal|frikandel|kipworst|vleeswaren|cold cuts|ham|achterham|beenham|gekookte ham|rookvlees|kalkoenfilet|kipfilet beleg|boterhamworst|ontbijtspek|bacon|spek|spekjes|lardons|pancetta|prosciutto|parmaham|serranoham|jamon|jamón|bresaola|coppa|speck|cured ham|hamlap',
    '',
    'CE MU M S W SU',
  ],
  [
    'kip|chicken|kipfilet|chicken breast|kippendij|chicken thigh|kippenpoot|drumstick|kalkoen|turkey|eend|duck|eendenborst|duck breast|confit de canard|eendenbout|duck leg|parelhoen|guinea fowl|kwartel|quail|gans|goose|rund|beef|biefstuk|steak|entrecote|ribeye|rib eye|ossenhaas|tenderloin|bavette|flank steak|picanha|sukade|riblappen|runderwang|ossenstaart|oxtail|kalf|veal|kalfsvlees|kalfswang|kalfslever|calf liver|varken|pork|varkensvlees|varkenshaas|pork tenderloin|karbonade|pork chop|speklap|buikspek|pork belly|spare ribs|spareribs|ribs|pulled pork|lam|lamb|lamsrack|rack of lamb|lamsbout|leg of lamb|lamskotelet|lamb chop|lamsschouder|geit|goat|hert|venison|hertenbiefstuk|ree|reebok|everzwijn|wild boar|haas|hare|konijn|rabbit|fazant|pheasant|patrijs|partridge|duif|pigeon|lever|liver|kippenlever|chicken liver|zwezerik|sweetbreads|merg|bone marrow|tong|tongue|rundertong|kalfstong|krabbetjes|nieren|kidneys|foie gras|ganzenlever|eendenlever|tartaar|tartare|steak tartare|carpaccio|rosbief|roast beef|pulled beef|draadjesvlees|hachee|stoofvlees',
    '',
  ],
  [
    'tartaar|tartare|steak tartare|filet americain|americain|filet américain|ossenworst',
    '',
    'E MU CE',
  ],
  ['filet americain|americain|filet américain', 'E', 'MU CE'],
  [
    'hachee|draadjesvlees|stoofvlees|stoverij|carbonnade|vlaamse stoof|goulash|goulashsoep|bourguignon|boeuf bourguignon|coq au vin|ragout|ragù|ragu|bolognese|bolognesesaus|chili con carne|stroganoff|beef stroganoff|osso buco|ossobuco|blanquette|navarin|cassoulet|stoofpot|stew',
    '',
    'CE W M SU B',
  ],

  // ── Dranken en overig ──
  [
    'koffie|coffee|espresso|thee|tea|matcha|limonade|lemonade|frisdrank|cola|sap|juice|jus d orange|appelsap|sinaasappelsap|tonic|spa|water|bruiswater|sparkling water|ijsthee|iced tea|kombucha',
    '',
  ],
  [
    'latte|cappuccino|flat white|latte macchiato|koffie verkeerd|chai latte|milkshake|smoothie|frappé|frappe|frappuccino|chocomel|fristi|yoghurtdrank|karnemelk',
    'M',
  ],
  [
    'havermelk|oat milk|oatly|haverdrink|oat drink|haverroom|oat cream|haveryoghurt|oat yogurt',
    'O',
  ],
  ['rijstmelk|rice milk|rijstdrink|rice drink', ''],
  ['erwteneiwit|pea protein|erwtenmelk|pea milk', ''],
];

const FREE_FROM: [RegExp, AllergenCode[]][] = [
  // Gluten-free products still go through the label check; they only stop the gluten suggestion.
  [/\b(glutenvrij\w*|gluten free|glutenfree|gv|zonder gluten|gluten-free)\b/, ['GLUTEN']],
  [
    /\b(zuivelvrij\w*|melkvrij\w*|dairy free|zonder melk|zonder zuivel|vegan|veganistisch\w*|plantaardig\w*|plant based)\b/,
    ['MILK'],
  ],
  [/\b(eivrij\w*|egg free|zonder ei|zonder eieren|vegan|veganistisch\w*)\b/, ['EGGS']],
  [/\b(vegan|veganistisch\w*|plantaardig\w*|plant based)\b/, ['FISH', 'CRUSTACEANS', 'MOLLUSCS']],
  [/\b(notenvrij\w*|nut free|zonder noten)\b/, ['NUTS']],
  [/\b(sojavrij\w*|soy free|zonder soja)\b/, ['SOYBEANS']],
  [/\b(sulfietvrij\w*|sulphite free|sulfite free|zonder sulfiet\w*)\b/, ['SULPHITES']],
];

interface Entry {
  term: string;
  contains: AllergenCode[];
  mayContain: AllergenCode[];
}

/** Lower case, no accents, anything but letters and digits as one space. */
function words(s: string): string {
  return ` ${s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;
}

const codes = (s: string | undefined) =>
  (s ?? '')
    .split(' ')
    .filter(Boolean)
    .map((c) => CODES[c as Short]);

const ENTRIES: Entry[] = (() => {
  // The same name in two entries: one entry with both sets, so neither beats the other.
  const byTerm = new Map<string, Entry>();
  for (const [names, contains, may] of DATA) {
    for (const name of names.split('|')) {
      const term = words(name).trim();
      if (!term) continue;
      const e = byTerm.get(term) ?? { term, contains: [], mayContain: [] };
      e.contains = [...new Set([...e.contains, ...codes(contains)])];
      e.mayContain = [...new Set([...e.mayContain, ...codes(may)])];
      byTerm.set(term, e);
    }
  }
  return [...byTerm.values()];
})();

export interface LibraryMatch {
  contains: AllergenCode[];
  mayContain: AllergenCode[];
  /** The library names that matched, to show why ("couscous"). */
  matched: string[];
}

/**
 * What the library expects in an ingredient of this name. A name matches whole words ("volkoren
 * couscous") and, for names of four letters or more, the start or end of a Dutch compound
 * ("tarwebloem", "roomboter"). A longer match beats a shorter one inside it, so "kokosmelk" is
 * not milk. "Glutenvrij", "vegan" and the like drop those allergens from the suggestion.
 */
export function lookupIngredient(name: string): LibraryMatch {
  const text = words(name);
  const hits: { start: number; end: number; e: Entry }[] = [];
  for (const e of ENTRIES) {
    const exact = text.indexOf(` ${e.term} `);
    if (exact >= 0) {
      hits.push({ start: exact + 1, end: exact + 1 + e.term.length, e });
      continue;
    }
    if (e.term.length < 4 || e.term.includes(' ')) continue;
    // Part of a compound word: "tarwe|bloem", "room|boter", "geiten|kaas".
    for (const w of text.trim().split(' ')) {
      if (w.length <= e.term.length) continue;
      const at = w.startsWith(e.term) ? 0 : w.endsWith(e.term) ? w.length - e.term.length : -1;
      if (at < 0) continue;
      const start = text.indexOf(` ${w} `) + 1 + at;
      hits.push({ start, end: start + e.term.length, e });
    }
  }
  const kept = hits.filter(
    (h) =>
      !hits.some(
        (o) => o !== h && o.start <= h.start && o.end >= h.end && o.end - o.start > h.end - h.start,
      ),
  );
  const free = FREE_FROM.filter(([re]) => re.test(text)).flatMap(([, c]) => c);
  const keep = (c: AllergenCode) => !free.some((f) => allergenMatches(f, c, DEFAULT_TAXONOMY));
  const contains = [...new Set(kept.flatMap((h) => h.e.contains))].filter(keep);
  const mayContain = [...new Set(kept.flatMap((h) => h.e.mayContain))]
    .filter(keep)
    .filter((c) => !contains.includes(c));
  return {
    contains: contains.sort(),
    mayContain: mayContain.sort(),
    matched: [...new Set(kept.map((h) => h.e.term))],
  };
}

/** True when a label lists this allergen, or one that a guest allergic to it is matched against. */
function listed(code: AllergenCode, labels: AllergenCode[]) {
  return labels.some((l) => allergenMatches(code, l, DEFAULT_TAXONOMY));
}

export interface MissingAllergens {
  /** Expected under "contains", not on it (trace labels do not count). */
  contains: AllergenCode[];
  /** Expected as a possible trace, on neither list. */
  mayContain: AllergenCode[];
  matched: string[];
}

/**
 * What the library expects that the ingredient's labels do not list, minus what someone checked on
 * the label and confirmed absent. Empty lists: nothing to warn about.
 */
export function missingAllergens(ingredient: {
  name: string;
  /** Looked up too: what either name suggests counts. */
  nameNl?: string | null;
  contains: AllergenCode[];
  mayContain: AllergenCode[];
  absentConfirmed?: AllergenCode[];
}): MissingAllergens {
  const libs = [ingredient.name, ingredient.nameNl ?? ''].filter(Boolean).map(lookupIngredient);
  const union = (k: keyof LibraryMatch) => [...new Set(libs.flatMap((l) => l[k]))].sort();
  const lib = {
    contains: union('contains'),
    mayContain: union('mayContain'),
    matched: union('matched'),
  };
  const confirmed = ingredient.absentConfirmed ?? [];
  return {
    contains: lib.contains.filter((c) => !listed(c, ingredient.contains) && !confirmed.includes(c)),
    mayContain: lib.mayContain.filter(
      (c) =>
        !listed(c, ingredient.contains) &&
        !listed(c, ingredient.mayContain) &&
        !confirmed.includes(c),
    ),
    matched: lib.matched,
  };
}

// How it was cooked, not what it is: "geroosterde paprika" is paprika.
const PREPARATION = new Set(
  (
    'geroosterd geroosterde gegrild gegrilde gerookt gerookte gebakken gefrituurd gefrituurde ' +
    'gekookt gekookte gestoofd gestoofde gesmoord gesmoorde gemarineerd gemarineerde gepekeld ' +
    'gepekelde ingelegd ingelegde zoetzuur zoetzure gekonfijt gekonfijte gekarameliseerd ' +
    'gekarameliseerde gepocheerd gepocheerde geblancheerd geblancheerde geblakerd geblakerde ' +
    'gebrand gebrande getoast getoaste gedroogd gedroogde vers verse versgesneden gesneden ' +
    'geflambeerd geflambeerde pulled roasted grilled smoked fried toasted pickled braised stewed ' +
    'marinated poached blanched caramelised caramelized candied charred seared flamed dried fresh'
  ).split(' '),
);

/**
 * The ingredient without how it was prepared: "Geroosterde paprika" becomes "Paprika". Kept as it
 * is when the preparation is what the library knows an allergen by, or when nothing would be left.
 */
export function cleanIngredientName(name: string): string {
  const parts = name.trim().split(/\s+/);
  let n = 0;
  while (n < parts.length - 1 && PREPARATION.has(words(parts[n]!).trim())) n++;
  if (n === 0) return name.trim();
  const rest = parts.slice(n).join(' ');
  const clean = rest.charAt(0).toLocaleUpperCase() + rest.slice(1);
  const before = lookupIngredient(name);
  const after = lookupIngredient(clean);
  const lost = (k: 'contains' | 'mayContain') => before[k].some((c) => !after[k].includes(c));
  return lost('contains') || lost('mayContain') ? name.trim() : clean;
}

// A kind of food, not an ingredient: "zuivel" could be milk, cream or cheese. [names, contains, may contain]
const VAGUE: [string, string, string?][] = [
  ['zuivel|zuivelproducten|dairy|dairy products', 'M'],
  ['noten|nuts|notenmix|mixed nuts', 'N'],
  ['zaden|seeds|pitten', 'SE'],
  ['vis|fish', 'F'],
  ['zeevruchten|seafood', 'F C MO'],
  ['schaaldieren|schelpdieren|schaal en schelpdieren|shellfish', 'C MO'],
  ['granen|grains|cereals|graan', 'G'],
  [
    'groente|groenten|vegetables|fruit|vlees|meat|saus|sauce|sauzen|sauces|toppings|garnering|garnituur|garnish',
    '',
  ],
];

/**
 * The strictest allergens for a name that is a kind of food rather than one ingredient, or null
 * for a real ingredient. Such an ingredient is unclear: someone has to name what it really is.
 */
export function vagueIngredient(
  name: string,
): { contains: AllergenCode[]; mayContain: AllergenCode[] } | null {
  const term = words(name).trim();
  const hit = VAGUE.find(([names]) => names.split('|').includes(term));
  return hit ? { contains: codes(hit[1]), mayContain: codes(hit[2]) } : null;
}

/** What can hide in herbs and spices: the one question a seasoning mix gets before it is checked. */
export const MIX_ALLERGENS = [
  'CELERY',
  'MUSTARD',
  'SESAME',
  'GLUTEN',
] as const satisfies AllergenCode[];

const MIXES = new Set(
  'kruiden|herbs|specerijen|spices|kruiden en specerijen|herbs and spices|kruidenmix|kruidenmengsel|specerijenmix|spice mix|seasoning|seasoning mix|smaakmakers|kruiderij'.split(
    '|',
  ),
);

/**
 * "Kruiden" or "Specerijen": a real ingredient of the kitchen, too many to list one by one. Fine as
 * it is, once someone answered whether it holds celery, mustard, sesame or gluten.
 */
export function seasoningMix(name: string): boolean {
  return MIXES.has(words(name).trim());
}
