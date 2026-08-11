import { rupeesToPaise, paiseToInput, formatPaise, evaluateRupeeExpression } from "./money.js";

const eq = (got, want, msg) => {
  if (got !== want) throw new Error(`${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
};

eq(rupeesToPaise("100"), 10000, "100");
eq(rupeesToPaise("100.5"), 10050, "100.5");
eq(rupeesToPaise("100.50"), 10050, "100.50");
eq(rupeesToPaise("0"), 0, "0");
eq(rupeesToPaise(""), 0, "empty");
eq(rupeesToPaise("  ₹1,234.50 "), 123450, "formatted with symbol/commas");
eq(rupeesToPaise("."), null, "lone dot");
eq(rupeesToPaise("12.345"), null, "three decimals");
eq(rupeesToPaise("abc"), null, "letters");
eq(rupeesToPaise("1.2.3"), null, "two dots");

eq(paiseToInput(10000), "100", "input 100");
eq(paiseToInput(10050), "100.50", "input 100.50");
eq(paiseToInput(3334), "33.34", "input 33.34");
eq(paiseToInput(0), "0", "input 0");

eq(formatPaise(3333), "₹33.33", "format 33.33");
eq(formatPaise(16000), "₹160", "format 160");

const expression = (source, paise, msg) => {
  const got = evaluateRupeeExpression(source);
  if (!(got.ok && got.paise === paise)) {
    throw new Error(`${msg}: got ${JSON.stringify(got)}, want ${paise} paise`);
  }
};
const badExpression = (source, message, msg) => {
  const got = evaluateRupeeExpression(source);
  if (got.ok || (message && got.error !== message)) {
    throw new Error(`${msg}: got ${JSON.stringify(got)}`);
  }
};

expression("40+200", 24000, "addition");
expression("40 + 200 * 2", 44000, "operator precedence");
expression("120*2", 24000, "keyboard multiply alias");
expression("900/3", 30000, "keyboard divide alias");
expression("120×2÷3", 8000, "display operators");
expression("100/3", 3333, "round final result down to paise");
expression("2/3", 67, "round final result up to paise");
expression("1/3+1/3+1/3", 100, "never round mid-calculation");
badExpression("100/0", "Cannot divide by zero", "division by zero");
badExpression("40++200", "Invalid expression", "invalid expression");
badExpression("200-200", "Result must be more than zero", "zero result");
badExpression("100-200", "Result must be more than zero", "negative result");

console.log("money: all tests passed");
