import { useState } from "react";
import {
  Row,
  types,
  minor,
  decimal,
  fmt,
  row,
  split,
  sum,
} from "@/lib/finance";
import { photo, categories, methods, day } from "@/lib/entry";
import { format } from "date-fns";
import { toast } from "sonner";
import { Dialog } from "@/components/ui/dialog";
import { messages, errorText } from "@/lib/messages";
import { Store } from "@/lib/local";
import { useLiveQuery } from "dexie-react-hooks";
export function Editor({
  r,
  close,
  store,
  rows,
  balances,
  edit,
}: {
  r: Row;
  close: () => void;
  store: Store;
  rows: Row[];
  balances: Record<string, number>;
  edit: (r: Row) => void;
}) {
  const { kind, currency } = r,
    isTx = kind === "transactions",
    person = kind === "people",
    rem = kind === "reminders",
    expense = kind === "groupExpenses";
  const [amount, set] = useState(r.amount ? decimal(r.amount) : ""),
    [type, choose] = useState(r.type),
    [busy, lock] = useState(false),
    [pid, select] = useState(r.person || ""),
    [mode, change] = useState(r.shares ? "Custom" : "Equal");
  const people = rows
    .filter((x) => x.kind === "people" && !x.deleted)
    .sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite));
  const members = [
    "me",
    ...(rows.find((x) => x.id === r.group)?.members || []),
  ];
  const label = (id: string) => people.find((p) => p.id === id)?.name || "You";
  const history = useLiveQuery(
    () => store.db.table("auditLogs").where("data.id").equals(r.id).toArray(),
    [r.id],
  );
  const common = [
    ...categories,
    ...rows
      .filter((x) => x.kind === "categories" && !x.deleted)
      .map((x) => x.name),
  ];
  const title = {
    people: "person",
    transactions: "transaction",
    groups: "group",
    groupExpenses: "expense",
    trips: "trip",
    tripExpenses: "expense",
    reminders: "reminder",
    settings: "profile",
    categories: "category",
    notifications: "notification",
    attachments: "image",
  }[kind];
  const field = (
    key: keyof Row,
    text: string,
    t = "text",
    required = false,
  ) => (
    <label key={key}>
      {text}
      <input
        name={key}
        required={required}
        type={t}
        maxLength={500}
        defaultValue={String(r[key] || "")}
      />
    </label>
  );
  const options = (key: keyof Row, text: string, values: string[]) => (
    <label>
      {text}
      <select name={key} defaultValue={String(r[key] || "")}>
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
  const image = (
    <>
      {r.image && <img src={r.image} alt="Saved attachment" />}
      <label>
        {person ? "Profile photo" : "Receipt"}
        <input
          type="file"
          name="file"
          accept="image/png,image/jpeg,image/webp"
        />
      </label>
    </>
  );
  return (
    <Dialog title={(r.version ? "Edit " : "Add ") + title} close={close}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          lock(true);
          const f = new FormData(e.currentTarget),
            v = (k: string) => String(f.get(k) || "").trim(),
            next = { ...r, name: v("name") },
            all = [next];
          try {
            for (const k of [
              "notes",
              "email",
              "phone",
              "relationship",
              "address",
              "tags",
              "nickname",
              "method",
              "category",
              "due",
              "reference",
              "upi",
            ] as const)
              if (f.has(k)) next[k] = v(k);
            if (f.has("file"))
              next.image = (await photo(f.get("file") as File)) || r.image;
            if (person) {
              if (
                people.some(
                  (p) =>
                    p.id !== r.id &&
                    (p.name.toLowerCase() === next.name.toLowerCase() ||
                      (p.phone && p.phone === next.phone)),
                ) &&
                !confirm("Possible duplicate. Save anyway?")
              )
                return;
              if (!r.version && amount)
                all.push({
                  ...row("transactions", currency, "Opening balance"),
                  person: r.id,
                  type: v("side") === "Receive" ? types[0] : types[1],
                  amount: minor(amount),
                });
            }
            if (isTx || rem) {
              next.person = pid;
              next.date =
                v("date") === format(new Date(r.date), "yyyy-MM-dd'T'HH:mm")
                  ? r.date
                  : new Date(v("date")).toISOString();
            }
            if (rem) next.repeat = v("repeat") as Row["repeat"];
            if (isTx) {
              if (!type) throw Error("Choose the transaction type");
              next.amount = minor(amount);
              next.type = type;
              next.template = f.has("template");
              next.repeat = v("repeat") as Row["repeat"];
              const bal = balances[pid] || 0;
              if (
                !r.version &&
                ((type === types[2] && next.amount > bal) ||
                  (type === types[3] && next.amount > -bal)) &&
                !confirm("This exceeds the outstanding balance. Proceed?")
              )
                return;
              if (
                !r.version &&
                rows.some(
                  (x) =>
                    x.kind === kind &&
                    !x.deleted &&
                    x.person === pid &&
                    x.currency === currency &&
                    x.amount === next.amount &&
                    x.type === type &&
                    x.date.slice(0, 10) === next.date.slice(0, 10),
                ) &&
                !confirm("Similar transaction today. Save another?")
              )
                return;
              if (f.has("alert") && next.due)
                all.push({
                  ...row("reminders", currency, next.name || "Payment due"),
                  person: pid,
                  date: new Date(next.due + "T09:00").toISOString(),
                  repeat: "Once",
                });
            }
            if (kind === "groups") {
              next.members = f.getAll("member").map(String);
              if (!next.members.length) throw Error("Select a member");
              if (
                r.members?.some(
                  (id) =>
                    !next.members!.includes(id) &&
                    rows.some(
                      (x) =>
                        !x.deleted &&
                        x.group === r.id &&
                        (x.paid?.[id] || x.shares?.[id]),
                    ),
                )
              )
                throw Error("Keep members with expense history");
            }
            if (expense) {
              const n = minor(amount);
              next.amount = n;
              const read = (prefix: string) =>
                Object.fromEntries(
                  members.map((id) => [
                    id,
                    !v(prefix + id) || /^0(\.00?)?$/.test(v(prefix + id))
                      ? 0
                      : minor(v(prefix + id)),
                  ]),
                );
              next.paid = read("paid");
              next.shares =
                mode === "Equal" ? split(n, members) : read("split");
              if (mode === "Percentage") {
                if (sum(Object.values(next.shares)) !== 10000)
                  throw Error("Percentages must total 100");
                let left = n;
                for (const id of members) {
                  const share = Number(
                    (BigInt(n) * BigInt(next.shares[id])) / 10000n,
                  );
                  next.shares[id] = share;
                  left -= share;
                }
                for (const id of members)
                  if (left && Number(v("split" + id)) > 0) {
                    next.shares[id]++;
                    left--;
                  }
              }
              if (
                sum(Object.values(next.paid)) !== n ||
                sum(Object.values(next.shares)) !== n
              )
                throw Error("Payments and shares must each equal the total");
            }
            await store.save(...all);
            toast.success(
              isTx &&
                !r.version &&
                next.amount === Math.abs(balances[pid]) &&
                type?.startsWith("Repayment")
                ? messages.settled
                : messages.saved,
            );
            close();
          } catch (error) {
            toast.error(errorText(error));
          } finally {
            lock(false);
          }
        }}
      >
        {(isTx || rem) && (
          <label>
            Person
            <select
              required
              value={pid}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">Select person</option>
              {people.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.name} · {fmt(balances[p.id] || 0, currency)}
                </option>
              ))}
            </select>
          </label>
        )}
        {(isTx || rem || kind === "groups") && !people.length && (
          <button type="button" onClick={() => edit(row("people", currency))}>
            Add person first
          </button>
        )}
        {(isTx || expense) && (
          <label>
            Amount ({currency})
            <input
              autoFocus
              className="amount"
              inputMode="decimal"
              value={amount}
              required
              placeholder="0.00"
              onChange={(e) => set(e.target.value)}
            />
          </label>
        )}
        {isTx && (
          <>
            <div className="chips">
              {[50, 100, 200, 500, 1000, 2000].map((n) => (
                <button type="button" key={n} onClick={() => set(String(n))}>
                  {n}
                </button>
              ))}
            </div>
            <div className="pair">
              {types.map((t, i) => (
                <button
                  type="button"
                  key={t}
                  className={type === t ? "active" : ""}
                  onClick={() => choose(t)}
                >
                  {[0, 3].includes(i) ? "+" : "−"} {t}
                </button>
              ))}
            </div>
          </>
        )}
        {field(
          "name",
          isTx ? "Reason" : expense ? "Description" : rem ? "Title" : "Name",
          "text",
          !isTx,
        )}
        {person && (
          <>
            {!r.version && (
              <div className="pair">
                <label>
                  Opening ({currency})
                  <input
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => set(e.target.value)}
                  />
                </label>
                <label>
                  Direction
                  <select name="side">
                    <option>Receive</option>
                    <option>Pay</option>
                  </select>
                </label>
              </div>
            )}
            {field("phone", "Phone", "tel")}
            {field("nickname", "Nickname")}
            {options("relationship", "Relationship", [
              "Friend",
              "Family",
              "Roommate",
              "Colleague",
              "Customer",
              "Shopkeeper",
              "Business",
              "Other",
            ])}
            {field("email", "Email", "email")}
            {field("address", "Address")}
            {field("tags", "Tags")}
            {image}
          </>
        )}
        {kind === "settings" && field("upi", "UPI ID")}
        {kind === "groups" &&
          people.map((p) => (
            <label key={p.id}>
              <input
                type="checkbox"
                name="member"
                value={p.id}
                defaultChecked={r.members?.includes(p.id)}
              />{" "}
              {p.name}
            </label>
          ))}
        {expense && (
          <>
            {options("category", "Category", common)}
            <label>
              Split
              <select value={mode} onChange={(e) => change(e.target.value)}>
                {["Equal", "Custom", "Percentage"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            {members.map((id) => (
              <div className="pair" key={id}>
                <label>
                  {label(id)} paid
                  <input
                    name={"paid" + id}
                    inputMode="decimal"
                    defaultValue={r.paid ? decimal(r.paid[id] || 0) : ""}
                  />
                </label>
                {mode !== "Equal" && (
                  <label>
                    {mode === "Custom" ? "Share" : "Percent"}
                    <input
                      key={mode}
                      name={"split" + id}
                      inputMode="decimal"
                      defaultValue={
                        mode === "Custom" && r.shares
                          ? decimal(r.shares[id] || 0)
                          : ""
                      }
                    />
                  </label>
                )}
              </div>
            ))}
          </>
        )}
        {rem &&
          options("repeat", "Repeat", ["Once", "Daily", "Weekly", "Monthly"])}
        {(rem || isTx) && (
          <label>
            Date and time
            <input
              name="date"
              required
              type="datetime-local"
              defaultValue={format(new Date(r.date), "yyyy-MM-dd'T'HH:mm")}
            />
          </label>
        )}
        {isTx && (
          <details open={!!r.image}>
            <summary>Payment method, due date & receipt</summary>
            <div className="stack">
              {options("method", "Method", methods)}
              {options("category", "Category", [
                "Other",
                ...common.filter((c) => c !== "Other"),
              ])}
              {field("reference", "Payment reference")}
              {field("due", "Due date", "date")}
              <label>
                <input type="checkbox" name="alert" /> Remind me on due date
              </label>
              {options("repeat", "Repeat for review", [
                "Once",
                "Daily",
                "Weekly",
                "Monthly",
              ])}
              <label>
                <input
                  type="checkbox"
                  name="template"
                  defaultChecked={r.template}
                />{" "}
                Use as template
              </label>
              {image}
            </div>
          </details>
        )}
        {(rem || person || isTx) &&
          field("notes", rem ? "Custom message" : "Notes")}
        <button className="lime" disabled={busy}>
          Save {title}
        </button>
        {r.version > 0 && (
          <>
            <details>
              <summary>Version history</summary>
              {history
                ?.sort((a, b) => b.data.version - a.data.version)
                .map((x) => (
                  <p key={x.id}>
                    v{x.data.version} · {day(new Date(x.data.date))}{" "}
                    {x.data.name} {x.data.type}{" "}
                    {x.data.amount && decimal(x.data.amount)}{" "}
                    {x.data.deleted && "Deleted"}
                  </p>
                ))}
            </details>
            {kind !== "settings" && (
              <button
                className="negative"
                type="button"
                onClick={async () => {
                  if (
                    rows.some(
                      (x) =>
                        !x.deleted &&
                        (x.person === r.id ||
                          x.members?.includes(r.id) ||
                          x.group === r.id),
                    )
                  )
                    return toast.error(
                      "Archive or remove associated records first",
                    );
                  if (confirm("Move to recently deleted?"))
                    try {
                      await store.save({ ...r, deleted: true });
                      close();
                    } catch (e) {
                      toast.error(errorText(e));
                    }
                }}
              >
                Delete {title}
              </button>
            )}
          </>
        )}
      </form>
    </Dialog>
  );
}
