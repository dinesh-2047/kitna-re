import { create } from "zustand";
import { motion, MotionConfig } from "motion/react";
import { Bulk, GroupReport, Insights, recurring, nextDate } from "./extras";
import { useState, useEffect, useCallback, useRef } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { format, addDays, addMonths, differenceInCalendarDays } from "date-fns";
import { toast } from "sonner";
import {
  LayoutDashboard,
  Users,
  ArrowRightLeft,
  UsersRound,
  Clock3,
  ChartColumn,
  Bell,
  Database,
  Settings,
  HelpCircle,
  Eye,
  EyeOff,
  Plus,
  PanelLeft,
  Search,
  Star,
  ArrowDownLeft,
  ArrowUpRight,
  UserPlus,
  ArrowLeft,
  Menu,
  Mic,
  Link2,
  RefreshCw,
  Shield,
  Camera,
  Ellipsis,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Brand } from "@/components/public";
import { Dialog } from "@/components/ui/dialog";
import {
  book,
  delta,
  fmt,
  row,
  types,
  Row,
  decimal,
  debts,
  sum,
} from "@/lib/finance";
import { parse, share, day } from "@/lib/entry";
import { Store } from "@/lib/local";
import { Editor } from "./editor";
import { Tools, Reports, Backup, Shared, Admin } from "./tools";
const usePrivacy = create<{ hide: boolean; mask: (hide: boolean) => void }>(
  (set) => ({ hide: false, mask: (hide) => set({ hide }) }),
);
const nav = [
  ["dashboard", LayoutDashboard],
  ["people", Users],
  ["transactions", ArrowRightLeft],
  ["groups", UsersRound],
  ["reminders", Clock3],
  ["reports", ChartColumn],
  ["notifications", Bell],
  ["shared-ledgers", Link2],
  ["backup", Database],
  ["settings", Settings],
  ["help", HelpCircle],
  ["admin", Shield],
] as const;
const title = (s: string) =>
  s.replace("-", " ").replace(/^./, (c) => c.toUpperCase());
const when = (s: string) => format(new Date(s), "d MMM yyyy · h:mm a");
const search = (x: Row, q: string) =>
  [
    x.name,
    x.nickname,
    x.method,
    x.category,
    x.notes,
    x.tags,
    x.phone,
    x.date,
    x.amount && decimal(x.amount),
    x.type,
  ]
    .join(" ")
    .toLowerCase()
    .includes(q.toLowerCase());
