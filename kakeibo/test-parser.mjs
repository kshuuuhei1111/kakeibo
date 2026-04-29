/**
 * パーサー単体テスト - Node.js で直接実行可能
 * 実行: node test-parser.mjs
 *
 * wrangler / npm install 不要
 */

// ===== types/index.ts から定数を移植 =====
const CATEGORIES = [
  '食費', '日用品', '交通費', '外食', '医療費', '娯楽', '光熱費', '通信費', 'その他',
];
const CATEGORY_SET = new Set(CATEGORIES);

// ===== parsers/expense.ts のロジックを移植 =====
function findCategory(token) {
  if (CATEGORY_SET.has(token)) return token;
  return CATEGORIES.find((c) => c.includes(token) || token.includes(c)) ?? null;
}

function toDateString(date) {
  return date.toISOString().split('T')[0];
}

function parseDate(token, today) {
  if (token === '今日') return toDateString(today);
  if (token === '昨日') {
    const d = new Date(today);
    d.setDate(d.getDate() - 1);
    return toDateString(d);
  }
  const mdMatch = token.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (mdMatch) {
    const month = mdMatch[1].padStart(2, '0');
    const day   = mdMatch[2].padStart(2, '0');
    return `${today.getFullYear()}-${month}-${day}`;
  }
  return null;
}

function parseExpenseText(text, today) {
  const trimmed = text.trim();
  if (trimmed === '履歴') return { type: 'command', command: 'history' };
  if (trimmed === '今月') return { type: 'command', command: 'monthly' };

  const tokens = trimmed.split(/\s+/);
  let amount   = null;
  let category = 'その他';
  let memo     = '';
  let date     = toDateString(today);
  const remaining = [];

  for (const token of tokens) {
    if (/^\d+$/.test(token) && amount === null) {
      amount = parseInt(token, 10);
      continue;
    }
    const matched = findCategory(token);
    if (matched) { category = matched; continue; }
    const parsedDate = parseDate(token, today);
    if (parsedDate) { date = parsedDate; continue; }
    remaining.push(token);
  }

  if (amount === null) return { type: 'unknown' };
  if (remaining.length > 0) memo = remaining.join(' ');

  return { type: 'expense', expense: { amount, category, store: '', memo, date } };
}

// ===== テストケース =====
const TODAY = new Date('2026-03-23T12:00:00Z');

const tests = [
  // [入力, 期待するチェック関数]
  ['1500',            (r) => r.type === 'expense' && r.expense.amount === 1500    && r.expense.category === 'その他' && r.expense.memo === ''],
  ['食費 1280',        (r) => r.type === 'expense' && r.expense.amount === 1280    && r.expense.category === '食費'  && r.expense.memo === ''],
  ['昼食 850 食費',    (r) => r.type === 'expense' && r.expense.amount === 850     && r.expense.category === '食費'  && r.expense.memo === '昼食'],
  ['昨日 食費 1280',   (r) => r.type === 'expense' && r.expense.amount === 1280    && r.expense.category === '食費'  && r.expense.date === '2026-03-22'],
  ['3/20 交通費 240',  (r) => r.type === 'expense' && r.expense.amount === 240     && r.expense.category === '交通費' && r.expense.date === '2026-03-20'],
  ['今日 日用品 500',  (r) => r.type === 'expense' && r.expense.amount === 500     && r.expense.category === '日用品' && r.expense.date === '2026-03-23'],
  ['娯楽 3000',        (r) => r.type === 'expense' && r.expense.category === '娯楽'],
  ['食 1000',          (r) => r.type === 'expense' && r.expense.category === '食費'],  // 部分一致
  ['履歴',             (r) => r.type === 'command' && r.command === 'history'],
  ['今月',             (r) => r.type === 'command' && r.command === 'monthly'],
  ['あいうえお',       (r) => r.type === 'unknown'],
];

// ===== 実行 =====
let passed = 0;
let failed = 0;

console.log('=== テキストパーサー 動作確認 ===\n');

for (const [input, check] of tests) {
  const result = parseExpenseText(input, TODAY);
  const ok = check(result);
  const mark = ok ? '✅' : '❌';
  console.log(`${mark} 「${input}」`);
  console.log(`   → ${JSON.stringify(result)}`);
  if (!ok) {
    console.log(`   ^^^ FAILED`);
    failed++;
  } else {
    passed++;
  }
}

console.log(`\n=== 結果: ${passed} passed / ${failed} failed ===`);
if (failed > 0) process.exit(1);
