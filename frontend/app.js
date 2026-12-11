import { renderA2uiSurface } from "/a2ui.js?v=web-27";
import { createOutcomeReporter, getOutcomeQueueStatus, startOutcomeReportingSync } from "/outcome-reporting.js?v=web-2";
import { advanceEscalation, getEscalation } from "/escalation.js";
import {
  ESCALATION_ACTION_LABELS,
  ESCALATION_LABELS,
  nextStates,
} from "/escalation-model.mjs";
import {
  translationLabel,
  translationNotice,
  translationStatusFor,
} from "/translation-status.mjs";

startOutcomeReportingSync();

function outcomeStats(event) {
  if (event?.submitted) recordStat("outcome_reports_sent");
  else recordStat("outcome_reports_saved");
}

let outcomeVerdictContext = null;
let outcomeClaimContext = null;

function showOutcomeReporter({ mountId, context, sourceRecordId, mode = "online" }) {
  const mount = el(mountId);
  if (!mount) return;
  const reporter = createOutcomeReporter({
    mount,
    context,
    language: currentLang,
    mode,
    sourceRecordId,
    onSaved: outcomeStats,
  });
  recordStat("outcome_prompts_shown");
  reporter.show();
}

const TTS_LOCALE = {
  en: "en-US",
  fil: "fil-PH",
  my: "my-MM",
  ms: "ms-MY",
  th: "th-TH",
};

const UI_STRINGS = {
  en: {
    hero_title: "Check a product",
    welcome_title: "Welcome to RecallRadar",
    welcome_lead:
      "Check food, medicine, and cosmetics against official ASEAN recall lists in three easy steps:",
    welcome_start: "Start checking",
    help_aria: "How to use RecallRadar",
    footer_about: "About us",
    footer_privacy: "Privacy policy",
    footer_terms: "Terms",
    footer_note: "Official recall lists from Malaysia NPRA, Philippines FDA, and Singapore HSA.",
    cabinet_photo_caption: "Cooking for family? Check the label first — it takes seconds.",
    check_photo_caption: "Shopping for family? Check the label before you buy.",
    helper_photo_caption: "Not sure about a product? Ask before you use or share it.",
    community_photo_caption: "Neighbours look out for each other — share what you spot.",
    sources_photo_caption: "Every answer traces back to an official regulator notice.",
    btn_report_product: "Report this product",
    home_search_ph: "Search products, recalls, agencies",
    hero_scan_eyebrow: "Before you scan",
    hero_scan_title: "How to Scan",
    hero_scan_action: "Scan a label",
    hero_type_eyebrow: "No label handy?",
    hero_type_title: "Type the Name",
    hero_type_action: "Type now",
    hero_community_eyebrow: "People helping people",
    hero_community_title: "Community Flags",
    hero_community_action: "See flags",
    cat_section_title: "Category",
    cat_see_all: "See all",
    cat_drugs: "Drugs",
    cat_food: "Food",
    cat_cosmetics: "Cosmetics",
    cat_devices: "Medical Devices",
    cat_drugs_caption: "Pharmacy teams check medicines every day — see how people verify before they buy.",
    cat_food_caption: "Market shoppers check labels before they buy — join neighbours sharing what they spot.",
    cat_cosmetics_caption: "People use cosmetics daily at home — check the label before you apply.",
    cat_devices_caption: "Health workers use devices like blood-pressure cuffs — verified products protect patients.",
    cat_alerts_word: "official alerts",
    cat_flags_word: "community flags",
    cat_official_title: "Official recalls",
    cat_flags_title: "Community flags",
    cat_no_flags: "No community flags for this category yet — be the first to share.",
    cat_no_recalls: "No synced official alerts for this category yet. Verify on an official portal in the footer below.",
    cat_check_btn: "Check a product",
    cat_community_btn: "See community flags",
    settings_display_title: "Display & alerts",
    verify_title: "Verify on official portals",
    verify_sub:
      "Registration checks on official government portals. These are not synced into RecallRadar alerts — always confirm on the official source.",
    verify_open: "Open portal",
    verify_th_name: "Thailand FDA Search Center",
    verify_th_desc:
      "Food, drugs, herbal products, cosmetics, medical devices — search by product name or license number.",
    verify_ph_name: "Philippines FDA Verification Portal",
    verify_ph_desc:
      "Food, medicine, cosmetics and licensed establishments — search by product name, registration number, or company.",
    verify_id_name: "Indonesia BPOM Cek Produk",
    verify_id_desc:
      "Drugs, traditional medicines, supplements, cosmetics and processed foods — search by product name, notification number, or manufacturer.",
    verify_my_name: "Malaysia QUEST3+",
    verify_my_desc:
      "Pharmaceutical, natural and cosmetic products — opens the official portal to verify.",
    verify_sg_name: "Singapore data.gov.sg — Registered Therapeutic Products",
    verify_sg_desc: "Download the open dataset of registered therapeutic products in Singapore.",
    hero_sub: "Check food, medicine, cosmetics against official ASEAN recalls.",
    camera_cta: "Scan Label",
    or_type: "or type product name",
    lbl_product: "Product name",
    lbl_reg: "Registration ID",
    lbl_batch: "Batch number",
    btn_verify: "Check Product",
    tab_helper: "Ask Helper",
    helper_side_note:
      "Ask about an ingredient, a batch number, or what to do after using a product. Answers stay grounded in official ASEAN recall notices.",
    tile_helper_sub: "Step-by-step help",
    tab_cabinet: "My Cabinet",
    btn_speak: "Read aloud",
    btn_share_family: "Warn My Family",
    btn_already_used: "Already used it?",
    btn_save_cabinet: "Save to Cabinet",
    details_toggle: "Official notice & match details",
    btn_voice_in: "Speak",
    btn_send: "Ask",
    btn_check_cabinet: "Check All",
    browse_recalls: "Browse official ASEAN recall list",
    nav_check: "Check",
    nav_helper: "Helper",
    nav_cabinet: "Cabinet",
    chat_placeholder: "Type a product or ask a question",
  },
  my: {
    hero_title: "ထုတ်ကုန်စစ်ဆေးရန်",
    welcome_title: "RecallRadar သို့ ကြိုဆိုပါတယ်",
    welcome_lead:
      "ASEAN တရားဝင်ပြန်ခေါ်စာရင်းများနှင့် အစားအသောက်၊ ဆေးဝါးနှင့် အလှကုန်ပစ္စည်းများကို လွယ်ကူသောအဆင့် ၃ ဆင့်ဖြင့် စစ်ဆေးပါ-",
    welcome_start: "စစ်ဆေးရန် စတင်ပါ",
    help_aria: "RecallRadar အသုံးပြုနည်း",
    footer_about: "ကျွန်ုပ်တို့အကြောင်း",
    footer_privacy: "ကိုယ်ရေးကိုယ်တာမူဝါဒ",
    footer_terms: "စည်းကမ်းသတ်မှတ်ချက်များ",
    footer_note: "မလေးရှား NPRA၊ ဖိလစ်ပိုင် FDA နှင့် စင်ကာပူ HSA မှ တရားဝင်ပြန်ခေါ်စာရင်းများ။",
    cabinet_photo_caption: "မိသားစုအတွက် ချက်ပြုတ်နေပါသလား။ တံဆိပ်ကို အရင်စစ်ဆေးပါ — စက္ကန့်ပိုင်းသာ ကြာပါတယ်။",
    check_photo_caption: "မိသားစုအတွက် ဈေးဝယ်နေပါသလား။ မဝယ်မီ တံဆိပ်ကို စစ်ဆေးပါ။",
    helper_photo_caption: "ထုတ်ကုန်တစ်ခုအပေါ် မသေချာပါသလား။ မသုံးမီ၊ မမျှဝေမီ မေးမြန်းပါ။",
    community_photo_caption: "အိမ်နီးချင်းများက တစ်ဦးကိုတစ်ဦး ကြည့်ရှုစောင့်ရှောက်ကြသည် — သင်တွေ့ရှိသည်ကို မျှဝေပါ။",
    sources_photo_caption: "အဖြေတိုင်းသည် တရားဝင်ထိန်းညှိသူအဖွဲ့၏ ကြေညာချက်သို့ ပြန်လည်ခြေရာခံနိုင်သည်။",
    btn_report_product: "ဤထုတ်ကုန်ကို သတင်းပို့ရန်",
    home_search_ph: "ထုတ်ကုန်များ၊ ပြန်ခေါ်မှုများနှင့် အေဂျင်စီများကို ရှာဖွေပါ",
    hero_scan_eyebrow: "မစစ်ဆေးမီ",
    hero_scan_title: "စစ်ဆေးနည်း",
    hero_scan_action: "တံဆိပ်ကို စကင်ဖတ်ရန်",
    hero_type_eyebrow: "တံဆိပ် မရှိဘူးလား",
    hero_type_title: "အမည်ကို ရိုက်ထည့်ပါ",
    hero_type_action: "ယခုရိုက်ထည့်ပါ",
    hero_community_eyebrow: "လူသားချင်း ကူညီမှု",
    hero_community_title: "လူထုအလံများ",
    hero_community_action: "အလံများကို ကြည့်ရန်",
    cat_section_title: "အမျိုးအစား",
    cat_see_all: "အားလုံးကြည့်ရန်",
    cat_drugs: "ဆေးဝါးများ",
    cat_food: "အစားအသောက်",
    cat_cosmetics: "အလှကုန်ပစ္စည်းများ",
    cat_devices: "ဆေးဘက်ဆိုင်ရာ ကိရိယာများ",
    cat_drugs_caption: "ဆေးဝါးအဖွဲ့များက ဆေးဝါးများကို နေ့တိုင်းစစ်ဆေးကြသည် — မဝယ်မီ လူများ မည်သို့အတည်ပြုကြသည်ကို ကြည့်ပါ။",
    cat_food_caption: "ဈေးဝယ်သူများက မဝယ်မီ တံဆိပ်များကို စစ်ဆေးကြသည် — အိမ်နီးချင်းများ မျှဝေသည်များကို ပါဝင်ပါ။",
    cat_cosmetics_caption: "လူများက အလှကုန်ပစ္စည်းများကို အိမ်တွင် နေ့တိုင်းသုံးကြသည် — မလိမ်းမီ တံဆိပ်ကို စစ်ဆေးပါ။",
    cat_devices_caption: "ကျန်းမာရေးလုပ်သားများက သွေးပေါင်ချိန်ကိရိယာကဲ့သို့ ကိရိယာများကို အသုံးပြုကြသည် — အတည်ပြုထားသော ထုတ်ကုန်များက လူနာများကို ကာကွယ်ပေးသည်။",
    cat_alerts_word: "တရားဝင် သတိပေးချက်များ",
    cat_flags_word: "လူထုအလံများ",
    cat_official_title: "တရားဝင် ပြန်ခေါ်မှုများ",
    cat_flags_title: "လူထုအလံများ",
    cat_no_flags: "ဤအမျိုးအစားအတွက် လူထုအလံ မရှိသေးပါ — ပထမဦးဆုံး မျှဝေသူဖြစ်ပါ။",
    cat_no_recalls: "ဤအမျိုးအစားအတွက် ထည့်သွင်းထားသော တရားဝင် သတိပေးချက်များ မရှိသေးပါ။ အောက်ရှိ ခြေရင်းရှိ တရားဝင်ပေါ်တယ်မှ အတည်ပြုပါ။",
    cat_check_btn: "ထုတ်ကုန်တစ်ခုကို စစ်ဆေးရန်",
    cat_community_btn: "လူထုအလံများကို ကြည့်ရန်",
    settings_display_title: "ပြသမှုနှင့် သတိပေးချက်များ",
    verify_title: "တရားဝင် ပေါ်တယ်များတွင် အတည်ပြုရန်",
    verify_sub:
      "အစိုးရ တရားဝင်ပေါ်တယ်များတွင် မှတ်ပုံတင်စစ်ဆေးမှုများ။ ဤများကို RecallRadar သတိပေးချက်များတွင် ထည့်သွင်းထားခြင်း မရှိပါ — တရားဝင်ရင်းမြစ်တွင် အမြဲ အတည်ပြုပါ။",
    verify_open: "ပေါ်တယ်ဖွင့်ရန်",
    verify_th_name: "Thailand FDA Search Center",
    verify_th_desc:
      "အစားအသောက်၊ ဆေးဝါး၊ ဆေးဖက်ဝင် ထုတ်ကုန်များ၊ အလှကုန်၊ ဆေးဘက်ဆိုင်ရာ ကိရိယာများ — ထုတ်ကုန်အမည် သို့မဟုတ် လိုင်စင်နံပါတ်ဖြင့် ရှာဖွေပါ။",
    verify_ph_name: "Philippines FDA Verification Portal",
    verify_ph_desc:
      "အစားအသောက်၊ ဆေးဝါး၊ အလှကုန်နှင့် လိုင်စင်ရ ကုမ္ပဏီများ — ထုတ်ကုန်အမည်၊ မှတ်ပုံတင်နံပါတ် သို့မဟုတ် ကုမ္ပဏီအမည် ဖြင့် ရှာဖွေပါ။",
    verify_id_name: "Indonesia BPOM Cek Produk",
    verify_id_desc:
      "ဆေးဝါးများ၊ ရိုးရာဆေးများ၊ ဖြည့်စွက်စာများ၊ အလှကုန်နှင့် ပြုပြင်ထားသော အစားအစာများ — ထုတ်ကုန်အမည်၊ အသိပေးနံပါတ် သို့မဟုတ် ထုတ်လုပ်သူ အမည်ဖြင့် ရှာဖွေပါ။",
    verify_my_name: "Malaysia QUEST3+",
    verify_my_desc: "ဆေးဝါး၊ သဘာဝထုတ်ကုန်နှင့် အလှကုန်ပစ္စည်းများ — အတည်ပြုရန် တရားဝင်ပေါ်တယ်ကို ဖွင့်ပါ။",
    verify_sg_name: "Singapore data.gov.sg — Registered Therapeutic Products",
    verify_sg_desc: "စင်ကာပူရှိ မှတ်ပုံတင်ထားသော ကုသထုတ်ကုန်များ၏ ပွင့်လင်းဒေတာအစုံကို ဒေါင်းလုဒ်လုပ်ပါ။",
    hero_sub: "အစားအသောက်၊ ဆေးဝါး၊ အလှကုန်များကို ASEAN ပြန်သိမ်းစာရင်းဖြင့် စစ်ပါ။",
    camera_cta: "တံဆိပ်ဓာတ်ပုံရိုက်မည်",
    or_type: "သို့မဟုတ် ထုတ်ကုန်အမည် ရိုက်ထည့်မည်",
    lbl_product: "ထုတ်ကုန်အမည်",
    lbl_reg: "မှတ်ပုံတင်အမှတ်",
    lbl_batch: "Batch နံပါတ်",
    btn_verify: "စစ်ဆေးမည်",
    tab_helper: "အကူအညီမေးရန်",
    helper_side_note:
      "ပါဝင်ပစ္စည်း၊ Batch နံပါတ် သို့မဟုတ် အသုံးပြုပြီးနောက် ဘာလုပ်ရမည်ကို မေးပါ။ အဖြေများသည် တရားဝင် ASEAN သတိပေးချက်များကို အခြေခံထားပါသည်။",
    tile_helper_sub: "အဆင့်ဆင့် အကူအညီ",
    tab_cabinet: "အိမ်သုံးစာရင်း",
    btn_speak: "အသံဖြင့်ဖတ်ပြရန်",
    btn_share_family: "မိသားစုကို သတိပေးမည်",
    btn_already_used: "အသုံးပြုမိပြီးပြီလား?",
    btn_save_cabinet: "စာရင်းတွင် သိမ်းမည်",
    details_toggle: "တရားဝင်ကြေညာချက်နှင့် အသေးစိတ်",
    btn_voice_in: "ပြောမည်",
    btn_send: "မေးမည်",
    btn_check_cabinet: "အားလုံးစစ်မည်",
    browse_recalls: "တရားဝင် ASEAN စာရင်းကြည့်ရန်",
    nav_check: "စစ်ဆေး",
    nav_helper: "အကူအညီ",
    nav_cabinet: "စာရင်း",
    chat_placeholder: "ထုတ်ကုန်အမည် ရိုက်ပါ သို့မဟုတ် မေးခွန်းမေးပါ",
  },
  ms: {
    hero_title: "Semak produk",
    welcome_title: "Selamat datang ke RecallRadar",
    welcome_lead:
      "Semak makanan, ubat dan kosmetik berbanding senarai panggilan balik rasmi ASEAN dalam tiga langkah mudah:",
    welcome_start: "Mula menyemak",
    help_aria: "Cara menggunakan RecallRadar",
    footer_about: "Tentang kami",
    footer_privacy: "Dasar privasi",
    footer_terms: "Terma",
    footer_note: "Senarai panggilan balik rasmi daripada NPRA Malaysia, FDA Filipina dan HSA Singapura.",
    cabinet_photo_caption: "Memasak untuk keluarga? Semak label dahulu — hanya mengambil beberapa saat.",
    check_photo_caption: "Membeli untuk keluarga? Semak label sebelum membeli.",
    helper_photo_caption: "Tidak pasti tentang produk? Tanya sebelum digunakan atau dikongsi.",
    community_photo_caption: "Jiran saling menjaga — kongsi apa yang anda jumpa.",
    sources_photo_caption: "Setiap jawapan boleh dikesan kembali kepada notis pengawal selia rasmi.",
    btn_report_product: "Laporkan produk ini",
    home_search_ph: "Cari produk, panggilan balik, agensi",
    hero_scan_eyebrow: "Sebelum anda mengimbas",
    hero_scan_title: "Cara Mengimbas",
    hero_scan_action: "Imbas label",
    hero_type_eyebrow: "Tiada label di tangan?",
    hero_type_title: "Taip Nama",
    hero_type_action: "Taip sekarang",
    hero_community_eyebrow: "Rakyat membantu rakyat",
    hero_community_title: "Bendera Komuniti",
    hero_community_action: "Lihat bendera",
    cat_section_title: "Kategori",
    cat_see_all: "Lihat semua",
    cat_drugs: "Ubat-ubatan",
    cat_food: "Makanan",
    cat_cosmetics: "Kosmetik",
    cat_devices: "Peranti Perubatan",
    cat_drugs_caption: "Pasukan farmasi menyemak ubat setiap hari — lihat cara orang mengesahkan sebelum membeli.",
    cat_food_caption: "Pembeli di pasar menyemak label sebelum membeli — sertai jiran yang berkongsi apa yang mereka jumpa.",
    cat_cosmetics_caption: "Orang menggunakan kosmetik setiap hari di rumah — semak label sebelum digunakan.",
    cat_devices_caption: "Petugas kesihatan menggunakan peranti seperti alat tekanan darah — produk yang disahkan melindungi pesakit.",
    cat_alerts_word: "makluman rasmi",
    cat_flags_word: "bendera komuniti",
    cat_official_title: "Panggilan balik rasmi",
    cat_flags_title: "Bendera komuniti",
    cat_no_flags: "Belum ada bendera komuniti untuk kategori ini — jadilah yang pertama berkongsi.",
    cat_no_recalls: "Belum ada makluman rasmi yang diselaraskan untuk kategori ini. Sahkan di portal rasmi dalam footer di bawah.",
    cat_check_btn: "Semak produk",
    cat_community_btn: "Lihat bendera komuniti",
    settings_display_title: "Paparan & makluman",
    verify_title: "Sahkan di portal rasmi",
    verify_sub:
      "Semakan pendaftaran di portal rasmi kerajaan. Ini tidak diselaraskan ke dalam makluman RecallRadar — sentiasa sahkan pada sumber rasmi.",
    verify_open: "Buka portal",
    verify_th_name: "Thailand FDA Search Center",
    verify_th_desc:
      "Makanan, ubat, produk herba, kosmetik, peranti perubatan — cari mengikut nama produk atau nombor lesen.",
    verify_ph_name: "Philippines FDA Verification Portal",
    verify_ph_desc:
      "Makanan, ubat, kosmetik dan pertubuhan berlesen — cari mengikut nama produk, nombor pendaftaran, atau syarikat.",
    verify_id_name: "Indonesia BPOM Cek Produk",
    verify_id_desc:
      "Ubat, ubat tradisional, suplemen, kosmetik dan makanan diproses — cari mengikut nama produk, nombor notifikasi, atau pengilang.",
    verify_my_name: "Malaysia QUEST3+",
    verify_my_desc:
      "Produk farmaseutikal, semula jadi dan kosmetik — membuka portal rasmi untuk pengesahan.",
    verify_sg_name: "Singapore data.gov.sg — Registered Therapeutic Products",
    verify_sg_desc: "Muat turun set data terbuka produk terapeutik berdaftar di Singapura.",
    hero_sub: "Semak makanan, ubat, kosmetik dengan senarai recall rasmi ASEAN.",
    camera_cta: "Imbas Label",
    or_type: "atau taip nama produk",
    lbl_product: "Nama produk",
    lbl_reg: "Nombor pendaftaran",
    lbl_batch: "Nombor kelompok",
    btn_verify: "Semak Produk",
    tab_helper: "Tanya Pembantu",
    helper_side_note:
      "Tanya tentang bahan, nombor kelompok, atau apa yang perlu dilakukan selepas menggunakan produk. Jawapan berdasarkan notis rasmi ASEAN.",
    tile_helper_sub: "Bantuan langkah demi langkah",
    tab_cabinet: "Kabinet Saya",
    btn_speak: "Baca kuat",
    btn_share_family: "Amaran Keluarga",
    btn_already_used: "Sudah guna?",
    btn_save_cabinet: "Simpan ke Kabinet",
    details_toggle: "Notis rasmi & butiran",
    btn_voice_in: "Cakap",
    btn_send: "Tanya",
    btn_check_cabinet: "Semak Semua",
    browse_recalls: "Lihat senarai rasmi ASEAN",
    nav_check: "Semak",
    nav_helper: "Pembantu",
    nav_cabinet: "Kabinet",
    chat_placeholder: "Taip produk atau tanya soalan",
  },
  th: {
    hero_title: "ตรวจสอบสินค้า",
    welcome_title: "ยินดีต้อนรับสู่ RecallRadar",
    welcome_lead:
      "ตรวจสอบอาหาร ยา และเครื่องสำอางกับรายการเรียกคืนอย่างเป็นทางการของอาเซียนใน 3 ขั้นตอนง่าย ๆ",
    welcome_start: "เริ่มตรวจสอบ",
    help_aria: "วิธีใช้ RecallRadar",
    footer_about: "เกี่ยวกับเรา",
    footer_privacy: "นโยบายความเป็นส่วนตัว",
    footer_terms: "ข้อกำหนด",
    footer_note: "รายการเรียกคืนอย่างเป็นทางการจาก NPRA มาเลเซีย FDA ฟิลิปปินส์ และ HSA สิงคโปร์",
    cabinet_photo_caption: "ทำอาหารให้ครอบครัวไหม? ตรวจฉลากก่อน — ใช้เวลาเพียงไม่กี่วินาที",
    check_photo_caption: "ซื้อของให้ครอบครัวไหม? ตรวจฉลากก่อนซื้อ",
    helper_photo_caption: "ไม่แน่ใจเกี่ยวกับสินค้าไหม? ถามก่อนใช้หรือแชร์",
    community_photo_caption: "เพื่อนบ้านช่วยดูแลกัน แชร์สิ่งที่คุณพบ",
    sources_photo_caption: "ทุกคำตอบสืบย้อนกลับไปยังประกาศอย่างเป็นทางการของผู้กำกับดูแลได้",
    btn_report_product: "รายงานสินค้านี้",
    home_search_ph: "ค้นหาสินค้า การเรียกคืน หน่วยงาน",
    hero_scan_eyebrow: "ก่อนสแกน",
    hero_scan_title: "วิธีสแกน",
    hero_scan_action: "สแกนฉลาก",
    hero_type_eyebrow: "ไม่มีฉลากใช่ไหม?",
    hero_type_title: "พิมพ์ชื่อ",
    hero_type_action: "พิมพ์เลย",
    hero_community_eyebrow: "คนช่วยคน",
    hero_community_title: "ธงชุมชน",
    hero_community_action: "ดูธงชุมชน",
    cat_section_title: "หมวดหมู่",
    cat_see_all: "ดูทั้งหมด",
    cat_drugs: "ยา",
    cat_food: "อาหาร",
    cat_cosmetics: "เครื่องสำอาง",
    cat_devices: "อุปกรณ์การแพทย์",
    cat_drugs_caption: "ทีมเภสัชกรรมตรวจสอบยาทุกวัน ดูวิธีที่ผู้คนยืนยันก่อนซื้อ",
    cat_food_caption: "ผู้ซื้อที่ตลาดตรวจสอบฉลากก่อนซื้อ มาร่วมกับเพื่อนบ้านที่แบ่งปันสิ่งที่พบ",
    cat_cosmetics_caption: "ผู้คนใช้เครื่องสำอางทุกวันที่บ้าน ตรวจฉลากก่อนใช้",
    cat_devices_caption: "บุคลากรสาธารณสุขใช้อุปกรณ์เช่นเครื่องวัดความดัน ผลิตภัณฑ์ที่ยืนยันแล้วช่วยปกป้องผู้ป่วย",
    cat_alerts_word: "การแจ้งเตือนทางการ",
    cat_flags_word: "ธงชุมชน",
    cat_official_title: "การเรียกคืนทางการ",
    cat_flags_title: "ธงชุมชน",
    cat_no_flags: "ยังไม่มีธงชุมชนในหมวดนี้ เป็นคนแรกที่แบ่งปัน",
    cat_no_recalls: "ยังไม่มีการแจ้งเตือนทางการที่ซิงค์ในหมวดนี้ ตรวจสอบบนพอร์ทัลทางการในส่วนท้ายด้านล่าง",
    cat_check_btn: "ตรวจสอบสินค้า",
    cat_community_btn: "ดูธงชุมชน",
    settings_display_title: "การแสดงผลและการแจ้งเตือน",
    verify_title: "ตรวจสอบบนพอร์ทัลทางการ",
    verify_sub:
      "การตรวจทะเบียนบนพอร์ทัลของรัฐ นี่ไม่ถูกซิงค์เข้าในการแจ้งเตือนของ RecallRadar โปรดยืนยันกับแหล่งทางการเสมอ",
    verify_open: "เปิดพอร์ทัล",
    verify_th_name: "Thailand FDA Search Center",
    verify_th_desc:
      "อาหาร ยา สมุนไพร เครื่องสำอาง อุปกรณ์การแพทย์ ค้นหาด้วยชื่อสินค้าหรือเลขใบอนุญาต",
    verify_ph_name: "Philippines FDA Verification Portal",
    verify_ph_desc:
      "อาหาร ยา เครื่องสำอาง และสถานประกอบการที่ได้รับอนุญาต ค้นหาด้วยชื่อสินค้า เลขทะเบียน หรือชื่อบริษัท",
    verify_id_name: "Indonesia BPOM Cek Produk",
    verify_id_desc:
      "ยา ยาแผนโบราณ อาหารเสริม เครื่องสำอาง และอาหารแปรรูป ค้นหาด้วยชื่อสินค้า เลขแจ้งเตือน หรือผู้ผลิต",
    verify_my_name: "Malaysia QUEST3+",
    verify_my_desc: "เภสัชภัณฑ์ ผลิตภัณฑ์ธรรมชาติ และเครื่องสำอาง เปิดพอร์ทัลทางการเพื่อตรวจสอบ",
    verify_sg_name: "Singapore data.gov.sg — Registered Therapeutic Products",
    verify_sg_desc: "ดาวน์โหลดชุดข้อมูลเปิดของผลิตภัณฑ์บำบัดที่จดทะเบียนในสิงคโปร์",
    hero_sub: "ตรวจสอบอาหาร ยา เครื่องสำอาง กับรายการเรียกคืนของอาเซียน",
    camera_cta: "สแกนฉลาก",
    or_type: "หรือพิมพ์ชื่อสินค้า",
    lbl_product: "ชื่อสินค้า",
    lbl_reg: "เลขทะเบียน",
    lbl_batch: "หมายเลขล็อต",
    btn_verify: "ตรวจสอบสินค้า",
    tab_helper: "ถามผู้ช่วย",
    helper_side_note:
      "ถามเกี่ยวกับส่วนผสม หมายเลขล็อต หรือสิ่งที่ควรทำหลังใช้สินค้า คำตอบอ้างอิงประกาศทางการอาเซียน",
    tile_helper_sub: "แนะนำทีละขั้นตอน",
    tab_cabinet: "ตู้ยาของฉัน",
    btn_speak: "อ่านออกเสียง",
    btn_share_family: "เตือนครอบครัว",
    btn_already_used: "ใช้ไปแล้ว?",
    btn_save_cabinet: "บันทึกไว้ในตู้ยา",
    details_toggle: "ประกาศทางการและรายละเอียด",
    btn_voice_in: "พูด",
    btn_send: "ถาม",
    btn_check_cabinet: "ตรวจสอบทั้งหมด",
    browse_recalls: "ดูรายการเรียกคืนอาเซียน",
    nav_check: "ตรวจสอบ",
    nav_helper: "ผู้ช่วย",
    nav_cabinet: "ตู้ยา",
    chat_placeholder: "พิมพ์ชื่อสินค้าหรือถามคำถาม",
  },
  fil: {
    hero_title: "Suriin ang produkto",
    welcome_title: "Maligayang pagdating sa RecallRadar",
    welcome_lead:
      "Suriin ang pagkain, gamot, at kosmetiko laban sa opisyal na listahan ng recall ng ASEAN sa tatlong madaling hakbang:",
    welcome_start: "Magsimulang suriin",
    help_aria: "Paano gamitin ang RecallRadar",
    footer_about: "Tungkol sa amin",
    footer_privacy: "Patakaran sa privacy",
    footer_terms: "Mga tuntunin",
    footer_note: "Mga opisyal na listahan ng recall mula sa Malaysia NPRA, Philippines FDA, at Singapore HSA.",
    cabinet_photo_caption: "Magluluto para sa pamilya? Suriin muna ang label — ilang segundo lang.",
    check_photo_caption: "Namimili para sa pamilya? Suriin ang label bago bumili.",
    helper_photo_caption: "Hindi sigurado sa produkto? Magtanong bago gamitin o ibahagi.",
    community_photo_caption: "Nagbabantay ang mga kapitbahay sa isa't isa — ibahagi ang nakita mo.",
    sources_photo_caption: "Bawat sagot ay masusundan pabalik sa opisyal na abiso ng regulator.",
    btn_report_product: "I-report ang produktong ito",
    home_search_ph: "Maghanap ng produkto, recall, ahensya",
    hero_scan_eyebrow: "Bago mag-scan",
    hero_scan_title: "Paano Mag-scan",
    hero_scan_action: "I-scan ang label",
    hero_type_eyebrow: "Walang label?",
    hero_type_title: "I-type ang Pangalan",
    hero_type_action: "Mag-type na",
    hero_community_eyebrow: "Tao ang tumutulong sa tao",
    hero_community_title: "Mga Flag ng Komunidad",
    hero_community_action: "Tingnan ang mga flag",
    cat_section_title: "Kategorya",
    cat_see_all: "Tingnan lahat",
    cat_drugs: "Mga Gamot",
    cat_food: "Pagkain",
    cat_cosmetics: "Kosmetiko",
    cat_devices: "Mga Medical Device",
    cat_drugs_caption: "Araw-araw sinusuri ng mga botika ang mga gamot — tingnan kung paano bina-verify ng mga tao bago bumili.",
    cat_food_caption: "Sinusuri ng mga mamimili sa palengke ang label bago bumili — sumali sa mga kapitbahay na nagbabahagi ng nakikita nila.",
    cat_cosmetics_caption: "Ginagamit ng mga tao ang kosmetiko araw-araw sa bahay — suriin ang label bago gamitin.",
    cat_devices_caption: "Gumagamit ang mga health worker ng mga device tulad ng panukat ng presyon ng dugo — pinoprotektahan ng mga beripikadong produkto ang mga pasyente.",
    cat_alerts_word: "opisyal na alerto",
    cat_flags_word: "flag ng komunidad",
    cat_official_title: "Mga opisyal na recall",
    cat_flags_title: "Mga flag ng komunidad",
    cat_no_flags: "Wala pang flag ng komunidad para sa kategoryang ito — maging una sa pagbabahagi.",
    cat_no_recalls: "Wala pang naka-sync na opisyal na alerto para sa kategoryang ito. I-verify sa opisyal na portal sa footer sa ibaba.",
    cat_check_btn: "Suriin ang produkto",
    cat_community_btn: "Tingnan ang mga flag ng komunidad",
    settings_display_title: "Display at mga alerto",
    verify_title: "I-verify sa mga opisyal na portal",
    verify_sub:
      "Mga pagsusuri ng rehistrasyon sa mga opisyal na portal ng gobyerno. Hindi ito naka-sync sa mga alerto ng RecallRadar — palaging kumpirmahin sa opisyal na source.",
    verify_open: "Buksan ang portal",
    verify_th_name: "Thailand FDA Search Center",
    verify_th_desc:
      "Pagkain, gamot, herbal na produkto, kosmetiko, medical device — maghanap ayon sa pangalan ng produkto o numero ng lisensya.",
    verify_ph_name: "Philippines FDA Verification Portal",
    verify_ph_desc:
      "Pagkain, gamot, kosmetiko at mga lisensyadong establisyemento — maghanap ayon sa pangalan, numero ng rehistrasyon, o kumpanya.",
    verify_id_name: "Indonesia BPOM Cek Produk",
    verify_id_desc:
      "Mga gamot, tradisyonal na gamot, supplement, kosmetiko at naprosesong pagkain — maghanap ayon sa pangalan, notification number, o manufacturer.",
    verify_my_name: "Malaysia QUEST3+",
    verify_my_desc:
      "Mga parmasyutiko, natural at kosmetikong produkto — bubuksan ang opisyal na portal para sa verification.",
    verify_sg_name: "Singapore data.gov.sg — Registered Therapeutic Products",
    verify_sg_desc: "I-download ang open dataset ng mga rehistradong therapeutic product sa Singapore.",
    hero_sub: "I-check ang pagkain, gamot, kosmetiko sa opisyal na recall ng ASEAN.",
    camera_cta: "I-scan ang label",
    or_type: "o i-type ang pangalan ng produkto",
    lbl_product: "Pangalan ng produkto",
    lbl_reg: "Numero ng rehistro",
    lbl_batch: "Numero ng batch",
    btn_verify: "Suriin ang produkto",
    tab_helper: "Magtanong",
    helper_side_note: "Magtanong tungkol sa sangkap, batch, o susunod na gagawin. Nakabatay ang mga sagot sa mga opisyal na abiso ng recall sa ASEAN.",
    tile_helper_sub: "Gabay sa bawat hakbang",
    tab_cabinet: "Aking listahan",
    btn_speak: "Basahin nang malakas",
    btn_share_family: "Babalaan ang pamilya",
    btn_already_used: "Nagamit na ba?",
    btn_save_cabinet: "I-save sa listahan",
    details_toggle: "Opisyal na abiso at detalye ng pagtutugma",
    btn_voice_in: "Magsalita",
    btn_send: "Itanong",
    btn_check_cabinet: "Suriin lahat",
    browse_recalls: "Tingnan ang opisyal na listahan ng ASEAN",
    nav_check: "Suriin",
    nav_helper: "Tulong",
    nav_cabinet: "Listahan",
    nav_sources: "Mga source",
    chat_placeholder: "I-type ang produkto o magtanong",
  },
};

