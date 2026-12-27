import type { Language } from "./tms";
const phrases = {
  sent: [
    "Payment link requested. Payment is still pending.",
    "Payment link request ho gayi. Payment abhi baaki hai.",
    "भुगतान लिंक का अनुरोध भेजा गया। भुगतान अभी बाकी है।",
    "கட்டண இணைப்பு கோரப்பட்டது. கட்டணம் இன்னும் நிலுவையில் உள்ளது.",
  ],
  CUSTOMER_NOT_REACHABLE: [
    "We missed you on our delivery run. What day and time should we try again?",
    "Delivery ke waqt aapse baat nahi ho paayi. Kis din aur kis waqt aayein?",
    "डिलीवरी के समय आपसे संपर्क नहीं हुआ। किस दिन और किस समय फिर आएँ?",
    "டெலிவரியின்போது உங்களைத் தொடர்புகொள்ள முடியவில்லை. எந்த நாள், எந்த நேரம் மீண்டும் வரலாம்?",
  ],
  FUTURE_DELIVERY_REQUESTED: [
    "You asked for a later delivery. Which day and slot work for you?",
    "Aapne baad mein delivery maangi thi. Kaunsa din aur samay sahi rahega?",
    "आपने बाद में डिलीवरी चाही थी। कौन सा दिन और समय ठीक है?",
    "பிறகு டெலிவரி செய்யக் கேட்டிருந்தீர்கள். எந்த நாள், எந்த நேரம் வசதி?",
  ],
  ADDRESS_ISSUE: [
    "We need a clearer address. Send your house number, street, landmark and six-digit PIN.",
    "Sahi address ke liye house number, gali, landmark aur 6 digit PIN bhejiye.",
    "कृपया मकान नंबर, गली, पास की निशानी और छह अंकों का पिनकोड भेजें।",
    "வீட்டு எண், தெரு, அருகிலுள்ள அடையாளம் மற்றும் ஆறு இலக்க அஞ்சல் குறியீட்டை அனுப்பவும்.",
  ],
  COD_NOT_READY: [
    "Cash was unavailable. Would you like a prepaid link or another delivery slot?",
    "Cash nahi tha? Online payment link chahiye ya doosra delivery slot?",
    "नकद नहीं था? ऑनलाइन भुगतान का लिंक चाहिए या नया समय?",
    "பணம் தயாராக இல்லையா? இணையவழி கட்டண இணைப்பு வேண்டுமா அல்லது வேறு நேரம் வேண்டுமா?",
  ],
  CUSTOMER_REFUSED: [
    "Delivery was declined. Would you like another attempt or should we return the order?",
    "Delivery mana hui thi. Dobara bhejein ya order wapas karein?",
    "डिलीवरी नहीं ली गई। दोबारा भेजें या ऑर्डर वापस करें?",
    "டெலிவரி மறுக்கப்பட்டது. மீண்டும் அனுப்பலாமா அல்லது திருப்பி அனுப்பலாமா?",
  ],
  opt_out: [
    "Opt-out confirmed. No further messages.",
    "Messages band kar diye hain.",
    "अब कोई संदेश नहीं भेजा जाएगा।",
    "இனி செய்திகள் அனுப்பப்படாது.",
  ],
  close_politely: [
    "Sorry for the trouble. I’ll close this chat. Our support team can help if needed.",
    "Pareshani ke liye maaf kijiye. Chat band kar rahe hain. Zaroorat ho toh support se baat karein.",
    "असुविधा के लिए माफ़ कीजिए। बातचीत यहीं समाप्त करते हैं। ज़रूरत हो तो सहायता टीम से संपर्क करें।",
    "சிரமத்திற்கு மன்னிக்கவும். உரையாடலை முடிக்கிறேன். தேவைப்பட்டால் உதவிக் குழுவை அணுகவும்.",
  ],
  no_promise: [
    "I can’t promise refunds, discounts or free delivery. Would you prefer another attempt or a return?",
    "Refund, discount ya free delivery ka vaada nahi kar sakte. Dobara bhejein ya return karein?",
    "रिफंड, छूट या मुफ्त डिलीवरी का वादा नहीं कर सकते। फिर भेजें या वापस करें?",
    "பணம் திரும்ப, தள்ளுபடி அல்லது இலவச டெலிவரிக்கு உறுதி தர முடியாது. மீண்டும் அனுப்பவா அல்லது திருப்பி அனுப்பவா?",
  ],
  redirect: [
    "I can help with this delivery. Do you need a new slot, an address change, online payment or a return?",
    "Delivery mein kaise madad karein? Naya slot, address change, online payment ya return?",
    "डिलीवरी में क्या मदद चाहिए? नया समय, पता बदलना, ऑनलाइन भुगतान या वापसी?",
    "டெலிவரிக்கு என்ன உதவி வேண்டும்? புதிய நேரம், முகவரி மாற்றம், இணையவழி கட்டணம் அல்லது திருப்பி அனுப்புதல்?",
  ],
  ask_pin: [
    "What is the six-digit PIN for this address?",
    "Is address ka 6 digit PIN batayein.",
    "इस पते का छह अंकों का पिनकोड बताइए।",
    "இந்த முகவரியின் ஆறு இலக்க அஞ்சல் குறியீட்டை அனுப்பவும்.",
  ],
  returned: [
    "The return is confirmed. Thank you for letting us know.",
    "Return confirm ho gaya. Batane ke liye dhanyavaad.",
    "वापसी की पुष्टि हो गई। बताने के लिए धन्यवाद।",
    "திருப்பி அனுப்புவது உறுதிசெய்யப்பட்டது. தகவலுக்கு நன்றி.",
  ],
  corrected: [
    "The delivery address has been updated.",
    "Delivery ka address update ho gaya.",
    "डिलीवरी का पता बदल दिया गया है।",
    "டெலிவரி முகவரி மாற்றப்பட்டது.",
  ],
  pin: [
    "That PIN is invalid or outside our service area. Please send a serviceable six-digit PIN.",
    "Yeh PIN valid ya serviceable nahi hai. Sahi 6 digit PIN bhejiye.",
    "इस पिनकोड पर डिलीवरी संभव नहीं। सही छह अंकों का पिनकोड भेजें।",
    "இந்த அஞ்சல் குறியீட்டில் சேவை இல்லை. சரியான ஆறு இலக்க குறியீட்டை அனுப்பவும்.",
  ],
  landmark: [
    "What landmark is nearby?",
    "Paas ka landmark batayein.",
    "पास की कोई निशानी बताइए।",
    "அருகிலுள்ள அடையாளம் என்ன?",
  ],
  day: [
    "Choose today or one of the next three days, excluding Sunday.",
    "Aaj se agle 3 din tak koi din chunein, Sunday chhodkar.",
    "आज से अगले तीन दिनों तक कोई दिन चुनें, रविवार छोड़कर।",
    "இன்று முதல் அடுத்த மூன்று நாட்களுக்குள் ஞாயிறு தவிர ஒரு நாளைத் தேர்வு செய்யவும்.",
  ],
  slot: [
    "Morning, afternoon or evening?",
    "Subah, dopahar ya shaam?",
    "सुबह, दोपहर या शाम?",
    "காலை, மதியம் அல்லது மாலை?",
  ],
  morning: ["morning", "subah", "सुबह", "காலை"],
  afternoon: ["afternoon", "dopahar", "दोपहर", "மதியம்"],
  evening: ["evening", "shaam", "शाम", "மாலை"],
  confirm: [
    "Please confirm",
    "Confirm karein",
    "कृपया पुष्टि करें",
    "உறுதிப்படுத்தவும்",
  ],
  reattempt: ["New delivery", "Nayi delivery", "नई डिलीवरी", "புதிய டெலிவரி"],
  address: ["Update address", "Address badlein", "पता बदलें", "முகவரியை மாற்றவும்"],
  "payment-mode": [
    "Switch to prepaid and request a payment link",
    "Prepaid karke payment link bhejein",
    "प्रीपेड करके भुगतान लिंक भेजें",
    "முன்பணம் செலுத்தும் இணைப்பை அனுப்பவும்",
  ],
  rto: [
    "Return this order to the sender",
    "Order wapas karein",
    "ऑर्डर वापस भेजें",
    "ஆர்டரைத் திருப்பி அனுப்பவும்",
  ],
  done: [
    "Confirmed. Thank you!",
    "Confirm ho gaya. Dhanyavaad!",
    "पुष्टि हो गई। धन्यवाद!",
    "உறுதிசெய்யப்பட்டது. நன்றி!",
  ],
  reminder: [
    "One quick reminder. Do you still need delivery help?",
    "Ek reminder. Delivery mein madad chahiye?",
    "एक अनुस्मारक। क्या आपको डिलीवरी में मदद चाहिए?",
    "ஒரு நினைவூட்டல். டெலிவரிக்கு உதவி வேண்டுமா?",
  ],
  review: [
    "Our team will review this. No change is confirmed yet.",
    "Team check karegi. Abhi koi badlav confirm nahi hua hai.",
    "हमारी टीम जाँच करेगी। अभी बदलाव की पुष्टि नहीं हुई है।",
    "எங்கள் குழு சரிபார்க்கும். மாற்றம் இன்னும் உறுதி செய்யப்படவில்லை.",
  ],
};
export type Phrase = keyof typeof phrases;
export const say = (lang: Language, id: Phrase) =>
  phrases[id][{ en: 0, hinglish: 1, hi: 2, ta: 3 }[lang]];
export function opening(lang: Language, reason: string, brand: string) {
  return (
    brand +
    " · Dellivery\n" +
    say(lang, reason in phrases ? (reason as Phrase) : "redirect")
  );
}
