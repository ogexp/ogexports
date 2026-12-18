import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { useColors } from '@/hooks/useColors';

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
    style={[{ overflow: 'hidden', backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }, style]}
  >
    {children}
  </View>;
}
