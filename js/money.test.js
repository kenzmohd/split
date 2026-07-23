import { rupeesToPaise, paiseToInput, formatPaise } from "./money.js";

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

console.log("money: all tests passed");
