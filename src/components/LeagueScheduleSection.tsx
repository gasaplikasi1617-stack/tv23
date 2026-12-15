import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';
import type { LeagueMatch, LeagueScope } from '../types/tv';

type ViewMode = 'semua' | 'skor' | 'jadwal';

const ID_DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const ID_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatUtcToWib(isoDate: string): {
  kickoffKey: string;
  dateLabel: string;
  timeLabel: string;
} {
  const ms = Date.parse(isoDate);
  if (Number.isNaN(ms)) {
    return { kickoffKey: '', dateLabel: '-', timeLabel: '-' };
  }
  const wib = new Date(ms + 7 * 60 * 60 * 1000);
  const year = wib.getUTCFullYear();
  const month = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const dayNum = wib.getUTCDate();
  const day = String(dayNum).padStart(2, '0');
  const hour = String(wib.getUTCHours()).padStart(2, '0');
  const minute = String(wib.getUTCMinutes()).padStart(2, '0');
  return {
    kickoffKey: `${year}-${month}-${day}T${hour}:${minute}`,
    dateLabel: `${ID_DAYS[wib.getUTCDay()]}, ${dayNum} ${ID_MONTHS[wib.getUTCMonth()]}`,
    timeLabel: `${hour}:${minute} WIB`,
  };
}

