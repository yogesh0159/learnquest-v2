/**
 * Questions for every age, in English, Hindi and Marathi:
 *   made from numbers ... count, money, time, percent, logic (everyday planning)
 *   from a bank ......... life (life skills and safety), gk (rights and everyday India), science, tech, why (question-science.js, each with a tip)
 * Only questions that help in real life: shopping, bills, medicine, travel, safety.  No trivia, no abstract puzzles
 * A generated question keeps English text and answers; `meta` says how to say it in another language, so the language can be switched at any time.
 * To add a bank question, add one line to LIFE or to question-science.js: ages, question in 3 languages, [right, wrong, wrong] in 3 languages (short answers: they stand on the road).
 */
import { getQuestionGenerator, registerQuestionGenerator } from "./question-generator.js";
import { pick, range, shuffle } from "./rng.js";
import { RIGHTS, SCIENCE, TECH, WHY } from "./question-science.js";

const AGE_CODE = { little: "L", kids: "K", junior: "J", teen: "T", adult: "A", senior: "S" };
// numbers and years are the same in every language: ["112", "123", "999"] once is enough
const LIFE = [
  ["L", "Before eating, what do we wash?", "खाने से पहले हम क्या धोते हैं?", "जेवणापूर्वी आपण काय धुतो?", ["Hands", "Shoes", "Toys"], ["हाथ", "जूते", "खिलौने"], ["हात", "बूट", "खेळणी"]],
  ["LK", "Which traffic light means STOP?", "रुकने का सिग्नल किस रंग का होता है?", "थांबण्याचा सिग्नल कोणत्या रंगाचा असतो?", ["Red", "Green", "Blue"], ["लाल", "हरा", "नीला"], ["लाल", "हिरवा", "निळा"]],
  ["L", "How often do we brush our teeth?", "हम दाँत कितनी बार साफ़ करते हैं?", "आपण दात किती वेळा घासतो?", ["Twice a day", "Once a week", "Never"], ["दिन में दो बार", "हफ़्ते में एक बार", "कभी नहीं"], ["दिवसातून दोनदा", "आठवड्यातून एकदा", "कधीच नाही"]],
  ["LK", "Where does rubbish go?", "कूड़ा कहाँ डालते हैं?", "कचरा कुठे टाकायचा?", ["Dustbin", "Road", "River"], ["कूड़ेदान", "सड़क", "नदी"], ["कचरापेटी", "रस्ता", "नदी"]],
  ["L", "Somebody helps you. What do you say?", "कोई मदद करे तो हम क्या कहते हैं?", "कोणी मदत केली तर आपण काय म्हणतो?", ["Thank you", "Go away", "Nothing"], ["धन्यवाद", "चले जाओ", "कुछ नहीं"], ["धन्यवाद", "निघून जा", "काहीच नाही"]],
  ["LK", "You are lost in a crowd. Who can help?", "भीड़ में खो जाओ तो कौन मदद करेगा?", "गर्दीत हरवलात तर कोण मदत करेल?", ["Police", "A toy", "A tree"], ["पुलिस", "खिलौना", "पेड़"], ["पोलीस", "खेळणे", "झाड"]],
  ["L", "It is raining. What do you take along?", "बारिश हो रही है। साथ क्या ले जाओगे?", "पाऊस पडतोय. सोबत काय घ्याल?", ["Umbrella", "Pillow", "Spoon"], ["छाता", "तकिया", "चम्मच"], ["छत्री", "उशी", "चमचा"]],
  ["L", "The pan is very hot. What do you do?", "तवा बहुत गरम है। क्या करोगे?", "तवा खूप गरम आहे. काय कराल?", ["Don't touch", "Touch it", "Lick it"], ["नहीं छुएँगे", "छुएँगे", "चाटेंगे"], ["हात लावणार नाही", "हात लावणार", "चाटणार"]],
  ["K", "Where is it safe to cross the road?", "सड़क कहाँ से पार करनी चाहिए?", "रस्ता कुठून ओलांडावा?", ["Zebra crossing", "Between cars", "On a bend"], ["ज़ेबरा क्रॉसिंग", "गाड़ियों के बीच", "मोड़ पर"], ["झेब्रा क्रॉसिंग", "गाड्यांमधून", "वळणावर"]],
  ["KJ", "Which number do you call in any emergency in India?", "भारत में किसी भी आपातकाल में कौन सा नंबर मिलाते हैं?", "भारतात कोणत्याही आपत्तीत कोणता नंबर लावायचा?", ["112", "123", "555"]],
  ["KJ", "A stranger online asks for your address. What do you do?", "ऑनलाइन कोई अजनबी तुम्हारा पता माँगे तो क्या करोगे?", "ऑनलाइन अनोळखी व्यक्तीने पत्ता विचारला तर काय कराल?", ["Tell a parent", "Send it", "Send a photo"], ["घर में बताएँगे", "भेज देंगे", "फ़ोटो भेजेंगे"], ["पालकांना सांगू", "पाठवून देऊ", "फोटो पाठवू"]],
  ["KJ", "Which snack is the healthiest?", "सबसे सेहतमंद नाश्ता कौन सा है?", "सर्वात आरोग्यदायी खाऊ कोणता?", ["Fruit", "Chips", "Candy"], ["फल", "चिप्स", "टॉफ़ी"], ["फळ", "चिप्स", "चॉकलेट"]],
  ["KJ", "A tap is left running. What do you do?", "नल खुला छूट गया है। क्या करोगे?", "नळ चालू राहिला आहे. काय कराल?", ["Close it", "Leave it on", "Open another"], ["बंद करेंगे", "चलने देंगे", "दूसरा खोलेंगे"], ["बंद करू", "चालू ठेवू", "दुसरा उघडू"]],
  ["KJ", "There is a fire in the building. How do you get out?", "इमारत में आग लगी है। बाहर कैसे निकलोगे?", "इमारतीत आग लागली आहे. बाहेर कसे पडाल?", ["Stairs", "Lift", "Window"], ["सीढ़ियों से", "लिफ़्ट से", "खिड़की से"], ["जिन्याने", "लिफ्टने", "खिडकीतून"]],
  ["J", "What protects your head on a bicycle?", "साइकिल पर सिर को कौन बचाता है?", "सायकलवर डोक्याचे रक्षण काय करते?", ["Helmet", "Cap", "Scarf"], ["हेलमेट", "टोपी", "स्कार्फ़"], ["हेल्मेट", "टोपी", "स्कार्फ"]],
  ["JT", "Which password is the strongest?", "सबसे मज़बूत पासवर्ड कौन सा है?", "सर्वात मजबूत पासवर्ड कोणता?", ["Tr7!ganga#Ox", "123456", "password"]],
  ["JT", "A classmate is bullied online. What is the best step?", "किसी सहपाठी को ऑनलाइन सताया जा रहा है। सबसे अच्छा कदम?", "वर्गमित्राला ऑनलाइन त्रास दिला जातोय. सर्वात चांगले पाऊल?", ["Tell an adult", "Join in", "Laugh"], ["बड़ों को बताना", "साथ में सताना", "हँसना"], ["मोठ्यांना सांगणे", "त्रासात सामील होणे", "हसणे"]],
  ["TAS", "A caller \"from the bank\" asks for your OTP. What do you do?", "\"बैंक से\" फ़ोन करने वाला OTP माँगे तो क्या करेंगे?", "\"बँकेतून\" फोन करणाऱ्याने OTP मागितला तर काय कराल?", ["Never share it", "Tell him", "Send an SMS"], ["कभी नहीं बताएँगे", "बता देंगे", "SMS करेंगे"], ["कधीही सांगणार नाही", "सांगून टाकू", "SMS करू"]],
  ["TAS", "Do you need your UPI PIN to RECEIVE money?", "क्या UPI से पैसे पाने के लिए PIN डालना पड़ता है?", "UPI ने पैसे मिळवण्यासाठी PIN टाकावा लागतो का?", ["No, never", "Yes, always", "Only at night"], ["नहीं, कभी नहीं", "हाँ, हमेशा", "सिर्फ़ रात में"], ["नाही, कधीच नाही", "हो, नेहमी", "फक्त रात्री"]],
  ["TAS", "Which helpline takes cyber fraud reports in India?", "भारत में साइबर ठगी की शिकायत किस नंबर पर होती है?", "भारतात सायबर फसवणुकीची तक्रार कोणत्या नंबरवर करतात?", ["1930", "2000", "1234"]],
  ["T", "How many hours should teenagers sleep?", "किशोरों को कितने घंटे सोना चाहिए?", "किशोरवयीन मुलांनी किती तास झोपावे?", ["8\u201310", "4\u20135", "2\u20133"]],
  ["TAS", "\"You won \u20b910 lakh, click here!\" What is this message?", "\"आपने \u20b910 लाख जीते, यहाँ क्लिक करें!\" यह संदेश क्या है?", "\"तुम्ही \u20b910 लाख जिंकलात, इथे क्लिक करा!\" हा संदेश काय आहे?", ["A scam", "Good luck", "A gift"], ["ठगी", "अच्छी किस्मत", "तोहफ़ा"], ["फसवणूक", "चांगले नशीब", "भेट"]],
  ["TA", "Who must wear a helmet on a motorbike?", "मोटरसाइकिल पर हेलमेट किसे पहनना ज़रूरी है?", "मोटारसायकलवर हेल्मेट कोणी घालायलाच हवे?", ["Both riders", "Only the driver", "Nobody"], ["दोनों सवारों को", "सिर्फ़ चालक को", "किसी को नहीं"], ["दोघांनीही", "फक्त चालकाने", "कोणीही नाही"]],
  ["AS", "Which helpline is for senior citizens in India (Elderline)?", "भारत में वरिष्ठ नागरिकों की हेल्पलाइन (एल्डरलाइन) कौन सी है?", "भारतात ज्येष्ठ नागरिकांची हेल्पलाइन (एल्डरलाइन) कोणती?", ["14567", "10000", "55555"]],
  ["AS", "How much brisk activity a week does the WHO advise for adults?", "WHO के अनुसार वयस्कों को हफ़्ते में कम से कम कितनी कसरत करनी चाहिए?", "WHO नुसार प्रौढांनी आठवड्यात किमान किती व्यायाम करावा?", ["150 minutes", "10 minutes", "None"], ["150 मिनट", "10 मिनट", "बिल्कुल नहीं"], ["150 मिनिटे", "10 मिनिटे", "अजिबात नाही"]],
  ["TAS", "You smell cooking gas at home. What do you do first?", "घर में गैस की गंध आ रही है। सबसे पहले क्या करेंगे?", "घरात गॅसचा वास येतोय. आधी काय कराल?", ["Open windows", "Light a match", "Turn on the fan"], ["खिड़कियाँ खोलेंगे", "माचिस जलाएँगे", "पंखा चलाएँगे"], ["खिडक्या उघडू", "काडी पेटवू", "पंखा लावू"]],
  ["AS", "A stranger on the phone wants you to install a screen-sharing app. What do you do?", "फ़ोन पर कोई अजनबी स्क्रीन शेयर करने वाला ऐप डालने को कहे तो?", "फोनवर अनोळखी व्यक्तीने स्क्रीन शेअरिंग ॲप टाकायला सांगितले तर?", ["Refuse", "Install it", "Give the code"], ["मना करेंगे", "इंस्टॉल करेंगे", "कोड दे देंगे"], ["नकार देऊ", "इंस्टॉल करू", "कोड सांगू"]],
  ["AS", "Which of these has the most salt?", "इनमें सबसे ज़्यादा नमक किसमें होता है?", "यांपैकी सर्वात जास्त मीठ कशात असते?", ["Pickle", "Banana", "Milk"], ["अचार", "केला", "दूध"], ["लोणचे", "केळे", "दूध"]],
  ["TAS", "One side of the face droops and speech is slurred. What could it be?", "चेहरा एक ओर लटक जाए और बोली लड़खड़ाए, तो यह क्या हो सकता है?", "चेहऱ्याची एक बाजू झुकली आणि बोलणे अडखळले, तर काय असू शकते?", ["A stroke", "A cold", "Hunger"], ["स्ट्रोक (लकवा)", "ज़ुकाम", "भूख"], ["पक्षाघात", "सर्दी", "भूक"]],
];
const slug = (text) => [...text].reduce((h, c) => (Math.imul(h, 31) + c.codePointAt(0)) >>> 0, 7).toString(36);        // the id comes from the English question, so adding or moving lines never mixes up saved cards
const entry = (kind, [ages, en, hi, mr, a, ahi, amr, fen, fhi, fmr]) => ({ id: `${kind}-${slug(en)}`, ages, q: { en, hi, mr }, a: { en: a, hi: ahi || a, mr: amr || a }, fact: fen ? { en: fen, hi: fhi, mr: fmr } : null });
export const BANKS = Object.freeze(Object.fromEntries(Object.entries({ life: LIFE, gk: RIGHTS, science: SCIENCE, tech: TECH, why: WHY }).map(([kind, list]) => [kind, list.map((x) => entry(kind, x))])));
const BANK_ICON = { life: "\u{1F6DF}", gk: "\u2696\uFE0F", science: "\u{1F52C}", tech: "\u{1F4BB}", why: "\u{1F914}" };
/** every fact that can be collected: [{ id, subject, icon }] */
export const FACTS = Object.freeze(Object.entries(BANKS).flatMap(([subject, list]) => list.filter((e) => e.fact).map((e) => ({ id: e.id, subject, icon: BANK_ICON[subject] }))));
export const factText = (id, lang = "en") => { const f = BY_ID.get(id)?.fact; return f ? f[lang] || f.en : ""; };
const BY_ID = new Map(Object.values(BANKS).flat().map((e) => [e.id, e]));
const DAYS = { en: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], hi: ["सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार", "रविवार"], mr: ["सोमवार", "मंगळवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार", "रविवार"] };

