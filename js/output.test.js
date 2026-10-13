import {
  computeOutput,
  toDisplay,
  outputToText,
  entryTitleToText,
  entryAmountToText,
  entryItemsToText,
} from "./output.js";
import { YOU, equalShares, orderKeys, isOneOff } from "./split.js";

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

// Reference implementation of the pre-unification balance calculation:
// equal items grouped by set, all exact amounts accumulated separately.
const legacyBalances = (expenses) => {
  const equalGroups = new Map();
  const balances = new Map();
  const add = (key, paise) => balances.set(key, (balances.get(key) || 0) + paise);

  for (const expense of expenses) {
    const others = expense.participants.filter((key) => key !== YOU);
    if (others.length === 0) continue;
    if (expense.split?.type === "exact") {
      for (const [key, paise] of Object.entries(expense.split.amounts ?? {})) {
        if (key !== YOU) add(key, paise);
      }
      continue;
    }
    const keys = orderKeys(expense.participants, people);
    const signature = keys.join("|");
    const group = equalGroups.get(signature) ?? { keys, total: 0 };
    group.total += expense.amountPaise;
    equalGroups.set(signature, group);
  }

  for (const group of equalGroups.values()) {
    const shares = equalShares(group.total, group.keys);
    for (const key of group.keys) if (key !== YOU) add(key, shares[key]);
  }

  return orderKeys([...balances.keys()], people)
    .map((key) => ({ key, paise: balances.get(key) }))
    .filter((balance) => balance.paise !== 0);
};

const assertUniqueSets = (output, message) => {
  const signatures = output.entries.map((entry) => entry.keys.join("|"));
  eq(new Set(signatures).size, signatures.length, message);
};

const assertItemTotals = (output, message) => {
  output.entries.forEach((entry, index) => {
    const itemTotal = entry.items.reduce((sum, item) => sum + item.amountPaise, 0);
    eq(itemTotal, entry.totalPaise, `${message}: entry ${index + 1}`);
  });
};

const assertCoreFirst = (output, message) => {
  let reachedOneOff = false;
  output.entries.forEach((entry, index) => {
    const oneOff = entry.keys.some(isOneOff);
    if (oneOff) reachedOneOff = true;
    else if (reachedOneOff) throw new Error(`${message}: core entry found after one-off at entry ${index + 1}`);
  });
};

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

  eq(out.entries.length, 2, "worked: mixed set merges to 2 entries");
  const [e0, e1] = out.entries;
  eq(e0.kind, "equal", "worked: e0 kind");
  eq(e0.totalPaise, 30000, "worked: e0 total 300");
  eqObj(e0.shares.map((s) => s.paise), [10000, 10000, 10000], "worked: e0 100 each");
  eq(e0.evenly, true, "worked: e0 evenly");
  eq(e1.kind, "exact", "worked: mixed group is exact");
  eq(e1.totalPaise, 96500, "worked: merged total 965");
  eqObj(e1.shares, [{ key: YOU, paise: 50250 }, { key: "s", paise: 46250 }], "worked: merged shares");
  eq(e1.evenly, false, "worked: merged exact never flagged evenly");
  eq(e1.items.length, 8, "worked: merged exact has all 8 items");
  assertUniqueSets(out, "worked: participant set appears once");
  assertItemTotals(out, "worked: item amounts sum to entry total");

  eqObj(out.balances, [{ key: "s", paise: 56250 }, { key: "p", paise: 10000 }], "worked: balances Alice 562.50 Bob 100");
  eqObj(out.totals, { paid: 126500, owed: 66250, yourShare: 60250 }, "worked: totals");
  eq(out.label, "Shared Expenses_28 Jun - 5 Jul", "worked: label");

  const disp = toDisplay(out, people);
  eqObj(disp.entries[1].shares, [{ name: "You", paise: 50250 }, { name: "Alice", paise: 46250 }], "worked: display merged shares");
  eqObj(disp.balances, [{ name: "Alice", paise: 56250 }, { name: "Bob", paise: 10000 }], "worked: display balances");
}

