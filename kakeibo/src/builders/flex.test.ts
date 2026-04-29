import { describe, it, expect } from 'vitest';
import {
  buildCategorySelectFlex,
  buildConfirmFlex,
  buildCompleteFlex,
  buildMonthlySummaryFlex,
  buildHistoryCarousel,
} from './flex';
import type { PendingExpense, MonthlySummary } from '../types';
import type { RecentExpenseItem } from '../services/notion';

const baseExpense: PendingExpense = {
  amount: 1280,
  category: '食費',
  store: '',
  memo: 'ランチ',
  date: '2026-04-29',
  type: 'expense',
  registeredBy: 'テストユーザー',
};

describe('buildCategorySelectFlex', () => {
  it('bubble 型を返す', () => {
    const flex = buildCategorySelectFlex() as Record<string, unknown>;
    expect(flex.type).toBe('bubble');
  });

  it('size が giga', () => {
    const flex = buildCategorySelectFlex() as Record<string, unknown>;
    expect(flex.size).toBe('giga');
  });

  it('header と body を持つ', () => {
    const flex = buildCategorySelectFlex() as Record<string, unknown>;
    expect(flex.header).toBeDefined();
    expect(flex.body).toBeDefined();
  });
});

describe('buildConfirmFlex', () => {
  it('bubble 型を返す', () => {
    const flex = buildConfirmFlex(baseExpense) as Record<string, unknown>;
    expect(flex.type).toBe('bubble');
  });

  it('body と footer を持つ', () => {
    const flex = buildConfirmFlex(baseExpense) as Record<string, unknown>;
    expect(flex.body).toBeDefined();
    expect(flex.footer).toBeDefined();
  });

  it('forOcr=false のとき footer が2ボタン（登録・キャンセル）', () => {
    const flex = buildConfirmFlex(baseExpense, false) as any;
    expect(flex.footer.contents).toHaveLength(2);
  });

  it('forOcr=true のとき footer が3ボタン（登録・カテゴリ変更・キャンセル）', () => {
    const flex = buildConfirmFlex(baseExpense, true) as any;
    expect(flex.footer.contents).toHaveLength(3);
  });

  it('収入タイプはカテゴリ行を含まない（expense.type=income）', () => {
    const incomeExpense: PendingExpense = { ...baseExpense, type: 'income', category: 'その他' };
    const flex = buildConfirmFlex(incomeExpense) as any;
    const rows: any[] = flex.body.contents;
    const texts = rows.flatMap((r: any) =>
      r.contents ? r.contents.map((c: any) => c.text ?? '') : [r.text ?? ''],
    );
    expect(texts.some((t) => t.includes('カテゴリ'))).toBe(false);
  });
});

describe('buildCompleteFlex', () => {
  it('bubble 型を返す', () => {
    const flex = buildCompleteFlex(baseExpense, 'page-id-123') as Record<string, unknown>;
    expect(flex.type).toBe('bubble');
  });

  it('footer に store・memo ボタンを含む', () => {
    const flex = buildCompleteFlex(baseExpense, 'page-id-123') as any;
    const dataValues: string[] = flex.footer.contents.map((b: any) => b.action.data as string);
    expect(dataValues.some((d) => d.includes('action=add_store'))).toBe(true);
    expect(dataValues.some((d) => d.includes('action=add_memo'))).toBe(true);
  });

  it('収入のとき header が青色', () => {
    const incomeExpense: PendingExpense = { ...baseExpense, type: 'income' };
    const flex = buildCompleteFlex(incomeExpense, 'page-id') as any;
    expect(flex.header.backgroundColor).toBe('#1a73e8');
  });

  it('支出のとき header が緑色', () => {
    const flex = buildCompleteFlex(baseExpense, 'page-id') as any;
    expect(flex.header.backgroundColor).toBe('#1DB446');
  });
});

describe('buildMonthlySummaryFlex', () => {
  const summary: MonthlySummary = {
    month: '2026-04',
    total: 50000,
    totalIncome: 300000,
    byCategory: { 食費: 20000, 外食: 10000, 交通費: 5000 },
  };

  it('bubble 型を返す', () => {
    const flex = buildMonthlySummaryFlex(summary) as Record<string, unknown>;
    expect(flex.type).toBe('bubble');
  });

  it('収入が0のとき収支行を含まない', () => {
    const noIncome: MonthlySummary = { ...summary, totalIncome: 0 };
    const flex = buildMonthlySummaryFlex(noIncome) as any;
    const texts = flex.body.contents
      .filter((c: any) => c.contents)
      .flatMap((c: any) => c.contents.map((t: any) => t.text ?? ''));
    expect(texts.some((t: string) => t === '収支')).toBe(false);
  });

  it('収入がある場合は収支行を含む', () => {
    const flex = buildMonthlySummaryFlex(summary) as any;
    const texts = flex.body.contents
      .filter((c: any) => c.contents)
      .flatMap((c: any) => c.contents.map((t: any) => t.text ?? ''));
    expect(texts.some((t: string) => t === '収支')).toBe(true);
  });
});

describe('buildHistoryCarousel', () => {
  it('空配列のとき bubble を返す（データなし表示）', () => {
    const flex = buildHistoryCarousel([]) as Record<string, unknown>;
    expect(flex.type).toBe('bubble');
  });

  it('items があるとき carousel を返す', () => {
    const items: RecentExpenseItem[] = [
      { amount: 1000, category: '食費', store: 'セブン', memo: '', date: '2026-04-29', registeredBy: 'A', type: 'expense' },
      { amount: 500, category: '交通費', store: '', memo: 'バス', date: '2026-04-28', registeredBy: 'B', type: 'expense' },
    ];
    const flex = buildHistoryCarousel(items) as Record<string, unknown>;
    expect(flex.type).toBe('carousel');
  });

  it('carousel の bubbles 数がitemsの件数と一致', () => {
    const items: RecentExpenseItem[] = [
      { amount: 1000, category: '食費', store: '', memo: '', date: '2026-04-29', registeredBy: 'A', type: 'expense' },
      { amount: 500, category: '外食', store: '', memo: '', date: '2026-04-28', registeredBy: 'A', type: 'expense' },
      { amount: 300, category: '交通費', store: '', memo: '', date: '2026-04-27', registeredBy: 'B', type: 'expense' },
    ];
    const flex = buildHistoryCarousel(items) as any;
    expect(flex.contents).toHaveLength(3);
  });
});
