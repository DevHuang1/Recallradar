import React, { useRef } from "react";
import { Animated, Pressable, StyleProp, Text, ViewStyle } from "react-native";

interface Props {
  label: string;
  onPress: () => void;
  bgColor: string;
  lipColor: string;
  textColor: string;
  borderColor?: string;
  fontSize?: number;
  uppercase?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Tactile 3D push button with silent native spring press-down animation.
 */
export const TactileButton: React.FC<Props> = ({
  label,
  onPress,
  bgColor,
  lipColor,
  textColor,
  borderColor,
  fontSize = 15,
  uppercase = false,
  accessibilityLabel,
  accessibilityHint,
  style,
}) => {
  const pressAnim = useRef(new Animated.Value(0)).current;

  const handlePressIn = () => {
    Animated.spring(pressAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 45,
      bounciness: 5,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(pressAnim, {
      toValue: 0,
      useNativeDriver: true,
      speed: 26,
      bounciness: 10,
    }).start();
  };

  const translateY = pressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 3],
  });

  const scale = pressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.985],
  });

  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={style}
    >
      <Animated.View
        style={{
          backgroundColor: bgColor,
          borderColor: borderColor || bgColor,
          borderWidth: 2,
          borderBottomWidth: 5,
          borderBottomColor: lipColor,
          borderRadius: 20,
          minHeight: 52,
          paddingHorizontal: 18,
          paddingVertical: 12,
          justifyContent: "center",
          alignItems: "center",
          transform: [{ translateY }, { scale }],
        }}
      >
        <Text
          style={{
            color: textColor,
            fontSize,
            fontWeight: "800",
            letterSpacing: uppercase ? 0.5 : 0,
            textTransform: uppercase ? "uppercase" : "none",
          }}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
};
