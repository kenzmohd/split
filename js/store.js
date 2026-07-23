const KEY = "split-tool";
const VERSION = 1;

export function defaultData() {
  return { version: VERSION, settings: { people: [] }, expenses: [], cycles: [] };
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

function migrate(data) {
  if (!data || typeof data !== "object" || typeof data.version !== "number") {
    throw new Error("unrecognized data");
  }
  if (data.version !== VERSION) {
    throw new Error(`unknown version ${data.version}`);
  }
  data.settings ??= { people: [] };
  data.expenses ??= [];
  data.cycles ??= [];
  return data;
}
