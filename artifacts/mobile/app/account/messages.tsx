import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, FlatList, Image, Linking, Modal, Platform, Pressable, ScrollView, View, useWindowDimensions, type ViewInstance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from '@/components/LocalizedText';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import { File as ExpoFile } from 'expo-file-system';
import { useGetPublicInvestorAppSettings, getGetPublicInvestorAppSettingsQueryKey, useGetInvestorAdminConversation, useGetInvestorConversationMessages, useSendInvestorConversationMessage, useGetInvestorSupportTickets, useCreateInvestorSupportTicket } from '@workspace/api-client-react';
import { Action, Card, EmptyState, ErrorState, Field, Screen, Section, Status, SuccessFeedback } from '@/components/InvestorUI';
import { ServerPagination } from '@/components/ServerPagination';
import { first, list, messageOf, record, unwrap } from '@/lib/data';
import { serverPageInfo } from '@/lib/server-pagination';
import { useAuth } from '@/context/AuthContext';
import { useColors } from '@/hooks/useColors';
import { MOTION, MotionReveal, motionHaptic, useMotion } from '@/lib/motion';
import { GlassLayers } from '@/components/GlassSurface';
import { uploadInvestorFile } from '@/lib/file-upload';
import { shareInvestorFile } from '@/lib/file-download';
import { validateInvestorUploadFileSize } from '@/lib/upload-rules';
import { SUPPORT_REPLY_LANGUAGES, type SupportReplyLanguage } from '@/lib/support-languages';

type SupportMode = 'help' | 'chat' | 'tickets';
const supportSections: Array<{ value: SupportMode; label: string; description: string; icon: keyof typeof Feather.glyphMap }> = [
  { value: 'chat', label: 'Live chat', description: 'Message our support team', icon: 'message-circle' },
  { value: 'help', label: 'Help Center', description: 'Guides and account help', icon: 'help-circle' },
  { value: 'tickets', label: 'Tickets', description: 'Requests and status updates', icon: 'file-text' },
];
const SUPPORT_REPLY_LANGUAGE_STORAGE_KEY = 'og-investor-support-reply-language';
const DEFAULT_SUPPORT_REPLY_LANGUAGE = SUPPORT_REPLY_LANGUAGES.find(language => language.code === 'en')!;
type ChatAttachmentSource = string | ExpoFile;
type PendingChatAttachment = {
  id: string;
  source: ChatAttachmentSource;
  uri: string;
  name: string;
  mimeType: string;
  size: number;
  uploadedPath?: string;
};

const MAX_CHAT_ATTACHMENTS = 10;
const MAX_CHAT_IMAGE_BYTES = 8 * 1024 * 1024;
const CHAT_ATTACHMENT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const;
const CHAT_ATTACHMENT_MIME_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

function chatAttachmentMimeType(name: string, reportedType: string | null | undefined): string {
  const mimeType = (reportedType || '').toLowerCase().split(';')[0].trim();
  if (CHAT_ATTACHMENT_MIME_TYPES.includes(mimeType as typeof CHAT_ATTACHMENT_MIME_TYPES[number])) return mimeType;
  const extension = name.split('.').pop()?.toLowerCase() ?? '';
  return CHAT_ATTACHMENT_MIME_BY_EXTENSION[extension] ?? mimeType;
}

function chatAttachmentUrl(value: string, apiOrigin: string): string {
  if (!value || !apiOrigin) return '';
  try {
    const configured = new URL(apiOrigin);
    const basePath = `${apiOrigin.replace(/\/+$/, '')}/`;
    const base = new URL(basePath, configured.origin);
    const resolved = /^https?:\/\//i.test(value)
      ? new URL(value)
      : new URL(value.replace(/^\/+/, ''), base);
    return resolved.origin === configured.origin ? resolved.href : '';
  } catch {
    return '';
  }
}

const helpTopics = [
  {
    title: 'Investing',
    description: 'Browse current opportunities and review investment details.',
    icon: 'trending-up',
    href: '/(tabs)/opportunities',
  },
  {
    title: 'Trade Tracking',
    description: 'Open your portfolio to view investments and available shipment tracking.',
    icon: 'truck',
    href: '/(tabs)/portfolio',
  },
  {
    title: 'Wallet',
    description: 'Review wallet activity, deposits, and withdrawal options.',
    icon: 'credit-card',
    href: '/(tabs)/wallet',
  },
  {
    title: 'KYC',
    description: 'Check identity verification and any document requests.',
    icon: 'shield',
    href: '/account/kyc',
  },
  {
    title: 'Withdrawals',
    description: 'Review payout requirements and follow withdrawal status.',
    icon: 'corner-up-right',
    href: '/wallet/withdraw',
  },
  {
    title: 'Account',
    description: 'Manage profile details, security, and account preferences.',
    icon: 'user',
    href: '/account/profile',
  },
] as const;

const ticketStatusSteps = ['Open', 'In Progress', 'Resolved'] as const;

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

function normalizedTicketStatus(value: string) {
  const normalized = value.toLowerCase().replace(/[_-]+/g, ' ').trim();
  if (normalized === 'pending' || normalized === 'answered') return 'In Progress';
  return ticketStatusSteps.find(status => status.toLowerCase() === normalized) ?? '';
}