const EXTRA_STRINGS = {
  en: {
    nav_rumor: "Rumor",
    hero_rumor: "or check a forwarded message",
    profile_checking_for: "Checking for",
    profile_manage: "Manage",
    profiles_title: "Household profiles",
    profiles_sub: "Choose who you are checking for. Triage adds extra guidance for children, pregnancy, and older adults.",
    profile_add: "Add profile",
    profile_name_ph: "Name (optional)",
    profile_general: "General",
    profile_child: "Child",
    profile_pregnant: "Pregnant / breastfeeding",
    profile_elderly: "Older adult",
    details_fields: "Fields used & match confidence",
    btn_edit_fields: "Edit fields & re-check",
    alerts_title: "Recall alerts",
    alerts_sub: "Generated when a saved Cabinet item matches an official recall.",
    alerts_empty: "No alerts yet. Save a product to My Cabinet and we will watch it.",
    alerts_mark_read: "Mark all read",
    alerts_rescan: "Check now",
    alerts_check: "Check product",
    alerts_open: "Official notice",
    alerts_read: "Read",
    impact_title: "Your impact",
    impact_sub: "Private counts on this device. Nothing is uploaded.",
    impact_reset: "Reset",
    stat_checks: "Checks",
    stat_recalls: "Recalls caught",
    stat_shares: "Family warnings",
    stat_claims: "Messages checked",
    stat_alerts: "Alerts",
    stat_offline: "Offline checks",
    voice_title: "Voice & reading",
    voice_auto: "Auto-read results and helper answers",
    voice_speed: "Speech speed",
    voice_test: "Test voice",
    data_ops_link: "Data & ops console",
    rumor_eyebrow: "Rumor check",
    rumor_title: "Check a forwarded message",
    rumor_sub: "Paste a Viber or WhatsApp warning, or upload a screenshot. We compare it with the synced official recall list and show what can be verified.",
    claim_label: "Forwarded message",
    claim_placeholder: "Paste the forwarded message here…",
    claim_upload: "Upload screenshot",
    claim_submit: "Check message",
    claim_samples: "Try:",
    claim_extracted: "Text checked",
    claim_share: "Copy correction",
    claim_check_product: "Open full check",
    claim_official: "Official notice",
    claim_confidence: "Confidence",
    claim_reading: "Reading message…",
    claim_needs_groq: "Screenshot checks need the server model key.",
    claim_result: "Check result",
    fresh_live: "Official data",
    fresh_demo: "Demo data",
    fresh_offline: "Offline cache",
    nav_sources: "Sources",
    coverage_eyebrow: "Data transparency",
    coverage_title: "Source coverage",
    coverage_sub: "See which agencies are represented, how many records are loaded, and when each source last reported a successful update.",
    coverage_guardrail: "A missing match is not proof that a product is safe. Coverage depends on the sources shown here.",
    coverage_refresh: "Refresh source status",
    report_title: "Report a record issue",
    report_type: "Issue type",
    report_broken: "Broken or incorrect source link",
    report_match: "Product or batch does not match",
    report_missing: "Important details are missing",
    report_other: "Other issue",
    report_details: "What should we review?",
    report_placeholder: "Describe the issue. Please do not include personal or health information.",
    report_privacy: "Your report is sent to the RecallRadar review console. Do not include names, contact details, or personal health information.",
    report_send: "Send report",
    auto_alerts_title: "Automatic Cabinet checks",
    auto_alerts_sub: "Requires live data and at least one successful agency sync. Checks run every 10 minutes while this app is open and online.",
    auto_alerts_enable: "Enable automatic checks",
    auto_alerts_note: "Browser notifications are optional. Each check sends saved product fields to your configured server for matching; the Cabinet list stays on this device.",
    summary_english_fallback: "This official summary has not yet been reviewed in Filipino. The English summary is shown.",
    alerts_nav: "Alerts",
    official_source_unavailable: "Official source link unavailable",
    startup_aria: "App startup",
    startup_loading_title: "Loading RecallRadar",
    startup_loading_sub: "Opening the recall registry.",
    startup_failed_title: "RecallRadar couldn’t start",
    startup_failed_sub: "Reload the page to try again.",
    startup_reload: "Reload RecallRadar",
    apps_back: "App chooser",
    lang_label: "Language",
    switch_theme: "Switch theme",
    main_nav_aria: "Main navigation",
    scan_micro: "Read the label · review the fields · evidence decides.",
    scan_goto_rumor: "See community counterfeit flags →",
    sample_label_btn: "Try a sample label",
    check_help_aria: "Product check help",
    btn_confirm_check: "Confirm and check",
    checking: "Checking…",
    tab_overview: "Overview",
    tab_extracted: "Extracted",
    tab_evidence: "Evidence",
    tab_action: "Action",
    result_tabs_aria: "Result details",
    ai_read_title: "Extracted fields",
    ai_read_sub: "Check these fields against the package. Edit anything that looks wrong, then check again.",
    src_photo: "From photo",
    src_photo_edited: "Photo + your edits",
    src_photo_edits_chip: "Photo + edits",
    src_typed: "Typed input",
    field_product: "Product",
    field_registration: "Registration",
    field_batch: "Batch",
    evidence_title: "What we checked",
    btn_passport: "Create evidence passport",
    creating_passport: "Creating passport…",
    escalation_title: "Next steps",
    escalation_sub: "This local checklist tracks what you did next. It stays on this device and is not sent to an agency.",
    escalation_history: "Escalation history",
    escalation_resolved: "This local escalation is resolved.",
    esc_detected: "Recall detected",
    esc_user_acknowledged: "Acknowledged",
    esc_action_started: "Action started",
    esc_family_notified: "Family notified",
    esc_report_submitted: "Report submitted",
    esc_resolved: "Resolved",
    esc_act_user_acknowledged: "I understand",
    esc_act_action_started: "Start action",
    esc_act_resolved: "Mark resolved",
    step_recorded: "Next step recorded:",
    step_unavailable: "That step is no longer available.",
    verdict_recalled: "Recalled Product",
    verdict_possible: "Possible Match",
    verdict_not_listed: "Not on Synced List",
    checked_product: "Checked Product",
    offline_no_match_summary: "No match found in your offline copy. Re-check online for current records.",
    notice_cached: "Compared with a saved copy of the registry. Re-check online for current records.",
    notice_slate_offline: "A missing match in your offline copy does not guarantee safety.",
    notice_batch_differs: "Your batch differs from the batch in this cached record.",
    notice_enter_batch: "Enter the batch code to compare it with this cached record.",
    limit_red: "This answer reflects the active registry at check time. A different batch, label, or snapshot can change the result.",
    limit_amber: "Possible match only. Verify the batch and the official notice before acting.",
    limit_none: "No verified match found. This does not prove the product is safe. The active registry may be incomplete or outdated.",
    no_notice_matched: "No official notice matched. This does not prove the product is safe.",
    evidence_record: "Evidence record",
    evidence_ids_label: "Evidence IDs:",
    provenance_label: "Provenance:",
    retrieved_label: "retrieved",
    legacy_record: "Legacy record: no per-record provenance block",
    manifest_offline: "Local cached registry (offline; not server-verified)",
    manifest_legacy: "Legacy registry (no active manifest)",
    none_value: "None",
    chip_legacy: "Legacy registry",
    chip_deterministic: "Deterministic check",
    chip_no_match: "No official match",
    evidence_status_aria: "Evidence status",
    claim_evidence_aria: "Claim evidence status",
    source_provenance: "Source provenance",
    country_not_stated: "Country not stated",
    notice_date: "notice date",
    not_stated: "Not stated",
    hazard_label: "Hazard:",
    canonical_source: "Canonical official source",
    matched_below_note: "Matched fields are shown below; they are text comparisons, not proof of safety.",
    report_issue_btn: "Report an issue",
    report_issue: "Report issue",
    check_short: "Check",
    explain_result: "Explain this result",
    explain_title: "Why this answer",
    explain_close_aria: "Close explanation",
    explain_note: "This explanation is grounded in the official record and the checks shown above. It does not change the verdict.",
    explain_source_model: "Model explanation",
    explain_source_rule: "Rule-based explanation",
    explain_failed: "Could not explain this result. Try again.",
    explain_empty: "No explanation was returned.",
    thinking: "Thinking…",
    open_official_notice: "Open official notice",
    matched_fields_label: "Matched fields:",
    reg_short: "registration",
    batch_short: "batch",
    not_listed: "Not listed",
    not_entered: "Not entered",
    table_field: "Field",
    table_your_label: "Your label",
    field_you: "You:",
    field_official: "Official:",
    field_pct_note: "The percentages compare label text. They do not measure the probability of a recall.",
    matched_entered: "Matched with the fields you entered.",
    ts_official: "Official language",
    ts_official_note: "This summary is in the official source language.",
    ts_human_reviewed: "Human-reviewed translation",
    ts_human_reviewed_note: "This translation has a recorded human review.",
    ts_machine_translated: "Machine translation",
    ts_machine_translated_note: "This is a machine translation; a human review is not recorded.",
    ts_fallback: "English fallback",
    ts_fallback_note: "The requested translation is unavailable; English is shown.",
    ts_not_available: "Translation status not recorded",
    ts_not_available_note: "Translation review metadata is not available for this language.",
    helper_log_aria: "Helper conversation",
    chat_aria: "Message the helper",
    helper_retry: "Helper unavailable. Tap to retry.",
    claim_attached: "Attached:",
    claim_need_input: "Paste a message or upload a screenshot first.",
    claim_failed: "Could not check this message. Try again.",
    cv_verified: "Matches official recall",
    cv_partial: "Official recall found — details differ",
    cv_unverified: "No official match found",
    cv_not_claim: "Not a recall claim",
    chip_message_analysis: "Message analysis",
    chip_rule_based: "Rule-based check",
    chip_claim_checked: "Claim checked",
    result_safety_footer: "Safety note: a missing match is not proof of safety. Verify the official notice and follow local health guidance. RecallRadar is a bounded ASEAN pilot, not a national or global registry.",
    cabinet_empty: "No saved items yet. Check a product and tap Save to Cabinet.",
    saved_on_device: "Saved on this device",
    status_recalled: "Recalled",
    status_not_on_list: "Not on list",
    status_saved: "Saved",
    cabinet_saved_pre: "Saved",
    cabinet_saved_post: "to My Cabinet. Watching for new recalls.",
    cabinet_already: "is already in My Cabinet.",
    alert_one: "new recall alert for your Cabinet. Tap the bell to review.",
    alert_many: "new recall alerts for your Cabinet. Tap the bell to review.",
    alert_prefix: "Alert:",
    items_matched: "item(s) matched an active recall.",
    no_active_recalls: "Checked all items. No active recalls found.",
    no_save_first: "Save a product first to check your cabinet.",
    cabinet_watch_first: "Save a product to My Cabinet first, then we can watch it.",
    checked_no_new_alerts: "Checked your Cabinet. No new recall alerts.",
    alerts_new: "new",
    alert_tag_recall: "Recall",
    alert_tag_possible: "Possible match",
    notif_title: "RecallRadar found a possible recall match",
    auto_need_live: "Automatic checks need live data and at least one successful agency sync.",
    auto_running: "Automatic checks run every 10 minutes while this app is open and online.",
    time_unknown: "unknown",
    time_just_now: "just now",
    time_m_ago: "m ago",
    time_h_ago: "h ago",
    time_d_ago: "d ago",
    state_fresh: "fresh",
    state_aging: "aging",
    state_stale: "stale",
    state_demo: "demo",
    state_unavailable: "unavailable",
    state_unknown: "unknown",
    records_word: "records",
    records_loaded: "records loaded",
    file_updated: "file updated",
    updated_word: "updated",
    state_label: "State:",
    last_updated: "Last updated",
    saved_word: "saved",
    freshness_cached_title: "Showing the last cached recall list",
    reconnect_refresh: "Reconnect to refresh.",
    status_synced: "Synced",
    status_failed: "Sync failed",
    status_not_configured: "No feed configured",
    coverage_offline_summary: "Offline: showing cached records. Source update status is unavailable.",
    coverage_offline_none: "Source coverage is unavailable while offline.",
    recall_data_label: "Recall data",
    last_success: "last successful update",
    no_success_sync: "no successful sync recorded",
    agency_source: "Agency source",
    sources_observatory_link: "Open the public source-health observatory",
    refresh_working: "Refreshing source status…",
    refresh_done: "Source status updated.",
    refresh_fail: "Couldn’t refresh source status.",
    search_recalls: "Search recalls",
    agency_label: "Agency",
    all_agencies: "All Agencies",
    conn_unreachable: "Can’t reach the recall registry.",
    conn_offline: "You’re offline.",
    conn_saved_yes: "Product checks use saved recall records.",
    conn_saved_no: "Product checks need a connection. Your Cabinet is still available.",
    no_saved_records: "No saved recall records are available.",
    no_match_recalls: "No matching recalls found.",
    registry_unavailable: "The recall registry is unavailable and there are no saved records to check. Try again when connected.",
    registry_shown: "shown",
    registry_load_more: "Load more recalls",
    registry_saved_subset: "Saved subset — connect for the full registry.",
    add_numbers_optional: "Add numbers (optional)",
    guide_step_photo: "Take a photo",
    guide_step_type: "Type the name",
    guide_step_check: "Press Check",
    checking_records: "Checking recall records…",
    enter_field_first: "Enter a product name, registration ID, or batch number first.",
    report_thanks: "Thanks. Your report was sent for review.",
    report_need_text: "Add a short description of the issue first.",
    report_failed: "Could not send the report.",
    report_sending: "Sending…",
    close_alerts: "Close alerts",
    close_profiles: "Close profiles",
    close_report: "Close report",
    profile_active: "Active",
    profile_use: "Use",
    profile_remove_aria: "Remove profile",
    profile_type_aria: "Profile type",
    caution_child: "You are checking for a child. Children can be more vulnerable — if symptoms appear, contact a pediatrician.",
    caution_pregnant: "You are checking for someone pregnant or breastfeeding. Contact an obstetrician or clinic before using another product.",
    caution_elderly: "You are checking for an older adult. Heart, kidney, and blood-pressure conditions need extra care — seek medical advice promptly.",
    tts_unsupported: "Audio readout is not supported in this browser.",
    voice_unsupported: "Voice input requires Chrome, Edge, or Safari on HTTPS/localhost.",
    voice_listening: "Listening…",
    voice_listening_toast: "Listening… release to stop.",
    mic_blocked: "Microphone blocked. Allow mic permission in your browser bar.",
    mic_unclear: "Could not hear clearly",
    mic_retry: "Try again or tap a button.",
    mic_start_failed: "Could not start microphone. Check browser permissions.",
    voice_test_text: "RecallRadar can read recall results aloud. This is the current voice speed.",
    auto_read_on: "Auto-read is on.",
    auto_read_off: "Auto-read is off.",
    screenshot_read_failed: "Could not read that screenshot.",
    family_copied: "Family warning copied. Paste into Viber, WhatsApp, or Messenger.",
    family_copy_failed: "Could not copy automatically. Open the official notice to share it.",
    photo_preparing: "Preparing the photo…",
    label_reading: "Reading the label…",
    photo_read_failed: "Could not read photo.",
    photo_read_retry: "Could not read the photo. Try another photo or enter the label below.",
    sample_generating: "Generating a sample label from the active registry…",
    sample_no_record: "No registry record is available for the sample yet.",
    sample_reading: "Reading the sample label…",
    sample_read_fail: "Could not read the sample label.",
    sample_read_check: "Sample read. Checking it against the registry…",
    sample_read_manual: "Sample read. Check the fields, then run the check.",
    demo_loaded: "Demo product loaded. Checking…",
    no_demo_record: "No demo record is available yet. Enter a product to check.",
    passport_need_check: "Run a product check first.",
    passport_failed: "Could not create the passport.",
    passport_failed_retry: "Could not create the passport. Try again when connected.",
    passport_created_a: "Evidence passport",
    passport_created_b: "created.",
    steps_title: "3 steps",
    steps_pick: "Pick",
    steps_scan: "Scan",
    steps_see: "See result",
    scan_mode_scan: "Scan",
    scan_mode_type: "Type",
    scan_mode_aria: "Scan or type",
    radar_checking: "Checking…",
    recent_title: "Recent recalls",
    recent_sub: "Tap one to check it against the official list.",
    how_title: "How it works",
    scan_guide: "Point your camera at the label.",
    settings_title: "Settings",
    result_details: "Details",
    verdict_next_red: "Warn your family now.",
    verdict_next_amber: "Check the details before you use it.",
    verdict_next_green: "Save it to watch for new recalls.",
    nav_community: "Community",
    community_title: "Community counterfeit signals",
    community_sub: "Scans and flags shared by other people. Unverified — this is not an official recall.",
    community_unverified: "Community signal, not official evidence. Verify on the official list before acting.",
    community_share_title: "Share your scan",
    community_use_scan: "Use my last scan",
    community_reason_label: "Why are you flagging it?",
    flag_counterfeit: "Suspected counterfeit",
    flag_packaging: "Packaging looks different",
    flag_batch: "Batch not on official list",
    flag_seller: "Seller said it was recalled",
    community_submit: "Share flag",
    community_feed_title: "Flags from the community",
    community_empty: "No community flags yet. Share a scan to start.",
    community_official_on: "On the official recall list",
    community_official_off: "Not on the official list",
    community_vote_counterfeit: "Counterfeit",
    community_vote_saw: "Saw the same",
    community_vote_genuine: "Looks genuine",
    votes_word: "votes",
    community_your_vote: "Your vote:",
    community_shared_ok: "Flag shared. Thank you — it now appears in the community list.",
    community_shared_fail: "Could not share this flag. Try again when connected.",
    community_vote_ok: "Vote recorded.",
    community_vote_fail: "Could not record your vote.",
    community_need_product: "Add the product name or registration number first.",
    community_load_fail: "Could not load community flags.",
    outcome_share_btn: "Share outcome (anonymous)",
  },
  my: {
    nav_rumor: "သတင်းစစ်",
    hero_rumor: "သို့မဟုတ် ပို့ထားသော သတင်းစစ်ရန်",
    profile_checking_for: "စစ်ဆေးနေသည်",
    profile_manage: "စီမံရန်",
    profiles_title: "အိမ်သူအိမ်သားစာရင်း",
    profiles_sub: "မည်သူအတွက် စစ်ဆေးမည်ကို ရွေးပါ။ ကလေး၊ ကိုယ်ဝန်ဆောင်နှင့် သက်ကြီးရွယ်အိုများအတွက် အပိုအကြံပြုချက် ပေးပါမည်။",
    profile_add: "ထည့်ရန်",
    profile_general: "ယေဘုယျ",
    profile_child: "ကလေး",
    profile_pregnant: "ကိုယ်ဝန်ဆောင်/နို့တိုက်",
    profile_elderly: "သက်ကြီးရွယ်အို",
    details_fields: "အသုံးပြုခဲ့သောအချက်များ",
    btn_edit_fields: "အချက်များပြင်၍ ပြန်စစ်ရန်",
    alerts_title: "သတိပေးချက်များ",
    alerts_sub: "သိမ်းထားသောထုတ်ကုန်တစ်ခုနှင့် တရားဝင်သတိပေးချက် ကိုက်ညီပါက ဖန်တီးပါမည်။",
    alerts_empty: "သတိပေးချက် မရှိသေးပါ။ ထုတ်ကုန်တစ်ခုကို သိမ်းထားပါ။",
    alerts_mark_read: "အားလုံးဖတ်ပြီးအမှတ်သားရန်",
    alerts_rescan: "ယခုစစ်ရန်",
    alerts_check: "ထုတ်ကုန်စစ်ရန်",
    alerts_open: "တရားဝင်ကြေညာချက်",
    alerts_read: "ဖတ်ရန်",
    impact_title: "သင့်သက်ရောက်မှု",
    impact_sub: "ဤစက်ပစ္စည်းပေါ်တွင်သာ သိမ်းထားသည်။ ဘာမှ မပို့ပါ။",
    impact_reset: "ပြန်လည်သတ်မှတ်ရန်",
    stat_checks: "စစ်ဆေးမှုများ",
    stat_recalls: "တွေ့ရှိသော ပြန်လည်သိမ်းဆည်းမှုများ",
    stat_shares: "မိသားစုသတိပေးချက်များ",
    stat_claims: "စစ်ဆေးသော သတင်းများ",
    stat_alerts: "သတိပေးချက်များ",
    stat_offline: "အော့ဖ်လိုင်းစစ်ဆေးမှုများ",
    voice_title: "အသံနှင့်ဖတ်ရှုခြင်း",
    voice_auto: "ရလဒ်များကို အလိုအလျောက်ဖတ်ရန်",
    voice_speed: "ဖတ်မည့်အမြန်နှုန်း",
    voice_test: "အသံစမ်းရန်",
    data_ops_link: "ဒေတာနှင့် လုပ်ငန်းစီမံခန့်ခွဲမှု",
    rumor_eyebrow: "သတင်းစစ်ဆေးခြင်း",
    rumor_title: "ပို့ထားသော သတင်းစစ်ရန်",
    rumor_sub: "Viber သို့မဟုတ် WhatsApp သတိပေးချက်ကို ကူးထည့်ပါ သို့မဟုတ် ဓာတ်ပုံတင်ပါ။ တရားဝင်စာရင်းနှင့် နှိုင်းယှဉ်ပြပါမည်။",
    claim_label: "ပို့ထားသော သတင်း",
    claim_placeholder: "ပို့ထားသော သတင်းကို ဤနေရာတွင် ကူးထည့်ပါ…",
    claim_upload: "ဓာတ်ပုံတင်ရန်",
    claim_submit: "သတင်းစစ်ရန်",
    claim_samples: "စမ်းကြည့်ရန်:",
    claim_extracted: "စစ်ဆေးခဲ့သော စာသား",
    claim_share: "ပြင်ဆင်ချက်ကူးရန်",
    claim_check_product: "အပြည့်အစုံစစ်ရန်",
    claim_official: "တရားဝင်ကြေညာချက်",
    claim_confidence: "ယုံကြည်နိုင်မှု",
    claim_reading: "သတင်းဖတ်နေသည်…",
    fresh_live: "တရားဝင်ဒေတာ",
    fresh_demo: "သရုပ်ပြဒေတာ",
    fresh_offline: "အော့ဖ်လိုင်းသိမ်းထားမှု",
  },
  ms: {
    nav_rumor: "Khabar",
    hero_rumor: "atau semak mesej yang dimajukan",
    profile_checking_for: "Menyemak untuk",
    profile_manage: "Urus",
    profiles_title: "Profil isi rumah",
    profiles_sub: "Pilih untuk siapa anda menyemak. Triage menambah panduan untuk kanak-kanak, kehamilan, dan warga emas.",
    profile_add: "Tambah profil",
    profile_general: "Umum",
    profile_child: "Kanak-kanak",
    profile_pregnant: "Hamil / menyusu",
    profile_elderly: "Warga emas",
    details_fields: "Medan digunakan & keyakinan padanan",
    btn_edit_fields: "Sunting medan & semak semula",
    alerts_title: "Amaran rekod",
    alerts_sub: "Dijana apabila item Kabinet yang disimpan sepadan dengan rekod rasmi.",
    alerts_empty: "Belum ada amaran. Simpan produk ke Kabinet untuk dipantau.",
    alerts_mark_read: "Tanda semua dibaca",
    alerts_rescan: "Semak sekarang",
    alerts_check: "Semak produk",
    alerts_open: "Notis rasmi",
    alerts_read: "Baca",
    impact_title: "Impak anda",
    impact_sub: "Kiraan peribadi pada peranti ini. Tiada data dimuat naik.",
    impact_reset: "Set semula",
    stat_checks: "Semakan",
    stat_recalls: "Rekod dikesan",
    stat_shares: "Amaran keluarga",
    stat_claims: "Mesej disemak",
    stat_alerts: "Amaran",
    stat_offline: "Semakan luar talian",
    voice_title: "Suara & bacaan",
    voice_auto: "Baca keputusan secara automatik",
    voice_speed: "Kelajuan suara",
    voice_test: "Uji suara",
    data_ops_link: "Konsol data & operasi",
    rumor_eyebrow: "Semak khabar",
    rumor_title: "Semak mesej yang dimajukan",
    rumor_sub: "Tampal amaran Viber/WhatsApp atau muat naik tangkapan skrin. Kami bandingkan dengan senarai rasmi.",
    claim_label: "Mesej dimajukan",
    claim_placeholder: "Tampal mesej di sini…",
    claim_upload: "Muat naik tangkapan skrin",
    claim_submit: "Semak mesej",
    claim_samples: "Cuba:",
    claim_extracted: "Teks disemak",
    claim_share: "Salin pembetulan",
    claim_check_product: "Semakan penuh",
    claim_official: "Notis rasmi",
    claim_confidence: "Keyakinan",
    claim_reading: "Membaca mesej…",
    fresh_live: "Data rasmi",
    fresh_demo: "Data demo",
    fresh_offline: "Cache luar talian",
  },
  th: {
    nav_rumor: "ตรวจข่าว",
    hero_rumor: "หรือตรวจข้อความที่ส่งต่อ",
    profile_checking_for: "กำลังตรวจให้",
    profile_manage: "จัดการ",
    profiles_title: "โปรไฟล์ในบ้าน",
    profiles_sub: "เลือกว่ากำลังตรวจให้ใคร ระบบจะเพิ่มคำแนะนำสำหรับเด็ก ตั้งครรภ์ และผู้สูงอายุ",
    profile_add: "เพิ่มโปรไฟล์",
    profile_general: "ทั่วไป",
    profile_child: "เด็ก",
    profile_pregnant: "ตั้งครรภ์ / ให้นมบุตร",
    profile_elderly: "ผู้สูงอายุ",
    details_fields: "ฟิลด์ที่ใช้และความมั่นใจ",
    btn_edit_fields: "แก้ไขฟิลด์และตรวจใหม่",
    alerts_title: "การแจ้งเตือน",
    alerts_sub: "สร้างเมื่อสินค้าในตู้ยาตรงกับประกาศเรียกคืนทางการ",
    alerts_empty: "ยังไม่มีการแจ้งเตือน บันทึกสินค้าไว้เพื่อเฝ้าระวัง",
    alerts_mark_read: "ทำเครื่องหมายว่าอ่านแล้ว",
    alerts_rescan: "ตรวจตอนนี้",
    alerts_check: "ตรวจสินค้า",
    alerts_open: "ประกาศทางการ",
    alerts_read: "อ่าน",
    impact_title: "ผลลัพธ์ของคุณ",
    impact_sub: "นับเฉพาะเครื่องนี้ ไม่มีการอัปโหลด",
    impact_reset: "รีเซ็ต",
    stat_checks: "การตรวจ",
    stat_recalls: "พบการเรียกคืน",
    stat_shares: "แจ้งเตือนครอบครัว",
    stat_claims: "ข้อความที่ตรวจ",
    stat_alerts: "การแจ้งเตือน",
    stat_offline: "ตรวจแบบออฟไลน์",
    voice_title: "เสียงและการอ่าน",
    voice_auto: "อ่านผลลัพธ์อัตโนมัติ",
    voice_speed: "ความเร็วเสียง",
    voice_test: "ทดสอบเสียง",
    data_ops_link: "คอนโซลข้อมูลและการดำเนินงาน",
    rumor_eyebrow: "ตรวจข่าว",
    rumor_title: "ตรวจข้อความที่ส่งต่อ",
    rumor_sub: "วางข้อความจาก Viber/WhatsApp หรืออัปโหลดภาพหน้าจอ แล้วเทียบกับรายการทางการ",
    claim_label: "ข้อความที่ส่งต่อ",
    claim_placeholder: "วางข้อความที่นี่…",
    claim_upload: "อัปโหลดภาพหน้าจอ",
    claim_submit: "ตรวจข้อความ",
    claim_samples: "ลอง:",
    claim_extracted: "ข้อความที่ตรวจ",
    claim_share: "คัดลอกคำแก้ไข",
    claim_check_product: "ตรวจแบบเต็ม",
    claim_official: "ประกาศทางการ",
    claim_confidence: "ความมั่นใจ",
    claim_reading: "กำลังอ่านข้อความ…",
    fresh_live: "ข้อมูลทางการ",
    fresh_demo: "ข้อมูลตัวอย่าง",
    fresh_offline: "แคชออฟไลน์",
  },
  fil: {
    nav_rumor: "Suriin ang balita",
    hero_rumor: "o suriin ang ipinasa na mensahe",
    profile_checking_for: "Sinusuri para kay",
    profile_manage: "Pamahalaan",
    profiles_title: "Mga profile ng sambahayan",
    profiles_sub: "Piliin kung para kanino ang pagsusuri. Nagdaragdag ng gabay para sa bata, buntis, at nakatatanda.",
    profile_add: "Magdagdag ng profile",
    profile_name_ph: "Pangalan (opsyonal)",
    profile_general: "Pangkalahatan",
    profile_child: "Bata",
    profile_pregnant: "Buntis / nagpapasuso",
    profile_elderly: "Nakatatanda",
    details_fields: "Mga field at kumpiyansa ng pagtutugma",
    btn_edit_fields: "I-edit at suriin muli",
    alerts_title: "Mga alerto sa recall",
    alerts_sub: "Lumalabas kapag tumugma ang naka-save na produkto sa opisyal na recall.",
    alerts_empty: "Wala pang alerto. Mag-save ng produkto sa listahan para mabantayan.",
    alerts_mark_read: "Markahang nabasa lahat",
    alerts_rescan: "Suriin ngayon",
    alerts_check: "Suriin ang produkto",
    alerts_open: "Opisyal na abiso",
    alerts_read: "Nabasa",
    impact_title: "Iyong ambag",
    impact_sub: "Pribadong bilang sa device na ito. Walang ina-upload.",
    impact_reset: "I-reset",
    stat_checks: "Mga pagsusuri",
    stat_recalls: "Mga recall na nakita",
    stat_shares: "Mga babala sa pamilya",
    stat_claims: "Mga mensaheng sinuri",
    stat_alerts: "Mga alerto",
    stat_offline: "Mga offline na pagsusuri",
    voice_title: "Boses at pagbasa",
    voice_auto: "Basahin nang awtomatiko ang resulta at sagot",
    voice_speed: "Bilis ng pagbasa",
    voice_test: "Subukan ang boses",
    data_ops_link: "Data at operations console",
    rumor_eyebrow: "Pagsusuri ng mensahe",
    rumor_title: "Suriin ang ipinasa na mensahe",
    rumor_sub: "I-paste ang babala mula sa Viber o WhatsApp, o mag-upload ng screenshot. Ihahambing ito sa naka-sync na opisyal na listahan.",
    claim_label: "Ipinasa na mensahe",
    claim_placeholder: "I-paste rito ang mensahe…",
    claim_upload: "Mag-upload ng screenshot",
    claim_submit: "Suriin ang mensahe",
    claim_samples: "Subukan:",
    claim_extracted: "Sinuring teksto",
    claim_share: "Kopyahin ang pagwawasto",
    claim_check_product: "Buksan ang buong pagsusuri",
    claim_official: "Opisyal na abiso",
    claim_confidence: "Kumpiyansa",
    claim_reading: "Binabasa ang mensahe…",
    claim_needs_groq: "Kailangan ng model key ng server para suriin ang screenshot.",
    claim_result: "Resulta ng pagsusuri",
    fresh_live: "Opisyal na data",
    fresh_demo: "Demo data",
    fresh_offline: "Offline na kopya",
    coverage_eyebrow: "Transparency ng data",
    coverage_title: "Coverage ng sources",
    coverage_sub: "Tingnan ang mga ahensyang kasama, bilang ng mga record, at huling matagumpay na update ng bawat source.",
    coverage_guardrail: "Ang kawalan ng tugma ay hindi patunay na ligtas ang produkto. Nakadepende ang coverage sa mga source na nakalista rito.",
    coverage_refresh: "I-refresh ang status ng source",
    report_title: "Iulat ang problema sa record",
    report_type: "Uri ng problema",
    report_broken: "Sirâ o maling link ng source",
    report_match: "Hindi tugma ang produkto o batch",
    report_missing: "May mahalagang detalyeng kulang",
    report_other: "Iba pang problema",
    report_details: "Ano ang dapat suriin?",
    report_placeholder: "Ilarawan ang problema. Huwag magsama ng personal o impormasyong pangkalusugan.",
    report_privacy: "Ipapadala ang ulat sa review console ng RecallRadar. Huwag magsama ng pangalan, contact, o personal na impormasyong pangkalusugan.",
    report_send: "Ipadala ang ulat",
    auto_alerts_title: "Awtomatikong pagsusuri ng Cabinet",
    auto_alerts_sub: "Kailangan ng live data at kahit isang matagumpay na agency sync. Sinusuri tuwing 10 minuto habang bukas at online ang app.",
    auto_alerts_enable: "I-on ang awtomatikong pagsusuri",
    auto_alerts_note: "Opsyonal ang browser notification. Ipinapadala ang detalye ng produkto sa napiling server para maitugma; nananatili sa device ang listahan ng Cabinet.",
    summary_english_fallback: "Wala pang nasuring salin sa Filipino para sa opisyal na buod na ito. Ipinapakita ang English na buod.",
  },
};

