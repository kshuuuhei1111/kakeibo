import type { Env, LinePostbackEvent, PendingExpense } from '../types';
import { getSession, deleteSession, setSession } from '../services/session';
import { saveExpense, getMonthlySummary, getRecentExpenses } from '../services/notion';
import { replyMessage, replyFlex } from '../services/line';
import {
  buildCategorySelectFlex,
  buildCompleteFlex,
  buildConfirmFlex,
  buildMonthlySummaryFlex,
  buildHistoryCarousel,
} from '../builders/flex';
import { buildAmountQuickReply, categoryQuickReply } from '../builders/quickreply';
import { currentMonthString, lastMonthString } from '../utils/date';
import { getRegisteredBy } from '../utils/user';

export async function handlePostback(
  event: LinePostbackEvent,
  env: Env,
  _ctx: ExecutionContext,
): Promise<void> {
  const { replyToken, source, postback } = event;
  const userId = source.userId;
  const params = new URLSearchParams(postback.data);
  const action = params.get('action') ?? '';

  if (action === 'confirm') {
    const session = await getSession(userId, env);
    if (!session || session.state !== 'awaiting_confirm') {
      await replyMessage(replyToken, '⏱️ 操作がタイムアウトしました。もう一度入力してください。', env.LINE_CHANNEL_ACCESS_TOKEN);
      return;
    }
    const expense: PendingExpense = session.expense;
    let registeredBy = expense.registeredBy;
    let registeredByNotionId = expense.registeredByNotionId;
    if (!registeredBy || !registeredByNotionId) {
      // セッションが古くて registeredByNotionId が未設定の場合はキャッシュを削除して再取得
      await env.SESSION_KV.delete(`user:${userId}`);
      const resolved = await getRegisteredBy(userId, env);
      registeredBy = resolved.name;
      registeredByNotionId = resolved.notionUserId;
    }
    const fullExpense = { ...expense, registeredBy, registeredByNotionId };
    try {
      const [pageId] = await Promise.all([saveExpense(fullExpense, env), deleteSession(userId, env)]);
      await replyFlex(replyToken, '登録完了', buildCompleteFlex(expense, pageId), env.LINE_CHANNEL_ACCESS_TOKEN);
    } catch (err) {
      console.error('saveExpense failed:', err);
      await replyMessage(replyToken, `❌ 登録に失敗しました\n${String(err)}`, env.LINE_CHANNEL_ACCESS_TOKEN);
    }
    return;
  }

  if (action === 'cancel') {
    await deleteSession(userId, env);
    await replyMessage(replyToken, 'キャンセルしました。', env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }

  if (action === 'select_category') {
    const cat = decodeURIComponent(params.get('cat') ?? 'その他');
    const session = await getSession(userId, env);
    if (!session || !('expense' in session)) {
      await replyMessage(replyToken, '⏱️ 操作がタイムアウトしました。もう一度入力してください。', env.LINE_CHANNEL_ACCESS_TOKEN);
      return;
    }
    const updated: PendingExpense = { ...session.expense, category: cat as PendingExpense['category'] };

    if (session.state === 'awaiting_category') {
      if (updated.amount > 0) {
        // 旧フロー（数字入力後）: 名前入力へ
        await setSession(userId, { state: 'awaiting_name', expense: updated }, env);
        await replyMessage(
          replyToken,
          '📝 内容を入力してください\n（スキップする場合は「スキップ」）\n例）ランチ・コンビニ・薬局',
          env.LINE_CHANNEL_ACCESS_TOKEN,
        );
      } else {
        // 新フロー（支出登録後）: 金額入力へ
        await setSession(userId, { state: 'awaiting_amount', expense: updated }, env);
        await replyMessage(
          replyToken,
          `${updated.category}\n💴 金額を入力してください`,
          env.LINE_CHANNEL_ACCESS_TOKEN,
          buildAmountQuickReply(),
        );
      }
    } else {
      // OCRフロー等: 確認画面へ戻る
      await setSession(userId, { state: 'awaiting_confirm', expense: updated }, env);
      await replyFlex(replyToken, '内容を確認してください', buildConfirmFlex(updated, true), env.LINE_CHANNEL_ACCESS_TOKEN);
    }
    return;
  }

  if (action === 'select_amount') {
    const amount = parseInt(params.get('amount') ?? '0', 10);
    const session = await getSession(userId, env);
    if (!session || !('expense' in session)) {
      await replyMessage(replyToken, '⏱️ 操作がタイムアウトしました。もう一度入力してください。', env.LINE_CHANNEL_ACCESS_TOKEN);
      return;
    }
    const expense: PendingExpense = { ...session.expense, amount };
    await setSession(userId, { state: 'awaiting_name', expense }, env);
    await replyMessage(
      replyToken,
      '📝 内容を入力してください\n（スキップする場合は「スキップ」）\n例）ランチ・コンビニ・薬局',
      env.LINE_CHANNEL_ACCESS_TOKEN,
    );
    return;
  }

  if (action === 'prompt_amount') {
    await replyMessage(replyToken, '💴 金額を入力してください\n例）1280', env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }

  if (action === 'change_category') {
    await replyMessage(replyToken, 'カテゴリを選んでください', env.LINE_CHANNEL_ACCESS_TOKEN, categoryQuickReply());
    return;
  }

  if (action === 'add_store') {
    const pageId = params.get('pageId') ?? '';
    await setSession(userId, { state: 'awaiting_store', notionPageId: pageId }, env);
    await replyMessage(replyToken, '🏪 店名を入力してください', env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }

  if (action === 'add_memo') {
    const pageId = params.get('pageId') ?? '';
    await setSession(userId, { state: 'awaiting_memo', notionPageId: pageId }, env);
    await replyMessage(replyToken, '📎 メモを入力してください', env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }

  if (action === 'expense') {
    const { name: registeredBy, notionUserId: registeredByNotionId } = await getRegisteredBy(userId, env);
    const expense: PendingExpense = {
      amount: 0,
      date: new Date().toISOString().split('T')[0],
      category: 'その他',
      store: '',
      memo: '',
      type: 'expense',
      registeredBy,
      registeredByNotionId,
    };
    await setSession(userId, { state: 'awaiting_category', expense }, env);
    await replyFlex(replyToken, 'カテゴリを選んでください', buildCategorySelectFlex(), env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }

  if (action === 'income') {
    await replyMessage(replyToken, '収入を入力してください\n例）収入 250000\n例）給料 250000', env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }

  if (action === 'receipt') {
    await replyMessage(replyToken, 'レシートの写真を送ってください📷', env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }

  if (action === 'monthly') {
    const month = currentMonthString();
    const summary = await getMonthlySummary(month, env);
    await replyFlex(replyToken, `${month} 家計まとめ`, buildMonthlySummaryFlex(summary), env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }

  if (action === 'lastmonth') {
    const month = lastMonthString();
    const summary = await getMonthlySummary(month, env);
    await replyFlex(replyToken, `${month} 家計まとめ`, buildMonthlySummaryFlex(summary), env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }

  if (action === 'history') {
    const items = await getRecentExpenses(env, 10);
    await replyFlex(replyToken, '直近10件の履歴', buildHistoryCarousel(items), env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }
}
