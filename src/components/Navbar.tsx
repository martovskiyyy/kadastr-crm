"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { Role } from "@prisma/client";
import { logout } from "@/app/actions";

type NavbarProps = {
  role: Role;
  name: string;
};

export default function Navbar({ role, name }: NavbarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = searchParams.get("tab") ?? "dashboard";

  const tabs: { label: string; tab: string }[] = [];
  const dashboardLabel = role === "ENGINEER" ? "Статистика" : "Дашборд";

  if (role === "ADMIN" || role === "BOSS" || role === "MANAGER" || role === "ENGINEER") {
    tabs.push({ label: dashboardLabel, tab: "dashboard" });
    tabs.push({ label: "Заявки", tab: "orders" });
    tabs.push({ label: "Архив", tab: "archive" });
  }
  if (role === "ADMIN" || role === "MANAGER" || role === "ENGINEER") {
    tabs.push({ label: "Клиенты", tab: "clients" });
  }
  if (role === "ADMIN") {
    tabs.push({ label: "Пользователи", tab: "users" });
  }

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--border)] bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-3 py-2 sm:px-4 sm:py-3">
        <div className="flex items-center justify-between gap-2">
          <Link href="/" className="shrink-0 text-base font-semibold tracking-tight sm:text-lg">
            <span className="text-[var(--accent)]">Кадастр</span> CRM
          </Link>

          <div className="flex items-center gap-2">
            <div className="hidden text-right sm:block">
              <div className="text-sm font-medium">{name}</div>
              <div className="text-xs text-[var(--muted)]">{role}</div>
            </div>
            <form action={logout}>
              <button
                type="submit"
                className="h-10 rounded-lg border border-[var(--border)] px-3 text-sm font-medium text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                Выйти
              </button>
            </form>
          </div>
        </div>

        <nav className="mt-2 flex flex-wrap items-center gap-1 sm:mt-0">
          {tabs.map((tab) => {
            const active = pathname === "/" && currentTab === tab.tab;
            return (
              <Link
                key={tab.tab}
                href={tab.tab === "dashboard" ? "/" : `/?tab=${tab.tab}`}
                className={`flex h-10 items-center rounded-lg px-3 text-sm font-medium transition sm:px-4 ${
                  active
                    ? "bg-[var(--accent)] text-white shadow-sm"
                    : "text-[var(--muted)] hover:bg-[var(--muted-bg)] hover:text-[var(--foreground)]"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}