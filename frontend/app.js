import { renderA2uiSurface } from "/a2ui.js?v=web-27";
import { createOutcomeReporter, getOutcomeQueueStatus, startOutcomeReportingSync } from "/outcome-reporting.js?v=web-1";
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

const OUTCOME_LABELS = {
  en: { eyebrow: "Community outcome", title: "What did you do next?", subtitle: "This anonymous report helps us measure whether the tool was useful. Do not include personal or health information.", consent: "Your report is not medical advice and does not prove that the tool caused an outcome.", helpfulTitle: "Was this result useful?", send: "Send anonymous report", save: "Save on this device", notNow: "Not now", queued: "Saved on this device. It will be sent when you choose to submit.", sent: "Anonymous report sent.", failed: "Could not send yet. It remains saved on this device.", actions: { checked_source: "I checked the official notice", stopped_using: "I stopped using the product", shared_warning: "I shared the official warning", contacted_professional: "I contacted a professional", could_not_act: "I could not act yet", only_checked: "I only wanted to check the result" }, usefulness: { helpful: "Helpful", somewhat_helpful: "Somewhat helpful", not_helpful: "Not helpful", incorrect: "Incorrect" } },
  my: { eyebrow: "ရလဒ်အစီရင်ခံခြင်း", title: "နောက်တစ်ဆင့် ဘာလုပ်ခဲ့သလဲ?", subtitle: "ဤအမည်မဖော် အစီရင်ခံစာက ကိရိယာအသုံးဝင်မှုကို တိုင်းတာရန် ကူညီသည်။ ကိုယ်ရေးကိုယ်တာ သို့မဟုတ် ကျန်းမာရေးအချက်အလက် မထည့်ပါနှင့်။", consent: "ဤအစီရင်ခံစာသည် ဆေးဘက်ဆိုင်ရာအကြံပြုချက် မဟုတ်သလို ရလဒ်ကို ကိရိယာက ဖြစ်စေသည်ဟု သက်သေမပြပါ။", helpfulTitle: "ဤရလဒ်က အသုံးဝင်ပါသလား?", send: "အမည်မဖော်ဘဲ ပို့မည်", save: "ဤစက်ပစ္စည်းတွင် သိမ်းမည်", notNow: "ယခုမလုပ်သေးပါ", queued: "စက်ပစ္စည်းတွင် သိမ်းပြီးပါပြီ။ ပို့ရန်ရွေးချယ်သည့်အခါ ပို့ပါမည်။", sent: "အမည်မဖော် အစီရင်ခံစာ ပို့ပြီးပါပြီ။", failed: "ယခု မပို့နိုင်သေးပါ။ စက်ပစ္စည်းတွင် သိမ်းထားပါသည်။", actions: { checked_source: "တရားဝင်အသိပေးချက်ကို စစ်ဆေးခဲ့သည်", stopped_using: "ထုတ်ကုန်အသုံးပြုမှု ရပ်လိုက်သည်", shared_warning: "တရားဝင်သတိပေးချက်ကို မျှဝေခဲ့သည်", contacted_professional: "ကျွမ်းကျင်သူထံ ဆက်သွယ်ခဲ့သည်", could_not_act: "ယခု မလုပ်ဆောင်နိုင်သေးပါ", only_checked: "ရလဒ်ကို စစ်ဆေးလိုရုံသာ ဖြစ်သည်" }, usefulness: { helpful: "အသုံးဝင်သည်", somewhat_helpful: "အနည်းငယ် အသုံးဝင်သည်", not_helpful: "အသုံးမဝင်ပါ", incorrect: "မမှန်ကန်ပါ" } },
  ms: { eyebrow: "Hasil komuniti", title: "Apa yang anda lakukan seterusnya?", subtitle: "Laporan tanpa nama ini membantu kami mengukur kegunaan alat. Jangan sertakan maklumat peribadi atau kesihatan.", consent: "Laporan ini bukan nasihat perubatan dan tidak membuktikan alat ini menyebabkan sesuatu hasil.", helpfulTitle: "Adakah keputusan ini berguna?", send: "Hantar laporan tanpa nama", save: "Simpan pada peranti ini", notNow: "Bukan sekarang", queued: "Disimpan pada peranti ini. Ia akan dihantar apabila anda memilih untuk menghantar.", sent: "Laporan tanpa nama dihantar.", failed: "Belum dapat dihantar. Ia kekal disimpan pada peranti ini.", actions: { checked_source: "Saya menyemak notis rasmi", stopped_using: "Saya berhenti menggunakan produk", shared_warning: "Saya berkongsi amaran rasmi", contacted_professional: "Saya menghubungi profesional", could_not_act: "Saya belum dapat bertindak", only_checked: "Saya hanya mahu menyemak keputusan" }, usefulness: { helpful: "Berguna", somewhat_helpful: "Agak berguna", not_helpful: "Tidak berguna", incorrect: "Tidak tepat" } },
  th: { eyebrow: "ผลลัพธ์ของชุมชน", title: "คุณทำอะไรต่อไป?", subtitle: "รายงานแบบไม่ระบุตัวตนนี้ช่วยวัดว่าเครื่องมือนี้มีประโยชน์หรือไม่ อย่าใส่ข้อมูลส่วนตัวหรือข้อมูลสุขภาพ", consent: "รายงานนี้ไม่ใช่คำแนะนำทางการแพทย์ และไม่ได้พิสูจน์ว่าเครื่องมือทำให้เกิดผลลัพธ์", helpfulTitle: "ผลลัพธ์นี้มีประโยชน์หรือไม่?", send: "ส่งรายงานแบบไม่ระบุตัวตน", save: "บันทึกไว้ในอุปกรณ์นี้", notNow: "ไว้ก่อน", queued: "บันทึกไว้ในอุปกรณ์แล้ว จะส่งเมื่อคุณเลือกส่ง", sent: "ส่งรายงานแบบไม่ระบุตัวตนแล้ว", failed: "ยังส่งไม่ได้ รายงานยังเก็บไว้ในอุปกรณ์นี้", actions: { checked_source: "ฉันตรวจสอบประกาศทางการแล้ว", stopped_using: "ฉันหยุดใช้ผลิตภัณฑ์แล้ว", shared_warning: "ฉันแชร์คำเตือนทางการแล้ว", contacted_professional: "ฉันติดต่อผู้เชี่ยวชาญแล้ว", could_not_act: "ฉันยังดำเนินการไม่ได้", only_checked: "ฉันต้องการตรวจสอบผลลัพธ์เท่านั้น" }, usefulness: { helpful: "มีประโยชน์", somewhat_helpful: "ค่อนข้างมีประโยชน์", not_helpful: "ไม่มีประโยชน์", incorrect: "ไม่ถูกต้อง" } },
  fil: { eyebrow: "Resulta para sa komunidad", title: "Ano ang ginawa mo pagkatapos?", subtitle: "Tumutulong ang anonymous na ulat na ito para masukat kung kapaki-pakinabang ang tool. Huwag maglagay ng personal o impormasyong pangkalusugan.", consent: "Hindi medikal na payo ang ulat na ito at hindi nito pinatutunayang ang tool ang sanhi ng resulta.", helpfulTitle: "Nakatulong ba ang resultang ito?", send: "Ipadala nang hindi nagpapakilala", save: "I-save sa device na ito", notNow: "Hindi muna", queued: "Naka-save sa device. Ipapadala kapag pinili mong isumite.", sent: "Naipadala ang anonymous na ulat.", failed: "Hindi pa maipadala. Naka-save pa rin ito sa device.", actions: { checked_source: "Sinuri ko ang opisyal na abiso", stopped_using: "Itinigil ko ang paggamit ng produkto", shared_warning: "Ibinahagi ko ang opisyal na babala", contacted_professional: "Kumonsulta ako sa propesyonal", could_not_act: "Hindi pa ako makakilos", only_checked: "Sinuri ko lang ang resulta" }, usefulness: { helpful: "Nakatulong", somewhat_helpful: "Medyo nakatulong", not_helpful: "Hindi nakatulong", incorrect: "Mali" } },
};

