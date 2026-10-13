import { load, save, pruneCycles } from "./store.js";
import { parseLine, inlineMathFromLine, replaceLineAmount } from "./parser.js";
import { formatPaise, rupeesToPaise, paiseToInput, evaluateRupeeExpression } from "./money.js";
import { previewText, rowSummary, equalShares, orderKeys, YOU, oneOffKey, isOneOff, keyName } from "./split.js";
import {
  computeOutput,
  toDisplay,
  outputToText,
  entryTitleToText,
  entryAmountToText,
  entryItemsToText,
} from "./output.js";

const data = load();

// ---- elements
const captureView = document.getElementById("capture-view");
const peopleView = document.getElementById("people-view");
const splitView = document.getElementById("split-view");
const outputView = document.getElementById("output-view");
const introView = document.getElementById("intro-view");
const views = [captureView, peopleView, splitView, outputView, introView];

const form = document.getElementById("log-form");
const input = document.getElementById("log-input");
const hint = document.getElementById("hint");
const mathPreviewEl = document.getElementById("math-preview");
const captureCalculatorBtn = document.getElementById("capture-calculator");
const listEl = document.getElementById("expenses");
const emptyEl = document.getElementById("empty");
const chipsEl = document.getElementById("chips");
const previewEl = document.getElementById("preview");
const adjustBtn = document.getElementById("adjust-split");
const openPeopleBtn = document.getElementById("open-people");

const closePeopleBtn = document.getElementById("close-people");
const peopleTitle = document.getElementById("people-title");
const peopleIntro = document.getElementById("people-intro");
const yourNameInput = document.getElementById("your-name-input");
const peopleListEl = document.getElementById("people-list");
const addPersonForm = document.getElementById("add-person-form");
const addPersonInput = document.getElementById("add-person-input");
const peopleHint = document.getElementById("people-hint");
const installHintEl = document.getElementById("install-hint");
const installCopyEl = document.getElementById("install-copy");
const installDismissBtn = document.getElementById("install-dismiss");

const splitCancelBtn = document.getElementById("split-cancel");
const splitContextEl = document.getElementById("split-context");
const splitRowsEl = document.getElementById("split-rows");
const remainderEl = document.getElementById("remainder");
const splitLogBtn = document.getElementById("split-log");

const outputBackBtn = document.getElementById("output-back");
const exportBtn = document.getElementById("export-btn");
const cycleLabelEl = document.getElementById("cycle-label");
const outputMetaEl = document.getElementById("output-meta");
const entriesEl = document.getElementById("output-entries");
const balancesEl = document.getElementById("output-balances");
const personalEl = document.getElementById("output-personal");
const finalizeBtn = document.getElementById("finalize-btn");
const finalizeNote = document.getElementById("finalize-note");
const pastSection = document.getElementById("past-section");
const cyclesList = document.getElementById("cycles-list");

const barEl = document.getElementById("bottombar");
const barSummary = document.getElementById("bar-summary");
const barAction = document.getElementById("bar-action");

const howItWorksBtn = document.getElementById("how-it-works");
const introCardEl = document.getElementById("intro-card");
const introVisualEl = document.getElementById("intro-visual");
const introTitleEl = document.getElementById("intro-title");
const introTextEl = document.getElementById("intro-text");
const introDotsEl = document.getElementById("intro-dots");
const introNextBtn = document.getElementById("intro-next");
const introSkipBtn = document.getElementById("intro-skip");

const calculatorOverlay = document.getElementById("calculator-overlay");
const calculatorTitle = document.getElementById("calculator-title");
const calculatorCloseBtn = document.getElementById("calculator-close");
const calculatorExpressionEl = document.getElementById("calculator-expression");
const calculatorResultEl = document.getElementById("calculator-result");
const calculatorKeypad = document.getElementById("calculator-keypad");
const calculatorBackspaceBtn = document.getElementById("calculator-backspace");
const calculatorUseBtn = document.getElementById("calculator-use");

// ---- state
let selectedKeys = new Set([YOU]);
let confirmingId = null;
let confirmTimer = null;
let justAddedId = null;
let addingOneOff = false;
let splitCtx = null; // { name, amount, keys, amounts } while the exact panel is open
let splitFields = {};
let viewingCycle = null; // null = live output; a cycle object = snapshot view
let shownDisplay = null; // the display currently rendered in the output view (for Export)
let finalizeArmed = false;
let finalizeTimer = null;
let introMode = null; // "first-run" | "manual" while the intro is showing
let introIndex = 0;
let peopleOnboarding = false;
let calculatorTarget = null; // { apply(paise), label }; discarded whenever the sheet closes
let calculatorExpression = "";
let calculatorResultPaise = null;

// ---- helpers
const activePeople = () => data.settings.people.filter((p) => !p.removed);
const openExpenses = () => data.expenses.filter((e) => e.cycleId === null);
const uid = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

