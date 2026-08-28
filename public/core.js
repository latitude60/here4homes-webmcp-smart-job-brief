const STOP_WORDS = new Set([
  "a", "about", "an", "and", "at", "be", "can", "do", "for", "from",
  "get", "have", "help", "home", "house", "i", "in", "is", "it", "job",
  "like", "me", "my", "need", "of", "on", "or", "please", "quote", "some",
  "someone", "that", "the", "this", "to", "want", "we", "with", "work",
]);

const INFORMAL_EQUIVALENTS = new Map([
  ["backin", "backing"], ["boila", "boiler"], ["busted", "broken"],
  ["buzzin", "buzzing"], ["cant", "cannot"], ["cill", "sill"],
  ["covin", "coving"], ["dishwaser", "dishwasher"], ["doesnt", "does not"],
  ["dont", "do not"], ["droppin", "dropping"], ["fillin", "filling"],
  ["gapey", "gaps"], ["gutta", "gutter"], ["havent", "have not"],
  ["holdin", "holding"], ["isnt", "is not"], ["lamminate", "laminate"],
  ["leccy", "electrical"], ["liftin", "lifting"], ["loo", "toilet"],
  ["plastr", "plaster"],
  ["poppin", "popping"], ["pvc", "upvc"], ["rad", "radiator"],
  ["rads", "radiators"], ["round", "around"], ["sayin", "saying"], ["slipt", "slipped"],
  ["sockit", "socket"], ["squeek", "squeak"], ["whats", "what is"], ["wont", "will not"],
  ["wonky", "misaligned"],
]);

const ADVICE_ONLY_PATTERNS = [
  /\bwhich\b.{0,80}\bshould i buy\b/,
  /\bwhere can i (?:still )?buy\b/,
  /\bhow do i (?:build|fit|install|repair|wire|plaster|tile|remove|paint|make)\b/,
  /\bcan (?:somebody|someone) explain how to\b/,
  /\bwhat are my (?:legal|consumer) rights\b/,
  /\b(?:is (?:it|that) normal|is (?:it|that) fair)\b.{0,100}\b(?:deposit|money|payment|up front|upfront)\b/,
  /\bwhat (?:payment schedule|contract terms|deposit)\b/,
  /\bcan you (?:tell|identify)\b.{0,100}\b(?:from (?:a )?(?:photo|photograph|description)|testing kit)\b/,
  /\b(?:removing|remove)\b.{0,40}\bmyself\b.{0,40}\bsafe\b/,
  /\bwhat (?:kind|sort|type|size) of\b.{0,100}\b(?:should i|do i|can i)\b/,
  /\bwhich\b.{0,80}\bis best\b.{0,80}\b(?:for me|myself|diy)\b/,
  /\bdo i need\b.{0,100}\bbefore i (?:try|start|paint|plaster|tile|fit|install|wire)\w*\b/,
  /\bcan i\b.{0,80}\b(?:myself|diy)\b/,
  /\bwhat is the best way (?:for me )?to\b/,
];

const ADVICE_QUESTION_START = /^(?:what|which|how|can i|do i|should i|is it)\b/;
const DIY_INTENT = /\b(?:myself|diy|for me to|i (?:plan|intend|want) to)\b/;

// A separator such as "plus" only denotes another job when both sides contain
// their own predicate. Anchoring request verbs prevents component nouns such as
// "boards" or "tiles" from being mistaken for a second trade.
const INDEPENDENT_WORK_ACTION = /^(?:(?:please|then)\s+)?(?:(?:(?:we|i)\s+(?:need|want|would like)\s+(?:someone\s+)?to|(?:can|could|would) you)\s+)?(?:adjust|assess|board|box|brick|build|change|clean|clear|close|coat|commission|configure|connect|construct|convert|core|cut|decorate|diagnose|dig|dismantle|drill|excavate|fit|fix|hang|inspect|install|investigate|lay|level|lift|make|mount|move|paint|patch|plaster|prepare|rebuild|recoat|recommission|reconfigure|reduce|refinish|refit|relay|remove|renew|repair|repaint|replace|repoint|reprogram|reseal|resecure|reshape|restore|rewire|route|sand|secure|service|skim|strip|supply|take|tile|trace|treat|unblock|wire)\w*\b/;
const INDEPENDENT_WORK_STATE = /(?:\b(?:is|are|has|have|keeps?|stays?|will not|cannot)\b.{0,70}\b(?:block|break|broken|cold|collapse|crack|damage|dead|drain|drip|fail|heat|jam|leak|light|lock|loose|missing|open|close|rot|stick|trip|work)\w*\b)|(?:\bneed(?:s)?\b.{0,50}\b(?:cut|new|fit|fix|install|plaster|rebuild|recommission|refit|relay|renew|repair|repaint|replac|reprogram|skim)\w*\b)|(?:\bno longer\b.{0,50}\b(?:call|drain|heat|light|lock|open|turn|work)\w*\b)|^(?:the\s+)?(?:[a-z0-9]+\s+){0,6}(?:blew down|collapsed|drips|leaks|overflows|trips)\b/;

const EXPLICIT_UNCERTAINTY = /\b(?:cannot tell whether|do not know whether|do not know what|have not decided whether|not decided whether|not sure whether|unsure whether|need help deciding|cannot work out whether)\b|\b(?:may|might|could) be\b.{0,100}\bor\b/;

