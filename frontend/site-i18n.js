const SITE_LANGS = {
  en: {
    chooserTitle: "Choose an app",
    recallTitle: "RecallRadar",
    recallSub: "Check a food, medicine or cosmetic label across four ASEAN regulators in five languages, offline-first.",
    monitorTitle: "Food prices & floods",
    monitorSub: "Compare daily Malaysian flood-market prices and 24-month modeled market estimates across six more ASEAN and Asia-Pacific countries.",
    chooser: "App chooser",
    monitorIntro: "Explore daily market prices around two October 2025 floods in Malaysia, and 24-month modeled market estimates across six more ASEAN & Asia-Pacific countries.",
    quick: "Quick presets:",
    country: "Country",
    settings: "Comparison settings",
    ask: "Ask about market prices",
    marketPrices: "Market prices",
    sources: "Sources and method",
    language: "Language",
  },
  my: {
    chooserTitle: "အက်ပ်တစ်ခု ရွေးပါ",
    recallTitle: "RecallRadar",
    recallSub: "အစားအသောက်၊ ဆေးဝါး သို့မဟုတ် အလှကုန်တံဆိပ်ကို ASEAN အာဏာပိုင်အဖွဲ့များ၏ စာရင်းများဖြင့် အော့ဖ်လိုင်းစစ်ဆေးပါ။",
    monitorTitle: "အစားအသောက်ဈေးနှုန်းနှင့် ရေကြီးမှု",
    monitorSub: "မလေးရှား ရေကြီးမှုဈေးကွက်များ၏ နေ့စဉ်ဈေးနှုန်းနှင့် ၂၄ လ ခန့်မှန်းချက်များကို နှိုင်းယှဉ်ပါ။",
    chooser: "အက်ပ်ရွေးရန်",
    monitorIntro: "မလေးရှားရှိ ၂၀၂၅ အောက်တိုဘာ ရေကြီးမှုများအနီး ဈေးနှုန်းများနှင့် ဒေသတွင်း ခန့်မှန်းချက်များကို ကြည့်ပါ။",
    quick: "အမြန်ရွေးချယ်ရန်:",
    country: "နိုင်ငံ",
    settings: "နှိုင်းယှဉ်မှု ဆက်တင်များ",
    ask: "ဈေးနှုန်းများအကြောင်း မေးပါ",
    marketPrices: "ဈေးကွက်ဈေးနှုန်းများ",
    sources: "အရင်းအမြစ်နှင့် နည်းလမ်း",
    language: "ဘာသာစကား",
  },
  ms: {
    chooserTitle: "Pilih aplikasi",
    recallTitle: "RecallRadar",
    recallSub: "Semak label makanan, ubat atau kosmetik dengan senarai rasmi empat pengawal selia ASEAN, secara luar talian.",
    monitorTitle: "Harga makanan & banjir",
    monitorSub: "Bandingkan harga harian pasaran banjir Malaysia dengan anggaran pasaran 24 bulan di enam negara lain.",
    chooser: "Pilih aplikasi",
    monitorIntro: "Terokai harga pasaran harian sekitar dua banjir Oktober 2025 di Malaysia dan anggaran pasaran 24 bulan.",
    quick: "Pilihan pantas:",
    country: "Negara",
    settings: "Tetapan perbandingan",
    ask: "Tanya tentang harga pasaran",
    marketPrices: "Harga pasaran",
    sources: "Sumber dan kaedah",
    language: "Bahasa",
  },
  th: {
    chooserTitle: "เลือกแอป",
    recallTitle: "RecallRadar",
    recallSub: "ตรวจสอบฉลากอาหาร ยา หรือเครื่องสำอางกับรายการเรียกคืนอย่างเป็นทางการของหน่วยงานอาเซียนแบบออฟไลน์",
    monitorTitle: "ราคาอาหารและน้ำท่วม",
    monitorSub: "เปรียบเทียบราคาตลาดรายวันในมาเลเซียกับค่าประมาณตลาด 24 เดือนจากอีกหกประเทศ",
    chooser: "เลือกแอป",
    monitorIntro: "สำรวจราคาตลาดรายวันรอบเหตุการณ์น้ำท่วมเดือนตุลาคม 2025 ในมาเลเซียและค่าประมาณรายเดือน",
    quick: "ตัวเลือกด่วน:",
    country: "ประเทศ",
    settings: "การตั้งค่าการเปรียบเทียบ",
    ask: "ถามเกี่ยวกับราคาตลาด",
    marketPrices: "ราคาตลาด",
    sources: "แหล่งข้อมูลและวิธีการ",
    language: "ภาษา",
  },
  fil: {
    chooserTitle: "Pumili ng app",
    recallTitle: "RecallRadar",
    recallSub: "Suriin ang label ng pagkain, gamot, o kosmetiko gamit ang opisyal na tala ng apat na regulator ng ASEAN, kahit offline.",
    monitorTitle: "Presyo ng pagkain at baha",
    monitorSub: "Ihambing ang araw-araw na presyo sa mga pamilihang binaha sa Malaysia at 24-buwang pagtatantiya sa anim na bansa.",
    chooser: "Pumili ng app",
    monitorIntro: "Tingnan ang araw-araw na presyo sa paligid ng mga baha noong Oktubre 2025 sa Malaysia at 24-buwang pagtatantiya.",
    quick: "Mabilis na pagpipilian:",
    country: "Bansa",
    settings: "Mga setting ng paghahambing",
    ask: "Magtanong tungkol sa presyo",
    marketPrices: "Mga presyo sa pamilihan",
    sources: "Mga source at paraan",
    language: "Wika",
  },
};