const CHECK_SCREEN_STRINGS = {
  en: { label_details: "Label details", check_details: "Check these details against your package.", name_ph: "Name on the package", reg_ph: "Registration code", batch_ph: "Batch or lot code", missing_photo: "Not read from photo", field_help: "Registration ID is the product number on the package. Batch or lot number identifies one production group. You can check with only the product name.", batch_help_title: "Finding the batch number", batch_help: "Look for “LOT” or “Batch” near the expiry date, on the bottom of the package, or along a seam.", coverage_heading: "Coverage", coverage_help: "Check which agencies have synced and when their records were last updated.", next_step: "What to do next", open_notice: "View official notice", trusted_help: "Trusted help if you are unsure", trusted_help_body: "This app does not diagnose or certify safety. If someone is unwell or you need health advice, use local emergency or health services. For a record question, use the regulator source or report an issue for review.", why_ai: "Why AI is used", why_ai_body: "AI can help read a label or route a question. It does not decide whether a product is safe. The match below is calculated from the synced official records.", judge_demo: "Try a seeded demo", demo_description: "Loads a known demo record so the full evidence-to-action path can be shown offline.", back: "Back", dark: "Dark", light: "Light", larger_text: "Larger text", switch_dark: "Switch to dark theme", switch_light: "Switch to light theme", checking_data: "Checking data…", queue_reports: "Reports", queue_pending: "pending", queue_sent: "sent", queue_failed: "failed", queue_aria: "Anonymous outcome reports", freshness_title: "Data freshness", coverage_title: "Source coverage" },
  my: { label_details: "တံဆိပ်အသေးစိတ်", check_details: "ဤအချက်များကို သင့်ထုတ်ကုန်ထုပ်ပိုးမှုနှင့် နှိုင်းယှဉ်ပါ။", name_ph: "ထုပ်ပိုးမှုရှိ အမည်", reg_ph: "မှတ်ပုံတင်ကုဒ်", batch_ph: "Batch သို့မဟုတ် lot ကုဒ်", missing_photo: "ဓာတ်ပုံမှ မဖတ်နိုင်ပါ", field_help: "မှတ်ပုံတင်အမှတ်သည် ထုပ်ပိုးမှုရှိ ထုတ်ကုန်နံပါတ် ဖြစ်သည်။ Batch သို့မဟုတ် lot နံပါတ်သည် ထုတ်လုပ်မှုအုပ်စုတစ်ခုကို ဖော်ပြသည်။ ထုတ်ကုန်အမည်တစ်ခုတည်းဖြင့်လည်း စစ်ဆေးနိုင်သည်။", batch_help_title: "Batch နံပါတ်ကို ရှာရန်", batch_help: "သက်တမ်းကုန်ဆုံးရက်အနီး၊ ထုပ်ပိုးမှုအောက်ခြေ သို့မဟုတ် ချုပ်ရိုးအနီးရှိ “LOT” သို့မဟုတ် “Batch” ကို ရှာပါ။", coverage_heading: "လွှမ်းခြုံမှု", coverage_help: "မည်သည့်အာဏာပိုင်အဖွဲ့များက ဒေတာတင်ပြီး မည်သည့်အချိန်တွင် နောက်ဆုံးပြင်ဆင်ခဲ့သည်ကို ကြည့်ပါ။", next_step: "နောက်တစ်ဆင့် ဘာလုပ်မလဲ", open_notice: "တရားဝင်အသိပေးချက်ကို ကြည့်ရန်", trusted_help: "မသေချာပါက ယုံကြည်ရသောအကူအညီ", trusted_help_body: "ဤအက်ပ်သည် ရောဂါရှာဖွေခြင်း သို့မဟုတ် ဘေးကင်းကြောင်း အတည်ပြုခြင်း မပြုပါ။ မကျန်းမာဖြစ်ပါက သို့မဟုတ် ကျန်းမာရေးအကြံဉာဏ်လိုပါက ဒေသခံအရေးပေါ် သို့မဟုတ် ကျန်းမာရေးဝန်ဆောင်မှုကို အသုံးပြုပါ။ မှတ်တမ်းမေးခွန်းအတွက် အာဏာပိုင်ရင်းမြစ်ကို အသုံးပြုပါ သို့မဟုတ် ပြန်လည်စစ်ဆေးရန် ပြဿနာတင်ပြပါ။", why_ai: "AI ကို ဘာကြောင့်သုံးသလဲ", why_ai_body: "AI သည် တံဆိပ်ဖတ်ရန် သို့မဟုတ် မေးခွန်းလမ်းညွှန်ရန် ကူညီနိုင်သည်။ ထုတ်ကုန်ဘေးကင်းမှုကို AI က မဆုံးဖြတ်ပါ။ အောက်ပါကိုက်ညီမှုသည် တရားဝင်မှတ်တမ်းများမှ တွက်ချက်ထားသည်။", judge_demo: "နမူနာစစ်ဆေးမှု စမ်းရန်", demo_description: "အော့ဖ်လိုင်းဖြင့် သက်သေမှ လုပ်ဆောင်ချက်အထိ လမ်းကြောင်းပြရန် သိထားသောနမူနာမှတ်တမ်းကို တင်ပါ။", back: "နောက်သို့", dark: "အမှောင်", light: "အလင်း", larger_text: "စာလုံးကြီး", switch_dark: "အမှောင်အပြင်အဆင်သို့ ပြောင်းရန်", switch_light: "အလင်းအပြင်အဆင်သို့ ပြောင်းရန်", checking_data: "ဒေတာ စစ်ဆေးနေသည်…", queue_reports: "အစီရင်ခံစာများ", queue_pending: "စောင့်ဆိုင်း", queue_sent: "ပို့ပြီး", queue_failed: "မအောင်မြင်", queue_aria: "အမည်မဖော် အစီရင်ခံစာများ", freshness_title: "ဒေတာ လတ်ဆတ်မှု", coverage_title: "ရင်းမြစ်လွှမ်းခြုံမှု" },
  ms: { label_details: "Butiran label", check_details: "Bandingkan butiran ini dengan bungkusan anda.", name_ph: "Nama pada bungkusan", reg_ph: "Kod pendaftaran", batch_ph: "Kod kelompok atau lot", missing_photo: "Tidak dibaca daripada foto", field_help: "Nombor pendaftaran ialah nombor produk pada bungkusan. Nombor kelompok atau lot mengenal pasti satu kumpulan pengeluaran. Anda boleh menyemak dengan nama produk sahaja.", batch_help_title: "Mencari nombor kelompok", batch_help: "Cari “LOT” atau “Batch” berhampiran tarikh luput, di bahagian bawah bungkusan atau sepanjang jahitan.", coverage_heading: "Liputan", coverage_help: "Lihat agensi yang telah disegerakkan dan masa rekod mereka dikemas kini.", back: "Kembali", dark: "Gelap", light: "Cerah", larger_text: "Teks lebih besar", switch_dark: "Tukar ke tema gelap", switch_light: "Tukar ke tema cerah", checking_data: "Menyemak data…", queue_reports: "Laporan", queue_pending: "menunggu", queue_sent: "dihantar", queue_failed: "gagal", queue_aria: "Laporan hasil tanpa nama", freshness_title: "Kesegaran data", coverage_title: "Liputan sumber" },
  th: { label_details: "รายละเอียดฉลาก", check_details: "ตรวจสอบรายละเอียดเหล่านี้กับบรรจุภัณฑ์ของคุณ", name_ph: "ชื่อบนบรรจุภัณฑ์", reg_ph: "รหัสทะเบียน", batch_ph: "รหัสล็อตหรือแบตช์", missing_photo: "อ่านจากภาพไม่ได้", field_help: "เลขทะเบียนคือหมายเลขสินค้าบนบรรจุภัณฑ์ หมายเลขล็อตระบุกลุ่มการผลิตหนึ่งกลุ่ม คุณสามารถตรวจสอบด้วยชื่อสินค้าเท่านั้น", batch_help_title: "ค้นหาหมายเลขล็อต", batch_help: "มองหา “LOT” หรือ “Batch” ใกล้วันหมดอายุ ด้านล่างบรรจุภัณฑ์ หรือตามรอยตะเข็บ", coverage_heading: "ความครอบคลุม", coverage_help: "ดูว่าหน่วยงานใดซิงค์แล้วและอัปเดตข้อมูลล่าสุดเมื่อใด", back: "ย้อนกลับ", dark: "มืด", light: "สว่าง", larger_text: "ตัวอักษรใหญ่ขึ้น", switch_dark: "เปลี่ยนเป็นธีมมืด", switch_light: "เปลี่ยนเป็นธีมสว่าง", checking_data: "กำลังตรวจสอบข้อมูล…", queue_reports: "รายงาน", queue_pending: "รอดำเนินการ", queue_sent: "ส่งแล้ว", queue_failed: "ล้มเหลว", queue_aria: "รายงานผลลัพธ์แบบไม่ระบุตัวตน", freshness_title: "ความใหม่ของข้อมูล", coverage_title: "ความครอบคลุมของแหล่งข้อมูล" },
  fil: { label_details: "Detalye ng label", check_details: "Ihambing ang mga detalyeng ito sa iyong pakete.", name_ph: "Pangalan sa pakete", reg_ph: "Code ng rehistro", batch_ph: "Code ng batch o lot", missing_photo: "Hindi nabasa sa larawan", field_help: "Ang registration ID ay numero ng produkto sa pakete. Tinutukoy ng batch o lot number ang isang grupo ng produksyon. Maaari kang magsuri gamit ang pangalan ng produkto lamang.", batch_help_title: "Paghahanap ng batch number", batch_help: "Hanapin ang “LOT” o “Batch” malapit sa expiry date, sa ilalim ng pakete, o sa tahi.", coverage_heading: "Saklaw", coverage_help: "Tingnan kung aling mga ahensya ang naka-sync at kailan huling na-update ang kanilang mga tala.", back: "Bumalik", dark: "Madilim", light: "Maliwanag", larger_text: "Mas malaking teksto", switch_dark: "Lumipat sa dark theme", switch_light: "Lumipat sa light theme", checking_data: "Sinusuri ang data…", queue_reports: "Mga ulat", queue_pending: "nakabinbin", queue_sent: "naipadala", queue_failed: "nabigo", queue_aria: "Mga anonymous na ulat ng resulta", freshness_title: "Pagiging bago ng data", coverage_title: "Saklaw ng mga source" },
};
for (const [code, dict] of Object.entries(CHECK_SCREEN_STRINGS)) Object.assign(UI_STRINGS[code], dict);

