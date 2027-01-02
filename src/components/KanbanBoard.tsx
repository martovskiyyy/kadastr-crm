"use client";

import { useState, useTransition } from "react";
import { DndContext, DragEndEvent, PointerSensor, useSensor, useSensors, useDraggable, useDroppable } from "@dnd-kit/core";
import { updateOrder } from "@/app/actions";
import { KANBAN_COLUMNS, STATUS_LABELS } from "@/lib/orderTypes";
import OrderCard, { OrderWithRelations } from "./OrderCard";
import type { User } from "@prisma/client";

type KanbanBoardProps = {
  orders: OrderWithRelations[];
  engineers: User[];
  reviewers: User[];
  currentUserId: string;
  role: string;
  canAssign: boolean;
  canEdit: (order: OrderWithRelations) => boolean;
  canDelete: boolean;
};

const VALID_TRANSITIONS: Record<string, string[]> = {
  NEW: ["IN_PROGRESS", "CANCELLED"],
  ASSIGNED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["REVIEW", "CANCELLED"],
  REVIEW: ["DONE", "IN_PROGRESS", "CANCELLED"],
  DONE: [],
  CANCELLED: [],
};

export default function KanbanBoard({
  orders,
  engineers,
  reviewers,
  currentUserId,
  role,
  canAssign,
  canEdit,
  canDelete,
}: KanbanBoardProps) {
  const [isPending, startTransition] = useTransition();
  const [reviewerModal, setReviewerModal] = useState<{ orderId: string } | null>(null);
  const [selectedReviewer, setSelectedReviewer] = useState("");

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const orderId = String(active.id);
    const newStatus = String(over.id);
    const order = orders.find((o) => o.id === orderId);
    if (!order || order.status === newStatus) return;

    const allowed = VALID_TRANSITIONS[order.status] ?? [];
    if (!allowed.includes(newStatus)) return;

    if (newStatus === "REVIEW") {
      setReviewerModal({ orderId });
      setSelectedReviewer("");
      return;
    }

    const fd = new FormData();
    fd.set("id", orderId);
    fd.set("action", "status");
    fd.set("status", newStatus);
    startTransition(() => {
      updateOrder(fd);
    });
  };

  const confirmReviewer = () => {
    if (!reviewerModal || !selectedReviewer) return;
    const fd = new FormData();
    fd.set("id", reviewerModal.orderId);
    fd.set("action", "status");
    fd.set("status", "REVIEW");
    fd.set("reviewerId", selectedReviewer);
    startTransition(() => {
      updateOrder(fd);
    });
    setReviewerModal(null);
    setSelectedReviewer("");
  };

  return (
    <div className={isPending ? "opacity-70" : ""}>
      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          {KANBAN_COLUMNS.map((col) => (
            <KanbanColumn
              key={col.status}
              status={col.status}
              label={col.label}
              orders={orders.filter((o) => o.status === col.status)}
              engineers={engineers}
              reviewers={reviewers}
              currentUserId={currentUserId}
              role={role}
              canAssign={canAssign}
              canEdit={canEdit}
              canDelete={canDelete}
            />
          ))}
        </div>
      </DndContext>

      {reviewerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold">Выберите проверяющего</h3>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Проверяющий не может быть исполнителем этой заявки.
            </p>
            <select
              value={selectedReviewer}
              onChange={(e) => setSelectedReviewer(e.target.value)}
              className="mt-4 w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm"
            >
              <option value="">— выберите —</option>
              {reviewers
                .filter((u) => u.id !== currentUserId)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </option>
                ))}
            </select>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setReviewerModal(null)}
                className="h-10 rounded-lg border border-[var(--border)] px-4 text-sm"
              >
                Отмена
              </button>
              <button
                onClick={confirmReviewer}
                disabled={!selectedReviewer}
                className="h-10 rounded-lg bg-[var(--accent)] px-4 text-sm font-medium text-white disabled:opacity-50"
              >
                На проверку
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function KanbanColumn({
  status,
  label,
  orders,
  engineers,
  reviewers,
  currentUserId,
  role,
  canAssign,
  canEdit,
  canDelete,
}: {
  status: string;
  label: string;
  orders: OrderWithRelations[];
  engineers: User[];
  reviewers: User[];
  currentUserId: string;
  role: string;
  canAssign: boolean;
  canEdit: (order: OrderWithRelations) => boolean;
  canDelete: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-[200px] flex-col rounded-xl border-2 transition ${
        isOver ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-transparent bg-[var(--muted-bg)]"
      }`}
    >
      <div className="flex items-center justify-between px-3 py-2">
        <span className="text-sm font-semibold text-[var(--foreground)]">{label}</span>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs text-[var(--muted)]">
          {orders.length}
        </span>
      </div>
      <div className="flex-1 space-y-2 px-2 pb-3">
        {orders.map((order) => (
          <DraggableOrder
            key={order.id}
            order={order}
            engineers={engineers}
            reviewers={reviewers}
            currentUserId={currentUserId}
            role={role}
            canAssign={canAssign}
            canEdit={canEdit(order)}
            canDelete={canDelete}
          />
        ))}
        {orders.length === 0 && (
          <div className="rounded-lg border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--muted)]">
            Пусто
          </div>
        )}
      </div>
    </div>
  );
}

function DraggableOrder({
  order,
  engineers,
  reviewers,
  currentUserId,
  role,
  canAssign,
  canEdit,
  canDelete,
}: {
  order: OrderWithRelations;
  engineers: User[];
  reviewers: User[];
  currentUserId: string;
  role: string;
  canAssign: boolean;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: order.id });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={`cursor-grab active:cursor-grabbing ${isDragging ? "z-50 opacity-80" : ""}`}
    >
      <OrderCard
        order={order}
        engineers={engineers}
        reviewers={reviewers}
        currentUserId={currentUserId}
        role={role}
        canAssign={canAssign}
        canEdit={canEdit}
        canDelete={canDelete}
        compact
      />
    </div>
  );
}