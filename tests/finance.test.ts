import { test, expect } from "vitest";
import { row, minor, book, types, split, debts, fmt } from "../src/lib/finance";
const tx = [500, 300, 200, 1000, 400].map((n, i) => ({
  ...row("transactions"),
  amount: n * 100,
  person: "p",
  date: new Date(100 * i).toISOString(),
  type: types[[0, 0, 2, 1, 3][i]],
}));
test("ordered balances, deletion, editing, isolation", () => {
  expect(Object.values(book([...tx].reverse(), "INR").running)).toEqual([
    50000, 80000, 60000, -40000, 0,
  ]);
  expect(book(tx, "USD").net).toBe(0);
  expect(
    book([...tx.slice(0, 4), { ...tx[4], deleted: true }], "INR").net,
  ).toBe(-40000);
  expect(
    book([...tx.slice(0, 4), { ...tx[4], amount: 50000 }], "INR").net,
  ).toBe(10000);
});
test("integer amounts", () => {
  expect(minor("500.50")).toBe(50050);
  expect(fmt(12345678)).toBe("+₹1,23,456.78");
  for (const s of ["0", "-2", "5.123", "NaN", "1e4"])
    expect(() => minor(s)).toThrow();
});
test("split & simplify", () => {
  expect(split(100, ["a", "b", "c"])).toEqual({ a: 34, b: 33, c: 33 });
  expect(
    debts([
      {
        ...row("groupExpenses"),
        shares: { a: 20, b: 20 },
        paid: { b: 20, c: 20 },
      },
    ]),
  ).toEqual([{ from: "a", to: "c", amount: 20 }]);
});
test("10k", () => {
  const rows = Array.from({ length: 10000 }, (_, i) => ({
    ...tx[i % 5],
    id: String(i),
  }));
  console.time("10k ledger");
  expect(book(rows, "INR").net).toBe(0);
  console.timeEnd("10k ledger");
});
import { parse } from "../src/lib/entry";
test("offline parser and ambiguous choices", () => {
  const people = ["Rahul Sharma", "Aman", "Rohit"].map((name) =>
    row("people", "INR", name),
  );
  for (const [text, i, person] of [
    ["Gave Rahul 500 for dinner", 0, 0],
    ["Borrowed 1000 from Aman", 1, 1],
    ["Rahul returned 200", 2, 0],
    ["Paid Rohit 500 back", 3, 2],
    ["Rahul ko 500 diye", 0, 0],
    ["Aman se 1000 liye", 1, 1],
    ["Rohit ne 200 wapas kiye", 2, 2],
  ] as const) {
    const r = parse(text, people);
    expect(r.person).toBe(people[person].id);
    expect(r.type).toBe(types[i]);
  }
  expect(parse("Rahul 500 petrol", people).type).toBeUndefined();
});
