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
const siteSelect = document.querySelector("#site-lang-select");
let siteLang = "en";
try { siteLang = JSON.parse(localStorage.getItem(SITE_LANG_KEY) || "{}").lang || "en"; } catch {}
if (!SITE_LANGS[siteLang]) siteLang = "en";

function siteText(key) { return SITE_LANGS[siteLang]?.[key] || SITE_LANGS.en[key] || ""; }
function applySiteLanguage() {
  document.documentElement.lang = siteLang === "fil" ? "fil" : siteLang;
  document.querySelectorAll("[data-site-i18n]").forEach((node) => {
    const value = siteText(node.dataset.siteI18n);
    if (value) node.textContent = value;
  });
  if (siteSelect) siteSelect.value = siteLang;
}
siteSelect?.addEventListener("change", () => {
  siteLang = siteSelect.value;
  try {
    const prefs = JSON.parse(localStorage.getItem(SITE_LANG_KEY) || "{}");
    localStorage.setItem(SITE_LANG_KEY, JSON.stringify({ ...prefs, lang: siteLang }));
  } catch {}
  applySiteLanguage();
});
applySiteLanguage();
