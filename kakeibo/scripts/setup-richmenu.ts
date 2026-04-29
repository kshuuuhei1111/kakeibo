/**
 * LINE リッチメニューセットアップスクリプト
 * 実行: npx tsx scripts/setup-richmenu.ts
 *
 * 事前準備:
 * 1. .dev.vars に LINE_CHANNEL_ACCESS_TOKEN を設定
 * 2. 1920x843px または 2500x1686px のメニュー画像を用意して
 *    scripts/richmenu-image.jpg として配置する（任意）
 */

const ACCESS_TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN ?? '';
const LINE_API = 'https://api.line.me/v2/bot';

async function main() {
  if (!ACCESS_TOKEN) {
    console.error('LINE_CHANNEL_ACCESS_TOKEN が未設定です。');
    console.error('export LINE_CHANNEL_ACCESS_TOKEN=xxx を実行してから再試行してください。');
    process.exit(1);
  }

  // 1. リッチメニュー作成
  const richMenu = {
    size: { width: 2500, height: 1686 },
    selected: true,
    name: '家計簿メニュー',
    chatBarText: 'メニュー',
    areas: [
      // 1行目: 支出登録 | 収入登録
      {
        bounds: { x: 0, y: 0, width: 1250, height: 562 },
        action: { type: 'postback', label: '💰 支出登録', data: 'action=expense', displayText: '支出登録' },
      },
      {
        bounds: { x: 1250, y: 0, width: 1250, height: 562 },
        action: { type: 'postback', label: '💴 収入登録', data: 'action=income', displayText: '収入登録' },
      },
      // 2行目: レシート | 今月集計
      {
        bounds: { x: 0, y: 562, width: 1250, height: 562 },
        action: { type: 'postback', label: '📷 レシート', data: 'action=receipt', displayText: 'レシート撮影' },
      },
      {
        bounds: { x: 1250, y: 562, width: 1250, height: 562 },
        action: { type: 'postback', label: '📊 今月集計', data: 'action=monthly', displayText: '今月の集計' },
      },
      // 3行目: 履歴 | 先月
      {
        bounds: { x: 0, y: 1124, width: 1250, height: 562 },
        action: { type: 'postback', label: '📋 履歴', data: 'action=history', displayText: '直近の履歴' },
      },
      {
        bounds: { x: 1250, y: 1124, width: 1250, height: 562 },
        action: { type: 'postback', label: '📅 先月', data: 'action=lastmonth', displayText: '先月の集計' },
      },
    ],
  };

  console.log('1. リッチメニューを作成中...');
  const createRes = await fetch(`${LINE_API}/richmenu`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ACCESS_TOKEN}`,
    },
    body: JSON.stringify(richMenu),
  });

  if (!createRes.ok) {
    const err = await createRes.text();
    console.error('リッチメニュー作成失敗:', err);
    process.exit(1);
  }

  const { richMenuId } = (await createRes.json()) as { richMenuId: string };
  console.log(`✅ リッチメニュー作成完了: ${richMenuId}`);

  // 2. デフォルトリッチメニューに設定
  console.log('2. デフォルトメニューに設定中...');
  const setDefaultRes = await fetch(`${LINE_API}/user/all/richmenu/${richMenuId}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
  });

  if (!setDefaultRes.ok) {
    const err = await setDefaultRes.text();
    console.error('デフォルト設定失敗:', err);
    process.exit(1);
  }
  console.log('✅ デフォルトリッチメニュー設定完了');

  console.log(`
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✅ セットアップ完了！ richMenuId: ${richMenuId}

【次のステップ: メニュー画像のアップロード】
1920×843 or 2500×1686px の画像を用意して以下を実行:

curl -v -X POST \\
  https://api-data.line.me/v2/bot/richmenu/${richMenuId}/content \\
  -H "Authorization: Bearer $LINE_CHANNEL_ACCESS_TOKEN" \\
  -H "Content-Type: image/jpeg" \\
  --data-binary @scripts/richmenu-image.jpg

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  `);
}

main().catch(console.error);
