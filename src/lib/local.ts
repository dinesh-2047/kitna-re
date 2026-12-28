import Dexie from "dexie";
import { schema, row, kinds, Row, types } from "./finance";
export type Change = { id: string; data: Row };
export function database(owner: string) {
  const db = new Dexie("kitna-re-" + owner);
  db.version(1).stores({
    ...Object.fromEntries(kinds.map((k) => [k, "id,date,person,currency"])),
    users: "id",
    syncMetadata: "id",
    syncQueue: "++seq,id,data.id",
    auditLogs: "id,data.id",
  });
  const queue = db.table<Change & { seq: number }, number>("syncQueue"),
    meta = db.table("syncMetadata");
  const cloud = owner !== "guest" && owner !== "demo";
  const table = (r: Row) => db.table<Row>(r.kind);
  async function save(...rows: Row[]) {
    await db.transaction("rw", db.tables, async () => {
      for (const input of rows) {
        const r = schema.parse(input),
          old = await table(r).get(r.id);
        if ((old?.version ?? 0) !== r.version)
          throw Error("Record changed. Reopen to review.");
        if (
          r.kind === "transactions" &&
          !(await db.table("people").get(r.person!))
        )
          throw Error("Unknown person");
        const change = {
          id: crypto.randomUUID(),
          data: { ...r, version: r.version + 1 },
        };
        await table(r).put(change.data);
        await db.table("auditLogs").add(change);
        if (cloud) await queue.add(change as Change & { seq: number });
      }
    });
    if (cloud)
      navigator.serviceWorker?.ready
        .then((reg) =>
          (
            reg as ServiceWorkerRegistration & {
              sync?: { register: (s: string) => Promise<void> };
            }
          ).sync?.register("ledger-" + owner),
        )
        .catch(() => {});
  }
  async function read() {
    return (
      await Promise.all(kinds.map((k) => db.table<Row>(k).toArray()))
    ).flat();
  }
  async function demo() {
    if (owner !== "demo" || (await meta.get("seed"))) return;
    const p = ["Rahul Sharma", "Priya Singh", "Aman Verma", "Neha Rao"].map(
      (n, i) => ({ ...row("people", "INR", n), favorite: i === 0 }),
    );
    await db.transaction("rw", db.tables, async () => {
      if (await meta.get("seed")) return;
      await save(
        ...p,
        ...[150000, 700000, 400000].map((amount, i) => ({
          ...row(
            "transactions",
            "INR",
            ["Dinner & petrol", "Trip tickets", "Hostel expenses"][i],
          ),
          person: p[i].id,
          amount,
          type: types[i === 2 ? 1 : 0],
          date: new Date(Date.now() - i * 86400000).toISOString(),
        })),
      );
      await meta.put({ id: "seed" });
    });
  }
  async function sync() {
    if (!cloud) return;
    await navigator.locks.request("kitna-" + owner, async () => {
      for (let i = 0; i < 500; i++) {
        if (await meta.get("conflict")) return;
        const batch = await queue.limit(25).toArray();
        const pending = batch.some((x) => x.data.image)
            ? batch.slice(0, 3)
            : batch,
          cursor = (await meta.get("cursor"))?.value || 0;
        const response = await fetch("/api/sync", {
          method: "POST",
          signal: AbortSignal.timeout(30000),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ owner, cursor, pending }),
        });
        if (!response.ok)
          throw Error(
            response.status === 401
              ? "Login required"
              : response.status === 403
                ? "Sync forbidden"
                : "Sync failed",
          );
        const { changes, accepted, conflict, more } =
          (await response.json()) as {
            changes: (Change & { cursor: number })[];
            accepted: string[];
            conflict?: Row;
            more: boolean;
          };
        await db.transaction("rw", db.tables, async () => {
          await queue.bulkDelete(
            pending.filter((p) => accepted.includes(p.id)).map((p) => p.seq),
          );
          for (const { data, id, cursor } of changes) {
            const local = await table(data).get(data.id);
            if (
              !local ||
              (local.version < data.version &&
                !(await queue.where("data.id").equals(data.id).count()))
            )
              await table(data).put(data);
            await db.table("auditLogs").put({ data, id });
            await meta.put({ id: "cursor", value: cursor });
          }
          if (conflict) await meta.put({ id: "conflict", data: conflict });
          else if (!more) await meta.put({ id: "last", value: Date.now() });
        });
        if (conflict || (!more && !pending.length)) return;
      }
      throw Error("More records to sync");
    });
  }
  async function resolve(remote: Row, keep: boolean) {
    await db.transaction("rw", db.tables, async () => {
      const local = await table(remote).get(remote.id);
      await queue.where("data.id").equals(remote.id).delete();
      await table(remote).put(remote);
      if (keep && local) await save({ ...local, version: remote.version });
      await meta.delete("conflict");
    });
  }
  return { db, save, read, queue, meta, sync, resolve, demo, cloud, owner };
}
export type Store = ReturnType<typeof database>;
