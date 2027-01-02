"use client";

import { useTransition } from "react";
import { updateOrder, deleteOrder } from "@/app/actions";
import { documentTypeLabel, STATUS_LABELS } from "@/lib/orderTypes";
import type { Order, Client, User, OrderStatus, OrderHistory } from "@prisma/client";

export type OrderWithRelations = Order & {
  client: Client;
  engineer: User | null;
  reviewer: User | null;
  createdBy: User;
  history: (OrderHistory & { user: User })[];
};

type OrderCardProps = {
  order: OrderWithRelations;
  engineers: User[];
  reviewers: User[];
  currentUserId: string;
  role: string;
  canAssign: boolean;
  canEdit: boolean;
  canDelete: boolean;
  compact?: boolean;
};

const STATUS_STYLES: Record<OrderStatus, string> = {
  NEW: "bg-[var(--accent-soft)] text-[var(--accent-hover)] border-[var(--accent)]/30",
  ASSIGNED: "bg-blue-50 text-blue-700 border-blue-200",
  IN_PROGRESS: "bg-amber-50 text-amber-700 border-amber-200",
  REVIEW: "bg-purple-50 text-purple-700 border-purple-200",
  DONE: "bg-green-50 text-green-700 border-green-200",
  CANCELLED: "bg-gray-100 text-gray-500 border-gray-200",
};

export default function OrderCard({
  order,
  engineers,
  reviewers,
  currentUserId,
  role,
  canAssign,
  canEdit,
  canDelete,
  compact = false,
}: OrderCardProps) {
  const [isPending, startTransition] = useTransition();

  const handleAction = (formData: FormData) => {
    startTransition(() => updateOrder(formData));
  };

  const handleDelete = () => {
    if (!confirm("Удалить заявку безвозвратно?")) return;
    startTransition(() => deleteOrder(order.id));
  };

  const isReviewer = order.reviewerId === currentUserId;
  const canApprove = order.status === "REVIEW" && (isReviewer || role === "ADMIN");
  const canReturn = order.status === "REVIEW" && (isReviewer || role === "ADMIN");

  return (
    <div
      className={`rounded-xl border border-[var(--border)] bg-white p-3 shadow-sm transition ${
        isPending ? "opacity-60" : "hover:border-[var(--accent)]/40"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-[var(--foreground)]">{order.address}</h3>
          <div className="mt-0.5 text-xs text-[var(--muted)]">
            {documentTypeLabel(order.documentType, order.documentTypeOther)}
          </div>
        </div>
        <span
          className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLES[order.status]}`}
        >
          {STATUS_LABELS[order.status] ?? order.status}
        </span>
      </div>

      <div className="mt-2 space-y-0.5 text-[11px] text-[var(--muted)]">
        <div>Клиент: <b className="text-[var(--foreground)]">{order.client.name}</b></div>
        {order.engineer && <div>Инженер: {order.engineer.name}</div>}
        {order.reviewer && <div>Проверяющий: {order.reviewer.name}</div>}
        <div>Сумма: <b className="text-[var(--foreground)]">{order.contractAmount.toLocaleString("ru-RU")} ₽</b></div>
        {order.engineerReward != null && <div>Инженеру: {order.engineerReward.toLocaleString("ru-RU")} ₽</div>}
        {order.reviewerReward != null && <div>Проверяющему: {order.reviewerReward.toLocaleString("ru-RU")} ₽</div>}
      </div>

      {canApprove && (
        <div className="mt-2 flex gap-2">
          <form
            action={(fd) => {
              fd.set("id", order.id);
              fd.set("action", "status");
              fd.set("status", "DONE");
              handleAction(fd);
            }}
          >
            <button
              type="submit"
              className="h-8 rounded-lg bg-green-600 px-3 text-xs font-medium text-white hover:bg-green-700"
            >
              Одобрить
            </button>
          </form>
          <form
            action={(fd) => {
              fd.set("id", order.id);
              fd.set("action", "return");
              handleAction(fd);
            }}
          >
            <button
              type="submit"
              className="h-8 rounded-lg border border-[var(--border)] px-3 text-xs text-[var(--muted)] hover:border-[var(--accent)]"
            >
              Вернуть
            </button>
          </form>
        </div>
      )}

      {!compact && canEdit && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-2">
          <form action={handleAction} className="flex items-center gap-1">
            <input type="hidden" name="id" value={order.id} />
            <input type="hidden" name="action" value="archive" />
            <input type="hidden" name="isArchived" value={String(!order.isArchived)} />
            <button
              type="submit"
              className="h-8 rounded-lg border border-[var(--border)] px-2 text-xs text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              {order.isArchived ? "Из архива" : "В архив"}
            </button>
          </form>
          {canDelete && (
            <button
              type="button"
              onClick={handleDelete}
              className="ml-auto h-8 rounded-lg border border-red-200 px-2 text-xs text-red-600 hover:bg-red-50"
            >
              Удалить
            </button>
          )}
        </div>
      )}

      {order.history.length > 0 && !compact && (
        <details className="mt-2 border-t border-[var(--border)] pt-2 text-[11px] text-[var(--muted)]">
          <summary className="cursor-pointer font-medium text-[var(--accent)]">
            История ({order.history.length})
          </summary>
          <ul className="mt-1 space-y-0.5">
            {order.history.map((h) => (
              <li key={h.id}>
                {new Date(h.createdAt).toLocaleString("ru-RU")} — {h.user.name}: {h.action}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}