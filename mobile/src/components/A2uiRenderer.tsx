import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { ThemePalette } from "../theme";
import { A2uiAction } from "../types";
import { TactileButton } from "./TactileButton";

interface Props {
  messages: any[];
  theme: ThemePalette;
  fontScale: number;
  onAction: (action: A2uiAction) => void;
}

function resolveText(valueObj: any, dataModel: Map<string, any>): string {
  if (!valueObj) return "";
  if (typeof valueObj === "string") return valueObj;
  if (typeof valueObj.literalString === "string") return valueObj.literalString;
  if (typeof valueObj.path === "string") {
    const key = valueObj.path.replace(/^\//, "");
    const found = dataModel.get(key);
    return found !== undefined ? String(found) : "";
  }
  return "";
}

/**
 * Duolingo-styled native React Native A2UI v0.8 Surface Renderer with spring entrance animation.
 */
export const A2uiRenderer: React.FC<Props> = ({ messages, theme, fontScale, onAction }) => {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 240, useNativeDriver: true }),
      Animated.spring(slideAnim, { toValue: 0, speed: 18, bounciness: 8, useNativeDriver: true }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  let rootId = "root";
  const dataModel = new Map<string, any>();
  const components = new Map<string, any>();

  for (const msg of messages || []) {
    if (msg?.beginRendering?.root) rootId = msg.beginRendering.root;
    if (Array.isArray(msg?.dataModelUpdate?.contents)) {
      for (const entry of msg.dataModelUpdate.contents) {
        if (!entry?.key) continue;
        if (entry.valueString !== undefined) dataModel.set(entry.key, entry.valueString);
        else if (entry.valueNumber !== undefined) dataModel.set(entry.key, entry.valueNumber);
        else if (entry.valueBoolean !== undefined) dataModel.set(entry.key, entry.valueBoolean);
      }
    }
    if (Array.isArray(msg?.surfaceUpdate?.components)) {
      for (const item of msg.surfaceUpdate.components) {
        if (item?.id && item?.component) components.set(item.id, item.component);
      }
    }
  }

  const renderNode = (id: string, depth = 0): React.ReactNode => {
    if (depth > 20) return null;
    const comp = components.get(id);
    if (!comp) return null;

    if (comp.Column) {
      const ids: string[] = comp.Column.children?.explicitList || [];
      return (
        <View key={id} style={styles.col}>
          {ids.map((childId) => renderNode(childId, depth + 1))}
        </View>
      );
    }

    if (comp.Row) {
      const ids: string[] = comp.Row.children?.explicitList || [];
      return (
        <View key={id} style={styles.row}>
          {ids.map((childId) => renderNode(childId, depth + 1))}
        </View>
      );
    }

    if (comp.Card) {
      const tone = comp.Card.tone || "neutral";
      const bg =
        tone === "red"
          ? theme.redBg
          : tone === "amber"
          ? theme.amberBg
          : tone === "gray"
          ? theme.grayBg
          : theme.surface;
      const borderColor =
        tone === "red"
          ? theme.red
          : tone === "amber"
          ? theme.amber
          : tone === "gray"
          ? theme.gray
          : theme.border;
      const lipColor =
        tone === "red"
          ? theme.redLip
          : tone === "amber"
          ? theme.amberLip
          : tone === "gray"
          ? theme.grayLip
          : theme.borderLip;
      return (
        <View
          key={id}
          style={[
            styles.card,
            { backgroundColor: bg, borderColor, borderBottomColor: lipColor },
          ]}
        >
          {comp.Card.child ? renderNode(comp.Card.child, depth + 1) : null}
        </View>
      );
    }

    if (comp.Text) {
      const hint = comp.Text.usageHint || "body";
      const text = resolveText(comp.Text.text, dataModel);
      const size = hint === "h2" ? 19 : hint === "h3" ? 16 : hint === "caption" ? 13 : 15;
      return (
        <Text
          key={id}
          style={{
            color: hint === "caption" ? theme.muted : theme.text,
            fontSize: size * fontScale,
            fontWeight: hint === "h2" || hint === "h3" ? "800" : "600",
            lineHeight: size * fontScale * 1.45,
          }}
        >
          {text}
        </Text>
      );
    }

    if (comp.Badge) {
      const tone = comp.Badge.tone || "neutral";
      const color =
        tone === "red"
          ? theme.red
          : tone === "amber"
          ? theme.amber
          : tone === "gray"
          ? theme.gray
          : theme.blue;
      return (
        <View key={id} style={[styles.badge, { borderColor: color }]}>
          <Text style={{ color, fontSize: 12 * fontScale, fontWeight: "900" }}>
            {resolveText(comp.Badge.label, dataModel)}
          </Text>
        </View>
      );
    }

    if (comp.Divider) {
      return <View key={id} style={[styles.divider, { backgroundColor: theme.border }]} />;
    }

    if (comp.Button) {
      const isPrimary = comp.Button.variant === "primary";
      return (
        <TactileButton
          key={id}
          label={resolveText(comp.Button.label, dataModel)}
          onPress={() => comp.Button.action && onAction(comp.Button.action)}
          bgColor={isPrimary ? theme.green : theme.surfaceSub}
          lipColor={isPrimary ? theme.greenLip : theme.borderLip}
          borderColor={isPrimary ? theme.green : theme.border}
          textColor={isPrimary ? "#ffffff" : theme.text}
          fontSize={14 * fontScale}
        />
      );
    }

    return null;
  };

  return (
    <Animated.View
      style={[
        styles.surface,
        { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
      ]}
    >
      {renderNode(rootId, 0)}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  surface: { width: "100%" },
  col: { gap: 9 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  card: { borderWidth: 2, borderBottomWidth: 5, borderRadius: 18, padding: 15 },
  badge: {
    alignSelf: "flex-start",
    borderWidth: 2,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  divider: { height: 2, marginVertical: 4 },
});
