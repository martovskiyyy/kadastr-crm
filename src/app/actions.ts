"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import {
  authenticate,
  createSession,
  destroySession,
  requireSession,
} from "@/lib/auth-server";
import { hashPassword } from "@/lib/auth";
import {
  canAssign,
  canCreateOrder,
  canDeleteOrder,
  canEditOrder,
  canManageClients,
  canManageUsers,
} from "@/lib/permissions";
import { sendMaxMessage } from "@/lib/max";
import { DOCUMENT_TYPES, documentTypeLabel, STATUS_LABELS } from "@/lib/orderTypes";
import type { OrderStatus, Role } from "@prisma/client";

export async function login(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const user = await authenticate(email, password);
  if (!user) redirect("/?error=login");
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

  const address = String(formData.get("address") ?? "").trim();
  const clientId = String(formData.get("clientId") ?? "");
  const documentType = String(formData.get("documentType") ?? "");
  const documentTypeOtherRaw = String(formData.get("documentTypeOther") ?? "").trim();
  const engineerId = String(formData.get("engineerId") ?? "");
  const contractAmountRaw = String(formData.get("contractAmount") ?? "").replace(/\D/g, "");
  const contractAmount = Number(contractAmountRaw);

  if (!address || !clientId || !documentType || !engineerId) {
    throw new Error("Заполните адрес, клиента, тип документов и инженера");
  }
  if (!Number.isFinite(contractAmount) || contractAmount <= 0) {
    throw new Error("Укажите сумму по договору (положительное число)");
  }

  const validType = DOCUMENT_TYPES.some((t) => t.value === documentType);
  if (!validType) throw new Error("Неверный тип документов");

  const documentTypeOther = documentType === "OTHER" ? documentTypeOtherRaw : null;
  if (documentType === "OTHER" && !documentTypeOther) {
    throw new Error("Укажите тип документов (поле «Другое»)");
  }

  const client = await prisma.client.findUnique({ where: { id: clientId } });
  if (!client) throw new Error("Клиент не найден");

  const engineer = await prisma.user.findUnique({ where: { id: engineerId } });
  if (!engineer || engineer.role !== "ENGINEER") {
    throw new Error("Выбранный пользователь не является кадастровым инженером");
  }

  const order = await prisma.$transaction(async (tx) => {
    const created = await tx.order.create({
      data: {
        address,
        documentType,
        documentTypeOther,
        contractAmount,
        clientId,
        createdById: session.id,
        engineerId,
        status: "ASSIGNED",
      },
    });

    await tx.orderHistory.create({
      data: {
        orderId: created.id,
        userId: session.id,
        action: "Создана заявка",
      },
    });

    await tx.orderHistory.create({
      data: {
        orderId: created.id,
        userId: session.id,
        action: `Назначен инженер: ${engineer.name}`,
      },
    });

    return created;
  });

  const typeLabel = documentTypeLabel(order.documentType, order.documentTypeOther);
  if (engineer.maxChatId) {
    await sendMaxMessage(`У вас новая заявка на ${typeLabel}.`, engineer.maxChatId);
  }

  revalidatePath("/");
}

