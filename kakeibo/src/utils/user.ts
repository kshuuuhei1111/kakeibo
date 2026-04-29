import type { Env } from '../types';
import { getUserByLineId, type ResolvedUser } from '../services/notion-user';

export type { ResolvedUser };

/**
 * LINEユーザーIDから登録者情報を取得。
 * KVキャッシュ → Notionユーザーマスタ → LINE表示名（自動登録）の順で解決。
 */
export async function getRegisteredBy(userId: string, env: Env): Promise<ResolvedUser> {
  return getUserByLineId(userId, env);
}
