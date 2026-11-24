import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { ThemePalette } from "../theme";

export const ScoreMeter: React.FC<{
  score: number;
  color: string;
  trackColor: string;
  textColor: string;
  fontScale: number;
}> = ({ score, color, trackColor, textColor, fontScale }) => {
  const anim = useRef(new Animated.Value(0)).current;
  const pct = Math.max(0, Math.min(100, Math.round(score * 100)));

  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: pct,
      duration: 520,
      useNativeDriver: false,
    }).start();
  }, [pct, anim]);

  const width = anim.interpolate({
    inputRange: [0, 100],
    outputRange: ["0%", "100%"],
  });

  return (
    <View style={styles.meterWrap}>
      <View style={styles.meterHead}>
        <Text style={{ color: textColor, fontSize: 12 * fontScale, fontWeight: "700" }}>
          Match strength
        </Text>
        <Text style={{ color, fontSize: 13 * fontScale, fontWeight: "900" }}>{pct}%</Text>
      </View>
      <View style={[styles.track, { backgroundColor: trackColor }]}>
        <Animated.View style={[styles.fill, { width, backgroundColor: color }]} />
      </View>
    </View>
  );
};

export const TypingDots: React.FC<{ theme: ThemePalette }> = ({ theme }) => {
  const d1 = useRef(new Animated.Value(0)).current;
  const d2 = useRef(new Animated.Value(0)).current;
  const d3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const bounce = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, { toValue: -5, duration: 220, useNativeDriver: true }),
          Animated.timing(val, { toValue: 0, duration: 220, useNativeDriver: true }),
          Animated.delay(360),
        ])
      );
    const anim = Animated.parallel([bounce(d1, 0), bounce(d2, 140), bounce(d3, 280)]);
    anim.start();
    return () => anim.stop();
  }, [d1, d2, d3]);

  return (
    <View
      style={[
        styles.typingBox,
        { backgroundColor: theme.surfaceSub, borderColor: theme.border },
      ]}
    >
      {[d1, d2, d3].map((v, idx) => (
        <Animated.View
          key={idx}
          style={[
            styles.dot,
            { backgroundColor: theme.blue, transform: [{ translateY: v }] },
          ]}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  meterWrap: { marginTop: 8, marginBottom: 4 },
  meterHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 5,
  },
  track: {
    height: 10,
    borderRadius: 999,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: 999,
  },
  typingBox: {
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 2,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
