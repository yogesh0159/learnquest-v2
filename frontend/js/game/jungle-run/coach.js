/**
 * The coach talks with the player and reacts to the answer.  Fixed, hand-written sentences (no AI, nothing leaves the device):
 *   start screen   a greeting that fits the time of day, the last days and the questions that still need practice -> "Practise" / "Just run"
 *   after a run    a comment on this run, then "How did it feel?" -> Easy / Just right / Hard -> the game really becomes a little harder or easier
 * Every age group has its own way of talking (tone): little, kid, teen, adult, senior.  A sentence missing in "senior" is taken from "adult".
 */
import { toneFor } from "./age-groups.js";

export const LINES = Object.freeze({
  en: {
    little: { hello: "Hello, little explorer! I am Gyani. \u{1F423} Shall we run?", back: "You are back! Hooray! \u{1F389}", practise: "Some questions want to play again. Shall we help them?", great: "Wow! You are a star! \u{1F31F}", good: "Well done! You tried so nicely!", again: "Good try! Let's do it once more together. \u{1F917}", best: "Your best run ever! Clap, clap! \u{1F44F}",
      feel: "Was it fun?", easy: "You are so quick! I make it a tiny bit harder.", ok: "Yay! We keep it like this.", hard: "No problem! I make it slower for you.", start: "Run, run! \u{1F423}", close: "Tickle, tickle! I am right behind you!", praise1: "Hooray!", praise2: "So clever!", caught: "Got you! Let's look together:", oops: "Almost! Next time you know it." },
    kid: { hello: "Hi, explorer! I am Gyani, your coach. Ready for the jungle?", back: "Good to see you again! \u{1F98A}", practise: "{n} questions are waiting for a second try. Want to beat them?", great: "Amazing! {r} of {t} right!", good: "Nice run! {r} of {t} right. You are getting better.", again: "Tricky questions! Every mistake teaches you something.", best: "New best score! You beat yourself! \u{1F3C6}",
      feel: "How did that feel?", easy: "Too easy? OK, here comes a harder jungle!", ok: "Perfect. We keep it just like this.", hard: "Got it. I make the next run a bit easier." },
    teen: { hello: "Hey, I am Gyani. Warm up your brain and go. \u{1F3A7}", back: "Back again? Let's top your best of {best}.", practise: "{n} questions got you last time. Rematch?", great: "{r} of {t}. That was seriously good.", good: "{r} of {t}. Solid run, keep the streak alive.", again: "Rough one. Check the answers below and run it back.", best: "New personal best. Respect. \u{1F525}",
      feel: "Honest answer: how was the level?", easy: "Alright, turning it up.", ok: "Cool, staying at this level.", hard: "Fair. Taking it down a notch.", start: "Clock's ticking. Go!", close: "Gyani is catching up!", praise1: "Clean!", praise2: "Nailed it!", caught: "Hold up. Quick look at this one:", oops: "You'll get it next time." },
    adult: { hello: "Welcome, I am Gyani. A five-minute break for body and mind?", back: "Good to see you again. Ready for a short run?", practise: "{n} questions from last time are worth another look. Practise them?", great: "Excellent: {r} of {t} right.", good: "Good run: {r} of {t} right.", again: "Those were demanding questions. The answers are below.", best: "A new personal best. Well played!",
      feel: "How was the level for you?", easy: "Understood. The next run will be more demanding.", ok: "Good, we keep this level.", hard: "Understood. The next run will be a little easier.", start: "Off we go. Enjoy the run!", close: "Gyani is right behind you!", praise1: "Very good!", praise2: "Exactly right!", caught: "A short stop. Let's look at this one:", oops: "Not quite. You will know it next time." },
    senior: { hello: "Welcome, I am Gyani! Let us take a pleasant walk for the mind. \u{1F33F}", back: "How nice to see you again! \u{1F33C}", practise: "{n} questions are worth a second look. Shall we take our time with them?", great: "Wonderful! {r} of {t} right.", good: "Very nice: {r} of {t} right.", again: "No hurry at all. We can look at the answers together.", best: "Your best result so far. Congratulations! \u{1F33A}",
      feel: "Was the pace comfortable?", easy: "Good to hear. I make it a little livelier.", ok: "Lovely, we keep this pace.", hard: "Of course. I make it slower and easier." },
  },
  hi: {
    little: { hello: "नमस्ते, नन्हे खोजी! मैं ज्ञानी हूँ। \u{1F423} दौड़ें?", back: "तुम आ गए! वाह! \u{1F389}", practise: "कुछ सवाल फिर से खेलना चाहते हैं। उनकी मदद करें?", great: "वाह! तुम तो सितारे हो! \u{1F31F}", good: "शाबाश! बहुत अच्छी कोशिश!", again: "अच्छी कोशिश! चलो साथ में एक बार और। \u{1F917}", best: "अब तक की सबसे अच्छी दौड़! तालियाँ! \u{1F44F}",
      feel: "मज़ा आया?", easy: "तुम तो बहुत तेज़ हो! थोड़ा सा मुश्किल करते हैं।", ok: "वाह! ऐसे ही रखते हैं।", hard: "कोई बात नहीं! इसे धीमा कर देते हैं।", start: "दौड़ो, दौड़ो! \u{1F423}", close: "गुदगुदी! मैं ठीक पीछे हूँ!", praise1: "वाह वाह!", praise2: "कितने होशियार!", caught: "पकड़ लिया! चलो साथ में देखें:", oops: "बस थोड़ा सा रह गया! अगली बार आ जाएगा।" },
    kid: { hello: "नमस्ते, खोजी! मैं ज्ञानी, तुम्हारी कोच। जंगल के लिए तैयार हो?", back: "फिर से मिलकर अच्छा लगा! \u{1F98A}", practise: "{n} सवाल दूसरी कोशिश का इंतज़ार कर रहे हैं। उन्हें हराओगे?", great: "कमाल! {t} में से {r} सही!", good: "अच्छी दौड़! {t} में से {r} सही। तुम बेहतर हो रहे हो।", again: "सवाल मुश्किल थे! हर ग़लती कुछ सिखाती है।", best: "नया सबसे अच्छा स्कोर! तुमने ख़ुद को हरा दिया! \u{1F3C6}",
      feel: "कैसा लगा?", easy: "बहुत आसान था? अब आएगा थोड़ा मुश्किल जंगल!", ok: "बढ़िया। ऐसे ही रखते हैं।", hard: "ठीक है। अगली दौड़ थोड़ी आसान करते हैं।" },
    teen: { hello: "हे! मैं ज्ञानी। दिमाग़ गरम करो और दौड़ो। \u{1F3A7}", back: "वापस आ गए? चलो {best} का रिकॉर्ड तोड़ते हैं।", practise: "पिछली बार {n} सवाल भारी पड़े। फिर से मुक़ाबला?", great: "{t} में से {r}। सच में ज़बरदस्त।", good: "{t} में से {r}। बढ़िया दौड़, लय बनाए रखो।", again: "मुश्किल रही। नीचे जवाब देखो और फिर से दौड़ो।", best: "नया पर्सनल बेस्ट। मान गए! \u{1F525}",
      feel: "सच बताओ: लेवल कैसा था?", easy: "ठीक है, लेवल बढ़ाते हैं।", ok: "बढ़िया, यही लेवल रखते हैं।", hard: "सही बात। थोड़ा आसान करते हैं।", start: "घड़ी चल रही है। भागो!", close: "ज्ञानी बहुत पास है!", praise1: "एकदम सही!", praise2: "कमाल कर दिया!", caught: "रुको। ज़रा इसे देखो:", oops: "अगली बार हो जाएगा।" },
    adult: { hello: "स्वागत है, मैं ज्ञानी हूँ। शरीर और दिमाग़ के लिए पाँच मिनट का ब्रेक?", back: "फिर से मिलकर अच्छा लगा। एक छोटी दौड़ हो जाए?", practise: "पिछली बार के {n} सवाल दोबारा देखने लायक़ हैं। अभ्यास करेंगे?", great: "बहुत बढ़िया: {t} में से {r} सही।", good: "अच्छी दौड़: {t} में से {r} सही।", again: "सवाल कठिन थे। जवाब नीचे दिए हैं।", best: "आपका नया सर्वश्रेष्ठ स्कोर। बहुत ख़ूब!",
      feel: "आपके लिए स्तर कैसा रहा?", easy: "ठीक है। अगली दौड़ थोड़ी कठिन होगी।", ok: "अच्छा, यही स्तर रखते हैं।", hard: "ठीक है। अगली दौड़ थोड़ी आसान होगी।", start: "चलिए शुरू करते हैं!", close: "ज्ञानी ठीक पीछे है!", praise1: "बहुत अच्छे!", praise2: "बिल्कुल सही!", caught: "एक पल रुकिए। इसे देखते हैं:", oops: "ज़रा सा चूक गए। अगली बार हो जाएगा।" },
    senior: { hello: "स्वागत है, मैं ज्ञानी हूँ! चलिए दिमाग़ की एक सुहानी सैर करें। \u{1F33F}", back: "आपसे फिर मिलकर बहुत अच्छा लगा! \u{1F33C}", practise: "{n} सवाल दोबारा देखने लायक़ हैं। आराम से देखें?", great: "बहुत सुंदर! {t} में से {r} सही।", good: "बहुत अच्छा: {t} में से {r} सही।", again: "कोई जल्दी नहीं है। जवाब साथ में देख लेते हैं।", best: "अब तक का आपका सबसे अच्छा परिणाम। बधाई हो! \u{1F33A}",
      feel: "क्या गति आरामदायक थी?", easy: "सुनकर अच्छा लगा। थोड़ी गति बढ़ाते हैं।", ok: "बहुत अच्छा, यही गति रखते हैं।", hard: "ज़रूर। इसे धीमा और आसान कर देते हैं।" },
  },
  mr: {
    little: { hello: "नमस्कार, छोट्या शोधका! मी ज्ञानी. \u{1F423} धावूया?", back: "पुन्हा भेटलो! मजाच मजा! \u{1F389}", practise: "काही प्रश्नांना पुन्हा खेळायचे आहे. त्यांना मदत करूया?", great: "वा! तू तर चमकता तारा! \u{1F31F}", good: "शाब्बास! किती छान प्रयत्न!", again: "छान प्रयत्न! चला, पुन्हा एकदा सोबत करूया. \u{1F917}", best: "आतापर्यंतची सर्वात छान धाव! टाळ्या! \u{1F44F}",
      feel: "मजा आली का?", easy: "किती पटकन जमले! थोडेसे अवघड करूया.", ok: "मस्त! असेच ठेवूया.", hard: "काही हरकत नाही! आता थोडे हळू करूया.", start: "धाव, धाव! \u{1F423}", close: "गुदगुल्या! ज्ञानी अगदी मागे आहे!", praise1: "वा, वा!", praise2: "किती हुशार!", caught: "पकडले! चला, सोबत पाहूया:", oops: "अगदी थोडे राहिले! पुढच्या वेळी जमेल." },
    kid: { hello: "नमस्कार, शोधका! मी ज्ञानी, तुझी कोच. जंगलासाठी तयार?", back: "पुन्हा भेटून छान वाटले! \u{1F98A}", practise: "{n} प्रश्न दुसऱ्या प्रयत्नाची वाट पाहत आहेत. त्यांना हरवूया?", great: "कमाल! {t} पैकी {r} बरोबर!", good: "छान धाव! {t} पैकी {r} बरोबर. प्रगती होत आहे.", again: "प्रश्न अवघड होते! प्रत्येक चूक काहीतरी शिकवते.", best: "नवा सर्वोत्तम स्कोअर! स्वतःचाच विक्रम मोडला! \u{1F3C6}",
      feel: "कसे वाटले?", easy: "खूप सोपे? मग आता थोडे अवघड जंगल!", ok: "मस्त. असेच ठेवूया.", hard: "समजले. पुढची धाव थोडी सोपी करूया." },
    teen: { hello: "हाय! मी ज्ञानी. मेंदूला वॉर्म-अप दे आणि पळ. \u{1F3A7}", back: "परत आलात? चला, {best} चा विक्रम मोडूया.", practise: "मागच्या वेळी {n} प्रश्न भारी पडले. पुन्हा सामना?", great: "{t} पैकी {r}. खरंच जबरदस्त.", good: "{t} पैकी {r}. मस्त धाव, लय टिकवा.", again: "अवघड गेली. खाली उत्तरे पाहा आणि पुन्हा धावा.", best: "नवा वैयक्तिक विक्रम. मानलं! \u{1F525}",
      feel: "खरं सांगा: लेव्हल कशी होती?", easy: "ठीक, लेव्हल वाढवूया.", ok: "मस्त, हीच लेव्हल ठेवूया.", hard: "बरोबर. थोडी सोपी करूया.", start: "घड्याळ चालू आहे. पळा!", close: "ज्ञानी अगदी जवळ आहे!", praise1: "एकदम बरोबर!", praise2: "कमाल केलीत!", caught: "थांबा. जरा हे पाहा:", oops: "पुढच्या वेळी नक्की जमेल." },
    adult: { hello: "स्वागत आहे, मी ज्ञानी. शरीर आणि मनासाठी पाच मिनिटांची विश्रांती?", back: "पुन्हा भेटून आनंद झाला. एक छोटी धाव घेऊया?", practise: "मागच्या वेळचे {n} प्रश्न पुन्हा पाहण्यासारखे आहेत. सराव करूया?", great: "उत्कृष्ट: {t} पैकी {r} बरोबर.", good: "छान धाव: {t} पैकी {r} बरोबर.", again: "प्रश्न कठीण होते. उत्तरे खाली दिली आहेत.", best: "तुमचा नवा सर्वोत्तम स्कोअर. खूप छान!",
      feel: "तुमच्यासाठी पातळी कशी होती?", easy: "समजले. पुढची धाव थोडी कठीण असेल.", ok: "छान, हीच पातळी ठेवूया.", hard: "समजले. पुढची धाव थोडी सोपी असेल.", start: "चला, सुरुवात करूया!", close: "ज्ञानी अगदी मागे आहे!", praise1: "खूप छान!", praise2: "अगदी बरोबर!", caught: "एक क्षण थांबा. हे पाहूया:", oops: "थोडक्यात चुकले. पुढच्या वेळी जमेल." },
    senior: { hello: "स्वागत आहे, मी ज्ञानी! चला, मनासाठी एक छान फेरफटका मारूया. \u{1F33F}", back: "तुम्हाला पुन्हा भेटून खूप आनंद झाला! \u{1F33C}", practise: "{n} प्रश्न पुन्हा पाहण्यासारखे आहेत. निवांतपणे पाहूया?", great: "सुंदर! {t} पैकी {r} बरोबर.", good: "खूप छान: {t} पैकी {r} बरोबर.", again: "काहीच घाई नाही. उत्तरे सोबत पाहूया.", best: "आतापर्यंतचा तुमचा सर्वोत्तम निकाल. अभिनंदन! \u{1F33A}",
      feel: "वेग आरामदायक होता का?", easy: "ऐकून छान वाटले. वेग थोडा वाढवूया.", ok: "छान, हाच वेग ठेवूया.", hard: "नक्कीच. वेग कमी आणि प्रश्न सोपे करूया." },
  },
});

