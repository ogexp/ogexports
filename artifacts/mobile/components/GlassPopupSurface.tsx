import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useColors } from '@/hooks/useColors';
import { GlassLayers } from '@/components/GlassSurface';
import { MOTION, useOptionalMotion } from '@/lib/motion';

function withAlpha(hex: string, alpha: number) {
  const value = hex.replace('#', '');
  if (!/^[\da-f]{6}$/i.test(value)) return `rgba(253, 253, 251, ${alpha})`;
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

export function GlassPopupSurface({
  children,
  style,
  testID,
  accessibilityViewIsModal,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityViewIsModal?: boolean;
}) {
  const colors = useColors();
  const motion = useOptionalMotion();
  const entering = Platform.OS !== 'web' && motion?.motionSettingsReady && !motion.reduceMotion
    ? FadeInDown
      .springify()
      .damping(MOTION.spring.damping)
      .stiffness(MOTION.spring.stiffness)
      .duration(MOTION.modal)
    : undefined;
  return <Animated.View
    testID={testID}
    accessibilityViewIsModal={accessibilityViewIsModal}
    style={[{ overflow: 'hidden', backgroundColor: 'transparent' }, style]}
    entering={entering}
  >
    <BlurView
      intensity={42}
      tint="default"
      blurMethod={Platform.OS === 'android' ? 'none' : undefined}
      style={StyleSheet.absoluteFill}
    />
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(colors.card, Platform.OS === 'android' ? 0.93 : 0.8) }]}
    />
    <GlassLayers tone="white" />
    {children}
  </Animated.View>;
}
