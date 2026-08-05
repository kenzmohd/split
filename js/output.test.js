import { computeOutput, toDisplay, outputToText, entryItemsToText } from "./output.js";
import { YOU } from "./split.js";

const people = [
  { id: "s", name: "Alice" },
  { id: "p", name: "Bob" },
  { id: "v", name: "Carol" },
];

const eq = (got, want, msg) => {
  if (got !== want) throw new Error(`${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
};
const eqObj = (got, want, msg) => {
  if (JSON.stringify(got) !== JSON.stringify(want))
    throw new Error(`${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
};

let n = 0;
const mk = (name, amountPaise, participants, split, day) => ({
  id: `e${n++}`,
  name,
  amountPaise,
  participants,
  split: split ?? { type: "even" },
  createdAt: `2026-${day ?? "07-05"}T10:00:00.000Z`,
  cycleId: null,
});

// ---- worked example (acceptance test) ----
{
  const expenses = [
    mk("groceries", 30000, [YOU, "s", "p"], null, "06-28"),
    mk("magnum", 13000, [YOU, "s"], null, "06-29"),
    mk("vada pav + ice cream", 24000, [YOU, "s"], { type: "exact", amounts: { you: 14000, s: 10000 } }, "06-30"),
    mk("auto", 5800, [YOU, "s"], null, "07-01"),
    mk("auto", 7700, [YOU, "s"], null, "07-01"),
    mk("auto", 6000, [YOU, "s"], null, "07-02"),
    mk("snacks", 16000, [YOU, "s"], null, "07-03"),
    mk("snacks", 14000, [YOU, "s"], null, "07-04"),
    mk("diet coke", 10000, [YOU, "s"], null, "07-05"),
  ];
  const out = computeOutput(expenses, people);

  eq(out.entries.length, 3, "worked: 3 entries");
  const [e0, e1, e2] = out.entries;
  eq(e0.kind, "equal", "worked: e0 kind");
  eq(e0.totalPaise, 72500, "worked: e0 total 725");
  eqObj(e0.shares, [{ key: YOU, paise: 36250 }, { key: "s", paise: 36250 }], "worked: e0 shares 362.50");
  eq(e0.evenly, true, "worked: e0 evenly");
  eq(e0.items.length, 7, "worked: e0 7 items");
  eq(e1.totalPaise, 30000, "worked: e1 total 300");
  eqObj(e1.shares.map((s) => s.paise), [10000, 10000, 10000], "worked: e1 100 each");
  eq(e1.evenly, true, "worked: e1 evenly");
  eq(e2.kind, "exact", "worked: e2 exact");
  eq(e2.totalPaise, 24000, "worked: e2 total 240");
  eqObj(e2.shares, [{ key: YOU, paise: 14000 }, { key: "s", paise: 10000 }], "worked: e2 140/100");

  eqObj(out.balances, [{ key: "s", paise: 56250 }, { key: "p", paise: 10000 }], "worked: balances Alice 562.50 Bob 100");
  eqObj(out.totals, { paid: 126500, owed: 66250, yourShare: 60250 }, "worked: totals");
  eq(out.label, "Shared Expenses_28 Jun - 5 Jul", "worked: label");

  const disp = toDisplay(out, people);
  eqObj(disp.entries[0].shares, [{ name: "You", paise: 36250 }, { name: "Alice", paise: 36250 }], "worked: display shares");
  eqObj(disp.balances, [{ name: "Alice", paise: 56250 }, { name: "Bob", paise: 10000 }], "worked: display balances");
}

// ---- rounding: payer absorbs the whole remainder ----
{
  const out = computeOutput([mk("x", 10000, [YOU, "s", "p"])], people);
  eqObj(out.entries[0].shares, [{ key: YOU, paise: 3334 }, { key: "s", paise: 3333 }, { key: "p", paise: 3333 }], "round: 100 3-way");
  eq(out.entries[0].evenly, false, "round: not evenly");
  const out2 = computeOutput([mk("x", 20000, [YOU, "s", "p"])], people);
  eqObj(out2.entries[0].shares.map((s) => s.paise), [6668, 6666, 6666], "round: 2 paise both to payer");
}

// ---- you-out: entry kept, your share zero, full amount owed ----
{
  const out = computeOutput([mk("cig", 12000, ["s", "p"])], people);
  eqObj(out.entries[0].shares, [{ key: "s", paise: 6000 }, { key: "p", paise: 6000 }], "youout: shares");
  eqObj(out.balances, [{ key: "s", paise: 6000 }, { key: "p", paise: 6000 }], "youout: balances");
  eq(out.totals.yourShare, 0, "youout: your share 0");
  const disp = toDisplay(out, people);
  eqObj(disp.entries[0].shares[0], { name: "You", paise: 0 }, "youout: display You 0 first");
  eq(disp.entries[0].youIn, false, "youout: youIn false");
  // non-clean you-out: first participant absorbs (payer can't)
  const out2 = computeOutput([mk("y", 10000, ["s", "p", "v"])], people);
  eqObj(out2.entries[0].shares.map((s) => s.paise), [3334, 3333, 3333], "youout: first absorbs");
}

// ---- exact with You at 0 stays distinct but balances identically ----
{
  const out = computeOutput(
    [mk("snacks", 20000, [YOU, "s"], { type: "exact", amounts: { you: 0, s: 20000 } })],
    people
  );
  eqObj(out.entries[0].shares, [{ key: YOU, paise: 0 }, { key: "s", paise: 20000 }], "exact-zero: shares");
  eqObj(out.balances, [{ key: "s", paise: 20000 }], "exact-zero: balance");
  eq(toDisplay(out, people).entries[0].youIn, true, "exact-zero: youIn true");
}

// ---- collapse: 6 equal sets + exact -> 4 entries, balances preserved ----
{
  const expenses = [
    mk("a", 10000, [YOU, "s"]),
    mk("b", 20000, [YOU, "p"]),
    mk("c", 30000, [YOU, "v"]),
    mk("d", 30000, [YOU, "s", "p"]),
    mk("e", 60000, [YOU, "s", "v"]),
    mk("f", 90000, [YOU, "p", "v"]),
    mk("g", 24000, [YOU, "s"], { type: "exact", amounts: { you: 14000, s: 10000 } }),
  ];
  const out = computeOutput(expenses, people);
  eq(out.entries.length, 4, "collapse: 7 -> 4");
  const last = out.entries[3];
  eq(last.kind, "exact", "collapse: last is exact");
  eq(last.totalPaise, 84000, "collapse: exact absorbed a+b+c+g");
  eq(last.items.length, 4, "collapse: exact has 4 items");
  eqObj(
    out.balances,
    [{ key: "s", paise: 45000 }, { key: "p", paise: 50000 }, { key: "v", paise: 65000 }],
    "collapse: balances preserved"
  );
  eq(out.totals.owed, 160000, "collapse: owed sum");
}

// ---- collapse with no exact: 5 equal sets -> 3 equal + new exact = 4 ----
{
  const expenses = [
    mk("a", 10000, [YOU, "s"]),
    mk("b", 20000, [YOU, "p"]),
    mk("c", 30000, [YOU, "v"]),
    mk("d", 40000, [YOU, "s", "p"]),
    mk("e", 50000, [YOU, "s", "v"]),
  ];
  const out = computeOutput(expenses, people);
  eq(out.entries.length, 4, "collapse2: 5 -> 4");
  eq(out.entries.filter((e) => e.kind === "equal").length, 3, "collapse2: 3 equal survive");
  const ex = out.entries[3];
  eq(ex.kind, "exact", "collapse2: exact created");
  eq(ex.totalPaise, 30000, "collapse2: a+b folded");
  eqObj(ex.shares, [{ key: YOU, paise: 15000 }, { key: "s", paise: 5000 }, { key: "p", paise: 10000 }], "collapse2: folded shares");
}

// ---- personal (just-you) logs: out of entries, in totals ----
{
  const out = computeOutput([mk("water", 5000, [YOU]), mk("auto", 6000, [YOU, "s"])], people);
  eq(out.entries.length, 1, "personal: one entry");
  eq(out.personal.length, 1, "personal: listed");
  eq(out.totals.paid, 11000, "personal: paid includes it");
  eq(out.totals.yourShare, 8000, "personal: your share includes it");
  eqObj(out.balances, [{ key: "s", paise: 3000 }], "personal: balance untouched");
}

// ---- empty + same-day label ----
{
  const out = computeOutput([], people);
  eq(out.entries.length, 0, "empty: no entries");
  eq(out.label, "Shared Expenses", "empty: bare label");
  const one = computeOutput([mk("chai", 1000, [YOU, "s"], null, "07-05")], people);
  eq(one.label, "Shared Expenses_5 Jul", "same-day label");
}

// ---- outputToText: transcription-ready text block ----
{
  const out = computeOutput([
    mk("groceries", 30000, [YOU, "s", "p"]),
    mk("chai", 10000, [YOU, "s"], { type: "exact", amounts: { you: 6000, s: 4000 } }),
  ], people);
  const text = outputToText(toDisplay(out, people));
  const has = (s) => { if (!text.includes(s)) throw new Error(`outputToText missing "${s}":\n${text}`); };
  has("ENTRY 1 — Equal · ₹300");
  has("You ₹100 · Alice ₹100 · Bob ₹100");
  has("ENTRY 2 — Exact amounts · ₹100");
  has("BALANCES");
  has("Alice ₹140 · Bob ₹100");
  has("Total ₹400");
}

// ---- entryItemsToText: exact clipboard description, one source item per line ----
{
  const out = computeOutput([
    mk("diet coke", 18000, [YOU, "s"]),
    mk("peanut butter", 12500, [YOU, "s"]),
    mk("auto", 6800, [YOU, "s"]),
    mk("auto", 6200, [YOU, "s"]),
  ], people);
  const entry = toDisplay(out, people).entries[0];
  eq(
    entryItemsToText(entry),
    "diet coke — ₹180\npeanut butter — ₹125\nauto — ₹68\nauto — ₹62",
    "copy text: repeated items stay on separate lines"
  );
  eq(
    entry.items.reduce((sum, item) => sum + item.amountPaise, 0),
    entry.totalPaise,
    "copy text: item amounts sum to entry total"
  );
}

// You-out remains structurally distinct, but clipboard notes contain only items.
{
  const out = computeOutput([
    mk("cab", 12100, ["s", "p"]),
    mk("snacks", 7900, ["s", "p"]),
  ], people);
  const entry = toDisplay(out, people).entries[0];
  eq(entry.youIn, false, "copy text you-out: You is not a participant");
  eqObj(entry.shares[0], { name: "You", paise: 0 }, "copy text you-out: zero share shown");
  eq(entryItemsToText(entry), "cab — ₹121\nsnacks — ₹79", "copy text you-out: exact description");
  eq(
    entry.items.reduce((sum, item) => sum + item.amountPaise, 0),
    entry.totalPaise,
    "copy text you-out: item amounts sum to entry total"
  );
}

console.log("output: all tests passed");