function chatTimestamp(value: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function chatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function TicketStatusProgress({ status }: { status: string }) {
  const colors = useColors();
  const current = ticketStatusSteps.indexOf(normalizedTicketStatus(status) as typeof ticketStatusSteps[number]);
  if (current < 0) return <Status value={status || '—'} />;

  return (
    <View accessibilityLabel={`Ticket status: ${ticketStatusSteps[current]}`} style={{ flexDirection: 'row', gap: 5, marginTop: 13 }}>
      {ticketStatusSteps.map((step, index) => {
        const reached = index <= current;
        return <View key={step} style={{ flex: 1 }}>
          <View style={{ height: 4, borderRadius: 3, backgroundColor: reached ? colors.primary : colors.border }} />
          <Text style={{ color: reached ? colors.primary : colors.mutedForeground, fontSize: 10, fontWeight: reached ? '700' : '400', marginTop: 5 }}>{step}</Text>
        </View>;
      })}
    </View>
  );
}

export default function Messages() {
  const params = useLocalSearchParams<{ mode?: string; subject?: string; body?: string }>();
  const { token, user, apiOrigin } = useAuth();
  const investorId = first(record(user), ['id'], '');
  const replyLanguageStorageKey = `${SUPPORT_REPLY_LANGUAGE_STORAGE_KEY}:${investorId || 'default'}`;
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [mode, setMode] = useState<SupportMode>('chat');
  const [supportMenuVisible, setSupportMenuVisible] = useState(false);
  const [supportMenuPosition, setSupportMenuPosition] = useState({ top: 0, left: 12, width: 320 });
  const [languagePickerVisible, setLanguagePickerVisible] = useState(false);
  const [replyLanguage, setReplyLanguage] = useState<SupportReplyLanguage>(DEFAULT_SUPPORT_REPLY_LANGUAGE);
  const [replyLanguageSearch, setReplyLanguageSearch] = useState('');
  const [replyLanguageReady, setReplyLanguageReady] = useState(false);
  const [savingReplyLanguage, setSavingReplyLanguage] = useState(false);
  const [replyLanguageError, setReplyLanguageError] = useState('');
  const [message, setMessage] = useState('');
  const [selectedAttachments, setSelectedAttachments] = useState<PendingChatAttachment[]>([]);
  const [pickingAttachments, setPickingAttachments] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const [chatAttachmentError, setChatAttachmentError] = useState('');
  const [subject, setSubject] = useState('');
  const [ticketBody, setTicketBody] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [chatSentVisible, setChatSentVisible] = useState(false);
  const [chatSentCount, setChatSentCount] = useState(0);
  const [ticketFeedbackVisible, setTicketFeedbackVisible] = useState(false);
  const [ticketPage, setTicketPage] = useState(1);
  const animatedChatMessageIds = useRef(new Set<string>());
  const supportMenuAnchor = useRef<ViewInstance>(null);

  useEffect(() => {
    let active = true;
    setReplyLanguageReady(false);
    void AsyncStorage.getItem(replyLanguageStorageKey)
      .then(savedCode => {
        if (!active || !savedCode) return;
        const savedLanguage = SUPPORT_REPLY_LANGUAGES.find(language => language.code === savedCode);
        if (savedLanguage) setReplyLanguage(savedLanguage);
      })
      .catch(() => {
        if (active) setReplyLanguageError('The saved language preference could not be loaded.');
      })
      .finally(() => {
        if (active) setReplyLanguageReady(true);
      });
    return () => {
      active = false;
    };
  }, [replyLanguageStorageKey]);

  useEffect(() => {
    if (params.mode === 'help' || params.mode === 'chat' || params.mode === 'tickets') {
      setMode(params.mode);
      setSupportMenuVisible(false);
      setLanguagePickerVisible(false);
    }
    if (params.mode === 'tickets') {
      if (typeof params.subject === 'string') setSubject(params.subject);
      if (typeof params.body === 'string') setTicketBody(params.body);
    }
  }, [params.mode, params.subject, params.body]);

  const settingsQuery = useGetPublicInvestorAppSettings({
    query: { queryKey: getGetPublicInvestorAppSettingsQueryKey(), staleTime: 300_000 },
  });
  const platformSettings = unwrap(settingsQuery.data);
  const contact = record(record(platformSettings.site).contact);
  const supportEmail = first(platformSettings, ['support_email', 'supportEmail'], first(contact, ['email']));
  const whatsappNumber = first(contact, ['whatsapp', 'whatsapp_phone']).replace(/\D/g, '');

  const conversationQuery = useGetInvestorAdminConversation({
    query: { queryKey: ['investor-admin-conversation'], enabled: !!token && mode === 'chat' },
  });
  const conversationResponse = unwrap(conversationQuery.data);
  const conversation = record(conversationResponse.conversation);
  const conversationId = first(
    conversation,
    ['id', 'conversation_id'],
    first(conversationResponse, ['id', 'conversation_id'], ''),
  );
  const messagesQuery = useGetInvestorConversationMessages(conversationId, {
    query: {
      queryKey: ['investor-conversation-messages', conversationId],
      enabled: Boolean(token && conversationId && mode === 'chat'),
      refetchInterval: mode === 'chat' && conversationId ? 5_000 : false,
      refetchIntervalInBackground: false,
    },
  });
  const send = useSendInvestorConversationMessage();
  const ticketPageSize = 50;
  const ticketsQuery = useGetInvestorSupportTickets({ page: ticketPage, per_page: ticketPageSize }, {
    query: { queryKey: ['investor-support-tickets', ticketPage, ticketPageSize], enabled: !!token && mode === 'tickets' },
  });
  const createTicket = useCreateInvestorSupportTicket();
  const messages = list(messagesQuery.data);
  const tickets = list(ticketsQuery.data);
  const ticketPageInfo = serverPageInfo(ticketsQuery.data);
  const currentSupportSection = supportSections.find(section => section.value === mode) ?? supportSections[0];
  const filteredReplyLanguages = SUPPORT_REPLY_LANGUAGES.filter(language => {
    const query = replyLanguageSearch.trim().toLocaleLowerCase();
    return !query || `${language.name} ${language.code}`.toLocaleLowerCase().includes(query);
  });
  const chatMessages = [...messages].sort((left, right) => {
    const leftTime = Date.parse(first(left, ['created_at', 'date'], ''));
    const rightTime = Date.parse(first(right, ['created_at', 'date'], ''));
    return Number.isFinite(leftTime) && Number.isFinite(rightTime) ? rightTime - leftTime : 0;
  });

  useEffect(() => {
    if (!chatSentVisible) return;
    const timeout = setTimeout(() => setChatSentVisible(false), 2400);
    return () => clearTimeout(timeout);
  }, [chatSentVisible, chatSentCount]);

  function toggleSupportMenu() {
    if (supportMenuVisible) {
      setSupportMenuVisible(false);
      return;
    }
    supportMenuAnchor.current?.measureInWindow((x, y, anchorWidth, anchorHeight) => {
      const menuWidth = Math.max(180, Math.min(320, windowWidth - 24));
      const preferredLeft = x + Math.max(0, anchorWidth - menuWidth);
      const left = Math.max(12, Math.min(preferredLeft, windowWidth - menuWidth - 12));
      const top = Math.max(12, Math.min(y + anchorHeight + 7, windowHeight - 150));
      setSupportMenuPosition({ top, left: Math.max(12, left), width: menuWidth });
      setSupportMenuVisible(true);
    });
  }

  function selectSupportSection(nextMode: SupportMode) {
    motionHaptic('micro');
    setMode(nextMode);
    setSupportMenuVisible(false);
    setError('');
    setNotice('');
  }

  async function saveReplyLanguage(language: SupportReplyLanguage) {
    if (savingReplyLanguage) return;
    setSavingReplyLanguage(true);
    setReplyLanguageError('');
    try {
      await AsyncStorage.setItem(replyLanguageStorageKey, language.code);
      setReplyLanguage(language);
      setReplyLanguageSearch('');
      setLanguagePickerVisible(false);
    } catch {
      setReplyLanguageError('The language preference could not be saved. Please try again.');
    } finally {
      setSavingReplyLanguage(false);
    }
  }

  async function pickChatAttachments() {
    if (pickingAttachments || sendingChat) return;
    setChatAttachmentError('');
    const slots = MAX_CHAT_ATTACHMENTS - selectedAttachments.length;
    if (slots <= 0) {
      setChatAttachmentError(`You can attach up to ${MAX_CHAT_ATTACHMENTS} files to a message.`);
      return;
    }

    setPickingAttachments(true);
    try {
      let picked: Array<{ source: ChatAttachmentSource; uri: string; name: string; mimeType: string; size: number }>;
      if (Platform.OS === 'web') {
        const result = await DocumentPicker.getDocumentAsync({
          type: [...CHAT_ATTACHMENT_MIME_TYPES],
          multiple: true,
          copyToCacheDirectory: true,
        });
        if (result.canceled) return;
        picked = result.assets.map(asset => ({
          source: asset.uri,
          uri: asset.uri,
          name: asset.name,
          mimeType: chatAttachmentMimeType(asset.name, asset.mimeType),
          size: asset.size ?? 0,
        }));
      } else {
        const result = await ExpoFile.pickFileAsync({
          multipleFiles: true,
          mimeTypes: [...CHAT_ATTACHMENT_MIME_TYPES],
        });
        if (result.canceled) return;
        picked = result.result.map(file => ({
          source: file,
          uri: file.uri,
          name: file.name,
          mimeType: chatAttachmentMimeType(file.name, file.type),
          size: file.size,
        }));
      }

      const accepted: PendingChatAttachment[] = [];
      const rejected: string[] = [];
      const remainingSlots = slots;
      for (const item of picked.slice(0, remainingSlots)) {
        if (!CHAT_ATTACHMENT_MIME_TYPES.includes(item.mimeType as typeof CHAT_ATTACHMENT_MIME_TYPES[number])) {
          rejected.push(`${item.name}: unsupported file type`);
          continue;
        }
        try {
          validateInvestorUploadFileSize(item.size);
          if (item.mimeType.startsWith('image/') && item.size > MAX_CHAT_IMAGE_BYTES) {
            throw new Error('Images must be 8 MB or smaller.');
          }
          accepted.push({
            ...item,
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${accepted.length}`,
          });
        } catch (fileError) {
          rejected.push(`${item.name}: ${messageOf(fileError)}`);
        }
      }
      const trimmed = picked.length > remainingSlots;
      setSelectedAttachments(current => [...current, ...accepted]);
      if (rejected.length > 0) {
        setChatAttachmentError(rejected[0]);
      } else if (trimmed) {
        setChatAttachmentError(`Only ${MAX_CHAT_ATTACHMENTS} files can be queued at once.`);
      }
    } catch (err) {
      setChatAttachmentError(messageOf(err));
    } finally {
      setPickingAttachments(false);
    }
  }

  function removeChatAttachment(id: string) {
    setSelectedAttachments(current => current.filter(item => item.id !== id));
    setChatAttachmentError('');
  }

  async function sendMessage() {
    setError('');
    setNotice('');
    setChatAttachmentError('');
    const body = message.trim();
    const attachmentsToSend = [...selectedAttachments];
    if (!conversationId || (!body && attachmentsToSend.length === 0) || sendingChat) return;
    setSendingChat(true);
    try {
      for (const attachment of attachmentsToSend) {
        const path = attachment.uploadedPath || await uploadInvestorFile(
          attachment.source,
          attachment.name,
          attachment.mimeType,
          'messages',
          apiOrigin,
        );
        if (!attachment.uploadedPath) {
          setSelectedAttachments(current => current.map(item => item.id === attachment.id ? { ...item, uploadedPath: path } : item));
        }
        await send.mutateAsync({
          conversation: conversationId,
          data: {
            body: '',
            attachment_path: path,
            attachment_name: attachment.name,
            attachment_mime: attachment.mimeType,
          },
        });
        setSelectedAttachments(current => current.filter(item => item.id !== attachment.id));
      }
      if (body) {
        await send.mutateAsync({ conversation: conversationId, data: { body } });
        setMessage('');
      }
      motionHaptic('success');
      setChatSentCount(count => count + 1);
      setChatSentVisible(true);
      void messagesQuery.refetch();
    } catch (err) { motionHaptic('error'); setError(messageOf(err)); }
    finally { setSendingChat(false); }
  }

  async function openChatAttachment(item: Record<string, unknown>) {
    setChatAttachmentError('');
    try {
      const rawUrl = first(item, ['attachment_url', 'attachment_path']);
      const url = chatAttachmentUrl(rawUrl, apiOrigin);
      if (!url) throw new Error('This file is not available from the OG Exports server.');
      const name = first(item, ['attachment_name'], 'support-attachment');
      const mimeType = first(item, ['attachment_mime'], 'application/octet-stream');
      const extension = name.includes('.') ? name.split('.').pop() ?? 'bin' : 'bin';
      await shareInvestorFile(url, name, apiOrigin, mimeType, extension);
    } catch (err) {
      setChatAttachmentError(messageOf(err));
    }
  }

  async function openTicket() {
    setError('');
    setNotice('');
    if (!subject.trim() || !ticketBody.trim()) {
      setError('Add a subject and describe your issue.');
      return;
    }
    try {
      await createTicket.mutateAsync({ data: { subject: subject.trim(), body: ticketBody.trim() } });
      setSubject('');
      setTicketBody('');
      setNotice('Your support ticket was sent. Its latest status will appear in ticket history.');
      setTicketFeedbackVisible(true);
      setMode('tickets');
      void ticketsQuery.refetch();
    } catch (err) { motionHaptic('error'); setError(messageOf(err)); }
  }

  async function emailSupport() {
    setError('');
    if (!supportEmail) {
      setError('The published support email is not available right now. Create a support ticket instead.');
      return;
    }
    try {
      await Linking.openURL(`mailto:${supportEmail}`);
    } catch {
      setError(`Could not open an email app for ${supportEmail}. Create a support ticket instead.`);
    }
  }

  async function whatsappSupport() {
    setError('');
    if (whatsappNumber.length < 7 || whatsappNumber.length > 15) {
      setError('The published WhatsApp contact is not available right now. Create a support ticket instead.');
      return;
    }
    try {
      await Linking.openURL(`https://wa.me/${whatsappNumber}`);
    } catch {
      setError('Could not open WhatsApp. Create a support ticket instead.');
    }
  }

  const supportMenuButton = (
    <View
      ref={supportMenuAnchor}
      collapsable={false}
      style={{ zIndex: 20, elevation: 8 }}
    >
      <Pressable
        testID="support-section-menu-trigger"
        accessibilityRole="button"
        accessibilityLabel={`Open support sections. Current section: ${currentSupportSection.label}`}
        accessibilityState={{ expanded: supportMenuVisible }}
        onPress={toggleSupportMenu}
        style={({ pressed }) => ({
          width: 52,
          height: 52,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 17,
          borderWidth: 1,
          borderColor: colors.glassBorder,
          backgroundColor: colors.glassFill,
          opacity: pressed ? 0.82 : 1,
        })}
      >
        <Feather name="more-vertical" size={20} color={colors.primary} />
      </Pressable>
    </View>
  );

  return <>
    <Stack.Screen options={{ headerRight: () => supportMenuButton }} />
    <Screen
      title={mode === 'chat' ? '' : mode === 'help' ? 'Help Center' : 'Tickets'}
      subtitle={mode === 'chat' ? undefined : mode === 'help' ? 'Help for your investor account' : 'Track your support requests'}
      showHeader={mode !== 'chat'}
      scrollable={mode !== 'chat'}
    >
    <Modal
      visible={supportMenuVisible}
      transparent
      animationType="fade"
      statusBarTranslucent={Platform.OS === 'android'}
      onRequestClose={() => setSupportMenuVisible(false)}
    >
      <View style={{ flex: 1 }}>
        <Pressable
          testID="support-section-menu-dismiss"
          accessibilityRole="button"
          accessibilityLabel="Close support sections"
          onPress={() => setSupportMenuVisible(false)}
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.glassShadow }}
        />
        <Card
          testID="support-section-menu-popup"
          style={{
            position: 'absolute',
            top: supportMenuPosition.top,
            left: supportMenuPosition.left,
            width: supportMenuPosition.width,
            padding: 6,
            marginBottom: 0,
            elevation: 16,
          }}
        >
          <Text style={{ color: colors.mutedForeground, fontSize: 9, fontWeight: '700', letterSpacing: 1.2, paddingHorizontal: 11, paddingTop: 8, paddingBottom: 8 }}>
            OG EXPORTS · SUPPORT
          </Text>
          {supportSections.map(section => {
            const selected = section.value === mode;
            return (
              <Pressable
                key={section.value}
                testID={`support-section-option-${section.value}`}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => selectSupportSection(section.value)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  minHeight: 58,
                  paddingHorizontal: 10,
                  borderRadius: 13,
                  backgroundColor: selected || pressed ? colors.lightGreen : 'transparent',
                })}
              >
                <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.glassFill, alignItems: 'center', justifyContent: 'center' }}>
                  <Feather name={section.icon} size={17} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: '700' }}>{section.label}</Text>
                  <Text style={{ color: colors.mutedForeground, fontSize: 10, lineHeight: 14, marginTop: 2 }}>{section.description}</Text>
                </View>
                <Feather name={selected ? 'check' : 'chevron-right'} size={17} color={selected ? colors.primary : colors.mutedForeground} />
              </Pressable>
            );
          })}
        </Card>
      </View>
    </Modal>

    {mode === 'chat' ? <>
      <View style={{
        minHeight: 46,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        paddingHorizontal: 12,
        marginBottom: 9,
        borderRadius: 15,
        borderWidth: 1,
        borderColor: colors.glassBorder,
        backgroundColor: colors.glassFill,
      }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Feather name="globe" size={16} color={colors.primary} />
          <Text style={{ color: colors.foreground, fontSize: 11, fontWeight: '600' }}>Reply language preference</Text>
        </View>
        <Pressable
          testID="support-reply-language-trigger"
          accessibilityRole="button"
          accessibilityLabel={`Reply language preference: ${replyLanguage.name}`}
          accessibilityState={{ disabled: !replyLanguageReady, expanded: languagePickerVisible }}
          disabled={!replyLanguageReady}
          onPress={() => {
            setReplyLanguageSearch('');
            setLanguagePickerVisible(true);
          }}
          style={({ pressed }) => ({
            minHeight: 36,
            minWidth: 104,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            paddingHorizontal: 12,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: colors.glassBorder,
            backgroundColor: colors.card,
            opacity: pressed ? 0.78 : 1,
          })}
        >
          {replyLanguageReady
            ? <Text numberOfLines={1} style={{ color: colors.foreground, fontSize: 11, fontWeight: '700' }}>{replyLanguage.name}</Text>
            : <ActivityIndicator size="small" color={colors.primary} />}
          <Feather name="chevron-down" size={14} color={colors.mutedForeground} />
        </Pressable>
      </View>

      <Modal
        visible={languagePickerVisible}
        transparent
        animationType="fade"
        statusBarTranslucent={Platform.OS === 'android'}
        onRequestClose={() => setLanguagePickerVisible(false)}
      >
        <View style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 18,
          paddingTop: Math.max(insets.top, 16),
          paddingBottom: Math.max(insets.bottom, 16),
        }}>
          <Pressable
            testID="support-reply-language-dismiss"
            accessibilityRole="button"
            accessibilityLabel="Close language selection"
            onPress={() => setLanguagePickerVisible(false)}
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.glassShadow }}
          />
          <Card
            testID="support-reply-language-popup"
            style={{
              width: '100%',
              maxWidth: 430,
              height: Math.max(360, Math.min(windowHeight - insets.top - insets.bottom - 32, 740)),
              padding: 0,
              marginBottom: 0,
              borderRadius: 24,
              overflow: 'hidden',
            }}
          >
            <View style={{ paddingHorizontal: 19, paddingTop: 19, paddingBottom: 11 }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.mutedForeground, fontSize: 9, fontWeight: '700', letterSpacing: 1.1 }}>OG EXPORTS · CHAT</Text>
                  <Text style={{ color: colors.foreground, fontSize: 19, fontWeight: '700', marginTop: 5 }}>Chat language</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close language selection"
                  onPress={() => setLanguagePickerVisible(false)}
                  style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.glassFill, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Feather name="x" size={19} color={colors.foreground} />
                </Pressable>
              </View>
              <Text style={{ color: colors.mutedForeground, fontSize: 11, lineHeight: 16, marginTop: 7 }}>
                Choose a preferred language. Chat messages are not translated automatically.
              </Text>
              <View style={{
                height: 44,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 9,
                marginTop: 14,
                paddingHorizontal: 13,
                borderRadius: 13,
                backgroundColor: colors.lightGreen,
                borderWidth: 1,
                borderColor: colors.glassBorder,
              }}>
                <Feather name="search" size={16} color={colors.mutedForeground} />
                <TextInput
                  testID="support-reply-language-search"
                  value={replyLanguageSearch}
                  onChangeText={setReplyLanguageSearch}
                  placeholder="Search languages"
                  placeholderTextColor={colors.mutedForeground}
                  autoCorrect={false}
                  autoCapitalize="none"
                  style={{ flex: 1, height: '100%', color: colors.foreground, fontSize: 13 }}
                  accessibilityLabel="Search languages"
                />
                {replyLanguageSearch ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear language search"
                    onPress={() => setReplyLanguageSearch('')}
                    hitSlop={8}
                  >
                    <Feather name="x-circle" size={16} color={colors.mutedForeground} />
                  </Pressable>
                ) : null}
              </View>
              {replyLanguageError ? (
                <Text style={{ color: colors.destructive, fontSize: 10, lineHeight: 14, marginTop: 7 }}>{replyLanguageError}</Text>
              ) : null}
            </View>
            <FlatList
              testID="support-reply-language-list"
              data={filteredReplyLanguages}
              keyExtractor={item => item.code}
              style={{ flex: 1 }}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingHorizontal: 19, paddingBottom: 12 }}
              renderItem={({ item }) => {
                const selected = item.code === replyLanguage.code;
                return (
                  <Pressable
                    testID={`support-reply-language-option-${item.code}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected, disabled: savingReplyLanguage }}
                    disabled={savingReplyLanguage}
                    onPress={() => void saveReplyLanguage(item)}
                    style={({ pressed }) => ({
                      minHeight: 49,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      borderBottomWidth: 1,
                      borderBottomColor: colors.glassBorder,
                      opacity: pressed || savingReplyLanguage ? 0.65 : 1,
                    })}
                  >
                    <Text style={{ flex: 1, color: selected ? colors.primary : colors.foreground, fontSize: 13, fontWeight: selected ? '700' : '500' }}>{item.name}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                      <Text style={{ color: colors.mutedForeground, fontSize: 10, fontWeight: '700' }}>{item.code.toUpperCase()}</Text>
                      {selected ? <Feather name="check" size={15} color={colors.primary} /> : null}
                    </View>
                  </Pressable>
                );
              }}
              ListEmptyComponent={
                <Text style={{ color: colors.mutedForeground, textAlign: 'center', fontSize: 12, paddingVertical: 28 }}>
                  No languages match your search.
                </Text>
              }
            />
            {savingReplyLanguage ? (
              <View style={{ position: 'absolute', right: 20, bottom: 18, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={{ color: colors.mutedForeground, fontSize: 10 }}>Saving preference…</Text>
              </View>
            ) : null}
          </Card>
        </View>
      </Modal>
    </> : null}

    {error ? <ErrorState message={error} /> : null}
    {notice ? <Card><Text style={{ color: colors.primary, lineHeight: 20 }}>{notice}</Text></Card> : null}

    {mode === 'help' ? <>
      <Card>
        <Text style={{ color: colors.foreground, fontWeight: '700', fontSize: 15 }}>How can we help?</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 18, marginTop: 5 }}>
          Choose a topic to open the related area in your investor account.
        </Text>
      </Card>
      {helpTopics.map(topic => (
        <Pressable
          key={topic.title}
          testID={`support-topic-${topic.title.toLowerCase().replace(/\s+/g, '-')}`}
          accessibilityRole="button"
          onPress={() => router.push(topic.href as never)}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            padding: 15,
            marginBottom: 9,
            borderRadius: 18,
            backgroundColor: colors.glassFill,
            borderWidth: 1,
            borderColor: colors.glassBorder,
            overflow: 'hidden',
            opacity: pressed ? 0.78 : 1,
          })}
        >
          <GlassLayers />
          <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: colors.lightGreen, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name={topic.icon} size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.foreground, fontWeight: '700' }}>{topic.title}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: 11, lineHeight: 16, marginTop: 3 }}>{topic.description}</Text>
          </View>
          <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
        </Pressable>
      ))}
      <Section title="Email support" />
      <Card>
        <Text style={{ color: colors.foreground, fontWeight: '700' }}>Prefer email?</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 18, marginTop: 5, marginBottom: 12 }}>
          {settingsQuery.isLoading
            ? 'Loading the published support contact…'
            : settingsQuery.isError
              ? 'The published support contact could not be loaded.'
              : supportEmail || 'No support email is published right now.'}
        </Text>
        <Action title="Email support" icon="mail" disabled={!supportEmail || settingsQuery.isLoading} onPress={() => void emailSupport()} />
      </Card>
      <Section title="WhatsApp support" />
      <Card testID="support-whatsapp-card">
        <Text style={{ color: colors.foreground, fontWeight: '700' }}>Chat with OG Exports Support</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 18, marginTop: 5, marginBottom: 12 }}>
          {settingsQuery.isLoading
            ? 'Loading the published support contact…'
            : settingsQuery.isError
              ? 'The published support contact could not be loaded.'
              : whatsappNumber
                ? `+${whatsappNumber}`
                : 'No WhatsApp contact is published right now.'}
        </Text>
        <Action
          title="Open WhatsApp"
          icon="message-circle"
          testID="support-whatsapp-button"
          disabled={settingsQuery.isLoading || settingsQuery.isError || !whatsappNumber}
          onPress={() => void whatsappSupport()}
        />
      </Card>
    </> : null}

    {mode === 'chat' ? <>
      <KeyboardAvoidingView style={{ flex: 1, minHeight: 0 }} behavior="padding" keyboardVerticalOffset={0}>
        {conversationQuery.isLoading ? <Card><Text style={{ color: colors.mutedForeground }}>Opening your support conversation…</Text></Card> : null}
        {conversationQuery.isError ? <ErrorState message="Your support conversation could not be opened." error={conversationQuery.error} onRetry={() => void conversationQuery.refetch()} /> : null}
        {!conversationQuery.isLoading && !conversationQuery.isError && !conversationId ? <EmptyState title="Conversation unavailable" body="Use a support ticket or email instead. The support conversation could not be opened." /> : null}
        {messagesQuery.isError ? <ErrorState message="Messages could not be loaded." error={messagesQuery.error} onRetry={() => void messagesQuery.refetch()} /> : null}
        {conversationId ? <View style={{ flex: 1, minHeight: 0, overflow: 'hidden', borderRadius: 18, backgroundColor: colors.lightGreen }}>
          <FlatList
            testID="support-chat-messages"
            data={chatMessages}
            inverted={chatMessages.length > 0}
            keyExtractor={(item, index) => first(item, ['id'], String(index))}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ flexGrow: 1, gap: 8, paddingHorizontal: 10, paddingVertical: 10 }}
            ListEmptyComponent={
              messagesQuery.isLoading
                ? <Card><Text style={{ color: colors.mutedForeground }}>Loading messages…</Text></Card>
                : messagesQuery.isError
                  ? undefined
                  : <EmptyState title="Start a conversation" body="Send a message to investor support. Replies will appear here." />
            }
            renderItem={({ item, index }) => {
              const sender = record(item.sender);
              const senderId = first(item, ['sender_id'], first(sender, ['id'], ''));
              const senderRole = first(sender, ['role', 'type'], first(item, ['sender_type', 'role'], ''));
              const own = (investorId !== '' && senderId === investorId) || /investor|user/i.test(senderRole);
              const messageId = first(item, ['id'], first(item, ['created_at', 'date'], String(index)));
              const createdAt = first(item, ['created_at', 'date'], '');
              const body = first(item, ['message', 'body', 'content'], '');
              const attachmentPath = first(item, ['attachment_url', 'attachment_path']);
              const attachmentName = first(item, ['attachment_name'], 'Support attachment');
              const attachmentMime = first(item, ['attachment_mime']);
              const attachmentUrl = chatAttachmentUrl(attachmentPath, apiOrigin);
              const isImage = attachmentMime.toLowerCase().startsWith('image/');
              return <ChatBubbleReveal key={messageId} id={messageId} seenIds={animatedChatMessageIds}>
                <Card style={{
                  backgroundColor: own ? colors.secondary : colors.card,
                  alignSelf: own ? 'flex-end' : 'flex-start',
                  width: '88%',
                  borderRadius: own ? 18 : 18,
                  paddingHorizontal: 13,
                  paddingVertical: 10,
                }}>
                  <Text style={{ color: own ? colors.mutedForeground : colors.primary, fontSize: 10, fontWeight: '700', marginBottom: 5 }}>
                    {own ? 'You' : 'OG Exports Support'}
                  </Text>
                  {body ? <Text style={{ color: colors.foreground, fontSize: 13, lineHeight: 19 }}>{body}</Text> : null}
                  {attachmentPath ? <Pressable
                    testID={`support-chat-attachment-${messageId}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Open attachment: ${attachmentName}`}
                    onPress={() => void openChatAttachment(item)}
                    style={{ marginTop: body ? 9 : 2, overflow: 'hidden', borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background }}
                  >
                    {isImage && attachmentUrl
                      ? <Image source={{ uri: attachmentUrl }} accessibilityLabel={attachmentName} resizeMode="cover" style={{ width: '100%', height: 142 }} />
                      : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11 }}>
                        <Feather name="file-text" size={20} color={colors.primary} />
                        <View style={{ flex: 1 }}>
                          <Text numberOfLines={1} style={{ color: colors.foreground, fontSize: 11, fontWeight: '700' }}>{attachmentName}</Text>
                          <Text style={{ color: colors.mutedForeground, fontSize: 9, marginTop: 2 }}>{attachmentMime || 'File attachment'}</Text>
                        </View>
                        <Feather name="download" size={15} color={colors.primary} />
                      </View>}
                  </Pressable> : null}
                  <Text style={{ color: colors.mutedForeground, fontSize: 9, marginTop: 7, textAlign: 'right' }}>{chatTimestamp(createdAt)}</Text>
                </Card>
              </ChatBubbleReveal>;
            }}
          />
        </View> : null}
        {conversationId ? <View style={{ paddingTop: 9, paddingBottom: insets.bottom + 6 }}>
          {chatSentVisible ? <MotionReveal key={chatSentCount}>
            <View accessibilityLiveRegion="polite" testID="chat-message-sent" style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 6, marginBottom: 7, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: colors.lightGreen }}>
              <Feather name="check" size={13} color={colors.primary} />
              <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '700' }}>Sent to support</Text>
            </View>
          </MotionReveal> : null}
          {selectedAttachments.length > 0 ? <View testID="support-chat-selected-files" style={{ marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2, paddingBottom: 6 }}>
              <Text style={{ color: colors.foreground, fontSize: 10, fontWeight: '700' }}>Selected files</Text>
              <Text style={{ color: colors.mutedForeground, fontSize: 9 }}>{selectedAttachments.length}/{MAX_CHAT_ATTACHMENTS}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
              {selectedAttachments.map(item => <View key={item.id} style={{ width: 148, height: 112, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.card }}>
                {item.mimeType.startsWith('image/')
                  ? <Image source={{ uri: item.uri }} accessibilityLabel={item.name} resizeMode="cover" style={{ width: '100%', height: 64 }} />
                  : <View style={{ height: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.secondary }}>
                    <Feather name="file-text" size={24} color={colors.primary} />
                  </View>}
                <View style={{ paddingHorizontal: 9, paddingVertical: 5, paddingRight: 31 }}>
                  <Text numberOfLines={1} style={{ color: colors.foreground, fontSize: 9, fontWeight: '700' }}>{item.name}</Text>
                  <Text style={{ color: colors.mutedForeground, fontSize: 8, marginTop: 2 }}>{chatFileSize(item.size)}</Text>
                </View>
                <Pressable
                  testID={`support-chat-remove-attachment-${item.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${item.name}`}
                  disabled={sendingChat}
                  onPress={() => removeChatAttachment(item.id)}
                  style={{ position: 'absolute', right: 5, bottom: 6, width: 24, height: 24, alignItems: 'center', justifyContent: 'center', opacity: sendingChat ? 0.45 : 1 }}
                >
                  <Feather name="x" size={15} color={colors.mutedForeground} />
                </Pressable>
              </View>)}
            </ScrollView>
          </View> : null}
          {chatAttachmentError ? <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 10, lineHeight: 15, marginBottom: 6 }}>{chatAttachmentError}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 7, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
            <Pressable
              testID="support-chat-attach"
              accessibilityRole="button"
              accessibilityLabel="Attach image or document"
              accessibilityState={{ disabled: pickingAttachments || sendingChat }}
              disabled={pickingAttachments || sendingChat}
              onPress={() => void pickChatAttachments()}
              style={{ width: 35, height: 38, alignItems: 'center', justifyContent: 'center', opacity: pickingAttachments || sendingChat ? 0.5 : 1 }}
            >
              {pickingAttachments ? <ActivityIndicator size="small" color={colors.primary} /> : <Feather name="paperclip" size={18} color={colors.primary} />}
            </Pressable>
            <TextInput
              testID="support-chat-message-input"
              accessibilityLabel="Write a message to support"
              value={message}
              onChangeText={setMessage}
              placeholder="Write a message to support…"
              placeholderTextColor={colors.mutedForeground}
              maxLength={5000}
              multiline
              editable={!sendingChat}
              style={{ flex: 1, minHeight: 38, maxHeight: 88, paddingHorizontal: 10, paddingVertical: 9, borderRadius: 12, backgroundColor: colors.background, color: colors.foreground, fontSize: 12, lineHeight: 17, outlineWidth: 0 }}
            />
            <Pressable
              testID="support-chat-send"
              accessibilityRole="button"
              accessibilityLabel="Send message"
              accessibilityState={{ disabled: (!message.trim() && selectedAttachments.length === 0) || pickingAttachments || sendingChat, busy: sendingChat }}
              disabled={(!message.trim() && selectedAttachments.length === 0) || pickingAttachments || sendingChat}
              onPress={() => void sendMessage()}
              style={({ pressed }) => ({ minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 10, borderRadius: 12, backgroundColor: colors.primary, opacity: sendingChat ? 0.65 : pressed ? 0.88 : 1 })}
            >
              {sendingChat ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : <Feather name="send" size={13} color={colors.primaryForeground} />}
              <Text style={{ color: colors.primaryForeground, fontSize: 10, fontWeight: '700' }}>Send</Text>
            </Pressable>
          </View>
        </View> : null}
      </KeyboardAvoidingView>
    </> : null}

    {mode === 'tickets' ? <>
      <Section title="Create a support ticket" />
      <Card>
        <Field label="Subject" value={subject} onChangeText={setSubject} placeholder="What do you need help with?" />
        <Field label="Details" value={ticketBody} onChangeText={setTicketBody} placeholder="Describe the issue" multiline />
        <Action title="Submit support ticket" icon="help-circle" loading={createTicket.isPending} disabled={!subject.trim() || !ticketBody.trim()} onPress={() => void openTicket()} />
      </Card>
      <Section title="Ticket history" />
      {ticketsQuery.isLoading ? <Card><Text style={{ color: colors.mutedForeground }}>Loading ticket history…</Text></Card> : null}
      {ticketsQuery.isError ? <ErrorState message="Support tickets could not be loaded." error={ticketsQuery.error} onRetry={() => void ticketsQuery.refetch()} /> : null}
      {tickets.length === 0 && !ticketsQuery.isLoading && !ticketsQuery.isError ? <EmptyState title="No tickets yet" body="Tickets you create will appear here with their latest status." /> : null}
      {tickets.map((item, index) => {
        const status = first(item, ['status'], '');
        return <MotionReveal key={first(item, ['id'], String(index))} delay={Math.min(index * MOTION.revealStagger, MOTION.staggerCap)}>
        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
            <Text style={{ color: colors.foreground, fontWeight: '700', flex: 1 }}>{first(item, ['subject', 'title'], 'Support ticket')}</Text>
            <Status value={normalizedTicketStatus(status) || status || '—'} />
          </View>
          <Text style={{ color: colors.mutedForeground, fontSize: 11, marginTop: 6 }}>
            {first(item, ['created_at', 'date'], '—')}
          </Text>
          {normalizedTicketStatus(status)
            ? <TicketStatusProgress status={status} />
            : null}
        </Card>
        </MotionReveal>;
      })}
      <ServerPagination
        pageInfo={ticketPageInfo}
        loading={ticketsQuery.isFetching}
        onPageChange={setTicketPage}
        label="tickets"
        testID="support-tickets-pagination"
      />
    </> : null}

    <SuccessFeedback
      visible={ticketFeedbackVisible}
      title="Support ticket submitted"
      body="Your ticket was received. Its latest status will appear in ticket history."
      onDismiss={() => setTicketFeedbackVisible(false)}
      testID="support-ticket-success-feedback"
    />
    </Screen>
  </>;
}