// ---- mixed set: one exact entry, legacy balances and rounding unchanged ----
{
  const expenses = [
    mk("tea", 10000, [YOU, "s"]),
    mk("auto", 20001, [YOU, "s"]),
    mk("snacks", 24000, [YOU, "s"], { type: "exact", amounts: { you: 14000, s: 10000 } }),
  ];
  const before = legacyBalances(expenses);
  const after = computeOutput(expenses, people);
  eq(after.entries.length, 1, "mixed: exactly one entry");
  eq(after.entries[0].kind, "exact", "mixed: exact mode wins");
  eqObj(after.entries[0].shares, [{ key: YOU, paise: 29001 }, { key: "s", paise: 25000 }], "mixed: old equal rounding retained");
  eqObj(after.balances, before, "mixed: balances identical to old logic");
  eq(
    entryItemsToText(toDisplay(after, people).entries[0], "Kenz"),
    "tea — ₹100 (Kenz, Alice)\nauto — ₹200.01 (Kenz, Alice)\nsnacks — ₹240 (Kenz, Alice)",
    "mixed: exact copy text includes every item's participants"
  );
}

// ---- no participant set can appear twice, before or after collapse ----
{
  const shapes = [
    [
      mk("a1", 10000, [YOU, "s"]),
      mk("a2", 12000, [YOU, "s"], { type: "exact", amounts: { you: 7000, s: 5000 } }),
      mk("b", 20000, [YOU, "p"]),
      mk("c", 30000, [YOU, "s", "p"]),
    ],
    [
      mk("a", 10000, [YOU, "s"]),
      mk("b", 20000, [YOU, "p"]),
      mk("c", 30000, [YOU, "s", "p"]),
      mk("d", 40000, [YOU, "v"]),
      mk("e", 50000, [YOU, "s", "v"]),
    ],
    [
      mk("x1", 11000, ["s", "p"]),
      mk("x2", 13000, ["s", "p"], { type: "exact", amounts: { s: 8000, p: 5000 } }),
      mk("y", 17000, [YOU, "v"], { type: "exact", amounts: { you: 9000, v: 8000 } }),
    ],
  ];
  shapes.forEach((expenses, index) => {
    const output = computeOutput(expenses, people);
    assertUniqueSets(output, `unique sets: shape ${index + 1}`);
    assertItemTotals(output, `unique sets: shape ${index + 1} item totals`);
    if (index === 1) eq(output.entries.length <= 4, true, "unique sets: collapsed shape stays within cap");
  });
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

// ---- collapse after per-set grouping -> 4 entries, balances preserved ----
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
  eqObj(out.balances, legacyBalances(expenses), "collapse: balances identical to old logic");
  eq(out.entries.length, 4, "collapse: 6 per-set entries -> 4");
  const folded = out.entries.find((entry) => entry.kind === "exact" && entry.items.length === 3);
  eq(Boolean(folded), true, "collapse: folded exact exists");
  eq(folded.totalPaise, 140000, "collapse: b+c folded, matching union f absorbed");
  eqObj(
    folded.shares,
    [{ key: YOU, paise: 55000 }, { key: "p", paise: 40000 }, { key: "v", paise: 45000 }],
    "collapse: folded shares added without rounding"
  );
  assertUniqueSets(out, "collapse: participant sets stay unique");
  assertItemTotals(out, "collapse: item amounts sum to entry total");
  eqObj(
    out.balances,
    [{ key: "s", paise: 45000 }, { key: "p", paise: 50000 }, { key: "v", paise: 65000 }],
    "collapse: balances preserved"
  );
  eq(out.totals.owed, 160000, "collapse: owed sum");
}

// ---- collapse with no exact: matching union is absorbed to avoid a duplicate set ----
{
  const expenses = [
    mk("a", 10000, [YOU, "s"]),
    mk("b", 20000, [YOU, "p"]),
    mk("c", 30000, [YOU, "v"]),
    mk("d", 40000, [YOU, "s", "p"]),
    mk("e", 50000, [YOU, "s", "v"]),
  ];
  const out = computeOutput(expenses, people);
  eqObj(out.balances, legacyBalances(expenses), "collapse2: balances identical to old logic");
  eq(out.entries.length, 3, "collapse2: 5 -> 3 after matching union is absorbed");
  eq(out.entries.filter((e) => e.kind === "equal").length, 2, "collapse2: 2 equal survive");
  const ex = out.entries.find((entry) => entry.kind === "exact");
  eq(ex.kind, "exact", "collapse2: exact created");
  eq(ex.totalPaise, 70000, "collapse2: a+b folded and matching d absorbed");
  eqObj(ex.shares, [{ key: YOU, paise: 28334 }, { key: "s", paise: 18333 }, { key: "p", paise: 23333 }], "collapse2: folded shares");
  assertUniqueSets(out, "collapse2: participant sets stay unique");
  assertItemTotals(out, "collapse2: item amounts sum to entry total");
}

