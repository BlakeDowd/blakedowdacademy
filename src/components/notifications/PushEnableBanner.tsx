"use client";

import { useAuth } from "@/contexts/AuthContext";
import { PushOptInCard } from "@/components/notifications/PushOptInCard";

/** App-wide one-time alerts popup — only after sign-in. */
export function PushEnableBanner() {
  const { user, loading } = useAuth();
  if (loading || !user?.id) return null;
  return <PushOptInCard />;
}
