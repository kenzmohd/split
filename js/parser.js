const NUMBER = /^(?:₹|rs\.?|inr)?(\d+(?:\.\d+)?)$/i;
const CURRENCY_WORD = /^(?:₹|rs\.?|inr)$/i;

// "snacks 160" -> { ok: true, name: "snacks", amountPaise: 16000 }
// The last token that reads as a number is the amount; the rest is the name.
export function parseLine(line) {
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

// String-based so "0.1"-style float artifacts can't creep into stored paise.
function toPaise(numStr) {
  const [whole, frac = ""] = numStr.split(".");
  let paise = parseInt(whole, 10) * 100 + parseInt((frac + "00").slice(0, 2), 10);
  if (frac.length > 2 && frac[2] >= "5") paise += 1;
  return paise;
}
