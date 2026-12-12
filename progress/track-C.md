# Progress: Track C (UI kit and core app screens)

Status values: `todo`, `doing`, `done`, `blocked`. Only Track C edits this file.
Set a row to `doing` when you start it and `done` when `npm run task -- done <ID>` succeeded. Write a handoff note at the end of every task.

| ID | Task | Depends on | Status | Notes |
|---|---|---|---|---|
| C0 | Phone setup, paper sketches | - | todo | |
| C1 | UI kit + kit preview screen | P0 | todo | |
| C2 | Security (PIN, biometric), Setup screen, Lock screen | C1 | todo | |
| C3 | Home screen | C1 | todo | |
| C4 | Customers: list, detail, form, archive | C1 | todo | |
| C5 | New sale (the star screen) | C1, C4 | todo | |
| C6 | Receive payment | C1 | todo | |
| C8 | Balance adjustment | C1 | todo | |
| C7 | Entry detail, void, correct | C5, C6 | todo | |
| C9 | Products: list, detail, form, stock adjust | C1 | todo | |
| C10 | More menu + polish pass | all C | todo | |

## C0 sketches
(photo file names or a short description per screen)

## C5 sale timing (target under 10 s, from Home, regular customer, 2 frequent items)
| Try | Seconds | Phone | Notes |
|---|---|---|---|
| 1 | | | |
| 2 | | | |
| 3 | | | |

## C10 polish checklist
- [ ] Every list has an empty state
- [ ] Every write shows loading, then a toast
- [ ] Kannada on: no overflow or cut-off button on Home, New sale, Customer detail
- [ ] All icons have `accessibilityLabel`
- [ ] Keyboard never hides the Save button
- [ ] Back works from every screen
- [ ] Sale timed under 10 s

## Questions
(none yet)

## Handoff notes
(newest first)
