import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useColors } from '@/hooks/useColors';

/** Kept as a compatibility wrapper for existing screens; surfaces are opaque. */
export function GlassEffectsProvider({ children }: { children: React.ReactNode; reflections?: boolean }) {
  return <>{children}</>;
}

/** Legacy decoration slot; intentionally renders no blur, reflection, or translucent overlay. */
export function GlassLayers() {
  return null;
}

/** Plain warm-neutral canvas shared by investor routes. */
export function BrandBackdrop({ active: _active = false }: { active?: boolean }) {
  const colors = useColors();
  return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
    style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]} />;
}

/** Route-compatible wrapper retained for current imports and navigator focus behavior. */
export function RouteBrandBackdrop() {
  const [focused, setFocused] = React.useState(false);
  useFocusEffect(React.useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  void focused;
  return <BrandBackdrop />;
}
