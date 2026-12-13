# Five-minute demo

A walk through the clinic's day on one Android phone, ending with the bill taken in airplane mode. Use the demo clinic (fictional patients only); never show a real clinic's records.

## Before the meeting (online, 2 minutes)

1. Open the site in Chrome on the phone, sign in with the demo login and choose *Install app*, so it opens like an app from the home screen.
2. Open **Today's queue**, then one open visit (tap a patient with status *With doctor*). The phone keeps a copy of every screen it has opened, so these two will open without internet later.
3. Pick the language the clinic speaks (አማ / Oro / EN, top right).

## The demo (5 minutes)

| Minute | Screen | What to show |
| --- | --- | --- |
| 0–1 | Patients | Search by name, phone or card number: the patient's card opens with every visit, lab result and balance. "Three seconds instead of the folder room." |
| 1–2 | Today's queue | Who is waiting, with the doctor, at the lab, done. Open a visit and move it from *Waiting* to *With doctor*. |
| 2–3 | Visit | Add a service from the price list (consultation, CBC, malaria test); the total updates. A doctor also writes notes here, which only doctors can read. |
| 3–4 | Visit, airplane mode | Turn on airplane mode. Tap **Close and bill**, take the cash. The phone says the bill is saved on it; the cloud chip at the top counts 1. Reload the screen: the visit still shows the bill as waiting and cannot be billed a second time. Back on the queue, the row is marked *Bill waiting*. |
| 4–5 | Visit, back online | Turn airplane mode off. Within seconds the bill is recorded once, the chip goes back to zero, and the visit shows its receipt (58 mm print). End on the day's income by service. |

## If something goes wrong

- *The visit does not open in airplane mode*: it was not opened online first on this phone. Turn the internet back on, open it once, and try again.
- *The chip shows a red count after reconnecting*: the server refused that bill (for example the visit had already been billed from another phone). Tap the chip to read why; the owner or a manager can then discard it from the list.
- Sign out before handing the phone to someone else: sign-out waits until no bill is left on the phone, then deletes the saved patient screens.