function currentAmount() {
  const parsed = parseLine(input.value.trim());
  return parsed.ok ? parsed.amountPaise : null;
}

function calculatorIcon() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.classList.add("calculator-icon");

  const body = document.createElementNS(ns, "rect");
  body.setAttribute("x", "5");
  body.setAttribute("y", "3");
  body.setAttribute("width", "14");
  body.setAttribute("height", "18");
  body.setAttribute("rx", "2");
  const screen = document.createElementNS(ns, "path");
  screen.setAttribute("d", "M8 7h8v3H8z");
  const keys = document.createElementNS(ns, "path");
  keys.setAttribute("d", "M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01");
  svg.append(body, screen, keys);
  return svg;
}

captureCalculatorBtn.append(calculatorIcon());

// ---- calculator (shared by capture and every exact-split amount field)
function openCalculator({ initial = "", label, apply }) {
  calculatorTarget = { apply, label };
  calculatorExpression = initial;
  calculatorTitle.textContent = label;
  document.activeElement?.blur(); // dismiss iOS/Android keyboards before the bottom sheet opens
  calculatorOverlay.hidden = false;
  document.body.classList.add("calculator-open");
  renderCalculator();
}

function closeCalculator() {
  calculatorOverlay.hidden = true;
  document.body.classList.remove("calculator-open");
  calculatorTarget = null;
  calculatorExpression = "";
  calculatorResultPaise = null;
}

function renderCalculator() {
  calculatorExpressionEl.textContent = calculatorExpression || "0";
  calculatorExpressionEl.scrollLeft = calculatorExpressionEl.scrollWidth;
  calculatorResultPaise = null;
  calculatorResultEl.classList.remove("invalid");

  if (!calculatorExpression) {
    calculatorResultEl.textContent = "Enter an amount";
  } else if (isOperator(calculatorExpression.slice(-1))) {
    calculatorResultEl.textContent = "Keep going";
  } else {
    const result = evaluateRupeeExpression(calculatorExpression);
    if (result.ok) {
      calculatorResultPaise = result.paise;
      calculatorResultEl.textContent = `= ${formatPaise(result.paise)}`;
    } else {
      calculatorResultEl.textContent = result.error;
      calculatorResultEl.classList.add("invalid");
    }
  }
  calculatorUseBtn.disabled = calculatorResultPaise == null;
}

function appendCalculatorKey(key) {
  if (isOperator(key)) {
    if (!calculatorExpression) return;
    if (isOperator(calculatorExpression.slice(-1))) {
      calculatorExpression = calculatorExpression.slice(0, -1) + key;
    } else {
      calculatorExpression += key;
    }
  } else if (key === ".") {
    const numberParts = calculatorExpression.split(/[+\-−×*÷/]/);
    const currentNumber = numberParts[numberParts.length - 1];
    if (currentNumber.includes(".")) return;
    calculatorExpression += currentNumber ? "." : "0.";
  } else {
    calculatorExpression += key;
  }
  renderCalculator();
}

function isOperator(value) {
  return value != null && "+-−*×/÷".includes(value);
}

calculatorKeypad.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.calcAction === "clear") {
    calculatorExpression = "";
    renderCalculator();
    return;
  }
  if (button.dataset.calcKey) appendCalculatorKey(button.dataset.calcKey);
});

calculatorBackspaceBtn.addEventListener("click", () => {
  calculatorExpression = calculatorExpression.slice(0, -1);
  renderCalculator();
});

calculatorUseBtn.addEventListener("click", () => {
  if (calculatorResultPaise == null || !calculatorTarget) return;
  const { apply } = calculatorTarget;
  const paise = calculatorResultPaise;
  closeCalculator();
  apply(paise);
});

calculatorCloseBtn.addEventListener("click", closeCalculator);
calculatorOverlay.addEventListener("click", (event) => {
  if (event.target === calculatorOverlay) closeCalculator();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !calculatorOverlay.hidden) closeCalculator();
});

captureCalculatorBtn.addEventListener("click", () => {
  const math = inlineMathFromLine(input.value);
  const parsed = parseLine(input.value.trim());
  const initial = math?.expression ?? (parsed.ok ? paiseToInput(parsed.amountPaise) : "");
  openCalculator({
    initial,
    label: "Expense calculator",
    apply: (paise) => {
      input.value = replaceLineAmount(input.value, paiseToInput(paise));
      showHint(null);
      renderMathPreview();
      renderPreview();
    },
  });
});

// ---- view switching
function setView(view) {
  for (const v of views) v.hidden = v !== view;
  renderBar();
  renderInstallHint();
}

function showCapture() {
  setView(captureView);
  renderCapture();
  input.focus();
}

