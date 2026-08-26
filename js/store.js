const KEY = "split-tool";
const VERSION = 1;

export function defaultData() {
  return { version: VERSION, settings: { yourName: "", people: [] }, expenses: [], cycles: [] };
}

export function load() {
  let raw;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return defaultData();
  }
  if (!raw) return defaultData();
  try {
    return migrate(JSON.parse(raw));
  } catch {
    // Never silently discard a blob we can't read — park it under a
    // recoverable key and start fresh.
    try {
      localStorage.setItem(`${KEY}:corrupt-${Date.now()}`, raw);
    } catch {}
    return defaultData();
  }
}

export function save(data) {
  localStorage.setItem(KEY, JSON.stringify(data));
}

export const MAX_CYCLES = 3;

// Rolling staging area: keep only the most recent `max` FINALIZED cycles and
// drop the rest along with their expenses; returns the dropped cycles. The only
// thing removed is an expense whose cycleId equals a dropped FINALIZED cycle's
// id — open expenses have cycleId === null, which can never match, so the
// current open cycle is structurally impossible to drop here.
export function pruneCycles(data, max = MAX_CYCLES) {
  const dropped = [];
  while (data.cycles.length > max) {
    const cycle = data.cycles.shift(); // oldest first (cycles are pushed in finalize order)
    dropped.push(cycle);
    data.expenses = data.expenses.filter((e) => e.cycleId !== cycle.id);
  }
  return dropped;
}

function migrate(data) {
  if (!data || typeof data !== "object" || typeof data.version !== "number") {
    throw new Error("unrecognized data");
  }
  if (data.version !== VERSION) {
    throw new Error(`unknown version ${data.version}`);
  }
  data.settings ??= { people: [] };
  data.settings.people ??= [];
  data.settings.yourName = typeof data.settings.yourName === "string" ? data.settings.yourName : "";
  data.expenses ??= [];
  data.cycles ??= [];
  return data;
}
