import { parseLine } from "./parser.js";

// Dependency-free so it runs under node (`node js/parser.test.js`) and in the
// browser (open /tests.html) — this machine has no node install.
const ok = (line, name, amountPaise) => {
  const got = parseLine(line);
  if (!(got.ok === true && got.name === name && got.amountPaise === amountPaise)) {
    throw new Error(
      `"${line}": got ${JSON.stringify(got)}, want ${JSON.stringify({ ok: true, name, amountPaise })}`
    );
  }
};
const fail = (line) => {
  const got = parseLine(line);
  if (got.ok !== false) {
    throw new Error(`should reject "${line}", got ${JSON.stringify(got)}`);
  }
};

ok("snacks 160", "snacks", 16000);
ok("160 snacks", "snacks", 16000);
ok("vada pav + ice cream 240", "vada pav + ice cream", 24000);
ok("7 eleven 100", "7 eleven", 10000);
ok("chai 12.5", "chai", 1250);
ok("tea 12.50", "tea", 1250);
ok("auto ₹58", "auto", 5800);
ok("auto rs 58", "auto", 5800);
ok("snacks rs.160", "snacks", 16000);
ok("  spaced   out   99 ", "spaced out", 9900);
ok("auto 58 77", "auto 58", 7700); // two numbers: last one wins
ok("x 12.345", "x", 1235); // third decimal rounds
ok("x 12.344", "x", 1234);

fail("snacks"); // no amount
fail("160"); // no name
fail("snacks 0"); // zero amount
fail(""); // empty line
fail("snacks 1,600"); // commas unsupported by design
fail("rs 160"); // currency word + number, still no name

console.log("parser: all tests passed");