Object.assign(UI_STRINGS.ms, {
  next_step: "Apa yang perlu dilakukan seterusnya", open_notice: "Lihat notis rasmi", trusted_help: "Bantuan dipercayai jika anda tidak pasti", trusted_help_body: "Aplikasi ini tidak membuat diagnosis atau mengesahkan keselamatan. Jika seseorang tidak sihat atau memerlukan nasihat kesihatan, gunakan perkhidmatan kecemasan atau kesihatan tempatan. Untuk soalan rekod, gunakan sumber pengawal selia atau laporkan masalah untuk semakan.", why_ai: "Mengapa AI digunakan", why_ai_body: "AI boleh membantu membaca label atau mengarahkan soalan. AI tidak menentukan sama ada produk selamat. Padanan di bawah dikira daripada rekod rasmi yang disegerakkan.", judge_demo: "Cuba demo berasaskan rekod", demo_description: "Muatkan rekod demo yang diketahui supaya aliran bukti hingga tindakan boleh ditunjukkan tanpa talian."
});
Object.assign(UI_STRINGS.th, {
  next_step: "สิ่งที่ควรทำต่อไป", open_notice: "ดูประกาศทางการ", trusted_help: "ความช่วยเหลือที่เชื่อถือได้เมื่อไม่แน่ใจ", trusted_help_body: "แอปนี้ไม่วินิจฉัยโรคหรือรับรองความปลอดภัย หากมีอาการป่วยหรือต้องการคำแนะนำด้านสุขภาพ ให้ใช้บริการฉุกเฉินหรือบริการสุขภาพในพื้นที่ สำหรับคำถามเกี่ยวกับข้อมูล ให้ใช้แหล่งข้อมูลของหน่วยงานกำกับดูแลหรือรายงานปัญหาเพื่อตรวจสอบ", why_ai: "เหตุผลที่ใช้ AI", why_ai_body: "AI ช่วยอ่านฉลากหรือจัดเส้นทางคำถามได้ แต่ไม่ได้ตัดสินว่าสินค้าปลอดภัยหรือไม่ ผลการจับคู่ด้านล่างคำนวณจากระเบียนทางการที่ซิงค์แล้ว", judge_demo: "ลองเดโมจากระเบียนตัวอย่าง", demo_description: "โหลดระเบียนตัวอย่างที่รู้จักเพื่อสาธิตเส้นทางจากหลักฐานไปสู่การดำเนินการแบบออฟไลน์"
});
Object.assign(UI_STRINGS.fil, {
  next_step: "Ano ang susunod na gagawin", open_notice: "Tingnan ang opisyal na abiso", trusted_help: "Mapagkakatiwalaang tulong kung hindi sigurado", trusted_help_body: "Hindi nagdi-diagnose o nagpapatunay ng kaligtasan ang app na ito. Kung may masamang pakiramdam o kailangan ng payong pangkalusugan, gamitin ang lokal na emergency o health service. Para sa tanong tungkol sa record, gamitin ang source ng regulator o mag-ulat ng problema para sa review.", why_ai: "Bakit gumagamit ng AI", why_ai_body: "Makakatulong ang AI sa pagbasa ng label o pag-route ng tanong. Hindi nito pinagpapasyahan kung ligtas ang produkto. Ang match sa ibaba ay kinuwenta mula sa naka-sync na opisyal na record.", judge_demo: "Subukan ang seeded demo", demo_description: "Mag-load ng kilalang demo record para maipakita offline ang buong daloy mula ebidensya hanggang aksyon."
});

for (const [code, dict] of Object.entries(EXTRA_STRINGS)) {
  if (UI_STRINGS[code]) Object.assign(UI_STRINGS[code], dict);
}

Object.assign(UI_STRINGS.en, {
  alerts_nav: "Alerts",
  official_source_unavailable: "Official source link unavailable",
  family_share_title: "Official recall warning",
  demo_saved_unavailable: "No saved official demo record is available yet. Reconnect once, then try again.",
  passport_authority: "Authority",
  passport_snapshot: "Snapshot",
  passport_matched_fields: "Matched fields",
  passport_hash_calculating: "Calculating locally…",
  passport_signature_not_attached: "Not attached — no browser key configured",
  passport_hash_unavailable: "Unavailable in this browser",
  passport_crypto_unavailable: "Web Crypto is unavailable",
  passport_export_blocked: "Export blocked: the official HTTPS source URL is unavailable.",
  passport_exported: "Exported locally. No patient or clinical-history fields were included.",
  parser_label: "Parser",
  image_choose: "Choose an image file.",
  image_process_failed: "Could not process this image.",
  image_read_failed: "Could not read image file.",
  sample_create_failed: "Could not create the sample label.",
  sample_label_heading: "SAMPLE LABEL",
  sample_registration_no: "Registration No:",
  sample_batch_no: "Batch No:",
  sample_footer: "Illustrative sample generated from the active registry",
  clear_cache_confirm: "Delete this browser's cached recall list, service-worker API copies, Cabinet items, alerts, profiles, and private counters? Submitted reports will not be deleted.",
  local_data_deleted: "Local data deleted. The offline copy will rebuild after the next refresh.",
  local_data_delete_failed: "Could not delete all local data. Try again after freeing browser storage.",
  save_need_product: "Check or enter a product first to save it.",
  status_check: "Check",
  batch_word: "Batch",
  claim_safety_footer: "Safety note: a missing match is not proof of safety. Verify the official notice and follow local health guidance. RecallRadar is a bounded ASEAN pilot, not a national or global registry.",
  official_recall_alert: "Official Recall Alert",
  alert_share_title: "Recall Alert:",
  passport_unavailable: "Unavailable",
  passport_limit_1: "This local packet is not a diagnosis, treatment instruction, or safety certification.",
  passport_limit_2: "A copied local packet is non-revocable after export.",
  passport_safety_notice: "Verify the official source and follow local clinical escalation procedures.",
  registry_invalid: "Invalid registry response",
  helper_empty_reply: "Helper returned an empty reply",
  match_failed: "Match failed",
  claim_failed_retry: "Could not check this message. Try again.",
  impact_reset_done: "Impact counters reset on this device.",
});
Object.assign(UI_STRINGS.fil, { alerts_nav: "Mga alerto", official_source_unavailable: "Hindi available ang link ng opisyal na source" });
Object.assign(UI_STRINGS.my, {
  profile_name_ph: "အမည် (ရွေးချယ်နိုင်သည်)",
  claim_needs_groq: "ဓာတ်ပုံစစ်ဆေးရန် ဆာဗာ မော်ဒယ် သော့ လိုအပ်သည်။",
  claim_result: "စစ်ဆေးမှု ရလဒ်",
  nav_sources: "ရင်းမြစ်များ",
  coverage_eyebrow: "ဒေတာ ပွင့်လင်းမြင်သာမှု",
  coverage_sub: "မည်သည့် အာဏာပိုင်အဖွဲ့များ ပါဝင်သည်၊ မှတ်တမ်း မည်မျှ တင်ထားသည်၊ ရင်းမြစ်တစ်ခုစီ နောက်ဆုံး အောင်မြင်စွာ မွမ်းမံခဲ့သည့်အချိန်ကို ကြည့်ပါ။",
  coverage_guardrail: "ကိုက်ညီမှု မရှိခြင်းသည် ထုတ်ကုန် ဘေးကင်းသည့် သက်သေ မဟုတ်ပါ။ လွှမ်းခြုံမှုသည် ဤနေရာတွင် ပြထားသော ရင်းမြစ်များအပေါ် မူတည်သည်။",
  coverage_refresh: "ရင်းမြစ် အခြေအနေ ပြန်လည်စစ်ဆေးရန်",
  report_title: "မှတ်တမ်း ပြဿနာ အစီရင်ခံရန်",
  report_type: "ပြဿနာ အမျိုးအစား",
  report_broken: "ကျိုးနေသော သို့မဟုတ် မှားယွင်းသော ရင်းမြစ် လင့်ခ်",
  report_match: "ထုတ်ကုန် သို့မဟုတ် batch မကိုက်ညီပါ",
  report_missing: "အရေးကြီးသော အချက်အလက်များ ပျောက်နေသည်",
  report_other: "အခြား ပြဿနာ",
  report_details: "မည်သည့်အရာကို ပြန်လည်စစ်ဆေးသင့်သနည်း?",
  report_placeholder: "ပြဿနာကို ဖော်ပြပါ။ ကိုယ်ရေးကိုယ်တာ သို့မဟုတ် ကျန်းမာရေးအချက်အလက် မထည့်ပါနှင့်။",
  report_privacy: "သင့်အစီရင်ခံစာကို RecallRadar ပြန်လည်စစ်ဆေးရေး ကွန်ဆိုးလ်သို့ ပို့သည်။ အမည်များ၊ ဆက်သွယ်ရေးအချက်အလက် သို့မဟုတ် ကိုယ်ရေးကျန်းမာရေးအချက်အလက် မထည့်ပါနှင့်။",
  report_send: "အစီရင်ခံစာ ပို့ရန်",
  auto_alerts_title: "စာရင်း အလိုအလျောက် စစ်ဆေးမှုများ",
  auto_alerts_sub: "လက်ရှိ ဒေတာနှင့် အောင်မြင်သော အာဏာပိုင် ထပ်တူပြုမှု အနည်းဆုံး တစ်ခု လိုအပ်သည်။ ဤအက်ပ် ဖွင့်ထားပြီး အွန်လိုင်းရှိနေစဉ် ၁၀ မိနစ်တစ်ကြိမ် စစ်ဆေးသည်။",
  auto_alerts_enable: "အလိုအလျောက် စစ်ဆေးမှု ဖွင့်ရန်",
  auto_alerts_note: "ဘရောက်ဇာ အသိပေးချက်များသည် ရွေးချယ်နိုင်သည်။ စစ်ဆေးမှုတစ်ခုစီသည် သိမ်းထားသော ထုတ်ကုန် အချက်များကို ကိုက်ညီစစ်ဆေးရန် ချိတ်ဆက်ထားသော ဆာဗာသို့ ပို့သည်။ စာရင်းသည် ဤစက်ပစ္စည်းတွင် ကျန်ရှိသည်။",
  summary_english_fallback: "ဤတရားဝင် အနှစ်ချုပ်ကို မြန်မာဘာသာဖြင့် မစစ်ဆေးရသေးပါ။ အင်္ဂလိပ် အနှစ်ချုပ်ကို ပြထားသည်။",
  alerts_nav: "သတိပေးချက်များ",
  official_source_unavailable: "တရားဝင် ရင်းမြစ် လင့်ခ် မရနိုင်ပါ",
});
Object.assign(UI_STRINGS.ms, {
  profile_name_ph: "Nama (pilihan)",
  claim_needs_groq: "Semakan tangkapan skrin memerlukan kunci model pelayan.",
  claim_result: "Keputusan semakan",
  nav_sources: "Sumber",
  coverage_eyebrow: "Ketelusan data",
  coverage_sub: "Lihat agensi yang diwakili, bilangan rekod yang dimuatkan dan bila setiap sumber kali terakhir melaporkan kemas kini berjaya.",
  coverage_guardrail: "Tiada padanan bukan bukti bahawa produk selamat. Liputan bergantung pada sumber yang ditunjukkan di sini.",
  coverage_refresh: "Muat semula status sumber",
  report_title: "Laporkan masalah rekod",
  report_type: "Jenis masalah",
  report_broken: "Pautan sumber rosak atau salah",
  report_match: "Produk atau kelompok tidak sepadan",
  report_missing: "Butiran penting tiada",
  report_other: "Masalah lain",
  report_details: "Apa yang patut kami semak?",
  report_placeholder: "Terangkan masalah. Jangan sertakan maklumat peribadi atau kesihatan.",
  report_privacy: "Laporan anda dihantar ke konsol semakan RecallRadar. Jangan sertakan nama, butiran hubungan atau maklumat kesihatan peribadi.",
  report_send: "Hantar laporan",
  auto_alerts_title: "Semakan Kabinet automatik",
  auto_alerts_sub: "Memerlukan data langsung dan sekurang-kurangnya satu penyegerakan agensi yang berjaya. Semakan berjalan setiap 10 minit semasa aplikasi ini dibuka dan dalam talian.",
  auto_alerts_enable: "Dayakan semakan automatik",
  auto_alerts_note: "Pemberitahuan penyemak imbas adalah pilihan. Setiap semakan menghantar medan produk yang disimpan ke pelayan yang dikonfigurasikan untuk padanan; senarai Kabinet kekal pada peranti ini.",
  summary_english_fallback: "Ringkasan rasmi ini belum disemak dalam Bahasa Melayu. Ringkasan Inggeris dipaparkan.",
  alerts_nav: "Amaran",
  official_source_unavailable: "Pautan sumber rasmi tidak tersedia",
});
Object.assign(UI_STRINGS.th, {
  profile_name_ph: "ชื่อ (ไม่บังคับ)",
  claim_needs_groq: "การตรวจภาพหน้าจอต้องใช้คีย์โมเดลของเซิร์ฟเวอร์",
  claim_result: "ผลการตรวจสอบ",
  nav_sources: "แหล่งข้อมูล",
  coverage_eyebrow: "ความโปร่งใสของข้อมูล",
  coverage_sub: "ดูว่าหน่วยงานใดมีข้อมูลอยู่ในระบบ มีบันทึกกี่รายการ และแต่ละแหล่งอัปเดตสำเร็จล่าสุดเมื่อใด",
  coverage_guardrail: "การไม่พบรายการที่ตรงกันไม่ใช่หลักฐานว่าสินค้าปลอดภัย ความครอบคลุมขึ้นอยู่กับแหล่งข้อมูลที่แสดงในหน้านี้",
  coverage_refresh: "รีเฟรชสถานะแหล่งข้อมูล",
  report_title: "รายงานปัญหาของรายการข้อมูล",
  report_type: "ประเภทปัญหา",
  report_broken: "ลิงก์แหล่งข้อมูลเสียหรือไม่ถูกต้อง",
  report_match: "สินค้าหรือล็อตไม่ตรงกัน",
  report_missing: "รายละเอียดสำคัญหายไป",
  report_other: "ปัญหาอื่น",
  report_details: "ควรให้เราตรวจสอบอะไร?",
  report_placeholder: "อธิบายปัญหา โปรดอย่าใส่ข้อมูลส่วนตัวหรือข้อมูลสุขภาพ",
  report_privacy: "รายงานของคุณจะถูกส่งไปยังคอนโซลตรวจสอบของ RecallRadar อย่าใส่ชื่อ ข้อมูลติดต่อ หรือข้อมูลสุขภาพส่วนตัว",
  report_send: "ส่งรายงาน",
  auto_alerts_title: "การตรวจตู้ยาโดยอัตโนมัติ",
  auto_alerts_sub: "ต้องมีข้อมูลสดและมีการซิงค์หน่วยงานสำเร็จอย่างน้อยหนึ่งครั้ง ระบบจะตรวจทุก 10 นาทีขณะเปิดแอปและออนไลน์",
  auto_alerts_enable: "เปิดการตรวจอัตโนมัติ",
  auto_alerts_note: "การแจ้งเตือนของเบราว์เซอร์เป็นทางเลือก แต่ละครั้งจะส่งข้อมูลสินค้าที่บันทึกไว้ไปยังเซิร์ฟเวอร์ที่กำหนดเพื่อจับคู่ รายการในตู้ยายังอยู่ในอุปกรณ์นี้",
  summary_english_fallback: "ยังไม่มีการตรวจทานบทสรุปทางการนี้เป็นภาษาไทย จะแสดงบทสรุปภาษาอังกฤษ",
  alerts_nav: "การแจ้งเตือน",
  official_source_unavailable: "ไม่พบลิงก์แหล่งข้อมูลทางการ",
});

// Interface translations for the four non-English languages live in
// recall-i18n.js (loaded as a classic script before this module).
if (typeof window !== "undefined" && window.RECALLRADAR_I18N) {
  for (const [code, dict] of Object.entries(window.RECALLRADAR_I18N)) {
    if (UI_STRINGS[code] && dict) Object.assign(UI_STRINGS[code], dict);
  }
}

const CABINET_KEY = "recallradar_home_cabinet_v1";
const CACHE_RECALLS_KEY = "recallradar_cached_recalls_v1";
const CACHE_RECALLS_META_KEY = "recallradar_cached_recalls_meta_v1";
const PREFS_KEY = "recallradar_prefs_v1";
const PROFILES_KEY = "recallradar_profiles_v1";
const ACTIVE_PROFILE_KEY = "recallradar_active_profile_v1";
const ALERTS_KEY = "recallradar_alerts_v1";
const AUTO_ALERTS_KEY = "recallradar_auto_alerts_v1";
const STATS_KEY = "recallradar_impact_v1";
const COMMUNITY_VOTES_KEY = "recallradar_community_votes_v1";
const COMMUNITY_CACHE_KEY = "recallradar_community_cache_v1";

let communityFlags = [];
let communityVotes = loadCommunityVotesRecord();

function loadCommunityVotesRecord() {
  try {
    const parsed = JSON.parse(localStorage.getItem(COMMUNITY_VOTES_KEY) || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function saveCommunityVotesRecord() {
  try {
    localStorage.setItem(COMMUNITY_VOTES_KEY, JSON.stringify(communityVotes));
  } catch {
    // localStorage can be unavailable in private mode.
  }
}

let currentLang = "en";
let lastMatchResult = null;
let lastEvidencePassport = null;
let lastInputSource = "typed";
let lastSpeakText = "";
let lastSpeakLang = "en";
let cachedRecalls = [];
const REGISTRY_PAGE_SIZE = 50;
let registryItems = [];
let registryHasMore = false;
let registryAbort = null;
let registryTimer = null;
let activeRecognition = null;
let chatHistory = [];
let voicePrefs = { autoRead: false, rate: 1 };
let dataMeta = null;
let profiles = [];
let activeProfileId = "general";
let alerts = [];
let autoAlertsEnabled = false;
let automaticCheckBusy = false;
let reportRecordId = "";
let lastClaimResult = null;
let claimImageBase64 = null;
let claimImageMime = "image/jpeg";
let claimImageName = "";
let recognitionPointerHeld = false;

function loadPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
  } catch {
    return {};
  }
}

function savePrefs(patch) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...loadPrefs(), ...patch }));
  } catch {
    // localStorage can be unavailable in private mode.
  }
}

const el = (id) => document.getElementById(id);

function translate(key, fallback = key) {
  return (UI_STRINGS[currentLang] || UI_STRINGS.en)[key] || (UI_STRINGS.en[key] || fallback);
}

function renderOutcomeQueueStatus(status = {}) {
  const node = el("outcome-queue-status");
  if (!node) return;
  const pending = Number(status.pending || 0);
  const failed = Number(status.failed || 0);
  const sent = Number(status.sent || 0);
  node.textContent = `${translate("queue_reports", "Reports")} · ${translate("queue_pending", "pending")} ${pending} · ${translate("queue_sent", "sent")} ${sent} · ${translate("queue_failed", "failed")} ${failed}`;
  node.classList.toggle("is-attention", failed > 0 || pending > 0);
  node.setAttribute("aria-label", `${translate("queue_aria", "Anonymous outcome reports")}: ${pending} ${translate("queue_pending", "pending")}, ${sent} ${translate("queue_sent", "sent")}, ${failed} ${translate("queue_failed", "failed")}`);
}

window.addEventListener("ai4sdg:outcome-queue-status", (event) => renderOutcomeQueueStatus(event.detail));
renderOutcomeQueueStatus(getOutcomeQueueStatus());

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function showToast(msg) {
  const t = el("toast");
  if (!t) return;
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => t.classList.add("hidden"), 3200);
}

function setSpeakingUi(active) {
  el("btn-speak")?.classList.toggle("is-speaking", active);
}

function speakText(text, langOverride = null) {
  if (!("speechSynthesis" in window)) {
    showToast(translate("tts_unsupported", "Audio readout is not supported in this browser."));
    return;
  }
  if (!text) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = TTS_LOCALE[langOverride || currentLang] || "en-US";
  utter.rate = voicePrefs.rate || 1;
  utter.onend = () => setSpeakingUi(false);
  utter.onerror = () => setSpeakingUi(false);
  setSpeakingUi(true);
  window.speechSynthesis.speak(utter);
}

function buildFamilyShareText(rec) {
  const summary = rec.plain_language_summary?.[currentLang] || rec.plain_language_summary?.en || "";
  const fallbackNote = currentLang === "fil" && !rec.plain_language_summary?.fil
    ? `\n${UI_STRINGS.fil.summary_english_fallback}`
    : "";
  return `[OFFICIAL RECALL ALERT - ${rec.agency}]\nProduct: ${rec.product_name}\nBatch: ${rec.batch_no} | Reg: ${rec.registration_no}\nHazard: ${rec.hazard_substance}\n${summary}${fallbackNote}\nOfficial source: ${rec.official_source_url}`;
}

async function copyToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to the textarea fallback
    }
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  area.remove();
  return copied;
}

async function shareFamilyWarning(text, title = translate("family_share_title", "Official recall warning")) {
  recordStat("shares");
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return;
    } catch {
      // fall through to clipboard
    }
  }
  const copied = await copyToClipboard(text);
  showToast(
    copied
      ? translate("family_copied", "Family warning copied. Paste into Viber, WhatsApp, or Messenger.")
      : translate("family_copy_failed", "Could not copy automatically. Open the official notice to share it.")
  );
}

function renderSafeActionPanel(res) {
  const panel = el("safe-action-panel");
  if (!panel) return;
  const record = res?.matched_record;
  const official = el("btn-open-official");
  const sources = el("btn-open-sources");
  const summary = el("safe-action-summary");
  if (summary) summary.textContent = res?.guardrail_notice || "";
  const sourceUrl = safeExternalUrl(record?.official_source_url);
  official?.classList.toggle("hidden", !sourceUrl);
  if (official && sourceUrl) official.href = sourceUrl;
  sources?.classList.toggle("hidden", Boolean(sourceUrl));
}

async function runSeededJudgeDemo() {
  if (!cachedRecalls.length) await loadRegistry();
  const record = cachedRecalls[0];
  if (!record) {
    showToast(translate("demo_saved_unavailable", "No saved official demo record is available yet. Reconnect once, then try again."));
    return;
  }
  recordStat("demo_started");
  const input = {
    product_name: record.product_name,
    registration_no: record.registration_no,
    batch_no: record.batch_no,
  };
  el("input-name").value = input.product_name;
  el("input-reg").value = input.registration_no;
  el("input-batch").value = input.batch_no;
  runDeterministicMatch(input, { demo: true, count: false, speak: false });
}

function passportFreshness(source) {
  if (!dataMeta) return "unavailable";
  const state = freshnessState(source?.last_success_unix, source?.status || "ok");
  return { fresh: "current", aging: "current", stale: "stale", unavailable: "unavailable", unknown: "not_configured" }[state] || "not_configured";
}

function buildLocalEvidencePassport(res) {
  const record = res?.matched_record;
  if (!record) return null;
  const sourceMeta = dataMeta?.source_coverage?.find((source) => source.agency === record.agency);
  const sourceUrl = safeExternalUrl(record.official_source_url);
  const input = res.extracted_input || {};
  const productFields = LABEL_FIELDS
    .map(([name]) => ({ name, value: String(input[name] || "").trim(), evidence_class: "user_observation" }))
    .filter((field) => field.value);
  const matchedFields = (res.field_breakdown || []).map((row) => ({
    field: row.field,
    input_value: row.input_value,
    source_value: row.matched_value,
    evidence_class: "deterministic_match",
  }));
  const now = new Date().toISOString();
  const notAvailable = translate("passport_unavailable", "Unavailable");
  return {
    schema_version: "evidence-passport.v1",
    passport_id: `web-${Date.now().toString(36)}`,
    purpose: "product_recall_information_handoff",
    source: {
      authority: record.agency || notAvailable,
      jurisdiction: record.country_code || notAvailable,
      source_url: sourceUrl,
      source_category: record.category || notAvailable,
      published_at: record.recall_date || null,
      updated_at: null,
      retrieved_at: sourceMeta?.last_success_unix
        ? new Date(sourceMeta.last_success_unix * 1000).toISOString()
        : notAvailable,
      snapshot_id: sourceMeta?.last_success_unix
        ? `${record.agency}-${sourceMeta.last_success_unix}`
        : notAvailable,
      freshness: passportFreshness(sourceMeta),
    },
    product_fields: productFields,
    matched_fields: matchedFields,
    result_state: res.verdict === "RED" ? "confirmed_match" : "possible_match",
    limitations: [
      translate("passport_limit_1", "This local packet is not a diagnosis, treatment instruction, or safety certification."),
      translate("passport_limit_2", "A copied local packet is non-revocable after export."),
    ],
    safety_notice: translate("passport_safety_notice", "Verify the official source and follow local clinical escalation procedures."),
    translation: { original_language: currentLang, displayed_language: currentLang, assisted_by_ai: false },
    sharing_mode: "local_only",
    created_at: now,
    human_reviewed: false,
    snapshot_integrity: null,
  };
}

