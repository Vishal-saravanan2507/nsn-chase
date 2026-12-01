export const DEFAULT_RUNNER = {
  id: 'nsn_scooter',
  girl: 'Abi',
  father: 'Arumugam',
  boy: 'Abi',
  wife: 'Arumugam',
};

export const ROADSIDE_CREW = [
  {
    id: 'karthiga',
    name: 'Karthiga',
    role: 'advisor',
    topColor: '#5b4b8a',
    bottomColor: '#3b2a3a',
    hairColor: '#1e1b22',
    skinColor: '#ca8e6a',
    accentColor: '#ffb7a1',
    hairStyle: 'bun',
    glasses: true,
    prop: 'clipboard',
  },
  {
    id: 'abinesh',
    name: 'Abinesh',
    role: 'brother',
    topColor: '#5cb8ff',
    bottomColor: '#39465c',
    hairColor: '#1f1c24',
    skinColor: '#c88964',
    accentColor: '#a8dcff',
    hairStyle: 'spiky',
    glasses: false,
    prop: 'cheer',
  },
  {
    id: 'fenci',
    name: 'Fenci',
    role: 'friend',
    topColor: '#ff7aa8',
    bottomColor: '#fffdf8',
    hairColor: '#251e28',
    skinColor: '#cf9370',
    accentColor: '#ffe08a',
    hairStyle: 'ponytail',
    glasses: false,
    prop: 'cheer',
  },
  {
    id: 'lithi',
    name: 'Lithi',
    role: 'friend',
    topColor: '#ffe08a',
    bottomColor: '#2d7694',
    hairColor: '#231c24',
    skinColor: '#d19874',
    accentColor: '#b9f0d0',
    hairStyle: 'braids',
    glasses: false,
    prop: 'cheer',
  },
];

export function getCharactersForSeed() {
  return DEFAULT_RUNNER;
}

// Minimal, role-authentic dialogues:
// Karthiga (class advisor scolding), Abinesh (brother), Fenci & Lithi (friends cheering), Abi & Arumugam
const LINES = {
  en: [
    'Karthiga: Abi! Late again? Attendance closes in 2 minutes!',
    'Karthiga: Stop dawdling and catch that NSN bus right now!',
    'Karthiga: Your lab record is due first period—hurry up, Abi!',
    'Abinesh: Go Appa, go! Don’t let sis lose her attendance!',
    'Abinesh: Hold tight, Abi! Show NSN our scooter speed!',
    'Abinesh: Keep dodging—I’m cheering from the sidewalk!',
    'Fenci: We saved your window seat in NSN, Abi! Come fast!',
    'Fenci: Cheer up, Abi! Appa’s scooter is catching up!',
    'Lithi: You’ve got this, Abi! Only a few blocks left!',
    'Lithi: Don’t worry, Abi—we’re waving to the driver for you!',
    'Abi: Faster, Appa! Karthiga ma’am is already checking attendance!',
    'Arumugam: Hold tight, Abi! We will catch NSN before the bell!',
    'Abi: Look, Fenci and Lithi are waving from the bus!',
    'Arumugam: Duck under that line, Abi—smooth ride!',
  ],
  ta: [
    'Karthiga: அபி! மறுபடியும் லேட்டா? வருகைப்பதிவு முடியப் போகுது!',
    'Karthiga: சீக்கிரம் ஓடி அந்த NSN பஸ்ஸைப் பிடி அபி!',
    'Karthiga: முதல் வகுப்புக்கு லேப் நோட்டு வேணும்—வேகமா வா!',
    'Abinesh: வேகமா அப்பா! அக்காவுக்கு வருகைப்பதிவு மிஸ் ஆகக்கூடாது!',
    'Abinesh: கெட்டியாப் பிடிச்சுக்கோ அக்கா! பஸ்ஸைப் பிடிச்சிடலாம்!',
    'Abinesh: சூப்பர் ஓட்டம்! நானும் சைடில் இருந்து உற்சாகப்படுத்துறேன்!',
    'Fenci: NSN பஸ்ஸில் உனக்காக சீட் பிடிச்சிருக்கோம் அபி! வா!',
    'Fenci: கவலைப்படாதே அபி, அப்பா ஸ்கூட்டர் கிட்டே வந்துடுச்சு!',
    'Lithi: விடாதே அபி! இன்னும் கொஞ்ச தூரம்தான்!',
    'Lithi: டிரைவரிடம் மெதுவா போகச் சொல்றோம்—சீக்கிரம் வா!',
    'அபி: வேகமா அப்பா! கார்த்திகா மேம் திட்டுவாங்க!',
    'ஆறுமுகம்: பயப்படாதே அபி! பெல் அடிக்குறதுக்குள்ள பிடிச்சிடலாம்!',
    'அபி: அதோ பாருங்க, ஃபென்சியும் லிதியும் கை காட்டுறாங்க!',
    'ஆறுமுகம்: குனிஞ்சுக்கோ அபி—இப்படியே பிடிச்சிடலாம்!',
  ],
  hi: [
    'Karthiga: अभि! फिर देर? अटेंडेंस 2 मिनट में बंद हो जाएगी!',
    'Karthiga: बहाने मत बनाओ और अभी NSN बस पकड़ो!',
    'Karthiga: पहले पीरियड में लैब रिकॉर्ड जमा करना है—जल्दी आओ!',
    'Abinesh: तेज़ चलाइए पापा! दीदी की अटेंडेंस न छूटे!',
    'Abinesh: कसकर पकड़ो दीदी! हम सब तुम्हारे साथ हैं!',
    'Abinesh: बढ़िया कट! साइड से मैं चीयर कर रहा हूँ!',
    'Fenci: अभि, हमने NSN में तुम्हारी सीट बचा रखी है! जल्दी आओ!',
    'Fenci: हिम्मत रखो अभि, पापा का स्कूटर बस के पास आ गया है!',
    'Lithi: शाबाश अभि! बस कुछ ही दूर बाकी है!',
    'Lithi: हम ड्राइवर को रुकने का इशारा कर रहे हैं—आ जाओ!',
    'अभि: तेज़ चलाइए पापा! कार्तिका मैम डाँटेंगी!',
    'आर्मुगम: चिंता मत करो अभि, घंटी से पहले बस पकड़ लेंगे!',
    'अभि: देखो, फ़ेंसी और लिथि बस से हाथ हिला रही हैं!',
    'आर्मुगम: नीचे झुको अभि—बस पहुँचने ही वाले हैं!',
  ],
};

export function pickSpeechLine(lang, rng) {
  const pool = LINES[lang] || LINES.en;
  const idx = Math.floor((rng ? rng() : Math.random()) * pool.length);
  return pool[idx];
}
