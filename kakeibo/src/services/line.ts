import type { QuickReplyItem } from '../builders/quickreply';

const LINE_API_BASE = 'https://api.line.me/v2/bot';

type LineMessage = Record<string, unknown>;

function lineHeaders(accessToken: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${accessToken}`,
  };
}

function withQuickReply(message: LineMessage, items?: QuickReplyItem[]): LineMessage {
  if (!items || items.length === 0) return message;
  return { ...message, quickReply: { items } };
}

async function sendReply(
  replyToken: string,
  messages: LineMessage[],
  accessToken: string,
): Promise<void> {
  const res = await fetch(`${LINE_API_BASE}/message/reply`, {
    method: 'POST',
    headers: lineHeaders(accessToken),
    body: JSON.stringify({ replyToken, messages }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`LINE reply error: ${res.status} ${err}`);
  }
}

async function sendPush(
  userId: string,
  messages: LineMessage[],
  accessToken: string,
): Promise<void> {
  const res = await fetch(`${LINE_API_BASE}/message/push`, {
    method: 'POST',
    headers: lineHeaders(accessToken),
    body: JSON.stringify({ to: userId, messages }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`LINE push error: ${res.status} ${err}`);
  }
}

export async function replyMessage(
  replyToken: string,
  text: string,
  accessToken: string,
  quickReplyItems?: QuickReplyItem[],
): Promise<void> {
  const msg = withQuickReply({ type: 'text', text }, quickReplyItems);
  await sendReply(replyToken, [msg], accessToken);
}

export async function replyFlex(
  replyToken: string,
  altText: string,
  contents: object,
  accessToken: string,
  quickReplyItems?: QuickReplyItem[],
): Promise<void> {
  const msg = withQuickReply({ type: 'flex', altText, contents }, quickReplyItems);
  await sendReply(replyToken, [msg], accessToken);
}

export async function pushMessage(
  userId: string,
  text: string,
  accessToken: string,
): Promise<void> {
  await sendPush(userId, [{ type: 'text', text }], accessToken);
}

export async function pushFlex(
  userId: string,
  altText: string,
  contents: object,
  accessToken: string,
): Promise<void> {
  await sendPush(userId, [{ type: 'flex', altText, contents }], accessToken);
}

export async function getUserProfile(userId: string, accessToken: string): Promise<string> {
  const res = await fetch(`${LINE_API_BASE}/profile/${userId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return userId;
  const data = (await res.json()) as { displayName?: string };
  return data.displayName ?? userId;
}

export async function getImageContent(
  messageId: string,
  accessToken: string,
): Promise<ArrayBuffer> {
  const res = await fetch(`${LINE_API_BASE}/message/${messageId}/content`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`LINE Content API error: ${res.status}`);
  return res.arrayBuffer();
}
