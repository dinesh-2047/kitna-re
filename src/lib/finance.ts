import { z } from "zod";
export const types = [
  "Money lent",
  "Money borrowed",
  "Repayment received",
  "Repayment made",
] as const;
export const currencies = [
  "INR",
  "USD",
  "EUR",
  "GBP",
  "AED",
  "CAD",
  "AUD",
] as const;
export const kinds = [
  "people",
  "transactions",
  "groups",
  "groupExpenses",
  "trips",
  "tripExpenses",
  "reminders",
  "settings",
  "categories",
  "notifications",
  "attachments",
] as const;
const uuid = z.uuid(),
  short = z.string().max(500),
  money = z.int().positive().max(999999999999);
export const schema = z
  .object({
    id: uuid,
    kind: z.enum(kinds),
    version: z.int().nonnegative(),
    date: z.iso.datetime(),
    deleted: z.boolean().optional(),
    currency: z.enum(currencies),
    name: short,
    previous: uuid.optional(),
    template: z.boolean().optional(),
    person: uuid.optional(),
    amount: money.optional(),
    type: z.enum(types).optional(),
    category: short.optional(),
    method: short.optional(),
    notes: z.string().max(5000).optional(),
    due: z.iso.date().or(z.literal("")).optional(),
    phone: short.optional(),
    email: short.optional(),
    nickname: short.optional(),
    relationship: short.optional(),
    address: short.optional(),
    tags: short.optional(),
    favorite: z.boolean().optional(),
    archived: z.boolean().optional(),
    image: z
      .string()
      .max(750000)
      .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/)
      .optional(),
    repeat: z.enum(["Once", "Daily", "Weekly", "Monthly"]).optional(),
    members: z.array(uuid).max(200).optional(),
    group: uuid.optional(),
    shares: z
      .record(z.union([uuid, z.literal("me")]), z.int().min(0))
      .optional(),
    paid: z.record(z.union([uuid, z.literal("me")]), z.int().min(0)).optional(),
    upi: short.optional(),
    reference: short.optional(),
  })
  .refine(
    (x) => x.kind !== "transactions" || !!(x.person && x.type && x.amount),
    "Invalid transaction",
  )
  .refine((x) => x.kind !== "people" || !!x.name.trim(), "Name required")
  .refine(
    (x) =>
      x.kind !== "groupExpenses" ||
      !!(
        x.group &&
        x.amount &&
        x.paid &&
        x.shares &&
        sum(Object.values(x.paid)) === x.amount &&
        sum(Object.values(x.shares)) === x.amount
      ),
    "Check expense totals",
  )
  .refine((x) => x.kind !== "trips" || !!x.name.trim(), "Trip name required")
  .refine(
    (x) =>
      x.kind !== "tripExpenses" || !!(x.group && x.amount && x.name.trim()),
    "Enter what you spent on and the amount",
  );
export type Row = z.infer<typeof schema>;
export function row(
  kind: Row["kind"],
  currency: Row["currency"] = "INR",
  name = "",
): Row {
  return {
    id: crypto.randomUUID(),
    kind,
    currency,
    name,
    version: 0,
    date: new Date().toISOString(),
  };
}
export function minor(input: string) {
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(input))
    throw Error("Enter a positive amount with up to two decimals");
  const [a, b = ""] = input.split(".");
  const n = Number(a + b.padEnd(2, "0"));
  if (!n) throw Error("Amount must be greater than zero");
  return n;
}
export function decimal(n: number) {
  return (
    Math.trunc(Math.abs(n) / 100) +
    "." +
    String(Math.abs(n) % 100).padStart(2, "0")
  );
}
export function fmt(n: number, c = "INR") {
  const [a, b] = decimal(n).split(".");
  return (
    (n < 0 ? "−" : n > 0 ? "+" : "") +
    new Intl.NumberFormat(c === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency: c,
      maximumFractionDigits: 0,
      minimumFractionDigits: 0,
    }).format(Number(a)) +
    (b === "00" ? "" : "." + b)
  );
}
export function sum(values: number[]) {
  return values.reduce((a, b) => {
    if (!Number.isSafeInteger(a + b)) throw Error("Balance exceeds safe range");
    return a + b;
  }, 0);
}
export function delta(t: Row) {
  return (t.type === types[0] || t.type === types[3] ? 1 : -1) * t.amount!;
}
export function book(rows: Row[], currency: string) {
  const tx = rows
    .filter(
      (t) => !t.deleted && t.kind === "transactions" && t.currency === currency,
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const balances: Record<string, number> = {},
    running: Record<string, number> = {},
    last: Record<string, Row> = {};
  for (const t of tx) {
    const p = t.person!;
    last[p] = t;
    running[t.id] = balances[p] = sum([balances[p] || 0, delta(t)]);
  }
  const values = Object.values(balances),
    receive = sum(values.filter((n) => n > 0)),
    pay = sum(values.filter((n) => n < 0));
  return {
    tx: tx.reverse(),
    balances,
    running,
    last,
    receive,
    pay,
    net: receive + pay,
  };
}
export function split(n: number, ids: string[]) {
  return Object.fromEntries(
    ids.map((id, i) => [
      id,
      Math.floor(n / ids.length) + Number(i < n % ids.length),
    ]),
  );
}
export function debts(expenses: Row[]) {
  const net: Record<string, number> = {};
  for (const x of expenses)
    for (const [items, s] of [
      [x.paid, 1],
      [x.shares, -1],
    ] as const)
      for (const [id, n] of Object.entries(items || {}))
        net[id] = sum([net[id] || 0, n * s]);
  const result: { from: string; to: string; amount: number }[] = [];
  for (const from in net)
    for (const to in net)
      if (net[from] < 0 && net[to] > 0) {
        const amount = Math.min(-net[from], net[to]);
        net[from] += amount;
        net[to] -= amount;
        result.push({ from, to, amount });
      }
  return result;
}
