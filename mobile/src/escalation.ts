import AsyncStorage from "@react-native-async-storage/async-storage";
import { initialEscalation, transition } from "./escalation-model";

export type EscalationState =
  | "detected"
  | "user_acknowledged"
  | "action_started"
  | "family_notified"
  | "report_submitted"
  | "resolved";

export type EscalationHistory = { state: EscalationState; at_unix: number };

export type Escalation = {
  record_id: string;
  state: EscalationState;
  updated_at_unix: number;
  history: EscalationHistory[];
};

const STORAGE_KEY = "recallradar_mobile_escalations_v1";

async function readAll(): Promise<Record<string, Escalation>> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export async function getEscalation(recordId: string): Promise<Escalation> {
  const all = await readAll();
  return all[recordId] || (initialEscalation(recordId) as Escalation);
}

export async function advanceEscalation(
  recordId: string,
  next: EscalationState
): Promise<Escalation> {
  const all = await readAll();
  const current = all[recordId] || (initialEscalation(recordId) as Escalation);
  const updated = transition(current, next) as Escalation;
  all[recordId] = updated;
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  return updated;
}
