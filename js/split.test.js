import { previewText, whoText, rowSummary, equalShares, keyName, YOU, oneOffKey } from "./split.js";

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

// preview line
eq(previewText([YOU, "s"], people, 16000), "You + Alice · ₹80 each", "you+sid");
eq(previewText([YOU, "s", "p"], people, 30000), "You + Alice + Bob · ₹100 each", "3-way");
eq(previewText(["s", "p"], people, 24000), "Alice + Bob · ₹120 each · your share ₹0", "you out");
eq(previewText([YOU], people, 16000), "Just you · ₹160 · not shared", "just you + amount");
eq(previewText([YOU], people, null), "Tap who was in on this", "just you resting");
eq(previewText([], people, 16000), "Tap who was in on this", "empty selection");
eq(previewText([YOU, "s"], people, null), "You + Alice", "you+sid no amount");
eq(previewText([YOU, "s", "p"], people, 10000), "You + Alice + Bob · ~₹33.33 each", "uneven ~");

// row label (equal)
eq(whoText([YOU, "s"], people), "You, Alice", "who you+sid");
eq(whoText(["s", "p"], people), "Alice, Bob · your share ₹0", "who you out");
eq(whoText([YOU], people), "Just you", "who just you");
eq(whoText([], people), "—", "who empty");

// equal shares (integer paise, WHOLE remainder to first key = payer)
eqObj(equalShares(24000, [YOU, "s"]), { you: 12000, s: 12000 }, "equal 2-way");
eqObj(equalShares(10000, [YOU, "s", "p"]), { you: 3334, s: 3333, p: 3333 }, "equal remainder to payer");
eqObj(equalShares(20000, [YOU, "s", "p"]), { you: 6668, s: 6666, p: 6666 }, "2-paise remainder all to payer");
eqObj(equalShares(30000, ["s"]), { s: 30000 }, "equal single");
eqObj(equalShares(10000, ["s", "p", "v"]), { s: 3334, p: 3333, v: 3333 }, "you-out: first participant absorbs");

// row summary (exact shows breakdown, flags you-out)
eq(rowSummary({ participants: [YOU, "s"], split: { type: "even" } }, people), "You, Alice", "rowsum even");
eq(rowSummary({ participants: ["s", "p"], split: { type: "even" } }, people), "Alice, Bob · your share ₹0", "rowsum even you-out");
eq(
  rowSummary({ participants: [YOU, "s"], split: { type: "exact", amounts: { you: 14000, s: 10000 } } }, people),
  "You ₹140, Alice ₹100",
  "rowsum exact"
);
eq(
  rowSummary({ participants: ["s"], split: { type: "exact", amounts: { s: 12000 } } }, people),
  "Alice ₹120 · your share ₹0",
  "rowsum exact you-out"
);

// name resolution
eq(keyName(oneOffKey("Rahul"), people), "Rahul", "one-off name");
eq(keyName("s", people), "Alice", "core name");
eq(keyName(YOU, people), "You", "you name");
eq(keyName("gone", people), "(removed)", "unknown id");

console.log("split: all tests passed");
