import { useState } from "react";
import { format } from "date-fns";
import { Plus, Download, Pencil, Trash2 } from "lucide-react";
import Papa from "papaparse";
import { toast } from "sonner";
import { Dialog } from "@/components/ui/dialog";
import { Row, row, minor, decimal, fmt, sum } from "@/lib/finance";
import { categories, methods, day } from "@/lib/entry";
import { download } from "@/lib/files";
import { Store } from "@/lib/local";
import { messages, errorText } from "@/lib/messages";

const tripCategories = [
  "Travel",
  "Stay",
  "Food",
  "Petrol",
  "Shopping",
  "Entertainment",
  "Medical",
  ...categories.filter(
    (c) =>
      ![
        "Travel",
        "Stay",
        "Food",
        "Petrol",
        "Shopping",
        "Entertainment",
        "Medical",
      ].includes(c),
  ),
];

const spend = (n: number, currency: string, hide: boolean) =>
  hide ? "••••" : fmt(Math.abs(n), currency).replace(/^\+/, "");

const dateInput = (iso?: string) =>
  iso ? format(new Date(iso), "yyyy-MM-dd'T'HH:mm") : "";

const tripRange = (trip: Row) => {
  const start = format(new Date(trip.date), "d MMM yyyy");
  if (!trip.due) return start;
  return start + " – " + format(new Date(trip.due + "T00:00:00"), "d MMM yyyy");
};

