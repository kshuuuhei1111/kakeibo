import { describe, it, expect } from 'vitest';
import { parseDate, parseExpenseText } from './expense';

const TODAY = new Date('2026-04-29T00:00:00Z');

describe('parseDate', () => {
  it('今日 → 今日の日付', () => {
    expect(parseDate('今日', TODAY)).toBe('2026-04-29');
  });

  it('昨日 → 前日の日付', () => {
    expect(parseDate('昨日', TODAY)).toBe('2026-04-28');
  });

  it('MM/DD形式 → 当年の日付', () => {
    expect(parseDate('3/5', TODAY)).toBe('2026-03-05');
  });

  it('1桁の月日もゼロ埋め', () => {
    expect(parseDate('1/1', TODAY)).toBe('2026-01-01');
  });

  it('マッチしない文字列 → null', () => {
    expect(parseDate('食費', TODAY)).toBeNull();
  });
});

describe('parseExpenseText - コマンド', () => {
  it('履歴 → command:history', () => {
    expect(parseExpenseText('履歴', TODAY)).toEqual({ type: 'command', command: 'history' });
  });

  it('今月 → command:monthly', () => {
    expect(parseExpenseText('今月', TODAY)).toEqual({ type: 'command', command: 'monthly' });
  });

  it('先月 → command:lastmonth', () => {
    expect(parseExpenseText('先月', TODAY)).toEqual({ type: 'command', command: 'lastmonth' });
  });
});

describe('parseExpenseText - 支出', () => {
  it('金額のみ → expense・カテゴリなし', () => {
    const result = parseExpenseText('1280', TODAY);
    expect(result.type).toBe('expense');
    if (result.type !== 'expense') return;
    expect(result.expense.amount).toBe(1280);
    expect(result.expense.category).toBe('その他');
    expect(result.categoryExplicit).toBe(false);
  });

  it('カテゴリ + 金額', () => {
    const result = parseExpenseText('食費 1280', TODAY);
    expect(result.type).toBe('expense');
    if (result.type !== 'expense') return;
    expect(result.expense.amount).toBe(1280);
    expect(result.expense.category).toBe('食費');
    expect(result.categoryExplicit).toBe(true);
  });

  it('メモ + 金額 + カテゴリ（順不同）', () => {
    const result = parseExpenseText('昼食 1280 食費', TODAY);
    expect(result.type).toBe('expense');
    if (result.type !== 'expense') return;
    expect(result.expense.amount).toBe(1280);
    expect(result.expense.category).toBe('食費');
    expect(result.expense.memo).toBe('昼食');
  });

  it('日付指定（昨日）', () => {
    const result = parseExpenseText('昨日 食費 1280', TODAY);
    expect(result.type).toBe('expense');
    if (result.type !== 'expense') return;
    expect(result.expense.date).toBe('2026-04-28');
  });

  it('日付指定（MM/DD）', () => {
    const result = parseExpenseText('4/1 食費 500', TODAY);
    expect(result.type).toBe('expense');
    if (result.type !== 'expense') return;
    expect(result.expense.date).toBe('2026-04-01');
  });

  it('日付なし → 今日の日付', () => {
    const result = parseExpenseText('食費 500', TODAY);
    expect(result.type).toBe('expense');
    if (result.type !== 'expense') return;
    expect(result.expense.date).toBe('2026-04-29');
  });

  it('カテゴリ部分一致（交通）→ 交通費', () => {
    const result = parseExpenseText('交通 500', TODAY);
    expect(result.type).toBe('expense');
    if (result.type !== 'expense') return;
    expect(result.expense.category).toBe('交通費');
  });

  it('全カテゴリが認識される', () => {
    const cats = ['食費', '日用品', '交通費', '外食', '医療費', '娯楽', '光熱費', '通信費', 'その他'];
    for (const cat of cats) {
      const result = parseExpenseText(`${cat} 100`, TODAY);
      expect(result.type).toBe('expense');
      if (result.type !== 'expense') return;
      expect(result.expense.category).toBe(cat);
    }
  });

  it('金額なし → unknown', () => {
    expect(parseExpenseText('食費', TODAY)).toEqual({ type: 'unknown' });
  });

  it('空文字列 → unknown', () => {
    expect(parseExpenseText('', TODAY)).toEqual({ type: 'unknown' });
  });

  it('0円 → expense（金額0）', () => {
    const result = parseExpenseText('食費 0', TODAY);
    expect(result.type).toBe('expense');
    if (result.type !== 'expense') return;
    expect(result.expense.amount).toBe(0);
  });

  it('前後の空白を無視', () => {
    const result = parseExpenseText('  食費 1280  ', TODAY);
    expect(result.type).toBe('expense');
    if (result.type !== 'expense') return;
    expect(result.expense.amount).toBe(1280);
  });
});

describe('parseExpenseText - 収入', () => {
  it('収入 + 金額', () => {
    const result = parseExpenseText('収入 250000', TODAY);
    expect(result).toEqual({
      type: 'income',
      amount: 250000,
      memo: '',
      date: '2026-04-29',
    });
  });

  it('給料キーワード', () => {
    const result = parseExpenseText('給料 250000', TODAY);
    expect(result.type).toBe('income');
    if (result.type !== 'income') return;
    expect(result.amount).toBe(250000);
  });

  it('ボーナスキーワード', () => {
    const result = parseExpenseText('ボーナス 500000', TODAY);
    expect(result.type).toBe('income');
    if (result.type !== 'income') return;
    expect(result.amount).toBe(500000);
  });

  it('収入 + 日付指定', () => {
    const result = parseExpenseText('昨日 収入 250000', TODAY);
    expect(result.type).toBe('income');
    if (result.type !== 'income') return;
    expect(result.date).toBe('2026-04-28');
  });

  it('収入 + メモ', () => {
    const result = parseExpenseText('収入 250000 4月分', TODAY);
    expect(result.type).toBe('income');
    if (result.type !== 'income') return;
    expect(result.memo).toBe('4月分');
  });
});