const EXPLICIT_AMBIGUITY_GROUPS = [
  {
    signals: [/\b(?:wet|damp|crack)\w*\b/, /\bwindow\w*\b/, /\b(?:render|roof|plaster|frame)\w*\b/],
    ids: ["windows-conservatories", "external-rendering", "roofer", "internal-rendering", "damp-proofing", "surveyor"],
  },
  {
    signals: [/\bfloor\w*\b/, /\b(?:crack|dip|settle|screed|foundation|damp)\w*\b/],
    ids: ["flooring", "screeding", "underpinning-and-foundation", "damp-proofing", "builder", "surveyor"],
  },
  {
    signals: [/\b(?:crack\w*|marks?)\b/, /\b(?:window|patio door|door opening)\b/],
    ids: ["internal-rendering", "external-rendering", "windows-conservatories", "builder", "surveyor"],
  },
  {
    signals: [/\bwall\b/, /\b(?:made from|load bearing|carries anything|safely come out|should be removed)\b/],
    ids: ["builder", "stud-walls", "demolition", "structural-steelwork", "surveyor"],
  },
  {
    signals: [/\bbathroom\b/, /\b(?:repair|replace|suite|renovate|refurbish|complete room|whole room)\w*\b/],
    ids: ["bathroom-repair", "bathroom-installation", "complete-bathroom-refurbishment", "bathroom"],
  },
  {
    signals: [/\b(?:damp|wet|water mark|ceiling patch)\w*\b/, /\b(?:roof|shower|pipe|condensation|leak)\w*\b/],
    ids: ["damp-proofing", "plumbing-repair-and-maintenance", "roofer", "surveyor"],
  },
  {
    signals: [/\bwall\b/, /\b(?:scratching|buzzing|noise)\w*\b/, /\b(?:cable|pipe|pest|cavity)\w*\b/],
    ids: ["electrician", "plumbing-repair-and-maintenance", "pest-control", "surveyor"],
  },
  {
    signals: [/\bfloor\b/, /\b(?:carpet|laminate|timber|tiles?)\b/],
    ids: ["carpet-laying", "laminate-flooring", "solid-timber-flooring", "floor-tiling", "flooring"],
  },
  {
    signals: [/\bgarden\b/, /\b(?:lawn|patio|layout|fence|boundary)\w*\b/],
    ids: ["garden-maintenance", "garden-design", "hard-landscaping", "fencing-and-gates"],
  },
  {
    signals: [/\b(?:roof|roof edge|roofline)\b/, /\b(?:tile|gutter|fascia|verge|trim)\w*\b/],
    ids: ["roofer", "slate-and-tiled-roof", "guttering-and-rainwater-pipe", "fascias-and-soffits-and-cladding"],
  },
  {
    signals: [/\b(?:roof lantern|roof light|skylight)\b/, /\b(?:crack|glaz|leak|plaster|structure|extension)\w*\b/],
    ids: ["velux-and-skylight-window", "windows-conservatories", "internal-rendering", "builder", "surveyor"],
  },
];

const GENERIC_AMBIGUITIES = new Map([
  ["plaster", ["plaster-skimming", "external-rendering", "internal-rendering", "decorative-cornicing-and-plasterwork"]],
  ["plastering", ["plaster-skimming", "external-rendering", "internal-rendering", "decorative-cornicing-and-plasterwork"]],
  ["render", ["external-rendering", "internal-rendering"]],
  ["rendering", ["external-rendering", "internal-rendering"]],
  ["garden", ["garden-maintenance", "garden-design", "hard-landscaping", "artificial-grass"]],
  ["cleaner", ["domestic-house-cleaning", "commercial-cleaning", "carpet-cleaning"]],
  ["cleaning", ["domestic-house-cleaning", "commercial-cleaning", "carpet-cleaning"]],
  ["floor", ["carpet-laying", "laminate-flooring", "solid-timber-flooring", "floor-tiling"]],
  ["roof", ["roofer", "slate-and-tiled-roof", "flat-roof"]],
]);