export function Trips({
  store,
  rows,
  currency,
  id,
  hide,
  go,
}: {
  store: Store;
  rows: Row[];
  currency: Row["currency"];
  id?: string;
  hide: boolean;
  go: (page: string, target?: string) => void;
}) {
  const [tripDraft, setTripDraft] = useState<Row>();
  const [expenseDraft, setExpenseDraft] = useState<Row>();
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [busy, setBusy] = useState(false);

  const active = rows.filter((r) => !r.deleted);
  const trips = active
    .filter((r) => r.kind === "trips" && r.currency === currency)
    .sort((a, b) => b.date.localeCompare(a.date));
  const allExpenses = active.filter(
    (r) => r.kind === "tripExpenses" && r.currency === currency,
  );
  const current = trips.find((t) => t.id === id);
  const tripExpenses = current
    ? allExpenses
        .filter((x) => x.group === current.id)
        .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    : [];

  const totalSpent = sum(tripExpenses.map((x) => x.amount || 0));
  const byCategory = new Map<string, number>();
  for (const x of tripExpenses) {
    const key = x.category || "Other";
    byCategory.set(key, sum([byCategory.get(key) || 0, x.amount || 0]));
  }
  const categoryBreakdown = [...byCategory.entries()].sort(
    (a, b) => b[1] - a[1],
  );
  const visibleExpenses =
    categoryFilter === "All"
      ? tripExpenses
      : tripExpenses.filter((x) => (x.category || "Other") === categoryFilter);

  const saveRecord = async (record: Row, onDone: () => void) => {
    setBusy(true);
    try {
      await store.save(record);
      toast.success(messages.saved);
      onDone();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    if (!current || !tripExpenses.length) return;
    download(
      Papa.unparse(
        [
          ["Date", "Item", "Category", "Method", "Currency", "Amount", "Notes"],
          ...tripExpenses.map((x) => [
            format(new Date(x.date), "yyyy-MM-dd HH:mm"),
            x.name,
            x.category || "Other",
            x.method || "",
            x.currency,
            decimal(x.amount || 0),
            x.notes || "",
          ]),
          ["", "Total", "", "", current.currency, decimal(totalSpent), ""],
        ],
        { escapeFormulae: true },
      ),
      (current.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-") || "trip") +
        "-expenses.csv",
    );
  };

  return (
    <div className="stack">
      {!current ? (
        <>
          <div className="line">
            <p>Track what you spend on each trip. Separate from personal balances.</p>
            <button
              className="lime"
              onClick={() => setTripDraft(row("trips", currency))}
            >
              <Plus />
              New trip
            </button>
          </div>
          {!trips.length ? (
            <div className="panel stack">
              <h3>No trips yet</h3>
              <p>Create a trip to log expenses and see your total spending.</p>
              <button
                className="black"
                onClick={() => setTripDraft(row("trips", currency))}
              >
                <Plus />
                Create your first trip
              </button>
            </div>
          ) : (
            <div className="stack">
              {trips.map((t) => {
                const items = allExpenses.filter((x) => x.group === t.id);
                const total = sum(items.map((x) => x.amount || 0));
                return (
                  <button
                    className="panel line entry"
                    key={t.id}
                    onClick={() => {
                      setCategoryFilter("All");
                      go("trips", t.id);
                    }}
                  >
                    <div style={{ textAlign: "left" }}>
                      <strong>{t.name}</strong>
                      <small style={{ display: "block" }}>
                        {tripRange(t)} · {items.length}{" "}
                        {items.length === 1 ? "expense" : "expenses"}
                      </small>
                    </div>
                    <strong>{spend(total, currency, hide)}</strong>
                  </button>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="balance stack">
            <div>
              {current.name} · {tripRange(current)}
            </div>
            <h2>{spend(totalSpent, currency, hide)}</h2>
            {current.notes && <small>{current.notes}</small>}
            <div className="pair">
              <div>
                Expenses
                <strong>{tripExpenses.length}</strong>
              </div>
              <div>
                Top category
                <strong>{categoryBreakdown[0]?.[0] || "—"}</strong>
              </div>
            </div>
          </div>

          <div className="cluster">
            <button
              className="lime"
              onClick={() =>
                setExpenseDraft({
                  ...row("tripExpenses", currency),
                  group: current.id,
                  category: "Travel",
                  method: methods[0],
                })
              }
            >
              <Plus />
              Add expense
            </button>
            <button onClick={() => setTripDraft(current)}>
              <Pencil />
              Edit trip
            </button>
            <button disabled={!tripExpenses.length} onClick={exportCsv}>
              <Download />
              Export CSV
            </button>
          </div>

          {!!categoryBreakdown.length && (
            <section className="panel stack">
              <h3>Spending by category</h3>
              {categoryBreakdown.map(([cat, amt]) => {
                const pct = totalSpent
                  ? Math.round((amt / totalSpent) * 100)
                  : 0;
                return (
                  <div className="stack" key={cat} style={{ gap: 6 }}>
                    <div className="line">
                      <span>
                        {cat} <small>· {pct}%</small>
                      </span>
                      <strong>{spend(amt, currency, hide)}</strong>
                    </div>
                    <div
                      style={{
                        height: 8,
                        borderRadius: 99,
                        background: "var(--line)",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: pct + "%",
                          height: "100%",
                          background: "var(--lime)",
                          borderRadius: 99,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {categoryBreakdown.length > 1 && (
            <div className="chips">
              {["All", ...categoryBreakdown.map(([cat]) => cat)].map((cat) => (
                <button
                  key={cat}
                  className={categoryFilter === cat ? "active" : ""}
                  onClick={() => setCategoryFilter(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          <section className="panel stack">
            <h3>Expenses</h3>
            {!visibleExpenses.length ? (
              <p>No expenses logged yet. Tap Add expense to record one.</p>
            ) : (
              visibleExpenses.map((x) => (
                <button
                  className="line entry"
                  key={x.id}
                  onClick={() => setExpenseDraft(x)}
                >
                  <div style={{ textAlign: "left" }}>
                    <b>{x.name}</b>
                    <small style={{ display: "block" }}>
                      {x.category || "Other"}
                      {x.method ? " · " + x.method : ""} ·{" "}
                      {format(new Date(x.date), "d MMM yyyy · h:mm a")}
                    </small>
                  </div>
                  <strong>{spend(x.amount || 0, currency, hide)}</strong>
                </button>
              ))
            )}
          </section>
        </>
      )}

      {tripDraft && (
        <Dialog
          title={tripDraft.version ? "Edit trip" : "New trip"}
          close={() => setTripDraft(undefined)}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const name = String(f.get("name") || "").trim();
              const start = String(f.get("start") || day(new Date()));
              const end = String(f.get("end") || "");
              const notes = String(f.get("notes") || "").trim();
              if (!name) {
                toast.error("Please enter a trip name.");
                return;
              }
              if (end && end < start) {
                toast.error("End date can't be before the start date.");
                return;
              }
              void saveRecord(
                {
                  ...tripDraft,
                  name,
                  date: new Date(start + "T00:00:00").toISOString(),
                  due: end || undefined,
                  notes: notes || undefined,
                },
                () => {
                  const isNew = !tripDraft.version;
                  setTripDraft(undefined);
                  if (isNew) go("trips", tripDraft.id);
                },
              );
            }}
          >
            <label>
              Trip name
              <input
                name="name"
                defaultValue={tripDraft.name}
                placeholder="Where are you going?"
                required
              />
            </label>
            <div className="pair">
              <label>
                Start date
                <input
                  type="date"
                  name="start"
                  defaultValue={day(new Date(tripDraft.date))}
                  required
                />
              </label>
              <label>
                End date (optional)
                <input
                  type="date"
                  name="end"
                  defaultValue={tripDraft.due || ""}
                />
              </label>
            </div>
            <label>
              Notes (optional)
              <textarea
                name="notes"
                rows={3}
                defaultValue={tripDraft.notes || ""}
                placeholder="Any details about this trip"
              />
            </label>
            <button className="lime" disabled={busy}>
              {tripDraft.version ? "Save changes" : "Create trip"}
            </button>
            {!!tripDraft.version && (
              <button
                type="button"
                className="negative"
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      "Move this trip to recently deleted? You can restore it from Settings.",
                    )
                  )
                    void saveRecord({ ...tripDraft, deleted: true }, () => {
                      setTripDraft(undefined);
                      go("trips");
                    });
                }}
              >
                <Trash2 />
                Delete trip
              </button>
            )}
          </form>
        </Dialog>
      )}

      {expenseDraft && (
        <Dialog
          title={expenseDraft.version ? "Edit expense" : "Add expense"}
          close={() => setExpenseDraft(undefined)}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const name = String(f.get("name") || "").trim();
              const rawAmount = String(f.get("amount") || "").trim();
              const category = String(f.get("category") || "Other");
              const method = String(f.get("method") || "");
              const when = String(f.get("date") || "");
              const notes = String(f.get("notes") || "").trim();
              try {
                if (!name) throw Error("Please enter what you spent on.");
                const amount = minor(rawAmount);
                void saveRecord(
                  {
                    ...expenseDraft,
                    name,
                    amount,
                    category,
                    method: method || undefined,
                    date: when
                      ? new Date(when).toISOString()
                      : expenseDraft.date,
                    notes: notes || undefined,
                  },
                  () => setExpenseDraft(undefined),
                );
              } catch (err) {
                toast.error(errorText(err));
              }
            }}
          >
            <label>
              What did you spend on?
              <input
                name="name"
                defaultValue={expenseDraft.name}
                placeholder="e.g. Fuel, hotel, lunch, cab"
                required
              />
            </label>
            <label>
              Amount ({currency})
              <input
                name="amount"
                inputMode="decimal"
                placeholder="0.00"
                defaultValue={
                  expenseDraft.amount ? decimal(expenseDraft.amount) : ""
                }
                required
              />
            </label>
            <div className="pair">
              <label>
                Category
                <select
                  name="category"
                  defaultValue={expenseDraft.category || "Travel"}
                >
                  {tripCategories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Paid by
                <select
                  name="method"
                  defaultValue={expenseDraft.method || methods[0]}
                >
                  {methods.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Date & time
              <input
                type="datetime-local"
                name="date"
                defaultValue={dateInput(expenseDraft.date)}
                required
              />
            </label>
            <label>
              Notes (optional)
              <textarea
                name="notes"
                rows={2}
                defaultValue={expenseDraft.notes || ""}
              />
            </label>
            <button className="lime" disabled={busy}>
              {expenseDraft.version ? "Save changes" : "Save expense"}
            </button>
            {!!expenseDraft.version && (
              <button
                type="button"
                className="negative"
                disabled={busy}
                onClick={() => {
                  if (confirm("Move this expense to recently deleted?"))
                    void saveRecord({ ...expenseDraft, deleted: true }, () =>
                      setExpenseDraft(undefined),
                    );
                }}
              >
                <Trash2 />
                Delete expense
              </button>
            )}
          </form>
        </Dialog>
      )}
    </div>
  );
}