function showPeople(onboarding) {
  peopleOnboarding = onboarding;
  setView(peopleView);
  peopleTitle.textContent = onboarding ? "Set up your group" : "Your group";
  peopleIntro.textContent = onboarding
    ? "Add your name and the people you share expenses with. You can edit these anytime."
    : "Add, rename, or remove people. Removed people still show on past logs.";
  closePeopleBtn.textContent = onboarding ? "Start" : "Done";
  howItWorksBtn.hidden = onboarding; // "how it works" lives on the manage screen, not first-run setup
  yourNameInput.value = data.settings.yourName ?? "";
  showPeopleHint(null);
  renderPeople();
  (onboarding && !yourNameInput.value.trim() ? yourNameInput : addPersonInput).focus();
}

function showSplit() {
  setView(splitView);
  renderSplitPanel();
}

function showOutput() {
  viewingCycle = null;
  setView(outputView);
  renderOutput();
}

function showCycleView(cycle) {
  viewingCycle = cycle;
  setView(outputView);
  renderOutput();
}

// ---- intro (first-run onboarding + re-openable "how it works")
const INTRO_CARDS = [
  {
    title: "Log as you spend",
    lines: ["Log a shared expense in seconds.", "Just type what and how much."],
    visual: introDemoLog,
  },
  {
    title: "Pick who was in",
    lines: ["Tap who shared it — add or drop anyone.", "You always paid. You're only in the split if you're selected."],
    visual: introDemoChips,
  },
  {
    title: "Send it to Splitwise",
    lines: ["Tap Output for a tidy summary to copy into Splitwise.", "It's just your helper — everyone runs their own.", "Your data stays on your phone."],
    visual: introDemoOutput,
  },
];

function showIntro(mode) {
  introMode = mode;
  introIndex = 0;
  setView(introView);
  renderIntro();
}

function renderIntro() {
  const card = INTRO_CARDS[introIndex];
  introVisualEl.replaceChildren(card.visual());
  introTitleEl.textContent = card.title;
  introTextEl.replaceChildren(...card.lines.map((line) => el("p", "intro-line", line)));

  introDotsEl.replaceChildren(...INTRO_CARDS.map((_, i) => {
    const dot = el("button", "intro-dot" + (i === introIndex ? " on" : ""));
    dot.type = "button";
    dot.setAttribute("aria-label", `Card ${i + 1} of ${INTRO_CARDS.length}`);
    dot.addEventListener("click", () => introGo(i));
    return dot;
  }));

  const last = introIndex === INTRO_CARDS.length - 1;
  introNextBtn.textContent = last ? (introMode === "first-run" ? "Get started" : "Done") : "Next";

  introCardEl.classList.remove("in");
  void introCardEl.offsetWidth; // restart the entrance animation
  introCardEl.classList.add("in");
}

function introGo(index) {
  if (index < 0 || index >= INTRO_CARDS.length || index === introIndex) return;
  introIndex = index;
  renderIntro();
}

function leaveIntro() {
  // both Skip and finish: first-run flows into group setup; manual returns to People
  showPeople(introMode === "first-run");
}

introNextBtn.addEventListener("click", () => {
  if (introIndex < INTRO_CARDS.length - 1) introGo(introIndex + 1);
  else leaveIntro();
});
introSkipBtn.addEventListener("click", leaveIntro);
howItWorksBtn.addEventListener("click", () => showIntro("manual"));

let introTouchX = null;
introCardEl.addEventListener("touchstart", (e) => { introTouchX = e.changedTouches[0].clientX; }, { passive: true });
introCardEl.addEventListener("touchend", (e) => {
  if (introTouchX == null) return;
  const dx = e.changedTouches[0].clientX - introTouchX;
  introTouchX = null;
  if (Math.abs(dx) > 40) introGo(introIndex + (dx < 0 ? 1 : -1));
});

function introDemoLog() {
  const wrap = el("div", "intro-demo");
  const box = el("div", "demo-input");
  box.append(el("span", null, "snacks"), " ", el("span", "demo-amt", "160"));
  wrap.append(box, el("div", "demo-caption", "name + amount · today’s date added for you"));
  return wrap;
}

function introDemoChips() {
  const wrap = el("div", "intro-demo");
  const chips = el("div", "chips");
  const chip = (label, on, you) => {
    const c = el("span", "chip" + (you ? " you" : ""), label);
    c.setAttribute("aria-pressed", String(on));
    return c;
  };
  chips.append(chip("You", true, true), chip("Sid", true, false), chip("Pravin", false, false));
  wrap.append(chips, el("div", "preview intro-preview", "You + Sid · ₹80 each"));
  return wrap;
}

function introDemoOutput() {
  const wrap = el("div", "intro-demo");
  const entry = el("div", "entry demo-entry");
  entry.append(el("div", "entry-people", "You + Sid"), el("div", "entry-shares", "₹362.50 each"));
  wrap.append(el("div", "demo-output-btn", "Output ›"), entry);
  return wrap;
}

