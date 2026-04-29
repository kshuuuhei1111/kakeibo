import { Hono } from 'hono';
import type { Env, Expense } from './types';
import { handleWebhook } from './handlers/webhook';
import { handlePostback } from './handlers/postback';
import { getMonthlySummary, saveExpense } from './services/notion';
import { lastMonthString } from './utils/date';
import { pushFlex } from './services/line';
import { parseExpenseText } from './parsers/expense';
import { analyzeReceipt } from './services/gemini';
import { getImageContent } from './services/line';
import { buildMonthlySummaryFlex } from './builders/flex';
import { handleTextMessage } from './handlers/text';

const app = new Hono<{ Bindings: Env }>();

app.get('/health', (c) => c.json({ status: 'ok' }));
app.get('/webhook', (c) => c.text('OK', 200));
app.post('/webhook', handleWebhook);

// 開発用: テキストパーサーの動作確認
app.post('/dev/parse', async (c) => {
  const { text } = await c.req.json<{ text: string }>();
  const result = parseExpenseText(text, new Date());
  return c.json(result);
});

// 開発用: Notion保存の動作確認
app.post('/dev/notion-save', async (c) => {
  try {
    const expense = await c.req.json<Expense>();
    await saveExpense(expense, c.env);
    return c.json({ success: true });
  } catch (err) {
    return c.json({ success: false, error: String(err) }, 500);
  }
});

// 開発用: ステップフローのセッションテスト
app.post('/dev/session-test', async (c) => {
  const { userId, text } = await c.req.json<{ userId: string; text: string }>();
  const sessionBefore = await c.env.SESSION_KV.get(`session:${userId}`);

  const fakeEvent = {
    type: 'message' as const,
    replyToken: 'dev-reply-token',
    source: { userId, type: 'user' as const },
    message: { type: 'text' as const, id: 'dev', text },
  };
  const ctx = { waitUntil: (p: Promise<unknown>) => p } as unknown as ExecutionContext;

  try {
    await handleTextMessage(fakeEvent, c.env, ctx);
  } catch {
    // LINE Reply APIはdevトークンで失敗するが、セッションは更新される
  }

  const sessionAfter = await c.env.SESSION_KV.get(`session:${userId}`);
  return c.json({
    input: text,
    sessionBefore: sessionBefore ? JSON.parse(sessionBefore) : null,
    sessionAfter: sessionAfter ? JSON.parse(sessionAfter) : null,
  });
});

// 開発用: postbackイベントの動作確認
app.post('/dev/postback-test', async (c) => {
  const { userId, data } = await c.req.json<{ userId: string; data: string }>();
  const sessionBefore = await c.env.SESSION_KV.get(`session:${userId}`);

  const fakeEvent = {
    type: 'postback' as const,
    replyToken: 'dev-reply-token',
    source: { userId, type: 'user' as const },
    postback: { data },
  };
  const ctx = { waitUntil: (p: Promise<unknown>) => p } as unknown as ExecutionContext;

  try {
    await handlePostback(fakeEvent, c.env, ctx);
  } catch {
    // LINE Reply APIはdevトークンで失敗するが、セッションは更新される
  }

  const sessionAfter = await c.env.SESSION_KV.get(`session:${userId}`);
  return c.json({
    input: data,
    sessionBefore: sessionBefore ? JSON.parse(sessionBefore) : null,
    sessionAfter: sessionAfter ? JSON.parse(sessionAfter) : null,
  });
});

// 開発用: セッション状態の確認
app.get('/dev/session/:userId', async (c) => {
  const raw = await c.env.SESSION_KV.get(`session:${c.req.param('userId')}`);
  return c.json(raw ? JSON.parse(raw) : null);
});

// 開発用: セッションのリセット
app.delete('/dev/session/:userId', async (c) => {
  await c.env.SESSION_KV.delete(`session:${c.req.param('userId')}`);
  return c.json({ success: true });
});

// 開発用: Gemini OCR の動作確認
app.post('/dev/ocr', async (c) => {
  const { messageId } = await c.req.json<{ messageId: string }>();
  const today = new Date().toISOString().split('T')[0];
  const imageBuffer = await getImageContent(messageId, c.env.LINE_CHANNEL_ACCESS_TOKEN);
  const result = await analyzeReceipt(imageBuffer, c.env.GEMINI_API_KEY, today);
  return c.json(result);
});

// Cron: 毎月1日 21:00 UTC（日本時間 翌朝6:00）
const scheduled: ExportedHandlerScheduledHandler<Env> = async (_event, env, ctx) => {
  const month = lastMonthString();
  const summary = await getMonthlySummary(month, env);
  const flexContents = buildMonthlySummaryFlex(summary);
  ctx.waitUntil(
    pushFlex(env.PARTNER_LINE_USER_ID, `${month} 家計まとめ`, flexContents, env.LINE_CHANNEL_ACCESS_TOKEN),
  );
};

export default { fetch: app.fetch, scheduled };
