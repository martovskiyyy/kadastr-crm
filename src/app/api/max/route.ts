import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function POST(req: Request) {
  // Проверка секрета вебхука
  const secret = req.headers.get("x-max-secret");
  if (process.env.MAX_WEBHOOK_SECRET && secret !== process.env.MAX_WEBHOOK_SECRET) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const update = body as {
    message?: {
      sender?: { user_id?: number | string };
      chat_id?: number | string;
      body?: { text?: string };
    };
  };

  const text = update.message?.body?.text?.trim() ?? "";
  const chatId = update.message?.chat_id;
  if (!chatId || !text) {
    return NextResponse.json({ ok: true });
  }

  // /start client_<id> или /start user_<id>
  const m = text.match(/^\/start\s+(client|user)_(\S+)/i);
  if (m) {
    const kind = m[1].toLowerCase();
    const id = m[2];

    if (kind === "client") {
      await prisma.client.update({ where: { id }, data: { maxChatId: String(chatId) } }).catch(() => null);
    } else {
      await prisma.user.update({ where: { id }, data: { maxChatId: String(chatId) } }).catch(() => null);
    }
  }

  return NextResponse.json({ ok: true });
}