// ---- capture rendering
function renderCapture() {
  renderMathPreview();
  renderChips();
  renderPreview();
  renderList();
}

function renderMathPreview() {
  const math = inlineMathFromLine(input.value);
  mathPreviewEl.hidden = !math;
  mathPreviewEl.classList.toggle("invalid", Boolean(math && !math.ok));
  mathPreviewEl.textContent = math ? (math.ok ? `= ${formatPaise(math.amountPaise)}` : math.error) : "";
}

function renderChips() {
  const chips = [makeChip(YOU, "You", selectedKeys.has(YOU), true)];
  for (const p of activePeople()) {
    chips.push(makeChip(p.id, p.name, selectedKeys.has(p.id), false));
  }
  for (const key of selectedKeys) {
    if (isOneOff(key)) chips.push(makeOneOffChip(key));
  }
  chips.push(addingOneOff ? makeOneOffInput() : makeAddButton());
  chipsEl.replaceChildren(...chips);
}

function makeChip(key, label, selected, isYou) {
  const b = el("button", "chip" + (isYou ? " you" : ""));
  b.type = "button";
  b.setAttribute("aria-pressed", String(selected));
  b.textContent = label;
  b.addEventListener("click", () => {
    if (selectedKeys.has(key)) selectedKeys.delete(key);
    else selectedKeys.add(key);
    renderChips();
    renderPreview();
  });
  return b;
}

function makeOneOffChip(key) {
  const b = el("button", "chip one-off");
  b.type = "button";
  b.setAttribute("aria-pressed", "true");
  b.append(keyName(key, data.settings.people));
  b.append(el("span", "x", "×"));
  b.addEventListener("click", () => {
    selectedKeys.delete(key);
    renderChips();
    renderPreview();
  });
  return b;
}

function makeAddButton() {
  const b = el("button", "chip add", "+ one-off");
  b.type = "button";
  b.addEventListener("click", () => {
    addingOneOff = true;
    renderChips();
    chipsEl.querySelector(".one-off-input")?.focus();
  });
  return b;
}

function makeOneOffInput() {
  const i = document.createElement("input");
  i.type = "text";
  i.className = "one-off-input";
  i.placeholder = "name";
  i.setAttribute("autocapitalize", "words");
  i.setAttribute("aria-label", "One-off person name");
  let done = false;
  const commit = (keep) => {
    if (done) return;
    done = true;
    const name = i.value.trim();
    if (keep && name) selectedKeys.add(oneOffKey(name));
    addingOneOff = false;
    renderChips();
    renderPreview();
  };
  i.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); commit(true); }
    else if (e.key === "Escape") { e.preventDefault(); commit(false); }
  });
  i.addEventListener("blur", () => commit(true));
  return i;
}

function renderPreview() {
  const amt = currentAmount();
  previewEl.textContent = previewText([...selectedKeys], data.settings.people, amt);
  const onlyYou = selectedKeys.size === 1 && selectedKeys.has(YOU);
  adjustBtn.hidden = !(amt != null && selectedKeys.size >= 1 && !onlyYou);
}

// ---- logging (shared commit path for equal + exact)
function commitExpense(name, amountPaise, keys, split) {
  const expense = {
    id: uid(),
    createdAt: new Date().toISOString(),
    name,
    amountPaise,
    participants: keys,
    split,
    cycleId: null,
  };
  data.expenses.push(expense);
  save(data);

  justAddedId = expense.id;
  input.value = "";
  selectedKeys = new Set([YOU]);
  addingOneOff = false;
  splitCtx = null;
  showHint(null);
  showCapture();
  input.focus();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const line = input.value.trim();
  if (!line) return;

  const parsed = parseLine(line);
  if (!parsed.ok) {
    const liveMath = inlineMathFromLine(line);
    showHint(liveMath && !liveMath.ok ? null : parsed.error);
    return;
  }

  const keys = [...selectedKeys];
  if (keys.length === 0) { showHint("Tap who was in on this"); return; }

  commitExpense(parsed.name, parsed.amountPaise, keys, { type: "even" });
});

input.addEventListener("input", () => {
  showHint(null);
  renderMathPreview();
  renderPreview();
});

function showHint(message) {
  hint.hidden = !message;
  hint.textContent = message ?? "";
}

// ---- adjust split (exact amounts)
adjustBtn.addEventListener("click", () => {
  const parsed = parseLine(input.value.trim());
  if (!parsed.ok || selectedKeys.size === 0) return;
  const keys = orderKeys([...selectedKeys], data.settings.people);
  splitCtx = { name: parsed.name, amount: parsed.amountPaise, keys, amounts: equalShares(parsed.amountPaise, keys) };
  showSplit();
});

splitCancelBtn.addEventListener("click", () => {
  splitCtx = null;
  showCapture();
});

