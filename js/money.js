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

// Evaluate a rupee expression without floating point. Every number becomes an
// exact fraction, operations keep that fraction exact, and only the final
// result is rounded to the nearest paise.
export function evaluateRupeeExpression(source) {
  const normalized = String(source)
    .trim()
    .replace(/−/g, "-")
    .replace(/×/g, "*")
    .replace(/÷/g, "/");

  if (!normalized || normalized.length > 200) return expressionError("Invalid expression");

  const tokens = [];
  let cursor = 0;
  while (cursor < normalized.length) {
    const rest = normalized.slice(cursor);
    const whitespace = rest.match(/^\s+/);
    if (whitespace) {
      cursor += whitespace[0].length;
      continue;
    }

    const number = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)/);
    if (number) {
      if (number[0] === ".") return expressionError("Invalid expression");
      tokens.push({ type: "number", value: decimalFraction(number[0]) });
      cursor += number[0].length;
      continue;
    }

    const operator = rest[0];
    if ("+-*/".includes(operator)) {
      tokens.push({ type: "operator", value: operator });
      cursor += 1;
      continue;
    }
    return expressionError("Invalid expression");
  }

  let index = 0;
  const parseFactor = () => {
    const token = tokens[index];
    if (!token || token.type !== "number") throw new Error("invalid");
    index += 1;
    return token.value;
  };
  const parseTerm = () => {
    let value = parseFactor();
    while (tokens[index]?.type === "operator" && "*/".includes(tokens[index].value)) {
      const operator = tokens[index++].value;
      const right = parseFactor();
      if (operator === "/" && right.numerator === 0n) throw new Error("zero");
      value = operator === "*" ? multiply(value, right) : divide(value, right);
    }
    return value;
  };
  const parseExpression = () => {
    let value = parseTerm();
    while (tokens[index]?.type === "operator" && "+-".includes(tokens[index].value)) {
      const operator = tokens[index++].value;
      const right = parseTerm();
      value = operator === "+" ? add(value, right) : subtract(value, right);
    }
    return value;
  };

  let result;
  try {
    result = parseExpression();
    if (index !== tokens.length) return expressionError("Invalid expression");
  } catch (error) {
    return expressionError(error.message === "zero" ? "Cannot divide by zero" : "Invalid expression");
  }

  if (result.numerator <= 0n) return expressionError("Result must be more than zero");

  const scaled = result.numerator * 100n;
  const wholePaise = scaled / result.denominator;
  const remainder = scaled % result.denominator;
  const roundedPaise = wholePaise + (remainder * 2n >= result.denominator ? 1n : 0n);
  if (roundedPaise <= 0n) return expressionError("Result must be at least ₹0.01");
  if (roundedPaise > BigInt(Number.MAX_SAFE_INTEGER)) return expressionError("Amount is too large");
  return { ok: true, paise: Number(roundedPaise) };
}

function expressionError(error) {
  return { ok: false, error };
}

function decimalFraction(value) {
  const [whole, fraction = ""] = value.split(".");
  const denominator = 10n ** BigInt(fraction.length);
  return reduce({ numerator: BigInt((whole || "0") + fraction), denominator });
}

function add(a, b) {
  return reduce({
    numerator: a.numerator * b.denominator + b.numerator * a.denominator,
    denominator: a.denominator * b.denominator,
  });
}

function subtract(a, b) {
  return reduce({
    numerator: a.numerator * b.denominator - b.numerator * a.denominator,
    denominator: a.denominator * b.denominator,
  });
}

function multiply(a, b) {
  return reduce({ numerator: a.numerator * b.numerator, denominator: a.denominator * b.denominator });
}

function divide(a, b) {
  return reduce({ numerator: a.numerator * b.denominator, denominator: a.denominator * b.numerator });
}

function reduce(value) {
  let { numerator, denominator } = value;
  if (denominator < 0n) {
    numerator = -numerator;
    denominator = -denominator;
  }
  const divisor = gcd(numerator < 0n ? -numerator : numerator, denominator);
  return { numerator: numerator / divisor, denominator: denominator / divisor };
}

function gcd(a, b) {
  while (b !== 0n) [a, b] = [b, a % b];
  return a || 1n;
}
