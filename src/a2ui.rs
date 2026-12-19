use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::ai_retrieval;
use crate::groq;
use crate::matcher::match_against_registry;
use crate::models::{ChatTurn, RecallRecord, ScanInput, VerdictLevel};
use crate::registry::RecallRegistry;

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct A2uiChatRequest {
    pub message: Option<String>,
    pub action: Option<A2uiClientAction>,
    pub lang: Option<String>,
    #[serde(default)]
    pub history: Vec<ChatTurn>,
    pub profile: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct A2uiClientAction {
    pub name: String,
    pub context: Option<Value>,
}

#[derive(Debug, Clone, Serialize)]
pub struct A2uiChatResponse {
    pub protocol: &'static str,
    pub surface_id: String,
    pub messages: Vec<Value>,
}

fn literal(s: impl Into<String>) -> Value {
    json!({ "literalString": s.into() })
}

fn path_ref(p: &str) -> Value {
    json!({ "path": p })
}

fn col(id: &str, children: Vec<&str>) -> Value {
    json!({
        "id": id,
        "component": {
            "Column": {
                "children": { "explicitList": children }
            }
        }
    })
}

fn row(id: &str, children: Vec<&str>) -> Value {
    json!({
        "id": id,
        "component": {
            "Row": {
                "children": { "explicitList": children }
            }
        }
    })
}

fn card(id: &str, child: &str, tone: &str) -> Value {
    json!({
        "id": id,
        "component": {
            "Card": {
                "child": child,
                "tone": tone
            }
        }
    })
}

fn text_node(id: &str, value: Value, usage_hint: &str) -> Value {
    json!({
        "id": id,
        "component": {
            "Text": {
                "text": value,
                "usageHint": usage_hint
            }
        }
    })
}

fn badge(id: &str, label: &str, tone: &str) -> Value {
    json!({
        "id": id,
        "component": {
            "Badge": {
                "label": literal(label),
                "tone": tone
            }
        }
    })
}

fn button(id: &str, label: &str, action_name: &str, context: Value, variant: &str) -> Value {
    json!({
        "id": id,
        "component": {
            "Button": {
                "label": literal(label),
                "variant": variant,
                "action": {
                    "name": action_name,
                    "context": context
                }
            }
        }
    })
}

fn divider(id: &str) -> Value {
    json!({
        "id": id,
        "component": { "Divider": {} }
    })
}

fn wrap_a2ui(
    surface_id: String,
    data_contents: Vec<Value>,
    components: Vec<Value>,
) -> A2uiChatResponse {
    A2uiChatResponse {
        protocol: "a2ui/v0.8",
        surface_id: surface_id.clone(),
        messages: vec![
            json!({
                "beginRendering": {
                    "surfaceId": surface_id,
                    "root": "root"
                }
            }),
            json!({
                "dataModelUpdate": {
                    "surfaceId": surface_id,
                    "contents": data_contents
                }
            }),
            json!({
                "surfaceUpdate": {
                    "surfaceId": surface_id,
                    "components": components
                }
            }),
        ],
    }
}

/// Generates a verified, rumor-proof "Warn My Family" message for Viber / WhatsApp / Messenger.
pub fn build_family_share_text(rec: &RecallRecord, lang: &str) -> String {
    let batch = rec.batch_no.trim();
    let reg = rec.registration_no.trim();
    let (batch_label, reg_label) = match lang {
        "my" => ("Batch", "Reg"),
        "ms" => ("Kelompok", "Reg"),
        "th" => ("ล็อต", "ทะเบียน"),
        "fil" => ("Batch", "Rehistro"),
        "zh" => ("批号", "注册号"),
        _ => ("Batch", "Reg"),
    };
    let mut ids = Vec::new();
    let separator = if lang == "zh" { "：" } else { ": " };
    if !batch.is_empty() {
        ids.push(format!("{batch_label}{separator}{batch}"));
    }
    if !reg.is_empty() {
        ids.push(format!("{reg_label}{separator}{reg}"));
    }
    let ids_line = if ids.is_empty() {
        String::new()
    } else {
        format!("{}\n", ids.join(" | "))
    };

    match lang {
        "my" => format!(
            "[တရားဝင် သတိပေးချက် - {}]\nထုတ်ကုန်: {}\n{}အန္တရာယ်: {}\n{}\nတရားဝင်လင့်ခ်: {}",
            rec.agency,
            rec.product_name,
            ids_line,
            rec.hazard_substance,
            rec.plain_language_summary.for_lang("my"),
            rec.official_source_url
        ),
        "ms" => format!(
            "[AMARAN RASMI {}]\nProduk: {}\n{}Bahaya: {}\n{}\nSumber rasmi: {}",
            rec.agency,
            rec.product_name,
            ids_line,
            rec.hazard_substance,
            rec.plain_language_summary.for_lang("ms"),
            rec.official_source_url
        ),
        "th" => format!(
            "[ประกาศเตือนอย่างเป็นทางการ {}]\nสินค้า: {}\n{}อันตราย: {}\n{}\nแหล่งข้อมูลทางการ: {}",
            rec.agency,
            rec.product_name,
            ids_line,
            rec.hazard_substance,
            rec.plain_language_summary.for_lang("th"),
            rec.official_source_url
        ),
        "fil" => {
            let has_fil = !rec.plain_language_summary.fil.trim().is_empty();
            let note = if has_fil {
                ""
            } else {
                "Wala pang nasuring salin sa Filipino ang opisyal na buod; English ang ipinapakita.\n"
            };
            format!(
                "[OPISYAL NA BABALA NG RECALL — {}]\nProdukto: {}\n{}Panganib: {}\n{}\n{}\nOfficial source: {}",
                rec.agency,
                rec.product_name,
                ids_line,
                rec.hazard_substance,
                note,
                rec.plain_language_summary.for_lang("fil"),
                rec.official_source_url
            )
        }
        "zh" => format!(
            "[官方召回警告 — {}]\n产品：{}\n{}危害：{}\n官方摘要暂无中文版本，以下为英文原文。\n{}\n官方来源：{}",
            rec.agency,
            rec.product_name,
            ids_line,
            rec.hazard_substance,
            rec.plain_language_summary.for_lang("en"),
            rec.official_source_url
        ),
        _ => format!(
            "[OFFICIAL RECALL ALERT — {}]\nProduct: {}\n{}Hazard: {}\n{}\nOfficial source: {}",
            rec.agency,
            rec.product_name,
            ids_line,
            rec.hazard_substance,
            rec.plain_language_summary.for_lang("en"),
            rec.official_source_url
        ),
    }
}

/// Hazard-specific medical safety guidance when a citizen taps "I already used / ate this".
fn hazard_triage_steps(rec: &RecallRecord, lang: &str) -> (String, Vec<String>) {
    let haz = rec.hazard_substance.to_lowercase();
    if haz.contains("dexamethasone") || haz.contains("steroid") {
        let title = match lang {
            "my" => "စတီးရွိုက်ပါဝင်သော ဆေးကို သောက်သုံးမိပါက",
            "ms" => "Jika anda sudah mengambil kapsul ini",
            "th" => "หากคุณรับประทานยานี้ไปแล้ว",
            "zh" => "如果你已经服用了这种胶囊",
            _ => "If you already took these capsules",
        };
        let steps = match lang {
            "my" => vec![
                "ရက်ရှည်သောက်သုံးထားပါက ဆရာဝန်နှင့် မတိုင်ပင်ဘဲ ချက်ချင်းဖြတ်တောက်ခြင်း မပြုပါနှင့် (စတီးရွိုက်ဖြတ်တောက်မှု လက္ခဏာ ဖြစ်နိုင်ပါသည်)။".to_string(),
                "ဆေးဘူးကို ယူဆောင်ပြီး အနီးဆုံးဆေးခန်း သို့မဟုတ် ဆရာဝန်ထံ ပြသပါ။".to_string(),
                "ခေါင်းမူးခြင်း၊ အားနည်းခြင်း သို့မဟုတ် ဗိုက်အောင့်ခြင်း ဖြစ်ပါက အရေးပေါ်ပြသပါ။".to_string(),
            ],
            "zh" => vec![
                "如果已服用超过两周，请不要在未就医的情况下突然停药——未标明的类固醇需要安全减量。".to_string(),
                "今天带上药瓶或标签照片到诊所或药房。".to_string(),
                "注意严重乏力、头晕、腹痛或面部/脚踝肿胀。".to_string(),
            ],
            _ => vec![
                "If taken for more than 2 weeks, DO NOT stop suddenly without seeing a doctor — undeclared steroids require safe tapering.".to_string(),
                "Bring the bottle or label photo to a clinic or pharmacist today.".to_string(),
                "Watch for severe weakness, dizziness, stomach pain, or swollen face/ankles.".to_string(),
            ],
        };
        return (title.to_string(), steps);
    }

    if haz.contains("cronobacter") {
        let (title, steps) = match lang {
            "zh" => (
                "如果婴儿已经喝了这种配方奶粉",
                vec![
                    "立即停止使用该罐产品，改用经核实安全的配方或喂养方式。".to_string(),
                    "如果婴儿出现发热、吃奶差、异常哭闹或异常嗜睡，请立即就医。".to_string(),
                    "保留罐子和批号，以便医生和监管机构追溯该批次。".to_string(),
                ],
            ),
            _ => (
                "If a baby already drank this formula",
                vec![
                    "Stop using the tin immediately and switch to a verified formula or safe feeding option.".to_string(),
                    "Seek urgent pediatric care if the infant develops fever, poor feeding, crying, or unusual drowsiness.".to_string(),
                    "Keep the tin and batch code so doctors and the FDA can trace the lot.".to_string(),
                ],
            ),
        };
        return (title.to_string(), steps);
    }

    if haz.contains("sibutramine") || haz.contains("tadalafil") {
        let (title, steps) = match lang {
            "zh" => (
                "如果你已经食用该产品",
                vec![
                    "立即停止食用，并饮用白开水。".to_string(),
                    "如果出现胸痛、心跳加快、昏厥或血压骤降，请立即就医。".to_string(),
                    "告诉医生官方公告中检出的具体成分（西布曲明/他达拉非）。".to_string(),
                ],
            ),
            _ => (
                "If you already consumed this product",
                vec![
                    "Stop consuming immediately and drink plain water.".to_string(),
                    "Seek emergency medical help right away if you feel chest pain, racing heartbeat, faintness, or sudden blood pressure drop.".to_string(),
                    "Tell the doctor the exact ingredient flagged in the official alert (Sibutramine / Tadalafil).".to_string(),
                ],
            ),
        };
        return (title.to_string(), steps);
    }

    if haz.contains("mercury") || haz.contains("lead") || haz.contains("hydroquinone") {
        let title = match lang {
            "my" => "ဤအလှကုန်ကို လိမ်းမိထားပါက",
            "zh" => "如果你已经涂抹了这种面霜或爽肤水",
            _ => "If you already applied this cream or toner",
        };
        let steps = match lang {
            "my" => vec![
                "အရေပြားပေါ်ရှိ အလှကုန်ကို ဆပ်ပြာအပျော့နှင့် ရေသန့်ဖြင့် ချက်ချင်းဆေးကြောပါ။".to_string(),
                "နေရောင်ခြည် တိုက်ရိုက်ထိတွေ့ခြင်းကို ရှောင်ကြဉ်ပြီး ဘူးကို လုံခြုံစွာ ပိတ်သိမ်းထားပါ။".to_string(),
                "အရေပြားနီမြန်းခြင်း၊ ယားယံခြင်း သို့မဟုတ် လက်တုန်/ခေါင်းကိုက်ခြင်း ဖြစ်ပါက ဆရာဝန်နှင့် ပြသပါ။".to_string(),
            ],
            "zh" => vec![
                "立即用温和肥皂和清水轻轻清洗皮肤上的产品。".to_string(),
                "停止使用该产品，密封保存并远离儿童，避免刺激部位受强烈日晒。".to_string(),
                "如果出现皮疹、皮肤变黑、手抖或持续头痛，请就医。".to_string(),
            ],
            _ => vec![
                "Wash the skin gently with mild soap and clean water right away.".to_string(),
                "Stop using the jar, keep it sealed away from children, and avoid harsh sunlight on irritated skin.".to_string(),
                "See a doctor if you notice rashes, skin darkening, tremors, or persistent headaches.".to_string(),
            ],
        };
        return (title.to_string(), steps);
    }

    match lang {
        "zh" => (
            "如果你已经使用了该产品".to_string(),
            vec![
                "立即停止使用该产品，并保留容器作为证据。".to_string(),
                "到当地诊所或药房咨询，并向他们出示此官方公告。".to_string(),
                "向所在国家的药品监管机构报告任何副作用。".to_string(),
            ],
        ),
        _ => (
            "If you already used this product".to_string(),
            vec![
                "Stop using the product immediately and keep the container as evidence."
                    .to_string(),
                "Consult a local clinic or pharmacist and show them this official alert."
                    .to_string(),
                "Report any side effects to your national FDA hotline.".to_string(),
            ],
        ),
    }
}

fn profile_triage_step(lang: &str, profile: Option<&str>) -> Option<String> {
    let profile = profile.unwrap_or("general");
    let step = match (profile, lang) {
        ("child", "my") => "ကလေးငယ် သို့မဟုတ် မွေးကင်းစဖြစ်ပါက ဖျားခြင်း၊ အားနည်းခြင်း၊ နို့မစုပ်နိုင်ခြင်း သို့မဟုတ် အလွန်အမင်း အိပ်ငိုက်ခြင်း ရှိပါက ကလေးဆရာဝန်ထံ ချက်ချင်းပြသပါ။",
        ("child", "ms") => "Jika bayi atau kanak-kanak terlibat, dapatkan bantuan pakar pediatrik segera jika demam, lemah, enggan menyusu, atau sangat mengantuk.",
        ("child", "th") => "หากเป็นทารกหรือเด็กเล็ก ให้พบกุมารแพทย์ทันทีหากมีไข้ อ่อนแรง ดูดนมน้อย หรือซึมผิดปกติ",
        ("child", "zh") => "如果涉及婴儿或儿童，出现发热、乏力、吃奶差或异常嗜睡，请立即联系儿科医生。",
        ("child", _) => "For a baby or child, contact a pediatrician promptly if there is fever, weakness, poor feeding, or unusual drowsiness.",
        ("pregnant", "my") => "ကိုယ်ဝန်ဆောင်ခြင်း သို့မဟုတ် နို့တိုက်နေပါက နောက်ထပ်မည်သည့်ဆေးမဆို မသောက်မီ သားဖွားဆရာဝန် သို့မဟုတ် ဆေးခန်းနှင့် တိုင်ပင်ပါ။",
        ("pregnant", "ms") => "Jika hamil atau menyusu, hubungi doktor atau klinik sebelum menggunakan produk lain.",
        ("pregnant", "th") => "หากกำลังตั้งครรภ์หรือให้นมบุตร โปรดปรึกษาแพทย์หรือคลินิกก่อนใช้ผลิตภัณฑ์อื่น",
        ("pregnant", "zh") => "如果怀孕或哺乳，在使用其他产品前请咨询医生或诊所。",
        ("pregnant", _) => "If pregnant or breastfeeding, contact your doctor or clinic before using anything else.",
        ("elderly", "my") => "သက်ကြီးရွယ်အို သို့မဟုတ် နှလုံး၊ ကျောက်ကပ်နှင့် သွေးတိုးရောဂါရှိပါက ဆရာဝန်နှင့် အမြန်ဆုံးတိုင်ပင်ပါ။",
        ("elderly", "ms") => "Jika anda warga emas atau mempunyai masalah jantung, buah pinggang, atau tekanan darah, dapatkan nasihat doktor segera.",
        ("elderly", "th") => "หากเป็นผู้สูงอายุหรือมีโรคหัวใจ ไต หรือความดันโลหิต ควรปรึกษาแพทย์โดยเร็ว",
        ("elderly", "zh") => "如果你年长，或有心脏、肾脏、血压问题，请尽快就医。",
        ("elderly", _) => "If you are an older adult or have heart, kidney, or blood-pressure conditions, seek medical advice promptly.",
        _ => return None,
    };
    Some(step.to_string())
}

fn used_triage_steps(
    rec: &RecallRecord,
    lang: &str,
    profile: Option<&str>,
) -> (String, Vec<String>) {
    let (title, mut steps) = hazard_triage_steps(rec, lang);
    if let Some(step) = profile_triage_step(lang, profile) {
        steps.push(step);
    }
    (title, steps)
}

fn build_triage_surface(
    surface_id: String,
    mode: &str,
    rec: &RecallRecord,
    lang: &str,
    profile: Option<&str>,
) -> A2uiChatResponse {
    let share_text = build_family_share_text(rec, lang);
    let (title, badge_lbl, tone, steps) = if mode == "used" {
        let (t, s) = used_triage_steps(rec, lang, profile);
        (t, "HEALTH GUIDANCE — ALREADY USED", "red", s)
    } else {
        (
            format!("Safe disposal & reporting for {}", rec.product_name),
            "NOT USED YET — SAFE DISPOSAL",
            "amber",
            rec.reporting_steps.clone(),
        )
    };

    let speak_text = format!("{}. {}", title, steps.join(" "));

    let mut components = vec![
        col("root", vec!["t_card"]),
        card("t_card", "t_col", tone),
        badge("t_badge", badge_lbl, tone),
        text_node("t_title", literal(&title), "h3"),
    ];

    let mut col_children = vec!["t_badge".to_string(), "t_title".to_string()];
    if lang == "fil" {
        col_children.push("t_translation_note".to_string());
        components.push(text_node(
            "t_translation_note",
            literal("Paalala: Ang hazard-specific na gabay na medikal ay ipinapakita sa English habang hinihintay ang pagsusuri ng salin sa Filipino."),
            "caption",
        ));
    }
    for (idx, step) in steps.iter().enumerate() {
        let sid = format!("t_step_{}", idx);
        col_children.push(sid.clone());
        components.push(text_node(
            &sid,
            literal(format!("{}. {}", idx + 1, step)),
            "body",
        ));
    }

    col_children.push("t_div".to_string());
    col_children.push("t_actions".to_string());
    components.push(divider("t_div"));
    components.push(row("t_actions", vec!["t_speak", "t_share", "t_src"]));
    components.push(button(
        "t_speak",
        "Read aloud",
        "speak_text",
        json!({ "text": speak_text }),
        "secondary",
    ));
    components.push(button(
        "t_share",
        "Warn my family",
        "share_family",
        json!({ "text": share_text, "title": format!("Recall Alert: {}", rec.product_name) }),
        "primary",
    ));
    components.push(button(
        "t_src",
        "Official notice",
        "open_url",
        json!({ "url": rec.official_source_url }),
        "secondary",
    ));

    let refs: Vec<&str> = col_children.iter().map(|s| s.as_str()).collect();
    components.insert(2, col("t_col", refs));

    wrap_a2ui(surface_id, vec![], components)
}

fn build_record_list_surface(
    surface_id: String,
    title: &str,
    subtitle: &str,
    records: &[RecallRecord],
    lang: &str,
) -> A2uiChatResponse {
    let mut components = vec![
        text_node("title", literal(title), "h3"),
        text_node("subtitle", literal(subtitle), "caption"),
    ];
    let mut root_children: Vec<String> = vec!["title".to_string(), "subtitle".to_string()];

    for (idx, rec) in records.iter().take(4).enumerate() {
        let card_id = format!("rec_card_{}", idx);
        let body_id = format!("rec_body_{}", idx);
        let top_id = format!("rec_top_{}", idx);
        let name_id = format!("rec_name_{}", idx);
        let haz_id = format!("rec_haz_{}", idx);
        let ids_id = format!("rec_ids_{}", idx);
        let actions_id = format!("rec_act_{}", idx);
        let btn_check = format!("rec_check_{}", idx);
        let btn_share = format!("rec_share_{}", idx);

        root_children.push(card_id.clone());

        components.push(card(&card_id, &body_id, "neutral"));
        components.push(col(
            &body_id,
            vec![&top_id, &name_id, &haz_id, &ids_id, &actions_id],
        ));
        components.push(badge(
            &top_id,
            &format!("{} ({}) · {}", rec.agency, rec.country_code, rec.category),
            "red",
        ));
        components.push(text_node(&name_id, literal(&rec.product_name), "h3"));
        components.push(text_node(
            &haz_id,
            literal(rec.plain_language_summary.for_lang(lang)),
            "body",
        ));
        components.push(text_node(
            &ids_id,
            literal(format!(
                "Reg: {} · Batch: {}",
                rec.registration_no, rec.batch_no
            )),
            "caption",
        ));
        components.push(row(&actions_id, vec![&btn_check, &btn_share]));
        components.push(button(
            &btn_check,
            "Check this product",
            "run_match",
            json!({
                "product_name": rec.product_name,
                "registration_no": rec.registration_no,
                "batch_no": rec.batch_no
            }),
            "primary",
        ));
        components.push(button(
            &btn_share,
            "Warn my family",
            "share_family",
            json!({
                "text": build_family_share_text(rec, lang),
                "title": format!("Recall Alert: {}", rec.product_name)
            }),
            "secondary",
        ));
    }

    let child_refs: Vec<&str> = root_children.iter().map(|s| s.as_str()).collect();
    components.insert(0, col("root", child_refs));

    wrap_a2ui(surface_id, vec![], components)
}

fn build_reporting_help_surface(surface_id: String, lang: &str) -> A2uiChatResponse {
    let (title, s1, s2, s3, speak_text) = match lang {
        "my" => (
            "မသင်္ကာဖွယ် ထုတ်ကုန်တစ်ခုကို မည်သို့တိုင်ကြားမည်နည်း",
            "၁။ ထုတ်ကုန်ကို ချက်ချင်းအသုံးပြုခြင်း ရပ်တန့်ပြီး ဘူးနှင့် ဘောက်ချာကို သိမ်းထားပါ။",
            "၂။ တံဆိပ်၊ မှတ်ပုံတင်အမှတ်နှင့် Batch နံပါတ်ကို ဓာတ်ပုံရိုက်ထားပါ။",
            "၃။ မြန်မာ FDA သို့မဟုတ် မြို့နယ်ကျန်းမာရေးဌာနသို့ တိုင်ကြားပါ။",
            "ထုတ်ကုန်ကို ချက်ချင်းရပ်တန့်ပါ။ တံဆိပ်နှင့် ဘောက်ချာကို ဓာတ်ပုံရိုက်ပြီး မြန်မာ FDA သို့ တိုင်ကြားပါ။",
        ),
        "ms" => (
            "Cara melaporkan produk yang mencurigakan",
            "1. Hentikan penggunaan serta-merta dan simpan bungkusan serta resit.",
            "2. Ambil gambar jelas label, nombor pendaftaran, dan nombor kelompok.",
            "3. Laporkan melalui portal ConSERF NPRA Malaysia atau farmasi terdekat.",
            "Hentikan penggunaan serta-merta, ambil gambar label, dan laporkan kepada NPRA atau pihak berkuasa tempatan.",
        ),
        "th" => (
            "วิธีแจ้งเตือนผลิตภัณฑ์ต้องสงสัย",
            "1. หยุดใช้ทันทีและเก็บบรรจุภัณฑ์พร้อมใบเสร็จไว้เป็นหลักฐาน",
            "2. ถ่ายภาพฉลาก เลขทะเบียน และหมายเลขล็อตให้ชัดเจน",
            "3. แจ้งสำนักงานคณะกรรมการอาหารและยา (อย.) หรือคลินิกใกล้บ้าน",
            "หยุดใช้ทันที ถ่ายภาพฉลากและเลขล็อต แล้วแจ้งหน่วยงาน อย. ใกล้บ้าน",
        ),
        "fil" => (
            "Paano mag-ulat ng kahina-hinalang produkto",
            "1. Itabi ang produkto at resibo kung mayroon.",
            "2. Kunan ng malinaw na larawan ang label at numero ng batch.",
            "3. Iulat ito sa Philippine FDA at ilakip ang opisyal na abiso.",
            "Itabi ang produkto, kunan ng larawan ang label at batch, at iulat ito sa Philippine FDA.",
        ),
        "zh" => (
            "如何举报可疑产品",
            "1. 立即停止使用，并保留包装和收据。",
            "2. 拍摄正面标签、注册编号和批号的清晰照片。",
            "3. 向所在国家的药品监管机构举报（马来西亚 NPRA、菲律宾 FDA 或新加坡 HSA）。",
            "立即停止使用该产品。保留包装和收据，拍摄标签和批号照片，并向国家药品监管机构举报。",
        ),
        _ => (
            "How to report a recalled or suspicious product",
            "1. Stop using the item right away and keep the package and receipt.",
            "2. Take clear photos of the front label, registration number, and batch code.",
            "3. Report it to your national FDA (Malaysia NPRA, Philippines FDA, or Singapore HSA).",
            "Stop using the product right away. Keep the package and receipt, take clear photos of the label and batch number, and report it to your national FDA.",
        ),
    };

    let components = vec![
        col("root", vec!["help_card"]),
        card("help_card", "help_col", "neutral"),
        col(
            "help_col",
            vec!["h_title", "h_1", "h_2", "h_3", "h_div", "h_actions"],
        ),
        text_node("h_title", literal(title), "h3"),
        text_node("h_1", literal(s1), "body"),
        text_node("h_2", literal(s2), "body"),
        text_node("h_3", literal(s3), "body"),
        divider("h_div"),
        row("h_actions", vec!["btn_listen", "btn_browse"]),
        button(
            "btn_listen",
            "Read steps aloud",
            "speak_text",
            json!({ "text": speak_text }),
            "secondary",
        ),
        button(
            "btn_browse",
            "Show recent recalls",
            "send_prompt",
            json!({ "message": "Show recent recalls" }),
            "primary",
        ),
    ];

    wrap_a2ui(surface_id, vec![], components)
}

fn build_verdict_surface(
    surface_id: String,
    query: &str,
    registry: &RecallRegistry,
    lang: &str,
) -> A2uiChatResponse {
    let input = ScanInput {
        product_name: Some(query.to_string()),
        registration_no: None,
        batch_no: None,
        lang: Some(lang.to_string()),
    };
    let res = match_against_registry(&input, &registry.all());

    let (tone, badge_label) = match res.verdict {
        VerdictLevel::Red => ("red", "OFFICIAL RECALL MATCH"),
        VerdictLevel::Amber => ("amber", "POSSIBLE MATCH — CHECK LABEL"),
        VerdictLevel::SlateGray => ("gray", "UNVERIFIED — NOT ON SYNCED LIST"),
    };

    let speak_text = format!("{}. {}", res.verdict_label, res.plain_language_summary);

    let mut data_contents = vec![
        json!({ "key": "verdict_title", "valueString": res.verdict_label }),
        json!({ "key": "summary", "valueString": res.plain_language_summary }),
        json!({ "key": "guardrail", "valueString": res.guardrail_notice }),
    ];

    let mut card_children = vec!["v_badge", "v_title", "v_summary", "v_guardrail"];
    let mut components = vec![
        badge("v_badge", badge_label, tone),
        text_node("v_title", path_ref("verdict_title"), "h3"),
        text_node("v_summary", path_ref("summary"), "body"),
        text_node("v_guardrail", path_ref("guardrail"), "caption"),
    ];

    if let Some(ref rec) = res.matched_record {
        data_contents.push(json!({
            "key": "record_meta",
            "valueString": format!(
                "Cross-border alert: {} ({}) · {} · Reg: {} · Batch: {}",
                rec.agency, rec.country_code, rec.hazard_substance, rec.registration_no, rec.batch_no
            )
        }));
        card_children.push("v_meta");
        components.push(text_node("v_meta", path_ref("record_meta"), "caption"));

        // 2-Tap "Already Used It?" Guided Triage prompt right inside the A2UI card
        card_children.push("v_triage_q");
        card_children.push("v_triage_row");
        components.push(text_node(
            "v_triage_q",
            literal("Have you already used or eaten this product?"),
            "h3",
        ));
        components.push(row("v_triage_row", vec!["btn_used", "btn_unused"]));
        components.push(button(
            "btn_used",
            "Yes — already used it",
            "triage_used",
            json!({ "record_id": rec.id }),
            "primary",
        ));
        components.push(button(
            "btn_unused",
            "No — not opened yet",
            "triage_unused",
            json!({ "record_id": rec.id }),
            "secondary",
        ));

        card_children.push("v_div");
        card_children.push("v_actions");
        components.push(divider("v_div"));
        components.push(row(
            "v_actions",
            vec!["btn_speak", "btn_share", "btn_save", "btn_full"],
        ));
        components.push(button(
            "btn_speak",
            "Read aloud",
            "speak_text",
            json!({ "text": speak_text }),
            "secondary",
        ));
        components.push(button(
            "btn_share",
            "Warn my family",
            "share_family",
            json!({
                "text": build_family_share_text(rec, lang),
                "title": format!("Recall Alert: {}", rec.product_name)
            }),
            "secondary",
        ));
        components.push(button(
            "btn_save",
            "Save to Home Cabinet",
            "save_cabinet",
            json!({
                "product_name": rec.product_name,
                "registration_no": rec.registration_no,
                "batch_no": rec.batch_no
            }),
            "secondary",
        ));
        components.push(button(
            "btn_full",
            "Full check",
            "run_match",
            json!({
                "product_name": rec.product_name,
                "registration_no": rec.registration_no,
                "batch_no": rec.batch_no
            }),
            "secondary",
        ));
    } else {
        card_children.push("v_div");
        card_children.push("v_actions");
        components.push(divider("v_div"));
        components.push(row(
            "v_actions",
            vec!["btn_speak", "btn_save_unverified", "btn_open_scanner"],
        ));
        components.push(button(
            "btn_speak",
            "Read aloud",
            "speak_text",
            json!({ "text": speak_text }),
            "secondary",
        ));
        components.push(button(
            "btn_save_unverified",
            "Watch in Home Cabinet",
            "save_cabinet",
            json!({
                "product_name": query,
                "registration_no": "",
                "batch_no": ""
            }),
            "secondary",
        ));
        components.push(button(
            "btn_open_scanner",
            "Scan label photo",
            "open_tab",
            json!({ "tab": "scanner" }),
            "primary",
        ));
    }

    components.insert(0, col("root", vec!["verdict_card"]));
    components.insert(1, card("verdict_card", "verdict_col", tone));
    components.insert(2, col("verdict_col", card_children));

    wrap_a2ui(surface_id, data_contents, components)
}

fn build_ai_answer_surface(
    surface_id: String,
    title: &str,
    answer: &str,
    lang: &str,
) -> A2uiChatResponse {
    let (badge_label, read_label, recalls_label, report_label, scan_label, disclaimer) = match lang {
        "my" => (
            "AI အကူအညီ · တရားဝင်စာရင်းအခြေခံ",
            "အသံဖြင့်ဖတ်ရန်",
            "နောက်ဆုံးသတိပေးချက်များ",
            "တိုင်ကြားနည်း",
            "တံဆိပ်ဓာတ်ပုံရိုက်ရန်",
            "ဤအဖြေသည် ချိတ်ဆက်ထားသော တရားဝင်စာရင်းကို အခြေခံထားသည်။ စာရင်းတွင် မပါဝင်ခြင်းသည် ဘေးကင်းကြောင်း အာမခံချက် မဟုတ်ပါ။",
        ),
        "ms" => (
            "PEMBANTU AI · SUMBER RASMI",
            "Baca kuat",
            "Amaran terkini",
            "Cara melapor",
            "Imbas label",
            "Jawapan ini berdasarkan senarai rasmi yang disegerakkan. Tiada dalam senarai bukan jaminan keselamatan.",
        ),
        "th" => (
            "ผู้ช่วย AI · อ้างอิงรายการทางการ",
            "อ่านออกเสียง",
            "ประกาศล่าสุด",
            "วิธีแจ้งรายงาน",
            "สแกนฉลาก",
            "คำตอบนี้อ้างอิงรายการทางการที่เชื่อมต่อ การไม่พบในรายการไม่ได้รับประกันความปลอดภัย",
        ),
        "fil" => (
            "AI HELPER · OPISYAL NA LISTAHAN",
            "Basahin nang malakas",
            "Mga pinakabagong alerto",
            "Paano mag-ulat",
            "I-scan ang label",
            "Nakabatay ang sagot sa naka-sync na opisyal na listahan. Ang kawalan sa listahan ay hindi patunay na ligtas ang produkto.",
        ),
        "zh" => (
            "AI 助手 · 官方名单依据",
            "朗读",
            "最新召回",
            "如何举报",
            "扫描标签",
            "答案依据已同步的官方召回名单。名单中没有记录并不代表产品安全。",
        ),
        _ => (
            "AI HELPER · OFFICIAL LIST CONTEXT",
            "Read aloud",
            "Recent alerts",
            "How to report",
            "Scan a label",
            "Answers use the synced official recall list. Absence from the list is not proof of safety.",
        ),
    };

    let components = vec![
        col("root", vec!["ai_card"]),
        card("ai_card", "ai_col", "neutral"),
        col(
            "ai_col",
            vec![
                "ai_badge",
                "ai_title",
                "ai_body",
                "ai_disclaimer",
                "ai_div",
                "ai_actions",
            ],
        ),
        badge("ai_badge", badge_label, "neutral"),
        text_node("ai_title", literal(title), "h3"),
        text_node("ai_body", literal(answer), "body"),
        text_node("ai_disclaimer", literal(disclaimer), "caption"),
        divider("ai_div"),
        row(
            "ai_actions",
            vec!["ai_read", "ai_recalls", "ai_report", "ai_scan"],
        ),
        button(
            "ai_read",
            read_label,
            "speak_text",
            json!({ "text": format!("{}. {}", title, answer) }),
            "secondary",
        ),
        button(
            "ai_recalls",
            recalls_label,
            "send_prompt",
            json!({ "message": "Show recent recalls" }),
            "secondary",
        ),
        button(
            "ai_report",
            report_label,
            "send_prompt",
            json!({ "message": "How do I report a recalled product?" }),
            "secondary",
        ),
        button(
            "ai_scan",
            scan_label,
            "open_tab",
            json!({ "tab": "scanner" }),
            "primary",
        ),
    ];

    wrap_a2ui(surface_id, vec![], components)
}

fn looks_like_question(lower: &str) -> bool {
    let trimmed = lower.trim();
    if trimmed.ends_with('?') {
        return true;
    }
    let first = trimmed
        .split(|c: char| !c.is_alphanumeric())
        .next()
        .unwrap_or("");
    if matches!(
        first,
        "what"
            | "why"
            | "how"
            | "when"
            | "where"
            | "who"
            | "which"
            | "can"
            | "could"
            | "should"
            | "would"
            | "is"
            | "are"
            | "do"
            | "does"
            | "did"
            | "tell"
            | "explain"
            | "help"
            | "hello"
            | "hi"
            | "hey"
            | "thanks"
            | "thank"
    ) {
        return true;
    }

    // Myanmar, Thai, and Malay questions usually do not rely on a Latin question mark.
    if [
        "ဘာ",
        "ဘယ်",
        "လား",
        "သလား",
        "အဘယ်",
        "อะไร",
        "ทำไม",
        "อย่างไร",
        "ไหม",
        "มั้ย",
    ]
    .iter()
    .any(|marker| trimmed.contains(marker))
    {
        return true;
    }

    let malay_question_words = [
        "apa",
        "bagaimana",
        "kenapa",
        "mengapa",
        "adakah",
        "boleh",
        "bila",
        "berapa",
        "dimana",
    ];
    trimmed
        .split(|c: char| !c.is_alphanumeric())
        .filter(|token| !token.is_empty())
        .any(|token| malay_question_words.contains(&token))
}

fn product_mentioned<'a>(lower: &str, records: &'a [RecallRecord]) -> Option<&'a RecallRecord> {
    let compact = |s: &str| -> String {
        s.chars()
            .filter(|c| c.is_alphanumeric())
            .collect::<String>()
            .to_lowercase()
    };
    let lower_compact = compact(lower);
    records.iter().find(|rec| {
        let name = rec.product_name.to_lowercase();
        let name_compact = compact(&name);
        (name.len() >= 6 && lower.contains(&name))
            || (name_compact.len() >= 10 && lower_compact.contains(&name_compact))
            || (!rec.registration_no.is_empty()
                && lower.contains(&rec.registration_no.to_lowercase()))
    })
}

