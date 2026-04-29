import type { Context } from 'hono';
import type { Env, LineEvent, LineMessageEvent, LinePostbackEvent, LineWebhookBody } from '../types';
import { handleTextMessage } from './text';
import { handleImageMessage } from './image';
import { handlePostback } from './postback';

async function verifyLineSignature(
  body: string,
  signature: string,
  channelSecret: string,
): Promise<boolean> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(channelSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signatureBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(body));
  const computed = btoa(String.fromCharCode(...new Uint8Array(signatureBuffer)));
  return computed === signature;
}

function isMessageEvent(event: LineEvent): event is LineMessageEvent {
  return event.type === 'message';
}

function isPostbackEvent(event: LineEvent): event is LinePostbackEvent {
  return event.type === 'postback';
}

export async function handleWebhook(c: Context<{ Bindings: Env }>): Promise<Response> {
  const signature = c.req.header('x-line-signature') ?? '';
  const rawBody = await c.req.text();

  const isValid = await verifyLineSignature(rawBody, signature, c.env.LINE_CHANNEL_SECRET);
  if (!isValid) return c.text('Unauthorized', 401);

  const body = JSON.parse(rawBody) as LineWebhookBody;
  const ctx = c.executionCtx;

  await Promise.all(
    body.events.map((event) => {
      if (isMessageEvent(event)) {
        if (event.message.type === 'text') return handleTextMessage(event, c.env, ctx).catch(console.error);
        if (event.message.type === 'image') return handleImageMessage(event, c.env, ctx).catch(console.error);
      } else if (isPostbackEvent(event)) {
        return handlePostback(event, c.env, ctx).catch(console.error);
      }
      return Promise.resolve();
    }),
  );

  return c.text('OK', 200);
}
