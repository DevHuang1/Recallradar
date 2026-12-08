export const HEAT_CATEGORIES = [
  { key: "low", label: "Low", min: -Infinity, max: 26.99, tone: "good" },
  { key: "caution", label: "Caution", min: 27, max: 31.99, tone: "watch" },
  { key: "extreme_caution", label: "Extreme caution", min: 32, max: 40.99, tone: "warn" },
  { key: "danger", label: "Danger", min: 41, max: 53.99, tone: "danger" },
  { key: "extreme_danger", label: "Extreme danger", min: 54, max: Infinity, tone: "danger" },
];

export const PM25_CATEGORIES = [
  { key: "good", label: "Good", min: 0, max: 15, tone: "good" },
  { key: "moderate", label: "Moderate", min: 15.01, max: 35, tone: "watch" },
  { key: "sensitive", label: "Unhealthy for sensitive groups", min: 35.01, max: 55, tone: "warn" },
  { key: "unhealthy", label: "Unhealthy", min: 55.01, max: 150, tone: "danger" },
  { key: "very_unhealthy", label: "Very unhealthy", min: 150.01, max: Infinity, tone: "danger" },
];

export const PROFILES = [
  { key: "general", label: "General adult" },
  { key: "child", label: "Child" },
  { key: "older_adult", label: "Older adult" },
  { key: "pregnant", label: "Pregnant" },
  { key: "outdoor_worker", label: "Outdoor worker" },
];