const TAXONOMY_QUESTIONS = {
  gardeners: [
    question("scope", "Is there anything else that should be included?", "Add any related outdoor work that is not already in your description", 8, ["\\b(?:lawn|hedge|weed|prun|mow|garden|plant|tree|shrub|patio|deck|fenc|gate|shed|landscap)\\w*\\b"]),
    question("size", "Do you know the rough size or quantity?", "For example, a small rear garden, six panels or about 10m x 6m", 4, ["\\b\\d+(?:[.,]\\d+)?\\s*(?:m|cm|mm|metres?|meters?|feet|ft|square metres?|m2|m²)\\b", "\\b(?:small|medium|large)\\s+(?:garden|area|lawn|patio)\\b"]),
    question("condition", "Is there any damage or existing material to remove?", "Mention anything rotten, broken, overgrown or already in place", 5, ["\\b(?:old|existing|remove|lift|clear|rotten|broken|damaged|overgrown|muddy|uneven|cracked)\\w*\\b"]),
    question("access", "Could access affect the work?", "For example, a narrow side gate, steps, restricted parking or no known issues", 4, ["\\b(?:access|side gate|parking|steps?|narrow|through the house|shared drive)\\b"]),
  ],
  "plasterers-and-renderers": [
    question("surfaces", "Which rooms, walls or ceilings are involved?", "Describe any surfaces not already mentioned", 8, ["\\b(?:bedroom|bathroom|kitchen|lounge|hall|room|wall|ceiling|exterior|outside|elevation)\\w*\\b"]),
    question("condition", "What condition are the surfaces in?", "Mention cracks, loose plaster, artex, damp or sound surfaces", 8, ["\\b(?:crack|loose|blown|artex|damp|uneven|damage|hole|flak)\\w*\\b"]),
    question("dimensions", "Do you know the approximate dimensions?", "A rough room size or square-metre estimate is fine", 4, ["\\b\\d+(?:[.,]\\d+)?\\s*(?:m|cm|mm|metres?|meters?|feet|ft|square metres?|m2|m²)\\b"]),
    question("finish", "What finish would you like?", "For example, smooth and ready for painting", 5, ["\\b(?:smooth|ready (?:to|for) paint|paint-ready|polished|textured|silicone|sand and cement)\\b"]),
  ],
  plumbers: [
    question("problem", "Is there anything else happening, or another fitting involved?", "Add only what is not already clear from your description", 8, ["\\b(?:leak|drip|burst|blocked|overflow|no hot water|tap|toilet|sink|shower|pipe|drain|radiator|tank|cylinder)\\w*\\b"]),
    question("urgency", "Is water actively leaking or already isolated?", "For example, a slow drip, water turned off or no active leak", 5, ["\\b(?:actively leaking|slow drip|water (?:is )?(?:off|isolated)|stopcock|overflowing|burst|emergency)\\b"]),
    question("access", "Is the fitting or pipework difficult to reach?", "Mention boxed-in pipework, flooring, tiles or an access panel", 4, ["\\b(?:access|boxed in|behind (?:the )?(?:tiles|wall)|under (?:the )?(?:floor|sink)|access panel|concealed)\\b"]),
  ],
  electricians: [
    question("scope", "Do you know the number and type of fittings or circuits?", "Add any quantities or rooms not already mentioned", 8, ["\\b(?:socket|switch|light|circuit|consumer unit|fuse box|charger|shower|alarm|camera)s?\\b"]),
    question("symptoms", "Are there faults or warning signs?", "Mention tripping, heat, smells, flickering or loss of power", 5, ["\\b(?:trip|burn|hot|smell|flicker|loss of power|not working|fault|damage)\\w*\\b"]),
    question("property", "What type and approximate age is the property?", "For example, a 1930s three-bedroom semi", 5, ["\\b(?:19|20)\\d{2}s?\\b", "\\b(?:flat|bungalow|terrace|semi-detached|detached|cottage)\\b"]),
  ],
  builders: [
    question("scope", "Is any part of the finished project not yet described?", "Add any rooms, structure or finish not already covered", 10, ["\\b(?:build|construct|convert|extend|remove|repair|replace|open up|knock through)\\w*\\b"]),
    question("dimensions", "Do you know the approximate dimensions?", "A rough measurement is useful", 4, ["\\b\\d+(?:[.,]\\d+)?\\s*(?:m|cm|mm|metres?|meters?|feet|ft|square metres?|m2|m²)\\b"]),
    question("permissions", "Are drawings or permissions already in place?", "For example, not yet, drawings complete or planning approved", 4, ["\\b(?:planning|building regulations?|building control|drawings?|architect|approved|permitted development)\\b"]),
    question("access", "Are there access or occupation constraints?", "Mention parking, shared access, children, pets or living on site", 4, ["\\b(?:access|parking|shared|occupied|living on site|children|pets?)\\b"]),
  ],
  "painters-and-decorators": [
    question("surfaces", "Which rooms or outside surfaces need decorating?", "Mention walls, ceilings, woodwork, doors or elevations not already described", 6, ["\\b(?:bedroom|lounge|hall|kitchen|room|wall|ceiling|woodwork|door|window|elevation|outside|external)\\w*\\b"]),
    question("condition", "What preparation or repairs are needed first?", "For example, cracks, stains, peeling paint or sound clean surfaces", 5, ["\\b(?:crack|stain|peel|flak|patch|mould|damp|chip|strip|repair|prepare)\\w*\\b"]),
    question("finish", "Do you have a colour or finish in mind?", "Include any paint type, colour or sheen preference", 4, ["\\b(?:colour|color|white|emulsion|gloss|satin|matt|matte|oil|finish|paint)\\w*\\b"]),
    question("access", "Could height, furniture or access affect the work?", "Mention scaffolding, high ceilings, occupied rooms or no known issue", 4, ["\\b(?:access|scaffold|two[- ]storey|high ceiling|furniture|occupied)\\w*\\b"]),
  ],
  flooring: [
    question("area", "Which rooms and roughly how much floor are involved?", "A room list or approximate square-metre area is useful", 5, ["\\b(?:kitchen|bathroom|lounge|hall|bedroom|room|ground floor|upstairs|downstairs)\\w*\\b", "\\b\\d+(?:[.,]\\d+)?\\s*(?:m|metres?|square metres?|m2|m²)\\b"]),
    question("existing", "What floor or subfloor is there now?", "Mention timber, concrete, tiles, carpet or anything to remove", 5, ["\\b(?:timber|wood|concrete|tile|carpet|vinyl|laminate|lvt|screed|subfloor|plywood|remove|existing)\\w*\\b"]),
    question("condition", "Does the base need levelling or repair?", "Mention damp, movement, cracks, slopes or uneven areas", 5, ["\\b(?:damp|bounce|movement|crack|slope|uneven|level|damage|repair)\\w*\\b"]),
    question("finish", "What finished flooring would you like?", "For example, vinyl, timber, laminate, carpet or advice", 4, ["\\b(?:vinyl|lvt|timber|wood|laminate|carpet|linoleum|rubber|tile|finish)\\w*\\b"]),
  ],
  "heating-engineers": [
    question("system", "Which heating equipment or controls are involved?", "Mention the boiler, radiator, thermostat, programmer, cylinder or fire", 5, ["\\b(?:boiler|radiator|thermostat|programmer|receiver|cylinder|gas fire|stove|heating|hive|eph)\\w*\\b"]),
    question("problem", "What is happening now, or what result do you want?", "Include faults, noises, cold rooms or the installation you want", 6, ["\\b(?:fault|noise|not working|wont|will not|cold|replace|install|repair|set up|configure|balance)\\w*\\b"]),
    question("property", "Which rooms or property type should be allowed for?", "For example, four bedrooms in a two-storey semi", 5, ["\\b(?:bedroom|room|flat|bungalow|terrace|semi|detached|storey)\\w*\\b"]),
    question("access", "Is any equipment boxed in or difficult to reach?", "Mention loft, cupboard, flooring or no known restriction", 4, ["\\b(?:access|boxed|cupboard|loft|underfloor|beneath|concealed)\\w*\\b"]),
  ],
  roofers: [
    question("roof", "Which roof area and covering are involved?", "For example, a pitched tiled house roof, flat garage or dormer junction", 6, ["\\b(?:pitched|flat|garage|dormer|main roof|extension|tile|slate|felt|single ply|chimney|gable)\\w*\\b"]),
    question("problem", "What damage or water entry have you noticed?", "Mention leaks, missing pieces, mould, movement or worn surfaces", 5, ["\\b(?:leak|water|mould|missing|broken|crack|worn|loose|damage|blister)\\w*\\b"]),
    question("extent", "Do you know the rough extent of the work?", "A tile count, elevation or approximate area is useful", 4, ["\\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve|several|rear|front|side|whole|section|\\d+)\\b"]),
    question("access", "Could roof access or height be difficult?", "Mention conservatories, narrow access, scaffolding or no known issue", 4, ["\\b(?:access|scaffold|height|two[- ]storey|three[- ]storey|conservatory|narrow)\\w*\\b"]),
  ],
  tilers: [
    question("surfaces", "Which floors, walls or outside areas need tiling?", "Mention any surface not already included", 5, ["\\b(?:floor|wall|shower|bathroom|kitchen|splashback|patio|terrace|outside|external)\\w*\\b"]),
    question("tiles", "Do you know the tile material, size or pattern?", "For example, porcelain slabs, patterned ceramic tiles or no choice yet", 5, ["\\b(?:porcelain|ceramic|stone|slab|pattern|mosaic|large format|tile)\\w*\\b"]),
    question("preparation", "What preparation or waterproofing is needed?", "Mention old tiles, levelling, backer boards, membranes or sound surfaces", 5, ["\\b(?:remove|old tile|level|backer|board|membrane|waterproof|primer|slurry|crack|damage)\\w*\\b"]),
    question("area", "Do you know the approximate area?", "A rough square-metre estimate or room size is fine", 4, ["\\b\\d+(?:[.,]\\d+)?\\s*(?:m|metres?|square metres?|m2|m²)\\b"]),
  ],
  "windows-and-conservatories": [
    question("openings", "How many windows or doors are involved?", "Include a rough quantity and locations", 4, ["\\b(?:one|two|three|four|five|six|several|\\d+)\\s+(?:upvc |wooden |timber |sash |casement )?(?:window|door)s?\\b"]),
    question("type", "What are they made from or what style are they?", "For example, uPVC French doors, wooden sash windows or leaded glass", 4, ["\\b(?:upvc|pvc|timber|wooden|sash|casement|french|leaded|decorative|double glazed)\\w*\\b"]),
    question("problem", "What is wrong now, or what should change?", "Mention draughts, movement, broken glass, locks or replacement work", 5, ["\\b(?:draught|drop|catch|bind|broken|crack|lock|hinge|replace|repair|adjust|realign)\\w*\\b"]),
    question("access", "Could height or access affect the work?", "Mention upper floors, restricted access or no known issue", 4, ["\\b(?:access|upstairs|upper floor|first floor|second floor|scaffold|height)\\w*\\b"]),
  ],
  "carpenters-and-joiners": [
    question("item", "What timber item or fitted feature is involved?", "Mention stairs, doors, worktops, shelving, furniture or another item", 5, ["\\b(?:stair|stringer|newel|door|worktop|shelf|shelves|furniture|panel|bridge|timber|wood)\\w*\\b"]),
    question("dimensions", "Do you know the approximate size or quantity?", "A rough measurement or number of items is useful", 4, ["\\b\\d+(?:[.,]\\d+)?\\s*(?:m|cm|mm|metres?|meters?|feet|ft)\\b", "\\b(?:one|two|three|four|five|six|pair|several)\\b"]),
    question("condition", "Is anything damaged or being replaced?", "Mention cracks, rot, movement, wear or existing items to remove", 5, ["\\b(?:damage|crack|split|rot|movement|worn|repair|replace|remove|scratch|sag)\\w*\\b"]),
    question("finish", "What material or finish would you like?", "For example, oak, painted MDF, matching timber or no preference", 4, ["\\b(?:oak|mdf|hardwood|softwood|timber|wood|painted|oiled|finish|match)\\w*\\b"]),
  ],
  handymen: [
    question("tasks", "Is there any other small repair or fitting to include?", "List only related tasks not already covered", 6, ["\\b(?:fit|install|repair|replace|box in|shelf|skirting|cabinet|pipe|appliance|key safe)\\w*\\b"]),
    question("quantity", "How many items or areas are involved?", "A rough count or measurement is enough", 4, ["\\b(?:one|two|three|four|five|six|pair|several|\\d+)\\b"]),
    question("materials", "Are materials already available?", "Say whether items are supplied or should be included", 4, ["\\b(?:supplied|already have|materials?|replacement|new|matching)\\w*\\b"]),
    question("access", "Could access or occupied rooms affect the work?", "Mention parking, furniture, pets or no known issue", 4, ["\\b(?:access|parking|furniture|occupied|pets?)\\w*\\b"]),
  ],
  locksmiths: [
    question("door", "Which door and lock type are involved?", "Mention timber, uPVC, multipoint, night latch or anything known", 5, ["\\b(?:front|back|side|garage|timber|wooden|upvc|multipoint|mortice|night latch|lock|key safe)\\w*\\b"]),
    question("problem", "What is the current problem or requested change?", "Mention stiffness, damage, lost access or the new arrangement wanted", 5, ["\\b(?:stiff|stuck|damage|broken|lost|replace|fit|install|convert|split spindle|thumb turn)\\w*\\b"]),
    question("access", "Can the property currently be secured and accessed?", "Say whether the door opens and locks, or if this is urgent", 4, ["\\b(?:opens?|locks?|secure|locked out|urgent|emergency|access)\\w*\\b"]),
  ],
  "loft-conversion": [
    question("use", "What would you like the loft to become?", "For example, a bedroom, office, games room or storage area", 5, ["\\b(?:bedroom|office|games room|bathroom|storage|living space|room)\\w*\\b"]),
    question("current", "What is already present in the loft?", "Mention boarding, insulation, stairs, windows or an existing partial conversion", 5, ["\\b(?:existing|partial|board|insulat|stair|ladder|window|velux|rooflight)\\w*\\b"]),
    question("property", "What type of property and roof is it?", "For example, a 1930s bungalow with a hipped roof", 5, ["\\b(?:bungalow|terrace|semi|detached|cottage|flat|pitched|hipped|trussed)\\w*\\b"]),
    question("permissions", "Are drawings or approvals already in place?", "Mention planning, building control or drawings if known", 4, ["\\b(?:planning|building control|building regulations?|drawings?|architect|approved)\\w*\\b"]),
  ],
  "aerial-network": [
    question("areas", "Which rooms or outside areas need a connection?", "Include a rough room count and any detached buildings", 5, ["\\b(?:room|study|office|garden|garage|loft|outside|outdoor)\\w*\\b"]),
    question("connection", "What signal, network or equipment is involved?", "Mention Ethernet, fibre, Wi-Fi, aerial, satellite or audio equipment", 5, ["\\b(?:ethernet|fibre|fttp|wi-?fi|router|network|aerial|satellite|speaker|audio)\\w*\\b"]),
    question("existing", "What cabling or equipment is already present?", "Say what you know, or leave this blank for a survey", 5, ["\\b(?:existing|current|cable|socket|router|dish|aerial|backhaul)\\w*\\b"]),
  ],
  drainage: [
    question("location", "Where is the drainage problem?", "Mention an outside drain, underground pipe, sewer, soakaway or surface-water connection", 5, ["\\b(?:outside|garden|drive|kitchen|bathroom|underground|sewer|soakaway|surface water|downpipe|drain)\\w*\\b"]),
    question("problem", "What is the drain or pipe doing now?", "Mention blockage, overflow, smells, cracks, sinking or leakage", 5, ["\\b(?:block|overflow|smell|crack|sink|leak|slow|back up|collapse)\\w*\\b"]),
    question("urgency", "Is sewage or water currently escaping?", "Say whether it is active, contained or intermittent", 4, ["\\b(?:active|currently|escaping|overflowing|contained|intermittent|heavy rain)\\w*\\b"]),
    question("access", "Are covers or pipe routes accessible?", "Mention covers, excavation, shared drains or restricted access", 4, ["\\b(?:access|cover|excavat|shared|beneath|under|restricted)\\w*\\b"]),
  ],
  kitchen: [
    question("scope", "Which parts of the kitchen work are included?", "Mention cabinets, worktops, flooring, appliances, plumbing or electrics", 6, ["\\b(?:cabinet|cupboard|worktop|floor|appliance|sink|tap|plumb|electric|oven|hob)\\w*\\b"]),
    question("layout", "Is the layout staying the same?", "Say whether units or services are moving, or if the existing layout is retained", 5, ["\\b(?:layout|moving|move|same position|reconfigure|island|extension)\\w*\\b"]),
    question("supply", "Are units and appliances already supplied?", "Mention any chosen kitchen, worktops or appliances", 5, ["\\b(?:supplied|ordered|already have|chosen|new cabinets?|new kitchen|appliance)\\w*\\b"]),
  ],
};

