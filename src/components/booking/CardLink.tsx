"use client";

import { useEffect, useRef, useState } from "react";
import { BookButton } from "@/components/booking/BookShell";

type SquareCard = {
  attach: (selector: string) => Promise<void>;
  tokenize: () => Promise<{ status: string; token?: string; errors?: { message?: string }[] }>;
  destroy?: () => Promise<void>;
};

export function CardLink({
  name,
  email,
  phone,
  onLinked,
  onRequired,
}: {
  name: string;
  email: string;
  phone: string;
  onLinked: (linked: boolean) => void;
  onRequired: (required: boolean) => void;
}) {
  const [enabled, setEnabled] = useState(false);
  const [last4, setLast4] = useState("");
  const [replacing, setReplacing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const cardRef = useRef<SquareCard | null>(null);
  const boxId = useRef(`card-${Math.random().toString(36).slice(2)}`);

  useEffect(() => {
    let cancel = false;
    fetch("/api/bookings/card")
      .then((res) => res.json())
      .then((body: { enabled?: boolean }) => {
        if (cancel) return;
        const on = body.enabled === true;
        setEnabled(on);
        onRequired(on);
        if (!on) onLinked(true);
      })
      .catch(() => {
        if (!cancel) {
          setEnabled(false);
          onRequired(false);
          onLinked(true);
        }
      });
    return () => {
      cancel = true;
    };
  }, [onLinked, onRequired]);

  useEffect(() => {
    if (!enabled || !email.includes("@")) {
      setLast4("");
      if (enabled) onLinked(false);
      return;
    }
    let cancel = false;
    fetch(`/api/bookings/card?email=${encodeURIComponent(email)}`)
      .then((res) => res.json())
      .then((body: { linked?: boolean; last4?: string }) => {
        if (cancel) return;
        const linked = body.linked === true;
        setLast4(linked ? body.last4 || "" : "");
        setReplacing(false);
        onLinked(linked);
      })
      .catch(() => {
        if (!cancel) onLinked(false);
      });
    return () => {
      cancel = true;
    };
  }, [enabled, email, onLinked]);

  useEffect(() => {
    if (!enabled || (last4 && !replacing)) return;
    let cancel = false;
    let card: SquareCard | null = null;
    (async () => {
      const setupRes = await fetch("/api/bookings/card");
      const setup = (await setupRes.json()) as { enabled?: boolean; applicationId?: string; locationId?: string; sandbox?: boolean };
      if (!setup.enabled || !setup.applicationId || !setup.locationId || cancel) return;
      await loadSquare(setup.sandbox === true);
      const payments = window.Square?.payments;
      if (!payments || cancel) return;
      const paymentsApi = await payments(setup.applicationId, setup.locationId);
      card = await paymentsApi.card();
      if (cancel) {
        await card.destroy?.();
        return;
      }
      await card.attach(`#${boxId.current}`);
      cardRef.current = card;
      setReady(true);
    })().catch(() => {
      if (!cancel) setError("The card box didn't load.");
    });
    return () => {
      cancel = true;
      setReady(false);
      cardRef.current = null;
      void card?.destroy?.();
    };
  }, [enabled, last4, replacing]);

  async function link() {
    if (!cardRef.current) return;
    if (name.trim().length < 2 || !email.includes("@")) {
      setError("Add your name and email first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const token = await cardRef.current.tokenize();
      if (token.status !== "OK" || !token.token) {
        throw new Error(token.errors?.[0]?.message || "Check the card and try again.");
      }
      const res = await fetch("/api/bookings/card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, sourceId: token.token }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "The card didn't link.");
      setLast4(String(body.last4 || ""));
      setReplacing(false);
      onLinked(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The card didn't link.");
    } finally {
      setBusy(false);
    }
  }

  if (!enabled) {
    return (
      <p className="text-xs leading-relaxed text-[#5d6b64]">
        A card can be linked for the no-show fee once Square is connected. Until then that fee is sent as a payment link. The lesson is still paid at the lesson.
      </p>
    );
  }

  if (last4 && !replacing) {
    return (
      <div className="space-y-1 text-sm">
        <p>Card ending {last4} is linked for the no-show fee. It is not charged today.</p>
        <button type="button" className="text-sm text-[#5d6b64] underline" onClick={() => { setReplacing(true); onLinked(false); }}>
          Use a different card
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-sm">Link a card for the no-show fee. It is not charged today. The lesson is paid at the lesson.</p>
      <div id={boxId.current} className="min-h-12 rounded-xl border border-black/10 bg-white px-3 py-2" />
      {error ? <p className="text-sm text-[#9a3412]">{error}</p> : null}
      <BookButton type="button" disabled={!ready || busy} onClick={() => void link()}>
        {busy ? "Linking…" : "Link this card"}
      </BookButton>
      <p className="text-xs text-[#5d6b64]">Square keeps the card. This website never sees the card number. It can only be charged for the fee you accepted.</p>
    </div>
  );
}

function loadSquare(sandbox: boolean) {
  const src = sandbox ? "https://sandbox.web.squarecdn.com/v1/square.js" : "https://web.squarecdn.com/v1/square.js";
  if (window.Square?.payments) return Promise.resolve();
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
  if (existing) {
    return new Promise<void>((resolve, reject) => {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Square didn't load.")), { once: true });
    });
  }
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Square didn't load."));
    document.head.appendChild(script);
  });
}

declare global {
  interface Window {
    Square?: {
      payments: (applicationId: string, locationId: string) => Promise<{ card: () => Promise<SquareCard> }>;
    };
  }
}
