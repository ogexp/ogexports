import React, { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { LocalizedText as Text } from '@/components/LocalizedText';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useGetPublicInvestorAppSettings, getGetPublicInvestorAppSettingsQueryKey, useGetInvestorAdminConversation, useGetInvestorConversationMessages, useSendInvestorConversationMessage, useGetInvestorSupportTickets, useCreateInvestorSupportTicket } from '@workspace/api-client-react';
import { Action, Card, EmptyState, ErrorState, Field, Screen, Section, Status, SuccessFeedback } from '@/components/InvestorUI';
import { first, list, messageOf, record, unwrap } from '@/lib/data';
import { useAuth } from '@/context/AuthContext';
import { useColors } from '@/hooks/useColors';
import { InvestorLiveChat } from '@/components/InvestorLiveChat';
import { MOTION, MotionReveal, motionHaptic } from '@/lib/motion';
import { GlassLayers } from '@/components/GlassSurface';

type SupportMode = 'help' | 'chat' | 'tickets';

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

function normalizedTicketStatus(value: string) {
  const normalized = value.toLowerCase().replace(/[_-]+/g, ' ').trim();
  if (normalized === 'pending' || normalized === 'answered') return 'In Progress';
  return ticketStatusSteps.find(status => status.toLowerCase() === normalized) ?? '';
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
  const { token, user } = useAuth();
  const investorId = first(record(user), ['id'], '');
  const colors = useColors();
  const initialMode: SupportMode = params.mode === 'tickets' ? 'tickets' : params.mode === 'help' ? 'help' : 'chat';
  const [mode, setMode] = useState<SupportMode>(initialMode);
  const [message, setMessage] = useState('');
  const [subject, setSubject] = useState('');
  const [ticketBody, setTicketBody] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [chatSentVisible, setChatSentVisible] = useState(false);
  const [chatSentCount, setChatSentCount] = useState(0);
  const [ticketFeedbackVisible, setTicketFeedbackVisible] = useState(false);

  useEffect(() => {
    if (params.mode !== 'tickets') return;
    setMode('tickets');
    if (typeof params.subject === 'string') setSubject(params.subject);
    if (typeof params.body === 'string') setTicketBody(params.body);
  }, [params.mode, params.subject, params.body]);

  const settingsQuery = useGetPublicInvestorAppSettings({
    query: { queryKey: getGetPublicInvestorAppSettingsQueryKey(), staleTime: 300_000 },
  });
  const platformSettings = unwrap(settingsQuery.data);
  const supportEmail = first(platformSettings, ['support_email', 'supportEmail'], 'support@ogexports.co');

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
  const ticketsQuery = useGetInvestorSupportTickets(
    { page: 1, per_page: 20 },
    { query: { queryKey: ['investor-support-tickets', 1, 20], enabled: !!token && mode === 'tickets' } },
  );
  const createTicket = useCreateInvestorSupportTicket();
  const messages = list(messagesQuery.data);
  const tickets = list(ticketsQuery.data);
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

  async function sendMessage() {
    setError('');
    setNotice('');
    if (!conversationId || !message.trim()) return;
    try {
      await send.mutateAsync({ conversation: conversationId, data: { body: message.trim() } });
      motionHaptic('success');
      setMessage('');
      setChatSentCount(count => count + 1);
      setChatSentVisible(true);
      void messagesQuery.refetch();
    } catch (err) { motionHaptic('error'); setError(messageOf(err)); }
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
    try {
      await Linking.openURL(`mailto:${supportEmail}`);
    } catch {
      setError(`Could not open an email app. Contact support at ${supportEmail}, or create a ticket.`);
    }
  }

  async function whatsappSupport() {
    setError('');
    try {
      await Linking.openURL('https://wa.me/923032569000');
    } catch {
      setError('Could not open WhatsApp. Contact support at +92 303 2569000, or create a ticket.');
    }
  }

  if (mode === 'chat') {
    return <>
      <Stack.Screen options={{ headerShown: false }} />
      <InvestorLiveChat
        conversationId={conversationId}
        conversationLoading={conversationQuery.isLoading}
        conversationError={conversationQuery.isError ? conversationQuery.error : undefined}
        onRetryConversation={() => void conversationQuery.refetch()}
        messages={chatMessages}
        messagesLoading={messagesQuery.isLoading}
        messagesError={messagesQuery.isError ? messagesQuery.error : undefined}
        onRetryMessages={() => void messagesQuery.refetch()}
        investorId={investorId}
        message={message}
        onMessageChange={setMessage}
        onSendMessage={sendMessage}
        sending={send.isPending}
        error={error}
        onClearError={() => setError('')}
        sentVisible={chatSentVisible}
        onBack={() => router.back()}
        onSelectMode={nextMode => { setMode(nextMode); setError(''); setNotice(''); }}
      />
    </>;
  }

  return <>
    <Stack.Screen options={{ headerShown: true }} />
    <Screen title="Support" subtitle="Help Center, live chat, and support tickets">
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 7, marginBottom: 14 }}>
      {([
        ['help', 'Help Center'],
        ['chat', 'Live chat'],
        ['tickets', 'Tickets'],
      ] as const).map(([value, label]) => (
        <Pressable
          key={value}
          testID={`support-tab-${value}`}
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === value }}
          onPress={() => { motionHaptic('micro'); setMode(value); setError(''); setNotice(''); }}
          style={{ flex: 1, alignItems: 'center', borderRadius: 18, paddingHorizontal: 8, paddingVertical: 10, backgroundColor: mode === value ? colors.primary : colors.secondary }}
        >
          <Text style={{ color: mode === value ? colors.primaryForeground : colors.foreground, fontWeight: '700', fontSize: 11 }}>{label}</Text>
        </Pressable>
      ))}
    </View>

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
          {supportEmail}
          {settingsQuery.isError ? ' · Showing the published default support address.' : ''}
        </Text>
        <Action title="Email support" icon="mail" onPress={() => void emailSupport()} />
      </Card>
      <Section title="WhatsApp support" />
      <Card testID="support-whatsapp-card">
        <Text style={{ color: colors.foreground, fontWeight: '700' }}>Chat with OG Exports Support</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 18, marginTop: 5, marginBottom: 12 }}>
          +92 303 2569000
        </Text>
        <Action
          title="Open WhatsApp"
          icon="message-circle"
          testID="support-whatsapp-button"
          onPress={() => void whatsappSupport()}
        />
      </Card>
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
