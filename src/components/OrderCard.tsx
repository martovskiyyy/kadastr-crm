import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import {
  login,
  createOrder,
  createClient,
  createUser,
  deleteUser,
} from "@/app/actions";
import {
  canAssign,
  canCreateOrder,
  canDeleteOrder,
  canEditOrder,
  canManageClients,
  canManageUsers,
  canViewAllOrders,
} from "@/lib/permissions";
import { DOCUMENT_TYPES, STATUS_LABELS } from "@/lib/orderTypes";
import Navbar from "@/components/Navbar";
import KanbanBoard from "@/components/KanbanBoard";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ tab?: string; q?: string; error?: string }>;

export default async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const session = await getSession();
  const params = await searchParams;
  const tab = params.tab ?? "dashboard";
  const q = (params.q ?? "").trim();

  if (!session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#fff7ed] via-white to-[#f3f4f6] p-4">
        <div className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-white p-8 shadow-xl shadow-orange-100/50">
          <div className="mb-6 flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent)] text-lg font-bold text-white">К</div>
            <div>
              <h1 className="text-xl font-bold tracking-tight"><span className="text-[var(--accent)]">Кадастр</span> CRM</h1>
              <p className="text-xs text-[var(--muted)]">Управление заявками</p>
            </div>
          </div>
          {params.error === "login" && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
              Неверный email или пароль
            </div>
          )}
          <form action={login} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[var(--muted)]">Email</label>
              <input type="email" name="email" required autoComplete="email" placeholder="admin@kadastr.local" className="mt-1 h-10 w-full rounded-lg border border-[var(--border)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--muted)]">Пароль</label>
              <input type="password" name="password" required autoComplete="current-password" className="mt-1 h-10 w-full rounded-lg border border-[var(--border)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none" />
            </div>
            <button type="submit" className="h-10 w-full rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-white transition hover:bg-[var(--accent-hover)]">
              Войти
            </button>
          </form>
        </div>
      </main>
    );
  }

  const role = session.role;
  const isEngineer = role === "ENGINEER";

  const orderWhere: Prisma.OrderWhereInput = isEngineer
    ? { isArchived: tab === "archive", OR: [{ engineerId: session.id }, { createdById: session.id }] }
    : { isArchived: tab === "archive" };

  const searchWhere: Prisma.OrderWhereInput = q
    ? { OR: [{ address: { contains: q, mode: "insensitive" } }, { client: { name: { contains: q, mode: "insensitive" } } }] }
    : {};

  const orders = await prisma.order.findMany({
    where: { AND: [orderWhere, searchWhere] },
    include: {
      client: true,
      engineer: true,
      reviewer: true,
      createdBy: true,
      history: { include: { user: true }, orderBy: { createdAt: "desc" } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const clients = await prisma.client.findMany({
    include: { _count: { select: { orders: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const users = await prisma.user.findMany({ orderBy: { createdAt: "desc" } });
  const engineers = users.filter((u) => u.role === "ENGINEER");
  const reviewers = users.filter((u) => u.role === "ENGINEER" || u.role === "MANAGER" || u.role === "ADMIN");

  const totalOrders = await prisma.order.count({
    where: isEngineer ? { OR: [{ engineerId: session.id }, { createdById: session.id }] } : {},
  });

  const statusCounts = await prisma.order.groupBy({
    by: ["status"],
    _count: { _all: true },
    where: isEngineer ? { OR: [{ engineerId: session.id }, { createdById: session.id }] } : {},
  });

  const engineerStats = await prisma.user.findMany({
    where: { role: "ENGINEER" },
    select: { id: true, name: true, engineerOrders: { select: { status: true } } },
  });

  // Зарплата инженера за текущий месяц (с 1 числа)
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const myDoneOrders = isEngineer
    ? await prisma.order.findMany({
        where: { engineerId: session.id, status: "DONE", approvedAt: { gte: monthStart } },
        select: { engineerReward: true },
      })
    : [];
  const myReviewOrders = isEngineer
    ? await prisma.order.findMany({
        where: { reviewerId: session.id, status: "DONE", approvedAt: { gte: monthStart } },
        select: { reviewerReward: true },
      })
    : [];
  const myInWork = isEngineer
    ? await prisma.order.findMany({
        where: { engineerId: session.id, status: { in: ["ASSIGNED", "IN_PROGRESS"] } },
        select: { contractAmount: true },
      })
    : [];
  const myReview = isEngineer
    ? await prisma.order.findMany({
        where: { engineerId: session.id, status: "REVIEW" },
        select: { contractAmount: true },
      })
    : [];

  const engineerMonthReward = myDoneOrders.reduce((s, o) => s + (o.engineerReward ?? 0), 0);
  const reviewerMonthReward = myReviewOrders.reduce((s, o) => s + (o.reviewerReward ?? 0), 0);
  const potentialInWork = myInWork.reduce((s, o) => s + Math.round(o.contractAmount * 0.25), 0);
  const potentialReview = myReview.reduce((s, o) => s + Math.round(o.contractAmount * 0.25), 0);

  return (
    <div className="min-h-screen bg-[var(--muted-bg)]">
      <Navbar role={role} name={session.name} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        {(tab === "orders" || tab === "archive") && (
          <form method="get" className="flex gap-2">
            <input type="hidden" name="tab" value={tab} />
            <input
              type="text"
              name="q"
              defaultValue={q}
              placeholder="Поиск по адресу или клиенту..."
              className="h-10 w-full max-w-md rounded-lg border border-[var(--border)] bg-white px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
            <button type="submit" className="h-10 rounded-lg bg-[var(--accent)] px-4 text-sm font-medium text-white transition hover:bg-[var(--accent-hover)]">
              Найти
            </button>
          </form>
        )}

        {tab === "dashboard" && (
          <div className="space-y-6">
            <h2 className="text-xl font-semibold">{isEngineer ? "Статистика" : "Дашборд"}</h2>

            {isEngineer ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <StatCard label="В работе" value={myInWork.length} hint={`${potentialInWork.toLocaleString("ru-RU")} ₽`} />
                <StatCard label="На проверке" value={myReview.length} hint={`${potentialReview.toLocaleString("ru-RU")} ₽`} />
                <StatCard label="Заработано за месяц" value={engineerMonthReward} hint="25% от выполненных" money />
                <StatCard label="Проверено мной" value={myReviewOrders.length} hint={`${reviewerMonthReward.toLocaleString("ru-RU")} ₽`} />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <StatCard label="Всего заявок" value={totalOrders} />
                <StatCard label="Выполнено" value={statusCounts.find((s) => s.status === "DONE")?._count._all ?? 0} />
                <StatCard
                  label="В работе"
                  value={
                    (statusCounts.find((s) => s.status === "IN_PROGRESS")?._count._all ?? 0) +
                    (statusCounts.find((s) => s.status === "ASSIGNED")?._count._all ?? 0)
                  }
                />
                <StatCard label="Новые" value={statusCounts.find((s) => s.status === "NEW")?._count._all ?? 0} />
              </div>
            )}

            <div className="rounded-xl border border-[var(--border)] bg-white p-4">
              <h3 className="mb-3 text-sm font-semibold text-[var(--muted)]">По статусам</h3>
              <div className="flex flex-wrap gap-2">
                {statusCounts.map((s) => (
                  <span key={s.status} className="rounded-lg border border-[var(--border)] bg-[var(--muted-bg)] px-3 py-1 text-sm">
                    {STATUS_LABELS[s.status] ?? s.status}: <b>{s._count._all}</b>
                  </span>
                ))}
              </div>
            </div>

            {canViewAllOrders(role) && (
              <div className="rounded-xl border border-[var(--border)] bg-white p-4">
                <h3 className="mb-3 text-sm font-semibold text-[var(--muted)]">По инженерам</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs text-[var(--muted)]">
                      <tr>
                        <th className="pb-2">Инженер</th>
                        <th className="pb-2">Всего</th>
                        <th className="pb-2">В работе</th>
                        <th className="pb-2">Выполнено</th>
                      </tr>
                    </thead>
                    <tbody>
                      {engineerStats.map((eng) => {
                        const total = eng.engineerOrders.length;
                        const inWork = eng.engineerOrders.filter((o) => o.status === "IN_PROGRESS" || o.status === "ASSIGNED").length;
                        const done = eng.engineerOrders.filter((o) => o.status === "DONE").length;
                        return (
                          <tr key={eng.id} className="border-t border-[var(--border)]">
                            <td className="py-2 font-medium">{eng.name}</td>
                            <td className="py-2">{total}</td>
                            <td className="py-2">{inWork}</td>
                            <td className="py-2">{done}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "orders" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Заявки</h2>
            </div>

            {canCreateOrder(role) && (
              <details className="rounded-xl border border-[var(--border)] bg-white p-4">
                <summary className="cursor-pointer text-sm font-semibold text-[var(--accent)]">+ Создать заявку</summary>
                <form action={createOrder} className="mt-4 grid gap-3 sm:grid-cols-2">
                  <input name="address" required placeholder="Адрес (например, ул. Ленина 5)" className="h-10 rounded-lg border border-[var(--border)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none sm:col-span-2" />
                  <select name="clientId" required className="h-10 rounded-lg border border-[var(--border)] bg-white px-3 text-sm focus:border-[var(--accent)] focus:outline-none">
                    <option value="">Выбери клиента</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                  <select name="documentType" required defaultValue="" className="h-10 rounded-lg border border-[var(--border)] bg-white px-3 text-sm focus:border-[var(--accent)] focus:outline-none">
                    <option value="">Тип документов</option>
                    {DOCUMENT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                  <input name="documentTypeOther" placeholder="Уточните тип (если «Другое»)" className="h-10 rounded-lg border border-[var(--border)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none sm:col-span-2" />
                  <select name="engineerId" required className="h-10 rounded-lg border border-[var(--border)] bg-white px-3 text-sm focus:border-[var(--accent)] focus:outline-none sm:col-span-2">
                    <option value="">Кадастровый инженер</option>
                    {engineers.map((u) => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                  </select>
                  <div className="relative sm:col-span-2">
                    <input name="contractAmount" inputMode="numeric" required placeholder="Сумма по договору" className="h-10 w-full rounded-lg border border-[var(--border)] pl-3 pr-8 text-sm focus:border-[var(--accent)] focus:outline-none" />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-[var(--muted)]">₽</span>
                  </div>
                  <button type="submit" className="h-10 justify-self-start rounded-lg bg-[var(--accent)] px-4 text-sm font-medium text-white transition hover:bg-[var(--accent-hover)]">
                    Создать
                  </button>
                </form>
              </details>
            )}

            <KanbanBoard
              orders={orders}
              engineers={engineers}
              reviewers={reviewers}
              currentUserId={session.id}
              role={role}
              canAssign={canAssign(role)}
              canEdit={(order) => canEditOrder(role, order.createdById === session.id, order.engineerId === session.id)}
              canDelete={canDeleteOrder(role)}
            />
          </div>
        )}

        {tab === "archive" && (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold">Архив</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {orders.length === 0 && <p className="text-sm text-[var(--muted)]">Архив пуст.</p>}
              {orders.map((order) => (
                <div key={order.id} className="rounded-xl border border-[var(--border)] bg-white p-4">
                  <div className="font-semibold">{order.address}</div>
                  <div className="text-sm text-[var(--muted)]">{STATUS_LABELS[order.status] ?? order.status}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "clients" && (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold">Клиенты</h2>
            {canManageClients(role) && (
              <form action={createClient} className="grid gap-2 rounded-xl border border-[var(--border)] bg-white p-4 sm:grid-cols-3">
                <input name="name" required placeholder="Название клиента" className="h-10 rounded-lg border border-[var(--border)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none" />
                <input name="phone" placeholder="Телефон" className="h-10 rounded-lg border border-[var(--border)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none" />
                <button type="submit" className="h-10 rounded-lg bg-[var(--accent)] px-4 text-sm font-medium text-white transition hover:bg-[var(--accent-hover)]">Добавить</button>
              </form>
            )}
            <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-white">
              <table className="w-full text-sm">
                <thead className="bg-[var(--muted-bg)] text-left text-xs text-[var(--muted)]">
                  <tr>
                    <th className="px-4 py-2">Клиент</th>
                    <th className="px-4 py-2">Телефон</th>
                    <th className="px-4 py-2">Заявок</th>
                  </tr>
                </thead>
                <tbody>
                  {clients.map((c) => (
                    <tr key={c.id} className="border-t border-[var(--border)]">
                      <td className="px-4 py-2 font-medium">{c.name}</td>
                      <td className="px-4 py-2 text-[var(--muted)]">{c.phone ?? "—"}</td>
                      <td className="px-4 py-2">{c._count.orders}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "users" && canManageUsers(role) && (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold">Пользователи</h2>
            <form action={createUser} className="grid gap-2 rounded-xl border border-[var(--border)] bg-white p-4 sm:grid-cols-5">
              <input name="name" required placeholder="Имя" className="h-10 rounded-lg border border-[var(--border)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none" />
              <input name="email" type="email" required placeholder="Email" className="h-10 rounded-lg border border-[var(--border)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none" />
              <input name="password" type="password" required placeholder="Пароль (6+)" className="h-10 rounded-lg border border-[var(--border)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none" />
              <select name="role" className="h-10 rounded-lg border border-[var(--border)] bg-white px-3 text-sm focus:border-[var(--accent)] focus:outline-none">
                <option value="ENGINEER">Инженер</option>
                <option value="MANAGER">Менеджер</option>
                <option value="BOSS">Босс</option>
                <option value="ADMIN">Админ</option>
              </select>
              <button type="submit" className="h-10 rounded-lg bg-[var(--accent)] px-4 text-sm font-medium text-white transition hover:bg-[var(--accent-hover)]">Создать</button>
            </form>
            <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-white">
              <table className="w-full text-sm">
                <thead className="bg-[var(--muted-bg)] text-left text-xs text-[var(--muted)]">
                  <tr>
                    <th className="px-4 py-2">Имя</th>
                    <th className="px-4 py-2">Email</th>
                    <th className="px-4 py-2">Роль</th>
                    <th className="px-4 py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} className="border-t border-[var(--border)]">
                      <td className="px-4 py-2 font-medium">{u.name}</td>
                      <td className="px-4 py-2 text-[var(--muted)]">{u.email}</td>
                      <td className="px-4 py-2">{u.role}</td>
                      <td className="px-4 py-2 text-right">
                        {u.id !== session.id && (
                          <form action={deleteUser.bind(null, u.id)}>
                            <button type="submit" className="text-xs text-red-600 hover:underline">Удалить</button>
                          </form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
  money,
}: {
  label: string;
  value: number;
  hint?: string;
  money?: boolean;
}) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-white p-4">
      <div className="text-xs font-medium text-[var(--muted)]">{label}</div>
      <div className="mt-1 text-2xl font-bold text-[var(--foreground)]">
        {money ? `${value.toLocaleString("ru-RU")} ₽` : value}
      </div>
      {hint && <div className="mt-0.5 text-xs text-[var(--muted)]">{hint}</div>}
    </div>
  );
}