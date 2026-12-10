// Language's course: words and phrases by topic, each in English, Spanish and Romanian, so any of the three can be
// learned from either of the others. Nouns with their "the" (el/la in Spanish; in Romanian the article is on the end
// of the word: casa = the house). A "/" gives another accepted answer; (m)/(f) a man's or a woman's form.
export const TOPICS = [
  { id: 'greet', name: 'Greetings', icon: '👋', words: [
    ['hello', 'hola', 'bună'], ['good morning', 'buenos días', 'bună dimineața'], ['good afternoon', 'buenas tardes', 'bună ziua'], ['good evening', 'buenas noches', 'bună seara'],
    ['good night', 'buenas noches', 'noapte bună'], ['goodbye', 'adiós', 'la revedere'], ['see you later', 'hasta luego', 'pe curând'], ['please', 'por favor', 'vă rog / te rog'],
    ['thank you', 'gracias', 'mulțumesc'], ['you\'re welcome', 'de nada', 'cu plăcere'], ['excuse me', 'disculpe / perdón', 'scuzați-mă'], ['I\'m sorry', 'lo siento', 'îmi pare rău'],
    ['yes', 'sí', 'da'], ['no', 'no', 'nu'], ['how are you?', '¿cómo estás?', 'ce faci?'], ['I\'m fine', 'estoy bien', 'sunt bine'],
    ['what\'s your name?', '¿cómo te llamas?', 'cum te cheamă?'], ['my name is…', 'me llamo…', 'mă numesc…'], ['nice to meet you', 'mucho gusto / encantado', 'încântat de cunoștință / încântată de cunoștință'], ['welcome', 'bienvenido', 'bine ai venit'],
  ] },
  { id: 'basics', name: 'Getting by', icon: '🧭', words: [
    ['I don\'t understand', 'no entiendo', 'nu înțeleg'], ['do you speak English?', '¿hablas inglés?', 'vorbești engleză?'], ['more slowly, please', 'más despacio, por favor', 'mai încet, vă rog'], ['I don\'t know', 'no sé', 'nu știu'],
    ['can you help me?', '¿puede ayudarme?', 'mă puteți ajuta?'], ['of course', 'claro', 'desigur'], ['I would like…', 'quisiera…', 'aș dori…'], ['what time is it?', '¿qué hora es?', 'cât e ceasul?'],
    ['I\'m lost', 'estoy perdido / estoy perdida', 'm-am rătăcit'], ['call a doctor!', '¡llame a un médico!', 'chemați un doctor!'], ['cheers!', '¡salud!', 'noroc!'], ['happy birthday', 'feliz cumpleaños', 'la mulți ani'],
    ['let\'s go', 'vamos', 'hai să mergem'], ['again, please', 'otra vez, por favor', 'încă o dată, vă rog'], ['I love you', 'te quiero', 'te iubesc'], ['good luck', 'buena suerte', 'baftă / noroc'],
  ] },
  { id: 'numbers', name: 'Numbers', icon: '🔢', words: [
    ['zero', 'cero', 'zero'], ['one', 'uno', 'unu'], ['two', 'dos', 'doi'], ['three', 'tres', 'trei'], ['four', 'cuatro', 'patru'], ['five', 'cinco', 'cinci'], ['six', 'seis', 'șase'], ['seven', 'siete', 'șapte'],
    ['eight', 'ocho', 'opt'], ['nine', 'nueve', 'nouă'], ['ten', 'diez', 'zece'], ['eleven', 'once', 'unsprezece'], ['twelve', 'doce', 'doisprezece'], ['twenty', 'veinte', 'douăzeci'], ['fifty', 'cincuenta', 'cincizeci'], ['one hundred', 'cien', 'o sută'], ['one thousand', 'mil', 'o mie'],
  ] },
  { id: 'time', name: 'Days & time', icon: '📅', words: [
    ['Monday', 'lunes', 'luni'], ['Tuesday', 'martes', 'marți'], ['Wednesday', 'miércoles', 'miercuri'], ['Thursday', 'jueves', 'joi'], ['Friday', 'viernes', 'vineri'], ['Saturday', 'sábado', 'sâmbătă'], ['Sunday', 'domingo', 'duminică'],
    ['today', 'hoy', 'azi / astăzi'], ['tomorrow', 'mañana', 'mâine'], ['yesterday', 'ayer', 'ieri'], ['now', 'ahora', 'acum'], ['later', 'más tarde', 'mai târziu'], ['the day', 'el día', 'ziua'], ['the week', 'la semana', 'săptămâna'], ['the month', 'el mes', 'luna'], ['the year', 'el año', 'anul'], ['the hour', 'la hora', 'ora'],
  ] },
  { id: 'food', name: 'Food & drink', icon: '🍽️', words: [
    ['the water', 'el agua', 'apa'], ['the bread', 'el pan', 'pâinea'], ['the coffee', 'el café', 'cafeaua'], ['the tea', 'el té', 'ceaiul'], ['the milk', 'la leche', 'laptele'], ['the wine', 'el vino', 'vinul'], ['the beer', 'la cerveza', 'berea'],
    ['the cheese', 'el queso', 'brânza'], ['the egg', 'el huevo', 'oul'], ['the meat', 'la carne', 'carnea'], ['the chicken', 'el pollo', 'puiul'], ['the fish', 'el pescado', 'peștele'], ['the apple', 'la manzana', 'mărul'], ['the soup', 'la sopa', 'supa'],
    ['the salt', 'la sal', 'sarea'], ['the sugar', 'el azúcar', 'zahărul'], ['breakfast', 'el desayuno', 'micul dejun'], ['lunch', 'el almuerzo', 'prânzul'], ['dinner', 'la cena', 'cina'],
    ['the bill, please', 'la cuenta, por favor', 'nota, vă rog'], ['I\'m hungry', 'tengo hambre', 'mi-e foame'], ['I\'m thirsty', 'tengo sed', 'mi-e sete'], ['delicious', 'delicioso', 'delicios'],
  ] },
  { id: 'travel', name: 'Travel & directions', icon: '✈️', words: [
    ['the airport', 'el aeropuerto', 'aeroportul'], ['the train station', 'la estación de tren', 'gara'], ['the bus', 'el autobús', 'autobuzul'], ['the train', 'el tren', 'trenul'], ['the ticket', 'el billete', 'biletul'], ['the hotel', 'el hotel', 'hotelul'],
    ['the street', 'la calle', 'strada'], ['the map', 'el mapa', 'harta'], ['the passport', 'el pasaporte', 'pașaportul'], ['the bathroom', 'el baño', 'baia'], ['left', 'izquierda', 'stânga'], ['right', 'derecha', 'dreapta'], ['straight ahead', 'todo recto', 'drept înainte'],
    ['near', 'cerca', 'aproape'], ['far', 'lejos', 'departe'], ['where is…?', '¿dónde está…?', 'unde este…?'], ['how much does it cost?', '¿cuánto cuesta?', 'cât costă?'], ['the beach', 'la playa', 'plaja'], ['the city', 'la ciudad', 'orașul'],
  ] },
  { id: 'family', name: 'Family & people', icon: '👪', words: [
    ['the mother', 'la madre', 'mama'], ['the father', 'el padre', 'tatăl'], ['the brother', 'el hermano', 'fratele'], ['the sister', 'la hermana', 'sora'], ['the son', 'el hijo', 'fiul'], ['the daughter', 'la hija', 'fiica'],
    ['the grandmother', 'la abuela', 'bunica'], ['the grandfather', 'el abuelo', 'bunicul'], ['the husband', 'el marido / el esposo', 'soțul'], ['the wife', 'la esposa', 'soția'], ['the child', 'el niño', 'copilul'], ['the friend (m)', 'el amigo', 'prietenul'], ['the friend (f)', 'la amiga', 'prietena'],
    ['the family', 'la familia', 'familia'], ['the man', 'el hombre', 'bărbatul'], ['the woman', 'la mujer', 'femeia'],
  ] },
  { id: 'shop', name: 'Shopping & colours', icon: '🛍️', words: [
    ['red', 'rojo', 'roșu'], ['blue', 'azul', 'albastru'], ['green', 'verde', 'verde'], ['yellow', 'amarillo', 'galben'], ['black', 'negro', 'negru'], ['white', 'blanco', 'alb'],
    ['big', 'grande', 'mare'], ['small', 'pequeño', 'mic'], ['cheap', 'barato', 'ieftin'], ['expensive', 'caro', 'scump'], ['the money', 'el dinero', 'banii'], ['the shop', 'la tienda', 'magazinul'], ['open', 'abierto', 'deschis'], ['closed', 'cerrado', 'închis'],
    ['the market', 'el mercado', 'piața'], ['the price', 'el precio', 'prețul'],
  ] },
  { id: 'verbs', name: 'Everyday verbs', icon: '🏃', words: [
    ['to be', 'ser / estar', 'a fi'], ['to have', 'tener', 'a avea'], ['to go', 'ir', 'a merge'], ['to come', 'venir', 'a veni'], ['to eat', 'comer', 'a mânca'], ['to drink', 'beber', 'a bea'],
    ['to speak', 'hablar', 'a vorbi'], ['to want', 'querer', 'a vrea'], ['to see', 'ver', 'a vedea'], ['to know', 'saber', 'a ști'], ['to do / to make', 'hacer', 'a face'], ['to sleep', 'dormir', 'a dormi'],
    ['to read', 'leer', 'a citi'], ['to write', 'escribir', 'a scrie'], ['to buy', 'comprar', 'a cumpăra'], ['to work', 'trabajar', 'a lucra'], ['to live (in a place)', 'vivir', 'a locui'], ['to understand', 'entender', 'a înțelege'],
  ] },
  { id: 'questions', name: 'Questions', icon: '❓', words: [
    ['what?', '¿qué?', 'ce?'], ['who?', '¿quién?', 'cine?'], ['where?', '¿dónde?', 'unde?'], ['when?', '¿cuándo?', 'când?'], ['why?', '¿por qué?', 'de ce?'], ['how?', '¿cómo?', 'cum?'], ['how much?', '¿cuánto?', 'cât?'], ['which?', '¿cuál?', 'care?'],
  ] },
  { id: 'feel', name: 'Feelings & describing', icon: '😊', words: [
    ['happy', 'feliz', 'fericit'], ['sad', 'triste', 'trist'], ['tired', 'cansado', 'obosit'], ['good', 'bueno', 'bun'], ['bad', 'malo', 'rău'], ['beautiful', 'hermoso / bonito', 'frumos'],
    ['hot', 'caliente', 'fierbinte'], ['cold', 'frío', 'rece'], ['new', 'nuevo', 'nou'], ['old (things)', 'viejo', 'vechi'], ['easy', 'fácil', 'ușor'], ['difficult', 'difícil', 'greu'],
  ] },
];
const IDX = { en: 0, es: 1, ro: 2 };
/** Every word as a card: { key (stable), topic, en, es, ro }. */
export const CARDS = TOPICS.flatMap((t) => t.words.map((w) => ({ key: `${t.id}:${w[0]}`, topic: t.id, en: w[0], es: w[1], ro: w[2] })));
/** A card's word in a language (its first form, for showing and saying). */
export const show = (card, lang) => String(card[lang] ?? '').split(/\s*\/\s*/)[0];
export const idxOf = (lang) => IDX[lang];

