import { Row, decimal, delta, schema, fmt } from "./finance";
import Papa from "papaparse";
import { z } from "zod";
export function download(data: BlobPart, name: string) {
  const url = URL.createObjectURL(new Blob([data])),
    a = document.createElement("a");
  a.href = url;
  a.download = "kitna-re-" + name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
async function key(password: string, salt: Uint8Array<ArrayBuffer>) {
  const raw = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    raw,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function backup(rows: Row[], password: string) {
  const data = JSON.stringify(rows);
  if (!password) return download(data, "backup.json");
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await key(password, salt),
    new TextEncoder().encode(data),
  );
  download(new Blob([salt, iv, bytes]), "backup.enc");
}
export async function restore(f: File, password: string) {
  let data: unknown;
  if (f.name.endsWith(".enc")) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    data = JSON.parse(
      new TextDecoder().decode(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: bytes.slice(16, 28) },
          await key(password, bytes.slice(0, 16)),
          bytes.slice(28),
        ),
      ),
    );
  } else if (f.name.endsWith(".csv")) {
    const parsed = Papa.parse<{ Record: string }>(await f.text(), {
      header: true,
      skipEmptyLines: true,
    });
    data = parsed.data.map((x) => JSON.parse(x.Record));
  } else data = JSON.parse(await f.text());
  return z.array(schema).parse(data);
}
export async function statement(
  mode: string,
  rows: Row[],
  people: Row[],
  running: Record<string, number>,
  owner = "Personal ledger",
) {
  const headers = [
    "Date",
    "Person",
    "Type",
    "Description",
    "Currency",
    "Amount",
    "Running",
    "Method",
    "Category",
    "Record",
  ];
  const clean = (s: string) => (/^[\s=+@-]/.test(s) ? "'" + s : s);
  const body = [...rows]
    .reverse()
    .map((t) =>
      [
        t.date,
        people.find((p) => p.id === t.person)?.name || "",
        t.type!,
        t.name,
        t.currency,
        decimal(t.amount!),
        fmt(running[t.id], t.currency),
        t.method || "",
        t.category || "",
        JSON.stringify({ ...t, image: undefined }),
      ].map(clean),
    );
  if (mode === "CSV")
    return download(Papa.unparse([headers, ...body]), "statement.csv");
  if (mode === "Excel") {
    const Excel = await import("exceljs/dist/exceljs.min.js");
    const file = new Excel.Workbook(),
      sheet = file.addWorksheet("Statement");
    sheet.addRows([headers, ...body]);
    sheet.columns.forEach((col) => (col.width = 24));
    sheet.getRow(1).font = { bold: true };
    return download(await file.xlsx.writeBuffer(), "statement.xlsx");
  }
  if (mode === "JSON")
    return download(JSON.stringify(rows), "transactions.json");
  const { jsPDF } = await import("jspdf"),
    pdf = new jsPDF(),
    first = rows.at(-1)!,
    last = rows[0],
    single = rows.every((x) => x.person === first.person);
  const logo = await fetch("/192.png").then((r) => r.arrayBuffer());
  const cash = (n: number) => (n < 0 ? "-" : n > 0 ? "+" : "") + decimal(n);
  const heading = () => {
    pdf.setFillColor("#172015");
    pdf.rect(0, 0, 210, 32, "F");
    pdf.addImage(new Uint8Array(logo), "PNG", 14, 8, 15, 15);
    pdf.setTextColor("#ffffff");
    pdf.setFontSize(17);
    pdf.text("kitna-re.   /   " + owner.slice(0, 32), 34, 18);
    pdf.setFontSize(9);
    pdf.text("Generated " + new Date().toISOString().slice(0, 10), 195, 18, {
      align: "right",
    });
    pdf.setTextColor("#172015");
    pdf.setFontSize(11);
    pdf.text(
      first.date.slice(0, 10) +
        " to " +
        last.date.slice(0, 10) +
        "  |  " +
        first.currency,
      14,
      43,
    );
    if (single)
      pdf.text("Opening " + cash(running[first.id] - delta(first)), 195, 43, {
        align: "right",
      });
    pdf.setFillColor("#eaf9d5");
    pdf.rect(14, 50, 182, 9, "F");
    pdf.setFontSize(9);
    for (const [i, label] of [
      "Date",
      "Person",
      "Entry",
      "Amount",
      "Balance",
    ].entries())
      pdf.text(label, [16, 43, 88, 157, 194][i], 56, {
        align: i > 2 ? "right" : "left",
      });
  };
  heading();
  let y = 67;
  for (const [index, t] of [...rows].reverse().entries()) {
    if (y > 267) {
      pdf.addPage();
      heading();
      y = 67;
    }
    const line = body[index];
    pdf.setFontSize(9);
    pdf.setTextColor("#172015");
    for (const [i, v] of [
      line[0].slice(0, 10),
      line[1].slice(0, 20),
      line[2],
      cash(delta(t)),
      cash(running[t.id]),
    ].entries())
      pdf.text(v, [16, 43, 88, 157, 194][i], y, {
        align: i > 2 ? "right" : "left",
      });
    pdf.setTextColor("#53574f");
    pdf.setFontSize(8);
    pdf.text(
      [t.name, t.method, t.category]
        .filter(Boolean)
        .join("  /  ")
        .replace(/[\r\n]/g, " ")
        .slice(0, 88),
      43,
      y + 5,
    );
    pdf.setDrawColor("#e5e8e2");
    pdf.line(14, y + 8, 196, y + 8);
    y += 14;
  }
  if (single)
    pdf.text("Closing " + cash(running[last.id]), 194, y + 1, {
      align: "right",
    });
  pdf.save("kitna-re-statement.pdf");
}
