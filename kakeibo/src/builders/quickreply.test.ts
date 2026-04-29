import { describe, it, expect } from 'vitest';
import { categoryQuickReply, buildAmountQuickReply, ocrConfirmQuickReply, textConfirmQuickReply } from './quickreply';
import { CATEGORIES } from '../types';

describe('categoryQuickReply', () => {
  it('全カテゴリ分の項目を返す', () => {
    const items = categoryQuickReply();
    expect(items).toHaveLength(CATEGORIES.length);
  });

  it('各アイテムが type:action を持つ', () => {
    const items = categoryQuickReply();
    for (const item of items) {
      expect(item.type).toBe('action');
      expect(item.action.type).toBe('postback');
    }
  });

  it('postback data に action=select_category が含まれる', () => {
    const items = categoryQuickReply();
    for (const item of items) {
      expect(item.action.data).toContain('action=select_category');
    }
  });

  it('label と displayText がカテゴリ名と一致', () => {
    const items = categoryQuickReply();
    CATEGORIES.forEach((cat, i) => {
      expect(items[i].action.label).toBe(cat);
      expect(items[i].action.displayText).toBe(cat);
    });
  });
});

describe('buildAmountQuickReply', () => {
  it('固定金額6件 + その他1件 = 7件', () => {
    expect(buildAmountQuickReply()).toHaveLength(7);
  });

  it('最後の項目は prompt_amount', () => {
    const items = buildAmountQuickReply();
    expect(items[items.length - 1].action.data).toBe('action=prompt_amount');
  });

  it('金額項目は select_amount を含む', () => {
    const items = buildAmountQuickReply();
    const amountItems = items.slice(0, -1);
    for (const item of amountItems) {
      expect(item.action.data).toContain('action=select_amount');
    }
  });
});

describe('ocrConfirmQuickReply', () => {
  it('3件（登録・カテゴリ変更・キャンセル）を返す', () => {
    expect(ocrConfirmQuickReply()).toHaveLength(3);
  });

  it('action=confirm を含む項目がある', () => {
    const items = ocrConfirmQuickReply();
    expect(items.some((i) => i.action.data === 'action=confirm')).toBe(true);
  });

  it('action=cancel を含む項目がある', () => {
    const items = ocrConfirmQuickReply();
    expect(items.some((i) => i.action.data === 'action=cancel')).toBe(true);
  });
});

describe('textConfirmQuickReply', () => {
  it('2件（登録・キャンセル）を返す', () => {
    expect(textConfirmQuickReply()).toHaveLength(2);
  });

  it('action=confirm を含む', () => {
    const items = textConfirmQuickReply();
    expect(items[0].action.data).toBe('action=confirm');
  });

  it('action=cancel を含む', () => {
    const items = textConfirmQuickReply();
    expect(items[1].action.data).toBe('action=cancel');
  });
});
