// Format integer paise as INR, en-IN grouping, paise shown only when nonzero.
export function formatPaise(paise) {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const rest = abs % 100;
  const grouped = rupees.toLocaleString("en-IN");
  return rest === 0 ? `${sign}₹${grouped}` : `${sign}₹${grouped}.${String(rest).padStart(2, "0")}`;
}

// Parse a plain rupee field ("140", "100.5", "₹1,234.50") to integer paise.
// "" -> 0 (empty means zero here). Returns null for anything unparseable.
export function rupeesToPaise(str) {
  const s = String(str).trim().replace(/[₹,\s]/g, "");
  if (s === "") return 0;
  if (s === "." || !/^\d*(\.\d{1,2})?$/.test(s)) return null;
  const [whole = "", frac = ""] = s.split(".");
  return parseInt(whole || "0", 10) * 100 + parseInt((frac + "00").slice(0, 2), 10);
}

// Integer paise -> a bare rupee string for an input field (no ₹, no grouping).
export function paiseToInput(paise) {
  const rupees = Math.floor(paise / 100);
  const rest = paise % 100;
  return rest === 0 ? String(rupees) : `${rupees}.${String(rest).padStart(2, "0")}`;
}