fn build_zero_typing_welcome(surface_id: String, lang: &str) -> A2uiChatResponse {
    let (title, body) = match lang {
        "my" => (
            "မည်သည့်ထုတ်ကုန်ကို စစ်ဆေးလိုပါသလဲ?",
            "စာရိုက်ရန်မလိုဘဲ အောက်ပါခလုတ်များကို နှိပ်နိုင်ပါသည် သို့မဟုတ် အသံဖြင့်ပြောနိုင်ပါသည်။ ASEAN နိုင်ငံအားလုံး၏ စာရင်းများကို တစ်ပြိုင်နက် စစ်ဆေးပေးပါမည်။",
        ),
        "ms" => (
            "Produk apa yang ingin anda semak?",
            "Ketik pilihan di bawah atau gunakan suara tanpa menaip. Kami menyemak pendaftaran rasmi ASEAN serentak.",
        ),
        "th" => (
            "คุณต้องการตรวจสอบสินค้าประเภทใด?",
            "แตะปุ่มด้านล่างหรือพูดแทนการพิมพ์ ระบบจะตรวจสอบฐานข้อมูลอาเซียนทั้งหมดพร้อมกัน",
        ),
        "fil" => (
            "Anong produkto ang nais mong suriin?",
            "Pumili ng kategorya sa ibaba, magsalita, o i-type ang pangalan sa label. Sinusuri namin ang mga naka-sync na listahan ng recall sa ASEAN.",
        ),
        "zh" => (
            "你要查询哪类产品？",
            "无需打字——点击下方类别、直接说出名称，或输入标签上的名称。我们会同时核对马来西亚、菲律宾和新加坡的官方登记。",
        ),
        _ => (
            "What kind of product are you checking?",
            "No typing needed — tap a category below, speak aloud, or type a label name. We check Malaysia, Philippines, and Singapore registries at once.",
        ),
    };

    let components = vec![
        col("root", vec!["welcome_card"]),
        card("welcome_card", "w_col", "neutral"),
        col("w_col", vec!["w_title", "w_body", "w_row1", "w_row2"]),
        text_node("w_title", literal(title), "h3"),
        text_node("w_body", literal(body), "body"),
        row("w_row1", vec!["c_cosmetic", "c_medicine", "c_food"]),
        row("w_row2", vec!["c_photo", "c_report"]),
        button(
            "c_cosmetic",
            "Skin Cream / Cosmetic",
            "send_prompt",
            json!({ "message": "cosmetic" }),
            "secondary",
        ),
        button(
            "c_medicine",
            "Herbal / Pain Pills",
            "send_prompt",
            json!({ "message": "medicine" }),
            "secondary",
        ),
        button(
            "c_food",
            "Baby Milk / Food",
            "send_prompt",
            json!({ "message": "food" }),
            "secondary",
        ),
        button(
            "c_photo",
            "Take Label Photo",
            "open_tab",
            json!({ "tab": "scanner" }),
            "primary",
        ),
        button(
            "c_report",
            "How to Report",
            "send_prompt",
            json!({ "message": "How do I report a recalled product?" }),
            "secondary",
        ),
    ];

    wrap_a2ui(surface_id, vec![], components)
}

