import type { IncomingMessage, ServerResponse } from 'http';
import net from 'net';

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

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const reqUrl = new URL(req.url || '/api/hls-proxy', 'http://localhost');
  const target = reqUrl.searchParams.get('url') || '';
  const ref = reqUrl.searchParams.get('ref') || '';
  const ua = reqUrl.searchParams.get('ua') || '';

  const valid = validateExternalUrl(target);
  if (!valid) {
    res.statusCode = 400;
    res.end('Invalid stream URL');
    return;
  }

  try {
    const headers: Record<string, string> = {
      'User-Agent':
        ua ||
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    };
    if (ref && validateExternalUrl(ref)) {
      headers['Referer'] = ref;
    }

    const upstream = await fetch(valid.toString(), {
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(12000),
    });

    if (!upstream.ok) {
      res.statusCode = upstream.status;
      res.end('Upstream stream unavailable');
      return;
    }

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-cache');

    const isManifest =
      contentType.includes('mpegurl') ||
      contentType.includes('m3u8') ||
      valid.pathname.toLowerCase().endsWith('.m3u8');

    if (isManifest) {
      const bodyText = await upstream.text();
      const baseUrl = upstream.url || valid.toString();
      const extraParams = `${ref ? `&ref=${encodeURIComponent(ref)}` : ''}${ua ? `&ua=${encodeURIComponent(ua)}` : ''}`;

      const rewritten = bodyText
        .split(/\r?\n/)
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;
          if (trimmed.startsWith('#')) {
            return trimmed.replace(/URI="([^"]+)"/g, (_match, uriValue: string) => {
              try {
                const resolved = new URL(uriValue, baseUrl).toString();
                return `URI="/api/hls-proxy?url=${encodeURIComponent(resolved)}${extraParams}"`;
              } catch {
                return `URI="${uriValue}"`;
              }
            });
          }
          try {
            const resolved = new URL(trimmed, baseUrl).toString();
            return `/api/hls-proxy?url=${encodeURIComponent(resolved)}${extraParams}`;
          } catch {
            return line;
          }
        })
        .join('\n');

      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      res.end(rewritten);
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', contentType);
    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.end(buffer);
  } catch {
    res.statusCode = 502;
    res.end('Stream proxy timeout or unreachable');
  }
}
