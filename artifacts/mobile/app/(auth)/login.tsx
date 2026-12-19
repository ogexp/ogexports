import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';
import { AuthBrandHeader } from '@/components/AuthBrandHeader';
import { LocalizedText as Text } from '@/components/LocalizedText';
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { Action, Card, Field } from '@/components/InvestorUI';
import { useAuth } from '@/context/AuthContext';
import { first, messageOf, record } from '@/lib/data';
import { useInvestorMobileLogin } from '@workspace/api-client-react';
import { useColors } from '@/hooks/useColors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { resolvePostAuthHref } from '@/lib/post-auth-route';
import { authenticateWithBiometrics, getBiometricInfo, type BiometricInfo } from '@/lib/biometrics';
import { MotionReveal, motionHaptic } from '@/lib/motion';
import { normalizeAuthResponse, readEmailVerificationChallenge, readTwoFactorLoginChallenge } from '@/lib/auth-response';
import { RouteBrandBackdrop } from "@/components/GlassSurface";
import { safeAreaSpacing } from '@/lib/safe-area-spacing';
import { AUTO_SIGN_IN_DELAY_MS, AUTO_SIGN_IN_IDLE_MS, getLoginAttemptKey, isAutoSignInEligible } from '@/lib/login-auto-submit';

export default function Login() {
  const { apiOrigin, token, biometricEnabled, acceptSession, setChallenge, unlockApp } = useAuth();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string | string[] }>();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const login = useInvestorMobileLogin({ request: { timeoutMs: 20000, responseType: 'json' } });
  const postAuthPath = Array.isArray(returnTo) ? returnTo[0] : returnTo;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [autoSignInScheduled, setAutoSignInScheduled] = useState(false);
  const [biometricInfo, setBiometricInfo] = useState<BiometricInfo | null>(null);
  const [biometricBusy, setBiometricBusy] = useState(false);
  const autoSignInTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAttemptedCredentials = useRef<string | null>(null);
  const submitInFlight = useRef(false);
  const hasSavedBiometricSession = Platform.OS !== 'web' && !!token && biometricEnabled;

  useEffect(() => () => {
    if (autoSignInTimer.current) clearTimeout(autoSignInTimer.current);
  }, []);

  useEffect(() => {
    let active = true;
    if (!hasSavedBiometricSession) {
      setBiometricInfo(null);
      return () => { active = false; };
    }
    void getBiometricInfo()
      .then(info => { if (active) setBiometricInfo(info); })
      .catch(() => { if (active) setBiometricInfo({ available: false, name: 'biometrics' }); });
    return () => { active = false; };
  }, [hasSavedBiometricSession]);

  function openEmailVerification(response: unknown): boolean {
    const challenge = readEmailVerificationChallenge(response);
    if (!challenge) return false;
    setChallenge({ ...challenge, mode: 'email', ...(postAuthPath ? { returnTo: postAuthPath } : {}) });
    router.push('/(auth)/verify');
    return true;
  }

  function clearAutoSignInTimer() {
    if (autoSignInTimer.current) clearTimeout(autoSignInTimer.current);
    autoSignInTimer.current = null;
    setAutoSignInScheduled(false);
  }

  function scheduleAutoSignIn(
    nextEmail = email,
    nextPassword = password,
    delay = AUTO_SIGN_IN_IDLE_MS,
  ) {
    clearAutoSignInTimer();
    if (submitInFlight.current || !isAutoSignInEligible(nextEmail, nextPassword, apiOrigin)) return;
    const attemptKey = getLoginAttemptKey(nextEmail, nextPassword);
    if (lastAttemptedCredentials.current === attemptKey) return;
    setAutoSignInScheduled(true);
    autoSignInTimer.current = setTimeout(() => {
      autoSignInTimer.current = null;
      setAutoSignInScheduled(false);
      void submit(nextEmail, nextPassword);
    }, delay);
  }

  async function submit(emailInput = email, passwordInput = password) {
    clearAutoSignInTimer();
    if (submitInFlight.current) return;
    if (!apiOrigin) {
      setError('The investor service is not configured for this app. Contact OG Exports support.');
      return;
    }
    const normalizedEmail = emailInput.trim();
    const attemptKey = getLoginAttemptKey(normalizedEmail, passwordInput);
    if (lastAttemptedCredentials.current === attemptKey) return;
    submitInFlight.current = true;
    lastAttemptedCredentials.current = attemptKey;
    setError('');
    try {
      const response = await login.mutateAsync({
        data: { email: normalizedEmail, password: passwordInput, device_name: 'OG Exports mobile' },
      });
      const result = normalizeAuthResponse(response);
      const twoFactorChallenge = readTwoFactorLoginChallenge(response);
      if (twoFactorChallenge) {
        setChallenge({
          email: twoFactorChallenge.email,
          mode: '2fa',
          message: twoFactorChallenge.message,
          ...(twoFactorChallenge.challengeToken ? { challengeToken: twoFactorChallenge.challengeToken } : {}),
          ...(postAuthPath ? { returnTo: postAuthPath } : {}),
        });
        router.push('/(auth)/verify');
        return;
      }
      const user = record(result.user);
      if (openEmailVerification(response)) return;
      if (typeof result.token !== 'string') throw new Error('The server response did not include a session token.');
      await acceptSession(result.token, user);
      router.replace(resolvePostAuthHref(returnTo));
    } catch (err) {
      if (openEmailVerification(record(err).data)) return;
      lastAttemptedCredentials.current = null;
      motionHaptic('error');
      setError(messageOf(err));
    } finally {
      submitInFlight.current = false;
    }
  }

  function updateEmail(value: string) {
    clearAutoSignInTimer();
    setEmail(value);
    setError('');
    scheduleAutoSignIn(value, password);
  }

  function updatePassword(value: string) {
    clearAutoSignInTimer();
    setPassword(value);
    setError('');
    scheduleAutoSignIn(email, value);
  }

  async function signInWithBiometrics() {
    setError('');
    if (!token || !biometricEnabled) {
      setError('No saved biometric session is available. Sign in with your account password.');
      return;
    }
    setBiometricBusy(true);
    try {
      const info = await getBiometricInfo();
      setBiometricInfo(info);
      if (!info.available) {
        setError(`${info.reason ?? `Set up ${info.name} on this device.`} You can also sign in with your account password.`);
        return;
      }
      const result = await authenticateWithBiometrics('Verify your identity to sign in to OG Exports');
      if (result.success) {
        unlockApp();
        router.replace(resolvePostAuthHref(returnTo));
      } else if (!['user_cancel', 'app_cancel', 'system_cancel'].includes(result.error)) {
        setError(result.error === 'lockout'
          ? `${info.name} is temporarily locked. Sign in with your account password.`
          : `${info.name} was not verified. Try again or sign in with your account password.`);
      }
    } catch {
      setError('Biometric sign-in is unavailable. Use your account password instead.');
    } finally {
      setBiometricBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}><RouteBrandBackdrop /><KeyboardAwareScrollViewCompat style={{ flex: 1, backgroundColor: 'transparent' }} contentInsetAdjustmentBehavior="never" contentContainerStyle={{ flexGrow: 1, paddingTop: Platform.OS === 'ios' ? insets.top : safeAreaSpacing('top', insets.top, { extra: 18 }), paddingBottom: safeAreaSpacing('bottom', insets.bottom, { extra: 24 }), paddingHorizontal: 22, justifyContent: 'center' }} bottomOffset={72} keyboardShouldPersistTaps="handled">
      <MotionReveal>
      <View style={{ alignItems: 'center', marginBottom: 22 }}>
        <AuthBrandHeader />
        <Text style={{ color: colors.mutedForeground, fontSize: 13, lineHeight: 19, marginTop: 12, textAlign: 'center' }}>Sign in to your investor account.</Text>
      </View>
      <Card>
        <Field label="Email address" value={email} onChangeText={updateEmail} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" editable={!login.isPending} />
        <Field label="Password" value={password} onChangeText={updatePassword} placeholder="Enter your password" secureTextEntry autoCapitalize="none" editable={!login.isPending} returnKeyType="go" blurOnSubmit onSubmitEditing={() => scheduleAutoSignIn(email, password, AUTO_SIGN_IN_DELAY_MS)} />
        <Text accessibilityRole={autoSignInScheduled ? 'alert' : 'text'} style={{ color: autoSignInScheduled ? colors.primary : colors.mutedForeground, fontSize: 12, lineHeight: 18, marginTop: -5, marginBottom: 12 }}>
          {autoSignInScheduled ? 'Sign-in starts shortly…' : 'Sign-in starts automatically after you finish typing.'}
        </Text>
        {error ? <Text accessibilityRole="alert" style={{ color: colors.destructive, marginBottom: 14, lineHeight: 20 }}>{error}</Text> : null}
        <Action title={login.isPending ? 'Signing in…' : 'Sign in securely'} icon="lock" loading={login.isPending} disabled={!email.trim() || !password} onPress={() => void submit()} />
        {hasSavedBiometricSession ? <Pressable
          testID="biometric-sign-in"
          accessibilityRole="button"
          accessibilityLabel={biometricInfo?.available ? `Continue with ${biometricInfo.name}` : 'Continue with device biometrics'}
          accessibilityHint="Verifies your identity and unlocks the saved account session on this device."
          disabled={biometricBusy || login.isPending}
          onPress={() => void signInWithBiometrics()}
          style={({ pressed }) => ({
            alignSelf: 'center',
            width: 52,
            height: 52,
            borderRadius: 26,
            marginTop: 12,
            marginBottom: 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: biometricInfo?.available ? colors.lightGreen : colors.secondary,
            borderColor: colors.border,
            borderWidth: 1,
            opacity: biometricBusy || login.isPending ? 0.55 : pressed ? 0.78 : 1,
          })}
        >
          {biometricBusy
            ? <ActivityIndicator color={colors.primary} />
            : <MaterialCommunityIcons
                name={biometricInfo?.name.toLowerCase().includes('fingerprint') || biometricInfo?.name === 'Touch ID' ? 'fingerprint' : 'face-recognition'}
                size={28}
                color={biometricInfo?.available ? colors.primary : colors.mutedForeground}
              />}
        </Pressable> : null}
        <Pressable onPress={() => router.push('/forgot-password')} style={{ alignSelf: 'center', padding: 14 }}><Text style={{ color: colors.primary, fontWeight: '600' }}>Forgot password?</Text></Pressable>
      </Card>
      </MotionReveal>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 5 }}>
        <Text style={{ color: colors.mutedForeground }}>New to OG Exports?</Text>
        <Pressable onPress={() => router.push('/(auth)/register')}><Text style={{ color: colors.primary, fontWeight: '700' }}>Create account</Text></Pressable>
      </View>
      <View style={{ alignItems: 'center', marginTop: 22 }}>
        <Text style={{ color: colors.mutedForeground, fontSize: 11 }}>
          {apiOrigin ? 'Protected by secure, token-based sign-in' : 'The app connection is not ready. Contact OG Exports support.'}
        </Text>
      </View>
    </KeyboardAwareScrollViewCompat></View>
  );
}