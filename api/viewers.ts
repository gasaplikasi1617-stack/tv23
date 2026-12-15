import type { IncomingMessage, ServerResponse } from 'http';

interface ViewerSession {
  channelId: string;
  lastSeen: number;
}

const VIEWER_TTL_MS = 45_000;

const globalStore = globalThis as unknown as {
  __rt23tvViewers?: Map<string, ViewerSession>;
};

if (!globalStore.__rt23tvViewers) {
  globalStore.__rt23tvViewers = new Map<string, ViewerSession>();
}

const activeViewers = globalStore.__rt23tvViewers;

function pruneExpired() {
  const cutoff = Date.now() - VIEWER_TTL_MS;
  for (const [sid, session] of activeViewers.entries()) {
    if (session.lastSeen < cutoff) {
      activeViewers.delete(sid);
    }
  }
}

function buildStats(channelId?: string) {
  pruneExpired();
  const perChannel: Record<string, number> = {};
  for (const session of activeViewers.values()) {
    perChannel[session.channelId] = (perChannel[session.channelId] || 0) + 1;
  }
  const totalViewers = activeViewers.size;
  const channelViewers = channelId ? perChannel[channelId] || 0 : totalViewers;
  return { totalViewers, channelViewers, perChannel };
}

async function readRequestBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk) => {
      if (body.length < 16_384) {
        body += String(chunk);
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', () => resolve(''));
  });
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  const url = new URL(req.url || '/api/viewers', 'http://localhost');
  const queryChannelId = url.searchParams.get('channelId') || undefined;

  if (req.method === 'GET') {
    res.statusCode = 200;
    res.end(JSON.stringify(buildStats(queryChannelId)));
    return;
  }

  if (req.method === 'POST') {
    const raw = await readRequestBody(req);
    let parsed: { sessionId?: string; channelId?: string; action?: string } = {};
    try {
      parsed = raw ? JSON.parse(raw) : {};
    } catch {
      parsed = {};
    }

    const sessionId = typeof parsed.sessionId === 'string' ? parsed.sessionId.trim().slice(0, 128) : '';
    const channelId = typeof parsed.channelId === 'string' ? parsed.channelId.trim().slice(0, 128) : '';

    if (parsed.action === 'leave' || url.pathname.endsWith('/leave')) {
      if (sessionId) activeViewers.delete(sessionId);
      res.statusCode = 204;
      res.end();
      return;
    }

    if (sessionId && channelId) {
      activeViewers.set(sessionId, { channelId, lastSeen: Date.now() });
    }

    const stats = buildStats(channelId || queryChannelId);
    res.statusCode = 200;
    res.end(
      JSON.stringify({
        ...stats,
        totalViewers: Math.max(sessionId ? 1 : 0, stats.totalViewers),
        channelViewers: Math.max(channelId ? 1 : 0, stats.channelViewers),
      })
    );
    return;
  }

  res.statusCode = 405;
  res.end(JSON.stringify({ error: 'Method not allowed' }));
}
