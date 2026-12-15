import React, { useCallback, useEffect, useState } from 'react';
import { Bell, X } from 'lucide-react';

interface PrayerEntry {
  name: string;
  time: string;
}

interface PrayerTimesPayload {
  city: string;
  tzLabel: string;
  prayers: PrayerEntry[];
}

function getLocalDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getLocalHHMM(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function playSoftAdhanChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.22;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.7);
    });
  } catch {
    // Ignore autoplay restrictions before user interaction
  }
}

export const AdhanNotifier: React.FC = () => {
  const [schedule, setSchedule] = useState<PrayerTimesPayload | null>(null);
  const [loadedDate, setLoadedDate] = useState<string>('');
  const [activeAdhan, setActiveAdhan] = useState<{
    name: string;
    time: string;
    city: string;
    tzLabel: string;
    isTest?: boolean;
  } | null>(null);

  const triggerTestPopup = useCallback(
    (payload: PrayerTimesPayload | null) => {
      const currentHHMM = getLocalHHMM();
      const nextPrayer =
        payload?.prayers.find((p) => p.time >= currentHHMM) ||
        payload?.prayers[0] || { name: 'Maghrib', time: '18:02' };

      setActiveAdhan({
        name: nextPrayer.name,
        time: nextPrayer.time,
        city: payload?.city || 'Jakarta',
        tzLabel: payload?.tzLabel || 'WIB',
        isTest: true,
      });
      playSoftAdhanChime();
    },
    []
  );

  useEffect(() => {
    let cancelled = false;

    const loadTimes = async () => {
      const dateKey = getLocalDateKey();
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta';
      try {
        let data: PrayerTimesPayload | null = null;
        try {
          const res = await fetch(`/api/prayer-times?tz=${encodeURIComponent(tz)}`);
          if (res.ok) {
            const parsed = (await res.json()) as PrayerTimesPayload;
            if (Array.isArray(parsed?.prayers) && parsed.prayers.length > 0) {
              data = parsed;
            }
          }
        } catch {
          // Fallback to direct Aladhan CORS request below
        }

        if (!data) {
          const cityInfo =
            tz === 'Asia/Makassar'
              ? { city: 'Makassar', tzLabel: 'WITA' }
              : tz === 'Asia/Jayapura'
                ? { city: 'Jayapura', tzLabel: 'WIT' }
                : { city: 'Jakarta', tzLabel: 'WIB' };
          const directRes = await fetch(
            `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(cityInfo.city)}&country=Indonesia&method=20`
          );
          if (directRes.ok) {
            const json = await directRes.json();
            const timings = json?.data?.timings;
            if (timings) {
              const cleanTime = (v: unknown) => String(v || '').slice(0, 5);
              data = {
                city: cityInfo.city,
                tzLabel: cityInfo.tzLabel,
                prayers: [
                  { name: 'Subuh', time: cleanTime(timings.Fajr) },
                  { name: 'Dzuhur', time: cleanTime(timings.Dhuhr) },
                  { name: 'Ashar', time: cleanTime(timings.Asr) },
                  { name: 'Maghrib', time: cleanTime(timings.Maghrib) },
                  { name: 'Isya', time: cleanTime(timings.Isha) },
                ].filter((p) => /^\d{2}:\d{2}$/.test(p.time)),
              };
            }
          }
        }

        if (!cancelled && data && Array.isArray(data.prayers)) {
          setSchedule(data);
          setLoadedDate(dateKey);

          const params = new URLSearchParams(window.location.search);
          if (params.get('testAdzan') === '1') {
            triggerTestPopup(data);
          }
        }
      } catch {
        // Silent background fetch; prayer schedule remains hidden
      }
    };

    loadTimes();
    const dateWatcher = window.setInterval(() => {
      if (getLocalDateKey() !== loadedDate) {
        loadTimes();
      }
    }, 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(dateWatcher);
    };
  }, [loadedDate, triggerTestPopup]);

  useEffect(() => {
    const onTest = () => triggerTestPopup(schedule);
    window.addEventListener('rt23tv:test-adhan', onTest);
    return () => window.removeEventListener('rt23tv:test-adhan', onTest);
  }, [schedule, triggerTestPopup]);

  useEffect(() => {
    if (!schedule || schedule.prayers.length === 0) return;

    const checkAdhanTime = () => {
      const currentHHMM = getLocalHHMM();
      const dateKey = getLocalDateKey();
      const matched = schedule.prayers.find((p) => p.time === currentHHMM);
      if (!matched) return;

      const storageKey = `rt23tv_adhan_seen_${dateKey}_${matched.name}`;
      try {
        if (localStorage.getItem(storageKey)) return;
        localStorage.setItem(storageKey, '1');
      } catch {
        // Proceed even if localStorage is unavailable
      }

      setActiveAdhan({
        name: matched.name,
        time: matched.time,
        city: schedule.city,
        tzLabel: schedule.tzLabel,
      });
      playSoftAdhanChime();
    };

    checkAdhanTime();
    const timer = window.setInterval(checkAdhanTime, 5_000);
    return () => window.clearInterval(timer);
  }, [schedule]);

  useEffect(() => {
    if (!activeAdhan) return;

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveAdhan(null);
    };
    window.addEventListener('keydown', handleKey);

    const autoClose = window.setTimeout(() => {
      setActiveAdhan(null);
    }, 90_000);

    return () => {
      window.removeEventListener('keydown', handleKey);
      window.clearTimeout(autoClose);
    };
  }, [activeAdhan]);

  if (!activeAdhan) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="adhan-popup-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={() => setActiveAdhan(null)}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-white/12 bg-[#13151C] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs text-slate-400">
                Pengingat Adzan · {activeAdhan.city}
              </p>
              <h3
                id="adhan-popup-title"
                className="font-display text-base font-bold text-white"
              >
                Waktunya Adzan {activeAdhan.name}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveAdhan(null)}
            aria-label="Tutup pengingat adzan"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between rounded-xl border border-white/8 bg-[#0A0B0F] px-4 py-3">
          <span className="text-xs text-slate-400">Waktu masuk sholat</span>
          <span className="font-mono text-sm font-bold text-emerald-400 tabular-nums">
            {activeAdhan.time} {activeAdhan.tzLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setActiveAdhan(null)}
          className="mt-4 flex min-h-[40px] w-full items-center justify-center rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-500"
        >
          Tutup
        </button>
      </div>
    </div>
  );
};