// ---- one-off sets are grouped independently and exempt from core collapse ----
{
  const guestA = "one:guest-a";
  const guestB = "one:guest-b";
  const expenses = [
    // Six core sets force the core-only collapse path.
    mk("core a", 10000, [YOU, "s"]),
    mk("core b", 20000, [YOU, "p"]),
    mk("core c", 30000, [YOU, "v"]),
    mk("core d", 40000, [YOU, "s", "p"]),
    mk("core e", 50000, [YOU, "s", "v"]),
    mk("core f", 60000, [YOU, "p", "v"]),
    // Same one-off set: these must group with each other and nothing else.
    mk("guest snacks", 12000, [YOU, "s", guestA]),
    mk("guest auto", 21100, [YOU, "s", guestA]),
    // A different one-off person must remain in a different entry.
    mk("guest cab", 9000, [YOU, "p", guestB]),
  ];
  const out = computeOutput(expenses, people);
  const coreEntries = out.entries.filter((entry) => !entry.oneOff);
  const oneOffEntries = out.entries.filter((entry) => entry.oneOff);

  eq(coreEntries.length, 4, "oneoff collapse: six core sets collapse to four");
  eq(oneOffEntries.length, 2, "oneoff collapse: two distinct one-off sets stay separate");
  eq(out.entries.length, 6, "oneoff collapse: total may exceed four");
  assertCoreFirst(out, "oneoff collapse: core entries are displayed first");

  const guestAEntry = oneOffEntries.find((entry) => entry.keys.includes(guestA));
  const guestBEntry = oneOffEntries.find((entry) => entry.keys.includes(guestB));
  eqObj(guestAEntry.keys, [YOU, "s", guestA], "oneoff collapse: guest A set is not widened");
  eqObj(guestBEntry.keys, [YOU, "p", guestB], "oneoff collapse: guest B set is not widened");
  eq(guestAEntry.items.length, 2, "oneoff collapse: repeated set groups into one entry");
  eq(guestAEntry.totalPaise, 33100, "oneoff collapse: repeated set total");
  eq(guestAEntry.kind, "equal", "oneoff collapse: all-even one-off set stays equal");
  eq(guestAEntry.keys.includes(guestB), false, "oneoff collapse: different guests never mix");
  eq(guestBEntry.keys.includes(guestA), false, "oneoff collapse: different guests never mix reverse");
  eqObj(out.balances, legacyBalances(expenses), "oneoff collapse: balances unchanged");
  assertUniqueSets(out, "oneoff collapse: participant sets remain unique");
  assertItemTotals(out, "oneoff collapse: item totals remain exact");

  const display = toDisplay(out, people);
  const displayGuestA = display.entries.find((entry) => entry.oneOff && entry.people.includes("guest-a"));
  eq(Boolean(displayGuestA), true, "oneoff display: one-off flag survives display conversion");
  eq(
    entryItemsToText(displayGuestA),
    "guest snacks — ₹120\nguest auto — ₹211",
    "oneoff display: per-entry copy keeps working"
  );
  if (!outputToText(display).includes("Not in your group")) {
    throw new Error("oneoff display: text export should mark one-off entries");
  }
}

