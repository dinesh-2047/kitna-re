import { useState } from "react";
import { addDays, addMonths, format, differenceInCalendarDays } from "date-fns";
import { toast } from "sonner";
import { Row, types, minor, row, decimal, delta, sum } from "@/lib/finance";
import { Store } from "@/lib/local";
import { download } from "@/lib/files";
import Papa from "papaparse";
import { errorText } from "@/lib/messages";
export function Bulk({
  store,
  people,
  currency,
  close,
}: {
  store: Store;
  people: Row[];
  currency: Row["currency"];
  close: () => void;
}) {
  const [text, set] = useState(""),
    [items, show] = useState<Row[]>([]);
  return (
    <>
      <p>
        One entry per line. Use exact names and one of lent, borrowed, received
        or repaid. Repeated lines create separate entries.
      </p>
      <textarea
        rows={6}
        placeholder="Name, lent, amount, reason"
        value={text}
        onChange={(e) => {
          set(e.target.value);
          show([]);
        }}
      />
      {items.map((x) => (
        <div key={x.id}>
          {people.find((p) => p.id === x.person)?.name} · {x.type} · {currency}{" "}
          {decimal(x.amount!)} · {x.name}
        </div>
      ))}
      <button
        className="lime"
        onClick={async () => {
          try {
            if (items.length) {
              await store.save(...items);
              close();
              toast.success("Saved " + items.length + " entries");
              return;
            }
            const lines = text.trim().split("\n");
            show(
              lines.map((line, i) => {
                const [name, type, amount, ...reason] = line
                  .split(",")
                  .map((x) => x.trim());
                const found = people.filter(
                  (p) => p.name.toLowerCase() === name.toLowerCase(),
                );
                const direction =
                  types[
                    ["lent", "borrowed", "received", "repaid"].indexOf(
                      type?.toLowerCase(),
                    )
                  ];
                if (found.length !== 1 || !direction)
                  throw Error("Check name or type on line " + (i + 1));
                return {
                  ...row("transactions", currency, reason.join(", ")),
                  date: new Date(Date.now() - lines.length + i).toISOString(),
                  person: found[0].id,
                  type: direction,
                  amount: minor(amount),
                };
              }),
            );
          } catch (e) {
            toast.error(errorText(e));
          }
        }}
      >
        {items.length ? "Confirm all" : "Preview"}
      </button>
    </>
  );
}
export function nextDate(t: Row) {
  const d = new Date(t.date);
  return (
    t.repeat === "Monthly"
      ? addMonths(d, 1)
      : addDays(d, t.repeat === "Daily" ? 1 : 7)
  ).toISOString();
}
export function recurring(tx: Row[], now: Date) {
  const posted = new Set(tx.map((t) => t.previous));
  return tx.filter(
    (x) =>
      x.repeat &&
      x.repeat !== "Once" &&
      !posted.has(x.id) &&
      nextDate(x) <= now.toISOString(),
  );
}
export function Insights({
  rows,
  people,
  money,
}: {
  rows: Row[];
  people: Row[];
  money: (n: number) => string;
}) {
  const ages = new Map<string, number>(),
    balances = new Map<string, number>(),
    days: number[] = [],
    activity = new Map<string, number>(),
    now = new Date();
  for (const r of [...rows].reverse()) {
    const id = r.person!,
      prior = balances.get(id) || 0,
      n = sum([prior, delta(r)]);
    balances.set(id, n);
    if (!n || Math.sign(prior) !== Math.sign(n)) {
      if (prior && ages.has(id) && r.type?.startsWith("Repayment"))
        days.push(
          differenceInCalendarDays(new Date(r.date), new Date(ages.get(id)!)),
        );
      ages.set(id, Date.parse(r.date));
    }
    const d = format(new Date(r.date), "yyyy-MM-dd");
    activity.set(d, (activity.get(d) || 0) + 1);
  }
  return (
    <div className="panel stack">
      <h3>Outstanding balances</h3>
      <small>
        Across all dates · age since the balance last opened or changed
        direction
      </small>
      {people
        .filter((p) => balances.get(p.id))
        .map((p) => (
          <div className="line" key={p.id}>
            <b>{p.name}</b>
            <span>
              {money(balances.get(p.id)!)} ·{" "}
              {differenceInCalendarDays(now, new Date(ages.get(p.id)!))} days
            </span>
          </div>
        ))}
      {!!days.length && (
        <p>
          Average time to settle by repayment ·{" "}
          {Math.round(sum(days) / days.length)} days
        </p>
      )}
      <button
        onClick={() =>
          download(
            Papa.unparse(
              [
                ["Person", "Balance", "Days"],
                ...people.map((p) => [
                  p.name,
                  money(balances.get(p.id) || 0),
                  balances.get(p.id)
                    ? differenceInCalendarDays(now, new Date(ages.get(p.id)!))
                    : 0,
                ]),
              ],
              { escapeFormulae: true },
            ),
            "balances.csv",
          )
        }
      >
        Download balances CSV
      </button>
      <h3>Activity · Last 12 weeks</h3>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(12,1fr)",
          gap: 4,
        }}
      >
        {Array.from({ length: 84 }, (_, i) => {
          const d = format(addDays(now, i - 83), "yyyy-MM-dd"),
            n = activity.get(d) || 0;
          return (
            <span
              key={d}
              title={d + " · " + n + " entries"}
              style={{
                borderRadius: 5,
                fontSize: 12,
                textAlign: "center",
                paddingBlock: 4,
                color: n ? "#122009" : "var(--muted)",
                background: n > 3 ? "#80c222" : n ? "#c5f676" : "var(--bg)",
              }}
            >
              {n || "·"}
            </span>
          );
        })}
      </div>
    </div>
  );
}
export function GroupReport({
  expenses,
  name,
}: {
  expenses: Row[];
  name: (id: string) => string;
}) {
  return (
    <button
      onClick={() =>
        download(
          Papa.unparse(
            [
              [
                "Date",
                "Expense",
                "Currency",
                "Total",
                "Member",
                "Paid",
                "Share",
              ],
              ...expenses.flatMap((x) =>
                [
                  ...new Set([
                    ...Object.keys(x.paid!),
                    ...Object.keys(x.shares!),
                  ]),
                ].map((id) => [
                  x.date,
                  x.name,
                  x.currency,
                  decimal(x.amount!),
                  name(id),
                  decimal(x.paid?.[id] || 0),
                  decimal(x.shares?.[id] || 0),
                ]),
              ),
            ],
            { escapeFormulae: true },
          ),
          "group.csv",
        )
      }
    >
      Group CSV
    </button>
  );
}
