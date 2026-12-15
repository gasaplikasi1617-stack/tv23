import type { IncomingMessage, ServerResponse } from 'http';
import net from 'net';

interface StreamHealthEntry {
  status: 'online' | 'offline';
  checkedAt: number;
}

const STREAM_ONLINE_TTL_MS = 10 * 60 * 1000;
const STREAM_OFFLINE_TTL_MS = 60 * 1000;

const globalHealth = globalThis as unknown as {
  __rt23tvStreamHealth?: Map<string, StreamHealthEntry>;
};

if (!globalHealth.__rt23tvStreamHealth) {
  globalHealth.__rt23tvStreamHealth = new Map<string, StreamHealthEntry>();
}

const streamHealthCache = globalHealth.__rt23tvStreamHealth;

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const ipVersion = net.isIP(lower);
  if (ipVersion === 4) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
  }
  if (ipVersion === 6) {
    if (
      lower === '::1' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80')
    ) {
      return true;
    }
  }
  return false;
}

function validateExternalUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || isPrivateOrBlockedHost(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function probeStreamUrl(
  rawUrl: string,
  options?: { referrer?: string; userAgent?: string; checkSubPlaylist?: boolean }
): Promise<'online' | 'offline'> {
  const valid = validateExternalUrl(rawUrl);
  if (!valid) return 'offline';

  const cacheKey = valid.toString();
  const cached = streamHealthCache.get(cacheKey);
  const ttl = cached?.status === 'online' ? STREAM_ONLINE_TTL_MS : STREAM_OFFLINE_TTL_MS;
  if (cached && Date.now() - cached.checkedAt < ttl) {
    return cached.status;
  }

  const headers: Record<string, string> = {
    'User-Agent':
      options?.userAgent ||
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: '*/*',
  };
  if (options?.referrer && validateExternalUrl(options.referrer)) {
    headers['Referer'] = options.referrer;
  }

  let status: 'online' | 'offline' = 'offline';
  let isTimeout = false;
  try {
    const res = await fetch(cacheKey, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(7000),
    });

    if (res.ok) {
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      const lowerUrl = (res.url || cacheKey).toLowerCase();
      const looksLikeM3u8 =
        lowerUrl.includes('.m3u8') || ct.includes('mpegurl') || ct.includes('m3u8');

      if (!looksLikeM3u8) {
        const isBadHtmlOrJson =
          ct.includes('text/html') ||
          ct.includes('application/json') ||
          ct.includes('application/xhtml') ||
          ct.includes('text/plain');
        await res.body?.cancel?.().catch(() => {});
        status = isBadHtmlOrJson ? 'offline' : 'online';
      } else {
        const text = await res.text();
        if (text.includes('#EXTM3U')) {
          const lines = text
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter((l) => l && !l.startsWith('#'));

          if (lines.length > 0) {
            if (!options?.checkSubPlaylist) {
              status = 'online';
            } else {
              const firstChild = lines[0];
              const isSegment = /\.(ts|aac|mp4|m4s|m4a)(\?|$)/i.test(firstChild);
              if (isSegment) {
                status = 'online';
              } else {
                const childUrl = validateExternalUrl(
                  new URL(firstChild, res.url || cacheKey).toString()
                );
                if (childUrl) {
                  const subRes = await fetch(childUrl.toString(), {
                    headers,
                    redirect: 'follow',
                    signal: AbortSignal.timeout(5000),
                  });
                  if (subRes.ok) {
                    const subCt = (subRes.headers.get('content-type') || '').toLowerCase();
                    if (
                      childUrl.pathname.toLowerCase().includes('.m3u8') ||
                      subCt.includes('mpegurl')
                    ) {
                      const subText = await subRes.text();
                      status = subText.includes('#EXTM3U') ? 'online' : 'offline';
                    } else {
                      await subRes.body?.cancel?.().catch(() => {});
                      status = 'online';
                    }
                  }
                }
              }
            }
          }
        }
      }
    } else {
      await res.body?.cancel?.().catch(() => {});
    }
  } catch (err) {
    status = 'offline';
    const name = err instanceof Error ? err.name : '';
    if (name === 'TimeoutError' || name === 'AbortError') {
      isTimeout = true;
    }
  }

  if (status === 'online' || !isTimeout) {
    streamHealthCache.set(cacheKey, { status, checkedAt: Date.now() });
  }
  return status;
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      if (raw.length < 262_144) {
        raw += String(chunk);
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method === 'GET') {
    const reqUrl = new URL(req.url || '/api/stream-status', 'http://localhost');
    const target = reqUrl.searchParams.get('url') || '';
    if (!target) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: 'url is required' }));
      return;
    }
    const status = await probeStreamUrl(target, {
      referrer: reqUrl.searchParams.get('ref') || undefined,
      userAgent: reqUrl.searchParams.get('ua') || undefined,
      checkSubPlaylist: true,
    });
    res.statusCode = 200;
    res.end(JSON.stringify({ status, checkedAt: Date.now() }));
    return;
  }

  if (req.method === 'POST') {
    const body = await readJsonBody(req);
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items = rawItems.slice(0, 60).filter(
      (item: unknown): item is { id: string; url: string; referrer?: string; userAgent?: string } =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as { id?: unknown }).id === 'string' &&
            typeof (item as { url?: unknown }).url === 'string'
        )
    );

    const statuses: Record<string, 'online' | 'offline'> = {};
    const BATCH_SIZE = 6;
    for (let i = 0; i < items.length; i += BATCH_SIZE) {
      const batch = items.slice(i, i + BATCH_SIZE);
      const results = await Promise.all(
        batch.map((item) =>
          probeStreamUrl(item.url, {
            referrer: typeof item.referrer === 'string' ? item.referrer : undefined,
            userAgent: typeof item.userAgent === 'string' ? item.userAgent : undefined,
            checkSubPlaylist: false,
          })
        )
      );
      batch.forEach((item, idx) => {
        statuses[item.id] = results[idx];
      });
    }

    res.statusCode = 200;
    res.end(JSON.stringify({ statuses, checkedAt: Date.now() }));
    return;
  }

  res.statusCode = 405;
  res.end(JSON.stringify({ error: 'Method not allowed' }));
}
