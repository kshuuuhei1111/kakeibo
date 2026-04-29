// カテゴリマスタ
export const CATEGORIES = [
  '食費', '日用品', '交通費', '外食', '医療費', '娯楽', '光熱費', '通信費', 'その他',
] as const;

export type Category = (typeof CATEGORIES)[number];

// 支出・収入データ
export type Expense = {
  amount: number;
  category: Category;
  store: string;
  memo: string;
  date: string; // YYYY-MM-DD
  registeredBy: string;
  registeredByNotionId?: string;
  type: 'expense' | 'income';
};

// 確認待ちデータ（セッション保存用）
export type PendingExpense = {
  amount: number;
  category: Category;
  store: string;
  memo: string;
  date: string;
  type: 'expense' | 'income';
  registeredBy?: string;
  registeredByNotionId?: string;
};

// KV セッション（判別ユニオン）
export type Session =
  | {
      state: 'awaiting_amount' | 'awaiting_category' | 'awaiting_name' | 'awaiting_confirm';
      expense: PendingExpense;
    }
  | {
      state: 'awaiting_store' | 'awaiting_memo';
      notionPageId: string;
    };

// Gemini OCR結果
export type GeminiResponse = {
  amount: number;
  store: string;
  category: Category;
  date: string;
  memo: string;
};

// LINE Webhook イベント（必要最低限）
export type LineMessageEvent = {
  type: 'message';
  replyToken: string;
  source: { userId: string; type: 'user' | 'group' | 'room' };
  message:
    | { type: 'text'; id: string; text: string }
    | { type: 'image'; id: string };
};

export type LinePostbackEvent = {
  type: 'postback';
  replyToken: string;
  source: { userId: string; type: 'user' | 'group' | 'room' };
  postback: { data: string };
};

export type LineEvent = LineMessageEvent | LinePostbackEvent | { type: string };

export type LineWebhookBody = {
  destination: string;
  events: LineEvent[];
};

// 月次集計レスポンス
export type MonthlySummary = {
  month: string; // YYYY-MM
  total: number;
  totalIncome: number;
  byCategory: Partial<Record<Category, number>>;
};

// Cloudflare Workers 環境変数
export type Env = {
  LINE_CHANNEL_SECRET: string;
  LINE_CHANNEL_ACCESS_TOKEN: string;
  GEMINI_API_KEY: string;
  NOTION_API_KEY: string;
  NOTION_DATABASE_ID: string;
  NOTION_USER_DATABASE_ID: string;
  PARTNER_LINE_USER_ID: string;
  SESSION_KV: KVNamespace;
};

// テキストパーサー結果
export type ParseResult =
  | { type: 'expense'; expense: Omit<Expense, 'registeredBy' | 'type'>; categoryExplicit: boolean }
  | { type: 'income'; amount: number; memo: string; date: string }
  | { type: 'command'; command: 'history' | 'monthly' | 'lastmonth' }
  | { type: 'unknown' };