splitLogBtn.addEventListener("click", () => {
  if (allocated() !== splitCtx.amount) return; // save is locked unless balanced
  commitExpense(splitCtx.name, splitCtx.amount, [...splitCtx.keys], { type: "exact", amounts: { ...splitCtx.amounts } });
});

function allocated() {
  return splitCtx.keys.reduce((sum, k) => sum + (splitCtx.amounts[k] || 0), 0);
}

function renderSplitPanel() {
  splitContextEl.textContent = `${splitCtx.name} · `;
  splitContextEl.append(el("strong", null, formatPaise(splitCtx.amount)));

  splitFields = {};
  splitRowsEl.replaceChildren(...splitCtx.keys.map(splitRow));
  updateRemainder();
}

function splitRow(key) {
  const row = el("div", "split-row");

  const name = keyName(key, data.settings.people);
  const nameBtn = el("button", "split-name", name);
  nameBtn.type = "button";
  nameBtn.setAttribute("aria-label", `Give the rest to ${name}`);
  nameBtn.addEventListener("click", () => giveRest(key));

  const field = document.createElement("input");
  field.type = "text";
  field.className = "split-amount";
  field.setAttribute("inputmode", "decimal");
  field.setAttribute("aria-label", `Amount for ${name}`);
  field.value = paiseToInput(splitCtx.amounts[key] ?? 0);
  field.addEventListener("input", () => {
    sanitizeAmount(field);
    const p = rupeesToPaise(field.value);
    splitCtx.amounts[key] = p == null ? 0 : p;
    updateRemainder();
  });

  const calcBtn = el("button", "calculator-trigger");
  calcBtn.type = "button";
  calcBtn.setAttribute("aria-label", `Open calculator for ${name}`);
  calcBtn.title = `Calculator for ${name}`;
  calcBtn.append(calculatorIcon());
  calcBtn.addEventListener("click", () => {
    openCalculator({
      initial: field.value,
      label: `${name}’s amount`,
      apply: (paise) => {
        field.value = paiseToInput(paise);
        splitCtx.amounts[key] = paise;
        updateRemainder();
      },
    });
  });

  splitFields[key] = field;
  row.append(nameBtn, el("span", "rupee", "₹"), field, calcBtn);
  return row;
}

function sanitizeAmount(field) {
  let v = field.value.replace(/[^\d.]/g, "");
  const dot = v.indexOf(".");
  if (dot !== -1) v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, "").slice(0, 2);
  field.value = v;
}

function giveRest(key) {
  const others = splitCtx.keys.reduce((sum, k) => sum + (k === key ? 0 : (splitCtx.amounts[k] || 0)), 0);
  const give = Math.max(0, splitCtx.amount - others);
  splitCtx.amounts[key] = give;
  if (splitFields[key]) splitFields[key].value = paiseToInput(give);
  updateRemainder();
}

function updateRemainder() {
  const rem = splitCtx.amount - allocated();
  remainderEl.classList.toggle("over", rem < 0);
  remainderEl.classList.toggle("balanced", rem === 0);
  if (rem > 0) remainderEl.textContent = `${formatPaise(rem)} left`;
  else if (rem === 0) remainderEl.textContent = "₹0 left · balanced";
  else remainderEl.textContent = `${formatPaise(-rem)} over`;
  splitLogBtn.disabled = rem !== 0;
}

// ---- running list + bottom bar
function renderList() {
  const open = openExpenses();

  emptyEl.hidden = open.length !== 0;
  if (open.length === 0) {
    emptyEl.textContent = data.cycles.length > 0
      ? "Cycle closed — log the next spend."
      : "Nothing logged yet — try “snacks 160”.";
  }

  listEl.replaceChildren(...[...open].reverse().map(renderRow));
  justAddedId = null;
  renderBar();
}

function renderBar() {
  const open = openExpenses();
  const onCapture = !captureView.hidden;
  barEl.hidden = !onCapture || (open.length === 0 && data.cycles.length === 0);
  if (barEl.hidden) return;
  if (open.length > 0) {
    const total = open.reduce((s, e) => s + e.amountPaise, 0);
    barSummary.textContent = `${open.length} ${open.length === 1 ? "log" : "logs"} · ${formatPaise(total)}`;
    barAction.textContent = "Output ›";
  } else {
    barSummary.textContent = "No open logs";
    barAction.textContent = "History ›";
  }
}

barAction.addEventListener("click", showOutput);

function renderRow(expense) {
  const li = el("li", "row");
  if (expense.id === justAddedId) li.classList.add("new");

  const main = el("div", "row-main");
  const name = el("div", "name");
  name.append(el("span", null, expense.name));
  if (expense.split?.type === "exact") name.append(el("span", "tag", "uneven"));

  const sub = el("div", "sub",
    `${rowSummary(expense, data.settings.people)} · ${formatDay(expense.createdAt)}`);
  main.append(name, sub);

  const amount = el("div", "amount", formatPaise(expense.amountPaise));

  const del = el("button", "delete");
  del.type = "button";
  if (expense.id === confirmingId) {
    del.classList.add("confirm");
    del.textContent = "Delete?";
    del.setAttribute("aria-label", `Confirm delete ${expense.name}`);
  } else {
    del.textContent = "×";
    del.setAttribute("aria-label", `Delete ${expense.name}`);
  }
  del.addEventListener("click", () => onDeleteTap(expense.id));

  li.append(main, amount, del);
  return li;
}

