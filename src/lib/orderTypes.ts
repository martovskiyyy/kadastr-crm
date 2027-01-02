export const DOCUMENT_TYPES = [
  { value: "MEGEVOY_PLAN", label: "Межевой план" },
  { value: "TECH_PLAN", label: "Технический план" },
  { value: "VYNOS", label: "Вынос границ" },
  { value: "REESTR_ERROR", label: "Исправление реестровой ошибки" },
  { value: "OTHER", label: "Другое" },
] as const;

export type DocumentTypeValue = (typeof DOCUMENT_TYPES)[number]["value"];

export function documentTypeLabel(value: string, other?: string | null): string {
  if (value === "OTHER") return other?.trim() || "Другое";
  const found = DOCUMENT_TYPES.find((t) => t.value === value);
  return found?.label ?? value;
}

export const STATUS_LABELS: Record<string, string> = {
  NEW: "Новая",
  ASSIGNED: "Назначена",
  IN_PROGRESS: "В работе",
  REVIEW: "На проверке",
  DONE: "Выполнена",
  CANCELLED: "Отменена",
};