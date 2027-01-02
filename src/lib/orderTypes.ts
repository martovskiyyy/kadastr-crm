export const DOCUMENT_TYPES = [
  { value: "MEGEVOY_PLAN", label: "Межевой план", genitive: "межевого плана" },
  { value: "TECH_PLAN", label: "Технический план", genitive: "технического плана" },
  { value: "VYNOS", label: "Вынос границ", genitive: "выноса границ" },
  { value: "REESTR_ERROR", label: "Исправление реестровой ошибки", genitive: "исправления реестровой ошибки" },
  { value: "OTHER", label: "Другое", genitive: "" },
] as const;

export type DocumentTypeValue = (typeof DOCUMENT_TYPES)[number]["value"];

export function documentTypeLabel(value: string, other?: string | null): string {
  if (value === "OTHER") return other?.trim() || "Другое";
  const found = DOCUMENT_TYPES.find((t) => t.value === value);
  return found?.label ?? value;
}

export function documentTypeGenitive(value: string, other?: string | null): string {
  if (value === "OTHER") return other?.trim() || "другое";
  const found = DOCUMENT_TYPES.find((t) => t.value === value);
  return found?.genitive || found?.label || value;
}

export const STATUS_LABELS: Record<string, string> = {
  NEW: "Новая",
  ASSIGNED: "Назначена",
  IN_PROGRESS: "В работе",
  REVIEW: "На проверке",
  DONE: "Выполнена",
  CANCELLED: "Отменена",
};

export const KANBAN_COLUMNS: { status: string; label: string }[] = [
  { status: "NEW", label: "Новая" },
  { status: "IN_PROGRESS", label: "В работе" },
  { status: "REVIEW", label: "На проверке" },
  { status: "DONE", label: "Выполнена" },
  { status: "CANCELLED", label: "Отменена" },
];