/** Short notes on each language, for learners. */
export const NOTES = {
  es: [
    ['Nouns are masculine or feminine', 'Most words ending in -o are masculine (el libro) and most ending in -a are feminine (la casa), with exceptions: el día, la mano. Learn each noun with its el or la.'],
    ['Adjectives come after the noun and agree with it', 'la casa blanca, los coches rojos.'],
    ['Two verbs for "to be"', 'ser for what something is (soy profesor, es alto) and estar for states and places (estoy cansado, está en Madrid).'],
    ['Tú and usted', 'tú is "you" for friends and family; usted is polite, for strangers and older people, and takes the verb like él/ella: ¿cómo está usted?'],
    ['¿ and ¡', 'Questions and exclamations open with an upside-down mark too: ¿Dónde está? ¡Hola!'],
    ['Accents matter', 'They show stress and can change the word: sí (yes) / si (if), tú (you) / tu (your), el (the) / él (he).'],
  ],
  ro: [
    ['Three genders', 'Nouns are masculine, feminine or neuter. Neuter nouns are like masculine ones in the singular and like feminine ones in the plural.'],
    ['"The" goes on the end', 'The definite article is a suffix: casă → casa (the house), băiat → băiatul (the boy), pâine → pâinea (the bread). "A/an" comes before: o casă, un băiat.'],
    ['Adjectives usually come after the noun', 'casa albă (the white house), un om bun (a good man).'],
    ['Polite "you"', 'tu is "you" for friends; dumneavoastră is polite. You hear it in vă rog (please, politely) beside te rog (to a friend).'],
    ['Five extra letters', 'ă (like the a in "about"), â and î (the same sound, a deep "i"), ș ("sh") and ț ("ts").'],
    ['A Latin language', 'Romanian comes from Latin like Spanish, so many words look alike: apa / el agua, luna / la luna, a vedea / ver.'],
  ],
  en: [
    ['No genders, one "the"', 'English nouns have no gender: the house, the man, the woman. "A" before a consonant sound, "an" before a vowel sound: a book, an apple, an hour.'],
    ['Word order is fixed', 'Subject, verb, object: "Maria eats an apple." Adjectives come before the noun: "a red car".'],
    ['Verbs change little', 'In the present only he, she and it add -s: I work, she works.'],
    ['Questions with do', '"Do you speak Spanish?" "Does she live here?" In the negative: "I don\'t know."'],
    ['Spelling and sound', 'Spelling isn\'t phonetic: "though", "through" and "tough" all sound different. Learn each word by hearing it too.'],
  ],
};
