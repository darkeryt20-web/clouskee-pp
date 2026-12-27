import type {IncomingMessage, ServerResponse} from 'node:http';
import {processDiscordAvatarSync} from '../server/discordAvatarSync';

interface VercelRequestLike extends IncomingMessage {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponseLike extends ServerResponse {
  status: (code: number) => VercelResponseLike;
  json: (data: unknown) => void;
}

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike,
) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ok: false, updated: false, error: 'Method not allowed'});
    return;
  }

  let bodyObj: Record<string, unknown> = {};
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    bodyObj = req.body as Record<string, unknown>;
  } else if (typeof req.body === 'string' && req.body.trim()) {
    try {
      bodyObj = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      res.status(400).json({ok: false, updated: false, error: 'Invalid JSON body.'});
      return;
    }
  }

  const rawAuth = req.headers.authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;

  const result = await processDiscordAvatarSync(bodyObj, authHeader);
  res.status(result.status).json(result.body);
}