const SITE_LANG_KEY = "recallradar_prefs_v1";
const MONITOR_STRINGS = {
  en: { finding: "Finding the matching observations…", unsupported: "This snapshot covers chicken and onions at four Kedah markets around the 4 and 23 October 2025 reports. Ask about changes, missing prices or days above baseline.", unavailable: "Question search is unavailable. Use the filters to explore the saved observations.", floodReport: "Flood report", noEstimate: "No estimate in this window", inspectMonthly: "Hover or tap points on the chart to inspect monthly values.", nationalMedian: "National median", latestEstimate: "Latest estimate", priceTrend: "Price trend", confidence: "Confidence", modelConfidence: "Model confidence", lowConfidence: "low confidence", highConfidence: "high confidence", singleObservation: "Single observation in window", since: "Since", twelveMonth: "12-month vs", unchanged: "unchanged", up: "up", down: "down", noEarlier: "no earlier estimate in window", recentCoverage: "Recent survey coverage", monthsPopulated: "months populated", allRegions: "All regions", tryAnother: "Try another market or staple.", modeledMonthly: "Modeled monthly estimates", latestMonth: "Latest month", price: "Price", change: "Change", month: "Month", market: "Market", difference: "Difference", copy: "Copy planner brief", copied: "Copied!", tryAgain: "Try again", missing: "Missing", source: "Source", sources: "Sources", openingMalaysia: "Opening Malaysian market observations…", loadFailed: "The price snapshot could not be loaded." },
  my: { finding: "ကိုက်ညီသော အချက်အလက်များကို ရှာနေသည်…", unavailable: "ရှာဖွေမှု မရရှိပါ။ သိမ်းထားသော အချက်အလက်များကို စစ်ထုတ်ကာ ကြည့်ပါ။", floodReport: "ရေကြီးမှု အစီရင်ခံစာ", noEstimate: "ဤကာလအတွင်း ခန့်မှန်းချက် မရှိပါ", inspectMonthly: "လစဉ်တန်ဖိုးများကို ကြည့်ရန် ဇယားပေါ်တွင် ထိပါ သို့မဟုတ် ရွှေ့ပါ။", nationalMedian: "နိုင်ငံအလယ်တန်ဖိုး", latestEstimate: "နောက်ဆုံး ခန့်မှန်းချက်", priceTrend: "ဈေးနှုန်း လမ်းကြောင်း", confidence: "ယုံကြည်မှု", modelConfidence: "မော်ဒယ် ယုံကြည်မှု", lowConfidence: "ယုံကြည်မှု နည်း", highConfidence: "ယုံကြည်မှု မြင့်", singleObservation: "ဤကာလအတွင်း မှတ်တမ်းတစ်ခုသာ", since: "မှစ၍", twelveMonth: "၁၂ လနှင့် နှိုင်းယှဉ်", unchanged: "မပြောင်းလဲ", up: "မြင့်တက်", down: "ကျဆင်း", noEarlier: "ဤကာလအတွင်း အစောပိုင်း ခန့်မှန်းချက် မရှိပါ", recentCoverage: "လတ်တလော စစ်တမ်း လွှမ်းခြုံမှု", monthsPopulated: "လ အချက်အလက်ရှိ", allRegions: "ဒေသအားလုံး", tryAnother: "အခြားဈေးကွက် သို့မဟုတ် အခြေခံအစားအစာကို စမ်းပါ။", modeledMonthly: "လစဉ် ခန့်မှန်းချက်များ", latestMonth: "နောက်ဆုံးလ", price: "ဈေးနှုန်း", change: "ပြောင်းလဲမှု", month: "လ", market: "ဈေးကွက်", difference: "ကွာခြားချက်", copy: "အစီအစဉ် အကျဉ်းကို ကူးရန်", copied: "ကူးပြီးပါပြီ!", tryAgain: "ထပ်ကြိုးစားရန်", missing: "မရှိပါ", source: "အရင်းအမြစ်", sources: "အရင်းအမြစ်များ", openingMalaysia: "မလေးရှား ဈေးကွက် အချက်အလက်များကို ဖွင့်နေသည်…", loadFailed: "ဈေးနှုန်း အချက်အလက်ကို ဖွင့်၍ မရပါ။" },
  ms: { finding: "Mencari pemerhatian yang sepadan…", unavailable: "Carian soalan tidak tersedia. Gunakan penapis untuk melihat pemerhatian yang disimpan.", floodReport: "Laporan banjir", noEstimate: "Tiada anggaran dalam tempoh ini", inspectMonthly: "Tuding atau sentuh carta untuk melihat nilai bulanan.", nationalMedian: "Median nasional", latestEstimate: "Anggaran terkini", priceTrend: "Trend harga", confidence: "Keyakinan", modelConfidence: "Keyakinan model", lowConfidence: "keyakinan rendah", highConfidence: "keyakinan tinggi", singleObservation: "Satu pemerhatian dalam tempoh ini", since: "sejak", twelveMonth: "berbanding 12 bulan", unchanged: "tidak berubah", up: "naik", down: "turun", noEarlier: "tiada anggaran terdahulu dalam tempoh ini", recentCoverage: "Liputan tinjauan terkini", monthsPopulated: "bulan berisi data", allRegions: "Semua wilayah", tryAnother: "Cuba pasaran atau barangan ruji lain.", modeledMonthly: "Anggaran bulanan bermodel", latestMonth: "Bulan terkini", price: "Harga", change: "Perubahan", month: "Bulan", market: "Pasaran", difference: "Perbezaan", copy: "Salin ringkasan perancangan", copied: "Disalin!", tryAgain: "Cuba lagi", missing: "Tiada data", source: "Sumber", sources: "Sumber", openingMalaysia: "Membuka pemerhatian pasaran Malaysia…", loadFailed: "Snapshot harga tidak dapat dimuatkan." },
  th: { finding: "กำลังค้นหาข้อมูลที่ตรงกัน…", unavailable: "การค้นหาคำถามใช้งานไม่ได้ ใช้ตัวกรองเพื่อดูข้อมูลที่บันทึกไว้", floodReport: "รายงานน้ำท่วม", noEstimate: "ไม่มีค่าประมาณในช่วงนี้", inspectMonthly: "วางเมาส์หรือแตะกราฟเพื่อดูค่ารายเดือน", nationalMedian: "ค่ามัธยฐานระดับประเทศ", latestEstimate: "ค่าประมาณล่าสุด", priceTrend: "แนวโน้มราคา", confidence: "ความมั่นใจ", modelConfidence: "ความมั่นใจของแบบจำลอง", lowConfidence: "ความมั่นใจต่ำ", highConfidence: "ความมั่นใจสูง", singleObservation: "มีข้อมูลเพียงครั้งเดียวในช่วงนี้", since: "ตั้งแต่", twelveMonth: "เทียบกับ 12 เดือน", unchanged: "ไม่เปลี่ยนแปลง", up: "เพิ่มขึ้น", down: "ลดลง", noEarlier: "ไม่มีค่าประมาณก่อนหน้าในช่วงนี้", recentCoverage: "ความครอบคลุมของการสำรวจล่าสุด", monthsPopulated: "เดือนที่มีข้อมูล", allRegions: "ทุกภูมิภาค", tryAnother: "ลองตลาดหรือสินค้าอื่น", modeledMonthly: "ค่าประมาณรายเดือนจากแบบจำลอง", latestMonth: "เดือนล่าสุด", price: "ราคา", change: "การเปลี่ยนแปลง", month: "เดือน", market: "ตลาด", difference: "ส่วนต่าง", copy: "คัดลอกสรุปแผน", copied: "คัดลอกแล้ว!", tryAgain: "ลองอีกครั้ง", missing: "ไม่มีข้อมูล", source: "แหล่งข้อมูล", sources: "แหล่งข้อมูล", openingMalaysia: "กำลังเปิดข้อมูลตลาดมาเลเซีย…", loadFailed: "โหลดข้อมูลราคาไม่ได้" },
  fil: { finding: "Hinahanap ang magkatugmang obserbasyon…", unavailable: "Hindi available ang question search. Gamitin ang mga filter para tingnan ang naka-save na obserbasyon.", floodReport: "Ulat sa baha", noEstimate: "Walang pagtatantiya sa panahong ito", inspectMonthly: "I-hover o i-tap ang chart para makita ang buwanang halaga.", nationalMedian: "Pambansang median", latestEstimate: "Pinakabagong pagtatantiya", priceTrend: "Trend ng presyo", confidence: "Kumpiyansa", modelConfidence: "Kumpiyansa ng modelo", lowConfidence: "mababang kumpiyansa", highConfidence: "mataas na kumpiyansa", singleObservation: "Isang obserbasyon lamang sa panahong ito", since: "mula", twelveMonth: "kumpara sa 12 buwan", unchanged: "walang pagbabago", up: "tumaas", down: "bumaba", noEarlier: "walang naunang pagtatantiya sa panahong ito", recentCoverage: "Saklaw ng kamakailang survey", monthsPopulated: "buwang may datos", allRegions: "Lahat ng rehiyon", tryAnother: "Subukan ang ibang pamilihan o staple.", modeledMonthly: "Buwanang pagtatantiya ng modelo", latestMonth: "Pinakabagong buwan", price: "Presyo", change: "Pagbabago", month: "Buwan", market: "Pamilihan", difference: "Pagkakaiba", copy: "Kopyahin ang buod ng plano", copied: "Nakopya!", tryAgain: "Subukan muli", missing: "Walang datos", source: "Source", sources: "Mga source", openingMalaysia: "Binubuksan ang obserbasyon sa pamilihan ng Malaysia…", loadFailed: "Hindi ma-load ang snapshot ng presyo." },
};
Object.assign(MONITOR_STRINGS.en, { readSummary: "Read summary", method: "? Method", close: "Close", staple: "Staple" });
Object.assign(MONITOR_STRINGS.my, { readSummary: "အကျဉ်းချုပ် ဖတ်ရန်", method: "? နည်းလမ်း", close: "ပိတ်ရန်", staple: "အခြေခံအစားအစာ" });
Object.assign(MONITOR_STRINGS.ms, { readSummary: "Baca ringkasan", method: "? Kaedah", close: "Tutup", staple: "Barangan ruji" });
Object.assign(MONITOR_STRINGS.th, { readSummary: "อ่านสรุป", method: "? วิธีการ", close: "ปิด", staple: "สินค้าหลัก" });
Object.assign(MONITOR_STRINGS.fil, { readSummary: "Basahin ang buod", method: "? Paraan", close: "Isara", staple: "Staple" });