const DEFAULT_QUESTIONS = [
  question("scope", "Is there anything else the tradesperson should do?", "Add only work or a desired result not already in your description", 10),
  question("size", "Do you know the size, quantity or area?", "A rough estimate is fine", 4, ["\\b\\d+(?:[.,]\\d+)?\\s*(?:m|cm|mm|metres?|meters?|feet|ft|square metres?|m2|m²)\\b", "\\b(?:one|two|three|four|five|six|several|small|medium|large)\\b"]),
  question("condition", "Is there damage or existing material to deal with?", "Mention anything broken, worn, leaking, rotten or already in place", 6, ["\\b(?:old|existing|remove|broken|worn|leak|rotten|damage|crack|damp|uneven|failed)\\w*\\b"]),
  question("access", "Could access affect the work?", "Mention parking, stairs, gates, restricted access or no known issues", 4, ["\\b(?:access|parking|stairs?|gates?|narrow|shared|through the house)\\b"]),
];

const UK_POSTCODE = /^(GIR 0AA|(?:[A-PR-UWYZ][0-9][0-9A-HJKPSTUW]?|[A-PR-UWYZ][A-HK-Y][0-9][0-9ABEHMNPRVWXY]?) [0-9][ABD-HJLNP-UW-Z]{2})$/;
const CONTACT_IN_TEXT = /[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}|(?:https?:\/\/|www\.)\S+|(?:\+?44|0)(?:[\s().-]*\d){9,10}/i;

