import type { Env, LineMessageEvent, PendingExpense } from '../types';
import { CATEGORIES } from '../types';
import { parseExpenseText } from '../parsers/expense';
import { replyMessage, replyFlex } from '../services/line';
import { getMonthlySummary, getRecentExpenses, updateExpense } from '../services/notion';
import { currentMonthString, lastMonthString } from '../utils/date';
import { getSession, setSession, deleteSession } from '../services/session';
import { getRegisteredBy } from '../utils/user';
import { buildCategorySelectFlex, buildConfirmFlex, buildMonthlySummaryFlex, buildHistoryCarousel } from '../builders/flex';
import { buildAmountQuickReply, categoryQuickReply } from '../builders/quickreply';

function todayString(): string {
  return new Date().toISOString().split('T')[0];
}

export async function handleTextMessage(
  event: LineMessageEvent,
  env: Env,
  _ctx: ExecutionContext,
): Promise<void> {
  if (event.message.type !== 'text') return;

  const text = event.message.text.trim();
  const userId = event.source.userId;

  // --- グローバルコマンド（セッション問わず常に動作） ---
  if (text === '支出登録' || text === '最初から') {
    const { name: registeredBy, notionUserId: registeredByNotionId } = await getRegisteredBy(userId, env);
    const expense: PendingExpense = {
      amount: 0,
      date: todayString(),
      category: 'その他',
      store: '',
      memo: '',
      type: 'expense',
      registeredBy,
      registeredByNotionId,
    };
    await setSession(userId, { state: 'awaiting_category', expense }, env);
    await replyFlex(event.replyToken, 'カテゴリを選んでください', buildCategorySelectFlex(), env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }
  if (text === '収入登録') {
    await replyMessage(
      event.replyToken,
      '収入を入力してください\n例）収入 250000\n例）給料 250000',
      env.LINE_CHANNEL_ACCESS_TOKEN,
    );
    return;
  }
  if (text === 'レシート') {
    await replyMessage(event.replyToken, 'レシートの写真を送ってください📷', env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }
  if (text === '今月') {
    const month = currentMonthString();
    const summary = await getMonthlySummary(month, env);
    await replyFlex(event.replyToken, `${month} 家計まとめ`, buildMonthlySummaryFlex(summary), env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }
  if (text === '先月') {
    const month = lastMonthString();
    const summary = await getMonthlySummary(month, env);
    await replyFlex(event.replyToken, `${month} 家計まとめ`, buildMonthlySummaryFlex(summary), env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }
  if (text === '履歴') {
    const items = await getRecentExpenses(env, 10);
    await replyFlex(event.replyToken, '直近10件の履歴', buildHistoryCarousel(items), env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }

  // --- キャンセルコマンド ---
  if (text === 'キャンセル') {
    const session = await getSession(userId, env);
    if (session) {
      await deleteSession(userId, env);
      await replyMessage(
        event.replyToken,
        'キャンセルしました。最初からやり直す場合はメニューから選択してください。',
        env.LINE_CHANNEL_ACCESS_TOKEN,
      );
      return;
    }
  }

  // --- セッション状態に基づく処理 ---
  const session = await getSession(userId, env);

  // STEP1: カテゴリ選択（テキスト入力 or dev/session-test 用）
  if (session?.state === 'awaiting_category') {
    const cat = CATEGORIES.find((c) => c === text);
    if (cat) {
      const expense: PendingExpense = { ...session.expense, category: cat };
      if (expense.amount > 0) {
        // 旧フロー（数字入力後）: 名前入力へ
        await setSession(userId, { state: 'awaiting_name', expense }, env);
        await replyMessage(
          event.replyToken,
          '📝 内容を入力してください\n（スキップする場合は「スキップ」）\n例）ランチ・コンビニ・薬局',
          env.LINE_CHANNEL_ACCESS_TOKEN,
        );
      } else {
        // 新フロー（支出登録後）: 金額入力へ
        await setSession(userId, { state: 'awaiting_amount', expense }, env);
        await replyMessage(
          event.replyToken,
          `${cat}\n💴 金額を入力してください`,
          env.LINE_CHANNEL_ACCESS_TOKEN,
          buildAmountQuickReply(),
        );
      }
      return;
    }
    // 有効なカテゴリでなければ再案内
    await replyFlex(event.replyToken, 'カテゴリを選んでください', buildCategorySelectFlex(), env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }

  // STEP2: 金額入力
  if (session?.state === 'awaiting_amount') {
    const amount = parseInt(text, 10);
    if (!/^\d+$/.test(text) || amount <= 0) {
      await replyMessage(event.replyToken, '数字で金額を入力してください\n例）1280', env.LINE_CHANNEL_ACCESS_TOKEN);
      return;
    }
    const expense: PendingExpense = { ...session.expense, amount, date: todayString() };
    await setSession(userId, { state: 'awaiting_name', expense }, env);
    await replyMessage(
      event.replyToken,
      '📝 内容を入力してください\n（スキップする場合は「スキップ」）\n例）ランチ・コンビニ・薬局',
      env.LINE_CHANNEL_ACCESS_TOKEN,
    );
    return;
  }

  // STEP3: 名前入力（スキップ対応）
  if (session?.state === 'awaiting_name') {
    const memo = text === 'スキップ' ? '' : text;
    const expense: PendingExpense = { ...session.expense, memo };
    await setSession(userId, { state: 'awaiting_confirm', expense }, env);
    await replyFlex(event.replyToken, '内容を確認してください', buildConfirmFlex(expense), env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }

  if (session?.state === 'awaiting_store') {
    await Promise.all([
      updateExpense(session.notionPageId, { store: text }, env),
      deleteSession(userId, env),
    ]);
    await replyMessage(event.replyToken, `🏪 店名「${text}」を追加しました！`, env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }

  if (session?.state === 'awaiting_memo') {
    await Promise.all([
      updateExpense(session.notionPageId, { memo: text }, env),
      deleteSession(userId, env),
    ]);
    await replyMessage(event.replyToken, `📎 メモ「${text}」を追加しました！`, env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }

  // --- セッションなし: テキスト入力のクイックパス ---
  const result = parseExpenseText(text, new Date());

  if (result.type === 'command' && result.command === 'monthly') {
    const month = currentMonthString();
    const summary = await getMonthlySummary(month, env);
    await replyFlex(event.replyToken, `${month} 家計まとめ`, buildMonthlySummaryFlex(summary), env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }
  if (result.type === 'command' && result.command === 'lastmonth') {
    const month = lastMonthString();
    const summary = await getMonthlySummary(month, env);
    await replyFlex(event.replyToken, `${month} 家計まとめ`, buildMonthlySummaryFlex(summary), env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }
  if (result.type === 'command' && result.command === 'history') {
    const items = await getRecentExpenses(env, 10);
    await replyFlex(event.replyToken, '直近10件の履歴', buildHistoryCarousel(items), env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }

  if (result.type === 'income') {
    const { name: registeredBy, notionUserId: registeredByNotionId } = await getRegisteredBy(userId, env);
    const expense: PendingExpense = {
      amount: result.amount,
      category: 'その他',
      store: '',
      memo: result.memo,
      date: result.date,
      type: 'income',
      registeredBy,
      registeredByNotionId,
    };
    await setSession(userId, { state: 'awaiting_confirm', expense }, env);
    await replyFlex(event.replyToken, '内容を確認してください', buildConfirmFlex(expense), env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }

  if (result.type === 'expense') {
    const { name: registeredBy, notionUserId: registeredByNotionId } = await getRegisteredBy(userId, env);

    // 数字のみ → カテゴリ選択へ（日付は今日で自動設定）
    if (/^\d+$/.test(text)) {
      const expense: PendingExpense = {
        amount: result.expense.amount,
        date: todayString(),
        category: 'その他',
        store: '',
        memo: '',
        type: 'expense',
        registeredBy,
        registeredByNotionId,
      };
      await setSession(userId, { state: 'awaiting_category', expense }, env);
      await replyMessage(
        event.replyToken,
        `🏷️ カテゴリを選んでください（¥${expense.amount.toLocaleString()}）`,
        env.LINE_CHANNEL_ACCESS_TOKEN,
        categoryQuickReply(),
      );
      return;
    }

    // 複合形式（「食費 1280」など）→ カテゴリ未指定なら選択、指定済みなら確認へ
    const expense: PendingExpense = {
      ...result.expense,
      date: result.expense.date || todayString(),
      type: 'expense',
      registeredBy,
      registeredByNotionId,
    };
    if (!result.categoryExplicit) {
      await setSession(userId, { state: 'awaiting_category', expense }, env);
      await replyMessage(
        event.replyToken,
        `🏷️ カテゴリを選んでください（¥${expense.amount.toLocaleString()}）`,
        env.LINE_CHANNEL_ACCESS_TOKEN,
        categoryQuickReply(),
      );
      return;
    }
    await setSession(userId, { state: 'awaiting_confirm', expense }, env);
    await replyFlex(event.replyToken, '内容を確認してください', buildConfirmFlex(expense), env.LINE_CHANNEL_ACCESS_TOKEN);
    return;
  }

  await replyMessage(
    event.replyToken,
    '入力形式が認識できませんでした。\n例: 「食費 1280」「昼食 1280 食費」\n収入: 「収入 250000」「給料 250000」',
    env.LINE_CHANNEL_ACCESS_TOKEN,
  );
}