export const HEAT_TEXT = {
  en: {
    act_heat_low: "Drink water regularly.",
    act_heat_caution: "Drink water before you feel thirsty and take breaks in the shade.",
    act_heat_extreme_caution: "Limit outdoor work and exercise; move strenuous activity to cooler hours.",
    act_heat_danger: "Avoid outdoor activity and move to the coolest room available.",
    act_heat_extreme_danger: "Treat the heat as an emergency: stay in a cool space and call local emergency services.",
    act_haze_short: "Keep outdoor time short while the air is hazy.",
    act_haze_unhealthy: "Avoid outdoor exertion; close windows and use a clean-air room or purifier if available.",
    act_haze_very_unhealthy: "Stay indoors and seek urgent care for severe breathing difficulty.",
    act_default: "Outdoor activity is generally acceptable; keep following local advice.",
    act_profile_general: "Drink water regularly and check on anyone who lives alone.",
    act_profile_child: "Never leave a child in a parked vehicle; offer water often and watch for unusual sleepiness or fussiness.",
    act_profile_older_adult: "Check on neighbours who live alone; ask a pharmacist about medicines that affect hydration or heat tolerance.",
    act_profile_pregnant: "Stay cool and hydrated; seek advice if you feel dizzy, very thirsty, or unwell.",
    act_profile_outdoor_worker: "Use work-rest cycles, shade, and electrolytes; use a buddy system and stop if someone becomes confused.",
    act_emergency: "Seek urgent care for confusion, fainting, very high body temperature, or severe breathing difficulty.",
    heat_low: "Low",
    heat_caution: "Caution",
    heat_extreme_caution: "Extreme caution",
    heat_danger: "Danger",
    heat_extreme_danger: "Extreme danger",
    pm25_good: "Good",
    pm25_moderate: "Moderate",
    pm25_sensitive: "Unhealthy for sensitive groups",
    pm25_unhealthy: "Unhealthy",
    pm25_very_unhealthy: "Very unhealthy",
    profile_general: "General adult",
    profile_child: "Child",
    profile_older_adult: "Older adult",
    profile_pregnant: "Pregnant",
    profile_outdoor_worker: "Outdoor worker",
    card_title: "Heat & Haze action card",
    card_profile: "Profile: {profile}",
    card_inputs: "Inputs: {temperature}°C, {humidity}% humidity, PM2.5 {pm25} µg/m³",
    card_heat_index: "Estimated heat index: {value} ({band})",
    card_not_available: "not available",
    card_unknown: "unknown",
    card_pm25_band: "PM2.5 screening band: {band}",
    card_what_now: "What to do now:",
    card_disclaimer: "This is screening guidance, not an official warning. National agencies may use different thresholds.",
  },
  fil: {
    act_heat_low: "Uminom ng tubig nang regular.",
    act_heat_caution: "Uminom ng tubig bago ka pa mauhaw at magpahinga sa lilim.",
    act_heat_extreme_caution: "Limitahan ang trabaho at ehersisyo sa labas; ilipat ang mabibigat na gawain sa mas malamig na oras.",
    act_heat_danger: "Iwasan ang gawaing panlabas at pumunta sa pinakamalamig na silid na mayroon.",
    act_heat_extreme_danger: "Ituring na emergency ang init: manatili sa malamig na lugar at tumawag sa lokal na serbisyong pang-emergency.",
    act_haze_short: "Panatilihing maikli ang oras sa labas habang may usok-ulap sa hangin.",
    act_haze_unhealthy: "Iwasan ang mabibigat na gawain sa labas; isara ang mga bintana at gumamit ng silid na malinis ang hangin o air purifier kung mayroon.",
    act_haze_very_unhealthy: "Manatili sa loob ng bahay at humingi ng agarang pangangalaga kung matindi ang hirap sa paghinga.",
    act_default: "Karaniwang katanggap-tanggap ang gawaing panlabas; sundin pa rin ang lokal na payo.",
    act_profile_general: "Uminom ng tubig nang regular at kumustahin ang sinumang nakatira mag-isa.",
    act_profile_child: "Huwag kailanman iwanan ang bata sa nakaparadang sasakyan; bigyan ng tubig nang madalas at bantayan ang hindi pangkaraniwang antok o pagiging iritable.",
    act_profile_older_adult: "Kumustahin ang mga kapitbahay na nakatira mag-isa; magtanong sa parmasyutiko tungkol sa mga gamot na nakakaapekto sa hydration o sa kakayahang tiisin ang init.",
    act_profile_pregnant: "Manatiling malamig at may sapat na tubig sa katawan; humingi ng payo kung nahihilo ka, sobrang uhaw, o hindi maganda ang pakiramdam.",
    act_profile_outdoor_worker: "Gumamit ng iskedyul ng trabaho at pahinga, lilim, at electrolytes; gumamit ng buddy system at tumigil kung may nalilito.",
    act_emergency: "Humingi ng agarang pangangalaga kung may pagkalito, pagkahimatay, napakataas na temperatura ng katawan, o matinding hirap sa paghinga.",
    heat_low: "Mababa",
    heat_caution: "Mag-ingat",
    heat_extreme_caution: "Lubhang mag-ingat",
    heat_danger: "Panganib",
    heat_extreme_danger: "Lubhang mapanganib",
    pm25_good: "Mabuti",
    pm25_moderate: "Katamtaman",
    pm25_sensitive: "Hindi mabuti para sa sensitibong grupo",
    pm25_unhealthy: "Hindi malusog",
    pm25_very_unhealthy: "Lubhang hindi malusog",
    profile_general: "Pangkalahatang adulto",
    profile_child: "Bata",
    profile_older_adult: "Matatanda",
    profile_pregnant: "Buntis",
    profile_outdoor_worker: "Manggagawang nasa labas",
    card_title: "Action card para sa init at usok-ulap",
    card_profile: "Profile: {profile}",
    card_inputs: "Mga input: {temperature}°C, {humidity}% halumigmig, PM2.5 {pm25} µg/m³",
    card_heat_index: "Tinatayang heat index: {value} ({band})",
    card_not_available: "hindi available",
    card_unknown: "hindi alam",
    card_pm25_band: "Banda ng PM2.5 screening: {band}",
    card_what_now: "Ano ang gagawin ngayon:",
    card_disclaimer: "Gabay ito sa screening, hindi isang opisyal na babala. Maaaring gumamit ng ibang threshold ang mga pambansang ahensya.",
  },
  my: {
    act_heat_low: "ရေကို ပုံမှန်သောက်ပါ။",
    act_heat_caution: "ရေငတ်ခြင်းမရောက်မီ ရေသောက်ပါ။ အရိပ်ရှိသော နေရာတွင် အနားယူပါ။",
    act_heat_extreme_caution: "အပြင်တွင် အလုပ်နှင့် လေ့ကျင့်ခန်းကို ကန့်သတ်ပါ။ ပင်ပန်းစေသော လှုပ်ရှားမှုကို အေးသောနာရီများသို့ ရွှေ့ပါ။",
    act_heat_danger: "အပြင်ဘက် လှုပ်ရှားမှုကို ရှောင်ပြီး ရရှိနိုင်သော အအေးဆုံးခန်းသို့ ပြောင်းပါ။",
    act_heat_extreme_danger: "အပူကို အရေးပေါ်အခြေအနေအဖြစ် ဆက်ဆံပါ။ အေးသောနေရာတွင် နေပြီး ဒေသဆိုင်ရာ အရေးပေါ်ဝန်ဆောင်မှုကို ဖုန်းခေါ်ပါ။",
    act_haze_short: "လေထုတွင် မြူထူနေစဉ် အပြင်တွင် အချိန်တိုတိုသာ နေပါ။",
    act_haze_unhealthy: "အပြင်တွင် အားထုတ်ရသော လုပ်ငန်းကို ရှောင်ပါ။ ပြတင်းပေါက်များကို ပိတ်ပြီး ရနိုင်ပါက လေသန့်ခန်း သို့မဟုတ် လေသန့်စက်ကို သုံးပါ။",
    act_haze_very_unhealthy: "အိမ်အတွင်းတွင်သာ နေပါ။ အသက်ရှူခက်ခဲမှု ပြင်းထန်ပါက အရေးပေါ်ကုသမှု ရယူပါ။",
    act_default: "အပြင်လှုပ်ရှားမှုကို အများအားဖြင့် လက်ခံနိုင်ပါသည်။ ဒေသဆိုင်ရာ အကြံပေးချက်များကို ဆက်လိုက်နာပါ။",
    act_profile_general: "ရေကို ပုံမှန်သောက်ပါ။ တစ်ယောက်တည်း နေထိုင်သူများကို စစ်ဆေးပါ။",
    act_profile_child: "ကလေးကို ရပ်ထားသော ကားထဲတွင် ဘယ်တော့မှ မထားခဲ့ပါနှင့်။ ရေကို မကြာခဏ တိုက်ပါ။ ပုံမှန်မဟုတ်သော ငိုက်မြည်းမှု သို့မဟုတ် စိတ်တိုမှုကို ကြည့်ရှုပါ။",
    act_profile_older_adult: "တစ်ယောက်တည်း နေထိုင်သော အိမ်နီးချင်းများကို စစ်ဆေးပါ။ ရေဓာတ်ဆုံးရှုံးမှု သို့မဟုတ် အပူကို ခံနိုင်ရည်ကို သက်ရောက်စေသော ဆေးများအကြောင်း ဆေးဝါးကျွမ်းကျင်သူကို မေးပါ။",
    act_profile_pregnant: "အေးအေးနေပြီး ရေဓာတ်ပြည့်ဝအောင် ထားပါ။ ခေါင်းမူးခြင်း၊ အလွန်ဆာခြင်း သို့မဟုတ် မကျန်းမာခြင်း ခံစားရပါက အကြံဉာဏ်တောင်းပါ။",
    act_profile_outdoor_worker: "အလုပ်နှင့် အနားယူချိန်ကို လှည့်ပတ်စီစဉ်ပါ။ အရိပ်နှင့် အီလက်ထရိုလိုက်များကို သုံးပါ။ အဖော်စနစ်ကို အသုံးပြုပြီး တစ်ယောက်ယောက် ရှုပ်ထွေးလာပါက ရပ်ပါ။",
    act_emergency: "ရှုပ်ထွေးခြင်း၊ မူးလဲခြင်း၊ ခန္ဓာကိုယ်အပူချိန် အလွန်မြင့်ခြင်း သို့မဟုတ် အသက်ရှူခက်ခဲမှု ပြင်းထန်ခြင်းတို့ရှိပါက အရေးပေါ်ကုသမှု ရယူပါ။",
    heat_low: "နိမ့်",
    heat_caution: "သတိထားရန်",
    heat_extreme_caution: "အလွန်သတိထားရန်",
    heat_danger: "အန္တရာယ်",
    heat_extreme_danger: "အလွန်အန္တရာယ်ရှိ",
    pm25_good: "ကောင်း",
    pm25_moderate: "အသင့်အတင့်",
    pm25_sensitive: "အထိခံလွယ်သူများအတွက် ကျန်းမာရေးမကောင်းပါ",
    pm25_unhealthy: "ကျန်းမာရေးအတွက် မကောင်းပါ",
    pm25_very_unhealthy: "ကျန်းမာရေးအတွက် အလွန်မကောင်းပါ",
    profile_general: "လူကြီးယေဘုယျ",
    profile_child: "ကလေး",
    profile_older_adult: "သက်ကြီးရွယ်အို",
    profile_pregnant: "ကိုယ်ဝန်ဆောင်သူ",
    profile_outdoor_worker: "အပြင်တွင် အလုပ်လုပ်သူ",
    card_title: "အပူနှင့် မြူ လုပ်ဆောင်ချက်ကတ်",
    card_profile: "ပရိုဖိုင်: {profile}",
    card_inputs: "ထည့်သွင်းချက်များ: အပူချိန် {temperature}°C၊ စိုထိုင်းဆ {humidity}%၊ PM2.5 {pm25} µg/m³",
    card_heat_index: "ခန့်မှန်း အပူညွှန်းကိန်း: {value} ({band})",
    card_not_available: "မရရှိနိုင်",
    card_unknown: "မသိရှိရ",
    card_pm25_band: "PM2.5 စစ်ဆေးမှု အဆင့်: {band}",
    card_what_now: "ယခု လုပ်ရမည့်အရာများ:",
    card_disclaimer: "ဤသည်မှာ စစ်ဆေးမှုဆိုင်ရာ လမ်းညွှန်ချက်ဖြစ်ပြီး တရားဝင်သတိပေးချက် မဟုတ်ပါ။ နိုင်ငံအဆင့် အေဂျင်စီများက မတူညီသော အဆင့်အတန်းများကို သုံးနိုင်ပါသည်။",
  },
  ms: {
    act_heat_low: "Minum air dengan kerap.",
    act_heat_caution: "Minum air sebelum rasa dahaga dan berehat di tempat teduh.",
    act_heat_extreme_caution: "Hadkan kerja dan senaman di luar; alihkan aktiviti yang berat ke waktu yang lebih sejuk.",
    act_heat_danger: "Elakkan aktiviti di luar dan pindah ke bilik yang paling sejuk yang ada.",
    act_heat_extreme_danger: "Anggap haba sebagai kecemasan: kekal di ruang yang sejuk dan hubungi perkhidmatan kecemasan tempatan.",
    act_haze_short: "Kekalkan masa di luar yang singkat semasa udara berjerebu.",
    act_haze_unhealthy: "Elakkan senaman berat di luar; tutup tingkap dan gunakan bilik udara bersih atau penapis udara jika ada.",
    act_haze_very_unhealthy: "Kekal di dalam rumah dan dapatkan rawatan segera jika mengalami kesukaran bernafas yang teruk.",
    act_default: "Aktiviti di luar biasanya boleh diterima; teruskan mengikut nasihat tempatan.",
    act_profile_general: "Minum air dengan kerap dan periksa sesiapa yang tinggal seorang diri.",
    act_profile_child: "Jangan sekali-kali tinggalkan kanak-kanak dalam kenderaan yang diletakkan; kerap berikan air dan perhatikan rasa mengantuk atau merengek yang luar biasa.",
    act_profile_older_adult: "Periksa jiran yang tinggal seorang diri; tanya ahli farmasi tentang ubat yang menjejaskan kecairan badan atau toleransi terhadap haba.",
    act_profile_pregnant: "Kekal sejuk dan terhidrat; dapatkan nasihat jika anda berasa pening, sangat dahaga, atau tidak sihat.",
    act_profile_outdoor_worker: "Gunakan kitaran kerja dan rehat, teduhan, dan elektrolit; amalkan sistem rakan dan berhenti jika seseorang menjadi keliru.",
    act_emergency: "Dapatkan rawatan segera jika berlaku kekeliruan, pengsan, suhu badan yang sangat tinggi, atau kesukaran bernafas yang teruk.",
    heat_low: "Rendah",
    heat_caution: "Berhati-hati",
    heat_extreme_caution: "Sangat berhati-hati",
    heat_danger: "Bahaya",
    heat_extreme_danger: "Sangat berbahaya",
    pm25_good: "Baik",
    pm25_moderate: "Sederhana",
    pm25_sensitive: "Tidak sihat untuk kumpulan sensitif",
    pm25_unhealthy: "Tidak sihat",
    pm25_very_unhealthy: "Sangat tidak sihat",
    profile_general: "Orang dewasa umum",
    profile_child: "Kanak-kanak",
    profile_older_adult: "Warga emas",
    profile_pregnant: "Hamil",
    profile_outdoor_worker: "Pekerja luar",
    card_title: "Kad tindakan haba & jerebu",
    card_profile: "Profil: {profile}",
    card_inputs: "Input: {temperature}°C, kelembapan {humidity}%, PM2.5 {pm25} µg/m³",
    card_heat_index: "Indeks haba anggaran: {value} ({band})",
    card_not_available: "tidak tersedia",
    card_unknown: "tidak diketahui",
    card_pm25_band: "Julat saringan PM2.5: {band}",
    card_what_now: "Apa yang perlu dilakukan sekarang:",
    card_disclaimer: "Ini ialah panduan saringan, bukan amaran rasmi. Agensi kebangsaan mungkin menggunakan ambang yang berbeza.",
  },
  th: {
    act_heat_low: "ดื่มน้ำเป็นประจำ",
    act_heat_caution: "ดื่มน้ำก่อนรู้สึกกระหาย และพักในที่ร่มเป็นระยะ",
    act_heat_extreme_caution: "จำกัดงานกลางแจ้งและการออกกำลังกาย ย้ายกิจกรรมที่ใช้แรงมากไปช่วงที่อากาศเย็นกว่า",
    act_heat_danger: "หลีกเลี่ยงกิจกรรมกลางแจ้ง และย้ายไปยังห้องที่เย็นที่สุดที่มี",
    act_heat_extreme_danger: "ถือว่าความร้อนเป็นเหตุฉุกเฉิน อยู่ในที่เย็นและโทรหาหน่วยบริการฉุกเฉินในพื้นที่",
    act_haze_short: "ควรอยู่กลางแจ้งเป็นเวลาสั้นๆ ขณะที่อากาศมีหมอกควัน",
    act_haze_unhealthy: "หลีกเลี่ยงการออกแรงกลางแจ้ง ปิดหน้าต่าง และใช้ห้องอากาศสะอาดหรือเครื่องฟอกอากาศ หากมี",
    act_haze_very_unhealthy: "อยู่ในอาคาร และไปรับการดูแลรักษาอย่างเร่งด่วนหากหายใจลำบากอย่างรุนแรง",
    act_default: "โดยทั่วไปยอมรับกิจกรรมกลางแจ้งได้ ให้ปฏิบัติตามคำแนะนำในพื้นที่ต่อไป",
    act_profile_general: "ดื่มน้ำเป็นประจำ และคอยดูแลผู้ที่อาศัยอยู่คนเดียว",
    act_profile_child: "อย่าปล่อยเด็กไว้ในรถที่จอดอยู่เด็ดขาด ให้น้ำบ่อยๆ และสังเกตอาการง่วงซึมผิดปกติหรืองอแง",
    act_profile_older_adult: "ตรวจดูเพื่อนบ้านที่อาศัยอยู่คนเดียว และถามเภสัชกรเกี่ยวกับยาที่ส่งผลต่อการขาดน้ำหรือความทนต่อความร้อน",
    act_profile_pregnant: "รักษาความเย็นและดื่มน้ำให้เพียงพอ ขอคำแนะนำหากรู้สึกเวียนศีรษะ กระหายน้ำมาก หรือไม่สบาย",
    act_profile_outdoor_worker: "ใช้รอบการทำงานกับการพัก ร่มเงา และเกลือแร่ ใช้ระบบเพื่อนคู่ และหยุดทันทีหากมีคนสับสน",
    act_emergency: "ไปรับการดูแลรักษาอย่างเร่งด่วนหากมีอาการสับสน เป็นลม อุณหภูมิร่างกายสูงมาก หรือหายใจลำบากอย่างรุนแรง",
    heat_low: "ต่ำ",
    heat_caution: "ควรระวัง",
    heat_extreme_caution: "ระวังอย่างยิ่ง",
    heat_danger: "อันตราย",
    heat_extreme_danger: "อันตรายอย่างยิ่ง",
    pm25_good: "ดี",
    pm25_moderate: "ปานกลาง",
    pm25_sensitive: "ไม่ดีต่อกลุ่มที่อ่อนไหว",
    pm25_unhealthy: "ไม่ดีต่อสุขภาพ",
    pm25_very_unhealthy: "ไม่ดีต่อสุขภาพอย่างมาก",
    profile_general: "ผู้ใหญ่ทั่วไป",
    profile_child: "เด็ก",
    profile_older_adult: "ผู้สูงอายุ",
    profile_pregnant: "หญิงตั้งครรภ์",
    profile_outdoor_worker: "ผู้ทำงานกลางแจ้ง",
    card_title: "การ์ดปฏิบัติ ความร้อนและหมอกควัน",
    card_profile: "โปรไฟล์: {profile}",
    card_inputs: "ค่าที่กรอก: อุณหภูมิ {temperature}°C, ความชื้น {humidity}%, PM2.5 {pm25} µg/m³",
    card_heat_index: "ดัชนีความร้อนโดยประมาณ: {value} ({band})",
    card_not_available: "ไม่มีข้อมูล",
    card_unknown: "ไม่ทราบ",
    card_pm25_band: "ระดับการคัดกรอง PM2.5: {band}",
    card_what_now: "สิ่งที่ควรทำตอนนี้:",
    card_disclaimer: "นี่เป็นคำแนะนำจากการคัดกรอง ไม่ใช่คำเตือนอย่างเป็นทางการ หน่วยงานของแต่ละประเทศอาจใช้เกณฑ์ที่แตกต่างกัน",
  },
};