Object.assign(MONITOR_STRINGS.en, { unsupported: "This snapshot covers chicken and onions at four Kedah markets around the 4 and 23 October 2025 reports. Ask about changes, missing prices or days above baseline.", region: "State / Region", openingEstimates: "Opening market estimates…", aboutEstimates: "About these modeled estimates", coverageConfidence: "Coverage & confidence", monthlyGaps: "Monthly estimates and gaps", selectedVsNational: "Selected market vs. national median", before: "Before", after: "After", observedMean: "Mean observed price · RM per kilogram", dailyPrices: "Daily prices in ringgit per kilogram. See daily observations for exact values.", monthlyPrices: "Modeled monthly price estimates. See the table for exact values.", actFirst: "Where to act first · Highest above national median", bridgeRecall: "Price spike pushing substitute brands? Check labels in RecallRadar →" });
Object.assign(MONITOR_STRINGS.my, { unsupported: "ဤအချက်အလက်တွင် Kedah ဈေးကွက်လေးခု၏ ကြက်သားနှင့် ကြက်သွန်နီ ပါဝင်သည်။ ပြောင်းလဲမှု၊ ပျောက်ဆုံးဈေးနှုန်း သို့မဟုတ် အခြေခံထက်မြင့်သောနေ့များကို မေးပါ။", region: "ပြည်နယ် / ဒေသ", openingEstimates: "ဈေးကွက် ခန့်မှန်းချက်များကို ဖွင့်နေသည်…", aboutEstimates: "ဤခန့်မှန်းချက်များအကြောင်း", coverageConfidence: "လွှမ်းခြုံမှုနှင့် ယုံကြည်မှု", monthlyGaps: "လစဉ် ခန့်မှန်းချက်နှင့် ကွာဟချက်များ", selectedVsNational: "ရွေးထားသောဈေးကွက်နှင့် နိုင်ငံအလယ်တန်ဖိုး", before: "မတိုင်မီ", after: "ပြီးနောက်", observedMean: "လေ့လာထားသော ပျမ်းမျှဈေး · တစ်ကီလိုဂရမ်လျှင် RM", dailyPrices: "တစ်ကီလိုဂရမ်လျှင် RM နေ့စဉ်ဈေးနှုန်းများ။ အသေးစိတ်ကို ဇယားတွင် ကြည့်ပါ။", monthlyPrices: "လစဉ် ခန့်မှန်းဈေးနှုန်းများ။ အသေးစိတ်ကို ဇယားတွင် ကြည့်ပါ။", actFirst: "ဦးစွာ လုပ်ဆောင်ရမည့်နေရာ · နိုင်ငံအလယ်တန်ဖိုးထက် အမြင့်ဆုံး", bridgeRecall: "ဈေးနှုန်းမြင့်တက်၍ အစားထိုးထုတ်ကုန်များကို စစ်မလား? RecallRadar တွင် တံဆိပ်စစ်ပါ →" });
Object.assign(MONITOR_STRINGS.ms, { unsupported: "Snapshot ini meliputi ayam dan bawang di empat pasaran Kedah sekitar laporan 4 dan 23 Oktober 2025. Tanya tentang perubahan atau harga yang hilang.", region: "Negeri / Wilayah", openingEstimates: "Membuka anggaran pasaran…", aboutEstimates: "Tentang anggaran bermodel ini", coverageConfidence: "Liputan & keyakinan", monthlyGaps: "Anggaran bulanan dan jurang", selectedVsNational: "Pasaran dipilih berbanding median nasional", before: "Sebelum", after: "Selepas", observedMean: "Harga purata diperhatikan · RM sekilogram", dailyPrices: "Harga harian dalam ringgit sekilogram. Lihat jadual untuk nilai tepat.", monthlyPrices: "Anggaran harga bulanan bermodel. Lihat jadual untuk nilai tepat.", actFirst: "Tempat bertindak dahulu · Tertinggi melebihi median nasional", bridgeRecall: "Harga meningkat dan mahu semak jenama pengganti? Semak label di RecallRadar →" });
Object.assign(MONITOR_STRINGS.th, { unsupported: "ข้อมูลนี้ครอบคลุมไก่และหัวหอมจากตลาดสี่แห่งในเกดะห์รอบรายงานวันที่ 4 และ 23 ตุลาคม 2025 ถามเกี่ยวกับการเปลี่ยนแปลงหรือราคาที่หายไป", region: "รัฐ / ภูมิภาค", openingEstimates: "กำลังเปิดค่าประมาณตลาด…", aboutEstimates: "เกี่ยวกับค่าประมาณจากแบบจำลอง", coverageConfidence: "ความครอบคลุมและความมั่นใจ", monthlyGaps: "ค่าประมาณรายเดือนและช่องว่าง", selectedVsNational: "ตลาดที่เลือกเทียบกับค่ามัธยฐานประเทศ", before: "ก่อน", after: "หลัง", observedMean: "ราคาเฉลี่ยที่สังเกตได้ · ริงกิตต่อกิโลกรัม", dailyPrices: "ราคารายวันเป็นริงกิตต่อกิโลกรัม ดูค่าที่แน่นอนในตาราง", monthlyPrices: "ค่าประมาณราคารายเดือนจากแบบจำลอง ดูค่าที่แน่นอนในตาราง", actFirst: "จุดที่ควรดำเนินการก่อน · สูงกว่าค่ามัธยฐานประเทศมากที่สุด", bridgeRecall: "ราคาสูงขึ้นและต้องการตรวจแบรนด์ทดแทนหรือไม่? ตรวจฉลากใน RecallRadar →" });
Object.assign(MONITOR_STRINGS.fil, { unsupported: "Saklaw ng snapshot na ito ang manok at sibuyas sa apat na pamilihan sa Kedah sa paligid ng mga ulat noong 4 at 23 Oktubre 2025. Magtanong tungkol sa pagbabago o nawawalang presyo.", region: "Estado / Rehiyon", openingEstimates: "Binubuksan ang pagtatantiya sa pamilihan…", aboutEstimates: "Tungkol sa mga pagtatantiyang ito", coverageConfidence: "Saklaw at kumpiyansa", monthlyGaps: "Buwanang pagtatantiya at puwang", selectedVsNational: "Napiling pamilihan kumpara sa pambansang median", before: "Bago", after: "Pagkatapos", observedMean: "Karaniwang naobserbahang presyo · RM bawat kilo", dailyPrices: "Araw-araw na presyo sa ringgit bawat kilo. Tingnan ang eksaktong halaga sa talahanayan.", monthlyPrices: "Buwanang pagtatantiya ng presyo. Tingnan ang eksaktong halaga sa talahanayan.", actFirst: "Unang dapat aksyunan · Pinakamataas sa pambansang median", bridgeRecall: "Tumataas ang presyo at gusto mong suriin ang kapalit na brand? Suriin ang label sa RecallRadar →" });