function onDeleteTap(id) {
  clearTimeout(confirmTimer);
  if (confirmingId === id) {
    confirmingId = null;
    data.expenses = data.expenses.filter((e) => e.id !== id);
    save(data);
  } else {
    confirmingId = id;
    confirmTimer = setTimeout(() => { confirmingId = null; renderList(); }, 3000);
  }
  renderList();
}

// ---- output view (live + snapshots)
outputBackBtn.addEventListener("click", showCapture);

exportBtn.addEventListener("click", () => {
  if (!shownDisplay) return;
  const base = (shownDisplay.label || "split-export").replace(/[^\w]+/g, "_").replace(/^_+|_+$/g, "");
  downloadText(`${base || "split-export"}.txt`, outputToText(shownDisplay));
});

function downloadText(filename, text) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = el("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function renderOutput() {
  const live = viewingCycle == null;
  const open = openExpenses();
  let display = null;
  let meta;

  if (live) {
    if (open.length > 0) {
      display = toDisplay(computeOutput(open, data.settings.people), data.settings.people);
      const n = display.entries.length;
      meta = `${open.length} ${open.length === 1 ? "log" : "logs"} → ${n} ${n === 1 ? "entry" : "entries"}`;
    } else {
      meta = "No open logs in this cycle yet.";
    }
  } else {
    display = viewingCycle.display;
    meta = `Finalized ${formatDay(viewingCycle.finalizedAt)} · ${viewingCycle.count} ${viewingCycle.count === 1 ? "log" : "logs"}`;
  }

  cycleLabelEl.hidden = !display;
  cycleLabelEl.textContent = display?.label ?? "";
  outputMetaEl.textContent = meta;

  shownDisplay = display;
  exportBtn.hidden = !(display && (display.entries.length || display.personal.length));

  entriesEl.replaceChildren(...(display?.entries ?? []).map((entry, index) => entryCard(entry, index, display)));
  renderBalances(display);
  renderPersonal(display);

  const canFinalize = live && open.length > 0;
  disarmFinalize();
  finalizeBtn.hidden = !canFinalize;
  finalizeNote.hidden = !canFinalize;

  pastSection.hidden = !live || data.cycles.length === 0;
  if (!pastSection.hidden) {
    cyclesList.replaceChildren(...[...data.cycles].reverse().map(cycleRow));
  }
}

function entryCard(en, index, display) {
  const card = el("article", "entry");

  const head = el("div", "entry-head");
  const labels = el("div", "entry-labels");
  labels.append(el("span", "entry-kind" + (en.kind === "exact" ? " exact" : ""),
    `Entry ${index + 1} · ${en.kind === "exact" ? "Exact amounts" : "Equal"}`));
  if (en.oneOff) labels.append(el("span", "entry-scope", "Not in your group"));
  head.append(labels, el("strong", "entry-total", formatPaise(en.totalPaise)));

  const peopleLine = el("div", "entry-people", en.people.join(" + "));
  const sharesLine = el("div", "entry-shares",
    en.shares.map((s) => `${s.name} ${formatPaise(s.paise)}`).join(" · "));
  card.append(head, peopleLine, sharesLine);

  if (en.kind === "equal" && en.evenly) {
    card.append(el("div", "entry-flag",
      en.youIn ? "✓ divides evenly — tap Equally" : "✓ divides evenly — tap Equally, untick You"));
  }

  const ul = el("ul", "entry-items");
  for (const it of en.items) {
    const li = document.createElement("li");
    li.append(
      el("span", "item-name", it.sub ? `${it.name} · ${it.sub}` : it.name),
      el("span", "item-amt", formatPaise(it.amountPaise))
    );
    ul.append(li);
  }
  const copyRow = el("div", "entry-copy-row");
  copyRow.append(
    makeCopyAction(
      "Title",
      entryTitleToText(en, data.settings.yourName, display?.startISO, display?.endISO),
      index
    ),
    makeCopyAction("Amount", entryAmountToText(en), index),
    makeCopyAction("Notes", entryItemsToText(en, data.settings.yourName), index)
  );
  card.append(ul, copyRow);
  return card;
}

