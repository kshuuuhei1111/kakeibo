import type { Env, Expense, MonthlySummary, Category } from '../types';
import { CATEGORIES } from '../types';

const NOTION_API_BASE = 'https://api.notion.com/v1';
const NOTION_VERSION = '2022-06-28';

export type RecentExpenseItem = {
  date: string;
  amount: number;
  category: string;
  store: string;
  memo: string;
  registeredBy: string;
  type: string;
};

type NotionPage = {
  properties: {
    金額: { number: number | null };
    種別: { select: { name: string } | null };
    店名: { rich_text: Array<{ plain_text: string }> };
    メモ: { rich_text: Array<{ plain_text: string }> };
    日付: { date: { start: string } | null };
    登録者: { rich_text: Array<{ plain_text: string }> };
  };
};

type NotionQueryResponse = {
  results: NotionPage[];
  has_more: boolean;
  next_cursor: string | null;
};

function notionHeaders(env: Env): Record<string, string> {
  return {
    Authorization: `Bearer ${env.NOTION_API_KEY}`,
    'Notion-Version': NOTION_VERSION,
    'Content-Type': 'application/json',
  };
}

async function checkResponse(res: Response, context: string): Promise<void> {
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Notion ${context} error: ${res.status} ${err}`);
  }
}

export async function saveExpense(expense: Expense, env: Env): Promise<string> {
  const properties: Record<string, unknown> = {
    金額: { number: expense.amount },
    種別: { select: { name: expense.category } },
    店名: { rich_text: [{ text: { content: expense.store } }] },
    メモ: { rich_text: [{ text: { content: expense.memo } }] },
    日付: { date: { start: expense.date } },
  };
  if (expense.registeredByNotionId) {
    properties['登録者'] = { people: [{ object: 'user', id: expense.registeredByNotionId }] };
  }
  const body = { parent: { database_id: env.NOTION_DATABASE_ID }, properties };

  const res = await fetch(`${NOTION_API_BASE}/pages`, {
    method: 'POST',
    headers: notionHeaders(env),
    body: JSON.stringify(body),
  });
  await checkResponse(res, 'save');
  const data = (await res.json()) as { id: string };
  return data.id;
}

export async function updateExpense(
  pageId: string,
  updates: { store?: string; memo?: string },
  env: Env,
): Promise<void> {
  const properties: Record<string, unknown> = {};
  if (updates.store !== undefined) {
    properties['店名'] = { rich_text: [{ text: { content: updates.store } }] };
  }
  if (updates.memo !== undefined) {
    properties['メモ'] = { rich_text: [{ text: { content: updates.memo } }] };
  }
  const res = await fetch(`${NOTION_API_BASE}/pages/${pageId}`, {
    method: 'PATCH',
    headers: notionHeaders(env),
    body: JSON.stringify({ properties }),
  });
  await checkResponse(res, 'update');
}

async function queryMonthlyPages(month: string, env: Env): Promise<NotionPage[]> {
  const [year, mon] = month.split('-').map(Number);
  const lastDay = new Date(year, mon, 0).getDate();
  const startDate = `${month}-01`;
  const endDate = `${month}-${String(lastDay).padStart(2, '0')}`;

  const pages: NotionPage[] = [];
  let cursor: string | null = null;
  do {
    const body: Record<string, unknown> = {
      filter: {
        and: [
          { property: '日付', date: { on_or_after: startDate } },
          { property: '日付', date: { on_or_before: endDate } },
        ],
      },
      page_size: 100,
    };
    if (cursor) body.start_cursor = cursor;
    const res = await fetch(`${NOTION_API_BASE}/databases/${env.NOTION_DATABASE_ID}/query`, {
      method: 'POST',
      headers: notionHeaders(env),
      body: JSON.stringify(body),
    });
    await checkResponse(res, 'query');
    const data = (await res.json()) as NotionQueryResponse;
    pages.push(...data.results);
    cursor = data.has_more ? data.next_cursor : null;
  } while (cursor);
  return pages;
}

export async function getMonthlySummary(month: string, env: Env): Promise<MonthlySummary> {
  const pages = await queryMonthlyPages(month, env);

  const byCategory: Partial<Record<Category, number>> = {};
  for (const cat of CATEGORIES) byCategory[cat] = 0;

  let total = 0;
  let totalIncome = 0;

  for (const page of pages) {
    const amount = page.properties.金額.number ?? 0;
    const rawCat = page.properties.種別.select?.name ?? 'その他';
    const cat = (CATEGORIES as readonly string[]).includes(rawCat) ? (rawCat as Category) : 'その他';
    total += amount;
    byCategory[cat] = (byCategory[cat] ?? 0) + amount;
  }

  return { month, total, totalIncome, byCategory };
}

export async function getRecentExpenses(env: Env, limit = 10): Promise<RecentExpenseItem[]> {
  const body = {
    sorts: [{ property: '日付', direction: 'descending' }],
    page_size: limit,
  };
  const res = await fetch(`${NOTION_API_BASE}/databases/${env.NOTION_DATABASE_ID}/query`, {
    method: 'POST',
    headers: notionHeaders(env),
    body: JSON.stringify(body),
  });
  await checkResponse(res, 'history');
  const data = (await res.json()) as NotionQueryResponse;
  return data.results.map((page) => ({
    date: page.properties.日付.date?.start ?? '',
    amount: page.properties.金額.number ?? 0,
    category: page.properties.種別.select?.name ?? 'その他',
    store: page.properties.店名.rich_text[0]?.plain_text ?? '',
    memo: page.properties.メモ.rich_text[0]?.plain_text ?? '',
    registeredBy: page.properties.登録者.rich_text[0]?.plain_text ?? '',
    type: 'expense',
  }));
}