const siteSelect = document.querySelector("#site-lang-select");
let siteLang = "en";
try { siteLang = JSON.parse(localStorage.getItem(SITE_LANG_KEY) || "{}").lang || "en"; } catch {}
if (!SITE_LANGS[siteLang]) siteLang = "en";

function siteText(key) { return SITE_LANGS[siteLang]?.[key] || MONITOR_STRINGS[siteLang]?.[key] || SITE_LANGS.en[key] || MONITOR_STRINGS.en[key] || ""; }
function applySiteLanguage() {
  document.documentElement.lang = siteLang === "fil" ? "fil" : siteLang;
  document.querySelectorAll("[data-site-i18n]").forEach((node) => {
    const value = siteText(node.dataset.siteI18n);
    if (value) node.textContent = value;
  });
  document.querySelectorAll("[data-site-i18n-aria]").forEach((node) => {
    const value = siteText(node.dataset.siteI18nAria);
    if (value) node.setAttribute("aria-label", value);
  });
  if (siteSelect) siteSelect.value = siteLang;
}
window.siteI18n = {
  get lang() { return siteLang; },
  t(key) { return MONITOR_STRINGS[siteLang]?.[key] || MONITOR_STRINGS.en[key] || key; },
  locale() { return siteLang === "my" ? "my-MM" : siteLang === "ms" ? "ms-MY" : siteLang === "th" ? "th-TH" : siteLang === "fil" ? "fil-PH" : "en-US"; },
};
siteSelect?.addEventListener("change", () => {
  siteLang = siteSelect.value;
  try {
    const prefs = JSON.parse(localStorage.getItem(SITE_LANG_KEY) || "{}");
    localStorage.setItem(SITE_LANG_KEY, JSON.stringify({ ...prefs, lang: siteLang }));
  } catch {}
  applySiteLanguage();
});
applySiteLanguage();
