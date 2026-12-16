import React, { useEffect, useRef, useState } from "react";
import {
  AppState,
  Alert,
  Animated,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  SafeAreaProvider,
  SafeAreaView,
} from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as ImagePicker from "expo-image-picker";
import * as Speech from "expo-speech";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { DARK_THEME, LIGHT_THEME } from "./src/theme";
import {
  A2uiAction,
  CabinetItem,
  ClaimVerification,
  ExplainResponse,
  LangCode,
  MobileAlert,
  MatchResponse,
  RecallMeta,
  RecallRecord,
  SourceHealthResponse,
} from "./src/types";
import {
  buildFamilyShareText,
  clearCachedRecalls,
  explainVerdict,
  fetchMeta,
  fetchRecalls,
  fetchSourceHealth,
  getCachedRecallsSavedAt,
  matchProduct,
  scanLabelPhoto,
  sendA2uiChat,
  submitRecordReport,
  TTS_LOCALE,
  verifyClaim,
} from "./src/api";
import { A2uiRenderer } from "./src/components/A2uiRenderer";
import { ScoreMeter, TypingDots } from "./src/components/MicroWidgets";
import { TactileButton } from "./src/components/TactileButton";
import { HeatScreen } from "./src/HeatScreen";
import { FoodScreen } from "./src/FoodScreen";
import { advanceEscalation, getEscalation, Escalation, EscalationState } from "./src/escalation";
import { ESCALATION_ACTION_LABELS, ESCALATION_LABELS, nextStates } from "./src/escalation-model";
import {
  sourceHealthLine,
  sourceNeedsAttention,
  sourceProvenanceLine,
  sourceStatusLabel,
  sourceStatusTone,
} from "./src/source-health";
import { displayedSummary, speechLangFor, translationLabel, translationNotice, translationStatusFor } from "./src/translation";

const CABINET_STORAGE_KEY = "recallradar_mobile_cabinet_v1";
const SERVER_STORAGE_KEY = "recallradar_mobile_server_url_v1";
const CHECKS_STORAGE_KEY = "recallradar_mobile_checks_v1";
const ALERTS_STORAGE_KEY = "recallradar_mobile_alerts_v1";
const AUTO_ALERTS_STORAGE_KEY = "recallradar_mobile_auto_alerts_v1";
const PROFILE_STORAGE_KEY = "recallradar_mobile_profile_v1";
const LANG_STORAGE_KEY = "recallradar_mobile_language_v1";
const DARK_MODE_STORAGE_KEY = "recallradar_mobile_dark_mode_v1";
const LARGE_TEXT_STORAGE_KEY = "recallradar_mobile_large_text_v1";
const BUILD_PROFILE = process.env.EXPO_PUBLIC_BUILD_PROFILE || "development";
const CONFIGURED_SERVER_URL = process.env.EXPO_PUBLIC_API_BASE_URL?.trim() || "";
const DEFAULT_SERVER_URL = BUILD_PROFILE === "development" ? CONFIGURED_SERVER_URL || "http://localhost:8080" : CONFIGURED_SERVER_URL;

type TabId = "check" | "helper" | "rumor" | "cabinet" | "list" | "heat" | "food" | "sources";

const LABEL_FIELDS = [
  ["product_name", "Product name"],
  ["registration_no", "Registration number"],
  ["batch_no", "Batch / lot number"],
] as const;

const UI_STRINGS: Partial<Record<LangCode, Record<string, string>>> = {
  fil: {
    check: "Suriin",
    helper: "Tulong",
    rumor: "Mensahe",
    cabinet: "Listahan",
    list: "Mga recall",
    sources: "Sources",
    check_product: "Suriin ang produkto",
    scan_label: "I-scan ang label o i-type ang pangalan",
    cabinet_title: "Aking Cabinet",
    auto_title: "Awtomatikong pagsusuri",
    auto_description: "Kailangan ng live data at matagumpay na sync ng kahit isang ahensya. Suriin kada 10 minuto habang bukas at online ang app.",
    auto_switch: "I-on ang awtomatikong pagsusuri",
    auto_privacy: "Ipinapadala ang detalye ng produkto sa configured server para maitugma; nananatili sa telepono ang Cabinet list.",
    rumor_title: "Suriin ang ipinasa na mensahe",
    rumor_hint: "I-paste ang babala o mag-upload ng screenshot.",
    check_message: "Suriin ang mensahe",
    source_title: "Coverage ng sources",
    source_hint: "Mga source at huling matagumpay na update.",
    refresh_status: "I-refresh ang status ng source",
    source_records: "record ang naka-load",
    source_updated: "huling matagumpay na update",
    report_issue: "Iulat ang problema",
    send_report: "Ipadala ang ulat",
    profile: "Sinusuri para kay",
    general: "Pangkalahatan",
    child: "Bata",
    pregnant: "Buntis / nagpapasuso",
    elderly: "Nakatatanda",
    english_fallback: "Wala pang nasuring salin sa Filipino; English ang buod na ipinapakita.",
    read_aloud: "Basahin nang malakas",
    warn_family: "Babalaan ang pamilya",
    already_used: "Nagamit na ba?",
    ask: "Itanong",
    check_all: "Suriin lahat",
    saved_private: "Naka-save nang pribado sa teleponong ito. Hindi kailangan ng login. Gumagana offline.",
    no_saved_items: "Wala pang naka-save. Mag-save ng produkto mula sa tab na Suriin para mabantayan.",
    status: "Katayuan",
    not_checked: "Hindi pa nasusuri",
    alert_inbox: "Inbox ng mga alerto sa recall",
    mark_read: "Markahang nabasa",
    no_alerts: "Wala pang alerto. Suriin ang Cabinet para maghanap ng tugma.",
    official_notice: "Opisyal na abiso",
    choose_screenshot: "Pumili ng screenshot",
    screenshot_selected: "May napiling screenshot · pumili muli",
    share_correction: "Ibahagi ang pagwawasto",
    profile_title: "Profile ng sambahayan",
    profile_hint: "Piliin kung para kanino ang pagsusuri. Nananatili ang pagpili sa teleponong ito.",
    close: "Isara",
    issue_type: "Uri ng problema",
    broken_source: "Sirâ na link ng source",
    wrong_match: "Hindi tugma ang produkto o batch",
    missing_details: "May kulang na detalye",
    other_issue: "Iba pa",
    report_placeholder: "Ilarawan ang problema. Huwag magsama ng personal o pangkalusugang impormasyon.",
    report_privacy: "Ipapadala ang ulat sa review console. Huwag magsama ng pangalan, contact, o personal na impormasyong pangkalusugan.",
    trusted_help: "Mapagkakatiwalaang tulong kung hindi sigurado",
    trusted_help_body: "Hindi nagdi-diagnose o nagpapatunay ng kaligtasan ang app na ito. Kung may masamang pakiramdam o kailangan ng payong pangkalusugan, gamitin ang lokal na emergency o health service. Para sa tanong tungkol sa record, gamitin ang source ng regulator o mag-ulat ng problema para sa review.",
    why_ai: "Bakit gumagamit ng AI",
    why_ai_body: "Makakatulong ang AI sa pagbasa ng label o pag-route ng tanong. Hindi nito pinagpapasyahan kung ligtas ang produkto. Ang match ay kinuwenta mula sa naka-sync na opisyal na record.",
    sending: "Ipinapadala…",
    checking: "Sinusuri…",
  },
};

function localizedCopy(lang: LangCode, key: string, fallback: string): string {
  return UI_STRINGS[lang]?.[key] || fallback;
}

function parseStoredJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function normalizeServerUrl(value: string | null | undefined): string | null {
  const trimmed = (value || "").trim().replace(/\/+$/, "");
  const pattern = BUILD_PROFILE === "development"
    ? /^https?:\/\/[^\s/]+(?:\/[^\s]*)?$/i
    : /^https:\/\/[^\s/]+(?:\/[^\s]*)?$/i;
  return pattern.test(trimmed) ? trimmed : null;
}

