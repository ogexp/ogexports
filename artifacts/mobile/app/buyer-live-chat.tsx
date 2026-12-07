import React from 'react';
import { router } from 'expo-router';
import { BuyerAuthGate } from '@/components/BuyerAuthGate';
import { useAuth } from '@/context/AuthContext';
import { SupportMessages } from './account/messages';

export default function BuyerLiveChat() {
  const { token } = useAuth();

  if (!token) {
    return <BuyerAuthGate
      title="Live chat"
      body="Sign in to message OG Exports support and follow replies."
      returnTo="/buyer-live-chat"
    />;
  }

  return <SupportMessages
    buyerMode
    initialMode="chat"
    onBack={() => {
      if (router.canGoBack()) router.back();
      else router.replace('/(buyer-tabs)/buyer-messages');
    }}
  />;
}