async function sha256Json(value) {
  if (!window.crypto?.subtle) return "";
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const digest = await window.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function renderEvidencePassport(res) {
  const panel = el("evidence-passport-panel");
  if (!panel) return;
  lastEvidencePassport = buildLocalEvidencePassport(res);
  panel.classList.toggle("hidden", !lastEvidencePassport);
  if (!lastEvidencePassport) return;
  const source = lastEvidencePassport.source;
  el("passport-summary").innerHTML = `<div><strong>${escapeHtml(translate("passport_authority", "Authority"))}:</strong> ${escapeHtml(source.authority)} · ${escapeHtml(source.jurisdiction)}</div>
    <div><strong>${escapeHtml(translate("passport_snapshot", "Snapshot"))}:</strong> ${escapeHtml(source.snapshot_id)}</div>
    <div><strong>${escapeHtml(translate("passport_matched_fields", "Matched fields"))}:</strong> ${lastEvidencePassport.matched_fields.length}</div>`;
  el("passport-hash-status").textContent = translate("passport_hash_calculating", "Calculating locally…");
  el("passport-signature-status").textContent = translate("passport_signature_not_attached", "Not attached — no browser key configured");
  const hash = await sha256Json(source);
  el("passport-hash-status").textContent = hash ? `SHA-256 ${hash.slice(0, 12)}…` : translate("passport_hash_unavailable", "Unavailable in this browser");
  el("passport-hash-status").title = hash || translate("passport_crypto_unavailable", "Web Crypto is unavailable");
}

function exportLocalEvidencePassport() {
  if (!lastEvidencePassport) return;
  if (!lastEvidencePassport.source.source_url.startsWith("https://")) {
    el("passport-export-status").textContent = translate("passport_export_blocked", "Export blocked: the official HTTPS source URL is unavailable.");
    return;
  }
  const blob = new Blob([JSON.stringify(lastEvidencePassport, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${lastEvidencePassport.passport_id}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
  el("passport-export-status").textContent = translate("passport_exported", "Exported locally. No patient or clinical-history fields were included.");
}

function applyTranslations() {
  const dict = UI_STRINGS[currentLang] || UI_STRINGS.en;
  document.documentElement.lang = currentLang === "fil" ? "fil" : currentLang;
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    const key = node.getAttribute("data-i18n");
    if (dict[key]) node.textContent = dict[key];
  });
  document.querySelectorAll("[data-i18n-ph]").forEach((node) => {
    const key = node.getAttribute("data-i18n-ph");
    if (dict[key]) node.setAttribute("placeholder", dict[key]);
  });
  document.querySelectorAll("[data-i18n-title]").forEach((node) => {
    const key = node.getAttribute("data-i18n-title");
    if (dict[key]) node.setAttribute("title", dict[key]);
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((node) => {
    const key = node.getAttribute("data-i18n-aria");
    if (dict[key]) node.setAttribute("aria-label", dict[key]);
  });
  renderOutcomeQueueStatus(getOutcomeQueueStatus());
  renderLabelReview();
  renderCommunityFlags();
  const themeButton = el("theme-toggle");
  if (themeButton) {
    const isDark = document.body.classList.contains("dark-mode");
    themeButton.textContent = isDark ? translate("light", "Light") : translate("dark", "Dark");
    themeButton.setAttribute("aria-label", isDark ? translate("switch_light", "Switch to light theme") : translate("switch_dark", "Switch to dark theme"));
    themeButton.setAttribute("title", isDark ? translate("switch_light", "Switch to light theme") : translate("switch_dark", "Switch to dark theme"));
    themeButton.setAttribute("aria-pressed", String(isDark));
  }
}

function switchTab(name) {
  guideAttention(null);
  document.querySelectorAll(".bnav").forEach((b) => {
    const isActive = b.dataset.tab === name;
    b.classList.toggle("active", isActive);
    b.setAttribute("aria-selected", String(isActive));
  });
  document.querySelectorAll(".screen").forEach((s) => {
    s.classList.toggle("active", s.id === `tab-${name}`);
  });
  if (name === "scanner") {
    el("verdict-view")?.classList.add("hidden");
    el("scanner-home")?.classList.remove("hidden");
  }
  window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  if (name === "rumor") loadCommunityFlags();
}

/* --- HOUSEHOLD PROFILES --- */
const PROFILE_ROLE_KEYS = {
  general: "profile_general",
  child: "profile_child",
  pregnant: "profile_pregnant",
  elderly: "profile_elderly",
};

function profileRoleLabel(role) {
  const dict = UI_STRINGS[currentLang] || UI_STRINGS.en;
  return dict[PROFILE_ROLE_KEYS[role] || "profile_general"] || role;
}

function loadProfiles() {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILES_KEY) || "[]");
    if (Array.isArray(saved) && saved.length) {
      profiles = saved.filter(
        (profile) =>
          profile &&
          typeof profile.id === "string" &&
          ["general", "child", "pregnant", "elderly"].includes(profile.role)
      );
    }
  } catch {
    profiles = [];
  }
  if (!profiles.length) profiles = [{ id: "general", name: "", role: "general" }];
  activeProfileId = localStorage.getItem(ACTIVE_PROFILE_KEY) || "general";
  if (!profiles.some((profile) => profile.id === activeProfileId)) {
    activeProfileId = profiles[0].id;
  }
}

function saveProfiles() {
  localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
  localStorage.setItem(ACTIVE_PROFILE_KEY, activeProfileId);
}

function getActiveProfile() {
  return profiles.find((profile) => profile.id === activeProfileId) || profiles[0];
}

function currentProfileRole() {
  return getActiveProfile()?.role || "general";
}

function renderProfileBar() {
  const profile = getActiveProfile();
  const button = el("profile-select");
  if (button) {
    const role = profileRoleLabel(profile.role);
    button.textContent = profile.name ? `${profile.name} · ${role}` : role;
    button.title = `${translate("profile_checking_for", "Checking for")}: ${role}`;
  }
}

function renderProfiles() {
  const container = el("profile-list");
  if (!container) return;
  container.innerHTML = profiles
    .map((profile) => {
      const active = profile.id === activeProfileId;
      const label = profile.name || profileRoleLabel(profile.role);
      return `<div class="profile-row ${active ? "is-active" : ""}">
        <div>
          <div class="item-name">${escapeHtml(label)}</div>
          <div class="profile-role">${escapeHtml(profileRoleLabel(profile.role))}</div>
        </div>
        ${
          active
            ? `<span class="status-tag">${escapeHtml(translate("profile_active", "Active"))}</span>`
            : `<button class="sample-chip" type="button" data-profile-use="${escapeHtml(profile.id)}">${escapeHtml(translate("profile_use", "Use"))}</button>`
        }
        ${
          profile.id === "general"
            ? ""
            : `<button class="sample-chip" type="button" data-profile-del="${escapeHtml(profile.id)}" aria-label="${escapeHtml(translate("profile_remove_aria", "Remove profile"))}">×</button>`
        }
      </div>`;
    })
    .join("");

  container.querySelectorAll("[data-profile-use]").forEach((button) => {
    button.addEventListener("click", () => {
      activeProfileId = button.dataset.profileUse;
      saveProfiles();
      renderProfiles();
      renderProfileBar();
      updateProfileCaution();
    });
  });
  container.querySelectorAll("[data-profile-del]").forEach((button) => {
    button.addEventListener("click", () => {
      profiles = profiles.filter((profile) => profile.id !== button.dataset.profileDel);
      if (!profiles.some((profile) => profile.id === activeProfileId)) {
        activeProfileId = profiles[0]?.id || "general";
      }
      saveProfiles();
      renderProfiles();
      renderProfileBar();
      updateProfileCaution();
    });
  });
}

function openProfileDialog() {
  renderProfiles();
  const dialog = el("profile-dialog");
  if (dialog?.showModal) dialog.showModal();
}

function addProfile() {
  const nameInput = el("profile-name");
  const roleInput = el("profile-role");
  const name = (nameInput?.value || "").trim();
  const role = roleInput?.value || "general";
  const profile = { id: `p_${Date.now().toString(36)}`, name, role };
  profiles.push(profile);
  activeProfileId = profile.id;
  saveProfiles();
  if (nameInput) nameInput.value = "";
  renderProfiles();
  renderProfileBar();
  updateProfileCaution();
}

function profileCautionText(role) {
  return {
    child: translate("caution_child", "You are checking for a child. Children can be more vulnerable — if symptoms appear, contact a pediatrician."),
    pregnant: translate("caution_pregnant", "You are checking for someone pregnant or breastfeeding. Contact an obstetrician or clinic before using another product."),
    elderly: translate("caution_elderly", "You are checking for an older adult. Heart, kidney, and blood-pressure conditions need extra care — seek medical advice promptly."),
  }[role] || "";
}

function updateProfileCaution() {
  const node = el("profile-caution");
  if (!node) return;
  const text = lastMatchResult ? profileCautionText(currentProfileRole()) : "";
  node.textContent = text;
  node.classList.toggle("hidden", !text);
}

/* --- LOCAL IMPACT STATS --- */
function loadStats() {
  try {
    return {
      checks: 0,
      recalls: 0,
      shares: 0,
      claims: 0,
      alerts: 0,
      offline: 0,
      ...JSON.parse(localStorage.getItem(STATS_KEY) || "{}"),
    };
  } catch {
    return { checks: 0, recalls: 0, shares: 0, claims: 0, alerts: 0, offline: 0 };
  }
}

function recordStat(key, amount = 1) {
  const stats = loadStats();
  stats[key] = (Number(stats[key]) || 0) + amount;
  localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  renderImpact();
}

function renderImpact() {
  const container = el("impact-stats");
  if (!container) return;
  const dict = UI_STRINGS[currentLang] || UI_STRINGS.en;
  const stats = loadStats();
  const tiles = [
    ["checks", dict.stat_checks],
    ["recalls", dict.stat_recalls],
    ["shares", dict.stat_shares],
    ["claims", dict.stat_claims],
    ["alerts", dict.stat_alerts],
    ["offline", dict.stat_offline],
  ];
  container.textContent = tiles
    .map(([key, label]) => `${stats[key] || 0} ${label || key}`)
    .join(" · ");
}

/* --- RECALL ALERT INBOX --- */
function loadAlerts() {
  try {
    alerts = JSON.parse(localStorage.getItem(ALERTS_KEY) || "[]");
    if (!Array.isArray(alerts)) alerts = [];
  } catch {
    alerts = [];
  }
}

function saveAlerts() {
  alerts = alerts.slice(0, 60);
  localStorage.setItem(ALERTS_KEY, JSON.stringify(alerts));
  renderAlerts();
}

function renderAlerts() {
  const unread = alerts.filter((alert) => !alert.read).length;
  const count = el("alerts-count");
  if (count) {
    count.textContent = String(unread);
    count.classList.toggle("hidden", unread === 0);
  }
  const inlineCount = el("alerts-inline-count");
  if (inlineCount) inlineCount.textContent = unread ? `${unread} ${translate("alerts_new", "new")}` : "";

  const dict = UI_STRINGS[currentLang] || UI_STRINGS.en;
  const html = alerts.length
    ? alerts
        .map((alert) => {
          const idx = alerts.indexOf(alert);
          const alertUrl = safeExternalUrl(alert.source_url || "");
          return `<div class="alert-item ${alert.read ? "is-read" : ""}">
            <div class="alert-top">
              <div>
                <div class="alert-name">${escapeHtml(alert.product_name)}</div>
                <div class="alert-meta">${escapeHtml(alert.agency || "")} · ${escapeHtml(
            alert.hazard || ""
          )}</div>
              </div>
              <span class="status-tag ${alert.verdict === "RED" ? "RED" : "AMBER"}">${escapeHtml(
                alert.verdict === "RED" ? translate("alert_tag_recall", "Recall") : translate("alert_tag_possible", "Possible match")
              )}</span>
            </div>
            <div class="alert-actions">
              <button type="button" data-alert-read="${idx}">${escapeHtml(dict.alerts_read || "Read")}</button>
              <button type="button" data-alert-check="${idx}">${escapeHtml(
            dict.alerts_check || "Check product"
          )}</button>
              ${
                alertUrl
                  ? `<a href="${escapeHtml(alertUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(
                      dict.alerts_open || "Official notice"
                    )}</a>`
                  : ""
              }
            </div>
          </div>`;
        })
        .join("")
    : `<p class="muted-note">${escapeHtml(dict.alerts_empty || "No alerts yet.")}</p>`;

  ["alerts-list", "alerts-inline-list"].forEach((id) => {
    const container = el(id);
    if (!container) return;
    container.innerHTML = html;
    container.querySelectorAll("[data-alert-read]").forEach((button) => {
      button.addEventListener("click", () => {
        const alert = alerts[Number(button.dataset.alertRead)];
        if (alert) {
          alert.read = true;
          saveAlerts();
        }
      });
    });
    container.querySelectorAll("[data-alert-check]").forEach((button) => {
      button.addEventListener("click", () => {
        const alert = alerts[Number(button.dataset.alertCheck)];
        if (!alert) return;
        closeAlertsPanel();
        switchTab("scanner");
        runDeterministicMatch({
          product_name: alert.product_name,
          registration_no: alert.registration_no || "",
          batch_no: alert.batch_no || "",
        });
      });
    });
  });
}

function openAlertsPanel() {
  el("alerts-panel")?.classList.remove("hidden");
  el("alerts-backdrop")?.classList.remove("hidden");
  renderAlerts();
}

function closeAlertsPanel() {
  el("alerts-panel")?.classList.add("hidden");
  el("alerts-backdrop")?.classList.add("hidden");
}

function markAllAlertsRead() {
  alerts = alerts.map((alert) => ({ ...alert, read: true }));
  saveAlerts();
}

function notifyAutomaticRecall(alert) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    const notification = new Notification(translate("notif_title", "RecallRadar found a possible recall match"), {
      body: `${alert.product_name}${alert.agency ? ` · ${alert.agency}` : ""}`,
      tag: alert.key,
    });
    notification.onclick = () => {
      window.focus();
      openAlertsPanel();
      notification.close();
    };
  } catch {
    // The in-app inbox remains available if the browser blocks notifications.
  }
}

function automaticChecksReady() {
  return dataMeta?.data_mode === "live" &&
    Array.isArray(dataMeta.source_coverage) &&
    dataMeta.source_coverage.some((source) => source.status === "ok");
}

async function checkWatchlistAlerts({ silent = false, automatic = false } = {}) {
  if (automatic && !automaticChecksReady()) return;
  const cabinet = getCabinet();
  if (!cabinet.length) {
    if (!silent) showToast(translate("cabinet_watch_first", "Save a product to My Cabinet first, then we can watch it."));
    return;
  }
  let added = 0;
  for (const item of cabinet) {
    let result = null;
    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...item, lang: currentLang }),
      });
      if (res.ok) result = await res.json();
    } catch {
      result = null;
    }
    if (!result && automatic) continue;
    if (!result) result = offlineMatch(item, cachedRecalls);
    if (result.verdict !== "RED" && result.verdict !== "AMBER") continue;
    const record = result.matched_record;
    const key = `${item.id}:${record?.id || result.verdict}`;
    if (alerts.some((alert) => alert.key === key)) continue;
    const alert = {
      key,
      id: `a_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      cabinet_id: item.id,
      product_name: record?.product_name || item.product_name,
      registration_no: record?.registration_no || item.registration_no || "",
      batch_no: record?.batch_no || item.batch_no || "",
      hazard: record?.hazard_substance || "",
      agency: record?.agency || "",
      source_url: record?.official_source_url || "",
      verdict: result.verdict,
      created_at: Date.now(),
      read: false,
    };
    alerts.unshift(alert);
    if (automatic) notifyAutomaticRecall(alert);
    added += 1;
  }
  if (added) {
    saveAlerts();
    recordStat("alerts", added);
    if (!silent) showToast(`${added} ${added === 1
      ? translate("alert_one", "new recall alert for your Cabinet. Tap the bell to review.")
      : translate("alert_many", "new recall alerts for your Cabinet. Tap the bell to review.")}`);
  } else if (!silent) {
    showToast(translate("checked_no_new_alerts", "Checked your Cabinet. No new recall alerts."));
  }
}

async function setAutomaticAlertsEnabled(enabled) {
  autoAlertsEnabled = enabled;
  localStorage.setItem(AUTO_ALERTS_KEY, String(enabled));
  if (enabled) {
    await loadMeta();
    if (!automaticChecksReady()) {
      autoAlertsEnabled = false;
      localStorage.setItem(AUTO_ALERTS_KEY, "false");
      if (el("watchlist-auto-check")) el("watchlist-auto-check").checked = false;
      showToast(translate("auto_need_live", "Automatic checks need live data and at least one successful agency sync."));
      return;
    }
  }
  if (enabled && typeof Notification !== "undefined" && Notification.permission === "default") {
    try {
      await Notification.requestPermission();
    } catch {
      // Automatic in-app checks still work without browser notifications.
    }
  }
  if (enabled) {
    showToast(translate("auto_running", "Automatic checks run every 10 minutes while this app is open and online."));
    await checkWatchlistAlerts({ silent: true, automatic: true });
  }
}

async function runAutomaticAlertCycle() {
  if (!autoAlertsEnabled || document.hidden || !navigator.onLine || automaticCheckBusy) return;
  automaticCheckBusy = true;
  try {
    await loadMeta();
    if (!automaticChecksReady()) return;
    await loadRegistry();
    await checkWatchlistAlerts({ silent: true, automatic: true });
  } finally {
    automaticCheckBusy = false;
  }
}

/* --- DATA FRESHNESS --- */
function relativeTime(unixSeconds) {
  if (!unixSeconds) return translate("time_unknown", "unknown");
  const seconds = Math.max(0, Math.floor(Date.now() / 1000 - unixSeconds));
  if (seconds < 60) return translate("time_just_now", "just now");
  if (seconds < 3600) return `${Math.floor(seconds / 60)} ${translate("time_m_ago", "m ago")}`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} ${translate("time_h_ago", "h ago")}`;
  return `${Math.floor(seconds / 86400)} ${translate("time_d_ago", "d ago")}`;
}

function freshnessState(unixSeconds, status = "ok") {
  if (["error", "failed"].includes(status)) return "unavailable";
  if (!unixSeconds) return "unknown";
  const age = Math.max(0, Math.floor(Date.now() / 1000 - unixSeconds));
  if (age < 86400) return "fresh";
  if (age < 604800) return "aging";
  return "stale";
}

function renderFreshness() {
  const badge = el("freshness-badge");
  if (!badge) return;
  const dict = UI_STRINGS[currentLang] || UI_STRINGS.en;
  if (!dataMeta) {
    let cachedAt = null;
    try {
      cachedAt = Number(localStorage.getItem(CACHE_RECALLS_META_KEY)) || null;
    } catch {}
    const savedAt = cachedAt
      ? ` · ${translate("saved_word", "saved")} ${relativeTime(Math.floor(cachedAt / 1000))}`
      : "";
    badge.textContent = `${dict.fresh_offline || translate("fresh_offline", "Offline cache")}${savedAt}`;
    badge.classList.add("is-offline");
    badge.title = `${translate("freshness_cached_title", "Showing the last cached recall list")}${savedAt}. ${translate("reconnect_refresh", "Reconnect to refresh.")}`;
    badge.setAttribute("aria-label", badge.title);
    return;
  }
  const mode = dataMeta.data_mode === "demo" ? dict.fresh_demo || translate("fresh_demo", "Demo data") : dict.fresh_live || translate("fresh_live", "Official data");
  const when = relativeTime(dataMeta.last_synced_unix);
  const state = dataMeta.data_mode === "demo" ? "demo" : freshnessState(dataMeta.last_synced_unix);
  const stateLabel = translate(`state_${state}`, state);
  badge.textContent = `${mode} · ${stateLabel} · ${dataMeta.record_count} ${translate("records_word", "records")} · ${when}`;
  badge.classList.remove("is-offline", "freshness-fresh", "freshness-aging", "freshness-stale", "freshness-demo", "freshness-unknown");
  badge.classList.add(`freshness-${state}`);
  badge.setAttribute("aria-label", `${mode}, ${stateLabel}, ${dataMeta.record_count} ${translate("records_word", "records")}, ${translate("updated_word", "updated")} ${when}`);
  badge.title = `${dataMeta.source_label}: ${dataMeta.record_count} ${translate("records_word", "records")}. ${translate("state_label", "State:")} ${stateLabel}. ${translate("last_updated", "Last updated")} ${when}.`;
}