function relativeTime(unixSeconds?: number | null): string {
  if (!unixSeconds) return "not reported";
  const seconds = Math.max(0, Math.floor(Date.now() / 1000 - unixSeconds));
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

function freshnessState(unixSeconds?: number | null, status = "ok"): "fresh" | "aging" | "stale" | "unavailable" | "unknown" {
  if (status === "error" || status === "failed") return "unavailable";
  if (!unixSeconds) return "unknown";
  const age = Math.max(0, Math.floor(Date.now() / 1000 - unixSeconds));
  if (age < 86400) return "fresh";
  if (age < 604800) return "aging";
  return "stale";
}

interface ChatTurn {
  id: string;
  role: "user" | "a2ui";
  text?: string;
  messages?: any[];
}

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [largeText, setLargeText] = useState(false);
  const [lang, setLang] = useState<LangCode>("en");
  const [tab, setTab] = useState<TabId>("check");
  const [showMoreTabs, setShowMoreTabs] = useState(false);
  const [checksCount, setChecksCount] = useState(0);

  const [serverUrl, setServerUrl] = useState(DEFAULT_SERVER_URL);
  const [showServerConfig, setShowServerConfig] = useState(false);

  const [productName, setProductName] = useState("");
  const [regNo, setRegNo] = useState("");
  const [batchNo, setBatchNo] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [matchResult, setMatchResult] = useState<MatchResponse | null>(null);
  const [explanation, setExplanation] = useState<ExplainResponse | null>(null);
  const explainRequestSeq = useRef(0);
  const [reviewingLabel, setReviewingLabel] = useState(false);
  const [checkingLabel, setCheckingLabel] = useState(false);
  const labelRequestInProgress = useRef(false);
  const checkScroll = useRef<ScrollView>(null);

  const [recalls, setRecalls] = useState<RecallRecord[]>([]);
  const [cachedRecallsSavedAt, setCachedRecallsSavedAt] = useState<number | null>(null);
  const [cabinet, setCabinet] = useState<CabinetItem[]>([]);
  const [meta, setMeta] = useState<RecallMeta | null>(null);
  const [sourceHealth, setSourceHealth] = useState<SourceHealthResponse | null>(null);
  const [escalation, setEscalation] = useState<Escalation | null>(null);
  const [passport, setPassport] = useState<any | null>(null);
  const [passportBusy, setPassportBusy] = useState(false);
  const [alerts, setAlerts] = useState<MobileAlert[]>([]);
  const [autoAlertsEnabled, setAutoAlertsEnabled] = useState(false);
  const [profileRole, setProfileRole] = useState("general");
  const [showProfilePicker, setShowProfilePicker] = useState(false);
  const [claimText, setClaimText] = useState("");
  const [claimImageBase64, setClaimImageBase64] = useState<string | null>(null);
  const [claimImageMime, setClaimImageMime] = useState("image/jpeg");
  const [claimResult, setClaimResult] = useState<ClaimVerification | null>(null);
  const [claimBusy, setClaimBusy] = useState(false);
  const [reportTarget, setReportTarget] = useState<RecallRecord | null>(null);
  const [reportCategory, setReportCategory] = useState("broken_source");
  const [reportMessage, setReportMessage] = useState("");
  const [reportBusy, setReportBusy] = useState(false);

  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [isHelperLoading, setIsHelperLoading] = useState(false);

  const verdictPop = useRef(new Animated.Value(0)).current;
  const latestCheckState = useRef({ cabinet, alerts, recalls, lang, serverUrl });
  const theme = darkMode ? DARK_THEME : LIGHT_THEME;
  const fs = largeText ? 1.16 : 1.0;
  const sourceToneColor = (tone: string) =>
    tone === "ok" ? theme.green : tone === "bad" ? theme.red : tone === "warn" ? theme.amber : theme.muted;

  const clearOfflineData = () => {
    Alert.alert(
      "Delete local data?",
      "This removes the cached recall list, Cabinet items, alerts, and check count from this phone. It does not delete anything from the configured server.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await Promise.all([
                clearCachedRecalls(),
                AsyncStorage.multiRemove([CABINET_STORAGE_KEY, ALERTS_STORAGE_KEY, CHECKS_STORAGE_KEY]),
              ]);
              setRecalls([]);
              setCachedRecallsSavedAt(null);
              setCabinet([]);
              setAlerts([]);
              setChecksCount(0);
              setMeta(null);
              setMatchResult(null);
              Alert.alert("Local data deleted", "The app will rebuild its offline copy after the next successful refresh.");
            } catch {
              Alert.alert("Could not delete local data", "Storage could not complete the deletion. Try again after freeing device space.");
            }
          },
        },
      ],
    );
  };

  useEffect(() => {
    latestCheckState.current = { cabinet, alerts, recalls, lang, serverUrl };
  }, [cabinet, alerts, recalls, lang, serverUrl]);

  useEffect(() => {
    let active = true;
    const recordId = matchResult?.matched_record?.id;
    if (!recordId) {
      setEscalation(null);
      return;
    }
    getEscalation(recordId)
      .then((value) => {
        if (active) setEscalation(value);
      })
      .catch(() => {
        if (active) setEscalation(null);
      });
    return () => {
      active = false;
    };
  }, [matchResult?.matched_record?.id]);

  useEffect(() => {
    (async () => {
      const savedUrl = await AsyncStorage.getItem(SERVER_STORAGE_KEY);
      const url = normalizeServerUrl(savedUrl) || DEFAULT_SERVER_URL;
      setServerUrl(url);

      const savedCab = await AsyncStorage.getItem(CABINET_STORAGE_KEY);
      setCabinet(parseStoredJson<CabinetItem[]>(savedCab, []));

      const savedCount = await AsyncStorage.getItem(CHECKS_STORAGE_KEY);
      if (savedCount) setChecksCount(Number(savedCount) || 0);

      const savedAlerts = await AsyncStorage.getItem(ALERTS_STORAGE_KEY);
      setAlerts(parseStoredJson<MobileAlert[]>(savedAlerts, []));
      const savedAutoAlerts = await AsyncStorage.getItem(AUTO_ALERTS_STORAGE_KEY);
      const savedProfile = await AsyncStorage.getItem(PROFILE_STORAGE_KEY);
      if (savedProfile) setProfileRole(savedProfile);
      const savedDarkMode = await AsyncStorage.getItem(DARK_MODE_STORAGE_KEY);
      if (savedDarkMode !== null) setDarkMode(savedDarkMode === "true");
      const savedLargeText = await AsyncStorage.getItem(LARGE_TEXT_STORAGE_KEY);
      if (savedLargeText !== null) setLargeText(savedLargeText === "true");
      const savedLang = await AsyncStorage.getItem(LANG_STORAGE_KEY);
      const preferredLang = (["en", "fil", "ms", "th"] as string[]).includes(savedLang || "")
        ? (savedLang as LangCode)
        : "en";
      setLang(preferredLang);

      const items = await fetchRecalls(url);
      setRecalls(items);
      setCachedRecallsSavedAt(await getCachedRecallsSavedAt());
      try {
        const loadedMeta = await fetchMeta(url);
        setMeta(loadedMeta);
        const autoReady = loadedMeta.data_mode === "live" && loadedMeta.source_coverage?.some((source) => source.status === "ok");
        if (savedAutoAlerts === "true" && autoReady) {
          setAutoAlertsEnabled(true);
        } else {
          setAutoAlertsEnabled(false);
          await AsyncStorage.setItem(AUTO_ALERTS_STORAGE_KEY, "false");
        }
      } catch {
        setMeta(null);
        setAutoAlertsEnabled(false);
        await AsyncStorage.setItem(AUTO_ALERTS_STORAGE_KEY, "false");
      }

      try {
        setSourceHealth(await fetchSourceHealth(url));
      } catch {
        // The Sources tab will explain that no cached health report is available.
      }

      try {
        const welcome = await sendA2uiChat(url, "help", null, preferredLang, savedProfile || "general");
        setChatTurns([{ id: "init", role: "a2ui", messages: welcome.messages }]);
      } catch {
        // Offline cache mode still works for Check & Cabinet tabs
      }
    })();
  }, []);

  const animateVerdictIn = () => {
    verdictPop.setValue(0);
    Animated.spring(verdictPop, {
      toValue: 1,
      speed: 16,
      bounciness: 9,
      useNativeDriver: true,
    }).start();
  };

  const bumpChecks = async () => {
    const next = checksCount + 1;
    setChecksCount(next);
    await AsyncStorage.setItem(CHECKS_STORAGE_KEY, String(next));
  };

  const speak = (text: string, speakLang: LangCode = lang) => {
    Speech.stop();
    Speech.speak(text, { language: TTS_LOCALE[speakLang] });
  };

  const shareFamily = async (text: string, title = "Official Recall Warning") => {
    try {
      await Share.share({ title, message: text });
    } catch {
      Alert.alert("Share failed", "Could not open share menu.");
    }
  };

  const shareEvidencePassport = async (result: MatchResponse) => {
    const record = result.matched_record;
    const sourceUrl = record?.official_source_url || "";
    if (!record || !/^https:\/\//i.test(sourceUrl)) {
      Alert.alert("Passport unavailable", "A matched official record with an HTTPS source is required.");
      return;
    }
    const comparedFields = result.field_breakdown.filter(
      (field) => field.input_value.trim() && field.matched_value.trim(),
    ).length;
    const passport = {
      schema: "evidence-passport.v1",
      scope: "local-only",
      source: {
        authority: record.agency,
        jurisdiction: record.country_code,
        snapshot_id: record.id,
        official_url: sourceUrl,
      },
      evidence: {
        matched_field_count: comparedFields,
        verdict: result.verdict,
        score: result.final_score,
      },
      snapshot_integrity: null,
      signature_status: "not_attached",
    };
    try {
      await Share.share({
        title: "Evidence Passport (unsigned local preview)",
        message: JSON.stringify(passport, null, 2),
      });
    } catch {
      Alert.alert("Share failed", "Could not open the device share menu.");
    }
  };

  const saveCabinetItem = async (item: {
    product_name: string;
    registration_no?: string;
    batch_no?: string;
  }) => {
    const cleanName = item.product_name.trim();
    if (!cleanName) {
      Alert.alert("Enter a product name", "Type or scan a product before saving to your Home Cabinet.");
      return;
    }
    const next: CabinetItem[] = [
      {
        id: Date.now().toString(36),
        product_name: cleanName,
        registration_no: (item.registration_no || "").trim(),
        batch_no: (item.batch_no || "").trim(),
        last_verdict: null,
        last_checked: null,
      },
      ...cabinet,
    ];
    setCabinet(next);
    await AsyncStorage.setItem(CABINET_STORAGE_KEY, JSON.stringify(next));
    Alert.alert("Saved", `"${cleanName}" added to your Home Cabinet.`);
  };

  const checkAllCabinet = async (automatic = false) => {
    const checkState = automatic
      ? latestCheckState.current
      : { cabinet, alerts, recalls, lang, serverUrl };
    if (!checkState.cabinet.length) return;
    if (automatic) {
      if (AppState.currentState !== "active") return;
      try {
        const latestMeta = await fetchMeta(checkState.serverUrl);
        setMeta(latestMeta);
        if (latestMeta.data_mode !== "live" || !latestMeta.source_coverage?.some((source) => source.status === "ok")) return;
      } catch {
        return;
      }
    }
    let flagged = 0;
    const updated: CabinetItem[] = [];
    const nextAlerts = [...checkState.alerts];
    let newAlerts = 0;
    for (const item of checkState.cabinet) {
      let res: MatchResponse;
      try {
        res = await matchProduct(checkState.serverUrl, item, checkState.lang, checkState.recalls, !automatic);
      } catch {
        updated.push(item);
        continue;
      }
      if (res.verdict === "RED" || res.verdict === "AMBER") flagged += 1;
      const record = res.matched_record;
      if ((res.verdict === "RED" || res.verdict === "AMBER") && record) {
        const key = `${item.id}:${record.id}`;
        if (!nextAlerts.some((alert) => alert.key === key)) {
          nextAlerts.unshift({
            id: `a_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            key,
            cabinet_id: item.id,
            product_name: record.product_name,
            registration_no: record.registration_no,
            batch_no: record.batch_no,
            hazard: record.hazard_substance,
            agency: record.agency,
            source_url: record.official_source_url,
            created_at: Date.now(),
            read: false,
          });
          newAlerts += 1;
        }
      }
      updated.push({
        ...item,
        last_verdict: res.verdict,
        last_checked: new Date().toISOString(),
      });
    }
    setCabinet(updated);
    await AsyncStorage.setItem(CABINET_STORAGE_KEY, JSON.stringify(updated));
    if (newAlerts) {
      setAlerts(nextAlerts);
      await AsyncStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(nextAlerts));
      if (automatic) {
        Alert.alert(
          "Recall alert",
          `${newAlerts} new match${newAlerts === 1 ? "" : "es"} found in your Cabinet. Open Cabinet to review the official notices.`,
          [{ text: "Review", onPress: () => setTab("cabinet") }, { text: "Later" }]
        );
      }
    }
    if (!automatic) {
      Alert.alert(
        flagged > 0 ? "Recall Warning" : "Cabinet Checked",
        flagged > 0
          ? `${flagged} item(s) matched an active recall alert.`
          : "No active recalls found in synced registries."
      );
    }
  };

  const toggleAutomaticAlerts = async (enabled: boolean) => {
    if (enabled) {
      try {
        const latestMeta = await fetchMeta(serverUrl);
        setMeta(latestMeta);
        if (latestMeta.data_mode !== "live" || !latestMeta.source_coverage?.some((source) => source.status === "ok")) {
          throw new Error("Automatic checks need live data and at least one successful agency sync.");
        }
      } catch (error: any) {
        setAutoAlertsEnabled(false);
        await AsyncStorage.setItem(AUTO_ALERTS_STORAGE_KEY, "false");
        Alert.alert("Automatic checks unavailable", error?.message || "Connect to a live source registry first.");
        return;
      }
    }
    setAutoAlertsEnabled(enabled);
    await AsyncStorage.setItem(AUTO_ALERTS_STORAGE_KEY, String(enabled));
  };

  useEffect(() => {
    if (!autoAlertsEnabled) return;
    let checking = false;
    const run = async () => {
      if (checking || AppState.currentState !== "active") return;
      checking = true;
      try {
        await checkAllCabinet(true);
      } finally {
        checking = false;
      }
    };
    const timer = setInterval(run, 10 * 60 * 1000);
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") run();
    });
    if (AppState.currentState === "active") run();
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [autoAlertsEnabled]);

  const pickClaimScreenshot = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission needed", "Allow photo access to check a forwarded screenshot.");
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({ quality: 0.7, base64: true });
    const asset = picked.assets?.[0];
    if (picked.canceled || !asset?.base64) return;
    setClaimImageBase64(asset.base64);
    setClaimImageMime(asset.mimeType || "image/jpeg");
  };

  const runClaimCheck = async () => {
    if (!claimText.trim() && !claimImageBase64) {
      Alert.alert("Add a message", "Paste a forwarded warning or choose a screenshot first.");
      return;
    }
    setClaimBusy(true);
    try {
      const result = await verifyClaim(serverUrl, claimText.trim(), claimImageBase64, lang, claimImageMime);
      setClaimResult(result);
      setClaimText(result.extracted_text || claimText);
    } catch (error: any) {
      Alert.alert("Could not check the message", error?.message || "Try again when the server is online.");
    } finally {
      setClaimBusy(false);
    }
  };

  const sendRecordReport = async () => {
    if (!reportTarget) return;
    if (reportMessage.trim().length < 4) {
      Alert.alert("Add a short description", "Please describe what looks incorrect.");
      return;
    }
    setReportBusy(true);
    try {
      await submitRecordReport(serverUrl, reportTarget.id, reportCategory, reportMessage.trim());
      setReportTarget(null);
      setReportMessage("");
      Alert.alert("Report sent", "Thank you. The record has been sent for review.");
    } catch (error: any) {
      Alert.alert("Could not send report", error?.message || "Try again when the server is online.");
    } finally {
      setReportBusy(false);
    }
  };

  const createPassport = async () => {    const input = matchResult?.extracted_input;
    if (!input) {
      Alert.alert("Run a check first", "Check a product before creating an evidence passport.");
      return;
    }
    if (passportBusy) return;
    setPassportBusy(true);
    try {
      const response = await fetch(`${serverUrl}/api/passports`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not create the passport.");
      setPassport(data);
    } catch (error: any) {
      Alert.alert("Passport unavailable", error?.message || "Try again when the server is online.");
    } finally {
      setPassportBusy(false);
    }
  };

  const sharePassport = async () => {
    if (!passport) return;
    const lines = [
      `Evidence passport ${passport.code}`,
      passport.verdict_label || passport.verdict,
      `Manifest: ${passport.manifest_id || "legacy registry"}`,
      `Signed off: ${passport.signoff_status || "unknown"}`,
      passport.uncertainty,
      ...(passport.source_urls || []),
    ];
    await Share.share({
      message: lines.join("\n"),
      title: `Evidence passport ${passport.code}`,
    });
  };

  const refreshSourceData = async () => {
    const [metaResult, recallsResult, healthResult] = await Promise.allSettled([
      fetchMeta(serverUrl),
      fetchRecalls(serverUrl),
      fetchSourceHealth(serverUrl),
    ]);
    if (metaResult.status === "fulfilled") setMeta(metaResult.value);
    if (recallsResult.status === "fulfilled") setRecalls(recallsResult.value);
    if (healthResult.status === "fulfilled") setSourceHealth(healthResult.value);
    if (metaResult.status === "fulfilled") {
      Alert.alert("Updated", `Source status refreshed (${metaResult.value.record_count} records).`);
    } else {
      Alert.alert("Offline", "Could not refresh source status. Showing the last available data.");
    }
  };

  const runCheck = async (override?: {
    product_name: string;
    registration_no: string;
    batch_no: string;
  }) => {
    if (labelRequestInProgress.current) return;
    const payload = override || {
      product_name: productName,
      registration_no: regNo,
      batch_no: batchNo,
    };
    if (!Object.values(payload).some((value) => value.trim())) {
      setStatusMsg("Enter a product name, registration number, or batch code.");
      return;
    }
    labelRequestInProgress.current = true;
    setCheckingLabel(true);
    setPassport(null);
    setExplanation(null);
    const explainSeq = ++explainRequestSeq.current;
    setStatusMsg(lang === "fil" ? "Sinusuri ang mga naka-sync na listahan ng ASEAN…" : "Checking recall records…");
    try {
      const res = await matchProduct(serverUrl, payload, lang, recalls);
      setMatchResult(res);
      setReviewingLabel(false);
      setStatusMsg("");
      bumpChecks();
      animateVerdictIn();
      explainVerdict(serverUrl, res.verdict, lang, res.matched_record, payload)
        .then((data) => {
          if (explainSeq === explainRequestSeq.current) setExplanation(data);
        })
        .catch(() => {});
    } catch {
      setStatusMsg("Could not check the product. Try again.");
    } finally {
      labelRequestInProgress.current = false;
      setCheckingLabel(false);
    }
  };

  const pickPhoto = async (useCamera: boolean) => {
    if (labelRequestInProgress.current) return;
    labelRequestInProgress.current = true;
    setCheckingLabel(true);
    try {
      const perm = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          useCamera ? "Camera access not granted" : "Photo access not granted",
          useCamera
            ? "You can still type the product name, registration number, and batch or lot code below. Camera access is optional."
            : "You can still type the product name, registration number, and batch or lot code below. Photo access is optional.",
          [{ text: "Use manual entry", style: "default" }],
        );
        return;
      }
      const picked = useCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.7, base64: true })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.7, base64: true });

      const asset = picked.assets?.[0];
      if (picked.canceled || !asset?.base64) return;

      setMatchResult(null);
      setExplanation(null);
      explainRequestSeq.current += 1;
      setPassport(null);
      setStatusMsg("Reading label photo…");
      const fields = await scanLabelPhoto(
        serverUrl,
        asset.base64,
        lang,
        asset.mimeType || "image/jpeg"
      );
      setProductName(fields.product_name || "");
      setRegNo(fields.registration_no || "");
      setBatchNo(fields.batch_no || "");
      setReviewingLabel(true);
      setStatusMsg("");
    } catch (err: any) {
      setStatusMsg(err?.message || "Could not read photo. Enter product name below.");
    } finally {
      labelRequestInProgress.current = false;
      setCheckingLabel(false);
    }
  };

  const pushA2uiTurn = async (message: string | null, action: A2uiAction | null = null) => {
    if (message && message !== "help") {
      setChatTurns((prev) => [...prev, { id: `u_${Date.now()}`, role: "user", text: message }]);
    }
    setIsHelperLoading(true);
    try {
      const resp = await sendA2uiChat(serverUrl, message, action, lang, profileRole);
      setChatTurns((prev) => [
        ...prev,
        { id: `b_${Date.now()}`, role: "a2ui", messages: resp.messages },
      ]);
    } catch {
      Alert.alert("Server offline", `Could not reach ${serverUrl}. Check Server URL or use Check tab offline.`);
    } finally {
      setIsHelperLoading(false);
    }
  };

  const handleA2uiAction = (action: A2uiAction) => {
    const ctx = action.context || {};
    switch (action.name) {
      case "run_match":
        setProductName(ctx.product_name || "");
        setRegNo(ctx.registration_no || "");
        setBatchNo(ctx.batch_no || "");
        setTab("check");
        runCheck({
          product_name: ctx.product_name || "",
          registration_no: ctx.registration_no || "",
          batch_no: ctx.batch_no || "",
        });
        break;
      case "speak_text":
        if (ctx.text) speak(ctx.text);
        break;
      case "share_family":
        if (ctx.text) shareFamily(ctx.text, ctx.title || "Official Recall Alert");
        break;
      case "save_cabinet":
        saveCabinetItem({
          product_name: ctx.product_name || "",
          registration_no: ctx.registration_no || "",
          batch_no: ctx.batch_no || "",
        });
        break;
      case "open_url":
        if (ctx.url) Linking.openURL(ctx.url);
        break;
      case "open_tab":
        setTab(ctx.tab === "scanner" ? "check" : "helper");
        break;
      case "send_prompt":
        if (ctx.message) pushA2uiTurn(ctx.message);
        break;
      case "triage_used":
      case "triage_unused":
        pushA2uiTurn(null, action);
        break;
      default:
        pushA2uiTurn(null, action);
    }
  };

  const verdictColors = (v: string) =>
    v === "RED"
      ? { bg: theme.redBg, border: theme.red, lip: theme.redLip, text: theme.red }
      : v === "AMBER"
      ? { bg: theme.amberBg, border: theme.amber, lip: theme.amberLip, text: theme.amber }
      : { bg: theme.grayBg, border: theme.gray, lip: theme.grayLip, text: theme.gray };

  const verdictScale = verdictPop.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] });
  const verdictY = verdictPop.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={["top", "left", "right"]}>
      <StatusBar style={darkMode ? "light" : "dark"} />

      {/* TOP BAR */}
      <View style={[styles.topbar, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <View style={styles.topRow}>
          <View>
            <Text style={[styles.title, { color: theme.text, fontSize: 19 * fs }]}>
              RecallRadar ASEAN
            </Text>
            <Text style={{ color: theme.muted, fontSize: 12 * fs, fontWeight: "600" }}>
              Official recall checker
            </Text>
          </View>

          <View style={styles.toolRow}>
            <Pressable
              onPress={async () => {
                const next = !largeText;
                setLargeText(next);
                await AsyncStorage.setItem(LARGE_TEXT_STORAGE_KEY, String(next));
              }}
              accessibilityRole="button"
              accessibilityLabel={largeText ? "Use standard text size" : "Use larger text"}
              accessibilityState={{ checked: largeText }}
              style={[styles.smallBtn, { borderColor: theme.border, borderBottomColor: theme.borderLip, backgroundColor: theme.surfaceSub }]}
            >
              <Text style={{ color: theme.text, fontWeight: "800" }}>{largeText ? "A-" : "A+"}</Text>
            </Pressable>
            <Pressable
              onPress={async () => {
                const next = !darkMode;
                setDarkMode(next);
                await AsyncStorage.setItem(DARK_MODE_STORAGE_KEY, String(next));
              }}
              accessibilityRole="button"
              accessibilityLabel={darkMode ? "Switch to light theme" : "Switch to dark theme"}
              accessibilityState={{ checked: darkMode }}
              style={[styles.smallBtn, { borderColor: theme.border, borderBottomColor: theme.borderLip, backgroundColor: theme.surfaceSub }]}
            >
              <Text style={{ color: theme.text, fontWeight: "800" }}>{darkMode ? "Light" : "Dark"}</Text>
            </Pressable>
            <Pressable
              onPress={() => setShowServerConfig((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel="Configure server URL"
              accessibilityState={{ expanded: showServerConfig }}
              style={[styles.smallBtn, { borderColor: theme.border, borderBottomColor: theme.borderLip, backgroundColor: theme.surfaceSub }]}
            >
              <Text style={{ color: theme.muted, fontWeight: "800" }}>URL</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.langRow}>
          {(["en", "fil", "ms", "th"] as LangCode[]).map((code) => {
            const active = lang === code;
            return (
              <Pressable
                key={code}
                onPress={async () => {
                  setLang(code);
                  await AsyncStorage.setItem(LANG_STORAGE_KEY, code);
                }}
                accessibilityRole="radio"
                accessibilityLabel={`Language ${code.toUpperCase()}`}
                accessibilityState={{ selected: active }}
                style={[
                  styles.langBtn,
                  {
                    backgroundColor: active ? theme.blue : theme.surfaceSub,
                    borderColor: active ? theme.blue : theme.border,
                    borderBottomColor: active ? theme.blueLip : theme.borderLip,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? "#ffffff" : theme.muted,
                    fontWeight: "800",
                    fontSize: 13 * fs,
                  }}
                >
                  {code.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={() => setShowProfilePicker(true)}
          accessibilityRole="button"
          accessibilityLabel={`Household profile: ${localizedCopy(lang, profileRole, profileRole)}`}
          accessibilityHint="Opens household profile choices"
          accessibilityState={{ expanded: showProfilePicker }}
          style={[styles.profileButton, { borderColor: theme.border, backgroundColor: theme.surfaceSub }]}
        >
          <Text style={{ color: theme.muted, fontSize: 12 * fs, fontWeight: "700" }}>
            {localizedCopy(lang, "profile", "Checking for")}: {localizedCopy(lang, profileRole, profileRole)}
          </Text>
        </Pressable>

        {showServerConfig && (
          <View style={styles.serverRow}>
            <TextInput
              value={serverUrl}
              onChangeText={setServerUrl}
              placeholder={BUILD_PROFILE === "development" ? "http://localhost:8080" : "https://api.example.org"}
              placeholderTextColor={theme.muted}
              style={[styles.input, { flex: 1, color: theme.text, borderColor: theme.border, backgroundColor: theme.surfaceSub }]}
            />
            <TactileButton
              label="Save"
              onPress={async () => {
                const normalizedUrl = normalizeServerUrl(serverUrl);
                if (!normalizedUrl) {
                  Alert.alert("Invalid server URL", BUILD_PROFILE === "development" ? "Use an HTTP or HTTPS address, such as https://example.org." : "Preview and production builds require an HTTPS address, such as https://example.org.");
                  return;
                }
                setServerUrl(normalizedUrl);
                await AsyncStorage.setItem(SERVER_STORAGE_KEY, normalizedUrl);
                const items = await fetchRecalls(normalizedUrl);
                setRecalls(items);
                try { setMeta(await fetchMeta(normalizedUrl)); } catch { setMeta(null); }
                try { setSourceHealth(await fetchSourceHealth(normalizedUrl)); } catch { setSourceHealth(null); }
                setShowServerConfig(false);
                Alert.alert("Saved", `Connected to ${normalizedUrl} (${items.length} records).`);
              }}
              bgColor={theme.green}
              lipColor={theme.greenLip}
              textColor="#ffffff"
            />
            <TactileButton
              label="Clear offline data"
              onPress={clearOfflineData}
              bgColor={theme.red}
              lipColor={theme.redLip}
              textColor="#ffffff"
            />
          </View>
        )}
      </View>

      {/* CHUNKY 3D TABS */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabScroll}>
      <View style={styles.tabBar}>
        {(
          [
            ["check", localizedCopy(lang, "check", "Check")],
            ["heat", localizedCopy(lang, "heat", "Heat")],
            ["food", localizedCopy(lang, "food", "Food")],
            ["helper", localizedCopy(lang, "helper", "Helper")],
            ["rumor", localizedCopy(lang, "rumor", "Rumor")],
          ] as [TabId, string][]
        ).map(([id, label]) => {
          const active = tab === id;
          return (
            <Pressable
              key={id}
              onPress={() => setTab(id)}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: active }}
              style={[
                styles.tabBtn,
                {
                  backgroundColor: active ? theme.blue : theme.surface,
                  borderColor: active ? theme.blue : theme.border,
                  borderBottomColor: active ? theme.blueLip : theme.borderLip,
                },
              ]}
            >
              <Text
                style={{
                  color: active ? "#ffffff" : theme.muted,
                  fontWeight: "800",
                  fontSize: 14 * fs,
                }}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => setShowMoreTabs((visible) => !visible)}
          accessibilityRole="tab"
          accessibilityLabel="More sections"
          accessibilityHint="Shows Cabinet, recall list, and source coverage"
          accessibilityState={{ selected: showMoreTabs || ["cabinet", "list", "sources"].includes(tab), expanded: showMoreTabs }}
          style={[
            styles.tabBtn,
            {
              backgroundColor: showMoreTabs || ["cabinet", "list", "sources"].includes(tab) ? theme.blue : theme.surface,
              borderColor: showMoreTabs || ["cabinet", "list", "sources"].includes(tab) ? theme.blue : theme.border,
              borderBottomColor: showMoreTabs || ["cabinet", "list", "sources"].includes(tab) ? theme.blueLip : theme.borderLip,
            },
          ]}
        >
          <Text style={{ color: showMoreTabs || ["cabinet", "list", "sources"].includes(tab) ? "#ffffff" : theme.muted, fontWeight: "800", fontSize: 14 * fs }}>
            More
          </Text>
        </Pressable>
      </View>
      </ScrollView>

      {showMoreTabs && (
        <View style={[styles.moreTabs, { backgroundColor: theme.surface, borderColor: theme.border }]} accessibilityRole="tablist" accessibilityLabel="More sections">
          {([
            ["cabinet", localizedCopy(lang, "cabinet", "Cabinet")],
            ["list", localizedCopy(lang, "list", "Recall list")],
            ["sources", localizedCopy(lang, "sources", "Sources")],
          ] as [TabId, string][]).map(([id, label]) => (
            <Pressable
              key={id}
              onPress={() => { setTab(id); setShowMoreTabs(false); }}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: tab === id }}
              style={[styles.moreTabBtn, { backgroundColor: tab === id ? theme.blue : theme.surfaceSub, borderColor: tab === id ? theme.blue : theme.border }]}
            >
              <Text style={{ color: tab === id ? "#ffffff" : theme.text, fontWeight: "800", fontSize: 14 * fs }}>{label}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <ScrollView ref={checkScroll} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {tab === "check" && (
          <View style={styles.stack}>
            <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border, borderBottomColor: theme.borderLip }]}>
              <Text style={[styles.h2, { color: theme.text, fontSize: 18 * fs }]}>
                {localizedCopy(lang, "scan_label", "Scan label or type name")}
              </Text>
              <View style={styles.rowGap}>
                <TactileButton
                  label="Take Photo"
                  onPress={() => pickPhoto(true)}
                  bgColor={theme.blue}
                  lipColor={theme.blueLip}
                  textColor="#ffffff"
                  fontSize={15 * fs}
                  uppercase
                  style={{ flex: 1 }}
                />
                <TactileButton
                  label="Gallery"
                  onPress={() => pickPhoto(false)}
                  bgColor={theme.surfaceSub}
                  lipColor={theme.borderLip}
                  borderColor={theme.border}
                  textColor={theme.text}
                  fontSize={15 * fs}
                  style={{ flex: 1 }}
                />
              </View>

              {statusMsg ? (
                <Text style={{ color: theme.blue, fontWeight: "700", marginTop: 10, fontSize: 13 * fs }}>
                  {statusMsg}
                </Text>
              ) : null}

              {reviewingLabel && <Text style={[styles.label, { color: theme.text, fontSize: 14 * fs }]}>
                Review the label fields. Enter the batch or lot code if you can find it.
              </Text>}
              <Text style={{ color: theme.muted, fontSize: 12 * fs, lineHeight: 18 * fs, marginTop: 8 }}>
                Registration ID is the product number from the package. Batch or lot number identifies one production group. You can check with only the product name.
              </Text>
              {LABEL_FIELDS.map(([key, label], index) => {
                const value = [productName, regNo, batchNo][index];
                const setValue = [setProductName, setRegNo, setBatchNo][index];
                const missing = reviewingLabel && !value.trim();
                return <View key={key}>
                  <Text style={[styles.label, { color: theme.text, fontSize: 14 * fs }]}>{label}</Text>
                  <TextInput
                    accessibilityLabel={label}
                    accessibilityHint={missing ? "Not read from photo" : key === "registration_no" ? "The product number printed on the package" : key === "batch_no" ? "The batch or lot code printed on the package" : "The name printed on the package"}
                    value={value}
                    editable={!checkingLabel}
                    onChangeText={(text) => {
                      setValue(text);
                      setMatchResult(null);
                    }}
                    placeholder={missing ? "Not read from photo" : undefined}
                    placeholderTextColor={missing ? theme.amber : theme.muted}
                    style={[styles.input, {
                      color: theme.text, borderColor: missing ? theme.amber : theme.border,
                      backgroundColor: theme.surfaceSub, fontSize: 15 * fs,
                    }]}
                  />
                </View>;
              })}

              <View style={[styles.rowGap, { marginTop: 14 }]}>
                <TactileButton
                  label={reviewingLabel ? "Confirm and check" : localizedCopy(lang, "check_product", "Check Product")}
                  onPress={() => runCheck()}
                  bgColor={theme.green}
                  lipColor={theme.greenLip}
                  textColor="#ffffff"
                  fontSize={15 * fs}
                  uppercase
                  style={{ flex: 1 }}
                />
                <TactileButton
                  label="Save"
                  onPress={() =>
                    saveCabinetItem({ product_name: productName, registration_no: regNo, batch_no: batchNo })
                  }
                  bgColor={theme.surfaceSub}
                  lipColor={theme.borderLip}
                  borderColor={theme.border}
                  textColor={theme.text}
                  fontSize={14 * fs}
                />
              </View>
            </View>

            {matchResult && (
              <Animated.View
                style={[
                  styles.panel,
                  {
                    backgroundColor: verdictColors(matchResult.verdict).bg,
                    borderColor: verdictColors(matchResult.verdict).border,
                    borderBottomColor: verdictColors(matchResult.verdict).lip,
                    opacity: verdictPop,
                    transform: [{ translateY: verdictY }, { scale: verdictScale }],
                  },
                ]}
              >
                <Text
                  style={{
                    color: verdictColors(matchResult.verdict).text,
                    fontWeight: "900",
                    fontSize: 12 * fs,
                  }}
                >
                  {matchResult.verdict.replace("_", " ")} · SCORE {matchResult.final_score.toFixed(2)}
                </Text>
                <Text style={[styles.h2, { color: theme.text, fontSize: 18 * fs, marginTop: 4 }]}>
                  {matchResult.verdict_label}
                </Text>
                <ScoreMeter
                  score={matchResult.final_score}
                  color={verdictColors(matchResult.verdict).text}
                  trackColor={theme.surface}
                  textColor={theme.muted}
                  fontScale={fs}
                />
                <Text style={{ color: theme.text, fontSize: 15 * fs, fontWeight: "600", marginVertical: 10, lineHeight: 22 * fs }}>
                  {displayedSummary(
                    matchResult.matched_record,
                    lang,
                    matchResult.plain_language_summary
                  )}
                </Text>
                {matchResult.matched_record && (
                  <Text
                    style={{
                      color: ["machine_translated", "fallback", "not_available"].includes(
                        translationStatusFor(matchResult.matched_record, lang)
                      )
                        ? theme.amberLip
                        : theme.muted,
                      fontSize: 12 * fs,
                      fontWeight: "700",
                      marginTop: -4,
                      marginBottom: 10,
                      lineHeight: 17 * fs,
                    }}
                  >
                    {translationLabel(matchResult.matched_record, lang)} ·{" "}
                    {translationNotice(matchResult.matched_record, lang)}
                  </Text>
                )}
                {(matchResult.manifest_id || (matchResult.evidence_record_ids?.length || 0) > 0) && (
                  <Text style={{ color: theme.muted, fontSize: 12 * fs, marginBottom: 10, lineHeight: 17 * fs }}>
                    {matchResult.manifest_id ? `Snapshot: ${matchResult.manifest_id}\n` : ""}
                    {matchResult.evidence_record_ids?.length
                      ? `Evidence: ${matchResult.evidence_record_ids.join(", ")}`
                      : ""}
                  </Text>
                )}
                {explanation && explanation.bullets.length > 0 && (
                  <View style={{ marginBottom: 12, padding: 10, borderLeftWidth: 3, borderLeftColor: theme.blue, backgroundColor: theme.surface }}>
                    <Text style={{ color: theme.text, fontWeight: "900", fontSize: 13 * fs }}>AI-assisted explanation</Text>
                    {explanation.bullets.map((bullet, index) => (
                      <Text key={index} style={{ color: theme.text, fontSize: 13 * fs, lineHeight: 19 * fs, marginTop: 4 }}>
                        • {bullet}
                      </Text>
                    ))}
                    <Text style={{ color: theme.muted, fontSize: 11 * fs, marginTop: 6 }}>
                      {explanation.source.startsWith("groq:")
                        ? `AI-assisted · grounded in the official record · ${explanation.source}`
                        : "Deterministic explanation (AI unavailable)"}
                    </Text>
                  </View>
                )}

                <View style={{ gap: 8, marginBottom: 12 }}>
                  <Text style={[styles.h2, { color: theme.text, fontSize: 16 * fs }]}>What we checked</Text>
                  {LABEL_FIELDS.map(([key, label]) => (
                    <View key={key}>
                      <Text style={{ color: theme.text, fontWeight: "800", fontSize: 13 * fs }}>{label}</Text>
                      <View style={styles.rowGap}>
                        <Text style={{ flex: 1, color: theme.text, fontSize: 13 * fs }}>
                          Your label{"\n"}{matchResult.extracted_input[key]?.trim() || "Not entered"}
                        </Text>
                        {matchResult.matched_record && <Text style={{ flex: 1, color: theme.text, fontSize: 13 * fs }}>
                          Official notice{"\n"}{matchResult.matched_record[key]?.trim() || "Not listed"}
                        </Text>}
                      </View>
                    </View>
                  ))}
                  <Text style={{ color: theme.text, fontSize: 13 * fs }}>{matchResult.guardrail_notice}</Text>
                  {matchResult.matched_record && (
                    <View style={{ marginTop: 8, padding: 10, borderLeftWidth: 3, borderLeftColor: theme.blue, backgroundColor: theme.surface }}>
                      <Text style={{ color: theme.text, fontWeight: "900", fontSize: 13 * fs }}>Source provenance</Text>
                      <Text style={{ color: theme.muted, fontSize: 12 * fs, marginTop: 3 }}>
                        {matchResult.matched_record.agency} · {matchResult.matched_record.country_code} · notice date {matchResult.matched_record.recall_date}
                      </Text>
                      <Text style={{ color: theme.muted, fontSize: 12 * fs, marginTop: 3 }}>Matched fields are compared with the official notice above; they are not proof of safety.</Text>
                    </View>
                  )}
                  {matchResult.matched_record && (
                    <View
                      accessibilityRole="summary"
                      style={{ marginTop: 8, padding: 10, borderLeftWidth: 3, borderLeftColor: theme.green, backgroundColor: theme.surface }}
                    >
                      <Text style={{ color: theme.text, fontWeight: "900", fontSize: 13 * fs }}>Evidence Passport preview</Text>
                      <Text style={{ color: theme.muted, fontSize: 12 * fs, marginTop: 3 }}>
                        Local-only record · {matchResult.matched_record.agency} · {matchResult.matched_record.country_code}
                      </Text>
                      <Text style={{ color: theme.muted, fontSize: 12 * fs, marginTop: 3 }}>
                        Browser/device signature: not attached. This preview does not authenticate the notice and contains no patient or clinical-history fields.
                      </Text>
                      <TactileButton
                        label="Share unsigned JSON preview"
                        onPress={() => shareEvidencePassport(matchResult)}
                        accessibilityLabel="Share unsigned Evidence Passport JSON preview"
                        accessibilityHint="Opens the device share sheet. The preview is local-only and not authenticated."
                        bgColor={theme.surfaceSub}
                        lipColor={theme.borderLip}
                        borderColor={theme.border}
                        textColor={theme.text}
                        fontSize={13 * fs}
                        style={{ marginTop: 8, alignSelf: "flex-start" }}
                      />
                    </View>
                  )}
                  <View style={styles.rowGap}>
                    {/^https?:\/\//i.test(matchResult.matched_record?.official_source_url || "") && (
                      <Pressable accessibilityRole="link" onPress={() => {
                        Linking.openURL(matchResult.matched_record!.official_source_url).catch(() =>
                          Alert.alert("Could not open the official notice")
                        );
                      }}>
                        <Text style={{ color: theme.blue, fontWeight: "800" }}>{localizedCopy(lang, "official_notice", "Open official notice")}</Text>
                      </Pressable>
                    )}
                    <Pressable accessibilityRole="button" onPress={() => checkScroll.current?.scrollTo({ y: 0, animated: true })}>
                      <Text style={{ color: theme.blue, fontWeight: "800" }}>Edit label fields</Text>
                    </Pressable>
                  </View>
                </View>
                <Text style={{ color: theme.text, fontSize: 12 * fs, lineHeight: 18 * fs, marginTop: 10, padding: 10, borderLeftWidth: 3, borderLeftColor: theme.amber, backgroundColor: theme.surface }}>
                  Safety note: a missing match is not proof of safety. The linked official notice is the primary source; this app summary is a convenience explanation. Follow local health guidance. RecallRadar is a bounded ASEAN pilot, not a national or global registry.
                </Text>
                <View style={{ marginTop: 10, padding: 10, borderLeftWidth: 3, borderLeftColor: theme.blue, backgroundColor: theme.surface }}>
                  <Text style={{ color: theme.text, fontWeight: "900", fontSize: 13 * fs }}>{localizedCopy(lang, "trusted_help", "Trusted help if you are unsure")}</Text>
                  <Text style={{ color: theme.muted, fontSize: 12 * fs, lineHeight: 18 * fs, marginTop: 4 }}>
                    {localizedCopy(lang, "trusted_help_body", "This app does not diagnose or certify safety. If someone is unwell or you need health advice, use local emergency or health services. For a record question, use the regulator source or report an issue for review.")}
                  </Text>
                  <Text style={{ color: theme.text, fontWeight: "900", fontSize: 13 * fs, marginTop: 10 }}>{localizedCopy(lang, "why_ai", "Why AI is used")}</Text>
                  <Text style={{ color: theme.muted, fontSize: 12 * fs, lineHeight: 18 * fs, marginTop: 4 }}>
                    {localizedCopy(lang, "why_ai_body", "AI can help read a label or route a question. It does not decide whether a product is safe. The match is calculated from synced official records.")}
                  </Text>
                </View>

                {matchResult.matched_record && escalation && (
                  <View style={[styles.panel, { backgroundColor: theme.surfaceSub, borderColor: theme.border, borderBottomColor: theme.borderLip }]}>
                    <View style={styles.topRow}>
                      <Text style={[styles.h2, { color: theme.text, fontSize: 15 * fs }]}>Next steps</Text>
                      <Text style={{ color: theme.blue, fontWeight: "800", fontSize: 11 * fs }}>
                        {ESCALATION_LABELS[escalation.state] || escalation.state}
                      </Text>
                    </View>
                    <Text style={{ color: theme.muted, fontSize: 11 * fs, marginTop: 4 }}>
                      Local checklist. It stays on this phone and is not sent to an agency.
                    </Text>
                    <View style={styles.rowGap}>
                      {nextStates(escalation.state).length === 0 ? (
                        <Text style={{ color: theme.muted, fontSize: 11 * fs }}>This checklist is complete.</Text>
                      ) : (
                        nextStates(escalation.state).map((next: string) => (
                        <Pressable
                          key={next}
                          onPress={async () => {
                            const updated = await advanceEscalation(
                              matchResult.matched_record!.id,
                              next as EscalationState
                            ).catch(() => null);
                            if (updated) setEscalation(updated);
                          }}
                          style={{
                            borderWidth: 1,
                            borderColor: theme.border,
                            borderRadius: 10,
                            paddingHorizontal: 8,
                            paddingVertical: 6,
                            backgroundColor: theme.surface,
                          }}
                        >
                          <Text style={{ color: theme.text, fontSize: 11 * fs, fontWeight: "700" }}>
                            {(ESCALATION_ACTION_LABELS as Record<string, string>)[next] || next}
                          </Text>
                        </Pressable>
                      ))
                      )}
                    </View>
                  </View>
                )}

                {passport && (
                  <View style={[styles.panel, { backgroundColor: theme.surfaceSub, borderColor: theme.border, borderBottomColor: theme.borderLip }]}>
                    <Text style={[styles.h2, { color: theme.text, fontSize: 15 * fs }]}>Evidence passport</Text>
                    <Text style={{ color: theme.text, fontSize: 13 * fs, fontWeight: "700", marginTop: 6 }}>
                      {passport.verdict_label || passport.verdict}
                    </Text>
                    <Text selectable style={{ color: theme.muted, fontSize: 11 * fs, marginTop: 4 }}>
                      {passport.code}
                    </Text>
                    <Text style={{ color: theme.muted, fontSize: 11 * fs, marginTop: 4, lineHeight: 16 * fs }}>
                      Manifest: {passport.manifest_id || "legacy registry"} · Signed off: {passport.signoff_status || "unknown"}
                    </Text>
                    <Text style={{ color: theme.text, fontSize: 11 * fs, marginTop: 6, lineHeight: 16 * fs }}>
                      {passport.uncertainty}
                    </Text>
                    <View style={styles.rowGap}>
                      <Pressable
                        accessibilityRole="link"
                        onPress={() =>
                          Linking.openURL(`${serverUrl}/p/${encodeURIComponent(passport.code)}`).catch(() =>
                            Alert.alert("Could not open the passport")
                          )
                        }
                      >
                        <Text style={{ color: theme.blue, fontWeight: "800", fontSize: 12 * fs }}>Open passport page</Text>
                      </Pressable>
                      <Pressable accessibilityRole="button" onPress={sharePassport}>
                        <Text style={{ color: theme.blue, fontWeight: "800", fontSize: 12 * fs }}>Share passport</Text>
                      </Pressable>
                    </View>
                  </View>
                )}

                <View style={styles.rowGap}>
                  <TactileButton
                    label={localizedCopy(lang, "read_aloud", "Read Aloud")}
                    onPress={() =>
                      speak(
                        [
                          `${matchResult.verdict_label}. ${displayedSummary(matchResult.matched_record, lang, matchResult.plain_language_summary)}`,
                          ...(explanation?.bullets || []),
                        ].join(". "),
                        speechLangFor(matchResult.matched_record, lang)
                      )
                    }
                    bgColor={theme.surface}
                    lipColor={theme.borderLip}
                    borderColor={theme.border}
                    textColor={theme.text}
                    fontSize={14 * fs}
                  />
                  {matchResult.matched_record && (
                    <>
                      <TactileButton
                        label={localizedCopy(lang, "warn_family", "Warn Family")}
                        onPress={async () => {
                          await shareFamily(
                            buildFamilyShareText(matchResult.matched_record!, lang),
                            `Recall Alert: ${matchResult.matched_record!.product_name}`
                          );
                          const updated = await advanceEscalation(
                            matchResult.matched_record!.id,
                            "family_notified"
                          ).catch(() => null);
                          if (updated) setEscalation(updated);
                        }}
                        bgColor={theme.green}
                        lipColor={theme.greenLip}
                        textColor="#ffffff"
                        fontSize={14 * fs}
                        uppercase
                      />
                      <TactileButton
                        label={localizedCopy(lang, "already_used", "Already Used?")}
                        onPress={async () => {
                          const updated = await advanceEscalation(
                            matchResult.matched_record!.id,
                            "action_started"
                          ).catch(() => null);
                          if (updated) setEscalation(updated);
                          setTab("helper");
                          pushA2uiTurn(null, {
                            name: "triage_used",
                            context: { record_id: matchResult.matched_record!.id },
                          });
                        }}
                        bgColor={theme.surface}
                        lipColor={theme.borderLip}
                        borderColor={theme.border}
                        textColor={theme.text}
                        fontSize={14 * fs}
                      />
                      <TactileButton
                        label={localizedCopy(lang, "report_issue", "Report issue")}
                        onPress={() => {
                          setReportTarget(matchResult.matched_record);
                          setReportCategory("broken_source");
                          setReportMessage("");
                        }}
                        bgColor={theme.surface}
                        lipColor={theme.borderLip}
                        borderColor={theme.border}
                        textColor={theme.text}
                        fontSize={13 * fs}
                      />
                    </>
                  )}
                  <TactileButton
                    label={passportBusy ? "Creating…" : "Evidence passport"}
                    onPress={createPassport}
                    bgColor={theme.surface}
                    lipColor={theme.borderLip}
                    borderColor={theme.border}
                    textColor={theme.text}
                    fontSize={13 * fs}
                  />
                </View>
              </Animated.View>
            )}
          </View>
        )}

        {tab === "helper" && (
          <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border, borderBottomColor: theme.borderLip }]}>
            <Text style={[styles.h2, { color: theme.text, fontSize: 18 * fs }]}>{localizedCopy(lang, "helper", "Ask Helper")}</Text>
            <Text style={{ color: theme.muted, fontSize: 13 * fs, fontWeight: "600", marginBottom: 12 }}>
              Tap any card below or type a product name. Powered by A2UI v0.8.
            </Text>

            <View style={styles.stack}>
              {chatTurns.map((t) =>
                t.role === "user" ? (
                  <View
                    key={t.id}
                    style={[styles.userBubble, { backgroundColor: theme.blue, borderBottomColor: theme.blueLip }]}
                  >
                    <Text style={{ color: "#ffffff", fontWeight: "700", fontSize: 15 * fs }}>{t.text}</Text>
                  </View>
                ) : (
                  <A2uiRenderer
                    key={t.id}
                    messages={t.messages || []}
                    theme={theme}
                    fontScale={fs}
                    onAction={handleA2uiAction}
                  />
                )
              )}
              {isHelperLoading && <View accessibilityRole="progressbar" accessibilityLabel="Helper is preparing an answer" accessibilityLiveRegion="polite"><TypingDots theme={theme} /></View>}
            </View>

            <View style={[styles.rowGap, { marginTop: 14 }]}>
              <TextInput
                accessibilityLabel="Message the helper"
                accessibilityHint="Ask about a product, ingredient, batch number, or next step"
                value={chatInput}
                onChangeText={setChatInput}
                placeholder={localizedCopy(lang, "chat_placeholder", "Type a product name or country…")}
                placeholderTextColor={theme.muted}
                style={[styles.input, { flex: 1, color: theme.text, borderColor: theme.border, backgroundColor: theme.surfaceSub, fontSize: 15 * fs }]}
              />
              <TactileButton
                label={localizedCopy(lang, "ask", "Ask")}
                onPress={() => {
                  const msg = chatInput.trim();
                  if (!msg) return;
                  setChatInput("");
                  pushA2uiTurn(msg);
                }}
                bgColor={theme.green}
                lipColor={theme.greenLip}
                textColor="#ffffff"
                uppercase
              />
            </View>
          </View>
        )}

        {tab === "rumor" && (
          <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border, borderBottomColor: theme.borderLip }]}>
            <Text style={[styles.h2, { color: theme.text, fontSize: 18 * fs }]}>{localizedCopy(lang, "rumor_title", "Check a forwarded message")}</Text>
            <Text style={{ color: theme.muted, fontSize: 13 * fs, marginVertical: 8 }}>{localizedCopy(lang, "rumor_hint", "Paste a warning or choose a screenshot to compare it with the synced recall list.")}</Text>
            <TextInput
              accessibilityLabel="Forwarded warning message"
              accessibilityHint="Paste a message from Viber or WhatsApp, or leave blank if you choose a screenshot"
              value={claimText}
              onChangeText={setClaimText}
              multiline
              maxLength={4000}
              placeholder="Paste a Viber or WhatsApp warning…"
              placeholderTextColor={theme.muted}
              style={[styles.input, styles.multilineInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surfaceSub, fontSize: 15 * fs }]}
            />
            <View style={[styles.rowGap, { marginTop: 8 }]}>
              <TactileButton
                label={claimImageBase64 ? localizedCopy(lang, "screenshot_selected", "Screenshot selected · choose another") : localizedCopy(lang, "choose_screenshot", "Choose screenshot")}
                onPress={pickClaimScreenshot}
                bgColor={theme.surfaceSub}
                lipColor={theme.borderLip}
                borderColor={theme.border}
                textColor={theme.text}
                fontSize={13 * fs}
              />
              <TactileButton
                label={claimBusy ? localizedCopy(lang, "checking", "Checking…") : localizedCopy(lang, "check_message", "Check message")}
                onPress={runClaimCheck}
                bgColor={theme.green}
                lipColor={theme.greenLip}
                textColor="#ffffff"
                uppercase
              />
            </View>
            {claimBusy && <Text accessibilityRole="progressbar" accessibilityLiveRegion="polite" style={{ color: theme.blue, fontWeight: "700", marginTop: 10 }}>{localizedCopy(lang, "checking", "Checking…")}</Text>}
            {claimResult && (
              <View style={[styles.resultCard, { borderColor: theme.border, backgroundColor: theme.surfaceSub }]}>
                <Text style={{ color: theme.blue, fontWeight: "900", fontSize: 12 * fs }}>{claimResult.verdict.replaceAll("_", " ")} · {Math.round(claimResult.confidence * 100)}%</Text>
                <Text style={[styles.h2, { color: theme.text, fontSize: 16 * fs, marginTop: 4 }]}>{claimResult.title}</Text>
                <Text style={{ color: theme.muted, fontSize: 14 * fs, marginTop: 6, lineHeight: 21 * fs }}>{claimResult.explanation}</Text>
                <Text style={{ color: theme.muted, fontSize: 11 * fs, marginTop: 6 }}>
                  {claimResult.source.startsWith("groq:")
                    ? `AI-assisted check · ${claimResult.source}`
                    : "Deterministic check (AI unavailable)"}
                </Text>
                {claimResult.matched_record && <View style={{ marginTop: 8, padding: 10, borderLeftWidth: 3, borderLeftColor: theme.blue, backgroundColor: theme.surface }}>
                  <Text style={{ color: theme.text, fontWeight: "900", fontSize: 13 * fs }}>Source provenance</Text>
                  <Text style={{ color: theme.muted, fontSize: 12 * fs, marginTop: 3 }}>{claimResult.matched_record.agency} · {claimResult.matched_record.country_code} · notice date {claimResult.matched_record.recall_date}</Text>
                  <Text style={{ color: theme.muted, fontSize: 12 * fs, marginTop: 3 }}>Matched fields are shown in the official notice; compare them carefully.</Text>
                </View>}
                <Text style={{ color: theme.text, fontSize: 12 * fs, lineHeight: 18 * fs, marginTop: 10, padding: 10, borderLeftWidth: 3, borderLeftColor: theme.amber, backgroundColor: theme.surface }}>
                  Safety note: a missing match is not proof of safety. The linked official notice is the primary source; this app summary is a convenience explanation. Follow local health guidance. RecallRadar is a bounded ASEAN pilot, not a national or global registry.
                </Text>
                {claimResult.matched_record && <Pressable onPress={() => Linking.openURL(claimResult.matched_record!.official_source_url)}><Text style={{ color: theme.blue, fontWeight: "800", marginTop: 8 }}>{localizedCopy(lang, "official_notice", "Open official notice")}</Text></Pressable>}
                <TactileButton
                  label={localizedCopy(lang, "share_correction", "Share correction")}
                  onPress={() => shareFamily(claimResult.share_correction || claimResult.explanation, "RecallRadar correction")}
                  bgColor={theme.surface}
                  lipColor={theme.borderLip}
                  borderColor={theme.border}
                  textColor={theme.text}
                  fontSize={13 * fs}
                  style={{ marginTop: 10 }}
                />
              </View>
            )}
          </View>
        )}

        {tab === "cabinet" && (
          <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border, borderBottomColor: theme.borderLip }]}>
            <View style={styles.topRow}>
              <Text style={[styles.h2, { color: theme.text, fontSize: 18 * fs }]}>{localizedCopy(lang, "cabinet_title", "Home Cabinet")}</Text>
              <TactileButton
                label={localizedCopy(lang, "check_all", "Check All")}
                onPress={() => checkAllCabinet(false)}
                bgColor={theme.green}
                lipColor={theme.greenLip}
                textColor="#ffffff"
                uppercase
              />
            </View>
            <Text style={{ color: theme.muted, fontSize: 13 * fs, fontWeight: "600", marginVertical: 10 }}>
              {localizedCopy(lang, "saved_private", "Saved privately on this phone (no login). Works offline.")}
            </Text>
            <View style={styles.autoAlertRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontWeight: "800", fontSize: 14 * fs }}>{localizedCopy(lang, "auto_title", "Automatic Cabinet checks")}</Text>
                <Text style={{ color: theme.muted, fontSize: 12 * fs, marginTop: 2 }}>{localizedCopy(lang, "auto_description", "Requires live data and at least one successful agency sync. Checks run every 10 minutes while this app is open and online.")}</Text>
              </View>
              <Switch
                value={autoAlertsEnabled}
                onValueChange={toggleAutomaticAlerts}
                accessibilityRole="switch"
                accessibilityLabel="Automatic Cabinet checks"
                accessibilityHint="Checks saved products while the app is open and online"
                accessibilityState={{ checked: autoAlertsEnabled }}
              />
            </View>
            <Text style={{ color: theme.muted, fontSize: 11 * fs, marginTop: 3 }}>{localizedCopy(lang, "auto_privacy", "Product details are sent to your configured server for matching; the Cabinet list stays on this phone.")} Checks run only while the app is open and online.</Text>
            {!cabinet.length ? (
              <Text style={{ color: theme.muted, fontSize: 14 * fs, fontWeight: "600" }}>
                {localizedCopy(lang, "no_saved_items", "No saved products yet. Save items from the Check tab to watch them for recalls.")}
              </Text>
            ) : (
              cabinet.map((item) => (
                <View
                  key={item.id}
                  style={[styles.listCard, { backgroundColor: theme.surfaceSub, borderColor: theme.border, borderBottomColor: theme.borderLip }]}
                >
                  <Text style={{ color: theme.text, fontWeight: "800", fontSize: 15 * fs }}>
                    {item.product_name}
                  </Text>
                  <Text style={{ color: theme.muted, fontWeight: "700", fontSize: 13 * fs, marginTop: 2 }}>
                    {localizedCopy(lang, "status", "Status")}: {item.last_verdict ? item.last_verdict.replace("_", " ") : localizedCopy(lang, "not_checked", "Not checked yet")}
                  </Text>
                </View>
              ))
            )}
            <View style={[styles.alertInbox, { borderTopColor: theme.border }]}>
              <View style={styles.topRow}>
                <Text style={[styles.h2, { color: theme.text, fontSize: 16 * fs }]}>{localizedCopy(lang, "alert_inbox", "Recall alert inbox")} ({alerts.filter((a) => !a.read).length})</Text>
                {!!alerts.length && <Pressable onPress={async () => {
                  const readAlerts = alerts.map((alert) => ({ ...alert, read: true }));
                  setAlerts(readAlerts);
                  await AsyncStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(readAlerts));
                }}><Text style={{ color: theme.blue, fontWeight: "800", fontSize: 12 * fs }}>{localizedCopy(lang, "mark_read", "Mark read")}</Text></Pressable>}
              </View>
              {!alerts.length ? (
                <Text style={{ color: theme.muted, fontSize: 13 * fs }}>{localizedCopy(lang, "no_alerts", "No alerts yet. Check the Cabinet to look for matches.")}</Text>
              ) : alerts.map((alert) => (
                <View key={alert.id} style={[styles.listCard, { backgroundColor: theme.surfaceSub, borderColor: theme.border, borderBottomColor: theme.borderLip, opacity: alert.read ? 0.72 : 1 }]}>
                  <Text style={{ color: theme.text, fontWeight: "800", fontSize: 14 * fs }}>{alert.product_name}</Text>
                  <Text style={{ color: theme.muted, fontSize: 12 * fs, marginTop: 3 }}>{alert.agency} · {alert.hazard}</Text>
                  {!!alert.source_url && <Pressable onPress={() => Linking.openURL(alert.source_url)}><Text style={{ color: theme.blue, fontWeight: "800", marginTop: 6 }}>{localizedCopy(lang, "official_notice", "Open official notice")}</Text></Pressable>}
                </View>
              ))}
            </View>
          </View>
        )}

        {tab === "list" && (
          <View style={styles.stack}>
            {recalls.map((r) => (
              <View
                key={r.id}
                style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border, borderBottomColor: theme.borderLip }]}
              >
                <Text style={{ color: theme.muted, fontWeight: "700", fontSize: 12 * fs }}>
                  {r.agency} ({r.country_code}) · {r.category} · {r.recall_date}
                </Text>
                <Text style={[styles.h2, { color: theme.text, fontSize: 16 * fs, marginTop: 4 }]}>
                  {r.product_name}
                </Text>
                <Text style={{ color: theme.red, fontWeight: "800", fontSize: 14 * fs }}>
                  {r.hazard_substance}
                </Text>
                <Text style={{ color: theme.muted, fontSize: 12 * fs, marginVertical: 6 }}>
                  Reg: {r.registration_no} · Batch: {r.batch_no}
                </Text>
                  <Pressable onPress={() => Linking.openURL(r.official_source_url)}>
                <Text style={{ color: theme.blue, fontWeight: "800", fontSize: 13 * fs, marginBottom: 8 }}>{localizedCopy(lang, "official_notice", "Open official notice")}</Text>
                  </Pressable>
                <View style={styles.rowGap}>
                  <TactileButton
                    label="Check"
                    onPress={() => {
                      setProductName(r.product_name);
                      setRegNo(r.registration_no);
                      setBatchNo(r.batch_no);
                      setTab("check");
                      runCheck({
                        product_name: r.product_name,
                        registration_no: r.registration_no,
                        batch_no: r.batch_no,
                      });
                    }}
                    bgColor={theme.green}
                    lipColor={theme.greenLip}
                    textColor="#ffffff"
                    uppercase
                  />
                  <TactileButton
                    label="Warn Family"
                    onPress={() => shareFamily(buildFamilyShareText(r, lang), `Recall Alert: ${r.product_name}`)}
                    bgColor={theme.surfaceSub}
                    lipColor={theme.borderLip}
                    borderColor={theme.border}
                    textColor={theme.text}
                  />
                  <TactileButton
                    label={localizedCopy(lang, "report_issue", "Report issue")}
                    onPress={() => {
                      setReportTarget(r);
                      setReportCategory("broken_source");
                      setReportMessage("");
                    }}
                    bgColor={theme.surfaceSub}
                    lipColor={theme.borderLip}
                    borderColor={theme.border}
                    textColor={theme.text}
                  />
                </View>
              </View>
            ))}
          </View>
        )}

        {tab === "heat" && <HeatScreen theme={theme} fs={fs} />}

        {tab === "food" && <FoodScreen theme={theme} fs={fs} serverUrl={serverUrl} />}

        {tab === "sources" && (
          <View style={styles.stack}>
            <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border, borderBottomColor: theme.borderLip }]}>
              <Text style={[styles.h2, { color: theme.text, fontSize: 18 * fs }]}>{localizedCopy(lang, "source_title", "Source coverage")}</Text>
              <Text style={{ color: theme.muted, fontSize: 13 * fs, marginTop: 6 }}>
                {meta ? `${meta.source_label} · ${meta.record_count} records · ${meta.data_mode === "demo" ? "demo" : freshnessState(meta.last_synced_unix)} · updated ${relativeTime(meta.last_synced_unix)}` : cachedRecallsSavedAt ? `Offline cache · saved ${relativeTime(Math.floor(cachedRecallsSavedAt / 1000))} ago` : "Source update status is unavailable while offline."}
              </Text>
              {sourceHealth && (
                <Text style={{ color: theme.muted, fontSize: 12 * fs, marginTop: 4 }}>
                  Manifest: {sourceHealth.manifest_id || "legacy"} · generated {relativeTime(sourceHealth.generated_at_unix)}
                </Text>
              )}
              <Text style={{ color: theme.muted, fontSize: 12 * fs, marginVertical: 8 }}>{localizedCopy(lang, "source_hint", "Agencies represented, freshness age, SLA, and last successful update.")}</Text>
              <TactileButton label={localizedCopy(lang, "refresh_status", "Refresh source status")} onPress={refreshSourceData} bgColor={theme.surfaceSub} lipColor={theme.borderLip} borderColor={theme.border} textColor={theme.text} fontSize={13 * fs} />
              <TactileButton label="View reviewed change log" onPress={() => Linking.openURL(`${serverUrl.replace(/\/+$/, "")}/changelog.html`)} bgColor={theme.surfaceSub} lipColor={theme.borderLip} borderColor={theme.border} textColor={theme.text} fontSize={13 * fs} />
              {sourceHealth?.sources?.length ? sourceHealth.sources.map((source) => {
                const tone = sourceStatusTone(source.status);
                return (
                  <View key={source.source_id} style={[styles.sourceCard, { borderColor: tone === "bad" ? theme.redBorder : theme.border, backgroundColor: tone === "bad" ? theme.redSoft : sourceNeedsAttention(source) ? theme.amberSoft : theme.surfaceSub }]}>
                    <View style={styles.topRow}>
                      <Text style={{ color: theme.text, fontWeight: "800", flex: 1, fontSize: 14 * fs }}>{source.agency} · {source.country_code}</Text>
                      <Text style={{ color: sourceToneColor(tone), fontWeight: "900", fontSize: 11 * fs }}>{sourceStatusLabel(source.status).toUpperCase()}</Text>
                    </View>
                    <Text style={{ color: theme.muted, fontSize: 12 * fs, marginTop: 3 }}>{source.dataset_kind.replaceAll("_", " ")} · {sourceHealthLine(source)}</Text>
                    <Text style={{ color: theme.muted, fontSize: 12 * fs, marginTop: 3 }}>{sourceProvenanceLine(source)}</Text>
                    {!!source.errors?.length && source.errors.map((error, index) => <Text key={`${source.source_id}-error-${index}`} style={{ color: theme.red, fontSize: 12 * fs, marginTop: 4 }}>{error}</Text>)}
                    <Text style={{ color: theme.muted, fontSize: 12 * fs, marginTop: 6, lineHeight: 17 * fs }}>{source.limitation}</Text>
                    {!!source.source_url && <Pressable onPress={() => Linking.openURL(source.source_url)}><Text style={{ color: theme.blue, fontWeight: "800", marginTop: 6 }}>{localizedCopy(lang, "official_notice", "Open official source")}</Text></Pressable>}
                  </View>
                );
              }) : meta?.source_coverage?.length ? (
                <>
                  <Text style={{ color: theme.muted, fontSize: 12 * fs, marginTop: 10 }}>
                    Detailed source health is unavailable offline. Showing the cached coverage summary.
                  </Text>
                  {meta.source_coverage.map((source) => (
                    <View key={source.country_code} style={[styles.sourceCard, { borderColor: theme.border, backgroundColor: theme.surfaceSub }]}>
                      <View style={styles.topRow}>
                        <Text style={{ color: theme.text, fontWeight: "800", flex: 1, fontSize: 14 * fs }}>{source.agency} · {source.country_code}</Text>
                        <Text style={{ color: source.status === "ok" ? theme.green : theme.amber, fontWeight: "900", fontSize: 11 * fs }}>{source.status.replaceAll("_", " ").toUpperCase()}</Text>
                      </View>
                      <Text style={{ color: theme.muted, fontSize: 12 * fs, marginTop: 3 }}>{source.record_count} records loaded · last successful update {relativeTime(source.last_success_unix)}</Text>
                      {!!source.source_url && <Pressable onPress={() => Linking.openURL(source.source_url!)}><Text style={{ color: theme.blue, fontWeight: "800", marginTop: 6 }}>Open source</Text></Pressable>}
                      {source.errors?.map((error, index) => <Text key={`${source.country_code}-error-${index}`} style={{ color: theme.red, fontSize: 12 * fs, marginTop: 4 }}>{error}</Text>)}
                    </View>
                  ))}
                </>
              ) : (
                <Text style={{ color: theme.muted, fontSize: 13 * fs, marginTop: 10 }}>
                  No source-health report is available offline. Reconnect and refresh to load freshness and snapshot details.
                </Text>
              )}
              <Text style={{ color: theme.muted, fontSize: 12 * fs, marginTop: 12 }}>
                A missing match is not proof that a product is safe. Coverage depends on the sources listed here.
              </Text>
            </View>
          </View>
        )}
      </ScrollView>

      <Modal visible={showProfilePicker} transparent animationType="fade" onRequestClose={() => setShowProfilePicker(false)}>
        <View style={styles.modalBackdrop}>
          <View accessible accessibilityViewIsModal accessibilityLabel="Household profile choices" style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.h2, { color: theme.text, fontSize: 18 * fs }]}>{localizedCopy(lang, "profile_title", "Household profile")}</Text>
            <Text style={{ color: theme.muted, fontSize: 13 * fs, marginVertical: 8 }}>{localizedCopy(lang, "profile_hint", "Choose who you are checking for. This selection stays on this phone.")}</Text>
            {(["general", "child", "pregnant", "elderly"] as const).map((role) => (
              <Pressable key={role} onPress={async () => {
                setProfileRole(role);
                await AsyncStorage.setItem(PROFILE_STORAGE_KEY, role);
                setShowProfilePicker(false);
              }} accessibilityRole="radio" accessibilityLabel={localizedCopy(lang, role, role)} accessibilityState={{ selected: role === profileRole }} style={[styles.profileOption, { borderColor: role === profileRole ? theme.blue : theme.border, backgroundColor: theme.surfaceSub }]}>
                <Text style={{ color: theme.text, fontWeight: "800", fontSize: 15 * fs }}>{localizedCopy(lang, role, role)}</Text>
              </Pressable>
            ))}
            <TactileButton label={localizedCopy(lang, "close", "Close")} onPress={() => setShowProfilePicker(false)} bgColor={theme.surfaceSub} lipColor={theme.borderLip} borderColor={theme.border} textColor={theme.text} />
          </View>
        </View>
      </Modal>

      <Modal visible={Boolean(reportTarget)} transparent animationType="fade" onRequestClose={() => setReportTarget(null)}>
        <View style={styles.modalBackdrop}>
          <View accessible accessibilityViewIsModal accessibilityLabel="Report a record issue" style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.h2, { color: theme.text, fontSize: 18 * fs }]}>{localizedCopy(lang, "report_issue", "Report a record issue")}</Text>
            <Text style={{ color: theme.muted, fontSize: 12 * fs, marginVertical: 7 }}>{reportTarget?.product_name} · {reportTarget?.agency}</Text>
            <Text style={{ color: theme.text, fontSize: 13 * fs, fontWeight: "800", marginBottom: 6 }}>{localizedCopy(lang, "issue_type", "Issue type")}</Text>
            {([["broken_source", localizedCopy(lang, "broken_source", "Broken source link")], ["wrong_match", localizedCopy(lang, "wrong_match", "Product / batch mismatch")], ["missing_details", localizedCopy(lang, "missing_details", "Missing details")], ["other", localizedCopy(lang, "other_issue", "Other")]] as [string, string][]).map(([value, label]) => (
              <Pressable key={value} onPress={() => setReportCategory(value)} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ selected: reportCategory === value }} style={[styles.profileOption, { borderColor: reportCategory === value ? theme.blue : theme.border, backgroundColor: theme.surfaceSub }]}>
                <Text style={{ color: theme.text, fontWeight: "700" }}>{label}</Text>
              </Pressable>
            ))}
            <TextInput accessibilityLabel="Issue description" accessibilityHint="Do not include names, contact details, or personal health information" value={reportMessage} onChangeText={setReportMessage} multiline maxLength={1200} placeholder={localizedCopy(lang, "report_placeholder", "Describe the issue. Do not include personal or health information.")} placeholderTextColor={theme.muted} style={[styles.input, styles.multilineInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surfaceSub }]} />
            <Text style={{ color: theme.muted, fontSize: 11 * fs, marginVertical: 5 }}>{localizedCopy(lang, "report_privacy", "Reports are sent to the review console. Do not include names, contact details, or personal health information.")}</Text>
            <View style={styles.rowGap}>
              <TactileButton label={localizedCopy(lang, "close", "Close")} onPress={() => setReportTarget(null)} bgColor={theme.surfaceSub} lipColor={theme.borderLip} borderColor={theme.border} textColor={theme.text} />
              <TactileButton label={reportBusy ? localizedCopy(lang, "sending", "Sending…") : localizedCopy(lang, "send_report", "Send report")} onPress={sendRecordReport} bgColor={theme.green} lipColor={theme.greenLip} textColor="#ffffff" />
            </View>
          </View>
        </View>
      </Modal>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topbar: { padding: 16, borderBottomWidth: 2, gap: 12 },
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  shieldBadge: {
    width: 38,
    height: 38,
    borderRadius: 16,
    borderBottomWidth: 4,
    justifyContent: "center",
    alignItems: "center",
  },
  shieldCheck: { color: "#ffffff", fontSize: 20, fontWeight: "900" },
  title: { fontWeight: "900", letterSpacing: -0.3 },
  toolRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  streakPill: {
    borderWidth: 2,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  smallBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 2,
    borderBottomWidth: 4,
  },
  langRow: { flexDirection: "row", gap: 6 },
  langBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 2,
    borderBottomWidth: 4,
  },
  profileButton: {
    alignSelf: "flex-start",
    borderWidth: 2,
    borderRadius: 999,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  serverRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  tabScroll: { flexGrow: 0 },
  tabBar: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 14 },
  moreTabs: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginHorizontal: 16, marginTop: 8, padding: 10, borderWidth: 2, borderRadius: 18 },
  moreTabBtn: { minHeight: 48, paddingHorizontal: 14, borderWidth: 2, borderRadius: 16, justifyContent: "center" },
  tabBtn: {
    minWidth: 82,
    paddingHorizontal: 12,
    minHeight: 50,
    borderRadius: 18,
    borderWidth: 2,
    borderBottomWidth: 4,
    justifyContent: "center",
    alignItems: "center",
  },
  scroll: { padding: 16, paddingBottom: 48 },
  stack: { gap: 14 },
  panel: { borderWidth: 2, borderBottomWidth: 5, borderRadius: 24, padding: 17 },
  h2: { fontWeight: "800" },
  label: { fontWeight: "800", marginTop: 11, marginBottom: 4 },
  input: {
    minHeight: 50,
    borderWidth: 2,
    borderRadius: 18,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontWeight: "600",
  },
  multilineInput: { minHeight: 110, textAlignVertical: "top" },
  autoAlertRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 11,
    borderWidth: 2,
    borderRadius: 14,
    borderColor: "#8b9aa3",
    marginBottom: 4,
  },
  alertInbox: { marginTop: 16, paddingTop: 12, borderTopWidth: 2 },
  sourceCard: { borderWidth: 2, borderRadius: 18, padding: 14, marginTop: 10 },
  resultCard: { borderWidth: 2, borderRadius: 18, padding: 14, marginTop: 14 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    padding: 18,
  },
  modalCard: {
    borderWidth: 2,
    borderBottomWidth: 5,
    borderRadius: 24,
    padding: 18,
    maxHeight: "90%",
  },
  profileOption: {
    borderWidth: 2,
    borderRadius: 16,
    padding: 13,
    marginVertical: 4,
  },
  rowGap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  userBubble: {
    alignSelf: "flex-end",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 16,
    borderBottomRightRadius: 4,
    borderBottomWidth: 3,
  },
  listCard: {
    borderWidth: 2,
    borderBottomWidth: 4,
    borderRadius: 18,
    padding: 15,
    marginBottom: 10,
  },
});
