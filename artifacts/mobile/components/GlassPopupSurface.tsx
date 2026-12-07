import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { useColors } from '@/hooks/useColors';
import { GlassLayers } from '@/components/GlassSurface';

function withAlpha(hex: string, alpha: number) {
  const value = hex.replace('#', '');
  if (!/^[\da-f]{6}$/i.test(value)) return `rgba(253, 253, 251, ${alpha})`;
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function popupBlurTint(background: string): 'light' | 'dark' | 'default' {
  const value = background.replace('#', '');
  if (!/^[\da-f]{6}$/i.test(value)) return 'default';
  const channels = [0, 2, 4].map(offset => Number.parseInt(value.slice(offset, offset + 2), 16) / 255);
  const luminance = channels
    .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
    .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
  return luminance < 0.42 ? 'dark' : 'light';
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
  return <View
    testID={testID}
    accessibilityViewIsModal={accessibilityViewIsModal}
    style={[{
      overflow: 'hidden',
      backgroundColor: 'transparent',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.glassBorder,
    }, style]}
  >
    <BlurView
      intensity={42}
      tint={popupBlurTint(colors.background)}
      blurMethod={Platform.OS === 'android' ? 'none' : undefined}
      style={StyleSheet.absoluteFill}
    />
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(colors.card, Platform.OS === 'android' ? 0.93 : 0.8) }]}
    />
    <GlassLayers />
    {children}
  </View>;
}
