"use client";

import { useTransition } from "react";
import { updateOrder, deleteOrder } from "@/app/actions";
import { documentTypeLabel, STATUS_LABELS } from "@/lib/orderTypes";
import type { Order, Client, User, OrderStatus, OrderHistory } from "@prisma/client";

type OrderWithRelations = Order & {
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
  canAssign: boolean;
  canEdit: boolean;
  canDelete: boolean;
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
  canAssign,
  canEdit,
  canDelete,
}: OrderCardProps) {
  const [isPending, startTransition] = useTransition();

  const handleAction = (formData: FormData) => {
    startTransition(() => {
      updateOrder(formData);
    });
  };

  const handleDelete = () => {
    if (!confirm("Удалить заявку безвозвратно?")) return;
    startTransition(() => {
      deleteOrder(order.id);
    });
  };

  return (
    <div
      className={`rounded-xl border border-[var(--border)] bg-white p-4 shadow-sm transition ${
        isPending ? "opacity-60" : "hover:border-[var(--accent)]/40"
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold text-[var(--foreground)]">{order.address}</h3>
          <div className="mt-1 text-sm text-[var(--muted)]">
            {documentTypeLabel(order.documentType, order.documentTypeOther)}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--muted)]">
            <span>Клиент: <b className="text-[var(--foreground)]">{order.client.name}</b></span>
            {order.client.phone && <span>Тел: {order.client.phone}</span>}
            <span>Создал: {order.createdBy.name}</span>
            {order.engineer && <span>Инженер: {order.engineer.name}</span>}
            {order.reviewer && <span>Проверяющий: {order.reviewer.name}</span>}
          </div>
        </div>

        <span
          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[order.status]}`}
        >
          {STATUS_LABELS[order.status] ?? order.status}
        </span>
      </div>

      {(canEdit || canAssign) && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
          {canEdit && (
            <form action={handleAction} className="flex items-center gap-1">
              <input type="hidden" name="id" value={order.id} />
              <input type="hidden" name="action" value="status" />
              <select
                name="status"
                defaultValue={order.status}
                onChange={(e) => e.currentTarget.form?.requestSubmit()}
                className="rounded-lg border border-[var(--border)] bg-white px-2 py-1 text-xs font-medium focus:border-[var(--accent)] focus:outline-none"
              >
                {(Object.keys(STATUS_LABELS) as OrderStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </form>
          )}

          {canAssign && (
            <>
              <form action={handleAction} className="flex items-center gap-1">
                <input type="hidden" name="id" value={order.id} />
                <input type="hidden" name="action" value="engineer" />
                <select
                  name="engineerId"
                  defaultValue={order.engineerId ?? ""}
                  onChange={(e) => e.currentTarget.form?.requestSubmit()}
                  className="rounded-lg border border-[var(--border)] bg-white px-2 py-1 text-xs focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="">— инженер —</option>
                  {engineers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </form>

              <form action={handleAction} className="flex items-center gap-1">
                <input type="hidden" name="id" value={order.id} />
                <input type="hidden" name="action" value="reviewer" />
                <select
                  name="reviewerId"
                  defaultValue={order.reviewerId ?? ""}
                  onChange={(e) => e.currentTarget.form?.requestSubmit()}
                  className="rounded-lg border border-[var(--border)] bg-white px-2 py-1 text-xs focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="">— проверяющий —</option>
                  {reviewers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </form>
            </>
          )}

          {canEdit && (
            <form action={handleAction}>
              <input type="hidden" name="id" value={order.id} />
              <input type="hidden" name="action" value="archive" />
              <input type="hidden" name="isArchived" value={String(!order.isArchived)} />
              <button
                type="submit"
                className="rounded-lg border border-[var(--border)] px-2 py-1 text-xs text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                {order.isArchived ? "Из архива" : "В архив"}
              </button>
            </form>
          )}

          {canDelete && (
            <button
              type="button"
              onClick={handleDelete}
              className="ml-auto rounded-lg border border-red-200 px-2 py-1 text-xs text-red-600 transition hover:bg-red-50"
            >
              Удалить
            </button>
          )}
        </div>
      )}

      {order.history.length > 0 && (
        <details className="mt-3 border-t border-[var(--border)] pt-3 text-xs text-[var(--muted)]">
          <summary className="cursor-pointer font-medium text-[var(--accent)]">
            История ({order.history.length})
          </summary>
          <ul className="mt-2 space-y-1">
            {order.history.map((h) => (
              <li key={h.id}>
                {new Date(h.createdAt).toLocaleString("ru-RU")} — {h.user.name}: {h.action}
                {h.fromValue ? ` (${h.fromValue} → ${h.toValue ?? ""})` : h.toValue ? ` (${h.toValue})` : ""}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}