/* ---- number questions: [question, explanation] in three languages ---- */
export const TEMPLATES = Object.freeze({
  count:    { icon: "\u{1F522}", en: ["How many? {e}", "There are {r}."], hi: ["कितने हैं? {e}", "कुल {r} हैं।"], mr: ["किती आहेत? {e}", "एकूण {r} आहेत."] },
  m_total:  { icon: "\u{1F6D2}", en: ["A pen costs \u20b9{a} and a notebook \u20b9{b}. How much together?", "\u20b9{a} + \u20b9{b} = {r}"], hi: ["पेन \u20b9{a} का और कॉपी \u20b9{b} की है। कुल कितने रुपये?", "\u20b9{a} + \u20b9{b} = {r}"], mr: ["पेन \u20b9{a} आणि वही \u20b9{b}. एकूण किती रुपये?", "\u20b9{a} + \u20b9{b} = {r}"] },
  m_change: { icon: "\u{1F4B5}", en: ["You buy something for \u20b9{a} and pay \u20b9{b}. How much change?", "\u20b9{b} \u2212 \u20b9{a} = {r}"], hi: ["\u20b9{a} का सामान लिया और \u20b9{b} दिए। कितने वापस मिलेंगे?", "\u20b9{b} \u2212 \u20b9{a} = {r}"], mr: ["\u20b9{a} ची वस्तू घेतली आणि \u20b9{b} दिले. किती परत मिळतील?", "\u20b9{b} \u2212 \u20b9{a} = {r}"] },
  m_times:  { icon: "\u{1F96D}", en: ["Mangoes cost \u20b9{a} a kilo. What do {b} kilos cost?", "{b} \u00d7 \u20b9{a} = {r}"], hi: ["आम \u20b9{a} किलो हैं। {b} किलो के कितने?", "{b} \u00d7 \u20b9{a} = {r}"], mr: ["आंबे \u20b9{a} किलो आहेत. {b} किलोचे किती?", "{b} \u00d7 \u20b9{a} = {r}"] },
  m_off:    { icon: "\u{1F3F7}\uFE0F", en: ["A \u20b9{a} shirt is {b}% off. What do you pay?", "{b}% of \u20b9{a} is \u20b9{c}, so you pay {r}"], hi: ["\u20b9{a} की कमीज़ पर {b}% छूट है। कितने देने होंगे?", "\u20b9{a} का {b}% = \u20b9{c}, इसलिए {r} देने होंगे"], mr: ["\u20b9{a} च्या शर्टवर {b}% सूट आहे. किती द्यावे लागतील?", "\u20b9{a} चे {b}% = \u20b9{c}, म्हणून {r} द्यावे लागतील"] },
  m_split:  { icon: "\u{1F37D}\uFE0F", en: ["{b} friends share a bill of \u20b9{a} equally. How much each?", "\u20b9{a} \u00f7 {b} = {r}"], hi: ["{b} दोस्त \u20b9{a} का बिल बराबर बाँटते हैं। हर एक कितने देगा?", "\u20b9{a} \u00f7 {b} = {r}"], mr: ["{b} मित्र \u20b9{a} चे बिल समान वाटून घेतात. प्रत्येकी किती?", "\u20b9{a} \u00f7 {b} = {r}"] },
  m_si:     { icon: "\u{1F3E6}", en: ["\u20b9{a} at {b}% simple interest a year. How much interest in {c} years?", "\u20b9{a} \u00d7 {b}% \u00d7 {c} = {r}"], hi: ["\u20b9{a} पर {b}% सालाना साधारण ब्याज। {c} साल में कितना ब्याज?", "\u20b9{a} \u00d7 {b}% \u00d7 {c} = {r}"], mr: ["\u20b9{a} वर वार्षिक {b}% सरळव्याज. {c} वर्षांत किती व्याज?", "\u20b9{a} \u00d7 {b}% \u00d7 {c} = {r}"] },
  t_hours:  { icon: "\u{1F552}", en: ["It is {a}. What time is it {b} hours later?", "{b} hours after {a} it is {r}"], hi: ["अभी {a} बजे हैं। {b} घंटे बाद क्या समय होगा?", "{a} के {b} घंटे बाद {r}"], mr: ["आता {a} वाजले आहेत. {b} तासांनी किती वाजतील?", "{a} नंतर {b} तासांनी {r}"] },
  t_min:    { icon: "\u23F0", en: ["School starts at {b}. It is {a}. How many minutes are left?", "From {a} to {b}: {r} minutes"], hi: ["स्कूल {b} बजे है। अभी {a} बजे हैं। कितने मिनट बचे हैं?", "{a} से {b} तक: {r} मिनट"], mr: ["शाळा {b} वाजता आहे. आता {a} वाजले आहेत. किती मिनिटे उरली?", "{a} ते {b}: {r} मिनिटे"] },
  t_end:    { icon: "\u{1F3AC}", en: ["A film starts at {a} and runs {b} h {c} min. When does it end?", "{a} + {b} h {c} min = {r}"], hi: ["फ़िल्म {a} पर शुरू होती है और {b} घं {c} मि चलती है। कब ख़त्म होगी?", "{a} + {b} घं {c} मि = {r}"], mr: ["चित्रपट {a} ला सुरू होतो आणि {b} ता {c} मि चालतो. कधी संपेल?", "{a} + {b} ता {c} मि = {r}"] },
  t_speed:  { icon: "\u{1F686}", en: ["A train runs at {a} km/h for {b} hours. How many km?", "{a} \u00d7 {b} = {r} km"], hi: ["ट्रेन {a} किमी/घंटा से {b} घंटे चलती है। कितने किमी?", "{a} \u00d7 {b} = {r} किमी"], mr: ["रेल्वे ताशी {a} किमी वेगाने {b} तास धावते. किती किमी?", "{a} \u00d7 {b} = {r} किमी"] },
  p_half:   { icon: "\u{1F373}", en: ["A recipe for 4 people needs {a} g of flour. How much for 2 people?", "Half of {a} g is {r} g"], hi: ["4 लोगों की रेसिपी में {a} ग्राम आटा लगता है। 2 लोगों के लिए कितना?", "{a} ग्राम का आधा {r} ग्राम"], mr: ["4 जणांच्या पाककृतीला {a} ग्रॅम पीठ लागते. 2 जणांसाठी किती?", "{a} ग्रॅमचे अर्धे {r} ग्रॅम"] },
  p_of:     { icon: "\u{1F437}", en: ["You save {b}% of \u20b9{a}. How much is that?", "\u20b9{a} \u00d7 {b} \u00f7 100 = {r}"], hi: ["आप \u20b9{a} में से {b}% बचाते हैं। कितने रुपये हुए?", "\u20b9{a} \u00d7 {b} \u00f7 100 = {r}"], mr: ["तुम्ही \u20b9{a} पैकी {b}% बचत करता. किती रुपये झाले?", "\u20b9{a} \u00d7 {b} \u00f7 100 = {r}"] },
  p_frac:   { icon: "\u{1F4DD}", en: ["You got {a} out of {b} marks. How many percent is that?", "{a} \u00f7 {b} \u00d7 100 = {r}"], hi: ["{b} में से {a} अंक मिले। कितने प्रतिशत हुए?", "{a} \u00f7 {b} \u00d7 100 = {r}"], mr: ["{b} पैकी {a} गुण मिळाले. किती टक्के झाले?", "{a} \u00f7 {b} \u00d7 100 = {r}"] },
  p_up:     { icon: "\u{1F3E0}", en: ["The rent of \u20b9{a} goes up by {b}%. What is the new rent?", "\u20b9{a} + \u20b9{c} = {r}"], hi: ["\u20b9{a} का किराया {b}% बढ़ गया। नया किराया कितना?", "\u20b9{a} + \u20b9{c} = {r}"], mr: ["\u20b9{a} भाडे {b}% वाढले. नवे भाडे किती?", "\u20b9{a} + \u20b9{c} = {r}"] },
  l_day:    { icon: "\u{1F4C5}", en: ["Today is {a}. Which day is it in {b} days?", "{b} days after {a} is {r}"], hi: ["आज {a} है। {b} दिन बाद कौन सा दिन होगा?", "{a} के {b} दिन बाद {r}"], mr: ["आज {a} आहे. {b} दिवसांनी कोणता वार असेल?", "{a} नंतर {b} दिवसांनी {r}"] },
  l_dose:   { icon: "\u{1F48A}", en: ["A medicine every {b} hours. The first tablet is at {a}. When is the next one?", "{a} + {b} hours = {r}"], hi: ["दवा हर {b} घंटे में लेनी है। पहली गोली {a} बजे ली। अगली कब?", "{a} + {b} घंटे = {r}"], mr: ["औषध दर {b} तासांनी घ्यायचे आहे. पहिली गोळी {a} वाजता घेतली. पुढची कधी?", "{a} + {b} तास = {r}"] },
  l_leave:  { icon: "\u{1F68C}", en: ["The bus leaves at {a}. The walk takes {b} minutes. When must you leave home at the latest?", "{a} \u2212 {b} minutes = {r}"], hi: ["बस {a} बजे छूटती है। पैदल {b} मिनट लगते हैं। घर से ज़्यादा से ज़्यादा कब निकलें?", "{a} \u2212 {b} मिनट = {r}"], mr: ["बस {a} वाजता सुटते. चालत {b} मिनिटे लागतात. घरातून जास्तीत जास्त कधी निघावे?", "{a} \u2212 {b} मिनिटे = {r}"] },
  l_fuel:   { icon: "\u{1F6F5}", en: ["A scooter runs {a} km on one litre. How many litres for {b} km?", "{b} \u00f7 {a} = {r}"], hi: ["स्कूटर एक लीटर में {a} किमी चलता है। {b} किमी के लिए कितने लीटर?", "{b} \u00f7 {a} = {r}"], mr: ["स्कूटर एका लिटरमध्ये {a} किमी चालते. {b} किमीसाठी किती लिटर?", "{b} \u00f7 {a} = {r}"] },
  l_units:  { icon: "\u{1F4A1}", en: ["You used {a} units of electricity at \u20b9{b} a unit. How much is the bill?", "{a} \u00d7 \u20b9{b} = {r}"], hi: ["बिजली की {a} यूनिट ख़र्च हुईं, एक यूनिट \u20b9{b} की। बिल कितना?", "{a} \u00d7 \u20b9{b} = {r}"], mr: ["विजेचे {a} युनिट वापरले, एक युनिट \u20b9{b}. बिल किती?", "{a} \u00d7 \u20b9{b} = {r}"] },
  l_data:   { icon: "\u{1F4F6}", en: ["A plan gives {a} GB a day for {b} days. How many GB in all?", "{a} \u00d7 {b} = {r} GB"], hi: ["प्लान में {b} दिन तक रोज़ {a} GB मिलता है। कुल कितने GB?", "{a} \u00d7 {b} = {r} GB"], mr: ["प्लॅनमध्ये {b} दिवस रोज {a} GB मिळतो. एकूण किती GB?", "{a} \u00d7 {b} = {r} GB"] },
  l_recipe: { icon: "\u{1F35A}", en: ["For {a} people you cook {b} g of rice. How much for {c} people?", "{b} \u00f7 {a} \u00d7 {c} = {r} g"], hi: ["{a} लोगों के लिए {b} ग्राम चावल पकाते हैं। {c} लोगों के लिए कितना?", "{b} \u00f7 {a} \u00d7 {c} = {r} ग्राम"], mr: ["{a} जणांसाठी {b} ग्रॅम तांदूळ शिजवता. {c} जणांसाठी किती?", "{b} \u00f7 {a} \u00d7 {c} = {r} ग्रॅम"] },
  l_cheap:  { icon: "\u{1F6CD}\uFE0F", en: ["Rice: 1 kg for \u20b9{a}, 5 kg for \u20b9{b}, 10 kg for \u20b9{c}. Which is cheapest per kilo?", "Per kilo: \u20b9{a}, \u20b9{d}, \u20b9{e}"], hi: ["चावल: 1 किलो \u20b9{a}, 5 किलो \u20b9{b}, 10 किलो \u20b9{c}। प्रति किलो सबसे सस्ता कौन सा?", "प्रति किलो: \u20b9{a}, \u20b9{d}, \u20b9{e}"], mr: ["तांदूळ: 1 किलो \u20b9{a}, 5 किलो \u20b9{b}, 10 किलो \u20b9{c}. प्रति किलो सर्वात स्वस्त कोणता?", "प्रति किलो: \u20b9{a}, \u20b9{d}, \u20b9{e}"] },
  l_work:   { icon: "\u{1F477}", en: ["{a} workers build a wall in {b} hours. How many hours do {c} workers need?", "{a} \u00d7 {b} = {d} hours of work, \u00f7 {c} = {r}"], hi: ["{a} मज़दूर एक दीवार {b} घंटे में बनाते हैं। {c} मज़दूरों को कितने घंटे लगेंगे?", "{a} \u00d7 {b} = {d} घंटे का काम, \u00f7 {c} = {r}"], mr: ["{a} कामगार एक भिंत {b} तासांत बांधतात. {c} कामगारांना किती तास लागतील?", "{a} \u00d7 {b} = {d} तासांचे काम, \u00f7 {c} = {r}"] },
});

