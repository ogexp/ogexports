import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  FlatList,
  Platform,
  Pressable,
  TextInput,
  View,
} from 'react-native';
import * as Speech from 'expo-speech';
import { Feather } from '@expo/vector-icons';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LocalizedText as Text } from '@/components/LocalizedText';
import { EmptyState, ErrorState } from '@/components/InvestorUI';
import { GlassLayers, RouteBrandBackdrop } from '@/components/GlassSurface';
import { GlassPopupSurface } from '@/components/GlassPopupSurface';
import { useAppPreferences } from '@/context/AppPreferencesContext';
import { useColors } from '@/hooks/useColors';
import { first, record, type Json } from '@/lib/data';
import { MOTION, motionHaptic, useMotion } from '@/lib/motion';
import { safeAreaSpacing } from '@/lib/safe-area-spacing';
import { translateUi } from '@/lib/strings';
import { supportChatLanguages, supportMessagePresentation, type SupportChatLanguage } from '@/lib/support-chat';

type SupportMode = 'help' | 'chat' | 'tickets';
type TranslationLanguage = SupportChatLanguage;
type ChatPopup = 'support' | 'language' | null;

const speechLocales: Record<TranslationLanguage, string> = {
  English: 'en-US',
  Urdu: 'ur-PK',
  Arabic: 'ar',
};

