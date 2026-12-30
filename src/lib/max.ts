const MAX_API = "https://botapi.max.ru";

export async function sendMaxMessage(text: string, chatId?: string | null): Promise<void> {
  const token = process.env.MAX_BOT_TOKEN;
  const target = chatId ?? process.env.MAX_CHAT_ID;

  if (!token || !target) return;

  try {
    const res = await fetch(`${MAX_API}/messages?access_token=${encodeURIComponent(token)}&chat_id=${encodeURIComponent(target)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error("MAX send failed:", res.status, await res.text());
    }
  } catch (e) {
    console.error("MAX send error:", e);
  }
}

export function maxClientLink(clientId: string): string {
  const base = process.env.MAX_BOT_LINK ?? "";
  return `${base}?start=client_${clientId}`;
}

export function maxUserLink(userId: string): string {
  const base = process.env.MAX_BOT_LINK ?? "";
  return `${base}?start=user_${userId}`;
}