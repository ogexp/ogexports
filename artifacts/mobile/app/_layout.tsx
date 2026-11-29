import React, { useEffect, useRef } from 'react';
import { AppState, Platform, Pressable, StatusBar as NativeStatusBar } from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { Feather } from '@expo/vector-icons';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router, Stack, useGlobalSearchParams, usePathname, useSegments, type Href } from 'expo-router';
import { isRunningInExpoGo } from 'expo';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Outfit_500Medium, Outfit_600SemiBold, Outfit_700Bold } from '@expo-google-fonts/outfit';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import type { NotificationResponse } from 'expo-notifications';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { AppPreferencesProvider, useAppPreferences } from '@/context/AppPreferencesContext';
import { useColors } from '@/hooks/useColors';
import { serializeRouteState } from '@/lib/post-auth-route';
import { notificationHref } from '@/lib/notification-routing';
import { record } from '@/lib/data';
import { translateUi } from '@/lib/strings';
import { MOTION, MotionProvider, useMotion } from '@/lib/motion';
import { goBackOrReplace } from '@/lib/safe-navigation';

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();

function RootLayoutNav() {
  const { reduceMotion } = useMotion();
  const { ready, token, user, apiOrigin, appUnlocked } = useAuth();
  const sessionQueryClient = useQueryClient();
  const { isRTL, preferences, resolvedAppearance } = useAppPreferences();
  const colors = useColors();
  const t = (value: string) => translateUi(value, preferences.language);
  const segments = useSegments();
  const pathname = usePathname();
  const isHomeRoute = (segments[0] === '(tabs)' && !segments[1]) || pathname === '/';
  const isDarkStatusBar = resolvedAppearance === 'dark';
  const useLightStatusBar = isHomeRoute || isDarkStatusBar;
  const statusBar = Platform.OS === 'android'
    ? <NativeStatusBar barStyle={useLightStatusBar ? 'light-content' : 'dark-content'} />
    : <ExpoStatusBar style={useLightStatusBar ? 'light' : 'dark'} />;
  const safeBackButton = (fallbackHref: Href, testID: string) => () => (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={t('Back')}
      hitSlop={10}
      onPress={() => goBackOrReplace(fallbackHref)}
      style={{ minWidth: 40, minHeight: 44, justifyContent: 'center', paddingRight: 8 }}
    >
      <Feather name={isRTL ? 'arrow-right' : 'arrow-left'} size={21} color={colors.primary} />
    </Pressable>
  );
  const routeParams = useGlobalSearchParams();
  const returnTo = serializeRouteState(pathname, routeParams);
  const accountId = String(record(user).id ?? record(user).user_id ?? '');
  const sessionScope = token ? `${apiOrigin}|${accountId || 'authenticated'}` : 'signed-out';
  const previousSessionScope = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!ready) return;
    // Query keys are shared across accounts; never reuse another investor's cached balances.
    if (previousSessionScope.current !== undefined && previousSessionScope.current !== sessionScope) {
      sessionQueryClient.clear();
    }
    previousSessionScope.current = sessionScope;
  }, [ready, sessionScope, sessionQueryClient]);

  useEffect(() => {
    if (!ready || !token) return;

    const refreshInvestorRecords = (isForegroundRefresh = false) => {
      // Keep the active withdrawal flow visually stable; its own guarded
      // refresh button and explicit balance checks still refresh server data.
      if (pathname === '/wallet/withdraw' && !isForegroundRefresh) return;
      const prefixes = [
        'investor-profile',
        'investor-wallet',
        'investor-deposits',
        'investor-withdrawals',
        'investor-position',
        'investor-positions',
        'investor-notifications',
        'investor-dashboard',
        'investor-reports',
      ];
      void sessionQueryClient.invalidateQueries({
        predicate: query => {
          const rootKey = String(query.queryKey[0] ?? '').toLowerCase();
          return prefixes.some(prefix => rootKey.startsWith(prefix));
        },
      });
    };

    const interval = setInterval(() => refreshInvestorRecords(), 30_000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refreshInvestorRecords(true);
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [ready, token, pathname, sessionQueryClient]);

  useEffect(() => {
    if (Platform.OS === 'web' || (Platform.OS === 'android' && isRunningInExpoGo())) return;
    let active = true;
    let subscription: { remove: () => void } | undefined;
    const handledResponses = new Set<string>();
    const handleResponse = (notificationsApi: typeof import('expo-notifications'), response: NotificationResponse) => {
      if (!active) return;
      const request = response.notification.request;
      const responseKey = `${request.identifier}:${response.actionIdentifier}`;
      if (handledResponses.has(responseKey)) return;
      handledResponses.add(responseKey);
      if (handledResponses.size > 10) handledResponses.clear();
      void notificationsApi.clearLastNotificationResponseAsync();
      const data = record(request.content.data);
      router.push(notificationHref(data) ?? '/account/notifications');
    };
    void import('expo-notifications').then(notificationsApi => {
      if (!active) return;
      notificationsApi.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
      if (Platform.OS === 'android') {
        void notificationsApi.setNotificationChannelAsync('investor-updates', {
          name: 'Investor updates',
          importance: notificationsApi.AndroidImportance.HIGH,
          sound: 'default',
          vibrationPattern: [0, 250, 250, 250],
          lockscreenVisibility: notificationsApi.AndroidNotificationVisibility.PUBLIC,
        }).catch(() => undefined);
      }
      subscription = notificationsApi.addNotificationResponseReceivedListener(response => handleResponse(notificationsApi, response));
      return notificationsApi.getLastNotificationResponseAsync().then(response => {
        if (response) handleResponse(notificationsApi, response);
      });
    }).catch(() => undefined);
    return () => {
      active = false;
      subscription?.remove();
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const firstSegment = String(segments[0] ?? '');
    const publicSegments = new Set(['', 'index', 'onboarding', '(auth)', 'forgot-password']);
    if (token && !appUnlocked && firstSegment !== 'lock' && firstSegment !== '(auth)') {
      router.replace({ pathname: '/lock', params: { returnTo } });
      return;
    }
    if (!token && !publicSegments.has(firstSegment)) {
      router.replace({ pathname: '/(auth)/login', params: { returnTo } });
    }
  }, [ready, token, appUnlocked, segments, returnTo]);

  if (token && !appUnlocked) {
    return <>
      {statusBar}
      <Stack screenOptions={{ headerShown: false, animation: reduceMotion ? 'fade' : 'slide_from_right', animationDuration: MOTION.page, contentStyle: { backgroundColor: colors.background, direction: isRTL ? 'rtl' : 'ltr' } }}>
        <Stack.Screen name="lock" />
        <Stack.Screen name="(auth)" options={{ presentation: 'modal', headerShown: false }} />
      </Stack>
    </>;
  }

  return (
    <>
      {statusBar}
      <Stack screenOptions={{
        animation: reduceMotion ? 'fade' : 'slide_from_right',
        animationDuration: MOTION.page,
        gestureEnabled: true,
        headerBackTitle: t('Back'),
        headerTintColor: colors.primary,
        headerStyle: { backgroundColor: colors.canvasWashTeal },
        headerShadowVisible: false,
        headerTitleStyle: { color: colors.foreground },
        headerLeft: safeBackButton('/(tabs)', 'stack-header-back'),
        contentStyle: { backgroundColor: isHomeRoute ? colors.balanceCardEnd : colors.background, direction: isRTL ? 'rtl' : 'ltr' },
      }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="lock" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ presentation: 'modal', headerShown: false }} />
        <Stack.Screen name="forgot-password" options={{
          title: t('Reset password'),
          presentation: 'formSheet',
          headerShown: false,
          sheetAllowedDetents: [0.82, 1],
          sheetInitialDetentIndex: 0,
          sheetGrabberVisible: true,
          sheetCornerRadius: 28,
          sheetElevation: 16,
          sheetExpandsWhenScrolledToEdge: true,
        }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="project/[id]" options={{
          title: t('Opportunity'),
          headerLeft: safeBackButton('/(tabs)/trade', 'project-header-back'),
        }} />
        <Stack.Screen name="position/[id]" options={{ title: t('Investment') }} />
        <Stack.Screen name="tracking/[id]" options={{ title: t('Container tracking') }} />
        <Stack.Screen name="account/profile" options={{ title: '' }} />
        <Stack.Screen name="account/portfolio" options={{ title: t('Portfolio') }} />
        <Stack.Screen name="account/transactions" options={{ title: t('Transactions') }} />
        <Stack.Screen name="account/transaction/[id]" options={{ title: t('Transaction details') }} />
        <Stack.Screen name="account/security" options={{ title: t('Security & devices') }} />
        <Stack.Screen name="account/legal/[section]" options={{ title: t('Policies') }} />
        <Stack.Screen name="account/data-preferences" options={{ title: t('Data preferences') }} />
        <Stack.Screen name="wallet/deposit" options={{ title: t('Add funds') }} />
        <Stack.Screen name="wallet/withdraw" options={{ title: t('Withdraw') }} />
        <Stack.Screen name="account/kyc" options={{ title: t('Identity verification') }} />
        <Stack.Screen name="account/reports" options={{ title: t('Reports') }} />
        <Stack.Screen name="account/notifications" options={{ title: t('Notifications') }} />
        <Stack.Screen name="account/messages" options={{ title: t('Support') }} />
        <Stack.Screen name="account/settings" options={{ title: t('Settings') }} />
        <Stack.Screen name="account/analytics" options={{ title: t('Trade Analytics') }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) void SplashScreen.hideAsync();
  }, [fontError, fontsLoaded]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <GestureHandlerRootView>
            <KeyboardProvider>
              <AuthProvider>
                <AppPreferencesProvider>
                  <MotionProvider>
                    <RootLayoutNav />
                  </MotionProvider>
                </AppPreferencesProvider>
              </AuthProvider>
            </KeyboardProvider>
          </GestureHandlerRootView>
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
