# Split Tool

A personal, mobile-first web app for capturing shared expenses fast and compiling
them into a few [Splitwise](https://www.splitwise.com/)-ready entries. No login, no
accounts, no backend — everything is stored locally on the device. Currency is INR.

Built for the case where one person is always the payer and reconciles a group's
spending into Splitwise by hand (whose free tier caps entries at 4/day).

## What it does

- **One-liner capture** — type `snacks 160`; the number is the amount, the rest is
  the name, the date is auto-stamped.
- **People chips** — tap who was in on each expense. You're the payer by default but
  a participant only when your chip is on, so "I paid but wasn't in on it" is a first
  class case.
- **Even by default, exact when you want it** — equal splits cost zero extra taps; an
  opt-in panel handles exact per-person rupee amounts, locked until they balance.
- **Output cycle** — compile everything logged since the last close into 2–4
  Splitwise-ready entries (equal groups + one exact roll-up), each with its itemised
  breakdown and the balances, laid out for hand-transcription. A separate, confirm-
  gated *Finalize* closes the cycle; finalized cycles stay viewable.
- **Installable PWA** — works offline and pins to the home screen.

## Run locally

It's a static site — serve the folder with anything:

```sh
python3 -m http.server 4173
# then open http://127.0.0.1:4173
```

## Tests

Pure logic (parser, money, splits, output engine) is unit-tested. Open
`tests.html` in a browser to run the suite.

## Stack

Vanilla HTML/CSS/JS, no build step. Money is stored as integer paise throughout to
avoid floating-point drift. State lives in a single versioned `localStorage` blob.