function safeExternalUrl(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function renderCoverage() {
  const container = el("source-coverage-list");
  if (!container) return;
  const sources = dataMeta?.source_coverage || [];
  const statusLabels = {
    ok: translate("status_synced", "Synced"),
    error: translate("status_failed", "Sync failed"),
    failed: translate("status_failed", "Sync failed"),
    not_configured: translate("status_not_configured", "No feed configured"),
    demo: translate("fresh_demo", "Demo data"),
  };
  const summary = el("coverage-summary");
  if (summary) {
    summary.textContent = dataMeta
      ? `${dataMeta.source_label || translate("recall_data_label", "Recall data")} · ${dataMeta.record_count || 0} ${translate("records_loaded", "records loaded")} · ${translate("file_updated", "file updated")} ${relativeTime(dataMeta.last_synced_unix)}`
      : translate("coverage_offline_summary", "Offline: showing cached records. Source update status is unavailable.");
  }
  if (!sources.length) {
    container.innerHTML = `<p class="muted-note">${escapeHtml(translate("coverage_offline_none", "Source coverage is unavailable while offline."))}</p>`;
    return;
  }
  container.innerHTML = sources.map((source) => {
    const status = String(source.status || "unknown");
    const statusLabel = Object.hasOwn(statusLabels, status) ? statusLabels[status] : status.replaceAll("_", " ");
    const freshness = freshnessState(source.last_success_unix, status);
    const freshnessLabel = translate(`state_${freshness}`, freshness);
    const url = safeExternalUrl(source.source_url || "");
    return `<article class="source-coverage-card">
      <div class="source-coverage-head">
        <strong>${escapeHtml(source.agency)} · ${escapeHtml(source.country_code)}</strong>
        <span class="source-status ${escapeHtml(status)}">${escapeHtml(statusLabel)}</span>
      </div>
      <div class="source-coverage-meta">${escapeHtml(String(source.record_count ?? 0))} ${escapeHtml(translate("records_loaded", "records loaded"))} · <span class="freshness-state freshness-${escapeHtml(freshness)}">${escapeHtml(freshnessLabel)}</span> · ${source.last_success_unix ? `${escapeHtml(translate("last_success", "last successful update"))} ${escapeHtml(relativeTime(source.last_success_unix))}` : escapeHtml(translate("no_success_sync", "no successful sync recorded"))}</div>
      ${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(translate("agency_source", "Agency source"))}</a>` : ""}
    </article>`;
  }).join("");
}

function openRecordReport(record) {
  if (!record?.id) return;
  reportRecordId = record.id;
  const label = el("report-record-label");
  const message = el("report-message");
  const dialog = el("record-report-dialog");
  if (label) label.textContent = `${record.product_name} · ${record.agency} · ${record.id}`;
  if (message) message.value = "";
  if (el("report-category")) el("report-category").value = "broken_source";
  if (dialog?.showModal) dialog.showModal();
}

async function submitRecordReport(event) {
  event.preventDefault();
  const button = el("record-report-submit");
  const originalText = button?.textContent || translate("report_send", "Send report");
  const message = (el("report-message")?.value || "").trim();
  if (!reportRecordId || message.length < 4) {
    showToast(translate("report_need_text", "Add a short description of the issue first."));
    return;
  }
  if (button) {
    button.disabled = true;
    button.textContent = translate("report_sending", "Sending…");
  }
  try {
    const response = await fetch("/api/record-reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        record_id: reportRecordId,
        category: el("report-category")?.value || "other",
        message,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || translate("report_failed", "Could not send the report."));
    el("record-report-dialog")?.close();
    showToast(translate("report_thanks", "Thanks. Your report was sent for review."));
    if (lastMatchResult?.matched_record?.id === reportRecordId) {
      noteEscalationStep("report_submitted");
    }
  } catch (error) {
    showToast(error.message || translate("report_failed", "Could not send the report."));
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = originalText;
    }
  }
}

async function loadMeta() {
  try {
    const res = await fetch("/api/meta", { signal: AbortSignal.timeout(6000) });
    if (!res.ok || res.headers.has("X-RecallRadar-Cache")) throw new Error("meta unavailable");
    dataMeta = await res.json();
  } catch {
    dataMeta = null;
  }
  renderFreshness();
  renderCoverage();
}

async function refreshSourceData() {
  const button = el("refresh-source-data");
  if (button.disabled) return;
  button.disabled = true;
  showWork("source-refresh-status", translate("refresh_working", "Refreshing source status…"), true);
  try {
    await Promise.all([loadMeta(), loadRegistry()]);
    showWork("source-refresh-status", dataMeta ? translate("refresh_done", "Source status updated.") : translate("refresh_fail", "Couldn’t refresh source status."));
    if (el("tab-sources").classList.contains("active")) guideAttention(el("source-refresh-status"));
  } finally {
    button.disabled = false;
  }
}

function offlineMatch(input, records) {
  const q = (input.product_name || "").trim().toLowerCase();
  const reg = (input.registration_no || "").replace(/[^a-z0-9]/gi, "").toUpperCase();
  const inputBatch = (input.batch_no || "").replace(/[^a-z0-9]/gi, "").toUpperCase();
  let best = null;
  let bestScore = 0;
  let bestBatchMatches = false;

  for (const r of records) {
    const rReg = (r.registration_no || "").replace(/[^a-z0-9]/gi, "").toUpperCase();
    const rName = (r.product_name || "").toLowerCase();
    let score = 0;
    if (reg && rReg === reg) score = 1.0;
    else if (q && rName === q) score = 0.95;
    else if (q && (rName.includes(q) || q.includes(rName))) score = 0.72;
    const batchMatches = Boolean(inputBatch) &&
      (r.batch_no || "").replace(/[^a-z0-9]/gi, "").toUpperCase() === inputBatch;
    if (score > bestScore || (score > 0 && score === bestScore && batchMatches && !bestBatchMatches)) {
      bestScore = score;
      bestBatchMatches = batchMatches;
      best = r;
    }
  }

  const expectedBatch = (best?.batch_no || "").replace(/[^a-z0-9]/gi, "").toUpperCase();
  const batchConfirmed = !expectedBatch || expectedBatch === inputBatch;
  const verdict = bestScore >= 0.85 && batchConfirmed ? "RED" : bestScore >= 0.6 ? "AMBER" : "SLATE_GRAY";
  let notice = translate("notice_cached", "Compared with a saved copy of the registry. Re-check online for current records.");
  if (verdict === "SLATE_GRAY") {
    notice = translate("notice_slate_offline", "A missing match in your offline copy does not guarantee safety.");
  } else if (!batchConfirmed) {
    notice = inputBatch
      ? translate("notice_batch_differs", "Your batch differs from the batch in this cached record.")
      : translate("notice_enter_batch", "Enter the batch code to compare it with this cached record.");
  }
  return {
    verdict,
    verdict_label:
      verdict === "RED"
        ? translate("verdict_recalled", "Recalled Product")
        : verdict === "AMBER"
        ? translate("verdict_possible", "Possible Match")
        : translate("verdict_not_listed", "Not on Synced List"),
    guardrail_notice: notice,
    final_score: bestScore,
    matched_record: verdict === "SLATE_GRAY" ? null : best,
    extracted_input: input,
    plain_language_summary:
      verdict === "SLATE_GRAY"
        ? translate("offline_no_match_summary", "No match found in your offline copy. Re-check online for current records.")
        : best?.plain_language_summary?.[currentLang] || best?.plain_language_summary?.en || "",
    reporting_steps: best?.reporting_steps || [],
  };
}

const FIELD_LABELS = {
  registration_no: "Registration ID",
  product_name: "Product name",
  batch_no: "Batch number",
};
const FIELD_KEYS = {
  registration_no: "field_registration",
  product_name: "field_product",
  batch_no: "field_batch",
};

function fieldLabel(key) {
  return translate(FIELD_KEYS[key], FIELD_LABELS[key] || key);
}

const LABEL_FIELDS = [
  ["product_name", "input-name", "lbl_product"],
  ["registration_no", "input-reg", "lbl_reg"],
  ["batch_no", "input-batch", "lbl_batch"],
];
let reviewingLabel = false;
let productCheckBusy = false;

function renderLabelReview() {
  el("label-review").classList.toggle("hidden", !reviewingLabel);
  const dict = UI_STRINGS[currentLang] || UI_STRINGS.en;
  el("btn-match-submit").textContent = reviewingLabel ? translate("btn_confirm_check", "Confirm and check") : dict.btn_verify;
  for (const [, id] of LABEL_FIELDS) {
    const input = el(id);
    const note = el(`${id}-missing`);
    const missing = reviewingLabel && !input.value.trim();
    note.classList.toggle("hidden", !missing);
    if (missing) input.setAttribute("aria-describedby", note.id);
    else input.removeAttribute("aria-describedby");
  }
  syncLabelFieldsVisibility();
  const moreFields = el("more-fields");
  if (moreFields && (reviewingLabel || el("input-reg")?.value.trim() || el("input-batch")?.value.trim())) {
    moreFields.open = true;
  }
}

let attentionTarget;

function guideAttention(target) {
  attentionTarget?.removeAttribute("data-attention");
  attentionTarget = target;
  if (target) {
    requestAnimationFrame(() => {
      if (attentionTarget === target) target.setAttribute("data-attention", "");
    });
  }
}

function showWork(id, message, working = false) {
  const status = el(id);
  status.classList.add("working-status");
  status.toggleAttribute("data-working", working);
  status.textContent = message;
}

function setProductCheckBusy(step) {
  productCheckBusy = Boolean(step);
  el("btn-match-submit").disabled = productCheckBusy;
  el("camera-input").disabled = productCheckBusy;
  for (const [, id] of LABEL_FIELDS) el(id).readOnly = productCheckBusy;
  el("btn-match-submit").setAttribute("aria-busy", String(step === "check"));
  el("camera-input").setAttribute("aria-busy", String(step === "scan"));
  if (step === "check") el("btn-match-submit").textContent = translate("checking", "Checking…");
  else if (!step) renderLabelReview();
  if (step) guideAttention(null);
}

function renderLabelComparison(res) {
  const dict = UI_STRINGS[currentLang] || UI_STRINGS.en;
  const record = res.matched_record;
  const rows = LABEL_FIELDS.map(([key, , labelKey]) => {
    const input = res.extracted_input?.[key]?.trim();
    const official = record?.[key]?.trim();
    return `<tr${key === "batch_no" ? ' class="is-batch"' : ""}><th scope="row">${escapeHtml(dict[labelKey] || fieldLabel(key))}</th>
      <td>${escapeHtml(input || translate("not_entered", "Not entered"))}</td>
      ${record ? `<td>${escapeHtml(official || translate("not_listed", "Not listed"))}</td>` : ""}</tr>`;
  }).join("");
  el("label-comparison").innerHTML = `<table class="label-comparison">
    <thead><tr><th scope="col">${escapeHtml(translate("table_field", "Field"))}</th><th scope="col">${escapeHtml(translate("table_your_label", "Your label"))}</th>
    ${record ? `<th scope="col">${escapeHtml(translate("claim_official", "Official notice"))}</th>` : ""}</tr></thead>
    <tbody>${rows}</tbody></table>`;
}

function renderFieldBreakdown(res) {
  const container = el("field-breakdown");
  const note = el("field-source-note");
  if (note) {
    note.textContent = translate("field_pct_note", "The percentages compare label text. They do not measure the probability of a recall.");
  }
  if (!container) return;
  const rows = res.field_breakdown || [];
  if (!rows.length) {
    container.innerHTML = `<p class="muted-note">${escapeHtml(translate("matched_entered", "Matched with the fields you entered."))}</p>`;
    return;
  }
  container.innerHTML = rows
    .map((row) => {
      const pct = Math.round((row.blended_score || 0) * 100);
      const low = (row.blended_score || 0) < 0.6;
      return `<div class="break-row ${low ? "is-low" : ""}">
        <div class="break-top"><span>${escapeHtml(fieldLabel(row.field))}</span><span>${pct}%</span></div>
        <div class="break-meta">${escapeHtml(translate("field_you", "You:"))} ${escapeHtml(row.input_value)}<br/>${escapeHtml(translate("field_official", "Official:"))} ${escapeHtml(row.matched_value)}</div>
      </div>`;
    })
    .join("");
}

function renderVerdictProvenance(res, offline = false) {
  const container = el("result-provenance");
  if (!container) return;
  const record = res.matched_record;
  const manifest = res.manifest_id
    || (offline
      ? translate("manifest_offline", "Local cached registry (offline; not server-verified)")
      : dataMeta?.manifest_id || translate("manifest_legacy", "Legacy registry (no active manifest)"));
  const evidence = Array.isArray(res.evidence_record_ids) && res.evidence_record_ids.length
    ? res.evidence_record_ids.join(", ")
    : translate("none_value", "None");
  const provenance = record?.provenance
    ? `${record.provenance.source_id} · ${record.provenance.parser_version} · ${translate("retrieved_label", "retrieved")} ${record.provenance.retrieved_at}`
    : translate("legacy_record", "Legacy record: no per-record provenance block");
  const limitation =
    res.verdict === "RED"
      ? translate("limit_red", "This answer reflects the active registry at check time. A different batch, label, or snapshot can change the result.")
      : res.verdict === "AMBER"
      ? translate("limit_amber", "Possible match only. Verify the batch and the official notice before acting.")
      : translate("limit_none", "No verified match found. This does not prove the product is safe. The active registry may be incomplete or outdated.");
  container.innerHTML = `
    <strong>${escapeHtml(translate("evidence_record", "Evidence record"))}</strong><br/>
    ${escapeHtml(translate("passport_snapshot", "Snapshot"))}: ${escapeHtml(manifest)}<br/>
    ${escapeHtml(translate("evidence_ids_label", "Evidence IDs:"))} ${escapeHtml(evidence)}<br/>
    ${escapeHtml(translate("provenance_label", "Provenance:"))} ${escapeHtml(provenance)}<br/>
    <span class="muted-note">${escapeHtml(limitation)}</span>`;
  container.classList.remove("hidden");
  const button = el("btn-passport");
  if (button) {
    button.disabled = false;
    button.textContent = translate("btn_passport", "Create evidence passport");
  }
}

function renderTranslationStatus(res) {
  const status = el("summary-status");
  if (!status) return;
  const record = res.matched_record;
  if (!record) {
    status.textContent = "";
    status.hidden = true;
    return;
  }
  const key = translationStatusFor(record, currentLang);
  status.hidden = false;
  status.className = `translation-status is-${key}`;
  status.textContent = `${translationLabel(record, currentLang)} · ${translationNotice(record, currentLang)}`;
}

function renderTrustRibbon(res, options = {}) {
  const ribbon = el("trust-ribbon");
  if (!ribbon) return;
  const source = options.source || lastInputSource;
  const parts = [
    source === "photo-edited"
      ? translate("src_photo_edits_chip", "Photo + edits")
      : source === "photo"
        ? translate("src_photo", "From photo")
        : translate("src_typed", "Typed input"),
    translate("chip_deterministic", "Deterministic check"),
  ];
  if (res.matched_record) {
    parts.push(res.matched_record.agency);
    const parser = res.matched_record.provenance?.parser_version;
    if (parser) parts.push(`${translate("parser_label", "Parser")} ${parser}`);
  } else {
    parts.push(translate("chip_no_match", "No official match"));
  }
  const manifest = res.manifest_id || dataMeta?.manifest_id;
  parts.push(
    manifest
      ? `${translate("passport_snapshot", "Snapshot")} ${String(manifest).slice(-10)}`
      : translate("chip_legacy", "Legacy registry")
  );
  if (options.offline) parts.push(translate("fresh_offline", "Offline cache"));
  ribbon.textContent = parts.filter(Boolean).join(" · ");
}

function renderAiRead(res, options = {}) {
  const panel = el("ai-read");
  if (!panel) return;
  const source = options.source || lastInputSource;
  const input = res.extracted_input || {};
  const fields = [
    [translate("field_product", "Product"), input.product_name],
    [translate("field_registration", "Registration"), input.registration_no],
    [translate("field_batch", "Batch"), input.batch_no],
  ].filter(([, value]) => String(value || "").trim());
  const aiTab = el("result-tab-ai");
  const showAi = fields.length > 0;
  aiTab?.classList.toggle("hidden", !showAi);
  if (!showAi) {
    panel.hidden = true;
    panel.classList.add("hidden");
    if (el("verdict-view")?.dataset.resultTab === "ai") setResultTab("overview");
    return;
  }
  panel.hidden = false;
  panel.classList.remove("hidden");
  el("ai-read-source").textContent =
    source === "photo-edited"
      ? translate("src_photo_edited", "Photo + your edits")
      : source === "photo"
        ? translate("src_photo", "From photo")
        : translate("src_typed", "Typed input");
  el("ai-read-fields").innerHTML = fields
    .map(
      ([label, value]) =>
        `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(String(value))}</dd></div>`
    )
    .join("");
}

function setResultTab(name) {
  const view = el("verdict-view");
  if (!view) return;
  const target = ["overview", "ai", "evidence", "action"].includes(name) ? name : "overview";
  view.dataset.resultTab = target;
  document.querySelectorAll("[data-result-tab-target]").forEach((button) => {
    const active = button.dataset.resultTabTarget === target;
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
  });
}

async function explainResult() {
  const result = lastMatchResult;
  const button = el("btn-explain-result");
  if (!result || !button || button.disabled) return;
  const original = button.textContent;
  button.disabled = true;
  button.textContent = translate("thinking", "Thinking…");
  try {
    const response = await fetch("/api/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        verdict: result.verdict,
        lang: currentLang,
        matched_record: result.matched_record,
        extracted_input: result.extracted_input,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || translate("explain_failed", "Could not explain this result. Try again."));
    const bullets = Array.isArray(data.bullets) ? data.bullets : [];
    if (!bullets.length) throw new Error(translate("explain_empty", "No explanation was returned."));
    const source = String(data.source || "");
    el("explain-source").textContent = source.startsWith("groq:")
      ? `${translate("explain_source_model", "Model explanation")} · ${source.replace(/^groq:/, "")}`
      : translate("explain_source_rule", "Rule-based explanation");
    el("explain-list").replaceChildren(
      ...bullets.map((text) => {
        const item = document.createElement("li");
        item.textContent = text;
        return item;
      })
    );
    const dialog = el("explain-dialog");
    if (dialog?.showModal) dialog.showModal();
    else showToast(bullets.join(" "));
  } catch (error) {
    showToast(error.message || translate("explain_failed", "Could not explain this result. Try again."));
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

const ESCALATION_KEYS = {
  detected: "esc_detected",
  user_acknowledged: "esc_user_acknowledged",
  action_started: "esc_action_started",
  family_notified: "esc_family_notified",
  report_submitted: "esc_report_submitted",
  resolved: "esc_resolved",
};
const ESCALATION_ACTION_KEYS = {
  user_acknowledged: "esc_act_user_acknowledged",
  action_started: "esc_act_action_started",
  family_notified: "esc_family_notified",
  report_submitted: "esc_report_submitted",
  resolved: "esc_act_resolved",
};

function escalationLabel(state) {
  return translate(ESCALATION_KEYS[state], ESCALATION_LABELS[state] || state);
}

function escalationActionLabel(state) {
  return translate(ESCALATION_ACTION_KEYS[state], ESCALATION_ACTION_LABELS[state] || state);
}

function renderEscalation(res) {
  const card = el("escalation-card");
  if (!card) return;
  const record = res.matched_record;
  if (!record) {
    card.classList.add("hidden");
    return;
  }
  const current = getEscalation(record.id);
  const status = el("escalation-status");
  if (status) status.textContent = escalationLabel(current.state);
  const actions = el("escalation-actions");
  if (actions) {
    actions.replaceChildren(
      ...nextStates(current.state).map((next) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = next === "resolved" ? "btn-green" : "btn-outline";
        button.textContent = escalationActionLabel(next);
        button.addEventListener("click", () => {
          try {
            advanceEscalation(record.id, next);
            renderEscalation(res);
            showToast(`${translate("step_recorded", "Next step recorded:")} ${escalationLabel(next)}.`);
          } catch {
            showToast(translate("step_unavailable", "That step is no longer available."));
          }
        });
        return button;
      })
    );
    if (!actions.children.length) {
      const done = document.createElement("p");
      done.className = "muted-note";
      done.textContent = translate("escalation_resolved", "This local escalation is resolved.");
      actions.append(done);
    }
  }
  const history = el("escalation-history");
  if (history) {
    history.replaceChildren(
      ...current.history.map((entry) => {
        const item = document.createElement("li");
        item.textContent = `${escalationLabel(entry.state)} · ${relativeTime(entry.at_unix)}`;
        return item;
      })
    );
  }
  card.classList.remove("hidden");
}

function noteEscalationStep(next) {
  const record = lastMatchResult?.matched_record;
  if (!record) return;
  try {
    advanceEscalation(record.id, next);
    renderEscalation(lastMatchResult);
  } catch {
    // The step is already recorded, terminal, or unavailable for this state.
  }
}

/* Primary action: one big action first. The verdict decides which button
   is primary (Warn family for a recall, Save to Cabinet otherwise); the
   other stays reachable in the Details section. Nodes are moved, never
   cloned, so their listeners keep working. */
function placePrimaryAction(res) {
  const shareBtn = el("btn-share-family");
  const saveBtn = el("btn-save-cabinet");
  const primarySlot = el("primary-action");
  const secondarySlot = el("secondary-actions");
  if (!shareBtn || !saveBtn || !primarySlot || !secondarySlot) return;
  const hasRecord = Boolean(res?.matched_record);
  const primary = res?.verdict === "RED" && hasRecord ? shareBtn : saveBtn;
  const other = primary === shareBtn ? saveBtn : shareBtn;
  primarySlot.append(primary);
  secondarySlot.append(other);
  primary.classList.add("btn-green");
  primary.classList.remove("btn-outline");
  other.classList.add("btn-outline");
  other.classList.remove("btn-green");
}

function showVerdict(res, options = {}) {
  lastMatchResult = res;
  el("scanner-home")?.classList.add("hidden");
  el("verdict-view")?.classList.remove("hidden");
  setResultTab("overview");

  const head = el("verdict-head");
  if (head) head.className = `curved-head ${res.verdict}`;

  const titleText =
    res.verdict === "RED"
      ? translate("verdict_recalled", "Recalled Product")
      : res.verdict === "AMBER"
      ? translate("verdict_possible", "Possible Match")
      : translate("verdict_not_listed", "Not on Synced List");
  el("verdict-title").textContent = titleText;
  const verdictIcon = el("verdict-icon");
  if (verdictIcon) verdictIcon.textContent = res.verdict === "RED" ? "✗" : res.verdict === "AMBER" ? "?" : "✓";
  const verdictNext = el("verdict-next");
  if (verdictNext) {
    verdictNext.textContent =
      res.verdict === "RED"
        ? translate("verdict_next_red", "Warn your family now.")
        : res.verdict === "AMBER"
          ? translate("verdict_next_amber", "Check the details before you use it.")
          : translate("verdict_next_green", "Save it to watch for new recalls.");
  }

  const productLabel =
    res.matched_record?.product_name ||
    res.extracted_input?.product_name ||
    translate("checked_product", "Checked Product");
  el("verdict-product").textContent = productLabel;
  const translationStatus = res.matched_record
    ? translationStatusFor(res.matched_record, currentLang)
    : null;
  const useEnglishSummary =
    res.matched_record &&
    currentLang !== "en" &&
    (translationStatus === "fallback" || translationStatus === "not_available") &&
    Boolean(res.matched_record.plain_language_summary?.en);
  const summaryText = useEnglishSummary
    ? res.matched_record.plain_language_summary.en
    : res.plain_language_summary || res.guardrail_notice;
  el("verdict-summary").textContent = summaryText;
  renderTranslationStatus(res);
  renderTrustRibbon(res, options);
  renderAiRead(res, options);
  el("guardrail-notice").textContent = res.guardrail_notice;
  renderSafeActionPanel(res);
  renderLabelComparison(res);

  const hasRecord = Boolean(res.matched_record);
  el("btn-share-family")?.classList.toggle("hidden", !hasRecord);
  el("btn-already-used")?.classList.toggle("hidden", !hasRecord);
  placePrimaryAction(res);
  el("btn-report-product")?.classList.toggle("hidden", res.verdict !== "SLATE_GRAY");
  const sourceLine = el("verdict-source");
  if (sourceLine) {
    if (res.matched_record) {
      const record = res.matched_record;
      const sourceUrl = safeExternalUrl(record.official_source_url || "");
      sourceLine.innerHTML = `${escapeHtml(record.agency)} · ${escapeHtml(record.recall_date)}${
        sourceUrl
          ? ` · <a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(translate("open_official_notice", "Open official notice"))}</a>`
          : ""
      }`;
    } else {
      sourceLine.textContent = translate("no_notice_matched", "No official notice matched. This does not prove the product is safe.");
    }
  }
  renderFieldBreakdown(res);
  updateProfileCaution();
  const fieldDetails = el("field-details");
  if (fieldDetails) fieldDetails.open = false;

  const meta = el("matched-meta");
  if (meta) {
    if (hasRecord) {
      const r = res.matched_record;
      meta.classList.remove("hidden");
      const sourceUrl = safeExternalUrl(r.official_source_url);
      meta.innerHTML = `<strong>${escapeHtml(translate("source_provenance", "Source provenance"))}</strong><br/>${escapeHtml(r.agency)} · ${escapeHtml(r.country_code || translate("country_not_stated", "Country not stated"))} · ${escapeHtml(translate("notice_date", "notice date"))} ${escapeHtml(r.recall_date || translate("not_stated", "Not stated"))}<br/>${escapeHtml(translate("hazard_label", "Hazard:"))} ${escapeHtml(r.hazard_substance || translate("not_stated", "Not stated"))}<br/>${sourceUrl ? `<a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(translate("canonical_source", "Canonical official source"))}</a>` : escapeHtml(translate("official_source_unavailable", "Official source link unavailable"))}<br/><span class="muted-note">${escapeHtml(translate("matched_below_note", "Matched fields are shown below; they are text comparisons, not proof of safety."))}</span><br/><button class="sample-chip report-record-btn" type="button">${escapeHtml(translate("report_issue_btn", "Report an issue"))}</button>`;
      meta.querySelector(".report-record-btn")?.addEventListener("click", () => openRecordReport(r));
    } else {
      meta.classList.add("hidden");
    }
  }
  renderEvidencePassport(res);

  outcomeVerdictContext = {
    mountId: "recall-outcome-report-slot",
    context: "RecallCheck",
    sourceRecordId: res.matched_record?.id,
    mode: options.offline ? "offline" : "online",
  };

  lastSpeakText = `${titleText}. ${productLabel}. ${summaryText}`;
  lastSpeakLang = useEnglishSummary ? "en" : currentLang;
  renderVerdictProvenance(res, Boolean(options.offline));
  renderEscalation(res);
  if (options.count !== false) {
    recordStat("checks");
    if (res.verdict === "RED" || res.verdict === "AMBER") recordStat("recalls");
    if (options.offline) recordStat("offline");
  }
  if (voicePrefs.autoRead && options.speak !== false) {
    setTimeout(() => speakText(lastSpeakText, lastSpeakLang), 350);
  }
  if (options.count !== false && el("tab-scanner").classList.contains("active")) {
    el("verdict-title").focus({ preventScroll: true });
    window.scrollTo(0, 0);
    guideAttention(el("verdict-head"));
  }
}

async function createEvidencePassport() {
  const button = el("btn-passport");
  if (!button || button.disabled) return;
  const input = lastMatchResult?.extracted_input;
  if (!input) {
    showToast(translate("passport_need_check", "Run a product check first."));
    return;
  }
  const original = button.textContent;
  button.disabled = true;
  button.textContent = translate("creating_passport", "Creating passport…");
  try {
    const response = await fetch("/api/passports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || translate("passport_failed", "Could not create the passport."));
    window.open(`/p/${encodeURIComponent(data.code)}`, "_blank", "noopener,noreferrer");
    showToast(`${translate("passport_created_a", "Evidence passport")} ${data.code} ${translate("passport_created_b", "created.")}`);
  } catch (error) {
    showToast(error.message || translate("passport_failed_retry", "Could not create the passport. Try again when connected."));
  } finally {
    button.disabled = false;
    button.textContent = original || translate("btn_passport", "Create evidence passport");
  }
}

async function runDeterministicMatch(payload, options = {}) {
  if (productCheckBusy) return;
  const hasAnyField = [payload.product_name, payload.registration_no, payload.batch_no].some(
    (value) => String(value || "").trim().length > 0
  );
  if (!hasAnyField) {
    showToast(translate("enter_field_first", "Enter a product name, registration ID, or batch number first."));
    el("match-form")?.classList.remove("hidden");
    el("input-name")?.focus();
    guideAttention(el("input-name"));
    return;
  }
  setProductCheckBusy("check");
  showWork("ocr-status", translate("checking_records", "Checking recall records…"), true);
  try {
    const res = await fetch("/api/match", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, lang: currentLang }),
    });
    if (!res.ok) throw new Error("Match failed");
    const data = await res.json();
    showWork("ocr-status", "");
    showVerdict(data, { ...options, source: options.source || lastInputSource });
  } catch {
    if (cachedRecalls.length) {
      showWork("ocr-status", "");
      showVerdict(offlineMatch(payload, cachedRecalls), {
        ...options,
        offline: true,
        source: options.source || lastInputSource,
      });
    } else {
      showWork("ocr-status", translate("registry_unavailable", "The recall registry is unavailable and there are no saved records to check. Try again when connected."));
      guideAttention(el("ocr-status"));
    }
  } finally {
    setProductCheckBusy(null);
  }
}

async function fileToBase64Jpeg(file, maxDim = 1280) {
  return new Promise((resolve, reject) => {
    if (!file.type || !file.type.startsWith("image/")) {
      reject(new Error(translate("image_choose", "Choose an image file.")));
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error(translate("image_process_failed", "Could not process this image.")));
        return;
      }
      try {
        ctx.drawImage(img, 0, 0, width, height);
        resolve({ dataUrl: canvas.toDataURL("image/jpeg", 0.82), mime: "image/jpeg" });
      } catch {
        reject(new Error(translate("image_process_failed", "Could not process this image.")));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      const reader = new FileReader();
      reader.onload = () => resolve({ dataUrl: String(reader.result || ""), mime: file.type || "image/jpeg" });
      reader.onerror = () => reject(new Error(translate("image_read_failed", "Could not read image file.")));
      reader.readAsDataURL(file);
    };
    img.src = url;
  });
}

function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = String(text || "").split(/\s+/);
  let line = "";
  let cursorY = y;
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      line = word;
      cursorY += lineHeight;
    } else {
      line = next;
    }
  }
  if (line) ctx.fillText(line, x, cursorY);
  return cursorY;
}

function buildSampleLabelDataUrl(record) {
  const canvas = document.createElement("canvas");
  canvas.width = 1000;
  canvas.height = 680;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(translate("sample_create_failed", "Could not create the sample label."));
  ctx.fillStyle = "#eef4ef";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(35, 35, 930, 610);
  ctx.strokeStyle = "#183c36";
  ctx.lineWidth = 6;
  ctx.strokeRect(35, 35, 930, 610);
  ctx.fillStyle = "#9e2b1f";
  ctx.font = "700 22px Arial, sans-serif";
  ctx.fillText(translate("sample_label_heading", "SAMPLE LABEL"), 80, 95);
  ctx.fillStyle = "#183c36";
  ctx.font = "700 38px Arial, sans-serif";
  wrapCanvasText(ctx, record.product_name, 80, 165, 840, 46);
  ctx.font = "28px Arial, sans-serif";
  let y = 330;
  if (record.registration_no) {
    ctx.fillText(`${translate("sample_registration_no", "Registration No:")} ${record.registration_no}`, 80, y);
    y += 62;
  }
  if (record.batch_no) {
    ctx.fillText(`${translate("sample_batch_no", "Batch No:")} ${record.batch_no}`, 80, y);
    y += 62;
  }
  ctx.fillStyle = "#4f6455";
  ctx.font = "24px Arial, sans-serif";
  ctx.fillText(translate("sample_footer", "Illustrative sample generated from the active registry"), 80, 565);
  ctx.strokeStyle = "#183c36";
  for (let x = 690; x < 900; x += 12) {
    ctx.lineWidth = x % 36 === 0 ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(x, 430);
    ctx.lineTo(x, 535);
    ctx.stroke();
  }
  return canvas.toDataURL("image/png");
}

async function loadSampleLabel(autoCheck = false) {
  if (productCheckBusy) return;
  const record =
    cachedRecalls.find(
      (item) => item.product_name && item.registration_no && item.batch_no
    ) || cachedRecalls.find((item) => item.product_name);
  if (!record) {
    showWork("ocr-status", translate("sample_no_record", "No registry record is available for the sample yet."));
    return;
  }
  setProductCheckBusy("scan");
  showWork("ocr-status", translate("sample_generating", "Generating a sample label from the active registry…"), true);
  try {
    const dataUrl = buildSampleLabelDataUrl(record);
    showWork("ocr-status", translate("sample_reading", "Reading the sample label…"), true);
    const response = await fetch("/api/label-fields", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_base64: dataUrl, mime_type: "image/png", lang: currentLang }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || translate("sample_read_fail", "Could not read the sample label."));
    for (const [key, id] of LABEL_FIELDS) el(id).value = data[key]?.trim() || "";
    lastInputSource = "photo";
    reviewingLabel = true;
    renderLabelReview();
    el("match-form")?.classList.remove("hidden");
    showWork(
      "ocr-status",
      autoCheck
        ? translate("sample_read_check", "Sample read. Checking it against the registry…")
        : translate("sample_read_manual", "Sample read. Check the fields, then run the check.")
    );
    guideAttention(el("label-review"));
    if (autoCheck) {
      const payload = {
        product_name: el("input-name").value,
        registration_no: el("input-reg").value,
        batch_no: el("input-batch").value,
      };
      setTimeout(() => runDeterministicMatch(payload, { source: "photo" }), 350);
    }
  } catch (error) {
    showWork("ocr-status", error.message || translate("sample_read_fail", "Could not read the sample label."));
    guideAttention(el("ocr-status"));
  } finally {
    setProductCheckBusy(null);
  }
}

/* --- HOME CABINET --- */
function getCabinet() {
  try {
    return JSON.parse(localStorage.getItem(CABINET_KEY) || "[]");
  } catch {
    return [];
  }
}

function setCabinet(items) {
  localStorage.setItem(CABINET_KEY, JSON.stringify(items));
  renderCabinet();
}

async function clearLocalData() {
  if (!window.confirm(translate("clear_cache_confirm", "Delete this browser's cached recall list, service-worker API copies, Cabinet items, alerts, profiles, and private counters? Submitted reports will not be deleted."))) {
    return;
  }
  try {
    [
      CABINET_KEY,
      CACHE_RECALLS_KEY,
      CACHE_RECALLS_META_KEY,
      PROFILES_KEY,
      ACTIVE_PROFILE_KEY,
      ALERTS_KEY,
      AUTO_ALERTS_KEY,
      STATS_KEY,
    ].forEach((key) => localStorage.removeItem(key));
    if ("caches" in window) {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => name.startsWith("recallradar-asean-"))
          .map(async (name) => {
            const cache = await caches.open(name);
            await Promise.all([cache.delete("/api/recalls"), cache.delete("/api/meta")]);
          })
      );
    }
    cachedRecalls = [];
    profiles = [];
    activeProfileId = "general";
    alerts = [];
    autoAlertsEnabled = false;
    lastMatchResult = null;
    renderCabinet();
    renderAlerts();
    renderImpact();
    showToast(translate("local_data_deleted", "Local data deleted. The offline copy will rebuild after the next refresh."));
  } catch {
    showToast(translate("local_data_delete_failed", "Could not delete all local data. Try again after freeing browser storage."));
  }
}

function saveToCabinet(item) {
  const name = (item?.product_name || "").trim();
  if (!name) {
    showToast(translate("save_need_product", "Check or enter a product first to save it."));
    return;
  }
  const list = getCabinet();
  if (!list.some((x) => x.product_name.toLowerCase() === name.toLowerCase())) {
    list.unshift({
      id: Date.now().toString(36),
      product_name: name,
      registration_no: (item.registration_no || "").trim(),
      batch_no: (item.batch_no || "").trim(),
      last_verdict: lastMatchResult?.verdict || null,
    });
    setCabinet(list);
    showToast(`${translate("cabinet_saved_pre", "Saved")} “${name}” ${translate("cabinet_saved_post", "to My Cabinet. Watching for new recalls.")}`);
    checkWatchlistAlerts({ silent: true });
  } else {
    showToast(`“${name}” ${translate("cabinet_already", "is already in My Cabinet.")}`);
  }
}

function renderCabinet() {
  const list = getCabinet();

  const container = el("cabinet-list");
  if (!container) return;
  if (!list.length) {
    container.innerHTML = `<p class="muted-note">${escapeHtml(translate("cabinet_empty", "No saved items yet. Check a product and tap Save to Cabinet."))}</p>`;
    return;
  }

  container.innerHTML = list
    .map(
      (item, idx) => `
      <div class="item-row ${escapeHtml(item.last_verdict || "")}">
        <div>
          <div class="item-name">${escapeHtml(item.product_name)}</div>
          <div class="item-sub">${escapeHtml(item.batch_no ? `${translate("batch_word", "Batch")} ${item.batch_no}` : translate("saved_on_device", "Saved on this device"))}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <span class="status-tag ${escapeHtml(item.last_verdict || "")}">
            ${item.last_verdict === "RED" ? translate("status_recalled", "Recalled") : item.last_verdict === "AMBER" ? translate("status_check", "Check") : item.last_verdict ? translate("status_not_on_list", "Not on list") : translate("status_saved", "Saved")}
          </span>
          <button class="sample-chip cab-del-btn" data-idx="${idx}" type="button">×</button>
        </div>
      </div>`
    )
    .join("");

  container.querySelectorAll(".cab-del-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      list.splice(Number(btn.dataset.idx), 1);
      setCabinet(list);
    });
  });
}

/* --- SCAN MODE (SCAN / TYPE MINI-TABS) + RECENT-RECALL PICKER ---
   Ported design from the standalone demo page. The picker is built only
   from the live synced registry (cachedRecalls); no demo data is used. */
function syncLabelFieldsVisibility() {
  // Fields are always visible in the plain check form.
  el("label-fields")?.classList.remove("hidden");
}

// Static category pictograms (no user data interpolated).
function categoryIconSvg(category) {
  const open = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">';
  if (category === "Food") {
    return `${open}<path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06Z"/><path d="M10 2c1 .5 2 2 2 5"/></svg>`;
  }
  if (category === "Medicine") {
    return `${open}<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>`;
  }
  // Cosmetic (default) and anything else: a serum droplet.
  return `${open}<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>`;
}