function outcomeStats(event) {
  if (event?.submitted) recordStat("outcome_reports_sent");
  else recordStat("outcome_reports_saved");
}

function showOutcomeReporter({ mountId, context, sourceRecordId, mode = "online" }) {
  const mount = el(mountId);
  if (!mount) return;
  const reporter = createOutcomeReporter({
    mount,
    context,
    language: currentLang,
    mode,
    sourceRecordId,
    labels: OUTCOME_LABELS[currentLang],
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
    hero_sub: "Scan food, medicine, or cosmetics against official ASEAN recall lists.",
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
    hero_sub: "အစားအသောက်၊ ဆေးဝါးနှင့် အလှကုန်များကို ASEAN စာရင်းများဖြင့် စစ်ဆေးပါ။",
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
    hero_sub: "Imbas makanan, ubat, atau kosmetik dengan senarai rasmi ASEAN.",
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
    hero_sub: "สแกนอาหาร ยา หรือเครื่องสำอางกับรายการเรียกคืนอย่างเป็นทางการอาเซียน",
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
    hero_sub: "I-scan ang pagkain, gamot, o kosmetiko laban sa mga opisyal na tala ng recall sa ASEAN.",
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
    scan_goto_rumor: "Have a forwarded warning? Check the message instead →",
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

const CABINET_KEY = "recallradar_home_cabinet_v1";
const CACHE_RECALLS_KEY = "recallradar_cached_recalls_v1";
const CACHE_RECALLS_META_KEY = "recallradar_cached_recalls_meta_v1";
const PREFS_KEY = "recallradar_prefs_v1";
const PROFILES_KEY = "recallradar_profiles_v1";
const ACTIVE_PROFILE_KEY = "recallradar_active_profile_v1";
const ALERTS_KEY = "recallradar_alerts_v1";
const AUTO_ALERTS_KEY = "recallradar_auto_alerts_v1";
const STATS_KEY = "recallradar_impact_v1";

let currentLang = "en";
let lastMatchResult = null;
let lastEvidencePassport = null;
let lastInputSource = "typed";
let lastSpeakText = "";
let lastSpeakLang = "en";
let cachedRecalls = [];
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
    showToast("Audio readout is not supported in this browser.");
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

async function shareFamilyWarning(text, title = "Official Recall Warning") {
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
      ? "Family warning copied. Paste into Viber, WhatsApp, or Messenger."
      : "Could not copy automatically. Open the official notice to share it."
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
    showToast("No saved official demo record is available yet. Reconnect once, then try again.");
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
  return {
    schema_version: "evidence-passport.v1",
    passport_id: `web-${Date.now().toString(36)}`,
    purpose: "product_recall_information_handoff",
    source: {
      authority: record.agency || "Unavailable",
      jurisdiction: record.country_code || "Unavailable",
      source_url: sourceUrl,
      source_category: record.category || "Unavailable",
      published_at: record.recall_date || null,
      updated_at: null,
      retrieved_at: sourceMeta?.last_success_unix
        ? new Date(sourceMeta.last_success_unix * 1000).toISOString()
        : "unavailable",
      snapshot_id: sourceMeta?.last_success_unix
        ? `${record.agency}-${sourceMeta.last_success_unix}`
        : "unavailable",
      freshness: passportFreshness(sourceMeta),
    },
    product_fields: productFields,
    matched_fields: matchedFields,
    result_state: res.verdict === "RED" ? "confirmed_match" : "possible_match",
    limitations: [
      "This local packet is not a diagnosis, treatment instruction, or safety certification.",
      "A copied local packet is non-revocable after export.",
    ],
    safety_notice: "Verify the official source and follow local clinical escalation procedures.",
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
  el("passport-summary").innerHTML = `<div><strong>Authority:</strong> ${escapeHtml(source.authority)} · ${escapeHtml(source.jurisdiction)}</div>
    <div><strong>Snapshot:</strong> ${escapeHtml(source.snapshot_id)}</div>
    <div><strong>Matched fields:</strong> ${lastEvidencePassport.matched_fields.length}</div>`;
  el("passport-hash-status").textContent = "Calculating locally…";
  el("passport-signature-status").textContent = "Not attached — no browser key configured";
  const hash = await sha256Json(source);
  el("passport-hash-status").textContent = hash ? `SHA-256 ${hash.slice(0, 12)}…` : "Unavailable in this browser";
  el("passport-hash-status").title = hash || "Web Crypto is unavailable";
}

function exportLocalEvidencePassport() {
  if (!lastEvidencePassport) return;
  if (!lastEvidencePassport.source.source_url.startsWith("https://")) {
    el("passport-export-status").textContent = "Export blocked: the official HTTPS source URL is unavailable.";
    return;
  }
  const blob = new Blob([JSON.stringify(lastEvidencePassport, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${lastEvidencePassport.passport_id}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
  el("passport-export-status").textContent = "Exported locally. No patient or clinical-history fields were included.";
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
    button.title = `Checking for: ${role}`;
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
            ? `<span class="status-tag">Active</span>`
            : `<button class="sample-chip" type="button" data-profile-use="${escapeHtml(profile.id)}">Use</button>`
        }
        ${
          profile.id === "general"
            ? ""
            : `<button class="sample-chip" type="button" data-profile-del="${escapeHtml(profile.id)}" aria-label="Remove profile">×</button>`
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
  const texts = {
    child: "You are checking for a child. Children can be more vulnerable — if symptoms appear, contact a pediatrician.",
    pregnant:
      "You are checking for someone pregnant or breastfeeding. Contact an obstetrician or clinic before using another product.",
    elderly:
      "You are checking for an older adult. Heart, kidney, and blood-pressure conditions need extra care — seek medical advice promptly.",
  };
  return texts[role] || "";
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
  container.innerHTML = tiles
    .map(
      ([key, label]) =>
        `<div class="impact-tile"><div class="impact-number">${stats[key] || 0}</div><div class="impact-label">${escapeHtml(
          label
        )}</div></div>`
    )
    .join("");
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
  if (inlineCount) inlineCount.textContent = unread ? `${unread} new` : "";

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
              <span class="status-tag ${alert.verdict === "RED" ? "RED" : "AMBER"}">${alert.verdict === "RED" ? "Recall" : "Possible match"}</span>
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
    const notification = new Notification("RecallRadar found a possible recall match", {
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
    if (!silent) showToast("Save a product to My Cabinet first, then we can watch it.");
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
    if (!silent) showToast(`${added} new recall alert${added === 1 ? "" : "s"} for your Cabinet. Tap the bell to review.`);
  } else if (!silent) {
    showToast("Checked your Cabinet. No new recall alerts.");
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
      showToast("Automatic checks need live data and at least one successful agency sync.");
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
    showToast("Automatic checks run every 10 minutes while this app is open and online.");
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
  if (!unixSeconds) return "unknown";
  const seconds = Math.max(0, Math.floor(Date.now() / 1000 - unixSeconds));
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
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
    const savedAt = cachedAt ? ` · saved ${relativeTime(Math.floor(cachedAt / 1000))} ago` : "";
    badge.textContent = `${dict.fresh_offline || "Offline cache"}${savedAt}`;
    badge.classList.add("is-offline");
    badge.title = `Showing the last cached recall list${savedAt}. Reconnect to refresh.`;
    badge.setAttribute("aria-label", badge.title);
    return;
  }
  const mode = dataMeta.data_mode === "demo" ? dict.fresh_demo || "Demo data" : dict.fresh_live || "Official data";
  const when = relativeTime(dataMeta.last_synced_unix);
  const state = dataMeta.data_mode === "demo" ? "demo" : freshnessState(dataMeta.last_synced_unix);
  badge.textContent = `${mode} · ${state} · ${dataMeta.record_count} records · ${when}`;
  badge.classList.remove("is-offline", "freshness-fresh", "freshness-aging", "freshness-stale", "freshness-demo", "freshness-unknown");
  badge.classList.add(`freshness-${state}`);
  badge.setAttribute("aria-label", `${mode}, ${state}, ${dataMeta.record_count} records, updated ${when}`);
  badge.title = `${dataMeta.source_label}: ${dataMeta.record_count} records. State: ${state}. Last updated ${when}.`;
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
    ok: "Synced",
    error: "Sync failed",
    failed: "Sync failed",
    not_configured: "No feed configured",
    demo: "Demo data",
  };
  const summary = el("coverage-summary");
  if (summary) {
    summary.textContent = dataMeta
      ? `${dataMeta.source_label || "Recall data"} · ${dataMeta.record_count || 0} records loaded · file updated ${relativeTime(dataMeta.last_synced_unix)}`
      : "Offline: showing cached records. Source update status is unavailable.";
  }
  if (!sources.length) {
    container.innerHTML = `<p class="muted-note">Source coverage is unavailable while offline.</p>`;
    return;
  }
  container.innerHTML = sources.map((source) => {
    const status = String(source.status || "unknown");
    const statusLabel = Object.hasOwn(statusLabels, status) ? statusLabels[status] : status.replaceAll("_", " ");
    const freshness = freshnessState(source.last_success_unix, status);
    const url = safeExternalUrl(source.source_url || "");
    return `<article class="source-coverage-card">
      <div class="source-coverage-head">
        <strong>${escapeHtml(source.agency)} · ${escapeHtml(source.country_code)}</strong>
        <span class="source-status ${escapeHtml(status)}">${escapeHtml(statusLabel)}</span>
      </div>
      <div class="source-coverage-meta">${escapeHtml(String(source.record_count ?? 0))} records loaded · <span class="freshness-state freshness-${escapeHtml(freshness)}">${escapeHtml(freshness)}</span> · ${source.last_success_unix ? `last successful update ${escapeHtml(relativeTime(source.last_success_unix))}` : "no successful sync recorded"}</div>
      ${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Agency source</a>` : ""}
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
  const originalText = button?.textContent || "Send report";
  const message = (el("report-message")?.value || "").trim();
  if (!reportRecordId || message.length < 4) {
    showToast("Add a short description of the issue first.");
    return;
  }
  if (button) {
    button.disabled = true;
    button.textContent = "Sending…";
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
    if (!response.ok) throw new Error(data.error || "Could not send the report.");
    el("record-report-dialog")?.close();
    showToast("Thanks. Your report was sent for review.");
    if (lastMatchResult?.matched_record?.id === reportRecordId) {
      noteEscalationStep("report_submitted");
    }
  } catch (error) {
    showToast(error.message || "Could not send the report.");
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
  showWork("source-refresh-status", "Refreshing source status…", true);
  try {
    await Promise.all([loadMeta(), loadRegistry()]);
    showWork("source-refresh-status", dataMeta ? "Source status updated." : "Couldn’t refresh source status.");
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
  let notice = "Compared with a saved copy of the registry. Re-check online for current records.";
  if (verdict === "SLATE_GRAY") {
    notice = "A missing match in your offline copy does not guarantee safety.";
  } else if (!batchConfirmed) {
    notice = inputBatch
      ? "Your batch differs from the batch in this cached record."
      : "Enter the batch code to compare it with this cached record.";
  }
  return {
    verdict,
    verdict_label:
      verdict === "RED"
        ? "Recalled Product"
        : verdict === "AMBER"
        ? "Possible Match"
        : "Not on Synced List",
    guardrail_notice: notice,
    final_score: bestScore,
    matched_record: verdict === "SLATE_GRAY" ? null : best,
    extracted_input: input,
    plain_language_summary:
      verdict === "SLATE_GRAY"
        ? "No match found in your offline copy. Re-check online for current records."
        : best?.plain_language_summary?.[currentLang] || best?.plain_language_summary?.en || "",
    reporting_steps: best?.reporting_steps || [],
  };
}

const FIELD_LABELS = {
  registration_no: "Registration ID",
  product_name: "Product name",
  batch_no: "Batch number",
};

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
  el("btn-match-submit").textContent = reviewingLabel ? "Confirm and check" : dict.btn_verify;
  for (const [, id] of LABEL_FIELDS) {
    const input = el(id);
    const note = el(`${id}-missing`);
    const missing = reviewingLabel && !input.value.trim();
    note.classList.toggle("hidden", !missing);
    if (missing) input.setAttribute("aria-describedby", note.id);
    else input.removeAttribute("aria-describedby");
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
  if (step === "check") el("btn-match-submit").textContent = "Checking…";
  else if (!step) renderLabelReview();
  if (step) guideAttention(null);
}

function renderLabelComparison(res) {
  const dict = UI_STRINGS[currentLang] || UI_STRINGS.en;
  const record = res.matched_record;
  const rows = LABEL_FIELDS.map(([key, , labelKey]) => {
    const input = res.extracted_input?.[key]?.trim();
    const official = record?.[key]?.trim();
    return `<tr${key === "batch_no" ? ' class="is-batch"' : ""}><th scope="row">${escapeHtml(dict[labelKey] || FIELD_LABELS[key])}</th>
      <td>${escapeHtml(input || "Not entered")}</td>
      ${record ? `<td>${escapeHtml(official || "Not listed")}</td>` : ""}</tr>`;
  }).join("");
  el("label-comparison").innerHTML = `<table class="label-comparison">
    <thead><tr><th scope="col">Field</th><th scope="col">Your label</th>
    ${record ? '<th scope="col">Official notice</th>' : ""}</tr></thead>
    <tbody>${rows}</tbody></table>`;
}

function renderFieldBreakdown(res) {
  const container = el("field-breakdown");
  const note = el("field-source-note");
  if (note) {
    note.textContent = "The percentages compare label text. They do not measure the probability of a recall.";
  }
  if (!container) return;
  const rows = res.field_breakdown || [];
  if (!rows.length) {
    container.innerHTML = `<p class="muted-note">Matched with the fields you entered.</p>`;
    return;
  }
  container.innerHTML = rows
    .map((row) => {
      const pct = Math.round((row.blended_score || 0) * 100);
      const low = (row.blended_score || 0) < 0.6;
      return `<div class="break-row ${low ? "is-low" : ""}">
        <div class="break-top"><span>${escapeHtml(FIELD_LABELS[row.field] || row.field)}</span><span>${pct}%</span></div>
        <div class="break-meta">You: ${escapeHtml(row.input_value)}<br/>Official: ${escapeHtml(row.matched_value)}</div>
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
      ? "Local cached registry (offline; not server-verified)"
      : dataMeta?.manifest_id || "Legacy registry (no active manifest)");
  const evidence = Array.isArray(res.evidence_record_ids) && res.evidence_record_ids.length
    ? res.evidence_record_ids.join(", ")
    : "None";
  const provenance = record?.provenance
    ? `${record.provenance.source_id} · ${record.provenance.parser_version} · retrieved ${record.provenance.retrieved_at}`
    : "Legacy record: no per-record provenance block";
  const limitation =
    res.verdict === "RED"
      ? "This answer reflects the active registry at check time. A different batch, label, or snapshot can change the result."
      : res.verdict === "AMBER"
      ? "Possible match only. Verify the batch and the official notice before acting."
      : "No verified match found. This does not prove the product is safe. The active registry may be incomplete or outdated.";
  container.innerHTML = `
    <strong>Evidence record</strong><br/>
    Manifest: ${escapeHtml(manifest)}<br/>
    Evidence IDs: ${escapeHtml(evidence)}<br/>
    Provenance: ${escapeHtml(provenance)}<br/>
    <span class="muted-note">${escapeHtml(limitation)}</span>`;
  container.classList.remove("hidden");
  const button = el("btn-passport");
  if (button) {
    button.disabled = false;
    button.textContent = "Create evidence passport";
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
  const aiAssisted = source === "photo" || source === "photo-edited";
  const chips = [
    `<span class="trust-chip">${
      aiAssisted
        ? source === "photo-edited"
          ? "Photo + edits"
          : "From photo"
        : "Typed input"
    }</span>`,
    '<span class="trust-chip is-ok">Deterministic check</span>',
  ];
  if (res.matched_record) {
    chips.push(`<span class="trust-chip">${escapeHtml(res.matched_record.agency)}</span>`);
    const parser = res.matched_record.provenance?.parser_version;
    if (parser) chips.push(`<span class="trust-chip">Parser ${escapeHtml(parser)}</span>`);
  } else {
    chips.push('<span class="trust-chip is-warn">No official match</span>');
  }
  const manifest = res.manifest_id || dataMeta?.manifest_id;
  chips.push(
    manifest
      ? `<span class="trust-chip">Snapshot ${escapeHtml(String(manifest).slice(-10))}</span>`
      : '<span class="trust-chip is-warn">Legacy registry</span>'
  );
  if (options.offline) chips.push('<span class="trust-chip is-warn">Offline cache</span>');
  ribbon.innerHTML = chips.join("");
}

function renderAiRead(res, options = {}) {
  const panel = el("ai-read");
  if (!panel) return;
  const source = options.source || lastInputSource;
  const input = res.extracted_input || {};
  const fields = [
    ["Product", input.product_name],
    ["Registration", input.registration_no],
    ["Batch", input.batch_no],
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
      ? "Photo + your edits"
      : source === "photo"
        ? "From photo"
        : "Typed input";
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
  button.textContent = "Thinking…";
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
    if (!response.ok) throw new Error(data.error || "Could not explain this result.");
    const bullets = Array.isArray(data.bullets) ? data.bullets : [];
    if (!bullets.length) throw new Error("No explanation was returned.");
    const source = String(data.source || "");
    el("explain-source").textContent = source.startsWith("groq:")
      ? `Model explanation · ${source.replace(/^groq:/, "")}`
      : "Rule-based explanation";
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
    showToast(error.message || "Could not explain this result. Try again.");
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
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
  if (status) status.textContent = ESCALATION_LABELS[current.state] || current.state;
  const actions = el("escalation-actions");
  if (actions) {
    actions.replaceChildren(
      ...nextStates(current.state).map((next) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = next === "resolved" ? "btn-green" : "btn-outline";
        button.textContent = ESCALATION_ACTION_LABELS[next] || next;
        button.addEventListener("click", () => {
          try {
            advanceEscalation(record.id, next);
            renderEscalation(res);
            showToast(`Next step recorded: ${ESCALATION_LABELS[next] || next}.`);
          } catch {
            showToast("That step is no longer available.");
          }
        });
        return button;
      })
    );
    if (!actions.children.length) {
      const done = document.createElement("p");
      done.className = "muted-note";
      done.textContent = "This local escalation is resolved.";
      actions.append(done);
    }
  }
  const history = el("escalation-history");
  if (history) {
    history.replaceChildren(
      ...current.history.map((entry) => {
        const item = document.createElement("li");
        item.textContent = `${ESCALATION_LABELS[entry.state] || entry.state} · ${relativeTime(entry.at_unix)}`;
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

function showVerdict(res, options = {}) {
  lastMatchResult = res;
  el("scanner-home")?.classList.add("hidden");
  el("verdict-view")?.classList.remove("hidden");
  setResultTab("overview");

  const head = el("verdict-head");
  if (head) head.className = `curved-head ${res.verdict}`;

  const titleText =
    res.verdict === "RED"
      ? "Recalled Product"
      : res.verdict === "AMBER"
      ? "Possible Match"
      : "Not on Synced List";
  el("verdict-title").textContent = titleText;

  const productLabel =
    res.matched_record?.product_name ||
    res.extracted_input?.product_name ||
    "Checked Product";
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
  const sourceLine = el("verdict-source");
  if (sourceLine) {
    if (res.matched_record) {
      const record = res.matched_record;
      const sourceUrl = safeExternalUrl(record.official_source_url || "");
      sourceLine.innerHTML = `${escapeHtml(record.agency)} · ${escapeHtml(record.recall_date)}${
        sourceUrl
          ? ` · <a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">Open official notice</a>`
          : ""
      }`;
    } else {
      sourceLine.textContent =
        "No official notice matched. This does not prove the product is safe.";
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
      meta.innerHTML = `<strong>Source provenance</strong><br/>${escapeHtml(r.agency)} · ${escapeHtml(r.country_code || "Country not stated")} · notice date ${escapeHtml(r.recall_date || "Not stated")}<br/>Hazard: ${escapeHtml(r.hazard_substance || "Not stated")}<br/>${sourceUrl ? `<a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">Canonical official source</a>` : "Official source link unavailable"}<br/><span class="muted-note">Matched fields are shown below; they are text comparisons, not proof of safety.</span><br/><button class="sample-chip report-record-btn" type="button">Report an issue</button>`;
      meta.querySelector(".report-record-btn")?.addEventListener("click", () => openRecordReport(r));
    } else {
      meta.classList.add("hidden");
    }
  }
  renderEvidencePassport(res);

  showOutcomeReporter({
    mountId: "recall-outcome-report-slot",
    context: "RecallCheck",
    sourceRecordId: res.matched_record?.id,
    mode: options.offline ? "offline" : "online",
  });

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
    showToast("Run a product check first.");
    return;
  }
  const original = button.textContent;
  button.disabled = true;
  button.textContent = "Creating passport…";
  try {
    const response = await fetch("/api/passports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Could not create the passport.");
    window.open(`/p/${encodeURIComponent(data.code)}`, "_blank", "noopener,noreferrer");
    showToast(`Evidence passport ${data.code} created.`);
  } catch (error) {
    showToast(error.message || "Could not create the passport. Try again when connected.");
  } finally {
    button.disabled = false;
    button.textContent = original || "Create evidence passport";
  }
}

async function runDeterministicMatch(payload, options = {}) {
  if (productCheckBusy) return;
  const hasAnyField = [payload.product_name, payload.registration_no, payload.batch_no].some(
    (value) => String(value || "").trim().length > 0
  );
  if (!hasAnyField) {
    showToast("Enter a product name, registration ID, or batch number first.");
    el("match-form")?.classList.remove("hidden");
    el("input-name")?.focus();
    guideAttention(el("input-name"));
    return;
  }
  setProductCheckBusy("check");
  showWork("ocr-status", "Checking recall records…", true);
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
      showWork("ocr-status", "The recall registry is unavailable and there are no saved records to check. Try again when connected.");
      guideAttention(el("ocr-status"));
    }
  } finally {
    setProductCheckBusy(null);
  }
}

async function fileToBase64Jpeg(file, maxDim = 1280) {
  return new Promise((resolve, reject) => {
    if (!file.type || !file.type.startsWith("image/")) {
      reject(new Error("Choose an image file."));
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
        reject(new Error("Could not process this image."));
        return;
      }
      try {
        ctx.drawImage(img, 0, 0, width, height);
        resolve({ dataUrl: canvas.toDataURL("image/jpeg", 0.82), mime: "image/jpeg" });
      } catch {
        reject(new Error("Could not process this image."));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      const reader = new FileReader();
      reader.onload = () => resolve({ dataUrl: String(reader.result || ""), mime: file.type || "image/jpeg" });
      reader.onerror = () => reject(new Error("Could not read image file."));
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
  if (!ctx) throw new Error("Could not create the sample label.");
  ctx.fillStyle = "#f7f1e3";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#fffdf8";
  ctx.fillRect(35, 35, 930, 610);
  ctx.strokeStyle = "#2b2b2b";
  ctx.lineWidth = 6;
  ctx.strokeRect(35, 35, 930, 610);
  ctx.fillStyle = "#90442b";
  ctx.font = "700 22px Arial, sans-serif";
  ctx.fillText("SAMPLE LABEL", 80, 95);
  ctx.fillStyle = "#1c1c1c";
  ctx.font = "700 38px Arial, sans-serif";
  wrapCanvasText(ctx, record.product_name, 80, 165, 840, 46);
  ctx.font = "28px Arial, sans-serif";
  let y = 330;
  if (record.registration_no) {
    ctx.fillText(`Registration No: ${record.registration_no}`, 80, y);
    y += 62;
  }
  if (record.batch_no) {
    ctx.fillText(`Batch No: ${record.batch_no}`, 80, y);
    y += 62;
  }
  ctx.fillStyle = "#52615c";
  ctx.font = "24px Arial, sans-serif";
  ctx.fillText("Illustrative sample generated from the active registry", 80, 565);
  ctx.strokeStyle = "#1c1c1c";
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
    showWork("ocr-status", "No registry record is available for the sample yet.");
    return;
  }
  setProductCheckBusy("scan");
  showWork("ocr-status", "Generating a sample label from the active registry…", true);
  try {
    const dataUrl = buildSampleLabelDataUrl(record);
    showWork("ocr-status", "Reading the sample label…", true);
    const response = await fetch("/api/label-fields", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_base64: dataUrl, mime_type: "image/png", lang: currentLang }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Could not read the sample label.");
    for (const [key, id] of LABEL_FIELDS) el(id).value = data[key]?.trim() || "";
    lastInputSource = "photo";
    reviewingLabel = true;
    renderLabelReview();
    el("match-form")?.classList.remove("hidden");
    showWork(
      "ocr-status",
      autoCheck
        ? "Sample read. Checking it against the registry…"
        : "Sample read. Check the fields, then run the check."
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
    showWork("ocr-status", error.message || "Could not read the sample label.");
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
  if (!window.confirm("Delete this browser's cached recall list, service-worker API copies, Cabinet items, alerts, profiles, and private counters? Submitted reports will not be deleted.")) {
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
    showToast("Local data deleted. The offline copy will rebuild after the next refresh.");
  } catch {
    showToast("Could not delete all local data. Try again after freeing browser storage.");
  }
}

function saveToCabinet(item) {
  const name = (item?.product_name || "").trim();
  if (!name) {
    showToast("Check or enter a product first to save it.");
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
    showToast(`Saved "${name}" to My Cabinet. Watching for new recalls.`);
    checkWatchlistAlerts({ silent: true });
  } else {
    showToast(`"${name}" is already in My Cabinet.`);
  }
}

function renderCabinet() {
  const list = getCabinet();

  const container = el("cabinet-list");
  if (!container) return;
  if (!list.length) {
    container.innerHTML = `<p class="muted-note">No saved items yet. Check a product and tap Save to Cabinet.</p>`;
    return;
  }

  container.innerHTML = list
    .map(
      (item, idx) => `
      <div class="item-row ${escapeHtml(item.last_verdict || "")}">
        <div>
          <div class="item-name">${escapeHtml(item.product_name)}</div>
          <div class="item-sub">${escapeHtml(item.batch_no ? `Batch ${item.batch_no}` : "Saved on this device")}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <span class="status-tag ${escapeHtml(item.last_verdict || "")}">
            ${item.last_verdict === "RED" ? "Recalled" : item.last_verdict === "AMBER" ? "Check" : item.last_verdict ? "Not on list" : "Saved"}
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

async function checkCabinetAll() {
  const list = getCabinet();
  if (!list.length) {
    showToast("Save a product first to check your cabinet.");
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
  showToast(flagged > 0 ? `Alert: ${flagged} item(s) matched an active recall.` : "Checked all items. No active recalls found.");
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
  typing.textContent = "Checking…";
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
      throw new Error("Helper returned an empty reply");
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
    retry.textContent = "Helper unavailable. Tap to retry.";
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
      shareFamilyWarning(ctx.text || "", ctx.title || "Official Recall Alert");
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

function renderClaimResult(result) {
  const container = el("claim-result");
  if (!container) return;
  lastClaimResult = result;
  const dict = UI_STRINGS[currentLang] || UI_STRINGS.en;
  const label = CLAIM_LABELS[result.verdict] || result.verdict;
  const record = result.matched_record;
  const claimSourceUrl = record ? safeExternalUrl(record.official_source_url || "") : "";
  const aiAssisted = String(result.source || "").startsWith("groq:");
  const manifest = result.manifest_id || dataMeta?.manifest_id;
  const trustChips = [
    `<span class="trust-chip">${
      aiAssisted ? "Message analysis" : "Rule-based check"
    }</span>`,
    '<span class="trust-chip is-ok">Claim checked</span>',
    record
      ? `<span class="trust-chip">${escapeHtml(record.agency)}</span>`
      : '<span class="trust-chip is-warn">No official match</span>',
    manifest
      ? `<span class="trust-chip">Snapshot ${escapeHtml(String(manifest).slice(-10))}</span>`
      : '<span class="trust-chip is-warn">Legacy registry</span>',
  ].join("");
  container.className = `claim-result ${escapeHtml(result.verdict)}`;
  container.innerHTML = `
    <div class="trust-ribbon" aria-label="Claim evidence status">${trustChips}</div>
    <span class="claim-verdict ${escapeHtml(result.verdict)}">${escapeHtml(label)}</span>
    <h2>${escapeHtml(result.title)}</h2>
    <p class="claim-copy">${escapeHtml(result.explanation)}</p>
    ${
      record
        ? `<div class="meta-box">
            <strong>Source provenance</strong><br/>
            ${escapeHtml(record.agency)} · ${escapeHtml(record.country_code || "Country not stated")} · notice date ${escapeHtml(record.recall_date || "Not stated")}<br/>
            Hazard: ${escapeHtml(record.hazard_substance || "Not stated")}<br/>
            Matched fields: registration ${escapeHtml(record.registration_no || "Not listed")} · batch ${escapeHtml(record.batch_no || "Not listed")}<br/>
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
    <p class="result-safety-footer">Safety note: a missing match is not proof of safety. Verify the official notice and follow local health guidance. RecallRadar is a bounded ASEAN pilot, not a national or global registry.</p>`;

  showOutcomeReporter({
    mountId: "claim-outcome-report-slot",
    context: "ClaimCheck",
    sourceRecordId: record?.id,
  });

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

async function runClaimCheck() {
  const input = el("claim-input");
  const submit = el("claim-submit");
  if (submit?.disabled) return;
  const text = (input?.value || "").trim();
  if (!text && !claimImageBase64) {
    showToast("Paste a message or upload a screenshot first.");
    input?.focus();
    return;
  }
  const originalLabel = submit?.textContent || "Check message";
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
      throw new Error(data.error || "Could not check this message.");
    }
    recordStat("claims");
    renderClaimResult(data);
    if (el("tab-rumor").classList.contains("active")) {
      el("claim-result").focus();
      guideAttention(el("claim-result"));
    }
  } catch (error) {
    showToast(error.message || "Could not check this message. Try again.");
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
    showToast("Voice input requires Chrome, Edge, or Safari on HTTPS/localhost.");
    return;
  }

  try {
    const rec = new SR();
    activeRecognition = rec;
    rec.lang = TTS_LOCALE[currentLang] || "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    if (btn) btn.textContent = "Listening…";
    showToast("Listening… release to stop.");

    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        el("chat-input").value = transcript;
        sendA2uiChat(transcript);
      }
    };
    rec.onerror = (event) => {
      if (event.error === "not-allowed") {
        showToast("Microphone blocked. Allow mic permission in your browser bar.");
      } else if (event.error !== "aborted") {
        showToast(`Could not hear clearly (${event.error}). Try again or tap a button.`);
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
    showToast("Could not start microphone. Check browser permissions.");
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
  const message = navigator.onLine ? "Can’t reach the recall registry." : "You’re offline.";
  banner.textContent = cachedRecalls.length
    ? `${message} Product checks use saved recall records.`
    : `${message} Product checks need a connection. Your Cabinet is still available.`;
}

async function loadRegistry() {
  const params = new URLSearchParams();
  const q = el("filter-q")?.value.trim() || "";
  const agency = el("filter-agency")?.value || "";
  if (q) params.set("q", q);
  if (agency) params.set("agency", agency);

  let items = [];
  try {
    const query = params.size ? `?${params}` : "";
    const res = await fetch(`/api/recalls${query}`, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error("Registry unavailable");
    items = await res.json();
    if (!Array.isArray(items)) throw new Error("Invalid registry response");
    registryConnection = res.headers.has("X-RecallRadar-Cache") ? "cached" : "live";
    if (!q && !agency) {
      cachedRecalls = items;
      try {
        localStorage.setItem(CACHE_RECALLS_KEY, JSON.stringify(items));
        if (registryConnection === "live") localStorage.setItem(CACHE_RECALLS_META_KEY, String(Date.now()));
      } catch {}
    }
  } catch {
    registryConnection = "cached";
    try {
      const saved = JSON.parse(localStorage.getItem(CACHE_RECALLS_KEY) || "null");
      if (Array.isArray(saved)) cachedRecalls = saved;
    } catch {}
    items = cachedRecalls.filter((item) =>
      (!agency || item.agency === agency)
      && (!q || [item.product_name, item.registration_no, item.batch_no, item.hazard_substance]
        .some((value) => value?.toLowerCase().includes(q.toLowerCase())))
    );
  }
  renderConnectionStatus();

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
          <div class="item-name">${escapeHtml(r.product_name)}</div>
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

el("theme-toggle")?.addEventListener("click", () => {
  const isDark = document.body.classList.toggle("dark-mode");
  const button = el("theme-toggle");
  button.textContent = isDark ? translate("light", "Light") : translate("dark", "Dark");
  button.setAttribute("aria-label", isDark ? translate("switch_light", "Switch to light theme") : translate("switch_dark", "Switch to dark theme"));
  button.setAttribute("title", isDark ? translate("switch_light", "Switch to light theme") : translate("switch_dark", "Switch to dark theme"));
  button.setAttribute("aria-pressed", String(isDark));
  savePrefs({ dark: isDark });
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
el("profile-add-btn")?.addEventListener("click", addProfile);
el("profile-dialog")?.addEventListener("close", () => {
  renderProfileBar();
  updateProfileCaution();
});

el("alerts-toggle")?.addEventListener("click", openAlertsPanel);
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
  showToast("Impact counters reset on this device.");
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
  showWork("ocr-status", "Preparing the photo…", true);
  try {
    const { dataUrl, mime } = await fileToBase64Jpeg(file);
    showWork("ocr-status", "Reading the label…", true);
    const res = await fetch("/api/label-fields", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_base64: dataUrl, mime_type: mime, lang: currentLang }),
    });
    const data = await res.json();
    if (!res.ok) {
      showWork("ocr-status", data.error || "Could not read photo.");
      guideAttention(el("ocr-status"));
      el("match-form").classList.remove("hidden");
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
    showWork("ocr-status", "Could not read the photo. Try another photo or enter the label below.");
    guideAttention(el("ocr-status"));
    el("match-form").classList.remove("hidden");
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

el("btn-share-family")?.addEventListener("click", () => {
  if (lastMatchResult?.matched_record) {
    shareFamilyWarning(
      buildFamilyShareText(lastMatchResult.matched_record),
      `Recall Alert: ${lastMatchResult.matched_record.product_name}`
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

el("voice-test")?.addEventListener("click", () => {
  speakText(
    "RecallRadar can read recall results aloud. This is the current voice speed."
  );
});

el("claim-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  runClaimCheck();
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
      el("claim-file-name").textContent = `Attached: ${file.name}`;
    }
  } catch {
    showToast("Could not read that screenshot.");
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

["filter-q", "filter-agency"].forEach((id) => {
  el(id)?.addEventListener("input", loadRegistry);
  el(id)?.addEventListener("change", loadRegistry);
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
}

// Init saved accessibility preferences
const initialPrefs = loadPrefs();
if (initialPrefs.lang && UI_STRINGS[initialPrefs.lang]) currentLang = initialPrefs.lang;
if (initialPrefs.dark) document.body.classList.add("dark-mode");
setLargeText(Boolean(initialPrefs.largeText));
if (el("lang-select")) el("lang-select").value = currentLang;
if (el("theme-toggle")) {
  const isDark = document.body.classList.contains("dark-mode");
  el("theme-toggle").textContent = isDark ? "Light" : "Dark";
  el("theme-toggle").setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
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
      showWork("ocr-status", "Demo product loaded. Checking…", true);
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
      showWork("ocr-status", "No demo record is available yet. Enter a product to check.");
    }
  }
  if (location.hash === "#rumor") switchTab("rumor");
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
  if (event.key === "Escape") closeAlertsPanel();
});