const int = (rng, lo, hi) => Math.floor(range(rng, lo, hi + 1));
const fill = (s, v) => s.replace(/\{(\w)\}/g, (_, k) => v[k] ?? "");
const day = (v, lang) => { const i = DAYS.en.indexOf(v); return i < 0 ? v : DAYS[lang][i]; };
const clock = (min) => { const m = ((min % 720) + 720) % 720; return `${Math.floor(m / 60) || 12}:${String(m % 60).padStart(2, "0")}`; };

/** Builds a question from a template. `near` = plausible wrong results; the rest is filled up around the right one. */
function make(rng, id, v, right, near = [], fmt = (x) => x) {
  const wrong = []; const step = Math.abs(right) >= 200 ? 50 : Math.abs(right) >= 40 ? 10 : Math.abs(right) >= 15 ? 2 : 1;
  for (const x of [...shuffle(rng, near), ...shuffle(rng, [right + step, right - step, right + 2 * step]), right + 3 * step, right + 4 * step]) if (Number.isFinite(x) && x > 0 && x !== right && !wrong.includes(x)) wrong.push(+x.toFixed(2));
  return tpl(id, { ...v, r: fmt(right) }, fmt(right), wrong.slice(0, 2).map(fmt));
}
const tpl = (id, v, answer, distractors) => { const t = TEMPLATES[id]; const text = fill(t.en[0], v); return { text, answer, distractors, explanation: fill(t.en[1], v), spoken: text, meta: { kind: "tpl", id, v } }; };
const rupees = (x) => `\u20b9${x}`;
const each = (level, list) => list[Math.max(0, Math.min(list.length, level) - 1)];      // level 1 = the first entry, above the list = the last