function ChatBubbleReveal({
  id,
  seenIds,
  children,
}: {
  id: string;
  seenIds: React.MutableRefObject<Set<string>>;
  children: React.ReactNode;
}) {
  const { reduceMotion } = useMotion();
  const firstReveal = !seenIds.current.has(id);
  const opacity = useRef(new Animated.Value(firstReveal && !reduceMotion ? 0 : 1)).current;
  const offset = useRef(new Animated.Value(firstReveal && !reduceMotion ? MOTION.revealY : 0)).current;

  useEffect(() => {
    const shouldReveal = !seenIds.current.has(id);
    seenIds.current.add(id);
    if (!shouldReveal || reduceMotion) {
      opacity.setValue(1);
      offset.setValue(0);
      return;
    }
    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: MOTION.component,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(offset, {
        toValue: 0,
        duration: MOTION.component,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [id, offset, opacity, reduceMotion, seenIds]);

  return <Animated.View style={{ opacity, transform: [{ translateY: offset }] }}>{children}</Animated.View>;
}

function messageTime(value: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function InvestorLiveChat({
  conversationId,
  conversationLoading,
  conversationError,
  onRetryConversation,
  messages,
  messagesLoading,
  messagesError,
  onRetryMessages,
  investorId,
  message,
  onMessageChange,
  onSendMessage,
  sending,
  error,
  onClearError,
  sentVisible,
  onBack,
  onSelectMode,
}: {
  conversationId: string;
  conversationLoading: boolean;
  conversationError?: unknown;
  onRetryConversation: () => void;
  messages: Json[];
  messagesLoading: boolean;
  messagesError?: unknown;
  onRetryMessages: () => void;
  investorId: string;
  message: string;
  onMessageChange: (value: string) => void;
  onSendMessage: () => Promise<void>;
  sending: boolean;
  error: string;
  onClearError: () => void;
  sentVisible: boolean;
  onBack: () => void;
  onSelectMode: (mode: SupportMode) => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { isRTL, preferences } = useAppPreferences();
  const inputRef = useRef<React.ElementRef<typeof TextInput>>(null);
  const seenIds = useRef(new Set<string>());
  const [popup, setPopup] = useState<ChatPopup>(null);
  const [language, setLanguage] = useState<TranslationLanguage>('Arabic');
  const [attachmentNotice, setAttachmentNotice] = useState('');
  const topPadding = Platform.OS === 'web'
    ? 67
    : Platform.OS === 'android'
      ? insets.top + 14
      : insets.top;
  const bottomPadding = safeAreaSpacing('bottom', insets.bottom, { minimum: 10 });

  const showAttachmentNotice = () => {
    setAttachmentNotice('File attachments are not available in live chat yet.');
    onClearError();
  };

  const speakMessage = (value: string) => {
    if (!value.trim()) return;
    Speech.stop();
    Speech.speak(value, {
      language: speechLocales[language],
      rate: 0.94,
      onError: () => setAttachmentNotice('Audio playback is not available on this device.'),
    });
  };

  const submitMessage = async () => {
    if (!message.trim() || sending) return;
    setAttachmentNotice('');
    await onSendMessage();
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const selectMode = (nextMode: SupportMode) => {
    motionHaptic('micro');
    setPopup(null);
    onSelectMode(nextMode);
  };

  const isLoading = conversationLoading || (!conversationId && !conversationError);
  const showConversationError = Boolean(conversationError);
  const showConversationUnavailable = !conversationLoading && !conversationError && !conversationId;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <RouteBrandBackdrop />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={0}>
        <View style={{ flex: 1, paddingTop: topPadding }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 13 }}>
            <Pressable
              testID="support-chat-back"
              accessibilityRole="button"
              accessibilityLabel="Back to support"
              onPress={onBack}
              style={({ pressed }) => ({
                width: 52,
                height: 52,
                borderRadius: 17,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.glassBorder,
                opacity: pressed ? 0.76 : 1,
              })}
            >
              <Feather name={isRTL ? 'arrow-right' : 'arrow-left'} size={22} color={colors.foreground} />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ color: colors.foreground, fontSize: 22, lineHeight: 27, fontWeight: '700', letterSpacing: -0.3 }}>
                Buyer support
              </Text>
              <Text numberOfLines={1} style={{ color: colors.mutedForeground, fontSize: 13, lineHeight: 19, marginTop: 2 }}>
                Messages with OG Exports support
              </Text>
            </View>
            <Pressable
              testID="support-chat-menu-button"
              accessibilityRole="button"
              accessibilityLabel="Open support options"
              accessibilityState={{ expanded: popup === 'support' }}
              onPress={() => setPopup(current => current === 'support' ? null : 'support')}
              style={({ pressed }) => ({
                width: 52,
                height: 52,
                borderRadius: 17,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.glassBorder,
                opacity: pressed ? 0.76 : 1,
              })}
            >
              <Feather name="more-vertical" size={21} color={colors.foreground} />
            </Pressable>
          </View>

          <View style={{ minHeight: 43, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 22, paddingBottom: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
              <Feather name="globe" size={16} color={colors.primary} />
              <Text numberOfLines={1} style={{ color: colors.foreground, fontSize: 13, fontWeight: '600' }}>
                Translate replies to
              </Text>
            </View>
            <Pressable
              testID="support-chat-language-button"
              accessibilityRole="button"
              accessibilityLabel={`Translate replies to ${language}`}
              accessibilityState={{ expanded: popup === 'language' }}
              onPress={() => setPopup(current => current === 'language' ? null : 'language')}
              style={({ pressed }) => ({
                minHeight: 39,
                minWidth: 96,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                paddingHorizontal: 13,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: colors.glassBorder,
                backgroundColor: colors.secondary,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: '700' }}>{language}</Text>
              <Feather name="chevron-down" size={15} color={colors.foreground} />
            </Pressable>
          </View>

          {error || attachmentNotice ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss chat notice"
              onPress={() => { onClearError(); setAttachmentNotice(''); }}
              style={{ marginHorizontal: 20, marginBottom: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: colors.lightGreen }}
            >
              <Text style={{ color: colors.foreground, fontSize: 12, lineHeight: 17 }}>{error || attachmentNotice}</Text>
            </Pressable>
          ) : null}

          <FlatList
            testID="support-chat-messages"
            style={{ flex: 1 }}
            data={conversationId ? messages : []}
            inverted={Boolean(conversationId && messages.length > 0)}
            scrollEnabled={Boolean(conversationId && messages.length > 0)}
            keyExtractor={(item, index) => first(item, ['id'], String(index))}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 }}
            ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
            ListEmptyComponent={
              isLoading ? (
                <EmptyState title="Opening your conversation" body="Your messages with OG Exports support are loading." />
              ) : showConversationError ? (
                <ErrorState message="Your support conversation could not be opened." error={conversationError} onRetry={onRetryConversation} />
              ) : showConversationUnavailable ? (
                <EmptyState title="Conversation unavailable" body="Use a support ticket or email instead. The support conversation could not be opened." />
              ) : messagesLoading ? (
                <EmptyState title="Loading messages" body="Your support messages will appear here." />
              ) : messagesError ? (
                <ErrorState message="Messages could not be loaded." error={messagesError} onRetry={onRetryMessages} />
              ) : (
                <EmptyState title="Start a conversation" body="Send a message to investor support. Replies will appear here." />
              )
            }
            renderItem={({ item, index }) => {
                const sender = record(item.sender);
                const senderId = first(item, ['sender_id'], first(sender, ['id'], ''));
                const senderRole = first(sender, ['role', 'type'], first(item, ['sender_type', 'role'], ''));
                const own = (investorId !== '' && senderId === investorId) || /investor|user/i.test(senderRole);
                const messageId = first(item, ['id'], first(item, ['created_at', 'date'], String(index)));
                const { body, original } = supportMessagePresentation(item, language);
                const createdAt = first(item, ['created_at', 'date'], '');
                return (
                  <ChatBubbleReveal key={messageId} id={messageId} seenIds={seenIds}>
                    <View
                      testID={`support-chat-message-${messageId}`}
                      style={{
                        position: 'relative',
                        overflow: 'hidden',
                        width: '88%',
                        alignSelf: own ? 'flex-end' : 'flex-start',
                        padding: 16,
                        borderRadius: 19,
                        borderWidth: 1,
                        borderColor: colors.glassBorder,
                        backgroundColor: colors.cardGlassFill,
                        shadowColor: colors.shadowColor,
                        shadowOffset: { width: 0, height: 4 },
                        shadowOpacity: 0.06,
                        shadowRadius: 9,
                        elevation: 2,
                      }}
                    >
                      <GlassLayers tone="white" />
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
                        <Text style={{ color: colors.foreground, fontSize: 12, fontWeight: '700' }}>
                          {own ? 'You' : 'OG Exports Support'}
                        </Text>
                        <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>
                          {messageTime(createdAt)}
                        </Text>
                      </View>
                      <Text style={{ color: colors.foreground, fontSize: 15, lineHeight: 22 }}>
                        {body}
                      </Text>
                      {original ? (
                        <Text style={{ color: colors.mutedForeground, fontSize: 13, lineHeight: 19, marginTop: 8 }}>
                          <Text>Original</Text>
                          <Text> · {original}</Text>
                        </Text>
                      ) : null}
                      <Pressable
                        testID={`support-chat-listen-${messageId}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Listen to ${own ? 'your' : 'support'} message`}
                        onPress={() => speakMessage(body)}
                        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 7, marginTop: 13, opacity: pressed ? 0.62 : 1 })}
                      >
                        <Feather name="volume-2" size={16} color={colors.primary} />
                        <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>Listen</Text>
                      </Pressable>
                    </View>
                  </ChatBubbleReveal>
                );
            }}
          />

          {sentVisible ? (
            <View accessibilityLiveRegion="polite" testID="chat-message-sent" style={{ paddingHorizontal: 20, paddingBottom: 6 }}>
              <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700', textAlign: 'right' }}>Sent to support</Text>
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 9, paddingHorizontal: 14, paddingTop: 10, paddingBottom: bottomPadding, borderTopWidth: 1, borderTopColor: colors.glassBorder }}>
              <Pressable
                testID="support-chat-attachment"
                accessibilityRole="button"
                accessibilityLabel="File attachments are unavailable in live chat"
                onPress={showAttachmentNotice}
                disabled={!conversationId || Boolean(conversationError)}
                style={({ pressed }) => ({
                  width: 46,
                  height: 46,
                  borderRadius: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.card,
                  borderWidth: 1,
                  borderColor: colors.glassBorder,
                  opacity: !conversationId || conversationError ? 0.55 : pressed ? 0.72 : 1,
                })}
              >
                <Feather name="paperclip" size={21} color={colors.primary} />
              </Pressable>
              <View style={{
                flex: 1,
                minHeight: 48,
                maxHeight: 112,
                flexDirection: 'row',
                alignItems: 'flex-end',
                gap: 8,
                paddingLeft: 15,
                paddingRight: 7,
                paddingVertical: 5,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: colors.glassBorder,
                backgroundColor: colors.secondary,
              }}>
                <TextInput
                  ref={inputRef}
                  testID="support-chat-composer"
                  accessibilityLabel="Write a message to support"
                  value={message}
                  onChangeText={value => { onMessageChange(value); if (value) setAttachmentNotice(''); }}
                  onFocus={onClearError}
                  placeholder={translateUi('Write a message to support', preferences.language)}
                  placeholderTextColor={colors.mutedForeground}
                  multiline
                  maxLength={2000}
                  editable={Boolean(conversationId) && !conversationError}
                  textAlignVertical="center"
                  selectionColor={colors.primary}
                  style={{ flex: 1, minHeight: 36, maxHeight: 98, paddingTop: 9, paddingBottom: 8, color: colors.foreground, fontSize: 15, lineHeight: 21, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr', outlineWidth: 0 }}
                />
                {message.trim() ? (
                  <Pressable
                    testID="support-chat-send"
                    accessibilityRole="button"
                    accessibilityLabel="Send message"
                    disabled={sending || !conversationId}
                    onPress={() => void submitMessage()}
                    style={({ pressed }) => ({
                      width: 38,
                      height: 38,
                      marginBottom: 0,
                      borderRadius: 14,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: colors.primary,
                      opacity: sending || !conversationId ? 0.55 : pressed ? 0.78 : 1,
                    })}
                  >
                    <Feather name="send" size={16} color={colors.primaryForeground} />
                  </Pressable>
                ) : null}
              </View>
          </View>
        </View>

        {popup ? (
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 30, elevation: 20 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close menu"
              onPress={() => setPopup(null)}
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
            />
            <GlassPopupSurface
              testID={popup === 'support' ? 'support-chat-menu' : 'support-chat-language-menu'}
              style={{
                position: 'absolute',
                top: topPadding + (popup === 'support' ? 62 : 103),
                left: 22,
                right: 22,
                padding: 12,
                borderRadius: 25,
                borderWidth: 1,
                borderColor: colors.glassBorder,
                shadowColor: colors.shadowColor,
                shadowOffset: { width: 0, height: 9 },
                shadowOpacity: 0.16,
                shadowRadius: 22,
                elevation: 16,
              }}
            >
              {popup === 'support' ? (
                <>
                  <Text style={{ color: colors.mutedForeground, fontSize: 10, fontWeight: '800', letterSpacing: 1.1, marginHorizontal: 12, marginTop: 7, marginBottom: 11 }}>
                    OG EXPORTS · SUPPORT
                  </Text>
                  {([
                    ['chat', 'Live chat', 'Message our support team', 'message-circle'],
                    ['help', 'Help Center', 'Guides and account help', 'help-circle'],
                    ['tickets', 'Tickets', 'Requests and status updates', 'file-text'],
                  ] as const).map(([value, title, detail, icon]) => (
                    <Pressable
                      key={value}
                      testID={`support-chat-menu-${value}`}
                      accessibilityRole="button"
                      accessibilityState={{ selected: value === 'chat' }}
                      onPress={() => selectMode(value)}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        minHeight: 66,
                        paddingHorizontal: 10,
                        borderRadius: 18,
                        backgroundColor: value === 'chat' ? colors.lightGreen : 'transparent',
                        opacity: pressed ? 0.72 : 1,
                      })}
                    >
                      <View style={{ width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card }}>
                        <Feather name={icon} size={18} color={colors.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: '700' }}>{title}</Text>
                        <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 3 }}>{detail}</Text>
                      </View>
                      {value === 'chat' ? <Feather name="check" size={18} color={colors.primary} /> : null}
                    </Pressable>
                  ))}
                </>
              ) : (
                <>
                  <Text style={{ color: colors.mutedForeground, fontSize: 10, fontWeight: '800', letterSpacing: 1.1, marginHorizontal: 12, marginTop: 7, marginBottom: 8 }}>
                    TRANSLATE REPLIES TO
                  </Text>
                  {supportChatLanguages.map(option => (
                    <Pressable
                      key={option}
                      testID={`support-chat-language-${option.toLowerCase()}`}
                      accessibilityRole="button"
                      accessibilityState={{ selected: option === language }}
                      onPress={() => { motionHaptic('micro'); setLanguage(option); setPopup(null); }}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        minHeight: 49,
                        paddingHorizontal: 13,
                        borderRadius: 15,
                        backgroundColor: option === language ? colors.lightGreen : 'transparent',
                        opacity: pressed ? 0.72 : 1,
                      })}
                    >
                      <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: option === language ? '700' : '500' }}>{option}</Text>
                      {option === language ? <Feather name="check" size={17} color={colors.primary} /> : null}
                    </Pressable>
                  ))}
                </>
              )}
            </GlassPopupSurface>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </View>
  );
}
