import { types, minor, Row } from "./finance";
import { format, subDays } from "date-fns";
export const categories =
  "Food Travel Petrol Shopping Rent Hostel Education Medical Entertainment Personal Business Emergency Other".split(
    " ",
  );
export const methods = [
  "Cash",
  "UPI",
  "Bank transfer",
  "Debit card",
  "Credit card",
  "Other",
];
export function parse(text: string, people: Row[]) {
  const t = text
    .toLowerCase()
    .replace("paanch sau", "500")
    .replace("पाँच सौ", "500");
  const amount = t.match(/\d+(?:\.\d+)?/)?.[0];
  const matches = people.filter((p) =>
    [p.name, p.nickname, p.name.split(" ")[0]].some(
      (n) => n && t.includes(n.toLowerCase()),
    ),
  );
  const person = matches.length === 1 ? matches[0].id : undefined;
  const type = /paid .*back|repaid/.test(t)
    ? types[3]
    : /returned|wapas|वापस/.test(t)
      ? types[2]
      : /borrow|liye|लिए/.test(t)
        ? types[1]
        : /gave|lent|diye|दिए/.test(t)
          ? types[0]
          : undefined;
  const category = /dinner|lunch|food/.test(t)
    ? "Food"
    : categories.find((c) => t.includes(c.toLowerCase()));
  return {
    person,
    type,
    category,
    amount: amount ? minor(amount) : undefined,
    name: t.split(" for ")[1] || text,
    date: (t.includes("yesterday")
      ? subDays(new Date(), 1)
      : new Date()
    ).toISOString(),
  };
}
export const day = (date = new Date()) => format(date, "yyyy-MM-dd");
export async function photo(file: File) {
  if (!file.size) return;
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 12000000)
    throw Error("Use JPEG, PNG or WebP below 12 MB");
  const im = await createImageBitmap(file),
    c = document.createElement("canvas"),
    scale = Math.min(1, 1050 / Math.max(im.width, im.height));
  c.width = im.width * scale;
  c.height = im.height * scale;
  c.getContext("2d")!.drawImage(im, 0, 0, c.width, c.height);
  im.close();
  const src = c.toDataURL("image/jpeg", 0.7);
  if (src.length > 750000) throw Error("Image too large");
  return src;
}
export async function share(text: string): Promise<"shared" | "copied"> {
  if (navigator.share) {
    await navigator.share({ text });
    return "shared";
  }
  await navigator.clipboard.writeText(text);
  return "copied";
}