function renderRecentPicker() {
  const section = el("recent-picker");
  const grid = el("product-grid");
  if (!section || !grid) return;
  const seen = new Set();
  const items = [];
  for (const rec of cachedRecalls) {
    const name = String(rec?.product_name || "").trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    items.push(rec);
    if (items.length >= 6) break;
  }
  grid.textContent = "";
  if (!items.length) {
    section.classList.add("hidden");
    return;
  }
  section.classList.remove("hidden");
  for (const rec of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "product-card";
    btn.setAttribute("aria-pressed", "false");
    const recIcon = document.createElement("span");
    recIcon.className = "rec-icon";
    recIcon.setAttribute("aria-hidden", "true");
    recIcon.innerHTML = categoryIconSvg(rec.category);
    const name = document.createElement("b");
    name.textContent = rec.product_name;
    const detail = document.createElement("span");
    detail.className = "p-detail";
    detail.textContent = [rec.agency, rec.hazard_substance].filter(Boolean).join(" · ");
    btn.append(recIcon, name, detail);
    btn.addEventListener("click", () => {
      if (el("input-name")) el("input-name").value = rec.product_name || "";
      if (el("input-reg")) el("input-reg").value = rec.registration_no || "";
      if (el("input-batch")) el("input-batch").value = rec.batch_no || "";
      lastInputSource = "typed";
      renderLabelReview();
      switchTab("scanner");
      runDeterministicMatch({
        product_name: rec.product_name || "",
        registration_no: rec.registration_no || "",
        batch_no: rec.batch_no || "",
      });
    });
    grid.appendChild(btn);
  }
}

async function checkCabinetAll() {
  const list = getCabinet();
  if (!list.length) {
    showToast(translate("no_save_first", "Save a product first to check your cabinet."));
    return;
  }
  let flagged = 0;
  for (const item of list) {
    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...item, lang: currentLang }),
      });
      const data = await res.json();
      item.last_verdict = data.verdict;
      if (data.verdict === "RED" || data.verdict === "AMBER") flagged += 1;
    } catch {
      const data = offlineMatch(item, cachedRecalls);
      item.last_verdict = data.verdict;
      if (data.verdict === "RED" || data.verdict === "AMBER") flagged += 1;
    }
  }
  setCabinet(list);
  recordStat("checks", list.length);
  checkWatchlistAlerts({ silent: true });
  showToast(flagged > 0
    ? `${translate("alert_prefix", "Alert:")} ${flagged} ${translate("items_matched", "item(s) matched an active recall.")}`
    : translate("no_active_recalls", "Checked all items. No active recalls found."));
}

/* --- A2UI HELPER CHAT --- */
function scrollChatToBottom(feed) {
  requestAnimationFrame(() => {
    feed.scrollTop = feed.scrollHeight;
  });
}

function scrollChatToTurn(feed, turn) {
  requestAnimationFrame(() => {
    const feedRect = feed.getBoundingClientRect();
    const turnRect = turn.getBoundingClientRect();
    if (turnRect.height > feed.clientHeight - 8) {
      const turnTop = turnRect.top - feedRect.top + feed.scrollTop;
      feed.scrollTop = Math.max(0, turnTop - 8);
    } else {
      feed.scrollTop = feed.scrollHeight;
    }
  });
}

function appendUserBubble(text) {
  const feed = el("chat-feed");
  if (!feed) return;
  const div = document.createElement("div");
  div.className = "chat-user-msg";
  div.textContent = text;
  feed.appendChild(div);
  scrollChatToBottom(feed);
}

function extractSurfaceText(messages) {
  const dataModel = new Map();
  const parts = [];
  for (const msg of messages || []) {
    if (Array.isArray(msg?.dataModelUpdate?.contents)) {
      for (const entry of msg.dataModelUpdate.contents) {
        if (entry?.key && entry.valueString !== undefined) {
          dataModel.set(entry.key, entry.valueString);
        }
      }
    }
    if (Array.isArray(msg?.surfaceUpdate?.components)) {
      for (const item of msg.surfaceUpdate.components) {
        const value = item?.component?.Text?.text;
        if (!value) continue;
        let text = "";
        if (typeof value === "string") text = value;
        else if (typeof value.literalString === "string") text = value.literalString;
        else if (typeof value.path === "string") {
          text = String(dataModel.get(value.path.replace(/^\//, "")) || "");
        }
        if (text) parts.push(text);
      }
    }
  }
  return parts.join(" ").slice(0, 900);
}

async function sendA2uiChat(message, action = null, options = {}) {
  const feed = el("chat-feed");
  if (!feed) return;

  const history = chatHistory.slice(-8);
  if (message && message !== "help" && options.echo !== false) {
    appendUserBubble(message);
    chatHistory.push({ role: "user", content: message });
    if (chatHistory.length > 16) chatHistory = chatHistory.slice(-16);
  }

  const typing = document.createElement("p");
  typing.className = "helper-pending working-status";
  typing.setAttribute("data-working", "");
  typing.textContent = translate("checking", "Checking…");
  feed.appendChild(typing);
  scrollChatToBottom(feed);
  feed.setAttribute("aria-busy", "true");

  try {
    const res = await fetch("/api/a2ui/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message,
        action,
        lang: currentLang,
        history,
        profile: currentProfileRole(),
      }),
    });
    if (!res.ok) throw new Error(`Helper returned HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data.messages) || !data.messages.length) {
      throw new Error(translate("helper_empty_reply", "Helper returned an empty reply"));
    }
    typing.remove();

    const turn = document.createElement("div");
    turn.className = "chat-bot-turn";
    turn.appendChild(renderA2uiSurface(data.messages, handleA2uiAction));
    feed.appendChild(turn);

    const replyText = extractSurfaceText(data.messages);
    if (replyText) {
      chatHistory.push({ role: "assistant", content: replyText });
      if (chatHistory.length > 16) chatHistory = chatHistory.slice(-16);
      if (
        voicePrefs.autoRead &&
        (action || (message && message !== "help")) &&
        !options.silent
      ) {
        setTimeout(() => speakText(replyText), 450);
      }
    }
    scrollChatToTurn(feed, turn);
  } catch (err) {
    typing.remove();
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "retry-note";
    retry.textContent = translate("helper_retry", "Helper unavailable. Tap to retry.");
    retry.addEventListener("click", () => {
      retry.remove();
      sendA2uiChat(message, action, { echo: false });
    });
    feed.appendChild(retry);
    scrollChatToBottom(feed);
    console.warn("A2UI helper request failed:", err);
  } finally {
    feed.removeAttribute("aria-busy");
  }
}

function handleA2uiAction(action) {
  const ctx = action?.context || {};
  switch (action?.name) {
    case "run_match":
      switchTab("scanner");
      runDeterministicMatch({
        product_name: ctx.product_name || "",
        registration_no: ctx.registration_no || "",
        batch_no: ctx.batch_no || "",
      });
      break;
    case "speak_text":
      speakText(ctx.text || "");
      break;
    case "share_family":
      shareFamilyWarning(ctx.text || "", ctx.title || translate("official_recall_alert", "Official Recall Alert"));
      break;
    case "save_cabinet":
      saveToCabinet(ctx);
      break;
    case "open_url":
      {
        const target = safeExternalUrl(ctx.url || "");
        if (target) window.open(target, "_blank", "noopener,noreferrer");
      }
      break;
    case "open_tab":
      switchTab(ctx.tab || "scanner");
      break;
    case "send_prompt":
      if (ctx.message) sendA2uiChat(ctx.message);
      break;
    case "triage_used":
    case "triage_unused":
      sendA2uiChat(null, action);
      break;
    default:
      sendA2uiChat(null, action);
  }
}

/* --- FORWARDED MESSAGE CHECKER --- */
const CLAIM_LABELS = {
  VERIFIED: "Matches official recall",
  PARTIAL: "Official recall found — details differ",
  UNVERIFIED: "No official match found",
  NOT_A_RECALL_CLAIM: "Not a recall claim",
};
const CLAIM_KEYS = {
  VERIFIED: "cv_verified",
  PARTIAL: "cv_partial",
  UNVERIFIED: "cv_unverified",
  NOT_A_RECALL_CLAIM: "cv_not_claim",
};

function renderClaimResult(result) {
  const container = el("claim-result");
  if (!container) return;
  lastClaimResult = result;
  const dict = UI_STRINGS[currentLang] || UI_STRINGS.en;
  const label = translate(CLAIM_KEYS[result.verdict], CLAIM_LABELS[result.verdict] || result.verdict);
  const record = result.matched_record;
  const claimSourceUrl = record ? safeExternalUrl(record.official_source_url || "") : "";
  const aiAssisted = String(result.source || "").startsWith("groq:");
  const manifest = result.manifest_id || dataMeta?.manifest_id;
  const trustLine = [
    aiAssisted
      ? translate("chip_message_analysis", "Message analysis")
      : translate("chip_rule_based", "Rule-based check"),
    translate("chip_claim_checked", "Claim checked"),
    record ? record.agency : translate("chip_no_match", "No official match"),
    manifest
      ? `${translate("passport_snapshot", "Snapshot")} ${String(manifest).slice(-10)}`
      : translate("chip_legacy", "Legacy registry"),
  ].filter(Boolean).join(" · ");
  container.className = `claim-result ${escapeHtml(result.verdict)}`;
  container.innerHTML = `
    <div class="trust-ribbon" aria-label="${escapeHtml(translate("claim_evidence_aria", "Claim evidence status"))}">${escapeHtml(trustLine)}</div>
    <span class="claim-verdict ${escapeHtml(result.verdict)}">${escapeHtml(label)}</span>
    <h2>${escapeHtml(result.title)}</h2>
    <p class="claim-copy">${escapeHtml(result.explanation)}</p>
    ${
      record
        ? `<div class="meta-box">
            <strong>${escapeHtml(translate("source_provenance", "Source provenance"))}</strong><br/>
            ${escapeHtml(record.agency)} · ${escapeHtml(record.country_code || translate("country_not_stated", "Country not stated"))} · ${escapeHtml(translate("notice_date", "notice date"))} ${escapeHtml(record.recall_date || translate("not_stated", "Not stated"))}<br/>
            ${escapeHtml(translate("hazard_label", "Hazard:"))} ${escapeHtml(record.hazard_substance || translate("not_stated", "Not stated"))}<br/>
            ${escapeHtml(translate("matched_fields_label", "Matched fields:"))} ${escapeHtml(translate("reg_short", "registration"))} ${escapeHtml(record.registration_no || translate("not_listed", "Not listed"))} · ${escapeHtml(translate("batch_short", "batch"))} ${escapeHtml(record.batch_no || translate("not_listed", "Not listed"))}<br/>
            ${
              claimSourceUrl
                ? `<a href="${escapeHtml(claimSourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(
                    dict.claim_official || "Official notice"
                  )}</a>`
                : escapeHtml(dict.official_source_unavailable || "Official source link unavailable")
            }
          </div>`
        : ""
    }
    <details class="quiet-details">
      <summary>${escapeHtml(dict.claim_extracted || "Text checked")}</summary>
      <div class="claim-extracted">${escapeHtml(result.extracted_text || "")}</div>
    </details>
    <div class="verdict-actions">
      ${
        record
          ? `<button class="btn-green" type="button" data-claim-action="check">${escapeHtml(
              dict.claim_check_product || "Open full check"
            )}</button>`
          : ""
      }
      <button class="btn-outline" type="button" data-claim-action="share">${escapeHtml(
        dict.claim_share || "Copy correction"
      )}</button>
      <button class="btn-outline" type="button" data-claim-action="speak">${escapeHtml(
        dict.btn_speak || "Read aloud"
      )}</button>
    </div>
    <p class="result-safety-footer">${escapeHtml(translate("claim_safety_footer", "Safety note: a missing match is not proof of safety. Verify the official notice and follow local health guidance. RecallRadar is a bounded ASEAN pilot, not a national or global registry."))}</p>`;

  outcomeClaimContext = {
    mountId: "claim-outcome-report-slot",
    context: "ClaimCheck",
    sourceRecordId: record?.id,
  };
  el("claim-outcome-btn")?.classList.toggle("hidden", !record && !result);

  container.querySelectorAll("[data-claim-action]").forEach((button) => {
    button.addEventListener("click", () => {
      const action = button.dataset.claimAction;
      if (action === "share") {
        shareFamilyWarning(result.share_correction || result.explanation, "RecallRadar correction");
      } else if (action === "speak") {
        speakText(`${result.title}. ${result.explanation}`);
      } else if (action === "check") {
        const rec = result.matched_record;
        if (!rec) return;
        switchTab("scanner");
        runDeterministicMatch({
          product_name: rec.product_name,
          registration_no: rec.registration_no,
          batch_no: rec.batch_no,
        });
      }
    });
  });
  container.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

/* --- COMMUNITY COUNTERFEIT SIGNALS (votes from people's scans) --- */

const COMMUNITY_FLAG_TYPE_KEYS = {
  suspected_counterfeit: "flag_counterfeit",
  packaging_mismatch: "flag_packaging",
  batch_not_listed: "flag_batch",
  seller_claim: "flag_seller",
};

const COMMUNITY_VOTE_KEYS = {
  counterfeit: "community_vote_counterfeit",
  saw_same: "community_vote_saw",
  genuine: "community_vote_genuine",
};

function communityFlagTypeLabel(flagType) {
  const key = COMMUNITY_FLAG_TYPE_KEYS[flagType];
  return key ? translate(key, flagType) : flagType;
}

function communityVoteLabel(vote) {
  const key = COMMUNITY_VOTE_KEYS[vote];
  return key ? translate(key, vote) : vote;
}

function safeTrimmedText(value, max = 200) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function renderCommunityFlags() {
  const list = el("community-list");
  if (!list) return;
  list.replaceChildren();
  for (const flag of communityFlags) {
    const card = document.createElement("article");
    card.className = "community-card";

    const head = document.createElement("div");
    head.className = "community-card-head";
    const title = document.createElement("strong");
    title.textContent = safeTrimmedText(flag.product_name || flag.registration_no || "", 160);
    head.append(title);
    const badge = document.createElement("span");
    const official = flag.official || {};
    badge.className = `community-badge ${official.on_official_list ? "is-official" : "is-community"}`;
    badge.textContent = official.on_official_list
      ? translate("community_official_on", "On the official recall list")
      : translate("community_official_off", "Not on the official list");
    head.append(badge);
    card.append(head);

    const metaParts = [];
    if (flag.registration_no) metaParts.push(`${translate("reg_short", "registration")} ${safeTrimmedText(flag.registration_no, 80)}`);
    if (flag.batch_no) metaParts.push(`${translate("batch_short", "batch")} ${safeTrimmedText(flag.batch_no, 80)}`);
    metaParts.push(communityFlagTypeLabel(flag.flag_type));
    metaParts.push(relativeTime(flag.created_at_unix));
    const meta = document.createElement("p");
    meta.className = "community-meta";
    meta.textContent = metaParts.join(" · ");
    card.append(meta);

    const votes = flag.votes || {};
    const counts = {
      counterfeit: Number(votes.counterfeit || 0),
      saw_same: Number(votes.saw_same || 0),
      genuine: Number(votes.genuine || 0),
    };
    const total = counts.counterfeit + counts.saw_same + counts.genuine;
    const tally = document.createElement("p");
    tally.className = "community-tally";
    tally.textContent = `${total} ${translate("votes_word", "votes")}`;
    card.append(tally);

    const mine = communityVotes[flag.id];
    const actions = document.createElement("div");
    actions.className = "community-actions";
    for (const vote of ["counterfeit", "saw_same", "genuine"]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn-outline community-vote-btn";
      button.dataset.communityVote = vote;
      button.dataset.flagId = flag.id;
      button.textContent = `${communityVoteLabel(vote)} (${counts[vote]})`;
      button.disabled = Boolean(mine);
      button.setAttribute("aria-pressed", String(mine === vote));
      if (mine === vote) button.classList.add("is-mine");
      actions.append(button);
    }
    card.append(actions);

    if (mine) {
      const yours = document.createElement("p");
      yours.className = "community-mine";
      yours.textContent = `${translate("community_your_vote", "Your vote:")} ${communityVoteLabel(mine)}`;
      card.append(yours);
    }

    const officialUrl = official.official_source_url || "";
    if (official.on_official_list && officialUrl.startsWith("https://")) {
      const link = document.createElement("a");
      link.href = officialUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "text-action community-official-link";
      link.textContent = translate("open_notice", "View official notice");
      card.append(link);
    }

    list.append(card);
  }
  const empty = el("community-empty");
  if (empty) empty.classList.toggle("hidden", communityFlags.length > 0);
}

async function loadCommunityFlags() {
  const status = el("community-status");
  try {
    const response = await fetch("/api/community-flags", { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`community flags ${response.status}`);
    const data = await response.json();
    communityFlags = Array.isArray(data.flags) ? data.flags : [];
    try {
      localStorage.setItem(COMMUNITY_CACHE_KEY, JSON.stringify(communityFlags));
    } catch {
      // Cache is best-effort for offline display.
    }
  } catch {
    try {
      const cached = JSON.parse(localStorage.getItem(COMMUNITY_CACHE_KEY) || "[]");
      communityFlags = Array.isArray(cached) ? cached : [];
    } catch {
      communityFlags = [];
    }
    if (status && !communityFlags.length) {
      status.textContent = translate("community_load_fail", "Could not load community flags.");
    }
  }
  renderCommunityFlags();
}

async function postCommunityVote(flagId, vote) {
  const response = await fetch(`/api/community-flags/${encodeURIComponent(flagId)}/votes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ vote, language: currentLang }),
  });
  if (!response.ok) throw new Error(`community vote ${response.status}`);
  return response.json();
}

async function submitCommunityFlag(event) {
  event.preventDefault();
  const status = el("community-status");
  const productName = safeTrimmedText(el("community-name")?.value || "", 160);
  const registrationNo = safeTrimmedText(el("community-reg")?.value || "", 80);
  const batchNo = safeTrimmedText(el("community-batch")?.value || "", 80);
  const flagType = el("community-reason")?.value || "suspected_counterfeit";
  if (!productName && !registrationNo) {
    const message = translate("community_need_product", "Add the product name or registration number first.");
    if (status) status.textContent = message;
    showToast(message);
    el("community-name")?.focus();
    return;
  }
  try {
    const response = await fetch("/api/community-flags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product_name: productName,
        registration_no: registrationNo,
        batch_no: batchNo,
        flag_type: flagType,
        language: currentLang,
      }),
    });
    if (!response.ok) throw new Error(`community flag ${response.status}`);
    const data = await response.json();
    const flagId = data.flag_id || data.flag?.id;
    if (flagId && !communityVotes[flagId]) {
      try {
        await postCommunityVote(flagId, "counterfeit");
        communityVotes[flagId] = "counterfeit";
        saveCommunityVotesRecord();
      } catch {
        // The flag itself was shared; a failed starter vote is not fatal.
      }
    }
    if (status) status.textContent = translate("community_shared_ok", "Flag shared. Thank you — it now appears in the community list.");
    showToast(translate("community_shared_ok", "Flag shared. Thank you — it now appears in the community list."));
    await loadCommunityFlags();
  } catch {
    const message = translate("community_shared_fail", "Could not share this flag. Try again when connected.");
    if (status) status.textContent = message;
    showToast(message);
  }
}

async function runClaimCheck() {
  const input = el("claim-input");
  const submit = el("claim-submit");
  if (submit?.disabled) return;
  const text = (input?.value || "").trim();
  if (!text && !claimImageBase64) {
    showToast(translate("claim_need_input", "Paste a message or upload a screenshot first."));
    input?.focus();
    return;
  }
  const originalLabel = submit?.textContent || translate("claim_submit", "Check message");
  if (submit) {
    submit.disabled = true;
    submit.classList.add("working-status");
    submit.setAttribute("data-working", "");
    submit.setAttribute("aria-busy", "true");
    submit.textContent = (UI_STRINGS[currentLang] || UI_STRINGS.en).claim_reading || "Reading message…";
  }
  try {
    const res = await fetch("/api/verify-claim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        image_base64: claimImageBase64,
        mime_type: claimImageMime,
        lang: currentLang,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || translate("claim_failed", "Could not check this message."));
    }
    recordStat("claims");
    renderClaimResult(data);
    if (el("tab-rumor").classList.contains("active")) {
      el("claim-result").focus();
      guideAttention(el("claim-result"));
    }
  } catch (error) {
    showToast(error.message || translate("claim_failed_retry", "Could not check this message. Try again."));
  } finally {
    if (submit) {
      submit.disabled = false;
      submit.removeAttribute("data-working");
      submit.setAttribute("aria-busy", "false");
      submit.textContent = originalLabel;
    }
  }
}

/* --- VOICE INPUT (HOLD-TO-TALK) --- */
function startVoiceInput() {
  const btn = el("btn-voice-in");
  if (activeRecognition) return;

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    showToast(translate("voice_unsupported", "Voice input requires Chrome, Edge, or Safari on HTTPS/localhost."));
    return;
  }

  try {
    const rec = new SR();
    activeRecognition = rec;
    rec.lang = TTS_LOCALE[currentLang] || "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    if (btn) btn.textContent = translate("voice_listening", "Listening…");
    showToast(translate("voice_listening_toast", "Listening… release to stop."));

    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        el("chat-input").value = transcript;
        sendA2uiChat(transcript);
      }
    };
    rec.onerror = (event) => {
      if (event.error === "not-allowed") {
        showToast(translate("mic_blocked", "Microphone blocked. Allow mic permission in your browser bar."));
      } else if (event.error !== "aborted") {
        showToast(`${translate("mic_unclear", "Could not hear clearly")} (${event.error}). ${translate("mic_retry", "Try again or tap a button.")}`);
      }
    };
    rec.onend = () => {
      activeRecognition = null;
      recognitionPointerHeld = false;
      if (btn) btn.textContent = UI_STRINGS[currentLang]?.btn_voice_in || "Speak";
    };
    rec.start();
  } catch {
    activeRecognition = null;
    showToast(translate("mic_start_failed", "Could not start microphone. Check browser permissions."));
  }
}

function stopVoiceInput() {
  if (activeRecognition) {
    activeRecognition.stop();
  }
}

function toggleVoiceInput() {
  if (activeRecognition) stopVoiceInput();
  else startVoiceInput();
}

/* --- OFFICIAL RECALL LIST --- */
let registryConnection = "unknown";

function renderConnectionStatus() {
  const banner = el("connection-status");
  const live = navigator.onLine && registryConnection === "live";
  banner.classList.toggle("hidden", live);
  if (live) return;
  const message = navigator.onLine ? translate("conn_unreachable", "Can’t reach the recall registry.") : translate("conn_offline", "You’re offline.");
  banner.textContent = cachedRecalls.length
    ? `${message} ${translate("conn_saved_yes", "Product checks use saved recall records.")}`
    : `${message} ${translate("conn_saved_no", "Product checks need a connection. Your Cabinet is still available.")}`;
}

