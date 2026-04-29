import { CATEGORIES, type Category, type GeminiResponse } from '../types';

const GEMINI_API_BASE =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

const CATEGORY_LIST = CATEGORIES.join(' / ');

const SYSTEM_INSTRUCTION = `あなたはレシート画像から情報を抽出するAIです。
以下の2ステップで処理してください。

ステップ1: レシートから事実のみを抽出します。
- 合計金額（税込）
- 店名・屋号
- 購入日付

ステップ2: 下記カテゴリ候補から最も適切なものを1つ選択します。
カテゴリ候補: ${CATEGORY_LIST}

出力ルール:
- 必ずJSONのみを返す（説明文・マークダウン・コードブロック一切不要）
- amount は数値（円）。読み取れない場合は 0
- date は YYYY-MM-DD 形式。読み取れない場合は今日の日付を使用
- store は店名の文字列。読み取れない場合は空文字
- memo は主要な商品名など補足情報。特になければ空文字

出力フォーマット（このJSONのみ）:
{"amount":1280,"store":"セブンイレブン渋谷店","category":"食費","date":"2025-03-21","memo":""}`;

type GeminiApiResponse = {
  candidates: Array<{
    content: { parts: Array<{ text: string }> };
  }>;
};

function validateAndNormalizeResponse(raw: unknown): GeminiResponse {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('Invalid Gemini response: not an object');
  }
  const obj = raw as Record<string, unknown>;

  const amount = typeof obj.amount === 'number' ? obj.amount : 0;
  const store = typeof obj.store === 'string' ? obj.store : '';
  const memo = typeof obj.memo === 'string' ? obj.memo : '';
  const date = typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date)
    ? obj.date
    : new Date().toISOString().split('T')[0];

  // カテゴリは候補に含まれない場合「その他」にフォールバック
  const rawCategory = typeof obj.category === 'string' ? obj.category : '';
  const category: Category = (CATEGORIES as readonly string[]).includes(rawCategory)
    ? (rawCategory as Category)
    : 'その他';

  return { amount, store, category, date, memo };
}

function detectMimeType(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer, 0, 4);
  // PNG: 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'image/png';
  // GIF: 47 49 46
  if (bytes[0] === 0x47 && bytes[1] === 0x49) return 'image/gif';
  // WebP: 52 49 46 46
  if (bytes[0] === 0x52 && bytes[1] === 0x49) return 'image/webp';
  // JPEG: FF D8
  return 'image/jpeg';
}

function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function analyzeReceipt(
  imageBuffer: ArrayBuffer,
  apiKey: string,
  today: string, // YYYY-MM-DD
): Promise<GeminiResponse> {
  const base64Image = bufferToBase64(imageBuffer);
  const mimeType = detectMimeType(imageBuffer);

  const body = {
    systemInstruction: {
      parts: [{ text: SYSTEM_INSTRUCTION }],
    },
    contents: [
      {
        role: 'user',
        parts: [
          { text: `このレシートから情報を抽出してください。今日の日付は ${today} です。` },
          {
            inlineData: {
              mimeType,
              data: base64Image,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
    },
  };

  const res = await fetch(`${GEMINI_API_BASE}?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error: ${res.status} ${errText}`);
  }

  const data = (await res.json()) as GeminiApiResponse;
  const text = data.candidates[0]?.content?.parts[0]?.text ?? '';

  const parsed: unknown = JSON.parse(text);
  return validateAndNormalizeResponse(parsed);
}