// Four one-off sets remain four entries even though that takes total output over four.
{
  const expenses = [mk("core", 10000, [YOU, "s"])];
  for (let index = 1; index <= 4; index++) {
    expenses.push(mk(`guest ${index}`, index * 1000, [YOU, `one:guest-${index}`]));
  }
  const out = computeOutput(expenses, people);
  eq(out.entries.length, 5, "many oneoffs: one core plus four one-off entries makes five");
  eq(out.entries.filter((entry) => entry.oneOff).length, 4, "many oneoffs: every set survives");
  assertCoreFirst(out, "many oneoffs: core entry first");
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

// ---- per-entry Splitwise title clipboard text ----
{
  const start = "2026-08-04T12:00:00.000Z";
  const end = "2026-08-17T12:00:00.000Z";
  const core = { people: ["You", "Alice", "Bob"], youIn: true, oneOff: false };
  const oneOff = { people: ["You", "Alice", "Guest"], youIn: true, oneOff: true };
  const pair = { people: ["You", "Alice"], youIn: true, oneOff: false };

  eq(
    entryTitleToText(core, "Kenz", start, end),
    "Kenz + Alice + Bob (04 Aug - 17 Aug)",
    "copy title: core uses own name and whole cycle range"
  );
  eq(
    entryTitleToText(oneOff, "Kenz", start, end),
    "Kenz + Alice + Guest",
    "copy title: one-off omits dates"
  );
  eq(
    entryTitleToText(pair, "Kenz", start, end),
    "Kenz + Alice (04 Aug - 17 Aug)",
    "copy title: two-person set"
  );
  eq(
    entryTitleToText(pair, "", start, end),
    "You + Alice (04 Aug - 17 Aug)",
    "copy title: unset own name falls back to You"
  );
  eq(
    entryTitleToText(core, "Kenz", start, start),
    "Kenz + Alice + Bob (04 Aug)",
    "copy title: single-day cycle has one date"
  );
}

// ---- per-entry Splitwise amount clipboard text ----
{
  eq(entryAmountToText({ totalPaise: 269000 }), "2690", "copy amount: whole rupees");
  eq(entryAmountToText({ totalPaise: 269050 }), "2690.50", "copy amount: paise retained");
  const large = entryAmountToText({ totalPaise: 12345678900 });
  eq(large, "123456789", "copy amount: large amount");
  eq(large.includes(","), false, "copy amount: large amount has no comma");
}

// ---- entryItemsToText: equal notes stay compact, one source item per line ----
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
    "copy text equal: unchanged and repeated items stay on separate lines"
  );
  eq(
    entry.items.reduce((sum, item) => sum + item.amountPaise, 0),
    entry.totalPaise,
    "copy text: item amounts sum to entry total"
  );
}

// Exact notes name every item's actual participants, including mixed sets. The
// saved own name replaces "You" and falls back safely for existing users.
{
  const exactEntry = {
    kind: "exact",
    items: [
      {
        name: "maid",
        amountPaise: 350000,
        participants: [
          { name: "You", isYou: true },
          { name: "Alice", isYou: false },
          { name: "Bob", isYou: false },
          { name: "Carol", isYou: false },
        ],
      },
      {
        name: "snacks",
        amountPaise: 12000,
        participants: [
          { name: "You", isYou: true },
          { name: "Alice", isYou: false },
          { name: "Ullas", isYou: false },
        ],
      },
    ],
  };
  eq(
    entryItemsToText(exactEntry, "Kenz"),
    "maid — ₹3,500 (Kenz, Alice, Bob, Carol)\nsnacks — ₹120 (Kenz, Alice, Ullas)",
    "copy text exact: each item has its own participants and saved name"
  );
  eq(
    entryItemsToText(exactEntry, ""),
    "maid — ₹3,500 (You, Alice, Bob, Carol)\nsnacks — ₹120 (You, Alice, Ullas)",
    "copy text exact: unset own name falls back to You"
  );
}

// One-off names come from the original participant key and survive display
// conversion before the pure clipboard generator formats them.
{
  const guest = "one:Ullas";
  const out = computeOutput([
    mk("guest snacks", 12000, [YOU, "s", guest], {
      type: "exact",
      amounts: { [YOU]: 4000, s: 4000, [guest]: 4000 },
    }),
  ], people);
  const entry = toDisplay(out, people).entries[0];
  eq(entry.oneOff, true, "copy text one-off exact: entry is classified as one-off");
  eq(
    entryItemsToText(entry, "Kenz"),
    "guest snacks — ₹120 (Kenz, Alice, Ullas)",
    "copy text one-off exact: typed one-off name is included"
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