function round1(value) {
  return Math.round(value * 10) / 10;
}

export function heatIndexCelsius(temperatureC, humidity) {
  const t = Number(temperatureC);
  const rh = Number(humidity);
  if (!Number.isFinite(t) || !Number.isFinite(rh) || t < 10 || t > 55 || rh < 10 || rh > 100) {
    return null;
  }
  const f = (t * 9) / 5 + 32;
  if (f < 80) return round1(t);
  let hi =
    -42.379 +
    2.04901523 * f +
    10.14333127 * rh -
    0.22475541 * f * rh -
    0.00683783 * f * f -
    0.05481717 * rh * rh +
    0.00122874 * f * f * rh +
    0.00085282 * f * rh * rh -
    0.00000199 * f * f * rh * rh;
  if (rh < 13 && f >= 80 && f <= 112) {
    hi -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(f - 95)) / 17);
  }
  if (rh > 85 && f >= 80 && f <= 87) {
    hi += ((rh - 85) / 10) * ((87 - f) / 5);
  }
  return round1(((hi - 32) * 5) / 9);
}

export function categoryFor(value, categories) {
  if (!Number.isFinite(Number(value))) return null;
  const numeric = Number(value);
  return categories.find((category) => numeric >= category.min && numeric <= category.max) || null;
}