registerQuestionGenerator("count", ({ rng, level }) => { const n = int(rng, 2, level > 1 ? 10 : 7); return make(rng, "count", { e: pick(rng, ["\u{1F34E}", "\u{1F96D}", "\u{1F412}", "\u{1F99C}", "\u2B50", "\u{1F388}"]).repeat(n) }, n); });
registerQuestionGenerator("money", ({ rng, level }) => pick(rng, each(level, [["total"], ["total", "change"], ["change", "times"], ["times", "off", "split"], ["off", "split", "change"], ["off", "si", "split"]]).map((k) => ({
  total() { const a = int(rng, 2, level > 1 ? 40 : 10), b = int(rng, 5, level > 1 ? 60 : 10); return make(rng, "m_total", { a, b }, a + b, [a + b + 10, a + b - 1], rupees); },
  change() { const b = pick(rng, level > 3 ? [500, 1000, 2000] : level > 2 ? [100, 200] : [20, 50, 100]); const a = level > 3 ? int(rng, 11, b / 10 - 3) * 10 + 5 : int(rng, 3, b - 2); return make(rng, "m_change", { a, b }, b - a, [b - a + 10, b - a + 1, b - a - 10], rupees); },
  times() { const a = int(rng, 3, level > 3 ? 18 : 9) * 10, b = int(rng, 2, level > 3 ? 7 : 5); return make(rng, "m_times", { a, b }, a * b, [a * (b + 1), a * (b - 1), a + b * 10], rupees); },
  off() { const a = int(rng, 2, level > 5 ? 24 : 10) * 100, b = pick(rng, level > 5 ? [15, 20, 30, 35, 40] : [10, 20, 25, 50]); const c = (a * b) / 100; return make(rng, "m_off", { a, b, c }, a - c, [c, a - b, a - c + 50], rupees); },
  split() { const b = int(rng, 3, level > 4 ? 8 : 5), r = int(rng, 4, level > 4 ? 45 : 20) * 10; return make(rng, "m_split", { a: r * b, b }, r, [r + 20, r - 10, r * 2], rupees); },
  si() { const a = int(rng, 1, 9) * 1000, b = int(rng, 4, 12), c = int(rng, 2, 4); return make(rng, "m_si", { a, b, c }, (a * b * c) / 100, [(a * b) / 100, (a * b * (c + 1)) / 100], rupees); },
})[k]))());
registerQuestionGenerator("time", ({ rng, level }) => pick(rng, each(level, [["hours"], ["hours", "min"], ["min", "end"], ["min", "end"], ["end", "speed"]]).map((k) => ({
  hours() { const h = int(rng, 1, 12), b = int(rng, 1, level > 1 ? 6 : 3); return make(rng, "t_hours", { a: `${h}:00`, b }, h * 60 + b * 60, [(h + b + 1) * 60, (h + b - 1) * 60, (h + b + 2) * 60], clock); },
  min() { const start = int(rng, 6, 9) * 60 + int(rng, 0, 7) * 5, r = int(rng, 2, level > 2 ? 14 : 6) * 5; return make(rng, "t_min", { a: clock(start), b: clock(start + r) }, r, [r + 5, r - 5, r + 10]); },
  end() { const start = int(rng, 1, 9) * 60 + int(rng, 0, 11) * 5, b = int(rng, 1, 2), c = int(rng, 1, 11) * 5; const e = start + b * 60 + c; return make(rng, "t_end", { a: clock(start), b, c }, e, [e + 60, e - 10, e + 10], clock); },
  speed() { const a = int(rng, 4, 12) * 10, b = pick(rng, [1.5, 2, 2.5, 3, 4]); return make(rng, "t_speed", { a, b }, a * b, [a * (b + 1), a * b + 10, a * b - 20]); },
})[k]))());
registerQuestionGenerator("percent", ({ rng, level }) => pick(rng, each(level, [["half"], ["half"], ["half", "of"], ["of", "frac"], ["of", "frac", "up"], ["of", "frac", "up"]]).map((k) => ({
  half() { const r = int(rng, 4, level > 2 ? 30 : 12) * 25; return make(rng, "p_half", { a: r * 2 }, r, [r * 2, r + 50, r - 25]); },
  of() { const b = pick(rng, level > 4 ? [5, 15, 20, 30, 40] : [10, 20, 25, 50]), a = int(rng, 2, level > 4 ? 30 : 10) * 100; const r = (a * b) / 100; return make(rng, "p_of", { a, b }, r, [r * 2, r + 10, r / 2], rupees); },
  frac() { const [a, b] = pick(rng, level > 4 ? [[18, 20], [15, 25], [42, 50], [13, 20], [21, 25], [33, 50], [60, 80]] : [[10, 20], [5, 20], [15, 20], [20, 50], [25, 50], [40, 50]]); const r = (100 * a) / b; return make(rng, "p_frac", { a, b }, r, [r > 90 ? r - 10 : r + 10, r - 5, r > 94 ? r - 15 : r + 5], (x) => `${x}%`); },
  up() { const b = pick(rng, [5, 10, 15, 20]), a = int(rng, 6, 40) * 500, c = (a * b) / 100; return make(rng, "p_up", { a, b, c }, a + c, [a + b, a - c, a + 2 * c], rupees); },
})[k]))());
registerQuestionGenerator("logic", ({ rng, level }) => pick(rng, each(level, [["day", "recipe"], ["day", "leave", "recipe"], ["day", "leave", "dose", "recipe", "data"], ["dose", "fuel", "units", "cheap", "leave", "work"], ["units", "cheap", "fuel", "work", "dose", "data"]]).map((k) => ({
  day() { const i = int(rng, 0, 6), b = level > 2 ? pick(rng, [7, 8, 10, 14, 15, 21, 30]) : int(rng, 2, 6), r = (i + b) % 7; return tpl("l_day", { a: DAYS.en[i], b, r: DAYS.en[r] }, DAYS.en[r], shuffle(rng, [1, 2, 5, 6]).slice(0, 2).map((d) => DAYS.en[(r + d) % 7])); },
  dose() { const start = int(rng, 6, 10) * 60 + pick(rng, [0, 30]), b = pick(rng, [4, 6, 8]); const e = start + b * 60; return make(rng, "l_dose", { a: clock(start), b }, e, [e + 60, e - 60, e + 120], clock); },
  leave() { const at = int(rng, 7, 11) * 60 + int(rng, 0, 11) * 5, b = int(rng, 2, level > 3 ? 9 : 5) * 5; const e = at - b; return make(rng, "l_leave", { a: clock(at), b }, e, [e + 10, e - 60, at + b], clock); },
  fuel() { const a = pick(rng, [40, 45, 50, 60]), r = int(rng, 2, 7); return make(rng, "l_fuel", { a, b: a * r }, r, [r + 1, r - 1, r + 2]); },
  units() { const b = pick(rng, [5, 6, 7, 8]), a = int(rng, 4, level > 4 ? 30 : 15) * 10; return make(rng, "l_units", { a, b }, a * b, [a * b + 100, a * (b - 1), a + b], rupees); },
  data() { const a = pick(rng, [1.5, 2, 3]), b = pick(rng, level > 3 ? [28, 56, 84] : [10, 20, 28]); return make(rng, "l_data", { a, b }, a * b, [a * b + 10, b, a * b + b]); },
  recipe() { const a = pick(rng, [2, 4]), one = pick(rng, [50, 75, 100]), c = a * int(rng, 2, 3); return make(rng, "l_recipe", { a, b: a * one, c }, one * c, [one * (c - a) + a * one * 3, a * one, one * c + 100]); },
  cheap() { const base = int(rng, 45, 80); const [a, d, e] = shuffle(rng, [base, base + int(rng, 2, 5), base + int(rng, 6, 10)]); const packs = ["1 kg", "5 kg", "10 kg"], i = [a, d, e].indexOf(base); return tpl("l_cheap", { a, b: 5 * d, c: 10 * e, d, e }, packs[i], packs.filter((_, k) => k !== i)); },
  work() { const [a, c] = pick(rng, [[2, 4], [3, 6], [6, 3], [4, 8], [4, 2], [6, 2], [2, 6]]), b = int(rng, 1, 3) * (c / Math.min(a, c)) * 2; return make(rng, "l_work", { a, b, c, d: a * b }, (a * b) / c, [(b * c) / a, b, (a * b) / c + 1]); },
})[k]))());
const oldScience = getQuestionGenerator("science");                  // without an age (server engine, golden tests) "science" stays the small English list it always was
for (const key of Object.keys(BANKS)) registerQuestionGenerator(key, (ctx) => {
  if (key === "science" && !ctx.age) return oldScience(ctx); const { rng, age = "kids" } = ctx;
  const e = pick(rng, BANKS[key].filter((x) => x.ages.includes(AGE_CODE[age] || "K"))); const [right, ...wrong] = e.a.en;
  return { text: e.q.en, answer: right, distractors: wrong, explanation: e.fact?.en || `${e.q.en} ${right}`, spoken: e.q.en, meta: { kind: "bank", id: e.id } };
});