async function fetchEspnBrowserFallback(): Promise<LeagueMatch[]> {
  const leagues: { slug: string; label: string; country: string; scope: LeagueScope }[] = [
    { slug: 'idn.1', label: 'Liga 1 (Super League)', country: 'Indonesia', scope: 'indonesia' },
    { slug: 'eng.1', label: 'Premier League', country: 'England', scope: 'luar' },
    { slug: 'esp.1', label: 'LaLiga', country: 'Spain', scope: 'luar' },
    { slug: 'ita.1', label: 'Serie A', country: 'Italy', scope: 'luar' },
    { slug: 'ger.1', label: 'Bundesliga', country: 'Germany', scope: 'luar' },
    { slug: 'fra.1', label: 'Ligue 1', country: 'France', scope: 'luar' },
    { slug: 'uefa.champions', label: 'Champions League', country: 'Europe', scope: 'luar' },
  ];

  const responses = await Promise.all(
    leagues.map((lg) =>
      fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lg.slug}/scoreboard`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => ({ lg, data }))
        .catch(() => ({ lg, data: null }))
    )
  );

  const results: LeagueMatch[] = [];
  for (const { lg, data } of responses) {
    const events = Array.isArray(data?.events) ? data.events : [];
    for (const ev of events) {
      const comp = ev?.competitions?.[0];
      const competitors = Array.isArray(comp?.competitors) ? comp.competitors : [];
      const home = competitors.find((c: { homeAway?: string }) => c.homeAway === 'home') || competitors[0];
      const away = competitors.find((c: { homeAway?: string }) => c.homeAway === 'away') || competitors[1];
      if (!home || !away) continue;

      const homeTeam = String(home?.team?.shortDisplayName || home?.team?.displayName || '').trim();
      const awayTeam = String(away?.team?.shortDisplayName || away?.team?.displayName || '').trim();
      if (!homeTeam || !awayTeam) continue;

      const state = String(ev?.status?.type?.state || 'pre');
      const shortDetail = String(ev?.status?.type?.shortDetail || '').trim();
      const status = state === 'in' ? 'live' : state === 'post' ? 'finished' : 'upcoming';
      const { kickoffKey, dateLabel, timeLabel } = formatUtcToWib(String(ev?.date || ''));

      results.push({
        id: String(ev?.id || `${lg.slug}-${homeTeam}-${awayTeam}`),
        scope: lg.scope,
        league: lg.label,
        country: lg.country,
        homeTeam,
        awayTeam,
        homeScore: status !== 'upcoming' && home?.score !== undefined ? String(home.score) : undefined,
        awayScore: status !== 'upcoming' && away?.score !== undefined ? String(away.score) : undefined,
        kickoffKey,
        dateLabel,
        timeLabel,
        status,
        statusText: status === 'live' ? `LIVE ${shortDetail}`.trim() : status === 'finished' ? shortDetail || 'FT' : timeLabel,
      });
    }
  }
  return results;
}

export const LeagueScheduleSection: React.FC = () => {
  const [matches, setMatches] = useState<LeagueMatch[]>([]);
  const [scope, setScope] = useState<LeagueScope>('indonesia');
  const [viewMode, setViewMode] = useState<ViewMode>('semua');
  const [selectedLeague, setSelectedLeague] = useState<string>('Semua');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [hasError, setHasError] = useState<boolean>(false);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  const loadSchedules = async () => {
    setIsLoading(true);
    setHasError(false);
    try {
      let list: LeagueMatch[] = [];
      try {
        const res = await fetch('/api/schedules');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.matches)) {
            list = data.matches;
          }
        }
      } catch {
        // Fallback below if /api/schedules is unavailable on static deployment
      }

      if (list.length === 0) {
        list = await fetchEspnBrowserFallback();
      }

      if (list.length > 0) {
        setMatches(list);
      } else {
        setHasError(true);
      }
    } catch {
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSchedules();
  }, []);

  const scopedMatches = useMemo(() => {
    return matches.filter((m) => m.scope === scope);
  }, [matches, scope]);

  const leagueOptions = useMemo(() => {
    const unique = Array.from(new Set(scopedMatches.map((m) => m.league)));
    return unique.length > 1 ? ['Semua', ...unique] : [];
  }, [scopedMatches]);

  const visibleList = useMemo(() => {
    const byLeague =
      selectedLeague === 'Semua'
        ? scopedMatches
        : scopedMatches.filter((m) => m.league === selectedLeague);

    if (viewMode === 'skor') {
      return byLeague.filter((m) => m.status === 'live' || m.status === 'finished');
    }
    if (viewMode === 'jadwal') {
      return byLeague.filter((m) => m.status === 'upcoming');
    }

    // Mode 'semua': tampilkan live, lalu 2 skor terbaru, lalu jadwal mendatang, lalu sisa hasil
    const live = byLeague.filter((m) => m.status === 'live');
    const finished = byLeague.filter((m) => m.status === 'finished');
    const upcoming = byLeague.filter((m) => m.status === 'upcoming');
    return [...live, ...finished.slice(0, 2), ...upcoming, ...finished.slice(2)];
  }, [scopedMatches, selectedLeague, viewMode]);

  const displayedMatches = isExpanded ? visibleList : visibleList.slice(0, 6);

  const indonesiaCount = useMemo(
    () => matches.filter((m) => m.scope === 'indonesia').length,
    [matches]
  );
  const luarCount = useMemo(
    () => matches.filter((m) => m.scope === 'luar').length,
    [matches]
  );

  const handleChangeScope = (nextScope: LeagueScope) => {
    setScope(nextScope);
    setSelectedLeague('Semua');
    setIsExpanded(false);
  };

  return (
    <section
      id="jadwal-liga"
      aria-labelledby="jadwal-liga-heading"
      className="mt-5 rounded-2xl border border-white/8 bg-[#13151C] p-4"
    >
      {/* Header + Scope Tabs */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-[#EF233C] shrink-0" />
          <h2
            id="jadwal-liga-heading"
            className="font-display text-sm font-semibold text-white sm:text-base"
          >
            Jadwal &amp; Skor Liga
          </h2>
          <span className="text-xs text-slate-400">· WIB</span>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="tablist"
            aria-label="Pilih wilayah liga"
            className="inline-flex flex-1 rounded-xl border border-white/10 bg-[#0A0B0F] p-1 sm:flex-initial"
          >
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'indonesia'}
              onClick={() => handleChangeScope('indonesia')}
              className={`min-h-[36px] flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap sm:flex-initial ${
                scope === 'indonesia'
                  ? 'bg-[#EF233C] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Liga Indonesia{indonesiaCount > 0 ? ` (${indonesiaCount})` : ''}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'luar'}
              onClick={() => handleChangeScope('luar')}
              className={`min-h-[36px] flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap sm:flex-initial ${
                scope === 'luar'
                  ? 'bg-[#EF233C] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Liga Luar{luarCount > 0 ? ` (${luarCount})` : ''}
            </button>
          </div>

          <button
            type="button"
            onClick={loadSchedules}
            disabled={isLoading}
            title="Segarkan jadwal & skor"
            aria-label="Segarkan jadwal dan skor"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/10 bg-[#0A0B0F] text-slate-300 transition-colors hover:border-white/20 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Simple Status Filter + Optional Foreign League Sub-Filter */}
      <div className="channel-scroll mt-3 flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { key: 'semua', label: 'Semua' },
            { key: 'skor', label: 'Skor' },
            { key: 'jadwal', label: 'Jadwal' },
          ] as const
        ).map((tab) => {
          const active = viewMode === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setViewMode(tab.key);
                setIsExpanded(false);
              }}
              className={`min-h-[34px] rounded-xl px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white text-[#0A0B0F]'
                  : 'border border-white/8 bg-[#0A0B0F] text-slate-300 hover:border-white/20 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}

        {leagueOptions.length > 0 && (
          <span aria-hidden="true" className="mx-1 h-4 w-px bg-white/10 shrink-0" />
        )}

        {leagueOptions.slice(1).map((lg) => {
          const active = selectedLeague === lg;
          return (
            <button
              key={lg}
              type="button"
              onClick={() => {
                setSelectedLeague(active ? 'Semua' : lg);
                setIsExpanded(false);
              }}
              className={`min-h-[34px] rounded-xl px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white/20 text-white'
                  : 'border border-white/8 bg-[#0A0B0F] text-slate-400 hover:border-white/20 hover:text-white'
              }`}
            >
              {lg}
            </button>
          );
        })}
      </div>

      {/* Match List */}
      {isLoading && matches.length === 0 ? (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-[68px] animate-pulse rounded-xl border border-white/6 bg-[#0A0B0F]/70"
            />
          ))}
        </div>
      ) : hasError && matches.length === 0 ? (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-[#0A0B0F] px-4 py-3 text-xs text-slate-400">
          <span>Jadwal dan skor belum dapat dimuat saat ini.</span>
          <button
            type="button"
            onClick={loadSchedules}
            className="min-h-[36px] rounded-lg bg-white/10 px-3 py-1.5 font-semibold text-white hover:bg-white/15 whitespace-nowrap shrink-0"
          >
            Coba Lagi
          </button>
        </div>
      ) : displayedMatches.length === 0 ? (
        <div className="mt-3 rounded-xl border border-white/8 bg-[#0A0B0F] px-4 py-4 text-center text-xs text-slate-400">
          Belum ada data pertandingan untuk filter ini.
        </div>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {displayedMatches.map((match) => {
              const showScore =
                (match.status === 'live' || match.status === 'finished') &&
                match.homeScore !== undefined &&
                match.awayScore !== undefined;

              return (
                <div
                  key={match.id}
                  className="flex flex-col justify-between gap-1.5 rounded-xl border border-white/8 bg-[#0A0B0F]/80 px-3.5 py-2.5"
                >
                  {/* Unboxed quiet metadata line */}
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate text-slate-400">
                      {match.league} <span aria-hidden="true">·</span> {match.dateLabel}
                    </span>
                    <span
                      className={`shrink-0 font-mono tabular-nums font-semibold ${
                        match.status === 'live'
                          ? 'text-[#EF233C]'
                          : match.status === 'finished'
                            ? 'text-emerald-400'
                            : 'text-slate-300'
                      }`}
                    >
                      {match.statusText}
                    </span>
                  </div>

                  {/* Matchup & Score */}
                  <div className="flex items-center justify-between gap-2 text-xs sm:text-[13px]">
                    <span className="min-w-0 flex-1 truncate font-semibold text-slate-100">
                      {match.homeTeam}
                    </span>
                    <span
                      className={`shrink-0 font-mono tabular-nums font-bold ${
                        showScore
                          ? match.status === 'live'
                            ? 'text-sm text-[#EF233C]'
                            : 'text-sm text-white'
                          : 'text-[11px] font-medium text-slate-500'
                      }`}
                    >
                      {showScore ? `${match.homeScore} - ${match.awayScore}` : 'vs'}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-right font-semibold text-slate-100">
                      {match.awayTeam}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {visibleList.length > 6 && (
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#0A0B0F] px-3.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-white/20 hover:text-white"
              >
                <span>
                  {isExpanded
                    ? 'Tampilkan lebih ringkas'
                    : `Lihat semua (${visibleList.length} pertandingan)`}
                </span>
                {isExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
};
