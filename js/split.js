import { formatPaise } from "./money.js";

// A participant is identified by a key:
//   "you"        -> the payer (always the payer; a split participant only when selected)
//   <uuid>       -> a core-group person, by stable id (survives rename)
//   "one:<name>" -> a one-off, by name (ephemeral, never renamed)
export const YOU = "you";
const ONEOFF_PREFIX = "one:";

export const oneOffKey = (name) => ONEOFF_PREFIX + name;
export const isOneOff = (key) => key.startsWith(ONEOFF_PREFIX);

export function keyName(key, people) {
  if (key === YOU) return "You";
  if (isOneOff(key)) return key.slice(ONEOFF_PREFIX.length);
  const p = people.find((x) => x.id === key);
  return p ? p.name : "(removed)";
}

// Stable display order: You first, then core people in roster order, then one-offs.
export function orderKeys(keys, people) {
  const set = new Set(keys);
  const out = [];
  if (set.has(YOU)) out.push(YOU);
  for (const p of people) if (set.has(p.id)) out.push(p.id);
  for (const k of keys) if (isOneOff(k)) out.push(k);
  return out;
}

function summarize(keys, people) {
  const ordered = orderKeys(keys, people);
  return {
    youIn: ordered.includes(YOU),
    others: ordered.filter((k) => k !== YOU).map((k) => keyName(k, people)),
    count: ordered.length,
  };
}

// Equal division into integer paise; ALL leftover paise go to the first key
// (callers pass display order, so the payer absorbs the whole remainder —
// no one else ever owes an odd fraction). Sums to total.
export function equalShares(amountPaise, keys) {
  const n = keys.length;
  if (n === 0) return {};
  const base = Math.floor(amountPaise / n);
  const out = {};
  for (const k of keys) out[k] = base;
  out[keys[0]] += amountPaise - base * n;
  return out;
}

// Live line under the capture input. amountPaise may be null (not typed yet).
export function previewText(keys, people, amountPaise) {
  const { youIn, others, count } = summarize(keys, people);
  if (count === 0) return "Tap who was in on this";

  if (youIn && others.length === 0) {
    return amountPaise == null
      ? "Tap who was in on this"
      : `Just you · ${formatPaise(amountPaise)} · not shared`;
  }

  const eachPart =
    amountPaise == null
      ? ""
      : ` · ${amountPaise % count === 0 ? "" : "~"}${formatPaise(Math.round(amountPaise / count))} each`;

  if (youIn) return `You + ${others.join(" + ")}${eachPart}`;
  return `${others.join(" + ")}${eachPart} · your share ₹0`;
}

// Compact "who" label for an equal-split row.
export function whoText(keys, people) {
  const { youIn, others, count } = summarize(keys, people);
  if (count === 0) return "—";
  if (youIn && others.length === 0) return "Just you";
  if (youIn) return ["You", ...others].join(", ");
  return `${others.join(", ")} · your share ₹0`;
}

// Row sub-line: equal -> whoText; exact -> per-person breakdown "You ₹140, Alice ₹100".
export function rowSummary(expense, people) {
  const keys = expense.participants ?? [];
  if (expense.split?.type === "exact") {
    const amounts = expense.split.amounts ?? {};
    const parts = orderKeys(keys, people).map((k) => `${keyName(k, people)} ${formatPaise(amounts[k] ?? 0)}`);
    let text = parts.join(", ") || "—";
    if (!keys.includes(YOU)) text += " · your share ₹0";
    return text;
  }
  return whoText(keys, people);
}
