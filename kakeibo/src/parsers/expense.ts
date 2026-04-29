import { CATEGORIES, type Category, type ParseResult } from '../types';

const CATEGORY_SET = new Set<string>(CATEGORIES);

const INCOME_KEYWORDS = new Set(['収入', '給料', '給与', '賞与', 'ボーナス', '副業', '売上']);

function findCategory(token: string): Category | null {
  if (CATEGORY_SET.has(token)) return token as Category;
  const match = CATEGORIES.find((c) => c.includes(token) || token.includes(c));
  return match ?? null;
}

function toDateString(date: Date): string {
  return date.toISOString().split('T')[0];
}

export function parseDate(token: string, today: Date): string | null {
  if (token === '今日') return toDateString(today);
  if (token === '昨日') {
    const d = new Date(today);
    d.setDate(d.getDate() - 1);
    return toDateString(d);
  }
  const mdMatch = token.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (mdMatch) {
    const month = mdMatch[1].padStart(2, '0');
    const day = mdMatch[2].padStart(2, '0');
    return `${today.getFullYear()}-${month}-${day}`;
  }
  return null;
}

export function parseExpenseText(text: string, today: Date): ParseResult {
  const trimmed = text.trim();

  if (trimmed === '履歴') return { type: 'command', command: 'history' };
  if (trimmed === '今月') return { type: 'command', command: 'monthly' };
  if (trimmed === '先月') return { type: 'command', command: 'lastmonth' };

  const tokens = trimmed.split(/\s+/);

  // 収入判定: 収入キーワード + 数字
  const hasIncomeKeyword = tokens.some((t) => INCOME_KEYWORDS.has(t));
  if (hasIncomeKeyword) {
    const amountToken = tokens.find((t) => /^\d+$/.test(t));
    if (amountToken) {
      const amount = parseInt(amountToken, 10);
      const date = tokens.reduce<string | null>((acc, t) => acc ?? parseDate(t, today), null) ?? toDateString(today);
      const memo = tokens.filter((t) => !INCOME_KEYWORDS.has(t) && !/^\d+$/.test(t) && !parseDate(t, today)).join(' ');
      return { type: 'income', amount, memo, date };
    }
  }

  let amount: number | null = null;
  let category: Category | null = null;
  let memo = '';
  let date = toDateString(today);
  const remaining: string[] = [];

  for (const token of tokens) {
    if (/^\d+$/.test(token) && amount === null) {
      amount = parseInt(token, 10);
      continue;
    }
    const matched = findCategory(token);
    if (matched) {
      category = matched;
      continue;
    }
    const parsedDate = parseDate(token, today);
    if (parsedDate) {
      date = parsedDate;
      continue;
    }
    remaining.push(token);
  }

  if (amount === null) return { type: 'unknown' };

  if (remaining.length > 0) memo = remaining.join(' ');

  const categoryExplicit = category !== null;
  return {
    type: 'expense',
    expense: { amount, category: category ?? 'その他', store: '', memo, date },
    categoryExplicit,
  };
}
