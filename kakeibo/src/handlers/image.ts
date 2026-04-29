import type { Env, LineMessageEvent } from '../types';
import { analyzeReceipt } from '../services/gemini';
import { replyMessage, replyFlex, getImageContent } from '../services/line';
import { setSession } from '../services/session';
import { buildConfirmFlex } from '../builders/flex';
import { getRegisteredBy } from '../utils/user';

export async function handleImageMessage(
  event: LineMessageEvent,
  env: Env,
  ctx: ExecutionContext,
): Promise<void> {
  if (event.message.type !== 'image') return;

  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];
  const userId = event.source.userId;

  try {
    const imageBuffer = await getImageContent(event.message.id, env.LINE_CHANNEL_ACCESS_TOKEN);
    const result = await analyzeReceipt(imageBuffer, env.GEMINI_API_KEY, todayStr);

    if (result.amount === 0) {
      await replyMessage(
        event.replyToken,
        '❌ 読み取れませんでした\n手動で入力してください\n例）食費 1280',
        env.LINE_CHANNEL_ACCESS_TOKEN,
      );
      return;
    }

    const { name: registeredBy, notionUserId: registeredByNotionId } = await getRegisteredBy(userId, env);
    const expense = {
      amount: result.amount,
      category: result.category,
      store: result.store,
      memo: result.memo,
      date: result.date,
      type: 'expense' as const,
      registeredBy,
      registeredByNotionId,
    };

    ctx.waitUntil(setSession(userId, { state: 'awaiting_confirm', expense }, env));

    await replyFlex(
      event.replyToken,
      'レシートを読み取りました',
      buildConfirmFlex(expense, true),
      env.LINE_CHANNEL_ACCESS_TOKEN,
    );
  } catch {
    await replyMessage(
      event.replyToken,
      '❌ 読み取れませんでした\n手動で入力してください\n例）食費 1280',
      env.LINE_CHANNEL_ACCESS_TOKEN,
    );
  }
}
