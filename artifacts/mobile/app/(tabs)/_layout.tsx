import React from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useAppPreferences } from '@/context/AppPreferencesContext';
import { translateUi } from '@/lib/strings';
import { MOTION, useMotion } from '@/lib/motion';
import { TabBarBehaviorProvider, useTabBarBehavior } from '@/context/TabBarBehaviorContext';
import { safeAreaSpacing } from '@/lib/safe-area-spacing';

function AnimatedTabIcon({ focused, children }: { focused: boolean; children: React.ReactNode }) {
  const { reduceMotion } = useMotion();
  const progress = React.useRef(new Animated.Value(focused ? 1 : 0)).current;
  React.useEffect(() => {
    if (reduceMotion) {
      progress.setValue(focused ? 1 : 0);
      return;
    }
    Animated.timing(progress, {
      toValue: focused ? 1 : 0,
      duration: MOTION.micro,
      useNativeDriver: true,
    }).start();
  }, [focused, progress, reduceMotion]);
  return <Animated.View style={{
    opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }),
    transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }],
  }}>{children}</Animated.View>;
}

function ClassicLayout() {
  const colors = useColors();
  const { preferences } = useAppPreferences();
  const t = (value: string) => translateUi(value, preferences.language);
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const isAndroid = Platform.OS === 'android';
  const { visible } = useTabBarBehavior();
  const { reduceMotion } = useMotion();
  const tabBarTranslateY = React.useRef(new Animated.Value(0)).current;
  const tabBarOpacity = React.useRef(new Animated.Value(1)).current;
  React.useEffect(() => {
    if (reduceMotion) {
      tabBarTranslateY.setValue(visible ? 0 : 112);
      tabBarOpacity.setValue(visible ? 1 : 0);
      return;
    }
    Animated.parallel([
      Animated.timing(tabBarTranslateY, {
        toValue: visible ? 0 : 112,
        duration: visible ? 240 : 190,
        useNativeDriver: true,
      }),
      Animated.timing(tabBarOpacity, {
        toValue: visible ? 1 : 0,
        duration: visible ? 200 : 150,
        useNativeDriver: true,
      }),
    ]).start();
  }, [reduceMotion, tabBarOpacity, tabBarTranslateY, visible]);
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: colors.primary, tabBarInactiveTintColor: colors.mutedForeground,
      tabBarActiveBackgroundColor: colors.lightGreen,
      tabBarInactiveBackgroundColor: colors.card,
      tabBarStyle: {
        position: 'absolute', left: 14, right: 14,
        bottom: isWeb ? safeAreaSpacing('bottom', insets.bottom) : isAndroid ? Math.max(insets.bottom - 4, 8) : Math.max(insets.bottom, 10),
        height: isWeb ? 84 : isAndroid ? 70 : 70,
        paddingTop: isWeb ? 2 : isAndroid ? 0 : 4,
        paddingBottom: isWeb ? 34 : 0,
        borderRadius: 30,
        backgroundColor: colors.card,
        borderWidth: isAndroid ? StyleSheet.hairlineWidth : 0,
        borderColor: colors.border,
        elevation: isAndroid ? 9 : 0,
        shadowColor: colors.shadowColor,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: isAndroid ? 0.16 : 0.08,
        shadowRadius: isAndroid ? 16 : 12,
        opacity: tabBarOpacity,
        transform: [{ translateY: tabBarTranslateY }],
      },
      tabBarItemStyle: { paddingTop: isWeb ? 2 : 0, borderRadius: 24, marginHorizontal: 2, marginVertical: 6 },
      tabBarLabelStyle: { fontSize: 10, fontWeight: '600', marginTop: 1 },
      tabBarBackground: () => <View pointerEvents="none" style={[StyleSheet.absoluteFill, {
        backgroundColor: colors.card,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        borderRadius: 30,
        ...(isWeb ? { boxShadow: `0 -5px 18px ${colors.shadow}` } : { shadowColor: colors.shadowColor, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.08, shadowRadius: 10 }),
      }]} />,
    }}>
      {([
        ['index', t('Dashboard'), 'home-outline', 'home', 'house.circle', 'house.circle.fill'],
        ['opportunities', t('Opportunities'), 'compass-outline', 'compass', 'safari', 'safari.fill'],
        ['portfolio', t('Portfolio'), 'pie-chart-outline', 'pie-chart', 'chart.pie', 'chart.pie.fill'],
        ['wallet', t('Wallet'), 'wallet-outline', 'wallet', 'wallet.bifold', 'wallet.bifold.fill'],
        ['profile', t('Profile'), 'person-circle-outline', 'person-circle', 'person.crop.circle', 'person.crop.circle.fill'],
      ] as const).map(([name, title, androidIcon, androidSelectedIcon, iosIcon, iosSelectedIcon]) => (
        <Tabs.Screen key={name} name={name} options={{
          title,
          tabBarIcon: ({ focused }) => <AnimatedTabIcon focused={focused}>
            {Platform.OS === 'ios'
              ? <SymbolView name={focused ? iosSelectedIcon : iosIcon} tintColor={focused ? colors.primary : colors.mutedForeground} size={22} />
              : name === 'wallet'
                ? <MaterialCommunityIcons name={focused ? 'wallet-bifold' : 'wallet-bifold-outline'} size={22} color={focused ? colors.primary : colors.mutedForeground} />
              : Platform.OS === 'android' && name === 'index'
                ? <MaterialCommunityIcons name={focused ? 'home-circle' : 'home-circle-outline'} size={22} color={focused ? colors.primary : colors.mutedForeground} />
              : <Ionicons name={focused ? androidSelectedIcon : androidIcon} size={22} color={focused ? colors.primary : colors.mutedForeground} />}
          </AnimatedTabIcon>,
        }} />
      ))}
      <Tabs.Screen name="trade" options={{ href: null }} />
    </Tabs>
  );
}

export default function TabLayout() {
  // Keep the SDK-stable NativeTabs import intact; Classic Tabs is selected for
  // a consistently opaque treatment on iOS as well as Android and web.
  void NativeTabs;
  return (
    <TabBarBehaviorProvider>
      <ClassicLayout />
    </TabBarBehaviorProvider>
  );
}