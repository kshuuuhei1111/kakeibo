import { CATEGORIES } from '../types';
import type { PendingExpense, MonthlySummary, Category } from '../types';
import type { RecentExpenseItem } from '../services/notion';

const CATEGORY_ICONS: Record<string, string> = {
  食費: '🍽', 日用品: '🏠', 交通費: '🚃', 外食: '🍴',
  医療費: '💊', 娯楽: '🎮', 光熱費: '💡', 通信費: '📱', その他: '📦',
};

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

function dateLabel(dateStr: string): string {
  const d = new Date(dateStr);
  return `${d.getUTCFullYear()}/${d.getUTCMonth() + 1}/${d.getUTCDate()}（${WEEKDAYS[d.getUTCDay()]}）`;
}

function row(label: string, value: string): object {
  return {
    type: 'box',
    layout: 'baseline',
    spacing: 'sm',
    contents: [
      { type: 'text', text: label, color: '#888888', size: 'sm', flex: 3 },
      { type: 'text', text: value, size: 'sm', flex: 7, wrap: true, color: '#333333' },
    ],
  };
}

/** カテゴリ選択 Flex（支出登録フロー STEP1） */
export function buildCategorySelectFlex(): object {
  // 最後の「その他」を除いた8カテゴリを2列ずつ並べる
  const mainCats = CATEGORIES.slice(0, -1);
  const lastCat = CATEGORIES[CATEGORIES.length - 1];

  const rows: object[] = [];
  for (let i = 0; i < mainCats.length; i += 2) {
    const pair = mainCats.slice(i, i + 2);
    rows.push({
      type: 'box',
      layout: 'horizontal',
      spacing: 'sm',
      contents: pair.map((cat) => ({
        type: 'button',
        style: 'primary',
        color: '#06C755',
        height: 'md',
        flex: 1,
        adjustMode: 'shrink-to-fit',
        action: {
          type: 'postback',
          label: `${CATEGORY_ICONS[cat] ?? ''} ${cat}`,
          data: `action=select_category&cat=${encodeURIComponent(cat)}`,
          displayText: cat,
        },
      })),
    });
  }

  // 「その他」は横幅いっぱい
  rows.push({
    type: 'button',
    style: 'primary',
    color: '#038a38',
    height: 'md',
    adjustMode: 'shrink-to-fit',
    action: {
      type: 'postback',
      label: `${CATEGORY_ICONS[lastCat] ?? ''} ${lastCat}`,
      data: `action=select_category&cat=${encodeURIComponent(lastCat)}`,
      displayText: lastCat,
    },
  });

  return {
    type: 'bubble',
    size: 'giga',
    header: {
      type: 'box',
      layout: 'vertical',
      paddingAll: 'lg',
      backgroundColor: '#06C755',
      contents: [
        { type: 'text', text: '💰 カテゴリを選んでください', color: '#ffffff', size: 'lg', weight: 'bold', align: 'center' },
      ],
    },
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: 'md',
      contents: rows,
    },
  };
}

/** 確認メッセージ Flex（登録前の確認） */
export function buildConfirmFlex(expense: PendingExpense, forOcr = false): object {
  const rows: object[] = [];

  if (expense.memo) rows.push(row('📝 名前', expense.memo));
  rows.push(row('💴 金額', `¥${expense.amount.toLocaleString()}`));
  if (expense.type === 'expense') rows.push(row('🏷️ カテゴリ', expense.category));
  if (expense.date) rows.push(row('📅 日付', dateLabel(expense.date)));
  if (expense.store) rows.push(row('🏪 店名', expense.store));
  if (expense.registeredBy) rows.push(row('👤 登録者', expense.registeredBy));

  const footerButtons: object[] = [
    {
      type: 'button',
      style: 'primary',
      height: 'sm',
      action: { type: 'postback', label: '✅ 登録する', data: 'action=confirm', displayText: '登録する' },
    },
  ];
  if (forOcr) {
    footerButtons.push({
      type: 'button',
      style: 'secondary',
      height: 'sm',
      action: { type: 'postback', label: '✏️ カテゴリ変更', data: 'action=change_category', displayText: 'カテゴリ変更' },
    });
  }
  footerButtons.push({
    type: 'button',
    style: 'secondary',
    height: 'sm',
    action: { type: 'postback', label: '❌ キャンセル', data: 'action=cancel', displayText: 'キャンセル' },
  });

  return {
    type: 'bubble',
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      contents: [
        { type: 'text', text: '📋 登録内容を確認', weight: 'bold', size: 'md', color: '#333333' },
        { type: 'separator', margin: 'sm' },
        ...rows,
      ],
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      contents: footerButtons,
    },
  };
}