export function heatCategory(heatIndex) {
  return categoryFor(heatIndex, HEAT_CATEGORIES);
}

export function pm25Category(pm25) {
  return categoryFor(pm25, PM25_CATEGORIES);
}

export function heatText(key, lang = "en", vars = null) {
  const table = HEAT_TEXT[lang] || HEAT_TEXT.en;
  const text = table[key] ?? HEAT_TEXT.en[key] ?? "";
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

export function heatBandLabel(category, lang = "en") {
  return category ? heatText(`heat_${category.key}`, lang) : "";
}

export function pm25BandLabel(category, lang = "en") {
  return category ? heatText(`pm25_${category.key}`, lang) : "";
}

export function profileLabel(profile, lang = "en") {
  const key = PROFILES.some((item) => item.key === profile) ? profile : "general";
  return heatText(`profile_${key}`, lang);
}

export function buildActionPlan({ profile = "general", heat = null, haze = null, lang = "en" } = {}) {
  const actions = [];
  const heatKey = heat?.key;
  const hazeKey = haze?.key;
  const append = (base, extra) => (base ? `${base} ${extra}` : extra);
  const text = (key) => heatText(key, lang);

  let primary = "";
  if (heatKey === "low") {
    primary = text("act_heat_low");
  } else if (heatKey === "caution") {
    primary = text("act_heat_caution");
  } else if (heatKey === "extreme_caution") {
    primary = text("act_heat_extreme_caution");
  } else if (heatKey === "danger") {
    primary = text("act_heat_danger");
  } else if (heatKey === "extreme_danger") {
    primary = text("act_heat_extreme_danger");
  }

  if (hazeKey === "moderate" || hazeKey === "sensitive") {
    primary = append(primary, text("act_haze_short"));
  } else if (hazeKey === "unhealthy") {
    primary = append(primary, text("act_haze_unhealthy"));
  } else if (hazeKey === "very_unhealthy") {
    primary = append(primary, text("act_haze_very_unhealthy"));
  }

  if (!primary) {
    primary = text("act_default");
  }
  actions.push(primary);

  const profileActionKey = {
    child: "act_profile_child",
    older_adult: "act_profile_older_adult",
    pregnant: "act_profile_pregnant",
    outdoor_worker: "act_profile_outdoor_worker",
    general: "act_profile_general",
  }[profile];
  const drinkWaterFirst = heatKey === "low" || heatKey === "caution";
  if (profileActionKey && !drinkWaterFirst) {
    actions.push(text(profileActionKey));
  }

  const needsEmergency =
    ["caution", "extreme_caution", "danger", "extreme_danger"].includes(heatKey) ||
    ["moderate", "sensitive", "unhealthy", "very_unhealthy"].includes(hazeKey);
  const urgentCareInPrimary = hazeKey === "very_unhealthy";
  if (needsEmergency && !urgentCareInPrimary) {
    actions.push(text("act_emergency"));
  }

  return actions.slice(0, 3);
}

export function actionCardText({ temperatureC, humidity, pm25, profile = "general", lang = "en" }) {
  const heatIndex = heatIndexCelsius(temperatureC, humidity);
  const heat = heatCategory(heatIndex);
  const haze = pm25Category(pm25);
  const text = (key, vars) => heatText(key, lang, vars);
  const lines = [
    text("card_title"),
    text("card_profile", { profile: profileLabel(profile, lang) }),
    text("card_inputs", { temperature: temperatureC, humidity, pm25 }),
    text("card_heat_index", {
      value: heatIndex == null ? text("card_not_available") : `${heatIndex}°C`,
      band: heatBandLabel(heat, lang) || text("card_unknown"),
    }),
    text("card_pm25_band", { band: pm25BandLabel(haze, lang) || text("card_unknown") }),
    "",
    text("card_what_now"),
    ...buildActionPlan({ profile, heat, haze, lang }).map((action) => `- ${action}`),
    "",
    text("card_disclaimer"),
  ];
  return lines.join("\n");
}
