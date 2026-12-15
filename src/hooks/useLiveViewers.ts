import { useEffect, useRef, useState } from 'react';

interface ViewerStats {
  totalViewers: number;
  perChannel: Record<string, number>;
}

const SESSION_STORAGE_KEY = 'rt23tv_viewer_session_v1';

function getOrCreateSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (existing) return existing;
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function useLiveViewers(activeChannelId: string) {
  const sessionIdRef = useRef<string>('');
  if (!sessionIdRef.current) {
    sessionIdRef.current = getOrCreateSessionId();
  }

  const [stats, setStats] = useState<ViewerStats>(() => ({
    totalViewers: 1,
    perChannel: activeChannelId ? { [activeChannelId]: 1 } : {},
  }));

  useEffect(() => {
    let cancelled = false;
    const sessionId = sessionIdRef.current;

    const sendHeartbeat = async () => {
      try {
        const res = await fetch('/api/viewers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, channelId: activeChannelId }),
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (typeof data?.totalViewers === 'number' && data?.perChannel && !cancelled) {
          setStats({
            totalViewers: Math.max(1, data.totalViewers),
            perChannel: data.perChannel,
          });
        }
      } catch {
        // Keep last known counts quietly on temporary network drop
      }
    };

    sendHeartbeat();
    const timer = window.setInterval(sendHeartbeat, 18_000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeChannelId]);

  useEffect(() => {
    let source: EventSource | null = null;
    let errorCount = 0;

    if (typeof EventSource !== 'undefined') {
      source = new EventSource('/api/viewers/stream');
      source.onmessage = (event) => {
        errorCount = 0;
        try {
          const data = JSON.parse(event.data);
          if (typeof data?.totalViewers === 'number' && data?.perChannel) {
            setStats({
              totalViewers: Math.max(1, data.totalViewers),
              perChannel: data.perChannel,
            });
          }
        } catch {
          // Ignore malformed SSE frame
        }
      };
      source.onerror = () => {
        errorCount++;
        if (errorCount >= 2 && source) {
          source.close();
          source = null;
        }
      };
    }

    const sessionId = sessionIdRef.current;
    const handleLeave = () => {
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
          const blob = new Blob([JSON.stringify({ sessionId })], { type: 'application/json' });
          navigator.sendBeacon('/api/viewers/leave', blob);
        }
      } catch {
        // Ignore beacon errors
      }
    };

    window.addEventListener('pagehide', handleLeave);
    window.addEventListener('beforeunload', handleLeave);

    return () => {
      source?.close();
      window.removeEventListener('pagehide', handleLeave);
      window.removeEventListener('beforeunload', handleLeave);
    };
  }, []);

  const channelViewers = Math.max(1, stats.perChannel[activeChannelId] ?? 0);
  const totalViewers = Math.max(channelViewers, stats.totalViewers);

  return {
    totalViewers,
    channelViewers,
    perChannel: stats.perChannel,
  };
}
