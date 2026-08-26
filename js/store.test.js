import { defaultData, pruneCycles, MAX_CYCLES } from "./store.js";

const eq = (got, want, msg) => {
  if (got !== want) throw new Error(`${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
};

// data with `nCycles` finalized cycles (one expense each) + `open` un-finalized logs
const mk = (nCycles, open = 2) => {
  const cycles = [];
  const expenses = [];
  for (let i = 0; i < nCycles; i++) {
    cycles.push({ id: `c${i}`, finalizedAt: "", count: 1, display: {} });
    expenses.push({ id: `x${i}`, cycleId: `c${i}`, amountPaise: 100 });
  }
  for (let j = 0; j < open; j++) expenses.push({ id: `open${j}`, cycleId: null, amountPaise: 50 });
  return { version: 1, settings: { people: [] }, cycles, expenses };
};

eq(MAX_CYCLES, 3, "default cap is 3");
eq(defaultData().settings.yourName, "", "new installs start with an empty own name");

// at the cap: nothing dropped
{
  const d = mk(3);
  eq(pruneCycles(d).length, 0, "3 cycles: none dropped");
  eq(d.cycles.length, 3, "3 cycles: all kept");
  eq(d.expenses.length, 5, "3 cycles: all expenses kept");
}

// a 4th finalized: oldest cycle + its expenses drop; open logs survive
{
  const d = mk(4);
  const dropped = pruneCycles(d);
  eq(dropped.length, 1, "4 cycles: one dropped");
  eq(dropped[0].id, "c0", "4 cycles: oldest dropped");
  eq(d.cycles.map((c) => c.id).join(","), "c1,c2,c3", "4 cycles: newest 3 kept");
  eq(d.expenses.some((e) => e.id === "x0"), false, "4 cycles: dropped cycle's expense removed");
  eq(d.expenses.some((e) => e.id === "x1"), true, "4 cycles: kept cycle's expense retained");
  eq(d.expenses.filter((e) => e.cycleId === null).length, 2, "4 cycles: open logs retained");
}

// several over at once: keep the last 3
{
  const d = mk(6, 3);
  eq(pruneCycles(d).length, 3, "6 cycles: three dropped");
  eq(d.cycles.map((c) => c.id).join(","), "c3,c4,c5", "6 cycles: last three kept");
  eq(d.expenses.filter((e) => e.cycleId === null).length, 3, "6 cycles: every open log safe");
}

// THE GUARD: even a tiny cap with many open logs never touches the open cycle
{
  const d = mk(5, 4);
  pruneCycles(d, 1);
  eq(d.cycles.length, 1, "guard: pruned to 1 finalized");
  eq(d.expenses.filter((e) => e.cycleId === null).length, 4, "guard: all open logs survive");
}

console.log("store: all tests passed");
