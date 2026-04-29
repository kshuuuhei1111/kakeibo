import { CATEGORIES } from '../types';

export type QuickReplyItem = {
  type: 'action';
  action: {
    type: 'postback';
    label: string;
    data: string;
    displayText: string;
  };
};

/** カテゴリ選択クイックリプライ */
export function categoryQuickReply(): QuickReplyItem[] {
  return CATEGORIES.map((cat) => ({
    type: 'action',
    action: {
      type: 'postback',
      label: cat,
      data: `action=select_category&cat=${encodeURIComponent(cat)}`,
      displayText: cat,
    },
  }));
}

/** 金額選択クイックリプライ（支出登録フロー STEP2） */
export function buildAmountQuickReply(): QuickReplyItem[] {
  const amounts = [500, 1000, 1500, 2000, 3000, 5000];
  const items: QuickReplyItem[] = amounts.map((amount) => ({
    type: 'action',
    action: {
      type: 'postback',
      label: `¥${amount.toLocaleString()}`,
      data: `action=select_amount&amount=${amount}`,
      displayText: `¥${amount.toLocaleString()}`,
    },
  }));
  items.push({
    type: 'action',
    action: {
      type: 'postback',
      label: 'その他',
      data: 'action=prompt_amount',
      displayText: '金額を入力',
    },
  });
  return items;
}

/** OCR確認クイックリプライ [登録する][カテゴリ変更][キャンセル] */
export function ocrConfirmQuickReply(): QuickReplyItem[] {
  return [
    {
      type: 'action',
      action: { type: 'postback', label: '✅ 登録する', data: 'action=confirm', displayText: '登録する' },
    },
    {
      type: 'action',
      action: { type: 'postback', label: '✏️ カテゴリ変更', data: 'action=change_category', displayText: 'カテゴリ変更' },
    },
    {
      type: 'action',
      action: { type: 'postback', label: '❌ キャンセル', data: 'action=cancel', displayText: 'キャンセル' },
    },
  ];
}

/** テキスト確認クイックリプライ [登録する][キャンセル] */
export function textConfirmQuickReply(): QuickReplyItem[] {
  return [
    {
      type: 'action',
      action: { type: 'postback', label: '✅ 登録する', data: 'action=confirm', displayText: '登録する' },
    },
    {
      type: 'action',
      action: { type: 'postback', label: '❌ キャンセル', data: 'action=cancel', displayText: 'キャンセル' },
    },
  ];
}
