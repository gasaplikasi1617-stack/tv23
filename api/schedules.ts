import type { IncomingMessage, ServerResponse } from 'http';

interface LeagueScheduleItem {
  id: string;
  scope: 'indonesia' | 'luar';
  league: string;
  country: string;
  homeTeam: string;
  awayTeam: string;
  homeScore?: string;
  awayScore?: string;
  kickoffKey: string;
  dateLabel: string;
  timeLabel: string;
  status: 'live' | 'upcoming' | 'finished';
  statusText: string;
}

const ID_DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const ID_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatEsdWib(esdValue: unknown): {
  kickoffKey: string;
  dateLabel: string;
  timeLabel: string;
} {
  const s = String(esdValue || '').padEnd(14, '0');
  const year = Number(s.slice(0, 4)) || 2026;
  const month = Number(s.slice(4, 6)) || 1;
  const day = Number(s.slice(6, 8)) || 1;
  const hour = s.slice(8, 10) || '00';
  const minute = s.slice(10, 12) || '00';

  const dt = new Date(Date.UTC(year, month - 1, day));
  const dayName = ID_DAYS[dt.getUTCDay()];
  const monthName = ID_MONTHS[dt.getUTCMonth()];

  return {
    kickoffKey: `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${hour}:${minute}`,
    dateLabel: `${dayName}, ${day} ${monthName}`,
    timeLabel: `${hour}:${minute} WIB`,
  };
}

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
  const dayName = ID_DAYS[wib.getUTCDay()];
  const monthName = ID_MONTHS[wib.getUTCMonth()];

  return {
    kickoffKey: `${year}-${month}-${day}T${hour}:${minute}`,
    dateLabel: `${dayName}, ${dayNum} ${monthName}`,
    timeLabel: `${hour}:${minute} WIB`,
  };
}

function classifyForeignStage(cnm: string, scd: string, snm: string): string | null {
  if (cnm === 'England' && scd === 'premier-league') return 'Premier League';
  if (cnm === 'Spain' && scd === 'laliga') return 'LaLiga';
  if (cnm === 'Italy' && scd === 'serie-a') return 'Serie A';
  if (cnm === 'Germany' && scd === 'bundesliga') return 'Bundesliga';
  if (cnm === 'France' && scd === 'ligue-1') return 'Ligue 1';
  if (cnm === 'Champions League') return 'Champions League';
  if (cnm === 'Europa League') return 'Europa League';
  if (cnm === 'Saudi Arabia' && scd === 'saudi-pro-league') return 'Saudi Pro League';
  if (cnm === 'Europe' && /champions/i.test(snm)) return 'Champions League';
  return null;
}

async function fetchFromLiveScore(): Promise<LeagueScheduleItem[]> {
  const nowUtc = Date.now();
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const dateStrings: string[] = [];

  for (let i = -1; i < 7; i++) {
    const d = new Date(nowUtc + wibOffsetMs + i * 24 * 60 * 60 * 1000);
    dateStrings.push(d.toISOString().slice(0, 10).replace(/-/g, ''));
  }

  const responses = await Promise.all(
    dateStrings.map((ymd) =>
      fetch(`https://prod-public-api.livescore.com/v1/api/app/date/soccer/${ymd}/7?locale=en`, {
        signal: AbortSignal.timeout(7000),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'application/json',
        },
      })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null)
    )
  );

  const seenIds = new Set<string>();
  const results: LeagueScheduleItem[] = [];

  for (const payload of responses) {
    const stages = Array.isArray(payload?.Stages) ? payload.Stages : [];
    for (const stage of stages) {
      const cnm = String(stage?.Cnm || '');
      const snm = String(stage?.Snm || '');
      const scd = String(stage?.Scd || '');

      let scope: 'indonesia' | 'luar' | null = null;
      let leagueLabel = snm;

      if (cnm === 'Indonesia') {
        scope = 'indonesia';
        leagueLabel = snm === 'Super League' ? 'Liga 1 (Super League)' : `Indonesia · ${snm}`;
      } else {
        const foreignLeague = classifyForeignStage(cnm, scd, snm);
        if (foreignLeague) {
          scope = 'luar';
          leagueLabel = foreignLeague;
        }
      }

      if (!scope) continue;

      const events = Array.isArray(stage?.Events) ? stage.Events : [];
      for (const ev of events) {
        const eid = String(ev?.Eid || '');
        if (!eid || seenIds.has(eid)) continue;

        const homeTeam = String(ev?.T1?.[0]?.Nm || '').trim();
        const awayTeam = String(ev?.T2?.[0]?.Nm || '').trim();
        if (!homeTeam || !awayTeam) continue;

        seenIds.add(eid);

        const epr = Number(ev?.Epr ?? 0);
        const eps = String(ev?.Eps || '').trim();
        const { kickoffKey, dateLabel, timeLabel } = formatEsdWib(ev?.Esd);

        let status: 'live' | 'upcoming' | 'finished' = 'upcoming';
        if (epr === 1) {
          status = 'live';
        } else if (epr === 2 || eps === 'FT' || eps === 'AET' || eps === 'AP') {
          status = 'finished';
        }

        const statusText =
          status === 'live'
            ? eps && eps !== 'NS'
              ? `LIVE ${eps}`
              : 'LIVE'
            : status === 'finished'
              ? eps || 'FT'
              : timeLabel;

        results.push({
          id: eid,
          scope,
          league: leagueLabel,
          country: cnm,
          homeTeam,
          awayTeam,
          homeScore: ev?.Tr1 !== undefined ? String(ev.Tr1) : undefined,
          awayScore: ev?.Tr2 !== undefined ? String(ev.Tr2) : undefined,
          kickoffKey,
          dateLabel,
          timeLabel,
          status,
          statusText,
        });
      }
    }
  }

  return results;
}

async function fetchFromEspnFallback(): Promise<LeagueScheduleItem[]> {
  const leagues: { slug: string; label: string; country: string; scope: 'indonesia' | 'luar' }[] = [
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
      fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lg.slug}/scoreboard`, {
        signal: AbortSignal.timeout(7000),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => ({ lg, data }))
        .catch(() => ({ lg, data: null }))
    )
  );

  const results: LeagueScheduleItem[] = [];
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
      const status: 'live' | 'upcoming' | 'finished' =
        state === 'in' ? 'live' : state === 'post' ? 'finished' : 'upcoming';

      const { kickoffKey, dateLabel, timeLabel } = formatUtcToWib(String(ev?.date || ''));
      const statusText =
        status === 'live'
          ? `LIVE ${shortDetail}`.trim()
          : status === 'finished'
            ? shortDetail || 'FT'
            : timeLabel;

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
        statusText,
      });
    }
  }
  return results;
}

export default async function handler(_req: IncomingMessage, res: ServerResponse) {
  try {
    let results = await fetchFromLiveScore();
    if (results.length === 0) {
      results = await fetchFromEspnFallback();
    }

    const statusOrder: Record<LeagueScheduleItem['status'], number> = {
      live: 0,
      upcoming: 1,
      finished: 2,
    };

    results.sort((a, b) => {
      if (statusOrder[a.status] !== statusOrder[b.status]) {
        return statusOrder[a.status] - statusOrder[b.status];
      }
      if (a.status === 'finished') {
        return b.kickoffKey.localeCompare(a.kickoffKey);
      }
      return a.kickoffKey.localeCompare(b.kickoffKey);
    });

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    res.end(
      JSON.stringify({
        matches: results,
        fetchedAt: Date.now(),
      })
    );
  } catch {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ matches: [], error: 'Jadwal tidak tersedia' }));
  }
}
