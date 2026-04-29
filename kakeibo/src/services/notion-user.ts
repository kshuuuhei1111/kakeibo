import type { Env } from '../types';
import { getUserProfile } from './line';

const NOTION_API_BASE = 'https://api.notion.com/v1';
const NOTION_VERSION = '2022-06-28';
const USER_CACHE_TTL = 86400; // 24時間

export type ResolvedUser = { name: string; notionUserId?: string };

function notionHeaders(env: Env): Record<string, string> {
  return {
    Authorization: `Bearer ${env.NOTION_API_KEY}`,
    'Notion-Version': NOTION_VERSION,
    'Content-Type': 'application/json',
  };
}

function userCacheKey(lineUserId: string): string {
  return `user:${lineUserId}`;
}

type NotionUserPage = {
  properties: {
    名前: { title: Array<{ plain_text: string }> };
    Notionアカウント: { people: Array<{ id: string; name: string }> };
  };
};

/**
 * LINEユーザーIDからユーザー情報を取得。
 * KVキャッシュ → Notionマスタ検索 → LINE Profile取得＆自動登録 の順で解決。
 */
export async function getUserByLineId(lineUserId: string, env: Env): Promise<ResolvedUser> {
  // 1. KVキャッシュ確認（JSON形式で { name, notionUserId } を保存）
  const cached = await env.SESSION_KV.get(userCacheKey(lineUserId));
  if (cached) {
    try {
      return JSON.parse(cached) as ResolvedUser;
    } catch {
      return { name: cached }; // 旧キャッシュ（文字列）との後方互換
    }
  }

  // 2. Notionユーザーマスタを検索
  const queryRes = await fetch(
    `${NOTION_API_BASE}/databases/${env.NOTION_USER_DATABASE_ID}/query`,
    {
      method: 'POST',
      headers: notionHeaders(env),
      body: JSON.stringify({
        filter: { property: 'LINE_USER_ID', rich_text: { equals: lineUserId } },
      }),
    },
  );

  if (queryRes.ok) {
    const data = (await queryRes.json()) as { results: NotionUserPage[] };
    if (data.results.length > 0) {
      const page = data.results[0];
      const notionPerson = page.properties.Notionアカウント?.people?.[0];
      const customName = page.properties.名前?.title?.[0]?.plain_text;

      // Notionアカウント名を優先、次にカスタム名
      const name = notionPerson?.name ?? customName ?? lineUserId;
      const notionUserId = notionPerson?.id;
      const resolved: ResolvedUser = { name, notionUserId };

      await env.SESSION_KV.put(userCacheKey(lineUserId), JSON.stringify(resolved), {
        expirationTtl: USER_CACHE_TTL,
      });
      return resolved;
    }
  }

  // 3. 未登録 → LINE表示名を取得してNotionに自動登録
  const lineDisplayName = await getUserProfile(lineUserId, env.LINE_CHANNEL_ACCESS_TOKEN);
  const today = new Date().toISOString().split('T')[0];

  await fetch(`${NOTION_API_BASE}/pages`, {
    method: 'POST',
    headers: notionHeaders(env),
    body: JSON.stringify({
      parent: { database_id: env.NOTION_USER_DATABASE_ID },
      properties: {
        名前: { title: [{ text: { content: lineDisplayName } }] },
        LINE_USER_ID: { rich_text: [{ text: { content: lineUserId } }] },
        LINEの名前: { rich_text: [{ text: { content: lineDisplayName } }] },
        登録日: { date: { start: today } },
      },
    }),
  });

  // 自動登録時はNotionアカウント未設定なのでnotionUserIdはなし
  const resolved: ResolvedUser = { name: lineDisplayName };
  await env.SESSION_KV.put(userCacheKey(lineUserId), JSON.stringify(resolved), {
    expirationTtl: USER_CACHE_TTL,
  });
  return resolved;
}
