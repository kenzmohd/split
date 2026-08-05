import { YOU, orderKeys, keyName, equalShares, rowSummary } from "./split.js";
import { formatPaise } from "./money.js";

const MAX_ENTRIES = 4;

const addTo = (map, k, p) => map.set(k, (map.get(k) || 0) + p);

// Pure: open expenses + people -> entries, balances, personal, totals, label.
// Sum-then-split: every equal entry's shares come from its COMBINED total, so
// what we display is exactly what Splitwise computes for that one entry.
export function computeOutput(expenses, people) {
  const shared = [];
  const personal = [];
  for (const e of expenses) {
    const others = (e.participants ?? []).filter((k) => k !== YOU);
    (others.length === 0 ? personal : shared).push(e);
  }

  const equalGroups = new Map(); // canonical participant-set -> group
  let exact = null; // single roll-up: { sums: Map(key -> paise), items: [] }
  const ensureExact = () => (exact ??= { sums: new Map(), items: [] });

  for (const e of shared) {
    if (e.split?.type === "exact") {
      ensureExact();
      for (const [k, p] of Object.entries(e.split.amounts ?? {})) addTo(exact.sums, k, p);
      exact.items.push(e);
    } else {
      const keys = orderKeys(e.participants, people);
      const ck = keys.join("|");
      const g = equalGroups.get(ck) ?? { keys, items: [], total: 0 };
      g.items.push(e);
      g.total += e.amountPaise;
      equalGroups.set(ck, g);
    }
  }

  // Collapse: fold the least-consolidating equal groups (fewest items, then
  // smallest total) into the exact roll-up until we're at MAX_ENTRIES.
  let groups = [...equalGroups.values()];
  const count = () => groups.length + (exact ? 1 : 0);
  if (count() > MAX_ENTRIES) {
    groups.sort((a, b) => a.items.length - b.items.length || a.total - b.total);
    while (count() > MAX_ENTRIES && groups.length > 0) {
      const g = groups.shift();
      ensureExact();
      const shares = equalShares(g.total, g.keys);
      for (const k of g.keys) addTo(exact.sums, k, shares[k]);
      exact.items.push(...g.items);
    }
  }

  const entries = groups
    .slice()
    .sort((a, b) => b.items.length - a.items.length || b.total - a.total)
    .map((g) => {
      const shares = equalShares(g.total, g.keys);
      return {
        kind: "equal",
        totalPaise: g.total,
        keys: g.keys,
        shares: g.keys.map((k) => ({ key: k, paise: shares[k] })),
        evenly: g.total % g.keys.length === 0,
        items: g.items,
      };
    });

  if (exact) {
    const keys = orderKeys([...exact.sums.keys()], people);
    entries.push({
      kind: "exact",
      totalPaise: [...exact.sums.values()].reduce((a, b) => a + b, 0),
      keys,
      shares: keys.map((k) => ({ key: k, paise: exact.sums.get(k) })),
      evenly: false,
      items: exact.items,
    });
  }

  const balMap = new Map();
  for (const en of entries) {
    for (const s of en.shares) if (s.key !== YOU) addTo(balMap, s.key, s.paise);
  }
  const balances = orderKeys([...balMap.keys()], people)
    .map((k) => ({ key: k, paise: balMap.get(k) }))
    .filter((b) => b.paise !== 0);

  const paid = expenses.reduce((s, e) => s + e.amountPaise, 0);
  const owed = balances.reduce((s, b) => s + b.paise, 0);
  const totals = { paid, owed, yourShare: paid - owed };

  const times = expenses.map((e) => new Date(e.createdAt)).sort((a, b) => a - b);
  const start = times[0] ?? null;
  const end = times[times.length - 1] ?? null;

  return { entries, balances, personal, totals, start, end, label: makeLabel(start, end) };
}

export function makeLabel(start, end) {
  if (!start || !end) return "Shared Expenses";
  const crossYear = start.getFullYear() !== end.getFullYear();
  const fmt = (d) =>
    d.toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(crossYear ? { year: "numeric" } : {}) });
  const a = fmt(start);
  const b = fmt(end);
  return a === b ? `Shared Expenses_${a}` : `Shared Expenses_${a} - ${b}`;
}

// Resolve a computed model to render-ready strings. Snapshots store this form,
// so finalized cycles are immune to later renames/removals.
export function toDisplay(model, people) {
  return {
    label: model.label,
    startISO: model.start ? model.start.toISOString() : null,
    endISO: model.end ? model.end.toISOString() : null,
    entries: model.entries.map((en) => {
      const youIn = en.keys.includes(YOU);
      const shares = en.shares.map((s) => ({ name: keyName(s.key, people), paise: s.paise }));
      if (!youIn) shares.unshift({ name: "You", paise: 0 }); // paid-but-not-participating: show your zero share
      return {
        kind: en.kind,
        totalPaise: en.totalPaise,
        youIn,
        evenly: en.evenly,
        people: en.keys.map((k) => keyName(k, people)),
        shares,
        items: en.items.map((e) => ({
          name: e.name,
          amountPaise: e.amountPaise,
          sub: en.kind === "exact" ? rowSummary(e, people) : "",
        })),
      };
    }),
    balances: model.balances.map((b) => ({ name: keyName(b.key, people), paise: b.paise })),
    personal: model.personal.map((e) => ({ name: e.name, amountPaise: e.amountPaise })),
    totals: model.totals,
  };
}

// One Splitwise notes field per output entry. Keep this separate from the DOM:
// flex layout and nested elements must never decide where clipboard line breaks go.
export function entryItemsToText(entry) {
  return (entry?.items ?? [])
    .map((item) => `${item.name} — ${formatPaise(item.amountPaise)}`)
    .join("\n");
}

// Render a display model as a plain-text, transcription-ready block — this is
// what the Export button saves: readable on any device (laptop, phone Files),
// a pre-transcription escape hatch, not a re-importable backup.
export function outputToText(display) {
  const m = formatPaise;
  const lines = [display.label];
  display.entries.forEach((en, i) => {
    lines.push("");
    lines.push(`ENTRY ${i + 1} — ${en.kind === "exact" ? "Exact amounts" : "Equal"} · ${m(en.totalPaise)}`);
    lines.push(en.people.join(" + "));
    lines.push(en.shares.map((s) => `${s.name} ${m(s.paise)}`).join(" · "));
    if (en.kind === "equal" && en.evenly) lines.push("(divides evenly — you can enter it as split equally)");
    for (const it of en.items) lines.push(`  ${it.name}${it.sub ? ` · ${it.sub}` : ""}  ${m(it.amountPaise)}`);
  });
  lines.push("", "BALANCES");
  lines.push(
    display.balances.length
      ? display.balances.map((b) => `${b.name} ${m(b.paise)}`).join(" · ")
      : "No one owes anything"
  );
  const t = display.totals;
  lines.push(`Total ${m(t.paid)} · your share ${m(t.yourShare)} · owed to you ${m(t.owed)}`);
  if (display.personal.length) {
    lines.push("", "NOT SHARED (kept out of entries)");
    for (const p of display.personal) lines.push(`  ${p.name}  ${m(p.amountPaise)}`);
  }
  return lines.join("\n");
}
