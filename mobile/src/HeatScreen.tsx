import React, { useMemo, useState } from "react";
import { Linking, Pressable, Share, Text, TextInput, View } from "react-native";

import { ThemePalette } from "./theme";
import { TactileButton } from "./components/TactileButton";
import {
  buildActionPlan,
  heatCategory,
  heatIndexCelsius,
  pm25Category,
  PROFILES,
} from "./heat-model";
import officialAlerts from "./official-alerts.json";

type Props = {
  theme: ThemePalette;
  fs: number;
};

function TrustChip({
  label,
  tone,
  theme,
  fs,
}: {
  label: string;
  tone: "ok" | "warn" | "muted";
  theme: ThemePalette;
  fs: number;
}) {
  const color = tone === "ok" ? theme.greenDark : tone === "warn" ? theme.amberLip : theme.muted;
  const background = tone === "ok" ? theme.surfaceSub : tone === "warn" ? theme.amberSoft : theme.surfaceSub;
  return (
    <Text
      style={{
        color,
        backgroundColor: background,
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
  );
}

export function HeatScreen({ theme, fs }: Props) {
  const [temperature, setTemperature] = useState("32");
  const [humidity, setHumidity] = useState("70");
  const [pm25, setPm25] = useState("35");
  const [profile, setProfile] = useState("general");
  const [country, setCountry] = useState("MY");

  const heatIndex = heatIndexCelsius(Number(temperature), Number(humidity));
  const heat = heatCategory(heatIndex);
  const haze = pm25Category(Number(pm25));
  const actions = useMemo(
    () => buildActionPlan({ profile, heat, haze }),
    [profile, heat, haze]
  );
  const profileLabel =
    (PROFILES as Array<{ key: string; label: string }>).find((item) => item.key === profile)
      ?.label || "General adult";
  const countryEntry = (officialAlerts.countries as Array<any>).find(
    (item) => item.code === country
  );
  const links = countryEntry?.links || [];

  const shareCard = async () => {
    const text = [
      `Heat & haze action card — ${profileLabel}`,
      `Inputs: ${temperature}°C, ${humidity}% humidity, PM2.5 ${pm25} µg/m³`,
      `Estimated heat index: ${heatIndex == null ? "not available" : `${heatIndex}°C`} (${heat?.label || "unknown"})`,
      `PM2.5 screening: ${haze?.label || "unknown"}`,
      "",
      ...actions.map((action) => `• ${action}`),
      "",
      "Screening guidance, not an official warning. Follow the latest official alert.",
    ].join("\n");
    await Share.share({ message: text, title: "Heat & haze action card" });
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border, borderBottomColor: theme.borderLip }]}>
        <Text style={[styles.h2, { color: theme.text, fontSize: 18 * fs }]}>Heat & haze</Text>
        <Text style={{ color: theme.muted, fontSize: 13 * fs, marginTop: 6, lineHeight: 19 * fs }}>
          Rule-based screening for heat stress and PM2.5. Works offline and sends no location or health data.
        </Text>
        <View style={styles.trustRow}>
          <TrustChip label="Rule-based" tone="ok" theme={theme} fs={fs} />
          <TrustChip label="WHO screening bands" tone="muted" theme={theme} fs={fs} />
          <TrustChip label="Not an official alert" tone="warn" theme={theme} fs={fs} />
        </View>
        <Text style={{ color: theme.muted, fontSize: 11 * fs, marginTop: 8, lineHeight: 16 * fs }}>
          PM2.5 bands use WHO 24-hour guideline values, not a national AQI or PSI. The heat index uses the Rothfusz estimate for shaded, light-wind conditions.
        </Text>

        <View style={styles.inputGrid}>
          <View style={styles.inputCell}>
            <Text style={[styles.label, { color: theme.text, fontSize: 12 * fs }]}>Temperature (°C)</Text>
            <TextInput
              value={temperature}
              onChangeText={setTemperature}
              keyboardType="decimal-pad"
              style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surfaceSub }]}
            />
          </View>
          <View style={styles.inputCell}>
            <Text style={[styles.label, { color: theme.text, fontSize: 12 * fs }]}>Humidity (%)</Text>
            <TextInput
              value={humidity}
              onChangeText={setHumidity}
              keyboardType="number-pad"
              style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surfaceSub }]}
            />
          </View>
          <View style={styles.inputCell}>
            <Text style={[styles.label, { color: theme.text, fontSize: 12 * fs }]}>PM2.5 (µg/m³)</Text>
            <TextInput
              value={pm25}
              onChangeText={setPm25}
              keyboardType="decimal-pad"
              style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surfaceSub }]}
            />
          </View>
        </View>

        <Text style={[styles.label, { color: theme.text, fontSize: 12 * fs }]}>Who is this for?</Text>
        <View style={styles.chipWrap}>
          {(PROFILES as Array<{ key: string; label: string }>).map((item) => {
            const active = item.key === profile;
            return (
              <Pressable
                key={item.key}
                onPress={() => setProfile(item.key)}
                style={[
                  styles.choiceChip,
                  {
                    backgroundColor: active ? theme.blue : theme.surfaceSub,
                    borderColor: active ? theme.blue : theme.border,
                  },
                ]}
              >
                <Text style={{ color: active ? "#fff" : theme.text, fontWeight: "700", fontSize: 12 * fs }}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border, borderBottomColor: theme.borderLip }]}>
        <Text style={[styles.h2, { color: theme.text, fontSize: 18 * fs }]}>Your action card</Text>
        <Text style={{ color: theme.text, fontSize: 14 * fs, fontWeight: "700", marginTop: 8, lineHeight: 20 * fs }}>
          {profileLabel}: {heat?.label || "heat unknown"} heat and {haze?.label || "unknown"} PM2.5.
        </Text>
        <View style={styles.metricStrip}>
          <View style={[styles.metricCell, { borderRightColor: theme.border }]}>
            <Text style={{ color: theme.muted, fontSize: 11 * fs, fontWeight: "700" }}>Heat index</Text>
            <Text style={{ color: heat?.tone === "danger" ? theme.red : heat?.tone === "warn" ? theme.amberLip : theme.text, fontSize: 20 * fs, fontWeight: "900", marginTop: 2 }}>
              {heatIndex == null ? "—" : `${heatIndex.toFixed(1)}°C`}
            </Text>
            <Text style={{ color: theme.muted, fontSize: 11 * fs }}>{heat?.label || "Check inputs"}</Text>
          </View>
          <View style={styles.metricCell}>
            <Text style={{ color: theme.muted, fontSize: 11 * fs, fontWeight: "700" }}>PM2.5</Text>
            <Text style={{ color: haze?.tone === "danger" ? theme.red : haze?.tone === "warn" ? theme.amberLip : theme.text, fontSize: 20 * fs, fontWeight: "900", marginTop: 2 }}>
              {pm25 || "—"} µg/m³
            </Text>
            <Text style={{ color: theme.muted, fontSize: 11 * fs }}>{haze?.label || "Check inputs"}</Text>
          </View>
        </View>
        <View style={{ gap: 8, marginTop: 10 }}>
          {actions.map((action, index) => (
            <View key={`${index}-${action}`} style={styles.actionRow}>
              <Text style={[styles.actionNumber, { color: theme.blue, borderColor: theme.border }]}>{index + 1}</Text>
              <Text style={{ flex: 1, color: theme.text, fontSize: 13 * fs, lineHeight: 19 * fs }}>{action}</Text>
            </View>
          ))}
        </View>
        <TactileButton
          label="Share action card"
          onPress={shareCard}
          bgColor={theme.surfaceSub}
          lipColor={theme.borderLip}
          borderColor={theme.border}
          textColor={theme.text}
          fontSize={13 * fs}
        />
        <Text style={{ color: theme.muted, fontSize: 11 * fs, marginTop: 8, lineHeight: 16 * fs }}>
          Screening guidance only. National agencies may use different thresholds.
        </Text>
      </View>

      <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border, borderBottomColor: theme.borderLip }]}>
        <Text style={[styles.h2, { color: theme.text, fontSize: 17 * fs }]}>Check the official alert</Text>
        <Text style={{ color: theme.muted, fontSize: 12 * fs, marginVertical: 6, lineHeight: 17 * fs }}>
          The official warning and thresholds come from your national agency.
        </Text>
        <View style={styles.chipWrap}>
          {(officialAlerts.countries as Array<{ code: string; name: string }>).map((item) => {
            const active = item.code === country;
            return (
              <Pressable
                key={item.code}
                onPress={() => setCountry(item.code)}
                style={[
                  styles.choiceChip,
                  {
                    backgroundColor: active ? theme.blue : theme.surfaceSub,
                    borderColor: active ? theme.blue : theme.border,
                  },
                ]}
              >
                <Text style={{ color: active ? "#fff" : theme.text, fontWeight: "700", fontSize: 12 * fs }}>
                  {item.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {links.map((link: any) => (
          <Pressable
            key={link.url}
            onPress={() => Linking.openURL(link.url).catch(() => undefined)}
            style={[styles.officialLink, { borderTopColor: theme.border }]}
          >
            <Text style={{ color: theme.text, fontWeight: "800", fontSize: 13 * fs }}>{link.agency}</Text>
            <Text style={{ color: theme.muted, fontSize: 12 * fs, marginTop: 2 }}>{link.label} →</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = {
  panel: { borderWidth: 2, borderBottomWidth: 5, borderRadius: 20, padding: 15 },
  h2: { fontWeight: "800" as const },
  label: { fontWeight: "800" as const, marginBottom: 4, marginTop: 10 },
  trustRow: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 6, marginTop: 10 },
  inputGrid: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8 },
  inputCell: { flex: 1, minWidth: 92 },
  input: {
    minHeight: 46,
    borderWidth: 2,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontWeight: "700" as const,
  },
  chipWrap: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 6, marginTop: 4 },
  choiceChip: { borderWidth: 2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 7 },
  metricStrip: { flexDirection: "row" as const, borderWidth: 1, borderRadius: 12, marginTop: 10, overflow: "hidden" as const },
  metricCell: { flex: 1, padding: 10 },
  actionRow: { flexDirection: "row" as const, gap: 8, alignItems: "flex-start" as const },
  actionNumber: { width: 22, height: 22, borderWidth: 1, borderRadius: 11, textAlign: "center" as const, lineHeight: 20, fontWeight: "900" as const, fontSize: 11 },
  officialLink: { borderTopWidth: 1, paddingVertical: 9 },
};
