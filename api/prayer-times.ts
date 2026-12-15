import type { IncomingMessage, ServerResponse } from 'http';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const reqUrl = new URL(req.url || '/api/prayer-times', 'http://localhost');
  const tz = reqUrl.searchParams.get('tz') || 'Asia/Jakarta';
  const cityInfo =
    tz === 'Asia/Makassar'
      ? { city: 'Makassar', tzLabel: 'WITA' }
      : tz === 'Asia/Jayapura'
        ? { city: 'Jayapura', tzLabel: 'WIT' }
        : { city: 'Jakarta', tzLabel: 'WIB' };

  try {
    const apiRes = await fetch(
      `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(cityInfo.city)}&country=Indonesia&method=20`,
      { signal: AbortSignal.timeout(7000) }
    );
    if (!apiRes.ok) throw new Error('Prayer API error');
    const json = await apiRes.json();
    const timings = json?.data?.timings;
    if (!timings) throw new Error('Invalid timings');

    const cleanTime = (v: unknown) => String(v || '').slice(0, 5);
    const payload = {
      city: cityInfo.city,
      tzLabel: cityInfo.tzLabel,
      dateKey: new Date().toISOString().slice(0, 10),
      prayers: [
        { name: 'Subuh', time: cleanTime(timings.Fajr) },
        { name: 'Dzuhur', time: cleanTime(timings.Dhuhr) },
        { name: 'Ashar', time: cleanTime(timings.Asr) },
        { name: 'Maghrib', time: cleanTime(timings.Maghrib) },
        { name: 'Isya', time: cleanTime(timings.Isha) },
      ].filter((p) => /^\d{2}:\d{2}$/.test(p.time)),
      fetchedAt: Date.now(),
    };

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
    res.end(JSON.stringify(payload));
  } catch {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Jadwal adzan belum tersedia' }));
  }
}
