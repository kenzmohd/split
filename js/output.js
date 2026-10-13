import { YOU, orderKeys, keyName, equalShares, rowSummary, isOneOff } from "./split.js";
import { formatPaise } from "./money.js";

const MAX_CORE_ENTRIES = 4;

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

  // One group per exact participant set, regardless of split mode. A set can
  // therefore produce only one base entry.
  const setGroups = new Map();
  for (const e of shared) {
    const keys = orderKeys(e.participants, people);
    const ck = keys.join("|");
    const group = setGroups.get(ck) ?? { keys, items: [] };
    group.items.push(e);
    setGroups.set(ck, group);
  }

  const baseEntries = [...setGroups.values()].map(groupToEntry);
  const coreEntries = baseEntries.filter((entry) => !entry.oneOff);
  const oneOffEntries = baseEntries.filter((entry) => entry.oneOff);

  // One-off participants are not members of the user's Splitwise group. Their
  // exact participant sets stay independent and are exempt from the core cap.
  // This split before collapse makes a mixed core/one-off roll-up impossible.
  const entries = [
    ...collapseEntries(coreEntries, people).sort(entryDisplayOrder),
    ...oneOffEntries.sort(entryDisplayOrder),
  ];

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

function groupToEntry(group) {
  const totalPaise = group.items.reduce((sum, item) => sum + item.amountPaise, 0);
  const exactItems = group.items.filter((item) => item.split?.type === "exact");

  if (exactItems.length === 0) {
    const amounts = equalShares(totalPaise, group.keys);
    return {
      kind: "equal",
      totalPaise,
      keys: group.keys,
      shares: group.keys.map((key) => ({ key, paise: amounts[key] })),
      evenly: totalPaise % group.keys.length === 0,
      oneOff: group.keys.some(isOneOff),
      items: group.items,
    };
  }

  const sums = new Map();
  const evenTotal = group.items
    .filter((item) => item.split?.type !== "exact")
    .reduce((sum, item) => sum + item.amountPaise, 0);

  // Preserve the pre-merge balance exactly: equal expenses for a set were
  // historically combined first and rounded once, so expand that same subtotal
  // with equalShares before adding the stored exact amounts. Never re-round.
  if (evenTotal > 0) {
    const evenAmounts = equalShares(evenTotal, group.keys);
    for (const key of group.keys) addTo(sums, key, evenAmounts[key]);
  }
  for (const item of exactItems) {
    for (const key of group.keys) addTo(sums, key, item.split.amounts?.[key] ?? 0);
  }

  return exactEntry(group.keys, sums, group.items);
}

function exactEntry(keys, sums, items) {
  return {
    kind: "exact",
    totalPaise: [...sums.values()].reduce((sum, amount) => sum + amount, 0),
    keys,
    shares: keys.map((key) => ({ key, paise: sums.get(key) ?? 0 })),
    evenly: false,
    oneOff: keys.some(isOneOff),
    items,
  };
}

// Collapse only after all per-set entries exist. We combine the least useful
// entries (fewest items, then smallest total) into one exact entry and add their
// already-computed shares, so collapse cannot change a balance by even one paise.
function collapseEntries(baseEntries, people) {
  if (baseEntries.length <= MAX_CORE_ENTRIES) return baseEntries;

  const remaining = baseEntries.slice();
  let collapsed = null;
  const rank = (a, b) => a.items.length - b.items.length || a.totalPaise - b.totalPaise;

  while (remaining.length + (collapsed ? 1 : 0) > MAX_CORE_ENTRIES) {
    remaining.sort(rank);
    if (!collapsed) {
      collapsed = mergeExactEntries([remaining.shift(), remaining.shift()], people);
    } else {
      collapsed = mergeExactEntries([collapsed, remaining.shift()], people);
    }

    // A union can equal another base participant set (for example {You,A} +
    // {You,B} = {You,A,B}). Absorb that entry too so no set appears twice.
    let duplicateIndex = remaining.findIndex((entry) => sameSet(entry.keys, collapsed.keys));
    while (duplicateIndex !== -1) {
      collapsed = mergeExactEntries([collapsed, remaining.splice(duplicateIndex, 1)[0]], people);
      duplicateIndex = remaining.findIndex((entry) => sameSet(entry.keys, collapsed.keys));
    }
  }

  return collapsed ? [...remaining, collapsed] : remaining;
}