const fill = (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");
/** the sentence for this age and language, or "" when this tone has none (the game then uses its normal text) */
export function say(age, key, lang = "en", vars) { const L = LINES[lang] || LINES.en; const tone = toneFor(age); const s = L[tone]?.[key] ?? (tone === "senior" ? L.adult[key] : undefined); return s ? fill(s, vars) : ""; }

/** the first words on the start screen; `replies` are the buttons */
export function greeting({ age, lang, games = 0, best = 0, practice = 0 }) {
  if (practice >= 2) return { text: say(age, "practise", lang, { n: practice }), replies: ["practise", "run"] };
  return { text: say(age, games > 0 && (toneFor(age) !== "teen" || best > 0) ? "back" : "hello", lang, { best }), replies: [] };
}
/** the comment after a run, followed by the question how it felt (only when enough was played to judge) */
export function afterRun({ age, lang, right = 0, total = 0, newBest = false, games = 1 }) {
  const acc = total ? right / total : null; const v = { r: right, t: total };
  const mood = newBest && games > 1 && acc !== null && acc >= 0.5 ? "best" : acc === null ? "again" : acc >= 0.8 ? "great" : acc >= 0.5 ? "good" : "again";
  return { mood, text: total ? say(age, mood, lang, v) : "", ask: total >= 2 ? say(age, "feel", lang) : "", replies: total >= 2 ? ["easy", "ok", "hard"] : [] };
}
/**
 * What the answer changes.  First the class / difficulty (1..3), at its end the pace (-2..2).
 * @returns {{grade:number, pace:number, text:string}}
 */
export function react({ age, lang, reply, grade = 1, pace = 0 }) {
  let g = grade, p = pace;
  if (reply === "easy") { if (p < 0) p++; else if (g < 3) g++; else p = Math.min(2, p + 1); }
  if (reply === "hard") { if (p > 0) p--; else if (g > 1) g--; else p = Math.max(-2, p - 1); }
  return { grade: g, pace: p, text: say(age, reply, lang) };
}