/** text, explanation, spoken text and icon of these questions in another language; null for the older subjects */
export function localizeMore(q, lang = "en") {
  const m = q.meta; if (!m) return null; const L = ["en", "hi", "mr"].includes(lang) ? lang : "en";
  if (m.kind === "bank") { const e = BY_ID.get(m.id); if (!e) return null; const fact = e.fact?.[L] || ""; return { icon: BANK_ICON[m.id.split("-")[0]], text: e.q[L], explanation: fact || `${e.q[L]} ${e.a[L][0]}`, fact, short: e.a[L][0], spoken: e.q[L] }; }
  if (m.kind === "tpl" && TEMPLATES[m.id]) { const T = TEMPLATES[m.id]; const v = Object.fromEntries(Object.entries(m.v).map(([k, x]) => [k, day(x, L)])); const text = fill(T[L][0], v); return { icon: T.icon, text, explanation: fill(T[L][1], v), spoken: m.id === "count" ? fill(T[L][0], { ...v, e: "" }).trim() : text }; }
  return null;
}
/** one answer in another language ("Hands" -> "हाथ"); numbers, letters and the older subjects stay as they are */
export function optionText(q, label, lang = "en") {
  const m = q?.meta, s = String(label); if (!m || lang === "en") return s;
  if (m.kind === "bank") { const e = BY_ID.get(m.id); const i = e ? e.a.en.indexOf(s) : -1; return i >= 0 && e.a[lang] ? e.a[lang][i] : s; }
  return m.kind === "tpl" && DAYS[lang] ? day(s, lang) : s;
}
