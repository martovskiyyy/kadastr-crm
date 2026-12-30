"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import {
  authenticate,
  createSession,
  destroySession,
  hashPassword,
  requireSession,
} from "@/lib/auth";
import {
  canAssign,
  canCreateOrder,
  canDeleteOrder,
  canEditOrder,
  canManageClients,
  canManageUsers,
} from "@/lib/permissions";
import type { OrderStatus, Role } from "@prisma/client";

export type ActionResult = { ok: true } | { ok: false; error: string };

export async function login(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const user = await authenticate(email, password);
  if (!user) {
    redirect("/?error=login");
  }
  await createSession(user);
  redirect("/");
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/");
}

export async function createOrder(formData: FormData): Promise<void> {
  const session = await requireSession();
  if (!canCreateOrder(session.role)) throw new Error("Нет прав");

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const clientId = String(formData.get("clientId") ?? "");

  if (!title || !clientId) throw new Error("Заполни название и клиента");

  const order = await prisma.order.create({
    data: {
      title,
      description,
      clientId,
      createdById: session.id,
    },
  });

  await prisma.orderHistory.create({
    data: {
      orderId: order.id,
      userId: session.id,
      action: "Создана заявка",
      toValue: "NEW",
    },
  });

  revalidatePath("/");
}

export async function updateOrder(formData: FormData): Promise<void> {
  const session = await requireSession();

  const id = String(formData.get("id") ?? "");
  const action = String(formData.get("action") ?? ""); // status | engineer | reviewer | archive

  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) throw new Error("Заявка не найдена");

  const isOwner = order.createdById === session.id;
  const isEngineer = order.engineerId === session.id;

  if (!canEditOrder(session.role, isOwner, isEngineer)) throw new Error("Нет прав");

  if (action === "status") {
    const status = String(formData.get("status") ?? "") as OrderStatus;
    await prisma.order.update({
      where: { id },
      data: {
        status,
        completedAt: status === "DONE" ? new Date() : order.completedAt,
      },
    });
    await prisma.orderHistory.create({
      data: {
        orderId: id,
        userId: session.id,
        action: "Смена статуса",
        fromValue: order.status,
        toValue: status,
      },
    });
  }

  if (action === "engineer") {
    if (!canAssign(session.role)) throw new Error("Нет прав");
    const engineerId = String(formData.get("engineerId") ?? "") || null;
    await prisma.order.update({
      where: { id },
      data: { engineerId, status: order.status === "NEW" ? "ASSIGNED" : order.status },
    });
    await prisma.orderHistory.create({
      data: {
        orderId: id,
        userId: session.id,
        action: "Назначен инженер",
        fromValue: order.engineerId,
        toValue: engineerId,
      },
    });
  }

  if (action === "reviewer") {
    if (!canAssign(session.role)) throw new Error("Нет прав");
    const reviewerId = String(formData.get("reviewerId") ?? "") || null;
    await prisma.order.update({
      where: { id },
      data: { reviewerId },
    });
    await prisma.orderHistory.create({
      data: {
        orderId: id,
        userId: session.id,
        action: "Назначен проверяющий",
        fromValue: order.reviewerId,
        toValue: reviewerId,
      },
    });
  }

  if (action === "archive") {
    const isArchived = String(formData.get("isArchived") ?? "") === "true";
    await prisma.order.update({ where: { id }, data: { isArchived } });
    await prisma.orderHistory.create({
      data: {
        orderId: id,
        userId: session.id,
        action: isArchived ? "В архив" : "Из архива",
        fromValue: String(order.isArchived),
        toValue: String(isArchived),
      },
    });
  }

  revalidatePath("/");
}

export async function deleteOrder(id: string): Promise<void> {
  const session = await requireSession();
  if (!canDeleteOrder(session.role)) throw new Error("Нет прав");
  await prisma.order.delete({ where: { id } });
  revalidatePath("/");
}

export async function createClient(formData: FormData): Promise<void> {
  const session = await requireSession();
  if (!canManageClients(session.role)) throw new Error("Нет прав");

  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim() || null;
  if (!name) throw new Error("Название клиента обязательно");

  await prisma.client.create({ data: { name, phone } });
  revalidatePath("/");
}

export async function createUser(formData: FormData): Promise<void> {
  const session = await requireSession();
  if (!canManageUsers(session.role)) throw new Error("Нет прав");

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const name = String(formData.get("name") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "ENGINEER") as Role;

  if (!email || !name || password.length < 6) {
    throw new Error("Проверь email, имя и пароль (минимум 6 символов)");
  }

  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) throw new Error("Email уже занят");

  await prisma.user.create({
    data: {
      email,
      name,
      password: await hashPassword(password),
      role,
    },
  });
  revalidatePath("/");
}

export async function deleteUser(id: string): Promise<void> {
  const session = await requireSession();
  if (!canManageUsers(session.role)) throw new Error("Нет прав");
  if (id === session.id) throw new Error("Нельзя удалить себя");

  const hasOrders = await prisma.order.count({ where: { createdById: id } });
  if (hasOrders > 0) throw new Error("У пользователя есть заявки — удаление запрещено");

  await prisma.user.delete({ where: { id } });
  revalidatePath("/");
}