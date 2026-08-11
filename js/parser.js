import { evaluateRupeeExpression } from "./money.js";

const NUMBER = /^(?:₹|rs\.?|inr)?(\d+(?:\.\d+)?)$/i;
const CURRENCY_WORD = /^(?:₹|rs\.?|inr)$/i;
const MATH_OPERATOR = /[+\-−*×/÷]/;
const TRAILING_MATH = /[\d.\s+\-−*×/÷]+$/;

// "snacks 160" -> { ok: true, name: "snacks", amountPaise: 16000 }
// The last token that reads as a number is the amount; the rest is the name.
export function parseLine(line) {
  const math = inlineMathFromLine(line);
  if (math) {
    if (!math.ok) return { ok: false, error: math.error, arithmetic: true };
    const name = stripTrailingCurrency(String(line).slice(0, math.start).trim());
    if (!name) return { ok: false, error: "Add a name — what was it for?", arithmetic: true };
    return { ok: true, name, amountPaise: math.amountPaise, arithmetic: true };
  }

  const tokens = line.trim().split(/\s+/).filter(Boolean);

  let amountIndex = -1;
  for (let i = tokens.length - 1; i >= 0; i--) {
    if (NUMBER.test(tokens[i])) {
      amountIndex = i;
      break;
    }
  }
  if (amountIndex === -1) {
    return { ok: false, error: "Add an amount — e.g. “snacks 160”" };
  }

  const amountPaise = toPaise(tokens[amountIndex].match(NUMBER)[1]);
  if (amountPaise <= 0) {
    return { ok: false, error: "Amount has to be more than zero" };
  }

  const name = tokens
    .filter((t, i) => i !== amountIndex && !(i === amountIndex - 1 && CURRENCY_WORD.test(t)))
    .join(" ");
  if (!name) {
    return { ok: false, error: "Add a name — what was it for?" };
  }

  return { ok: true, name, amountPaise };
}

// Returns null for ordinary names/amounts. A candidate only counts as inline
// math when the trailing amount is made solely of digits/operators and contains
// an operator; words around "+" therefore remain part of the expense name.
export function inlineMathFromLine(line) {
  const source = String(line);
  const match = source.match(TRAILING_MATH);
  if (!match) return null;
  const expression = match[0].trim();
  if (!expression || !/\d/.test(expression) || !MATH_OPERATOR.test(expression)) return null;

  const result = evaluateRupeeExpression(expression);
  if (!result.ok) return { ok: false, expression, start: match.index, error: result.error };
  return { ok: true, expression, start: match.index, amountPaise: result.paise };
}

// Used by the calculator opened from the combined capture field. It replaces a
// trailing expression/amount while preserving the expense name.
export function replaceLineAmount(line, amountInput) {
  const source = String(line).trim();
  const math = inlineMathFromLine(source);
  if (math) return joinNameAndAmount(source.slice(0, math.start), amountInput);

  const parsed = parseLine(source);
  if (parsed.ok) return `${parsed.name} ${amountInput}`;
  return joinNameAndAmount(source, amountInput);
}

function joinNameAndAmount(name, amountInput) {
  const trimmed = stripTrailingCurrency(String(name).trim());
  return trimmed ? `${trimmed} ${amountInput}` : String(amountInput);
}

function stripTrailingCurrency(name) {
  return name.replace(/(?:^|\s)(?:₹|rs\.?|inr)\s*$/i, "").trim();
}

// String-based so "0.1"-style float artifacts can't creep into stored paise.
function toPaise(numStr) {
  const [whole, frac = ""] = numStr.split(".");
  let paise = parseInt(whole, 10) * 100 + parseInt((frac + "00").slice(0, 2), 10);
  if (frac.length > 2 && frac[2] >= "5") paise += 1;
  return paise;
}
