import type { Env, Session } from '../types';

const SESSION_TTL_SECONDS = 600; // 10分

function sessionKey(userId: string): string {
  return `session:${userId}`;
}

export async function getSession(userId: string, env: Env): Promise<Session | null> {
  const raw = await env.SESSION_KV.get(sessionKey(userId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Session;
  } catch {
    return null;
  }
}

export async function setSession(
  userId: string,
  session: Session,
  env: Env,
  ttl = SESSION_TTL_SECONDS,
): Promise<void> {
  await env.SESSION_KV.put(sessionKey(userId), JSON.stringify(session), {
    expirationTtl: ttl,
  });
}

export async function deleteSession(userId: string, env: Env): Promise<void> {
  await env.SESSION_KV.delete(sessionKey(userId));
}