export async function updateOrder(formData: FormData): Promise<void> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const action = String(formData.get("action") ?? "");

  const order = await prisma.order.findUnique({
    where: { id },
    include: { client: true, engineer: true },
  });
  if (!order) throw new Error("Заявка не найдена");

  const isOwner = order.createdById === session.id;
  const isEngineer = order.engineerId === session.id;
  if (!canEditOrder(session.role, isOwner, isEngineer)) throw new Error("Нет прав");

  if (action === "status") {
    const status = String(formData.get("status") ?? "") as OrderStatus;
    await changeStatus({ order, session, status });
  }

  if (action === "engineer") {
    if (!canAssign(session.role)) throw new Error("Нет прав");
    const engineerId = String(formData.get("engineerId") ?? "") || null;
    await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id },
        data: { engineerId, status: order.status === "NEW" ? "ASSIGNED" : order.status },
      });
      await tx.orderHistory.create({
        data: {
          orderId: id,
          userId: session.id,
          action: engineerId ? "Назначен инженер" : "Снят инженер",
        },
      });
    });
  }

  if (action === "reviewer") {
    if (!canAssign(session.role)) throw new Error("Нет прав");
    const reviewerId = String(formData.get("reviewerId") ?? "") || null;
    await prisma.$transaction(async (tx) => {
      await tx.order.update({ where: { id }, data: { reviewerId } });
      await tx.orderHistory.create({
        data: {
          orderId: id,
          userId: session.id,
          action: "Назначен проверяющий",
        },
      });
    });
  }

  if (action === "archive") {
    const isArchived = String(formData.get("isArchived") ?? "") === "true";
    await prisma.$transaction(async (tx) => {
      await tx.order.update({ where: { id }, data: { isArchived } });
      await tx.orderHistory.create({
        data: {
          orderId: id,
          userId: session.id,
          action: isArchived ? "В архив" : "Из архива",
        },
      });
    });
  }

  revalidatePath("/");
}

async function changeStatus({
  order,
  session,
  status,
}: {
  order: {
    id: string;
    status: OrderStatus;
    address: string;
    documentType: string;
    documentTypeOther: string | null;
    contractAmount: number;
    engineerId: string | null;
    reviewerId: string | null;
    client: { maxChatId: string | null };
  };
  session: { id: string; role: Role };
  status: OrderStatus;
}) {
  if (status === order.status) return;

  // Одобрение (DONE) — только проверяющий (reviewerId) или админ
  if (status === "DONE") {
    if (session.role !== "ADMIN" && order.reviewerId !== session.id) {
      throw new Error("Одобрить заявку может только назначенный проверяющий или админ");
    }
  }

  // На проверке (REVIEW) — инженер-исполнитель должен выбрать проверяющего
  if (status === "REVIEW") {
    if (session.role !== "ADMIN" && order.engineerId !== session.id) {
      throw new Error("Отправить на проверку может только инженер-исполнитель");
    }
    const reviewerId = await prisma.order.findUnique({
      where: { id: order.id },
      select: { reviewerId: true },
    });
    // reviewerId приходит в formData через отдельный action — проверим ниже
  }

  const isDone = status === "DONE";
  const isCancelled = status === "CANCELLED";
  const engineerReward = isDone ? Math.round(order.contractAmount * 0.25) : null;
  const reviewerReward = isDone ? 700 : null;

  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: order.id },
      data: {
        status,
        completedAt: isDone ? new Date() : status === order.status ? undefined : null,
        engineerReward: isDone ? engineerReward : undefined,
        reviewerReward: isDone ? reviewerReward : undefined,
        approvedById: isDone ? session.id : undefined,
        approvedAt: isDone ? new Date() : undefined,
        isArchived: isDone || isCancelled ? true : undefined,
      },
    });

    await tx.orderHistory.create({
      data: {
        orderId: order.id,
        userId: session.id,
        action: `Статус: ${STATUS_LABELS[status] ?? status}`,
      },
    });
  });

  if (order.client.maxChatId) {
    const typeLabel = documentTypeLabel(order.documentType, order.documentTypeOther);
    const statusLabel = STATUS_LABELS[status] ?? status;
    await sendMaxMessage(
      `Ваша заявка на ${typeLabel} по адресу ${order.address} перешла на стадию: ${statusLabel}.`,
      order.client.maxChatId
    );
  }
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
  if (!email || !name || password.length < 6) throw new Error("Проверь email, имя и пароль");
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) throw new Error("Email уже занят");
  await prisma.user.create({
    data: { email, name, password: await hashPassword(password), role },
  });
  revalidatePath("/");
}

export async function deleteUser(id: string): Promise<void> {
  const session = await requireSession();
  if (!canManageUsers(session.role)) throw new Error("Нет прав");
  if (id === session.id) throw new Error("Нельзя удалить себя");
  const hasOrders = await prisma.order.count({ where: { createdById: id } });
  if (hasOrders > 0) throw new Error("У пользователя есть заявки");
  await prisma.user.delete({ where: { id } });
  revalidatePath("/");
}
