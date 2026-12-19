import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useColors } from '@/hooks/useColors';
import { GlassLayers } from '@/components/GlassSurface';
import { MOTION, useOptionalMotion } from '@/lib/motion';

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
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.cardGlassFill }]}
    />
    <GlassLayers tone="white" />
    {children}
  </Animated.View>;
}