function makeCopyAction(label, text, index) {
  const button = el("button", "entry-copy-action");
  button.type = "button";
  const defaultLabel = `Copy ${label.toLowerCase()} for entry ${index + 1}`;

  const restore = () => {
    button.replaceChildren(el("span", "entry-copy-label", label), copyIcon(false));
    button.setAttribute("aria-label", defaultLabel);
    button.title = defaultLabel;
    button.classList.remove("copied", "failed");
  };
  restore();

  button.addEventListener("click", async () => {
    const copied = await copyText(text);
    button.replaceChildren(el("span", "entry-copy-label", copied ? "Copied ✓" : "Try again"));
    button.setAttribute("aria-label", copied ? `${label} copied` : `${label} copy failed, try again`);
    button.title = copied ? `${label} copied` : `${label} copy failed, try again`;
    button.classList.toggle("copied", copied);
    button.classList.toggle("failed", !copied);
    setTimeout(restore, 1800);
  });
  return button;
}

function copyIcon(copied) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.classList.add("entry-copy-icon");

  if (copied) {
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", "M5 12.5l4.25 4.25L19 7");
    svg.append(path);
  } else {
    const back = document.createElementNS(ns, "rect");
    back.setAttribute("x", "8");
    back.setAttribute("y", "8");
    back.setAttribute("width", "11");
    back.setAttribute("height", "11");
    back.setAttribute("rx", "2");
    const front = document.createElementNS(ns, "path");
    front.setAttribute("d", "M16 8V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h1");
    svg.append(back, front);
  }
  return svg;
}

async function copyText(text) {
  if (!text) return false;
  if (window.isSecureContext && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Mobile browsers can deny the modern API even after a user tap; use the
      // selection-based fallback below before reporting failure.
    }
  }

  const area = el("textarea");
  area.value = text;
  area.readOnly = true;
  area.setAttribute("aria-hidden", "true");
  area.style.position = "fixed";
  area.style.left = "-9999px";
  area.style.top = "0";
  area.style.opacity = "0";
  document.body.append(area);
  area.focus();
  area.select();
  area.setSelectionRange(0, area.value.length);
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {}
  area.remove();
  return copied;
}

function renderBalances(display) {
  balancesEl.replaceChildren();
  balancesEl.hidden = !display;
  if (!display) return;
  const line = display.balances.length
    ? display.balances.map((b) => `${b.name} ${formatPaise(b.paise)}`).join(" · ")
    : "No one owes anything";
  const t = display.totals;
  balancesEl.append(
    el("h2", "section-title", "Balances"),
    el("div", "balances-line", line),
    el("div", "balances-totals",
      `Total ${formatPaise(t.paid)} · your share ${formatPaise(t.yourShare)} · owed to you ${formatPaise(t.owed)}`)
  );
}

function renderPersonal(display) {
  personalEl.replaceChildren();
  const items = display?.personal ?? [];
  personalEl.hidden = items.length === 0;
  if (items.length === 0) return;
  personalEl.append(el("h2", "section-title", "Not shared — kept out of entries"));
  for (const it of items) {
    const line = el("div", "personal-line");
    line.append(el("span", null, it.name), el("span", "item-amt", formatPaise(it.amountPaise)));
    personalEl.append(line);
  }
}

function cycleRow(cycle) {
  const row = el("button", "cycle-row");
  row.type = "button";
  const main = el("div", "cycle-row-main");
  main.append(
    el("div", "name", cycle.display.label),
    el("div", "sub",
      `finalized ${formatDay(cycle.finalizedAt)} · ${cycle.count} ${cycle.count === 1 ? "log" : "logs"} · ${cycle.display.entries.length} ${cycle.display.entries.length === 1 ? "entry" : "entries"}`)
  );
  row.append(main, el("span", "cycle-total", formatPaise(cycle.display.totals.paid)));
  row.addEventListener("click", () => showCycleView(cycle));
  return row;
}

// ---- finalize (two-tap; a mis-tap must never orphan logs)
finalizeBtn.addEventListener("click", () => {
  if (!finalizeArmed) {
    finalizeArmed = true;
    finalizeBtn.classList.add("armed");
    finalizeBtn.textContent = "Tap again to close this cycle";
    finalizeTimer = setTimeout(() => { disarmFinalize(); }, 4000);
    return;
  }
  doFinalize();
});

function disarmFinalize() {
  clearTimeout(finalizeTimer);
  finalizeArmed = false;
  finalizeBtn.classList.remove("armed");
  finalizeBtn.textContent = "Finalize cycle";
}

function doFinalize() {
  const open = openExpenses();
  if (open.length === 0) return;
  const display = toDisplay(computeOutput(open, data.settings.people), data.settings.people);
  const cycle = { id: uid(), finalizedAt: new Date().toISOString(), count: open.length, display };
  for (const e of open) e.cycleId = cycle.id;
  data.cycles.push(cycle);
  pruneCycles(data); // rolling cap: keep only the last MAX_CYCLES finalized cycles; the open cycle is immune
  save(data); // one atomic blob write: stamps + prune land together
  showCycleView(cycle);
}

