"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@prisma/client";
import { logout } from "@/app/actions";

type NavbarProps = {
  role: Role;
  name: string;
};

export default function Navbar({ role, name }: NavbarProps) {
  const pathname = usePathname();

  const tabs: { label: string; href: string }[] = [];
  if (role === "ADMIN" || role === "BOSS" || role === "MANAGER" || role === "ENGINEER") {
    tabs.push({ label: "Дашборд", href: "/" });
    tabs.push({ label: "Заявки", href: "/?tab=orders" });
    tabs.push({ label: "Архив", href: "/?tab=archive" });
  }
  if (role === "ADMIN" || role === "MANAGER" || role === "ENGINEER") {
    tabs.push({ label: "Клиенты", href: "/?tab=clients" });
  }
  if (role === "ADMIN") {
    tabs.push({ label: "Пользователи", href: "/?tab=users" });
  }

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--border)] bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-8">
          <Link href="/" className="text-lg font-semibold tracking-tight">
            <span className="text-[var(--accent)]">Кадастр</span> CRM
          </Link>
          <nav className="flex flex-wrap items-center gap-1">
            {tabs.map((tab) => {
              const active =
                tab.href === "/"
                  ? pathname === "/" && !tab.href.includes("tab=")
                  : pathname === "/" && tab.href.includes("tab=") && typeof window !== "undefined"
                    ? window.location.search === tab.href.split("?")[1]
                    : false;
              return (
                <Link
                  key={tab.label}
                  href={tab.href}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--accent-hover)]"
                      : "text-[var(--muted)] hover:bg-[var(--muted-bg)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-sm font-medium">{name}</div>
            <div className="text-xs text-[var(--muted)]">{role}</div>
          </div>
          <form action={logout}>
            <button
              type="submit"
              className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm font-medium text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              Выйти
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}