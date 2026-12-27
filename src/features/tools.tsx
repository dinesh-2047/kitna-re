import { QueryClient, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { LockSettings } from "./lock";
import { useState, useEffect } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
} from "recharts";
import {
  startOfWeek,
  startOfMonth,
  subDays,
  subMonths,
  format,
} from "date-fns";
import { toast } from "sonner";
import { signOut } from "next-auth/react";
import {
  Row,
  row,
  types,
  delta,
  sum,
  currencies,
  minor,
  fmt,
} from "@/lib/finance";
import { Store, database } from "@/lib/local";
import { day } from "@/lib/entry";
import { request, Install } from "@/components/public";
import { backup, restore, statement } from "@/lib/files";
import { QRCodeSVG } from "qrcode.react";
async function attempt(action: () => Promise<unknown>) {
  try {
    await action();
  } catch (e) {
    toast.error(String(e).slice(0, 220));
  }
}
export function Reports({
  rows,
  money,
  people = [],
  running = {},
  compact = false,
  owner,
}: {
  owner?: string;
  rows: Row[];
  money: (n: number) => string;
  people?: Row[];
  running?: Record<string, number>;
  compact?: boolean;
}) {
  const [from, start] = useState(""),
    [to, end] = useState(""),
    [by, group] = useState("Category");
  const today = new Date(),
    selected = rows.filter(
      (t) =>
        (!from || day(new Date(t.date)) >= from) &&
        (!to || day(new Date(t.date)) <= to),
    );
  const months: Record<string, number> = {},
    parts: Record<string, number> = {};
  for (const t of [...selected].reverse()) {
    const key = format(new Date(t.date), "yyyy-MM"),
      p =
        by === "Category"
          ? t.category
          : by === "Method"
            ? t.method
            : people.find((x) => x.id === t.person)?.name;
    months[key] = sum([months[key] || 0, delta(t)]);
    const k = p || "Other";
    parts[k] = sum([Object.hasOwn(parts, k) ? parts[k] : 0, t.amount!]);
  }
  const chart = Object.entries(months).map(([month, change]) => ({
      month,
      change,
    })),
    bars = Object.entries(parts).map(([name, total]) => ({ name, total }));
  if (compact && !rows.length) return null;
  return (
    <div className="panel stack">
      {!compact && (
        <>
          <h3>Statement period</h3>
          <select
            aria-label="Period"
            onChange={(e) => {
              const date = [
                undefined,
                today,
                subDays(today, 1),
                startOfWeek(today),
                startOfMonth(today),
                startOfMonth(subMonths(today, 1)),
                subMonths(today, 3),
                subMonths(today, 6),
                new Date(today.getFullYear(), 0, 1),
              ][e.target.selectedIndex];
              start(date ? day(date) : "");
              end(
                e.target.selectedIndex === 2
                  ? day(subDays(today, 1))
                  : e.target.selectedIndex === 5
                    ? day(subDays(startOfMonth(today), 1))
                    : "",
              );
            }}
          >
            {[
              "All dates",
              "Today",
              "Yesterday",
              "This week",
              "This month",
              "Last month",
              "Last 3 months",
              "Last 6 months",
              "This year",
            ].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <div className="pair">
            <label>
              From
              <input
                type="date"
                value={from}
                onChange={(e) => start(e.target.value)}
              />
            </label>
            <label>
              Through
              <input
                type="date"
                value={to}
                onChange={(e) => end(e.target.value)}
              />
            </label>
          </div>
          <div className="chips">
            {["PDF", "Excel", "CSV", "JSON"].map((t) => (
              <button
                disabled={!selected.length}
                key={t}
                onClick={() =>
                  attempt(() => statement(t, selected, people, running, owner))
                }
              >
                {t}
              </button>
            ))}
          </div>
          <div className="pair">
            {types.map((t) => (
              <p key={t}>
                {t}
                <br />
                {money(
                  sum(
                    selected.filter((x) => x.type === t).map((x) => x.amount!),
                  ),
                )}
              </p>
            ))}
          </div>
        </>
      )}
      <h3>Monthly change in outstanding balance</h3>
      {!chart.length ? (
        <p>No activity in this period.</p>
      ) : (
        <>
          <small>
            {selected.length} entries · {money(sum(selected.map(delta)))} net
            change
          </small>
          <ResponsiveContainer height={180} width="100%">
            <AreaChart data={chart}>
              <XAxis dataKey="month" fontSize={12} />
              <Tooltip formatter={(n) => money(Number(n))} />
              <Area
                dataKey="change"
                stroke="#70ac1e"
                fill="#b9f65a"
                type="monotone"
                strokeWidth={3}
              />
            </AreaChart>
          </ResponsiveContainer>
          {!compact && (
            <>
              <h3>Gross cash movement</h3>
              <select
                aria-label="Group by"
                value={by}
                onChange={(e) => group(e.target.value)}
              >
                <option>Category</option>
                <option>Method</option>
                <option>Person</option>
              </select>
              <div className="pair">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={bars}>
                    <Bar dataKey="total" fill="#6da227" />
                    <XAxis dataKey="name" fontSize={11} />
                    <Tooltip formatter={(n) => money(Number(n))} />
                  </BarChart>
                </ResponsiveContainer>
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie
                      data={bars}
                      dataKey="total"
                      innerRadius="45%"
                      fill="#70ac1e"
                    />
                    <Tooltip formatter={(n) => money(Number(n))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              {bars.map((b) => (
                <div className="line" key={b.name}>
                  {b.name}
                  <b>{money(b.total)}</b>
                </div>
              ))}
            </>
          )}
        </>
      )}
    </div>
  );
}
async function importRows(store: Store, rows: Row[], incoming: Row[]) {
  const ids = new Set(rows.map((x) => x.id)),
    fresh = incoming.filter((x) => !ids.has(x.id)),
    known = new Set(
      [...rows, ...incoming]
        .filter((x) => x.kind === "people")
        .map((x) => x.id),
    );
  if (
    new Set(incoming.map((x) => x.id)).size !== incoming.length ||
    fresh.some((x) => x.person && !known.has(x.person))
  )
    throw Error("Duplicate IDs or missing people. Restore people first.");
  if (
    confirm(
      fresh.length +
        " new records. " +
        (incoming.length - fresh.length) +
        " existing IDs skipped. Import without replacing anything?",
    )
  ) {
    await store.save(
      ...fresh
        .sort(
          (a, b) => Number(b.kind === "people") - Number(a.kind === "people"),
        )
        .map((x) => ({ ...x, version: 0 })),
    );
    toast.success("Import complete");
  }
}
export function Backup({
  store,
  rows,
  tx,
  people,
  running,
}: {
  store: Store;
  rows: Row[];
  tx: Row[];
  people: Row[];
  running: Record<string, number>;
}) {
  const [password, set] = useState(""),
    [last, mark] = useState(localStorage[store.owner + "backup"] || "Never");
  return (
    <>
      <section className="panel stack">
        <h3>Full device backup</h3>
        <p>
          Includes all currencies, receipts and deleted records. Keep this file
          private. A forgotten password cannot be recovered.
        </p>
        <label>
          Optional encryption password
          <input
            type="password"
            value={password}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <button
          className="lime"
          onClick={() =>
            attempt(async () => {
              await backup(rows, password);
              mark(
                (localStorage[store.owner + "backup"] =
                  new Date().toLocaleString()),
              );
            })
          }
        >
          Download {password ? "encrypted" : "JSON"} backup
        </button>
        <small>Last download requested · {last}</small>
        <label>
          Restore JSON, encrypted backup or kitna-re CSV
          <input
            type="file"
            accept=".enc,.json,.csv"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f)
                attempt(async () =>
                  importRows(store, rows, await restore(f, password)),
                );
              e.target.value = "";
            }}
          />
        </label>
        <small>
          Statement CSV requires matching people and excludes receipts.
        </small>
        {store.cloud &&
          !JSON.parse(localStorage.getItem("lock.guest") || "null") && (
            <button
              onClick={() =>
                attempt(async () =>
                  importRows(store, rows, await database("guest").read()),
                )
              }
            >
              Import guest data
            </button>
          )}
      </section>
      <Reports
        rows={tx}
        {...{ people, running }}
        money={(n) => fmt(n, tx[0]?.currency)}
      />
    </>
  );
}
type Props = {
  page: string;
  store: Store;
  rows: Row[];
  edit: (r: Row) => void;
  theme: string;
  themeSet: (v: string) => void;
  currency: Row["currency"];
  change: (v: Row["currency"]) => void;
  language: string;
  speak: (v: string) => void;
  sync: () => void;
};
export function Tools({
  page,
  store,
  rows,
  edit,
  theme,
  themeSet,
  currency,
  change,
  language,
  speak,
  sync,
}: Props) {
  const [devices, set] = useState<{ date: string; device: string }[]>([]),
    [space, estimate] = useState("");
  useEffect(() => {
    if (store.cloud)
      request("account")
        .then((x) => set(x.devices || []))
        .catch(() => {});
    navigator.storage
      ?.estimate()
      .then((s) =>
        estimate(
          Math.ceil((s.usage || 0) / 1048576) +
            " MB used of " +
            Math.floor((s.quota || 0) / 1048576) +
            " MB",
        ),
      );
  }, [store]);
  if (page === "help")
    return (
      <section className="panel stack">
        <h3>Using kitna-re</h3>
        <p>
          Positive balances are yours to receive. Negative balances are yours to
          pay. Add a person first, then record loans or repayments. Use Ctrl/⌘ K
          to search. Open Backup to save a copy of your ledger.
        </p>
        <Install />
        <a href="/privacy">Privacy</a>
        <a href="/contact">Contact</a>
        {store.cloud && (
          <button
            onClick={() =>
              attempt(async () => {
                const message = prompt("Feedback or bug report");
                if (message) {
                  await request("account", { action: "feedback", message });
                  toast.success("Sent");
                }
              })
            }
          >
            Send feedback
          </button>
        )}
        <small>v1.0 · Personal ledgers, groups and offline storage</small>
      </section>
    );
  return (
    <section className="panel stack">
      <label>
        Greeting & voice language
        <select
          value={language}
          onChange={(e) => speak((localStorage.language = e.target.value))}
        >
          {["English", "Hindi", "Hinglish"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        Ledger currency
        <select
          value={currency}
          onChange={(e) =>
            change(
              (localStorage[store.owner + "currency"] = e.target
                .value as Row["currency"]),
            )
          }
        >
          {currencies.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      {page !== "welcome" && (
        <>
          <label>
            Appearance
            <select
              value={theme}
              onChange={(e) => themeSet((localStorage.theme = e.target.value))}
            >
              <option>system</option>
              <option>light</option>
              <option>dark</option>
            </select>
          </label>
          <button
            onClick={() =>
              edit(
                rows.find((x) => x.kind === "settings") ||
                  row("settings", currency),
              )
            }
          >
            Profile & UPI
          </button>
          <button onClick={() => edit(row("categories", currency))}>
            Add category
          </button>
          {rows
            .filter((r) => !r.deleted && r.kind === "categories")
            .map((r) => (
              <button key={r.id} onClick={() => edit(r)}>
                {r.name}
              </button>
            ))}
          <LockSettings store={store} />
          {store.cloud && <Alerts />}
          <Install />
          <small>{space}</small>
          <button
            onClick={() =>
              attempt(async () =>
                toast.info(
                  (await navigator.storage.persist())
                    ? "Storage protected"
                    : "Permission unavailable. Use backups.",
                ),
              )
            }
          >
            Request persistent storage
          </button>
          {store.cloud && (
            <>
              <button onClick={sync}>Sync now</button>
              <h3>Sessions</h3>
              {devices.map((d) => (
                <button
                  key={d.device}
                  onClick={() =>
                    attempt(async () => {
                      await request("account", {
                        action: "revoke",
                        device: d.device,
                      });
                      location.reload();
                    })
                  }
                >
                  Revoke session · {new Date(d.date).toLocaleString()}
                </button>
              ))}
              <button
                onClick={async () => {
                  if (await store.queue.count())
                    return toast.error("Sync pending changes first");
                  delete localStorage.owner;
                  await signOut({ redirectTo: "/" });
                }}
              >
                Log out
              </button>
              <button
                className="negative"
                onClick={() =>
                  attempt(async () => {
                    if (await store.queue.count()) throw Error("Sync first");
                    if (
                      prompt(
                        "Delete your account and synced records permanently? Enter DELETE",
                      ) !== "DELETE"
                    )
                      return;
                    await request("account", { action: "delete" });
                    delete localStorage.owner;
                    await store.db.delete();
                    await signOut({ redirectTo: "/" });
                  })
                }
              >
                Delete account
              </button>
            </>
          )}
          <h3>Recently deleted</h3>
          {rows
            .filter((r) => r.deleted)
            .map((r) => (
              <button
                key={r.id}
                onClick={() =>
                  attempt(() => store.save({ ...r, deleted: false }))
                }
              >
                Restore {r.name || r.kind} · {r.date.slice(0, 10)}
              </button>
            ))}
        </>
      )}
    </section>
  );
}
type AdminData = {
  users: {
    _id: string;
    email: string;
    suspended: boolean;
    createdAt: string;
  }[];
  transactions: number;
  storage: number;
  feedback: { message: string }[];
};
export function Admin() {
  const [client] = useState(() => new QueryClient());
  const { data, error } = useQuery<AdminData>(
    { queryKey: ["admin"], queryFn: () => request("admin"), retry: false },
    client,
  );
  const set = (data: AdminData) => client.setQueryData(["admin"], data);
  return data ? (
    <section className="panel stack">
      <h3>
        {data.users.length} users · {data.transactions} transactions ·{" "}
        {data.storage} bytes
      </h3>
      {data.users.map((u) => (
        <div className="line" key={u._id}>
          {u.email} · {u.createdAt.slice(0, 10)}
          <button
            onClick={() =>
              attempt(async () =>
                set(
                  await request("admin", {
                    id: u._id,
                    suspended: !u.suspended,
                  }),
                ),
              )
            }
          >
            {u.suspended ? "Enable" : "Suspend"}
          </button>
        </div>
      ))}
      <h3>Feedback</h3>
      {data.feedback.map((x, i) => (
        <p key={i}>{x.message}</p>
      ))}
    </section>
  ) : (
    <p>{error ? "Admin access required" : "Checking access…"}</p>
  );
}
type Proposal = {
  _id: string;
  amount: number;
  sign: number;
  name: string;
  status: string;
  email: string;
  currency: string;
};
export function Shared({ currency }: { currency: Row["currency"] }) {
  const { register, handleSubmit, reset } = useForm<{
    email: string;
    name: string;
    amount: string;
    direction: string;
  }>();
  const [items, set] = useState<Proposal[]>([]),
    [link, invite] = useState("");
  const load = () => request("shared").then(set);
  useEffect(() => {
    attempt(load);
  }, []);
  return (
    <div className="panel stack">
      <p>
        Private entries stay private. Propose a loan to another registered
        email. Only accepted proposals count.
      </p>
      <form
        className="stack"
        onSubmit={handleSubmit((f) =>
          attempt(async () => {
            await request("shared", {
              ...f,
              amount: minor(String(f.amount)),
              currency,
            });
            invite(location.origin + "/shared-ledgers");
            reset();
            await load();
          }),
        )}
      >
        <label>
          Their account email
          <input type="email" {...register("email")} required />
        </label>
        <label>
          Reason
          <input {...register("name")} required />
        </label>
        <label>
          Amount
          <input inputMode="decimal" {...register("amount")} required />
        </label>
        <select {...register("direction")} aria-label="Direction">
          <option>Lent</option>
          <option>Borrowed</option>
        </select>
        <button className="lime">Send proposal</button>
      </form>
      {link && (
        <>
          <QRCodeSVG value={link} />
          <button onClick={() => navigator.clipboard.writeText(link)}>
            Copy inbox link
          </button>
        </>
      )}
      {[...new Set(items.map((x) => x.email))].map((email) => (
        <p key={email}>
          {email} ·{" "}
          {fmt(
            sum(
              items
                .filter(
                  (x) =>
                    x.email === email &&
                    x.status === "Accepted" &&
                    x.currency === currency,
                )
                .map((x) => x.amount * x.sign),
            ),
            currency,
          )}
        </p>
      ))}
      {items.map((x) => (
        <div key={x._id} className="line">
          {x.email} · {x.name} {fmt(x.amount * x.sign, x.currency)} · {x.status}
          {x.status === "Incoming" &&
            ["Accepted", "Rejected", "Disputed"].map((status) => (
              <button
                key={status}
                onClick={() =>
                  attempt(async () => {
                    await request("shared", { id: x._id, status });
                    await load();
                  })
                }
              >
                {status}
              </button>
            ))}
        </div>
      ))}
    </div>
  );
}
export function Alerts() {
  const [alerts, set] = useState<{
    email: boolean;
    push: boolean;
    pushOn: boolean;
    emailOn: boolean;
  }>();
  useEffect(() => {
    request("alerts")
      .then(set)
      .catch(() => {});
  }, []);
  if (!alerts || (!alerts.email && !alerts.push)) return null;
  return (
    <section className="stack">
      <h3>Reminder delivery</h3>
      <small>
        Send generic reminders only to your own account. Enabling push replaces
        the previous device.
      </small>
      {alerts.email && (
        <button
          onClick={() =>
            attempt(async () =>
              set(await request("alerts", { emailAlerts: !alerts.emailOn })),
            )
          }
        >
          {alerts.emailOn ? "Disable" : "Enable"} email to me
        </button>
      )}
      {alerts.push && "PushManager" in window && (
        <button
          onClick={() =>
            attempt(async () => {
              let subscription: PushSubscription | null = null;
              if (!alerts.pushOn) {
                if ((await Notification.requestPermission()) !== "granted")
                  throw Error("Notifications blocked");
                const reg = await navigator.serviceWorker.ready;
                subscription = await reg.pushManager.subscribe({
                  userVisibleOnly: true,
                  applicationServerKey:
                    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
                });
              }
              set(await request("alerts", { subscription }));
            })
          }
        >
          {alerts.pushOn ? "Disable" : "Enable"} push reminders
        </button>
      )}
    </section>
  );
}