// ---- people (onboarding + manage)
openPeopleBtn.addEventListener("click", () => showPeople(false));
closePeopleBtn.addEventListener("click", () => {
  commitYourName();
  if (peopleOnboarding && !data.settings.yourName) { showPeopleHint("Add your name."); return; }
  if (activePeople().length === 0) { showPeopleHint("Add at least one person."); return; }
  showCapture();
});

yourNameInput.addEventListener("input", updatePeopleAction);
yourNameInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    commitYourName();
    addPersonInput.focus();
  }
});
yourNameInput.addEventListener("blur", commitYourName);

function commitYourName() {
  const name = yourNameInput.value.trim();
  yourNameInput.value = name;
  if (data.settings.yourName !== name) {
    data.settings.yourName = name;
    save(data);
  }
  updatePeopleAction();
}

addPersonForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = addPersonInput.value.trim();
  if (!name) return;
  data.settings.people.push({ id: uid(), name, removed: false });
  save(data);
  addPersonInput.value = "";
  showPeopleHint(null);
  renderPeople();
  addPersonInput.focus();
});

function renderPeople() {
  peopleListEl.replaceChildren(...activePeople().map(personRow));
  updatePeopleAction();
}

function updatePeopleAction() {
  const hasPeople = activePeople().length > 0;
  const hasOwnName = yourNameInput.value.trim().length > 0;
  closePeopleBtn.disabled = !hasPeople || (peopleOnboarding && !hasOwnName);
}

function personRow(person) {
  const row = el("div", "person-row");

  const field = document.createElement("input");
  field.type = "text";
  field.value = person.name;
  field.setAttribute("aria-label", `Name for ${person.name}`);
  field.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); field.blur(); }
  });
  field.addEventListener("blur", () => {
    const name = field.value.trim();
    if (name && name !== person.name) { person.name = name; save(data); }
    else if (!name) { field.value = person.name; }
  });

  const remove = el("button", "person-remove", "×");
  remove.type = "button";
  remove.setAttribute("aria-label", `Remove ${person.name}`);
  remove.addEventListener("click", () => {
    if (activePeople().length <= 1) { showPeopleHint("Keep at least one person."); return; }
    person.removed = true;
    selectedKeys.delete(person.id);
    save(data);
    showPeopleHint(null);
    renderPeople();
  });

  row.append(field, remove);
  return row;
}

function showPeopleHint(message) {
  peopleHint.hidden = !message;
  peopleHint.textContent = message ?? "";
}

// ---- install strip (browser only, until dismissed)
// Already pinned to the home screen? Then the tip is noise: a launched PWA
// reports a non-browser display-mode (iOS Safari predates that, hence
// navigator.standalone).
function isInstalled() {
  const mode = (q) => window.matchMedia?.(`(display-mode: ${q})`).matches === true;
  return mode("standalone") || mode("fullscreen") || mode("minimal-ui") || navigator.standalone === true;
}

// Only the steps that apply to this device, so the strip stays one line.
const INSTALL_STEPS = {
  ios: "Safari → Share → Add to Home Screen",
  android: "Chrome → menu → Install app",
};
const INSTALL_GENERIC = "add Split to your home screen for one-tap access";

// "ios" | "android" | null (null -> generic wording, no per-platform steps)
function devicePlatform() {
  const hinted = navigator.userAgentData?.platform;
  if (hinted === "Android") return "android";
  if (hinted === "iOS") return "ios";

  const ua = navigator.userAgent ?? "";
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  // iPadOS 13+ reports itself as macOS; the touch points give it away
  if (navigator.maxTouchPoints > 1 && /Mac/i.test(navigator.platform ?? "")) return "ios";
  // last resort: navigator.standalone exists only on iOS WebKit (same signal isInstalled uses)
  if (navigator.standalone !== undefined) return "ios";
  return null;
}

// Shown on every screen until they install or dismiss — the person who set up in
// a browser and never installed is exactly who this is for.
function renderInstallHint() {
  const hidden = isInstalled() || data.settings.installHintDismissed === true;
  installHintEl.hidden = hidden;
  document.body.classList.toggle("has-install-strip", !hidden);
  if (hidden) return;
  installCopyEl.replaceChildren(
    el("strong", null, "Tip:"),
    ` ${INSTALL_STEPS[devicePlatform()] ?? INSTALL_GENERIC}`
  );
}

installDismissBtn.addEventListener("click", () => {
  data.settings.installHintDismissed = true;
  save(data);
  renderInstallHint();
});

// ---- misc
function formatDay(iso) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  const opts = { day: "numeric", month: "short" };
  if (d.getFullYear() !== now.getFullYear()) opts.year = "numeric";
  return d.toLocaleDateString("en-IN", opts);
}

// ---- boot
if (data.settings.people.length === 0) showIntro("first-run");
else showCapture();

// ---- PWA: offline shell + home-screen install
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js");
}