/// Deterministic A2UI v0.8 router handling zero-typing menus, cross-border lookups,
/// interpretive "Already Used It?" triage flows, and grounded free-form helper answers.
pub async fn handle_chat(
    req: &A2uiChatRequest,
    registry: &RecallRegistry,
    client: &reqwest::Client,
) -> A2uiChatResponse {
    let lang = req.lang.as_deref().unwrap_or("en");
    let all = registry.all();

    // Handle structured A2UI button actions first (e.g., 2-tap triage)
    if let Some(ref action) = req.action {
        if action.name == "triage_used" || action.name == "triage_unused" {
            let rec_id = action
                .context
                .as_ref()
                .and_then(|c| c.get("record_id"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if let Some(rec) = all.iter().find(|r| r.id == rec_id) {
                let mode = if action.name == "triage_used" {
                    "used"
                } else {
                    "unused"
                };
                return build_triage_surface(
                    format!("triage_{}_{}", mode, rec.id),
                    mode,
                    rec,
                    lang,
                    req.profile.as_deref(),
                );
            }
        }
    }

    let raw_text = req
        .message
        .as_deref()
        .or_else(|| {
            req.action
                .as_ref()
                .and_then(|a| a.context.as_ref())
                .and_then(|c| c.get("message"))
                .and_then(|v| v.as_str())
        })
        .unwrap_or("")
        .trim();

    let lower = raw_text.to_lowercase();
    let surface_id = format!("surface_{}", lower.len().saturating_add(100));

    if lower.is_empty() || lower == "help" || lower == "hello" || lower == "hi" {
        return build_zero_typing_welcome(surface_id, lang);
    }

    if lower.contains("report") || lower.contains("တိုင်ကြား") {
        return build_reporting_help_surface(surface_id, lang);
    }

    // A named product gets the deterministic verdict before broad country/category intents.
    if let Some(rec) = product_mentioned(&lower, &all) {
        return build_verdict_surface(surface_id, &rec.product_name, registry, lang);
    }

    if lower.contains("malaysia") || lower.contains("npra") {
        let recs = registry.filter(Some("Malaysia"), None, None);
        return build_record_list_surface(
            surface_id,
            "Malaysia NPRA Recall Alerts",
            "Cross-border synced notices — tap Warn My Family to share.",
            &recs,
            lang,
        );
    }
    if lower.contains("philippines") {
        let recs = registry.filter(Some("Philippines"), None, None);
        return build_record_list_surface(
            surface_id,
            "Philippines FDA Recall Alerts",
            "Cross-border synced notices — tap Warn My Family to share.",
            &recs,
            lang,
        );
    }
    if lower.contains("singapore") || lower.contains("hsa") {
        let recs = registry.filter(Some("Singapore"), None, None);
        return build_record_list_surface(
            surface_id,
            "Singapore HSA Recall Alerts",
            "Cross-border synced notices — tap Warn My Family to share.",
            &recs,
            lang,
        );
    }
    if lower == "cosmetic" || lower == "cosmetics" || lower == "skin cream" {
        let recs = registry.filter(None, Some("Cosmetic"), None);
        return build_record_list_surface(
            surface_id,
            "Recalled Skin Creams & Cosmetics",
            "Tap any item to check or share a family warning.",
            &recs,
            lang,
        );
    }
    if lower == "medicine" || lower == "medicines" || lower == "herbal" {
        let recs = registry.filter(None, Some("Medicine"), None);
        return build_record_list_surface(
            surface_id,
            "Recalled Medicines & Herbal Capsules",
            "Tap any item to check or share a family warning.",
            &recs,
            lang,
        );
    }
    if lower == "food" || lower == "baby milk" || lower == "infant formula" {
        let recs = registry.filter(None, Some("Food"), None);
        return build_record_list_surface(
            surface_id,
            "Recalled Food & Baby Formula",
            "Tap any item to check or share a family warning.",
            &recs,
            lang,
        );
    }
    if lower.contains("recent") || lower.contains("all recalls") {
        let recs = registry.all();
        return build_record_list_surface(
            surface_id,
            "Recent ASEAN Recall Alerts",
            "Synced notices across Malaysia, Philippines, and Singapore.",
            &recs,
            lang,
        );
    }

    // A likely product name still gets the deterministic, guardrailed verdict card.
    let probe = match_against_registry(
        &ScanInput {
            product_name: Some(raw_text.to_string()),
            ..Default::default()
        },
        &all,
    );
    if probe.verdict != VerdictLevel::SlateGray {
        return build_verdict_surface(surface_id, raw_text, registry, lang);
    }

    // A genuine question that is not a product lookup goes to the grounded AI helper.
    if looks_like_question(&lower) {
        let shortlist = ai_retrieval::shortlist_for_text(&all, raw_text, 10);
        if let Ok(answer) =
            groq::answer_question(client, &shortlist, raw_text, &req.history, lang).await
        {
            return build_ai_answer_surface(surface_id, &answer.title, &answer.answer, lang);
        }
    }

    build_verdict_surface(surface_id, raw_text, registry, lang)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::LocalizedSummary;

    fn record(batch: &str, fil_summary: &str) -> RecallRecord {
        RecallRecord {
            id: "rec-1".to_string(),
            product_name: "La Bliss Skin Brightening Cream".to_string(),
            brand: "La Bliss".to_string(),
            category: "Cosmetic".to_string(),
            registration_no: "NOT100200697K".to_string(),
            batch_no: batch.to_string(),
            agency: "Malaysia NPRA".to_string(),
            country_code: "MY".to_string(),
            hazard_substance: "Tretinoin".to_string(),
            warning_level: "Official public alert".to_string(),
            recall_date: "2026-11-26".to_string(),
            official_source_url: "https://www.npra.gov.my/notice".to_string(),
            plain_language_summary: LocalizedSummary {
                en: "Official summary.".to_string(),
                my: String::new(),
                ms: "Ringkasan rasmi.".to_string(),
                th: String::new(),
                fil: fil_summary.to_string(),
            },
            reporting_steps: vec![],
            provenance: None,
            translation_metadata: None,
        }
    }

    #[test]
    fn family_share_text_omits_empty_batch_and_uses_localized_fields() {
        for lang in ["en", "ms", "zh", "fil"] {
            let text = build_family_share_text(&record("", "Opisyal na buod."), lang);
            assert!(!text.contains("Batch: "), "{lang}: {text}");
            assert!(!text.contains("Kelompok: "), "{lang}: {text}");
            assert!(!text.contains("批号： |"), "{lang}: {text}");
            assert!(text.contains("NOT100200697K"), "{lang}: {text}");
            assert!(
                text.contains("https://www.npra.gov.my/notice"),
                "{lang}: {text}"
            );
        }
        let empty_batch = build_family_share_text(&record("", "Opisyal na buod."), "en");
        assert!(!empty_batch.contains("Batch"));
        let zh = build_family_share_text(&record("B2604A", "Opisyal na buod."), "zh");
        assert!(zh.contains("批号：B2604A"));
        assert!(zh.contains("官方摘要暂无中文版本"));
        assert!(zh.contains("Official summary."));
        let fil = build_family_share_text(&record("B2604A", "Opisyal na buod."), "fil");
        assert!(fil.contains("Opisyal na buod."));
        assert!(!fil.contains("Wala pang nasuring salin"));
    }
}