async function loadRegistry({ append = false } = {}) {
  const params = new URLSearchParams();
  const q = el("filter-q")?.value.trim() || "";
  const agency = el("filter-agency")?.value || "";
  if (q) params.set("q", q);
  if (agency) params.set("agency", agency);
  params.set("limit", String(REGISTRY_PAGE_SIZE));
  const offset = append ? registryItems.length : 0;
  if (offset) params.set("offset", String(offset));

  registryAbort?.abort();
  const ctrl = new AbortController();
  registryAbort = ctrl;
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(`/api/recalls?${params}`, { signal: ctrl.signal });
    if (registryAbort !== ctrl) return;
    if (!res.ok) throw new Error(translate("registry_unavailable", "Registry unavailable"));
    const page = await res.json();
    if (!Array.isArray(page)) throw new Error(translate("registry_invalid", "Invalid registry response"));
    registryConnection = res.headers.has("X-RecallRadar-Cache") ? "cached" : "live";
    registryHasMore = page.length === REGISTRY_PAGE_SIZE;
    if (append) {
      const seen = new Set(registryItems.map((r) => r.id));
      registryItems = registryItems.concat(page.filter((r) => !seen.has(r.id)));
    } else {
      registryItems = page;
      if (!q && !agency) {
        // Cache only the first page locally; the full registry is far
        // too large for localStorage at 14k+ records.
        cachedRecalls = page;
        try {
          localStorage.setItem(CACHE_RECALLS_KEY, JSON.stringify(page));
          if (registryConnection === "live") localStorage.setItem(CACHE_RECALLS_META_KEY, String(Date.now()));
        } catch {}
      }
    }
  } catch {
    if (registryAbort !== ctrl) return;
    registryConnection = "cached";
    registryHasMore = false;
    try {
      const saved = JSON.parse(localStorage.getItem(CACHE_RECALLS_KEY) || "null");
      if (Array.isArray(saved)) cachedRecalls = saved;
    } catch {}
    if (!append) {
      registryItems = cachedRecalls.filter((item) =>
        (!agency || item.agency === agency)
        && (!q || [item.product_name, item.registration_no, item.batch_no, item.hazard_substance]
          .some((value) => value?.toLowerCase().includes(q.toLowerCase())))
      );
    }
  } finally {
    clearTimeout(timer);
  }
  const items = registryItems;
  renderConnectionStatus();
  renderRecentPicker();

  const countNode = el("registry-count");
  if (countNode) {
    const total = dataMeta?.record_count;
    countNode.textContent = registryConnection !== "live"
      ? `${translate("registry_saved_subset", "Saved subset — connect for the full registry.")} ${items.length} ${translate("registry_shown", "shown")}.`
      : `${items.length} ${translate("registry_shown", "shown")}${!q && !agency && total ? ` / ${total}` : registryHasMore ? "+" : ""}.`;
  }
  const moreBtn = el("registry-more");
  if (moreBtn) moreBtn.hidden = !registryHasMore || registryConnection !== "live";

  const container = el("registry-list");
  if (!container) return;
  if (!items.length) {
    container.textContent = registryConnection !== "live" && !cachedRecalls.length
      ? "No saved recall records are available."
      : "No matching recalls found.";
    return;
  }

  container.innerHTML = items
    .map(
      (r, idx) => {
        const officialUrl = safeExternalUrl(r.official_source_url);
        return `
      <div class="item-row RED">
        <div>
          <div class="item-name"><span class="registry-icon" aria-hidden="true">${categoryIconSvg(r.category)}</span>${escapeHtml(r.product_name)}</div>
          <div class="item-sub">${escapeHtml(r.agency)} · ${escapeHtml(r.hazard_substance)}</div>
          ${officialUrl ? `<a class="registry-source-link" href="${escapeHtml(officialUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml((UI_STRINGS[currentLang] || UI_STRINGS.en).claim_official || "Official notice")}</a>` : ""}
        </div>
        <div class="registry-actions">
          <button class="sample-chip reg-check-btn" data-idx="${idx}" type="button">Check</button>
          <button class="sample-chip reg-report-btn" data-report-idx="${idx}" type="button">Report issue</button>
        </div>
      </div>`
      }
    )
    .join("");

  container.querySelectorAll(".reg-check-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const r = items[Number(btn.dataset.idx)];
      switchTab("scanner");
      runDeterministicMatch({
        product_name: r.product_name,
        registration_no: r.registration_no,
        batch_no: r.batch_no,
      });
    });
  });
  container.querySelectorAll(".reg-report-btn").forEach((btn) => {
    btn.addEventListener("click", () => openRecordReport(items[Number(btn.dataset.reportIdx)]));
  });
}

/* --- EVENT WIRING --- */
document.querySelectorAll(".bnav").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

el("check-sources")?.addEventListener("click", () => switchTab("sources"));
el("btn-open-sources")?.addEventListener("click", () => {
  recordStat("source_coverage_opened");
  switchTab("sources");
});
el("btn-open-official")?.addEventListener("click", () => recordStat("official_notice_opened"));
el("btn-judge-demo")?.addEventListener("click", runSeededJudgeDemo);

el("btn-back-scan")?.addEventListener("click", () => {
  el("verdict-view")?.classList.add("hidden");
  el("scanner-home")?.classList.remove("hidden");
});

el("lang-select")?.addEventListener("change", (e) => {
  currentLang = e.target.value;
  savePrefs({ lang: currentLang });
  applyTranslations();
  renderProfileBar();
  renderImpact();
  renderAlerts();
  renderFreshness();
  renderCoverage();
  if (lastMatchResult && !el("verdict-view")?.classList.contains("hidden")) {
    runDeterministicMatch(lastMatchResult.extracted_input, { count: false, speak: false });
  }
  if (el("chat-feed")) {
    el("chat-feed").innerHTML = "";
    chatHistory = [];
    sendA2uiChat("help", null, { silent: true });
  }
});

function setLargeText(enabled) {
  document.documentElement.classList.toggle("large-text", enabled);
  const button = el("text-size-toggle");
  button.setAttribute("aria-pressed", String(enabled));
  button.textContent = enabled ? "A−" : "A+";
}

el("text-size-toggle")?.addEventListener("click", () => {
  const enabled = !document.documentElement.classList.contains("large-text");
  setLargeText(enabled);
  savePrefs({ largeText: enabled });
});

el("freshness-badge")?.addEventListener("click", () => switchTab("sources"));
el("refresh-source-data")?.addEventListener("click", refreshSourceData);
el("record-report-form")?.addEventListener("submit", submitRecordReport);
el("record-report-close")?.addEventListener("click", () => el("record-report-dialog")?.close());
el("profile-select")?.addEventListener("click", openProfileDialog);
el("profile-manage")?.addEventListener("click", openProfileDialog);
el("profile-close")?.addEventListener("click", () => el("profile-dialog")?.close());

const WELCOME_SEEN_KEY = "recallradar_welcome_seen_v1";
function welcomeSeen() {
  try {
    return localStorage.getItem(WELCOME_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}
function markWelcomeSeen() {
  try {
    localStorage.setItem(WELCOME_SEEN_KEY, "1");
  } catch {}
}
function showWelcomeDialog() {
  const dialog = el("welcome-dialog");
  if (dialog && !dialog.open && dialog.showModal) dialog.showModal();
}
el("welcome-start")?.addEventListener("click", () => el("welcome-dialog")?.close());
el("welcome-close")?.addEventListener("click", () => el("welcome-dialog")?.close());
el("welcome-dialog")?.addEventListener("close", markWelcomeSeen);
el("btn-welcome")?.addEventListener("click", showWelcomeDialog);

// Trust photo cards must never show a broken image (e.g. offline before
// the service worker has precached them): remove the card instead.
document
  .querySelectorAll(".tab-photo-card img, .cabinet-photo-card img")
  .forEach((img) => {
    const hideCard = () => img.closest("figure")?.remove();
    if (img.complete && img.naturalWidth === 0) hideCard();
    else img.addEventListener("error", hideCard, { once: true });
  });
el("profile-add-btn")?.addEventListener("click", addProfile);
el("profile-dialog")?.addEventListener("close", () => {
  renderProfileBar();
  updateProfileCaution();
});

const heroSlides = [...document.querySelectorAll("[data-hero-slide]")];
const heroDots = [...document.querySelectorAll("[data-hero-dot]")];
let heroIndex = 0;
function showHero(index) {
  if (!heroSlides.length) return;
  heroIndex = (index + heroSlides.length) % heroSlides.length;
  heroSlides.forEach((slide, i) => slide.classList.toggle("is-active", i === heroIndex));
  heroDots.forEach((dot, i) => {
    dot.classList.toggle("is-active", i === heroIndex);
    dot.setAttribute("aria-selected", String(i === heroIndex));
  });
}
heroDots.forEach((dot, index) => dot.addEventListener("click", () => showHero(index)));
el("hero-scan-action")?.addEventListener("click", () => el("camera-input")?.click());
el("hero-type-action")?.addEventListener("click", () => el("input-name")?.focus());
el("hero-community-action")?.addEventListener("click", () => switchTab("rumor"));
if (heroSlides.length) showHero(0);

function runHomeSearch(focusAgency) {
  const query = (el("home-search")?.value || "").trim();
  switchTab("cabinet");
  const browse = document.querySelector(".recalls-section");
  if (browse) browse.open = true;
  if (!focusAgency && query) {
    const filter = el("filter-q");
    if (filter) {
      filter.value = query;
      filter.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }
  (focusAgency ? el("filter-agency") : el("filter-q"))?.focus();
  browse?.scrollIntoView({ block: "start" });
}
el("home-search-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  runHomeSearch(false);
});
el("home-filter-btn")?.addEventListener("click", () => runHomeSearch(true));
el("btn-settings")?.addEventListener("click", () => {
  switchTab("cabinet");
  const settings = el("cabinet-settings");
  if (settings) settings.open = true;
  settings?.scrollIntoView({ block: "start" });
});

const CATEGORY_PAGES = {
  drugs: {
    match: ["medicine", "drug", "pharmaceutical"],
    img: "/images/people/pharmacy.jpg",
    w: 675,
    h: 1200,
  },
  food: {
    match: ["food"],
    img: "/images/people/market-vendor.jpg",
    w: 1000,
    h: 666,
  },
  cosmetics: {
    match: ["cosmetic"],
    img: "/images/people/cosmetics.jpg",
    w: 1000,
    h: 667,
  },
  devices: {
    match: ["medical device", "device"],
    img: "/images/people/medical-device.jpg",
    w: 1000,
    h: 666,
  },
};

function categoryMatches(category, key) {
  const value = String(category || "").toLowerCase();
  return (CATEGORY_PAGES[key]?.match || []).some((part) => value.includes(part));
}

function flagCategory(flag) {
  const recordId = flag.official?.record_id;
  const record = recordId
    ? cachedRecalls.find((item) => item.id === recordId)
    : cachedRecalls.find((item) => item.product_name === flag.product_name);
  return record?.category || "";
}

async function openCategory(key) {
  const meta = CATEGORY_PAGES[key];
  const dialog = el("category-dialog");
  if (!meta || !dialog) return;
  el("cat-title").textContent = translate(`cat_${key}`, key);
  const img = el("cat-photo");
  img.src = meta.img;
  img.width = meta.w;
  img.height = meta.h;
  img.alt = "";
  el("cat-caption").textContent = translate(`cat_${key}_caption`, "");
  const flags = communityFlags.filter((flag) => categoryMatches(flagCategory(flag), key));
  let recalls = cachedRecalls.filter((record) => categoryMatches(record.category, key));
  try {
    const serverCategory = {
      drugs: "Medicine",
      food: "Food",
      cosmetics: "Cosmetic",
      devices: "Medical Devices",
    }[key];
    const res = await fetch(
      `/api/recalls?category=${encodeURIComponent(serverCategory)}&limit=200`
    );
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) recalls = data;
    }
  } catch {}
  el("cat-stats").textContent = `${recalls.length}${recalls.length >= 200 ? "+" : ""} ${translate("cat_alerts_word", "official alerts")} · ${flags.length} ${translate("cat_flags_word", "community flags")}`;

  const recallsBox = el("cat-recalls");
  recallsBox.textContent = "";
  if (!recalls.length) {
    const note = document.createElement("p");
    note.className = "muted-note";
    note.textContent = translate("cat_no_recalls", "");
    recallsBox.appendChild(note);
  } else {
    for (const record of recalls.slice(0, 3)) {
      const row = document.createElement("div");
      row.className = "item-row";
      const body = document.createElement("div");
      const name = document.createElement("div");
      name.className = "item-name";
      name.textContent = record.product_name;
      const sub = document.createElement("div");
      sub.className = "item-sub";
      sub.textContent = [record.agency, record.recall_date].filter(Boolean).join(" · ");
      body.append(name, sub);
      const url = safeExternalUrl(record.official_source_url || "");
      if (url) {
        const link = document.createElement("a");
        link.className = "registry-source-link";
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = translate("open_notice", "Official notice");
        body.appendChild(link);
      }
      row.appendChild(body);
      recallsBox.appendChild(row);
    }
  }

  const flagsBox = el("cat-flags");
  flagsBox.textContent = "";
  if (!flags.length) {
    const note = document.createElement("p");
    note.className = "muted-note";
    note.textContent = translate("cat_no_flags", "");
    flagsBox.appendChild(note);
  } else {
    for (const flag of flags.slice(0, 3)) {
      const row = document.createElement("div");
      row.className = "item-row";
      const body = document.createElement("div");
      const name = document.createElement("div");
      name.className = "item-name";
      name.textContent = flag.product_name;
      const sub = document.createElement("div");
      sub.className = "item-sub";
      sub.textContent = [flag.flag_type, flag.registration_no, flag.batch_no]
        .filter(Boolean)
        .join(" · ");
      body.append(name, sub);
      row.appendChild(body);
      flagsBox.appendChild(row);
    }
  }

  if (!dialog.open && dialog.showModal) dialog.showModal();
}

document
  .querySelectorAll("[data-category]")
  .forEach((button) =>
    button.addEventListener("click", () => {
      window.location.href = "/category.html?c=" + encodeURIComponent(button.dataset.category);
    })
  );
el("category-close")?.addEventListener("click", () => el("category-dialog")?.close());
el("cat-check-btn")?.addEventListener("click", () => {
  el("category-dialog")?.close();
  switchTab("scanner");
  el("input-name")?.focus();
});
el("cat-community-btn")?.addEventListener("click", () => {
  el("category-dialog")?.close();
  switchTab("rumor");
});
el("cat-see-all")?.addEventListener("click", () => {
  switchTab("cabinet");
  const browse = document.querySelector(".recalls-section");
  if (browse) browse.open = true;
  browse?.scrollIntoView({ block: "start" });
});

document
  .querySelectorAll("[data-back-check]")
  .forEach((button) =>
    button.addEventListener("click", () => {
      switchTab("scanner");
      window.scrollTo({ top: 0 });
    })
  );

el("alerts-toggle")?.addEventListener("click", openAlertsPanel);
el("alerts-bell")?.addEventListener("click", openAlertsPanel);
el("alerts-close")?.addEventListener("click", closeAlertsPanel);
el("alerts-backdrop")?.addEventListener("click", closeAlertsPanel);
el("alerts-mark-read")?.addEventListener("click", markAllAlertsRead);
el("alerts-rescan")?.addEventListener("click", () => checkWatchlistAlerts());
el("btn-scan-alerts")?.addEventListener("click", () => checkWatchlistAlerts());
el("watchlist-auto-check")?.addEventListener("change", (event) => {
  setAutomaticAlertsEnabled(Boolean(event.target.checked));
});

el("impact-reset")?.addEventListener("click", () => {
  localStorage.removeItem(STATS_KEY);
  renderImpact();
  showToast(translate("impact_reset_done", "Impact counters reset on this device."));
});


for (const [, id] of LABEL_FIELDS) {
  el(id).addEventListener("input", () => {
    if (lastInputSource === "photo") lastInputSource = "photo-edited";
    if (attentionTarget === el(id)) guideAttention(null);
    renderLabelReview();
  });
}


el("match-form")?.addEventListener("submit", (e) => {
  e.preventDefault();
  runDeterministicMatch({
    product_name: el("input-name").value,
    registration_no: el("input-reg").value,
    batch_no: el("input-batch").value,
  });
});

el("camera-input")?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file || productCheckBusy) return;
  setProductCheckBusy("scan");
  showWork("ocr-status", translate("photo_preparing", "Preparing the photo…"), true);
  try {
    const { dataUrl, mime } = await fileToBase64Jpeg(file);
    showWork("ocr-status", translate("label_reading", "Reading the label…"), true);
    const res = await fetch("/api/label-fields", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_base64: dataUrl, mime_type: mime, lang: currentLang }),
    });
    const data = await res.json();
    if (!res.ok) {
      showWork("ocr-status", data.error || translate("photo_read_failed", "Could not read photo."));
      guideAttention(el("ocr-status"));
      el("match-form").classList.remove("hidden");
      reviewingLabel = true;
      renderLabelReview();
      return;
    }
    showWork("ocr-status", "");
    for (const [key, id] of LABEL_FIELDS) el(id).value = data[key]?.trim() || "";
    lastInputSource = "photo";
    reviewingLabel = true;
    renderLabelReview();
    el("match-form").classList.remove("hidden");
    if (el("tab-scanner").classList.contains("active")) {
      el("label-review").focus();
      const next = !el("input-name").value && !el("input-reg").value
        ? el("input-name")
        : !el("input-batch").value ? el("input-batch") : el("btn-match-submit");
      guideAttention(next);
    }
  } catch {
    showWork("ocr-status", translate("photo_read_retry", "Could not read the photo. Try another photo or enter the label below."));
    guideAttention(el("ocr-status"));
    el("match-form").classList.remove("hidden");
    reviewingLabel = true;
    renderLabelReview();
  } finally {
    setProductCheckBusy(null);
  }
});

document.querySelectorAll("[data-result-tab-target]").forEach((button) => {
  button.addEventListener("click", () => setResultTab(button.dataset.resultTabTarget));
});

el("btn-explain-result")?.addEventListener("click", explainResult);
el("explain-close")?.addEventListener("click", () => el("explain-dialog")?.close());

el("btn-speak")?.addEventListener("click", () => speakText(lastSpeakText, lastSpeakLang));

el("btn-report-product")?.addEventListener("click", () => {
  const src = lastMatchResult?.extracted_input || {};
  if (el("community-name")) {
    el("community-name").value =
      src.product_name || el("verdict-product")?.textContent?.trim() || "";
  }
  if (el("community-reg")) el("community-reg").value = src.registration_no || "";
  if (el("community-batch")) el("community-batch").value = src.batch_no || "";
  switchTab("rumor");
  el("community-reason")?.focus();
});
el("btn-share-family")?.addEventListener("click", () => {
  if (lastMatchResult?.matched_record) {
    shareFamilyWarning(
      buildFamilyShareText(lastMatchResult.matched_record),
      `${translate("alert_share_title", "Recall Alert:")} ${lastMatchResult.matched_record.product_name}`
    );
    noteEscalationStep("action_started");
  }
});

el("btn-export-passport")?.addEventListener("click", exportLocalEvidencePassport);

el("btn-already-used")?.addEventListener("click", () => {
  if (lastMatchResult?.matched_record) {
    noteEscalationStep("action_started");
    switchTab("helper");
    sendA2uiChat(null, {
      name: "triage_used",
      context: { record_id: lastMatchResult.matched_record.id },
    });
  }
});

el("btn-save-cabinet")?.addEventListener("click", () => {
  saveToCabinet(
    lastMatchResult?.extracted_input || {
        product_name: el("input-name")?.value,
        registration_no: el("input-reg")?.value,
        batch_no: el("input-batch")?.value,
      }
  );
});

el("btn-clear-local-data")?.addEventListener("click", clearLocalData);
el("btn-passport")?.addEventListener("click", createEvidencePassport);

el("btn-edit-fields")?.addEventListener("click", () => {
  const input = lastMatchResult?.extracted_input || {};
  if (el("input-name")) el("input-name").value = input.product_name || "";
  if (el("input-reg")) el("input-reg").value = input.registration_no || "";
  if (el("input-batch")) el("input-batch").value = input.batch_no || "";
  if (lastInputSource === "photo") lastInputSource = "photo-edited";
  reviewingLabel = false;
  renderLabelReview();
  el("match-form")?.classList.remove("hidden");
  switchTab("scanner");
  el("input-name")?.focus();
  el("match-form")?.scrollIntoView({ block: "center", behavior: "smooth" });
});

el("btn-goto-rumor")?.addEventListener("click", () => switchTab("rumor"));
el("btn-sample-label")?.addEventListener("click", loadSampleLabel);

const voiceButton = el("btn-voice-in");
if (voiceButton) {
  voiceButton.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    recognitionPointerHeld = true;
    startVoiceInput();
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach((eventName) => {
    voiceButton.addEventListener(eventName, () => {
      if (!recognitionPointerHeld) return;
      recognitionPointerHeld = false;
      stopVoiceInput();
    });
  });
  voiceButton.addEventListener("click", (event) => {
    if (event.detail === 0) toggleVoiceInput();
  });
  voiceButton.addEventListener("contextmenu", (event) => event.preventDefault());
}

el("voice-auto")?.addEventListener("change", (event) => {
  voicePrefs.autoRead = Boolean(event.target.checked);
  savePrefs({ autoRead: voicePrefs.autoRead });
  showToast(voicePrefs.autoRead ? "Auto-read is on." : "Auto-read is off.");
});

el("voice-rate")?.addEventListener("input", (event) => {
  voicePrefs.rate = Number(event.target.value) || 1;
  if (el("voice-rate-label")) el("voice-rate-label").textContent = `${voicePrefs.rate.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}×`;
  savePrefs({ speechRate: voicePrefs.rate });
});


el("claim-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  runClaimCheck();
});

el("outcome-manual-btn")?.addEventListener("click", () => {
  if (outcomeVerdictContext) showOutcomeReporter(outcomeVerdictContext);
});

el("claim-outcome-btn")?.addEventListener("click", () => {
  if (outcomeClaimContext) showOutcomeReporter(outcomeClaimContext);
});

el("community-form")?.addEventListener("submit", submitCommunityFlag);

el("community-use-scan")?.addEventListener("click", () => {
  const name = el("input-name")?.value || "";
  const reg = el("input-reg")?.value || "";
  const batch = el("input-batch")?.value || "";
  if (el("community-name")) el("community-name").value = name;
  if (el("community-reg")) el("community-reg").value = reg;
  if (el("community-batch")) el("community-batch").value = batch;
  if (!name && !reg) {
    showToast(translate("community_need_product", "Add the product name or registration number first."));
  }
});

el("community-list")?.addEventListener("click", async (event) => {
  const button = event.target.closest?.("[data-community-vote]");
  if (!button || button.disabled) return;
  const flagId = button.dataset.flagId;
  const vote = button.dataset.communityVote;
  if (!flagId || communityVotes[flagId]) return;
  try {
    await postCommunityVote(flagId, vote);
    communityVotes[flagId] = vote;
    saveCommunityVotesRecord();
    showToast(translate("community_vote_ok", "Vote recorded."));
    await loadCommunityFlags();
  } catch {
    showToast(translate("community_vote_fail", "Could not record your vote."));
  }
});

el("claim-image")?.addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  claimImageBase64 = null;
  claimImageName = "";
  if (el("claim-file-name")) el("claim-file-name").textContent = "";
  if (!file) return;
  try {
    const { dataUrl, mime } = await fileToBase64Jpeg(file, 1600);
    claimImageBase64 = dataUrl;
    claimImageMime = mime;
    claimImageName = file.name;
    if (el("claim-file-name")) {
      el("claim-file-name").textContent = `${translate("claim_attached", "Attached:")} ${file.name}`;
    }
  } catch {
    showToast(translate("screenshot_read_failed", "Could not read that screenshot."));
  }
});

el("btn-check-cabinet")?.addEventListener("click", checkCabinetAll);

el("chat-form")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const input = el("chat-input");
  const msg = input.value.trim();
  if (!msg) return;
  input.value = "";
  sendA2uiChat(msg);
});

el("filter-q")?.addEventListener("input", () => {
  clearTimeout(registryTimer);
  registryTimer = setTimeout(() => loadRegistry(), 250);
});
el("filter-q")?.addEventListener("change", () => loadRegistry());
el("filter-agency")?.addEventListener("change", () => loadRegistry());
el("registry-more")?.addEventListener("click", () => loadRegistry({ append: true }));

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
}

// Init saved accessibility preferences
const initialPrefs = loadPrefs();
if (
  initialPrefs.lang
  && UI_STRINGS[initialPrefs.lang]
  && [...(el("lang-select")?.options || [])].some((option) => option.value === initialPrefs.lang)
) currentLang = initialPrefs.lang;
document.body.classList.remove("dark-mode");
setLargeText(Boolean(initialPrefs.largeText));
if (el("lang-select")) el("lang-select").value = currentLang;
if (el("theme-toggle")) {
  const isDark = document.body.classList.contains("dark-mode");
  el("theme-toggle").textContent = isDark ? translate("light", "Light") : translate("dark", "Dark");
  el("theme-toggle").setAttribute("aria-label", isDark ? translate("switch_light", "Switch to light theme") : translate("switch_dark", "Switch to dark theme"));
  el("theme-toggle").setAttribute("aria-pressed", String(isDark));
}
voicePrefs.autoRead = Boolean(initialPrefs.autoRead);
voicePrefs.rate = Number(initialPrefs.speechRate) || 1;
if (el("voice-auto")) el("voice-auto").checked = voicePrefs.autoRead;
if (el("voice-rate")) el("voice-rate").value = String(voicePrefs.rate);
if (el("voice-rate-label")) {
  el("voice-rate-label").textContent = `${voicePrefs.rate.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}×`;
}

loadProfiles();
loadAlerts();
autoAlertsEnabled = localStorage.getItem(AUTO_ALERTS_KEY) === "true";
if (el("watchlist-auto-check")) el("watchlist-auto-check").checked = autoAlertsEnabled;
applyTranslations();
renderProfileBar();
renderCabinet();
renderImpact();
renderAlerts();
renderFreshness();
renderCoverage();
loadMeta();
loadRegistry().then(() => {
  delete document.documentElement.dataset.startup;
  checkWatchlistAlerts({ silent: true });

  const params = new URLSearchParams(location.search);
  const demo = params.get("demo");
  if (params.get("sample") === "auto") {
    loadSampleLabel(true);
  } else if (demo) {
    const record =
      demo === "glowpure"
        ? cachedRecalls.find((item) =>
            String(item.product_name || "").toLowerCase().includes("glowpure")
          )
        : cachedRecalls.find((item) => String(item.product_name || "").trim());
    if (record) {
      if (el("input-name")) el("input-name").value = record.product_name || "";
      if (el("input-reg")) el("input-reg").value = record.registration_no || "";
      if (el("input-batch")) el("input-batch").value = record.batch_no || "";
      lastInputSource = "typed";
      showWork("ocr-status", translate("demo_loaded", "Demo product loaded. Checking…"), true);
      setTimeout(() => {
        runDeterministicMatch(
          {
            product_name: record.product_name || "",
            registration_no: record.registration_no || "",
            batch_no: record.batch_no || "",
          },
          { source: "typed" }
        );
      }, 500);
    } else {
      showWork("ocr-status", translate("no_demo_record", "No demo record is available yet. Enter a product to check."));
    }
  }
  if (location.hash === "#rumor") switchTab("rumor");
  if (!welcomeSeen() && !params.get("demo") && params.get("sample") !== "auto") {
    showWelcomeDialog();
  }
});
sendA2uiChat("help", null, { silent: true });

setInterval(runAutomaticAlertCycle, 10 * 60 * 1000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) runAutomaticAlertCycle();
});

window.addEventListener("online", () => {
  loadMeta();
  loadRegistry();
});
window.addEventListener("offline", () => {
  dataMeta = null;
  renderFreshness();
  renderCoverage();
  renderConnectionStatus();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeAlertsPanel();
  }
});