function question(id, label, placeholder, minimum, evidence = []) {
  return { id, label, placeholder, minimum, optional: true, evidence };
}

export function normaliseText(value = "") {
  const cleaned = String(value)
    .toLocaleLowerCase("en-GB")
    .replace(/[’']/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned
    .split(" ")
    .map((token) => INFORMAL_EQUIVALENTS.get(token) || token)
    .join(" ");
}

function isAdviceOnlyRequest(query) {
  const normal = normaliseText(query);
  return ADVICE_ONLY_PATTERNS.some((pattern) => pattern.test(normal))
    || (ADVICE_QUESTION_START.test(normal) && DIY_INTENT.test(normal));
}

function explicitAmbiguityFor(query) {
  const normal = normaliseText(query);
  if (!EXPLICIT_UNCERTAINTY.test(normal)) return { detected: false, ids: [] };
  const group = EXPLICIT_AMBIGUITY_GROUPS.find(({ signals }) => signals.every((pattern) => pattern.test(normal)));
  return { detected: true, ids: group?.ids || [] };
}

export function requestGuardFor(query, services = []) {
  const trimmed = String(query || "").trim();
  const normal = normaliseText(trimmed);
  const { segments: workSegments, multipleJobs } = multipleJobsFor(trimmed, services);
  if (isAdviceOnlyRequest(trimmed)) return { blocked: true, reason: "advice", multipleJobs: false, workSegments: [] };
  if (multipleJobs) return { blocked: true, reason: "multiple_jobs", multipleJobs: true, workSegments };
  if (explicitAmbiguityFor(trimmed).detected) return { blocked: true, reason: "explicit_ambiguity", multipleJobs: false, workSegments };
  const importantWords = meaningfulTokens(trimmed);
  const generic = GENERIC_AMBIGUITIES.has(normal)
    || (importantWords.length === 1 && GENERIC_AMBIGUITIES.has(importantWords[0]));
  if (generic) return { blocked: true, reason: "generic", multipleJobs: false, workSegments };
  return { blocked: false, reason: null, multipleJobs: false, workSegments };
}

function meaningfulTokens(value) {
  return normaliseText(value)
    .split(" ")
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

function stem(token) {
  if (token.length > 5 && token.endsWith("ing")) return token.slice(0, -3);
  if (token.length > 4 && token.endsWith("ers")) return token.slice(0, -3);
  if (token.length > 4 && token.endsWith("ies")) return `${token.slice(0, -3)}y`;
  if (token.length > 3 && token.endsWith("s")) return token.slice(0, -1);
  return token;
}

function scoreService(query, service) {
  const normalQuery = normaliseText(query);
  const queryTokens = meaningfulTokens(query);
  const queryStems = new Set(queryTokens.map(stem));
  const label = normaliseText(service.label);
  const id = normaliseText(service.id.replaceAll("-", " "));
  const taxonomy = normaliseText(service.taxonomy.replaceAll("-", " "));
  const aliases = (service.aliases || []).map(normaliseText).filter(Boolean);
  const signals = (service.signals || []).map(normaliseText).filter(Boolean);
  const haystackTokens = new Set(meaningfulTokens([label, id, taxonomy, ...aliases].join(" ")).map(stem));

  let score = 0;
  const reasons = [];
  let bestAliasScore = 0;
  let bestAliasReason = "";
  for (const alias of aliases) {
    let aliasScore = 0;
    let aliasReason = "";
    if (normalQuery === alias) {
      aliasScore = 150;
      aliasReason = `exactly matches “${alias}”`;
    } else if (alias.length >= 5 && normalQuery.includes(alias)) {
      // A longer, specific phrase should narrowly beat a short generic trade
      // signal, while still allowing only one alias to contribute.
      aliasScore = 112 + Math.min(alias.length, 40);
      aliasReason = `mentions “${alias}”`;
    } else {
      const aliasStems = meaningfulTokens(alias).map(stem);
      if (aliasStems.length >= 2 && aliasStems.every((token) => queryStems.has(token))) {
        aliasScore = 82 + aliasStems.length * 7;
        aliasReason = `means “${alias}”`;
      }
    }
    if (aliasScore > bestAliasScore) {
      bestAliasScore = aliasScore;
      bestAliasReason = aliasReason;
    }
  }
  for (const signal of signals) {
    let signalScore = 0;
    let signalReason = "";
    const signalStems = [...new Set(meaningfulTokens(signal).map(stem))];
    const overlap = signalStems.filter((token) => queryStems.has(token)).length;
    const ratio = overlap / Math.max(signalStems.length, 1);
    if (normalQuery === signal) {
      signalScore = 380;
      signalReason = `exactly means “${signal}”`;
    } else if (signal.length >= 5 && normalQuery.includes(signal)) {
      signalScore = 340 + Math.min(signal.length, 40);
      signalReason = `clearly describes “${signal}”`;
    } else if (signalStems.length >= 2 && overlap === signalStems.length) {
      signalScore = 300 + signalStems.length * 10;
      signalReason = `means “${signal}”`;
    } else if (overlap >= 3 && ratio >= 2 / 3) {
      // Signals are deliberately narrow phrases and, unlike broad aliases,
      // never feed the loose-token pool. A partial match can therefore be
      // useful without contaminating unrelated services.
      signalScore = 34 + overlap * 17 + Math.round(ratio * 26);
      signalReason = `closely resembles “${signal}”`;
    }
    if (signalScore > bestAliasScore) {
      bestAliasScore = signalScore;
      bestAliasReason = signalReason;
    }
  }
  score += bestAliasScore;
  if (bestAliasReason) reasons.push(bestAliasReason);
  if (normalQuery === label || normalQuery === id) {
    score += 140;
    reasons.push("uses the service name");
  } else {
    if (label.length >= 4 && normalQuery.includes(label)) {
      score += 95;
      reasons.push(`mentions “${service.label}”`);
    }
    // Many broad catalogue routes use the same single word for both their ID
    // and label (for example, Kitchen or Driveway). Counting that occurrence
    // twice makes a room or location look like the requested trade.
    if (id !== label && id.length >= 4 && normalQuery.includes(id)) score += 88;
  }

  let matches = 0;
  for (const token of queryStems) {
    if (haystackTokens.has(token)) matches += 1;
  }
  if (matches > 0) {
    score += matches * 18;
    score += Math.round((matches / Math.max(queryStems.size, 1)) * 35);
    if (reasons.length === 0) reasons.push(`shares ${matches} important word${matches === 1 ? "" : "s"}`);
  }
  if (normalQuery.includes(taxonomy) && taxonomy.length > 5) score += 15;
  if (service.id === service.taxonomy && queryTokens.length > 1 && normalQuery !== label) score -= 82;

  return { service, score, reason: reasons[0] || "closest catalogue wording" };
}

function independentWorkStructure(query) {
  const text = String(query);
  let separator = "explicit";
  let parts = text.split(/(?:\s+(?:and also|and separately|also|plus|as well as)\s+|[;\n]+)/i);
  if (parts.length < 2) {
    separator = "plain_and";
    // A bare "and" is only treated as a possible job boundary when the next
    // clause introduces its own subject. This catches natural wording such as
    // "the washer will not drain and the hedge needs cutting" without
    // splitting ordinary component lists such as "fit the sink and connect
    // the waste" or "paint the walls and ceiling".
    parts = text.split(/\s+and\s+(?=(?:the|our|my|your|a|an|another|one|two|three|four|five|six|several)\b)/i);
  }
  const segments = parts
    .map((part) => part.trim())
    .filter((part) => {
      const normal = normaliseText(part);
      return meaningfulTokens(part).length > 0
        && (INDEPENDENT_WORK_ACTION.test(normal) || INDEPENDENT_WORK_STATE.test(normal));
    });
  return { segments, separator: parts.length > 1 ? separator : "none" };
}

function distinctTopMatchesForSegments(segments, services) {
  if (segments.length < 2) return [];
  const matches = segments
    .map((part) => ({ part, match: scoreAndSort(part, services)[0] }))
    .filter(({ match }) => match?.score >= 55);
  const unique = new Map(matches.map(({ part, match }) => [match.service.id, { requestPart: part, ...presentMatch(match) }]));
  return unique.size > 1 ? [...unique.values()] : [];
}

function multipleJobsFor(query, services = []) {
  const { segments, separator } = independentWorkStructure(query);
  const distinctMatches = services.length ? distinctTopMatchesForSegments(segments, services) : [];
  const distinctTaxonomies = new Set(distinctMatches.map(({ taxonomy }) => taxonomy));
  const multipleJobs = segments.length > 1
    && (separator === "explicit" || distinctTaxonomies.size > 1);
  return {
    segments,
    multipleJobs,
    multiJobMatches: multipleJobs ? distinctMatches : [],
  };
}

function scoreAndSort(query, services) {
  return services
    .map((service) => scoreService(query, service))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.service.label.localeCompare(b.service.label, "en-GB"));
}

function presentMatch(match) {
  return {
    id: match.service.id,
    label: match.service.label,
    url: match.service.url,
    taxonomy: match.service.taxonomy,
    score: match.score,
    reason: match.reason,
  };
}

export function findServices(query, services, limit = 4) {
  const trimmed = String(query || "").trim();
  const importantWords = meaningfulTokens(trimmed);
  if (importantWords.length === 0) {
    return {
      query: trimmed,
      candidates: [],
      suggestedServiceId: null,
      needsClarification: true,
      clarificationReason: "weak",
      clarification: "Tell me what you want changed, repaired or installed.",
      multiJobMatches: [],
      multipleJobs: false,
      workSegments: [],
    };
  }

  if (isAdviceOnlyRequest(trimmed)) {
    return {
      query: trimmed,
      candidates: [],
      suggestedServiceId: null,
      needsClarification: true,
      clarificationReason: "advice",
      clarification: "This sounds like an advice or product question rather than a request for a home service.",
      multiJobMatches: [],
      multipleJobs: false,
      workSegments: [],
    };
  }

  const normal = normaliseText(trimmed);
  const genericIds = GENERIC_AMBIGUITIES.get(normal)
    || (importantWords.length === 1 ? GENERIC_AMBIGUITIES.get(importantWords[0]) : null);
  const explicitAmbiguity = explicitAmbiguityFor(trimmed);
  const ambiguityIds = genericIds || explicitAmbiguity.ids;
  let ranked = scoreAndSort(trimmed, services);
  if (ambiguityIds?.length) {
    const ambiguityCandidates = ambiguityIds
      .map((id) => services.find((service) => service.id === id))
      .filter(Boolean)
      .map((service) => ({ service, score: 100, reason: `a possible meaning of “${normal}”` }));
    const retained = ranked.filter(({ service }) => !ambiguityIds.includes(service.id));
    ranked = [...ambiguityCandidates, ...retained];
  }

  const candidates = ranked.slice(0, limit).map(presentMatch);
  const top = ranked[0];
  const second = ranked[1];
  const weak = !top || top.score < 48;
  const close = Boolean(top && second && top.score - second.score < 14 && top.score < 130);
  const generic = Boolean(genericIds);
  const { segments: workSegments, multiJobMatches, multipleJobs } = multipleJobsFor(trimmed, services);
  const needsClarification = weak || close || generic || explicitAmbiguity.detected || multipleJobs;

  let clarification = "";
  let clarificationReason = null;
  if (multipleJobs) clarification = "This looks like more than one job. Choose which job to brief first, then create a separate brief for the other work.";
  else if (explicitAmbiguity.detected) clarification = "Your description names more than one plausible cause or scope. Choose the closest route before we build the brief.";
  else if (generic) clarification = `“${trimmed}” can mean several different jobs. Which result is closest?`;
  else if (weak) clarification = "I need one more clue about the trade or the result you want.";
  else if (close) clarification = "Two services look plausible. Choose the closest one before we build the brief.";
  if (multipleJobs) clarificationReason = "multiple_jobs";
  else if (explicitAmbiguity.detected) clarificationReason = "explicit_ambiguity";
  else if (generic) clarificationReason = "generic";
  else if (weak) clarificationReason = "weak";
  else if (close) clarificationReason = "close";

  return {
    query: trimmed,
    candidates,
    suggestedServiceId: needsClarification ? null : candidates[0]?.id || null,
    needsClarification,
    clarificationReason,
    clarification,
    multiJobMatches,
    multipleJobs,
    workSegments,
  };
}

export function questionsFor(service) {
  if (!service) return [];
  if (Array.isArray(service.questions) && service.questions.length > 0) return service.questions;
  if (TAXONOMY_QUESTIONS[service.taxonomy]) return TAXONOMY_QUESTIONS[service.taxonomy];
  return DEFAULT_QUESTIONS;
}

function questionEvidenceMatches(item, description) {
  const text = String(description || "").trim();
  if (!text) return false;
  const patterns = Array.isArray(item.evidence) ? item.evidence : [];
  if (patterns.some((pattern) => {
    try {
      return new RegExp(pattern, "i").test(text);
    } catch {
      return false;
    }
  })) return true;
  return item.id === "scope" && meaningfulTokens(text).length >= 6;
}

export function analyseJobQuestions(service, description = "", answers = {}) {
  return questionsFor(service).map((item) => {
    const answer = String(answers?.[item.id] || "").trim();
    const answered = answer.length >= item.minimum;
    const coveredInDescription = !answered && questionEvidenceMatches(item, description);
    return {
      ...item,
      answer,
      answered,
      coveredInDescription,
      resolved: answered || coveredInDescription,
      optional: item.optional !== false,
    };
  });
}

export function suggestedQuestionsFor(service, description = "", answers = {}, limit = 3) {
  return analyseJobQuestions(service, description, answers)
    .filter(({ resolved }) => !resolved)
    .slice(0, limit);
}

export function normalisePostcode(value = "") {
  const compact = String(value).toUpperCase().replace(/\s+/g, "").trim();
  if (compact.length <= 3) return compact;
  return `${compact.slice(0, -3)} ${compact.slice(-3)}`;
}

export function isUkPostcode(value) {
  return UK_POSTCODE.test(normalisePostcode(value));
}

export function containsContactDetails(value) {
  return CONTACT_IN_TEXT.test(String(value || ""));
}

export function calculateReadiness(state, services = []) {
  const service = state.selectedService;
  const description = String(state.details?.description || "").trim();
  const answers = state.details?.answers || {};
  const combined = [description, ...Object.values(answers)].join(" ").replace(/\s+/g, " ").trim();
  const questionAnalysis = analyseJobQuestions(service, description, answers);
  const answered = questionAnalysis.filter(({ answered: complete }) => complete);
  const covered = questionAnalysis.filter(({ coveredInDescription }) => coveredInDescription);
  const combinedWords = combined ? combined.split(/\s+/).length : 0;
  const descriptionDetailed = description.length >= 35 && combined.length >= 55 && combinedWords >= 10;
  const noContactInBrief = !containsContactDetails(combined);
  const requestGuard = requestGuardFor(description, services);
  if (!requestGuard.multipleJobs && state.routeDecision?.multipleJobs === true) {
    requestGuard.blocked = true;
    requestGuard.reason = "multiple_jobs";
    requestGuard.multipleJobs = true;
  }
  const oneJobOnly = !requestGuard.multipleJobs;
  const requestIsClearJob = !["advice", "explicit_ambiguity", "generic"].includes(requestGuard.reason);
  const postcodeStatus = state.postcodeCheck?.status || "unchecked";
  const postcodeReady = ["provider_available", "local_demo_valid"].includes(postcodeStatus)
    && Boolean(state.postcodeCheck?.proof);
  const timeframeReady = Boolean(state.details?.startDate);
  const budgetReady = Boolean(state.details?.budget);
  const permissionReady = state.permission?.confirmed === true
    && state.permission?.version === "webmcp-challenge-test-v1";

  const gates = [
    gate("service", "Correct service chosen", Boolean(service), service ? service.label : "Choose one matching service"),
    gate("one_job", "One job per brief", oneJobOnly, "Separate the requests and build one brief at a time"),
    gate(
      "description",
      "Clear, detailed instructions",
      descriptionDetailed && noContactInBrief && requestIsClearJob,
      !noContactInBrief
        ? "Remove contact details from the job brief"
        : requestGuard.reason === "advice"
          ? "Describe work you want a tradesperson to carry out, rather than a DIY or shopping question"
          : requestGuard.reason === "explicit_ambiguity"
            ? "Resolve the uncertain cause or choose the scope before continuing"
            : requestGuard.reason === "generic"
              ? "Add the result you want so the service is no longer ambiguous"
              : "Add a little more detail so the brief has at least 10 useful words",
    ),
    gate("postcode", "Postcode checked", postcodeReady, postcodeStatus === "format_valid" ? "Format is valid; run the availability check" : "Check a full UK postcode"),
    gate("timing", "Timing selected", timeframeReady, "Choose when you want the work to start"),
    gate("budget", "Budget selected", budgetReady, "Choose a range or ‘not sure’"),
    gate("permission", "Explicit test permission", permissionReady, "Permission cannot be inferred; it must be expressly confirmed"),
  ];
  return {
    ready: gates.every(({ passed }) => passed),
    gates,
    missing: gates.filter(({ passed }) => !passed).map(({ id, label, detail }) => ({ id, label, detail })),
    combinedDetailCharacters: combined.length,
    questionsAnswered: answered.length,
    questionsCoveredByDescription: covered.length,
    questionsSuggested: questionAnalysis.filter(({ resolved }) => !resolved).length,
    questionsTotal: questionAnalysis.length,
  };
}

function gate(id, label, passed, detail) {
  return { id, label, passed, detail };
}

export function redactPostcode(value) {
  const postcode = normalisePostcode(value);
  const parts = postcode.split(" ");
  return parts.length === 2 ? `${parts[0]} •••` : "••••••";
}

export const permissionVersion = "webmcp-challenge-test-v1";