function mergeExactEntries(entries, people) {
  const sums = new Map();
  const keySet = new Set();
  const items = [];
  for (const entry of entries) {
    for (const key of entry.keys) keySet.add(key);
    for (const share of entry.shares) addTo(sums, share.key, share.paise);
    items.push(...entry.items);
  }
  const keys = orderKeys([...keySet], people);
  return exactEntry(keys, sums, items);
}

const sameSet = (a, b) => a.length === b.length && a.every((key, index) => key === b[index]);

function entryDisplayOrder(a, b) {
  const kindOrder = Number(a.kind === "exact") - Number(b.kind === "exact");
  return kindOrder || b.items.length - a.items.length || b.totalPaise - a.totalPaise;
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
        oneOff: en.oneOff,
        people: en.keys.map((k) => keyName(k, people)),
        shares,
        items: en.items.map((e) => ({
          name: e.name,
          amountPaise: e.amountPaise,
          sub: en.kind === "exact" ? rowSummary(e, people) : "",
          participants: en.kind === "exact"
            ? orderKeys(e.participants ?? [], people).map((key) => ({
                name: keyName(key, people),
                isYou: key === YOU,
              }))
            : undefined,
        })),
      };
    }),
    balances: model.balances.map((b) => ({ name: keyName(b.key, people), paise: b.paise })),
    personal: model.personal.map((e) => ({ name: e.name, amountPaise: e.amountPaise })),
    totals: model.totals,
  };
}

// Splitwise title field for one entry. The screen keeps saying "You"; only the
// clipboard text substitutes the saved name. Core entries use the whole cycle's
// dates, while one-off entries deliberately have no date suffix.
export function entryTitleToText(entry, yourName, startISO, endISO) {
  const names = [...(entry?.people ?? [])];
  const ownName = String(yourName ?? "").trim() || "You";
  if (entry?.youIn && names[0] === "You") names[0] = ownName;

  const peopleText = names.join(" + ");
  if (entry?.oneOff) return peopleText;

  const range = copyDateRange(startISO, endISO);
  return range ? `${peopleText} (${range})` : peopleText;
}

// Splitwise amount field: integer paise -> ungrouped rupees, with decimals only
// when needed. Never derives from a currency-formatted display string.
export function entryAmountToText(entry) {
  const paise = entry?.totalPaise;
  if (!Number.isSafeInteger(paise)) return "";
  const sign = paise < 0 ? "-" : "";
  const absolute = Math.abs(paise);
  const rupees = Math.floor(absolute / 100);
  const remainder = absolute % 100;
  return remainder === 0
    ? `${sign}${rupees}`
    : `${sign}${rupees}.${String(remainder).padStart(2, "0")}`;
}

function copyDateRange(startISO, endISO) {
  if (!startISO || !endISO) return "";
  const start = new Date(startISO);
  const end = new Date(endISO);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return "";
  const first = copyDate(start);
  const last = copyDate(end);
  return first === last ? first : `${first} - ${last}`;
}

function copyDate(date) {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${String(date.getDate()).padStart(2, "0")} ${months[date.getMonth()]}`;
}

// One Splitwise notes field per output entry. Keep this separate from the DOM:
// flex layout and nested elements must never decide where clipboard line breaks go.
export function entryItemsToText(entry, yourName) {
  const ownName = String(yourName ?? "").trim() || "You";
  return (entry?.items ?? [])
    .map((item) => {
      const base = `${item.name} — ${formatPaise(item.amountPaise)}`;
      if (entry?.kind !== "exact" || !item.participants?.length) return base;

      const names = item.participants.map((participant) =>
        participant.isYou ? ownName : participant.name
      );
      return `${base} (${names.join(", ")})`;
    })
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
    lines.push(`ENTRY ${i + 1} — ${en.kind === "exact" ? "Exact amounts" : "Equal"} · ${m(en.totalPaise)}${en.oneOff ? " · Not in your group" : ""}`);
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
