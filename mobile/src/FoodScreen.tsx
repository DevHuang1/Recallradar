import React, { useEffect, useMemo, useState } from "react";
import { Linking, Pressable, Text, TextInput, View } from "react-native";

import { ThemePalette } from "./theme";
import { TactileButton } from "./components/TactileButton";
import {
  buildComparison,
  PRICE_EVENTS,
  PRICE_ITEMS,
  PRICE_MARKET_IDS,
} from "./food-model";

type PriceItem = { label: string; unit: string };
type PriceMarket = { name: string; district: string };
type PriceData = {
  items: Record<string, PriceItem>;
  markets: Record<string, PriceMarket>;
  series: Record<string, Record<string, Record<string, number>>>;
};

type Props = {
  theme: ThemePalette;
  fs: number;
  serverUrl: string;
};

function money(value: number) {
  return Number.isFinite(value) ? value.toFixed(2) : "—";
}

function Chip({
  active,
  label,
  onPress,
  theme,
  fs,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
  theme: ThemePalette;
  fs: number;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        borderWidth: 2,
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 6,
        backgroundColor: active ? theme.blue : theme.surfaceSub,
        borderColor: active ? theme.blue : theme.border,
      }}
    >
      <Text style={{ color: active ? "#fff" : theme.text, fontWeight: "700", fontSize: 11 * fs }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function FoodScreen({ theme, fs, serverUrl }: Props) {
  const [data, setData] = useState<PriceData | null>(null);
  const [error, setError] = useState("");
  const [event, setEvent] = useState("23");
  const [item, setItem] = useState("1440");
  const [market, setMarket] = useState("354");
  const [compare, setCompare] = useState("2678");
  const [question, setQuestion] = useState(
    "Compare onion prices in Alor Star and Jitra after the 23 October flood."
  );
  const [metric, setMetric] = useState("change");
  const [planMessage, setPlanMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`${serverUrl}/monitor/prices.json`)
      .then((response) => {
        if (!response.ok) throw new Error("Price snapshot unavailable.");
        return response.json();
      })
      .then((payload: PriceData) => {
        if (active) {
          setData(payload);
          setError("");
        }
      })
      .catch(() => {
        if (active) setError("Price snapshot is unavailable offline. Reconnect or open the web monitor.");
      });
    return () => {
      active = false;
    };
  }, [serverUrl]);

  const result = useMemo(() => {
    if (!data) return null;
    return buildComparison(data, { event, item, market, compare });
  }, [data, event, item, market, compare]);

  const applyPlan = async () => {
    if (!question.trim() || busy) return;
    setBusy(true);
    setPlanMessage("");
    try {
      const response = await fetch(`${serverUrl}/api/monitor/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: question.trim(),
          current: { event, item, market, compare },
        }),
      });
      const plan = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(plan.error || "Automatic selection is unavailable.");
      if (plan.unsupported) {
        setPlanMessage("This snapshot covers chicken and onions at four Kedah markets around the 4 and 23 October 2025 reports.");
        return;
      }
      setEvent(plan.event);
      setItem(plan.item);
      setMarket(plan.market);
      setCompare(plan.compare);
      setMetric(plan.metric || "change");
      setPlanMessage("Selected filters from your question. Recorded prices below.");
    } catch (planError: any) {
      setPlanMessage(planError?.message || "Use the filters to explore the saved observations.");
    } finally {
      setBusy(false);
    }
  };

  if (error && !data) {
    return (
      <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border, borderBottomColor: theme.borderLip }]}>
        <Text style={[styles.h2, { color: theme.text, fontSize: 18 * fs }]}>Food prices & floods</Text>
        <Text style={{ color: theme.muted, fontSize: 13 * fs, lineHeight: 19 * fs, marginTop: 8 }}>{error}</Text>
        <TactileButton
          label="Open web monitor"
          onPress={() => Linking.openURL(`${serverUrl}/monitor/`).catch(() => undefined)}
          bgColor={theme.blue}
          lipColor={theme.blueLip}
          textColor="#fff"
          fontSize={13 * fs}
        />
      </View>
    );
  }

  const marketName = (id: string) => data?.markets[id]?.name || id;
  const itemLabel = data?.items[item]?.label || PRICE_ITEMS.find((entry) => entry.value === item)?.label || item;

  return (
    <View style={{ gap: 12 }}>
      <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border, borderBottomColor: theme.borderLip }]}>
        <Text style={[styles.h2, { color: theme.text, fontSize: 18 * fs }]}>Food prices & floods</Text>
        <Text style={{ color: theme.muted, fontSize: 13 * fs, marginTop: 5, lineHeight: 19 * fs }}>
          Compare observed Malaysian flood-market prices. Modeled regional estimates remain on the web monitor.
        </Text>
        <View style={styles.trustRow}>
          {["Question selects filters", "Recorded prices decide", "Observational, not causal"].map((label, index) => (
            <Text
              key={label}
              style={{
                color: index === 2 ? theme.amberLip : theme.muted,
                backgroundColor: index === 2 ? theme.amberSoft : theme.surfaceSub,
                borderWidth: 1,
                borderColor: theme.border,
                borderRadius: 999,
                paddingHorizontal: 8,
                paddingVertical: 4,
                fontSize: 10 * fs,
                fontWeight: "800",
                overflow: "hidden",
              }}
            >
              {label}
            </Text>
          ))}
        </View>
        <Text style={[styles.label, { color: theme.text, fontSize: 12 * fs }]}>Ask about prices</Text>
        <TextInput
          value={question}
          onChangeText={setQuestion}
          style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surfaceSub }]}
          placeholder="Ask about a flood, staple, or market"
          placeholderTextColor={theme.muted}
        />
        <TactileButton
          label={busy ? "Finding…" : "Find prices"}
          onPress={applyPlan}
          bgColor={theme.blue}
          lipColor={theme.blueLip}
          textColor="#fff"
          fontSize={13 * fs}
        />
        {!!planMessage && (
          <Text style={{ color: theme.muted, fontSize: 12 * fs, marginTop: 7, lineHeight: 17 * fs }}>{planMessage}</Text>
        )}
      </View>

      <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border, borderBottomColor: theme.borderLip }]}>
        <Text style={[styles.h2, { color: theme.text, fontSize: 17 * fs }]}>Choose the comparison</Text>
        <Text style={[styles.label, { color: theme.text, fontSize: 12 * fs }]}>Flood report</Text>
        <View style={styles.chipWrap}>
          {PRICE_EVENTS.map((entry) => (
            <Chip key={entry.value} active={event === entry.value} label={entry.label} onPress={() => setEvent(entry.value)} theme={theme} fs={fs} />
          ))}
        </View>
        <Text style={[styles.label, { color: theme.text, fontSize: 12 * fs }]}>Staple</Text>
        <View style={styles.chipWrap}>
          {PRICE_ITEMS.map((entry) => (
            <Chip key={entry.value} active={item === entry.value} label={entry.label} onPress={() => setItem(entry.value)} theme={theme} fs={fs} />
          ))}
        </View>
        <Text style={[styles.label, { color: theme.text, fontSize: 12 * fs }]}>Reporting market</Text>
        <View style={styles.chipWrap}>
          {PRICE_MARKET_IDS.map((id) => (
            <Chip key={id} active={market === id} label={data?.markets[id]?.name || id} onPress={() => setMarket(id)} theme={theme} fs={fs} />
          ))}
        </View>
        <Text style={[styles.label, { color: theme.text, fontSize: 12 * fs }]}>Comparison market</Text>
        <View style={styles.chipWrap}>
          {PRICE_MARKET_IDS.map((id) => (
            <Chip key={id} active={compare === id} label={data?.markets[id]?.name || id} onPress={() => setCompare(id)} theme={theme} fs={fs} />
          ))}
        </View>
      </View>

      {result && (
        <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border, borderBottomColor: theme.borderLip }]}>
          <Text style={[styles.h2, { color: theme.text, fontSize: 17 * fs }]}>Recorded comparison</Text>
          <Text style={{ color: theme.muted, fontSize: 12 * fs, marginVertical: 6 }}>{itemLabel} · RM per {data?.items[item]?.unit || "kg"}</Text>
          <View style={styles.chipWrap}>
            {[
              ["change", "Before/after"],
              ["gaps", "Missing quotes"],
              ["duration", "Days above baseline"],
            ].map(([value, label]) => (
              <Chip
                key={value}
                active={metric === value}
                label={label}
                onPress={() => setMetric(value)}
                theme={theme}
                fs={fs}
              />
            ))}
          </View>
          <View style={[styles.tableRow, { borderBottomColor: theme.border, marginTop: 8 }]}>
            <Text style={[styles.tableHead, { color: theme.muted, flex: 1.4, fontSize: 11 * fs }]}>Market</Text>
            <Text style={[styles.tableHead, { color: theme.muted, fontSize: 11 * fs }]}>Before</Text>
            <Text style={[styles.tableHead, { color: theme.muted, fontSize: 11 * fs }]}>After</Text>
          </View>
          {[market, compare].map((id, index) => (
            <View key={id} style={[styles.tableRow, { borderBottomColor: theme.border }]}>
              <Text style={{ color: theme.text, fontWeight: "700", flex: 1.4, fontSize: 12 * fs }}>{marketName(id)}</Text>
              <Text style={{ color: theme.text, fontSize: 12 * fs }}>{money(result.before[index])}</Text>
              <Text style={{ color: theme.text, fontSize: 12 * fs }}>{money(result.after[index])}</Text>
            </View>
          ))}
          <Text style={{ color: theme.text, fontSize: 12 * fs, marginTop: 10, lineHeight: 17 * fs }}>
            {metric === "gaps"
              ? `${marketName(market)} has ${result.missing[0]} missing daily quotes in the 11-day window. ${marketName(compare)} has ${result.missing[1]}.`
              : metric === "duration"
                ? `${marketName(market)} reported prices above its baseline on ${result.above} of ${result.observed} observed days in the following week (${result.postMissing} missing).`
                : `${marketName(market)} averaged RM${money(result.before[0])}/kg before and RM${money(result.after[0])}/kg after the report. ${marketName(compare)} averaged RM${money(result.before[1])}/kg before and RM${money(result.after[1])}/kg after.`}
          </Text>
          <Text style={{ color: theme.muted, fontSize: 11 * fs, marginTop: 8, lineHeight: 16 * fs }}>
            Observational comparison. It does not establish flood exposure, causation, or affordability. Missing quotes are left blank, not imputed.
          </Text>
          <TactileButton
            label="Open full web monitor"
            onPress={() => Linking.openURL(`${serverUrl}/monitor/`).catch(() => undefined)}
            bgColor={theme.surfaceSub}
            lipColor={theme.borderLip}
            borderColor={theme.border}
            textColor={theme.text}
            fontSize={13 * fs}
          />
        </View>
      )}
    </View>
  );
}

const styles = {
  panel: { borderWidth: 2, borderBottomWidth: 5, borderRadius: 20, padding: 15 },
  h2: { fontWeight: "800" as const },
  label: { fontWeight: "800" as const, marginTop: 10, marginBottom: 5 },
  input: {
    minHeight: 48,
    borderWidth: 2,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontWeight: "600" as const,
    marginBottom: 8,
  },
  trustRow: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 6, marginTop: 10 },
  chipWrap: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 6 },
  tableRow: { flexDirection: "row" as const, gap: 8, paddingVertical: 8, borderBottomWidth: 1, alignItems: "center" as const },
  tableHead: { fontWeight: "800" as const },
};