/** 登録完了 Flex（店名・メモ追加ボタン付き） */
export function buildCompleteFlex(expense: PendingExpense, notionPageId: string): object {
  const isIncome = expense.type === 'income';
  const rows: object[] = [row('📅 日付', expense.date ? dateLabel(expense.date) : '—')];
  if (expense.memo) rows.push(row('📝 名前', expense.memo));
  if (!isIncome) rows.push(row('🏷️ カテゴリ', expense.category));
  rows.push(row('💴 金額', `¥${expense.amount.toLocaleString()}`));
  if (expense.store) rows.push(row('🏪 店名', expense.store));
  if (expense.registeredBy) rows.push(row('👤 登録者', expense.registeredBy));

  const encodedPageId = encodeURIComponent(notionPageId);

  return {
    type: 'bubble',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: isIncome ? '#1a73e8' : '#1DB446',
      paddingAll: 'md',
      contents: [
        { type: 'text', text: '✅ 登録完了', color: '#ffffff', weight: 'bold', size: 'lg' },
      ],
    },
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      contents: rows,
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      contents: [
        {
          type: 'button',
          style: 'secondary',
          height: 'sm',
          action: {
            type: 'postback',
            label: '🏪 店名を追加',
            data: `action=add_store&pageId=${encodedPageId}`,
            displayText: '店名を追加',
          },
        },
        {
          type: 'button',
          style: 'secondary',
          height: 'sm',
          action: {
            type: 'postback',
            label: '📎 メモを追加',
            data: `action=add_memo&pageId=${encodedPageId}`,
            displayText: 'メモを追加',
          },
        },
      ],
    },
  };
}

/** 月次集計 Flex */
export function buildMonthlySummaryFlex(summary: MonthlySummary): object {
  const [, m] = summary.month.split('-');
  const expenseRows = (Object.entries(summary.byCategory) as [Category, number][])
    .filter(([, v]) => v > 0)
    .map(([cat, val]) =>
      row(`${CATEGORY_ICONS[cat] ?? '・'} ${cat}`, `¥${val.toLocaleString()}`),
    );

  const balance = summary.totalIncome - summary.total;
  const balanceStr = balance >= 0 ? `+¥${balance.toLocaleString()}` : `-¥${Math.abs(balance).toLocaleString()}`;

  const contents: object[] = [
    { type: 'text', text: `📊 ${m}月の家計まとめ`, weight: 'bold', size: 'lg', color: '#333333' },
    { type: 'separator', margin: 'sm' },
    ...expenseRows,
  ];

  if (summary.totalIncome > 0) {
    contents.push({ type: 'separator', margin: 'sm' });
    contents.push(row('💰 収入', `¥${summary.totalIncome.toLocaleString()}`));
    contents.push({ type: 'separator', margin: 'sm' });
    contents.push({
      type: 'box', layout: 'baseline', spacing: 'sm',
      contents: [
        { type: 'text', text: '収支', color: '#888888', size: 'sm', flex: 3 },
        { type: 'text', text: balanceStr, size: 'md', flex: 7, weight: 'bold', color: balance >= 0 ? '#1DB446' : '#e74c3c' },
      ],
    });
  }

  contents.push({ type: 'separator', margin: 'sm' });
  contents.push(row('💰 支出合計', `¥${summary.total.toLocaleString()}`));

  return {
    type: 'bubble',
    body: { type: 'box', layout: 'vertical', spacing: 'sm', contents },
  };
}

/** 履歴カルーセル Flex */
export function buildHistoryCarousel(items: RecentExpenseItem[]): object {
  if (items.length === 0) {
    return {
      type: 'bubble',
      body: {
        type: 'box', layout: 'vertical',
        contents: [{ type: 'text', text: '📋 登録データがありません', color: '#888888' }],
      },
    };
  }

  const bubbles = items.map((item) => ({
    type: 'bubble',
    size: 'micro',
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'xs',
      paddingAll: 'md',
      contents: [
        {
          type: 'text',
          text: `${CATEGORY_ICONS[item.category] ?? '・'} ${item.category}`,
          weight: 'bold',
          size: 'sm',
          color: '#333333',
        },
        {
          type: 'text',
          text: item.store || item.memo || '（メモなし）',
          size: 'xs',
          color: '#888888',
          wrap: true,
        },
        {
          type: 'box',
          layout: 'horizontal',
          contents: [
            { type: 'text', text: dateLabel(item.date), size: 'xs', color: '#aaaaaa', flex: 1 },
            { type: 'text', text: `¥${item.amount.toLocaleString()}`, size: 'sm', weight: 'bold', align: 'end', flex: 1 },
          ],
        },
      ],
    },
  }));

  return { type: 'carousel', contents: bubbles };
}