export default function Ledger({
  store,
  path,
  username,
}: {
  store: Store;
  path: string;
  username: string;
}) {
  const { hide, mask } = usePrivacy();
  const demo = store.owner === "demo",
    guest = store.owner === "guest";
  const [page, show] = useState(
      ["demo", "welcome"].includes(path) ? "dashboard" : path,
    ),
    [id, pick] = useState(location.pathname.split("/")[2]),
    [draft, edit] = useState<Row>(),
    [modal, open] = useState(path === "welcome" ? "Welcome to kitna-re" : ""),
    [q, query] = useState(""),
    [filter, filterBy] = useState("All"),
    [count, more] = useState(40),
    [collapsed, toggle] = useState(false),
    [menu, drawer] = useState(false),
    [currency, change] = useState<Row["currency"]>(
      localStorage[store.owner + "currency"] || "INR",
    ),
    [theme, themeSet] = useState(localStorage.theme || "system"),
    [status, update] = useState(""),
    [quick, write] = useState(""),
    [sorted, sort] = useState("Recent"),
    [language, speak] = useState(localStorage.language || "English"),
    [now, tick] = useState(new Date());
  const data = useLiveQuery(() => store.read(), [store]),
    pending = useLiveQuery(() => store.queue.count(), [store]) || 0,
    conflict = useLiveQuery(() => store.meta.get("conflict"), [store])?.data as
      Row | undefined;
  const rows = data || [],
    active = rows.filter((r) => !r.deleted),
    people = active.filter((r) => r.kind === "people"),
    groups = active.filter(
      (r) => r.kind === "groups" && r.currency === currency,
    ),
    profile = active.find((x) => x.kind === "settings"),
    current = people.find((x) => x.id === id),
    group = groups.find((x) => x.id === id),
    { balances, net, receive, pay, tx, last, running } = book(rows, currency),
    balance = balances[id] || 0;
  const directory = new Map(people.map((p) => [p.id, p.name]));
  const name = (id?: string) =>
    id === "me" ? "You" : directory.get(id || "") || "Unknown";
  const reminders = active
    .filter(
      (r) =>
        r.kind === "reminders" &&
        r.currency === currency &&
        balances[r.person!],
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const due = reminders.filter((x) => new Date(x.date) <= now);
  const overdue = new Set<string>(),
    closed = new Set<string>(),
    today = day(now);
  for (const t of tx) {
    const key = t.person!;
    if (!running[t.id] || Math.sign(running[t.id]) !== Math.sign(balances[key]))
      closed.add(key);
    else if (
      !closed.has(key) &&
      t.due &&
      t.due < today &&
      Math.sign(delta(t)) === Math.sign(balances[key])
    )
      overdue.add(key);
  }
  const late = (pid: string) => overdue.has(pid);
  const go = (p: string, target = "") => {
    show(p);
    pick(target);
    drawer(false);
    open("");
    query("");
    filterBy("All");
    more(40);
    history.pushState(
      { p, target },
      "",
      demo
        ? "/demo#" + p + "/" + target
        : "/" + p + (target ? "/" + target : ""),
    );
    window.scrollTo(0, 0);
  };
  const money = (n: number) => (hide ? "••••" : fmt(n, currency));
  const value = (n: number) => (
    <strong className={n > 0 ? "positive" : n < 0 ? "negative" : ""}>
      {money(n)}
    </strong>
  );
  const label = (n: number) =>
    n > 0 ? "To receive" : n < 0 ? "To pay" : "Settled";
  const save = async (...changes: Row[]) => {
    try {
      await store.save(...changes);
      toast.success("Saved on this device");
      return true;
    } catch (e) {
      toast.error(String(e));
      return false;
    }
  };
  const add = (type?: Row["type"], person = current?.id) => {
    open("");
    edit(
      people.length
        ? { ...row("transactions", currency), type, person }
        : row("people", currency),
    );
  };
  const newPerson = () => edit(row("people", currency));
  const remind = (person = current?.id) =>
    edit({
      ...row("reminders", currency, "Payment reminder"),
      person,
      date: addDays(new Date(), 1).toISOString(),
    });
  const retry = useRef(0),
    backoff = useRef(1000),
    blocked = useRef("");
  const runSync = useCallback(
    async function execute(manual = false) {
      clearTimeout(retry.current);
      if (!navigator.onLine) {
        update("Offline");
        return;
      }
      if (!store.cloud) {
        update("Saved locally");
        return;
      }
      if (!manual && blocked.current === store.owner) return;
      blocked.current = "";
      update("Syncing…");
      try {
        await store.sync();
        backoff.current = 1000;
        update("Synced");
      } catch (e) {
        const message = String(e).replace("Error: ", "");
        update(message);
        if (message === "Login required" || message === "Sync forbidden") {
          blocked.current = store.owner;
          return;
        }
        retry.current = window.setTimeout(() => execute(), backoff.current);
        backoff.current = Math.min(60000, backoff.current * 2);
      }
    },
    [store],
  );
  const sync = useCallback(() => {
    void runSync(true);
  }, [runSync]);
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      if (id && id !== "new")
        store.read().then((rows) => {
          const r = rows.find((x) => x.id === id && !x.deleted);
          if (
            r &&
            ((page === "transactions" && r.kind === "transactions") ||
              (page === "people" &&
                location.pathname.endsWith("/edit") &&
                r.kind === "people"))
          )
            edit(r);
        });
      if (id === "new")
        edit(
          row(
            page === "groups"
              ? "groups"
              : page === "transactions"
                ? "transactions"
                : "people",
            currency,
          ),
        );
      history.replaceState({ p: page, target: id }, "");
    }
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        query("");
        open("Search");
      }
    };
    const pop = (e: PopStateEvent) => {
      show(e.state?.p || "dashboard");
      pick(e.state?.target || "");
      open("");
      edit(undefined);
      query("");
    };
    window.addEventListener("keydown", key);
    window.addEventListener("popstate", pop);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("popstate", pop);
    };
  }, [page, id, currency, store]);
  useEffect(() => {
    const run = () => {
      tick(new Date());
      void runSync();
    };
    const timer = setInterval(run, 45000),
      soon = setTimeout(() => {
        void runSync();
      }, 350);
    for (const event of ["online", "offline", "focus"])
      window.addEventListener(event, run);
    navigator.serviceWorker?.addEventListener("message", run);
    return () => {
      clearTimeout(retry.current);
      clearInterval(timer);
      clearTimeout(soon);
      for (const event of ["online", "offline", "focus"])
        window.removeEventListener(event, run);
      navigator.serviceWorker?.removeEventListener("message", run);
    };
  }, [runSync, pending]);
  if (!data) return <div className="center">Loading balances…</div>;
  const personList = people
    .filter(
      (p) =>
        search(p, q) &&
        (filter === "Archived") === !!p.archived &&
        (filter === "All" ||
          filter === "Archived" ||
          filter === label(balances[p.id] || 0) ||
          (filter === "Overdue" && late(p.id)) ||
          (filter === "Favorites" && p.favorite)),
    )
    .sort((a, b) =>
      sorted === "Name"
        ? a.name.localeCompare(b.name)
        : sorted === "Highest"
          ? Math.abs(balances[b.id] || 0) - Math.abs(balances[a.id] || 0)
          : Number(!!b.favorite) - Number(!!a.favorite) ||
            (last[b.id]?.date || b.date).localeCompare(
              last[a.id]?.date || a.date,
            ),
    );
  const avatar = (p: Row) => (
    <span className="avatar">
      {p.image ? (
        <img src={p.image} alt="" />
      ) : (
        p.name.slice(0, 2).toUpperCase()
      )}
    </span>
  );
  const personRow = (p: Row) => {
    const n = balances[p.id] || 0;
    return (
      <button className="entry" key={p.id} onClick={() => go("people", p.id)}>
        {avatar(p)}
        <span>
          {p.name} {p.favorite && "★"}{" "}
          {reminders.some((r) => r.person === p.id) && <Bell size={13} />}
          <small>
            {last[p.id]?.name || p.relationship || "No activity"} ·{" "}
            {format(new Date(last[p.id]?.date || p.date), "d MMM")}
          </small>
        </span>
        <span>
          {value(n)}
          <small>
            {late(p.id) ? "Overdue · " : ""}
            {label(n)}
          </small>
        </span>
      </button>
    );
  };
  const filtered = tx.filter(
    (t) =>
      (!current || t.person === id) &&
      (search(t, q) ||
        name(t.person).toLowerCase().includes(q.toLowerCase())) &&
      (filter === "All" ||
        filter === t.type ||
        page !== "transactions" ||
        (filter === "This month" &&
          day(new Date(t.date)).slice(0, 7) === today.slice(0, 7))),
  );
  const historyList = (list: Row[]) =>
    list.map((t, i) => (
      <div key={t.id}>
        {current &&
          (!i || day(new Date(list[i - 1].date)) !== day(new Date(t.date))) && (
            <h4>{format(new Date(t.date), "EEEE, d MMM yyyy")}</h4>
          )}
        <button className="entry" onClick={() => edit(t)}>
          <span className={"avatar " + (delta(t) > 0 ? "in" : "out")}>
            {delta(t) > 0 ? <ArrowDownLeft /> : <ArrowUpRight />}
          </span>
          <span>
            {current ? t.name || t.type : name(t.person)}
            <small>
              {t.type} · {current ? t.method : t.name}
            </small>
            <small>
              {when(t.date)} {t.image ? "· Receipt" : ""}
            </small>
          </span>
          <span>
            {value(delta(t))}
            <small>Bal. {money(running[t.id])}</small>
          </span>
        </button>
        {(current || page === "transactions") && (
          <div className="chips">
            <button
              onClick={() =>
                edit({
                  ...t,
                  id: crypto.randomUUID(),
                  date: new Date().toISOString(),
                  version: 0,
                })
              }
            >
              Duplicate
            </button>
            <button
              onClick={() =>
                share(
                  [
                    name(t.person),
                    t.type,
                    money(delta(t)),
                    t.name,
                    when(t.date),
                  ].join(" · "),
                )
              }
            >
              Share
            </button>
            {t.type?.startsWith("Repayment") && (
              <button
                onClick={() =>
                  edit({
                    ...row("transactions", currency, "Reversal of " + t.id),
                    amount: t.amount,
                    type: delta(t) > 0 ? types[1] : types[0],
                    person: t.person,
                  })
                }
              >
                Reverse
              </button>
            )}
          </div>
        )}
      </div>
    ));
  const reminderRows = (list: Row[]) =>
    list.map((r) => {
      const n = balances[r.person!],
        text =
          r.notes ||
          "Hi " +
            name(r.person) +
            ", a reminder about " +
            money(Math.abs(n)).replace("+", "") +
            (n > 0 ? " due to me." : " I owe you.");
      return (
        <div className="stack panel" key={r.id}>
          <div className="line">
            <b>
              {name(r.person)} · {r.name}
            </b>
            {value(n)}
          </div>
          <small>
            {when(r.date)} · {r.repeat || "Once"}
          </small>
          <p>{text}</p>
          <div className="chips">
            <button onClick={() => edit(r)}>Edit</button>
            <a
              className="btn"
              href={"https://wa.me/?text=" + encodeURIComponent(text)}
            >
              WhatsApp
            </a>
            <a
              className="btn"
              href={"mailto:?body=" + encodeURIComponent(text)}
            >
              Email
            </a>
            <a
              className="btn"
              download="reminder.ics"
              href={
                "data:text/calendar," +
                encodeURIComponent(
                  [
                    "BEGIN:VCALENDAR",
                    "VERSION:2.0",
                    "BEGIN:VEVENT",
                    "UID:" + r.id,
                    "DTSTART:" +
                      r.date.replace(/[-:]/g, "").replace(".000", ""),
                    "SUMMARY:Payment reminder",
                    "END:VEVENT",
                    "END:VCALENDAR",
                  ].join("\r\n"),
                )
              }
            >
              Calendar
            </a>
            <button
              onClick={() =>
                save(
                  r.repeat && r.repeat !== "Once"
                    ? {
                        ...r,
                        date: (r.repeat === "Monthly"
                          ? addMonths(new Date(r.date), 1)
                          : addDays(
                              new Date(r.date),
                              r.repeat === "Daily" ? 1 : 7,
                            )
                        ).toISOString(),
                      }
                    : { ...r, deleted: true },
                )
              }
            >
              Done
            </button>
          </div>
        </div>
      );
    });
  const empty = (s: string) => (
    <div className="empty">
      <img width="132" src="/buddies.svg" alt="" />
      {s}
    </div>
  );
  const input = (
    <input
      type="search"
      aria-label="Search"
      placeholder="Search records…"
      value={q}
      onChange={(e) => query(e.target.value)}
    />
  );
  const options = (list: string[]) => (
    <div className="chips">
      {list.map((t) => (
        <button
          className={filter === t ? "active" : ""}
          key={t}
          onClick={() => filterBy(t)}
        >
          {t}
        </button>
      ))}
    </div>
  );
  const heading = (s: string, p: string) => (
    <div className="line">
      <h3>{s}</h3>
      <button onClick={() => go(p)}>View all</button>
    </div>
  );
  const selected = profile?.name || username || (demo ? "Dinesh" : "Guest");
  const repeats = recurring(tx, now);
  const main = page === "dashboard";
  const code =
    "upi://pay?" +
    new URLSearchParams({
      pa: profile?.upi || "",
      pn: selected,
      am: decimal(balance),
      cu: "INR",
    }).toString();
  return (
    <div
      className={
        "app " +
        theme +
        (collapsed ? " collapsed" : "") +
        (menu ? " drawn" : "")
      }
    >
      <aside>
        <div className="line">
          <Brand />
          <button
            aria-label="Toggle sidebar"
            onClick={() => {
              toggle(!collapsed);
              drawer(false);
            }}
          >
            <PanelLeft />
          </button>
        </div>
        {nav
          .filter(
            ([p]) => store.cloud || !["admin", "shared-ledgers"].includes(p),
          )
          .map(([p, Icon]) => (
            <button
              key={p}
              title={title(p)}
              className={p === page ? "active" : ""}
              onClick={() => go(p)}
            >
              <Icon />
              <span>{title(p)}</span>
            </button>
          ))}
        <div className="cluster">
          <span className="avatar">{selected[0]}</span>
          <span>
            {selected}
            <small>
              {demo ? "Demo" : guest ? "Local only" : "Cloud account"}
            </small>
          </span>
        </div>
      </aside>
      {menu && <div className="shade" onClick={() => drawer(false)} />}
      <MotionConfig reducedMotion="user">
        <motion.main
          key={page + id}
          initial={{ opacity: 0.65, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className="stack workspace"
        >
          <div className="line top">
            <div className="cluster">
              <button
                className="mobile"
                aria-label="Menu"
                onClick={() => drawer(true)}
              >
                <Menu />
              </button>
              <small>{format(now, "EEE, d MMM yyyy")}</small>
            </div>
            <div className="cluster">
              <button title="Sync" onClick={sync}>
                <RefreshCw />
                {conflict
                  ? "Conflict"
                  : pending
                    ? pending + " pending"
                    : status}
              </button>
              <button
                aria-label="Search"
                onClick={() => {
                  query("");
                  open("Search");
                }}
              >
                <Search />
              </button>
              <button
                aria-label="Notifications"
                onClick={() => go("notifications")}
              >
                <Bell />
                {due.length + repeats.length || ""}
              </button>
            </div>
          </div>
          {demo && (
            <div className="notice line">
              Demo · Sample records only<a href="/register">Get started →</a>
            </div>
          )}
          {guest && (
            <div className="notice line">
              Guest · Clearing browser data deletes your ledger.
              <a href="/login">Log in →</a>
            </div>
          )}
          {conflict && (
            <button className="black" onClick={() => open("Resolve conflict")}>
              Review conflicting changes
            </button>
          )}
          {status === "Login required" && (
            <a href="/login">Log in again to sync</a>
          )}
          <div className="line">
            <h2>
              {main ? (
                (language === "Hindi"
                  ? "नमस्ते"
                  : language === "Hinglish"
                    ? "Namaste"
                    : "Good " +
                      (now.getHours() < 12
                        ? "morning"
                        : now.getHours() < 17
                          ? "afternoon"
                          : "evening")) +
                ", " +
                selected
              ) : current || group ? (
                <button onClick={() => go(page)}>
                  <ArrowLeft />
                  {title(page)}
                </button>
              ) : (
                title(page)
              )}
            </h2>
            <div className="cluster">
              <button aria-label="Privacy mode" onClick={() => mask(!hide)}>
                {hide ? <EyeOff /> : <Eye />}
              </button>
              <button className="lime" onClick={() => add()}>
                <Plus />
                {people.length ? "Add transaction" : "Add person"}
              </button>
            </div>
          </div>
          {(main || page === "notifications") &&
            repeats.map((t) => (
              <div className="line notice" key={t.id}>
                Recurring · {name(t.person)} · {money(delta(t))} ·{" "}
                {when(nextDate(t))}
                <button
                  onClick={() =>
                    edit({
                      ...t,
                      id: crypto.randomUUID(),
                      date: nextDate(t),
                      previous: t.id,
                      version: 0,
                      image: undefined,
                      template: false,
                      due: "",
                    })
                  }
                >
                  Review entry
                </button>
              </div>
            ))}
          {main && (
            <>
              <div className="grid2">
                <div className="balance stack">
                  <div>Net outstanding balance · {currency}</div>
                  <h2>{money(net)}</h2>
                  <div className="pair">
                    <div>
                      To receive<strong>{money(receive)}</strong>
                    </div>
                    <div>
                      To pay<strong>{money(pay)}</strong>
                    </div>
                  </div>
                </div>
                <div className="panel stack">
                  <h3>Quick actions</h3>
                  <div className="pair">
                    <button onClick={newPerson}>
                      <UserPlus />
                      Add person
                    </button>
                    <button onClick={() => add(types[0])}>
                      <ArrowUpRight />
                      Give money
                    </button>
                    <button onClick={() => add(types[1])}>
                      <ArrowDownLeft />
                      Borrow
                    </button>
                    <button onClick={() => remind()}>
                      <Clock3 />
                      Reminder
                    </button>
                    <button onClick={() => open("Quick add")}>
                      <Mic />
                      Quick add
                    </button>
                    <button onClick={() => open("More actions")}>
                      <Ellipsis />
                      More
                    </button>
                  </div>
                </div>
              </div>
              <div className="tiles">
                {[
                  ["People", people.length],
                  ["Settled", people.filter((x) => !balances[x.id]).length],
                  ["Overdue", people.filter((x) => late(x.id)).length],
                  [
                    "This month",
                    tx.filter(
                      (t) =>
                        day(new Date(t.date)).slice(0, 7) === today.slice(0, 7),
                    ).length,
                  ],
                ].map(([s, n]) => (
                  <button
                    className="panel line"
                    key={s}
                    onClick={() => {
                      go(s === "This month" ? "transactions" : "people");
                      if (
                        s === "Overdue" ||
                        s === "Settled" ||
                        s === "This month"
                      )
                        filterBy(String(s));
                    }}
                  >
                    {s}
                    <h3>{n}</h3>
                  </button>
                ))}
              </div>
              <div className="grid2">
                <section className="panel">
                  {heading("Recent people", "people")}
                  {personList.slice(0, 5).map(personRow)}
                  {!personList.length &&
                    empty("Add your first person to get started.")}
                </section>
                <section className="panel">
                  {heading("Recent transactions", "transactions")}
                  {historyList(tx.slice(0, 5))}
                  {!tx.length && empty("Your latest entries will appear here.")}
                </section>
              </div>
              {reminders.length > 0 &&
                heading("Upcoming reminders", "reminders")}
              {reminderRows(reminders.slice(0, 3))}
              <Reports owner={selected} rows={tx} money={money} compact />
            </>
          )}
          {page === "people" && !current && (
            <>
              <div className="cluster">
                <button className="black" onClick={newPerson}>
                  <UserPlus />
                  Add person
                </button>
                {"contacts" in navigator && (
                  <button
                    onClick={async () => {
                      try {
                        const picker = (
                          navigator as Navigator & { contacts: unknown }
                        ).contacts as {
                          select: (
                            fields: string[],
                            opts: { multiple: boolean },
                          ) => Promise<
                            { name: string[]; tel: string[]; email: string[] }[]
                          >;
                        };
                        const [p] = await picker.select(
                          ["name", "tel", "email"],
                          { multiple: false },
                        );
                        if (p)
                          edit({
                            ...row("people", currency, p.name?.[0]),
                            phone: p.tel?.[0],
                            email: p.email?.[0],
                          });
                      } catch {
                        toast.info("Contact picker closed or unavailable");
                      }
                    }}
                  >
                    Import contact
                  </button>
                )}
                <select
                  aria-label="Sort"
                  value={sorted}
                  onChange={(e) => sort(e.target.value)}
                >
                  {["Recent", "Name", "Highest"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              {input}
              {options([
                "All",
                "Favorites",
                "To receive",
                "To pay",
                "Settled",
                "Overdue",
                "Archived",
              ])}
              <div className="panel">
                {personList.slice(0, count).map(personRow)}
                {!personList.length && empty("No people here yet.")}
              </div>
            </>
          )}
          {current && (
            <>
              <section className="panel stack">
                <div className="line">
                  <div className="cluster">
                    {avatar(current)}
                    <h2>{current.name}</h2>
                  </div>
                  <div>
                    <small>{label(balance)}</small>
                    <h2>{value(balance)}</h2>
                  </div>
                </div>
                <div className="chips">
                  <button
                    aria-label="Favorite"
                    onClick={() =>
                      save({ ...current, favorite: !current.favorite })
                    }
                  >
                    <Star fill={current.favorite ? "currentColor" : "none"} />
                  </button>
                  <button onClick={() => edit(current)}>Edit profile</button>
                  <button
                    onClick={() =>
                      save({ ...current, archived: !current.archived })
                    }
                  >
                    {current.archived ? "Restore" : "Archive"}
                  </button>
                  {current.phone && (
                    <>
                      <a className="btn" href={"tel:" + current.phone}>
                        Call
                      </a>
                      <a
                        className="btn"
                        href={
                          "https://wa.me/" + current.phone.replace(/\D/g, "")
                        }
                      >
                        WhatsApp
                      </a>
                    </>
                  )}
                  <button onClick={() => remind()}>Reminder</button>
                  {!!balance && (
                    <button
                      className="black"
                      onClick={() =>
                        edit({
                          ...row("transactions", currency, "Settlement"),
                          type: balance > 0 ? types[2] : types[3],
                          person: id,
                          amount: Math.abs(balance),
                        })
                      }
                    >
                      Settle balance
                    </button>
                  )}
                  {balance > 0 && currency === "INR" && (
                    <button
                      onClick={() =>
                        profile?.upi
                          ? open("UPI request")
                          : edit(profile || row("settings", currency, selected))
                      }
                    >
                      Request via UPI
                    </button>
                  )}
                  <button onClick={() => open("Statement")}>Statement</button>
                  <button
                    onClick={() =>
                      share(
                        current.name +
                          " · " +
                          label(balance) +
                          " " +
                          money(balance) +
                          "\n" +
                          filtered
                            .map((t) =>
                              [
                                when(t.date),
                                t.type,
                                t.name,
                                money(delta(t)),
                              ].join(" "),
                            )
                            .join("\n"),
                      )
                    }
                  >
                    Share
                  </button>
                  <button onClick={() => open("Merge profiles")}>Merge</button>
                </div>
                <div className="pair">
                  {types.map((t) => (
                    <p key={t}>
                      {t}{" "}
                      {money(
                        sum(
                          tx
                            .filter((x) => x.person === id && x.type === t)
                            .map((x) => x.amount!),
                        ),
                      )}
                    </p>
                  ))}
                </div>
                <small>
                  {last[id]
                    ? differenceInCalendarDays(now, new Date(last[id].date)) +
                      " days since last activity"
                    : "No transactions"}
                </small>
              </section>
              <div className="pair">
                <button className="lime" onClick={() => add(types[0])}>
                  Money given
                </button>
                <button className="black" onClick={() => add(types[1])}>
                  Money taken
                </button>
              </div>
            </>
          )}
          {(page === "transactions" || current) && (
            <>
              {input}
              {page === "transactions" &&
                options(["All", "This month", ...types])}
              <div className="panel">
                {historyList(filtered.slice(0, count))}
                {!filtered.length && empty("No matching transactions.")}
              </div>
            </>
          )}
          {(page === "transactions" || current
            ? filtered.length
            : page === "people"
              ? personList.length
              : 0) > count && (
            <button onClick={() => more(count + 40)}>Load more</button>
          )}
          {["notifications", "reminders"].includes(page) && (
            <>
              <button className="black" onClick={() => remind()}>
                Set reminder
              </button>
              {reminderRows(page === "notifications" ? due : reminders)}
              {!(page === "notifications" ? due : reminders).length &&
                empty("No active reminders for outstanding balances.")}
            </>
          )}
          {page === "groups" &&
            (!group ? (
              <>
                <button
                  className="black"
                  onClick={() => edit(row("groups", currency))}
                >
                  Create group
                </button>
                <p>Group balances are separate from personal ledgers.</p>
                {groups.map((g) => (
                  <button
                    className="panel line"
                    key={g.id}
                    onClick={() => go(page, g.id)}
                  >
                    {g.name}
                    <small>{g.members!.length + 1} members</small>
                  </button>
                ))}
              </>
            ) : (
              <>
                <h2>{group.name}</h2>
                <div className="cluster">
                  <button onClick={() => edit(group)}>Edit members</button>
                  <GroupReport
                    expenses={active.filter((x) => x.group === id)}
                    name={name}
                  />
                  <button
                    className="black"
                    onClick={() =>
                      edit({ ...row("groupExpenses", currency), group: id })
                    }
                  >
                    Add expense
                  </button>
                </div>
                {debts(active.filter((x) => x.group === id)).map(
                  ({ from, to, amount }) => (
                    <div className="panel line" key={from + to}>
                      {name(from)} owes {name(to)} {money(amount)}
                      <button
                        onClick={() =>
                          confirm("Confirm payment already made?") &&
                          save({
                            ...row("groupExpenses", currency, "Settlement"),
                            group: id,
                            paid: { [from]: amount },
                            shares: { [to]: amount },
                            amount,
                          })
                        }
                      >
                        Settle
                      </button>
                    </div>
                  ),
                )}
                {active
                  .filter((x) => x.group === id)
                  .map((x) => (
                    <button
                      className="panel line"
                      key={x.id}
                      onClick={() => edit(x)}
                    >
                      {x.name} {money(x.amount!)}
                    </button>
                  ))}
              </>
            ))}
          {page === "reports" && (
            <Insights rows={tx} people={people} money={money} />
          )}
          {page === "reports" && (
            <Reports
              owner={selected}
              rows={tx}
              money={money}
              people={people}
              running={running}
            />
          )}
          {page === "backup" && (
            <Backup {...{ store, rows, tx, people, running }} />
          )}
          {page === "shared-ledgers" && store.cloud && (
            <Shared currency={currency} />
          )}
          {page === "admin" && store.cloud && <Admin />}
          {["settings", "help"].includes(page) && (
            <Tools
              {...{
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
              }}
            />
          )}
        </motion.main>
      </MotionConfig>
      <nav className="bottom">
        {[nav[0], nav[1], ["add", Plus] as const, nav[2], nav[9]].map(
          ([s, I]) => (
            <button
              key={s}
              className={s === "add" ? "lime" : s === page ? "chosen" : ""}
              onClick={() => (s === "add" ? add() : go(s))}
            >
              <I />
              {s === "dashboard"
                ? "Home"
                : s === "transactions"
                  ? "Activity"
                  : title(s)}
            </button>
          ),
        )}
      </nav>
      {draft && (
        <Editor
          key={draft.id}
          r={draft}
          {...{ edit, store, rows, balances }}
          close={() => edit(undefined)}
        />
      )}
      {modal && !draft && (
        <Dialog title={modal} close={() => open("")}>
          {modal === "Search" && (
            <>
              {input}
              <h3>People</h3>
              {personList.slice(0, 10).map(personRow)}
              <h3>Activity</h3>
              {historyList(filtered.slice(0, 10))}
              {groups
                .filter((x) => search(x, q))
                .map((x) => (
                  <button key={x.id} onClick={() => go("groups", x.id)}>
                    {x.name}
                  </button>
                ))}
            </>
          )}
          {modal === "Bulk entry" && (
            <Bulk
              store={store}
              people={people}
              currency={currency}
              close={() => open("")}
            />
          )}
          {modal === "More actions" && (
            <>
              <button onClick={() => open("Bulk entry")}>Bulk entry</button>
              {tx
                .filter((t) => t.template)
                .map((t) => (
                  <button
                    key={t.id}
                    onClick={() =>
                      edit({
                        ...t,
                        id: crypto.randomUUID(),
                        version: 0,
                        date: new Date().toISOString(),
                        image: undefined,
                        template: false,
                        previous: undefined,
                      })
                    }
                  >
                    Template · {name(t.person)} · {t.name} {money(delta(t))}
                  </button>
                ))}
              <button onClick={() => add(types[2])}>Receive repayment</button>
              <button onClick={() => add(types[3])}>Make repayment</button>
              <button onClick={() => add()}>
                <Camera />
                Add receipt with transaction
              </button>
              <button onClick={() => go("groups")}>Groups</button>
            </>
          )}
          {modal === "Quick add" && (
            <>
              <p>
                Try “Gave Rahul 500 for dinner” or “Aman se 1000 liye”. Check
                the preview before saving.
              </p>
              <input value={quick} onChange={(e) => write(e.target.value)} />
              <button
                onClick={() => {
                  type Speech = new () => {
                    lang: string;
                    onresult: (e: {
                      results: { transcript: string }[][];
                    }) => void;
                    onerror: () => void;
                    start: () => void;
                  };
                  const w = window as Window & {
                      SpeechRecognition?: Speech;
                      webkitSpeechRecognition?: Speech;
                    },
                    S = w.SpeechRecognition || w.webkitSpeechRecognition;
                  if (!S) return toast.info("Voice unavailable. Type instead.");
                  const s = new S();
                  s.lang = language === "Hindi" ? "hi-IN" : "en-IN";
                  s.onresult = (e) => write(e.results[0][0].transcript);
                  s.onerror = () => toast.error("Voice unavailable");
                  s.start();
                }}
              >
                <Mic /> Dictate · may require internet
              </button>
              <button
                className="lime"
                onClick={() => {
                  try {
                    edit({
                      ...row("transactions", currency),
                      ...parse(quick, people),
                    });
                    open("");
                  } catch (e) {
                    toast.error(String(e));
                  }
                }}
              >
                Preview
              </button>
            </>
          )}
          {modal === "Welcome to kitna-re" && (
            <>
              <p>
                Ab kisi ka hisab bhoolna nahi. Choose your preferences, add
                someone and record your first transaction. You can work offline
                after caching. Back up before clearing storage.
              </p>
              <Tools
                {...{
                  page: "welcome",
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
                }}
              />
              <button
                className="lime"
                onClick={() => {
                  go("dashboard");
                  newPerson();
                }}
              >
                Add first person
              </button>
              <button onClick={() => go("dashboard")}>Skip</button>
            </>
          )}
          {modal === "Statement" && (
            <Reports
              owner={selected}
              rows={filtered}
              people={people}
              money={money}
              running={running}
            />
          )}
          {modal === "UPI request" && (
            <>
              <QRCodeSVG value={code} />
              <a href={code}>Open payment app</a>
              <button onClick={() => share(code)}>Share request</button>
              <button
                onClick={() => navigator.clipboard.writeText(profile!.upi!)}
              >
                Copy UPI ID
              </button>
              <p>Verify payment independently before settling.</p>
            </>
          )}
          {modal === "Merge profiles" &&
            people
              .filter((p) => p.id !== id)
              .map((p) => (
                <button
                  key={p.id}
                  onClick={async () => {
                    if (rows.some((g) => g.members?.includes(p.id)))
                      return toast.error("Remove group membership first");
                    if (
                      confirm(
                        "Move all entries from " +
                          p.name +
                          " to " +
                          current?.name +
                          "?",
                      ) &&
                      (await save(
                        ...rows
                          .filter((x) => x.person === p.id)
                          .map((x) => ({ ...x, person: id })),
                        { ...p, deleted: true },
                      ))
                    )
                      open("");
                  }}
                >
                  {p.name}
                </button>
              ))}
          {modal === "Resolve conflict" &&
            conflict &&
            [false, true].map((keep) => {
              const r = keep
                ? rows.find((x) => x.id === conflict.id)!
                : conflict;
              return (
                <div key={String(keep)}>
                  <pre>
                    {JSON.stringify(
                      { ...r, image: r.image ? "Attached" : undefined },
                      null,
                      2,
                    )}
                  </pre>
                  <button
                    onClick={async () => {
                      if (
                        confirm(
                          "Use this version? Other versions stay in history.",
                        )
                      ) {
                        await store.resolve(conflict, keep);
                        open("");
                        sync();
                      }
                    }}
                  >
                    Keep {keep ? "device" : "server"} version
                  </button>
                </div>
              );
            })}
        </Dialog>
      )}
    </div>
  );
}
