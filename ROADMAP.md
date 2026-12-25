# ROADMAP: Galmee Clinic

## M-next: Tier 1 clinic screens (build these first)

- [x] Patient search + register screen (`cl_register_patient`)
- [x] Reception queue screen (`cl_visits` by status) + open visit
- [x] Price list of services (owner/manager edit, reception reads)
- [x] Visit screen: add services (`cl_add_service`), running total
- [x] Close & bill flow (`cl_close_visit_and_bill`) + cash/Telebirr
- [x] Receipt (58 mm) for visit
- [x] Lab request form (`cl_request_lab`)
- [x] Lab result entry screen (`cl_enter_lab_results`), lab role only
- [x] Status transitions wired (waiting→doctor→lab; done comes from billing)

## M-after: Tier 2 and 3

- [x] Daily income by service screen
- [x] Patient card (visits, labs, balance) screen, every opening logged
- [x] Attachments upload on the patient card (for doctors and lab staff: photo or PDF up to 5 MB, large photos made smaller on the phone, kind and name, open, remove from the card)
- [x] Appointment calendar on `bookings` + day-before SMS rows
- [x] Partial payment + statement
- [x] Telegram-to-doctor on lab completion (notifications row)
- [x] Clinical role assignment UI (owner)
- [x] Monthly report + CSV export
- [x] Who owes: patients with an unpaid balance, oldest debt first, linked to the card
- [x] Doctor's notes on the visit (complaint, findings, diagnosis, treatment), doctors only, shown on the patient card
- [x] Referral letter print (to a hospital in Hawassa or Addis) with the visit summary

## M-polish: everyday details

- [x] Appointment and credit pay-back days picked in the Ethiopian calendar (day, month, year) instead of a Gregorian date box; a past appointment day is flagged before booking; the pay-back day can be added or removed
- [x] Share a patient's bill statement from the phone's share menu (Telegram, WhatsApp, SMS, or copy): balance and the last 5 entries, money only

## M0: Foundation (shared pattern for all Galmee products)

- [x] Next.js App Router + TS + Tailwind + shadcn/ui scaffold; `npm run build` passes
- [x] PWA manifest, icons, offline shell; installs from Android Chrome
- [x] Supabase client (`@supabase/ssr`) with `.env.example` values; middleware session refresh
- [x] Auth: sign up, log in, log out; after first signup call `create_tenant` (vertical `clinic`)
- [x] next-intl with `am`, `om`, `en`; language switcher; Ethiopic-friendly font (Noto Sans Ethiopic)
- [x] Ethiopian calendar date display helper + tests
- [x] App shell: bottom navigation on mobile, sidebar on desktop, tenant name and logo
- [x] Staff management (owner only): invite staff, set role
- [x] Generated Supabase TypeScript types committed

## M1: Core screens

- [x] Customers: list, search by name/phone, detail with balance
- [x] Payments and credit: record payment, credit statement
- [x] Reports: today / this week / this Ethiopian month; export CSV
- [x] Offline queue for the main money action with sync status indicator: close and bill is kept on the phone without internet (same close reference, replayed on reconnect), header chip and waiting list

## M2: Galmee Clinic features

- [x] Reception queue: today's patients with status (waiting, with doctor, lab, done)
- [x] Patient card: history, visits, lab results, attachments
- [x] Appointment calendar (core `bookings`, resource = doctor)
- [x] Lab request and result entry
- [x] Daily income by service
- [x] Migration: cl_patients
- [x] Migration: cl_visits
- [x] Migration: cl_services
- [x] Migration: cl_visit_services
- [x] Migration: cl_lab_orders
- [x] Migration: cl_lab_results
- [x] Migration: cl_attachments
- [x] `cl_open_visit`, `cl_add_service`, `cl_close_visit_and_bill` RPCs; billing via core `payments`/`credit_ledger`
- [x] Card number auto-generated per tenant
- [x] Clinical notes visible to doctor role only; reception sees name/phone/queue; log every patient-card view

## M3: Notifications

- [x] SMS appointment reminder the day before (queued; sent once the SMS sender runs)
- [x] Telegram to doctor when a lab result is ready (queued; sent once the bot sender runs)
- [x] Edge Function reads the `notifications` queue and sends the Telegram messages, every minute
- [ ] The same queue sends SMS (needs the key of the SMS service)

## M4: Demo ready

- [x] Demo tenant "Galmee Clinic Demo" with data: 30 fictional patients, 10 services (consultation, CBC, malaria test, etc.), a week of visits
- [x] Demo login documented in the decision log for Alpha (password set by Alpha, never committed)
- [x] 5-minute demo path works on a phone in airplane mode for the main action ([docs/DEMO.md](docs/DEMO.md)): the visit and queue open from the saved copy, close and bill waits on the phone, stays marked after a reload and on the queue row, and is recorded once when the internet is back
- [ ] Amharic and Afaan Oromo text reviewed list in the decision log for Alpha (native speaker)

## M5: Client ready

- [x] Receipt printing (58/80 mm thermal)
- [x] Telegram receipt: the paid bill as a text, sent from the reception phone by SMS or through Telegram (the card number, what was paid and what is left; no tests or diagnoses)
- [x] Data import from Excel/CSV: patients from a CSV saved from Excel (English, Amharic or Afaan Oromo column names), every row checked first with the reason a row is left out, each patient gets a new card number and the old-to-new card list can be downloaded to relabel folders (owner and manager)
- [x] Export all tenant data to Excel
- [x] Error monitoring hook (Sentry, DSN via env): server errors and screens that crash in the browser, route pattern only and long numbers removed, nothing sent while the DSN is unset
- [x] README: setup, env vars, deploy steps

## M-desk: The front desk every day

- [x] Call the next patient from the queue: the number and name with the doctor now, one button for the next waiting number, "did not come" moves a patient to the end with a new number, and patients who were passed over stay in sight; two phones cannot call past each other, and the queue reloads by itself
- [x] Queue number by SMS from the visit (the phone can be a relative's; clinic name and numbers only, once per visit); the SMS leaves once the clinic's SMS sender is switched on
- [x] Correct a patient's name, phone, sex, age or address, with what was typed kept when something is refused
- [x] Change a service's name or price; bills already made keep their old price
- [x] Registering warns when the phone or the name is already on a card, so one person does not end up with two cards; a relative on the same phone can still be registered
- [x] Printed prescription from the visit notes: one medicine per line, weight and registration number if wanted, the diagnosis only when the doctor chooses, a line for the pharmacy to sign
- [x] Printed lab report for the patient: every finished test of the visit on one sheet, and a warning when one is still waiting
- [x] Patients seen in a month (owner and managers): visits, different patients, new cards, and visits by age group and sex, with a CSV for the health office
- [x] Reports, statements and the import's duplicate check read every row, however busy the clinic is

## Q: Quality and security baseline (do these inside M0 and M1, not after)

- [x] `docs/DESIGN.md` written per the frontend guidelines (palette, type with Ethiopic support, layout wireframes, reviewed against generic defaults)
- [x] Tailwind theme tokens and `next/font` fonts from DESIGN.md
- [x] `server-only` Data Access Layer in `src/server/dal/`; every Server Action validates with zod and re-checks auth + role
- [x] Security headers and CSP with nonce (the security guidelines section 5)
- [x] Cross-tenant RLS test extended to this product's tables and passing
- [x] Playwright screenshot script for 360 px and 1280 px
- [x] `npm audit` clean, Dependabot active
- [x] Self-audit (the security guidelines section 9) recorded in the dev log
- [x] Log out on a shared phone leaves no saved patient pages behind (and waits while closed bills are still queued)
- [x] Owner and managers see who opened patient cards in the last 7 days, per staff member (openings, different patients, the last five opened), from the card-opening log
- [x] Public "Your data and Galmee" page (`/trust`, am/om/en): whose data it is, who sees it (visit notes kept from reception and the lab, card openings recorded), payments that cannot be edited, billing without network, leaving with your data, how to report a problem; each sentence is shown only when the feature behind it has shipped here (claims checklist checked by tests). `/.well-known/security.txt`; link on the login and sign-up pages
- [x] Screen theme: Light, Dark or follow the phone (at the end of home on a phone, in the side bar on wide screens); kept per browser and painted by the server, so there is no flash; dark colours pass WCAG AA (contrast test, and axe in both themes in the screenshots script)
- [x] The phone's address bar follows the chosen screen theme (the header colour in light and in dark, both with media queries when following the phone)

## M-paper: papers and the office

- [x] Subscription page for owner and manager: plan, state, price and the payments sent, and a note under the header when a payment is due. Payment steps show once `GALMEE_PAY_TO` is set
- [x] Medical certificate from a visit: days of rest, was seen here, or fit again; addressed to an employer or school; the diagnosis only when the doctor ticks it
- [x] All of a patient's visits can be opened from the card, not only the newest 30
- [x] Cash of the day for closing the drawer: by method and by person, old balances paid back included, with signature lines on paper; staff see only what they took in themselves

## M-care: safer and quicker with the patient

- [x] Pay back a debt without network: the payment waits on the phone, the card shows what waits and takes it off what is left to pay
- [x] An unpaid clinic is read-only: closing a visit and taking a payment say why, and bills that waited offline are kept and sent once it is paid
- [x] Book the next visit from the visit itself: come back in 3, 7, 14 or 30 days with the same doctor
- [x] A record that does not exist shows a clear page inside the app, with the navigation still there
- [x] Allergies and long-term illness on the card, shown in red on every visit and prescription; when they cannot be read the page says so instead of looking like "no allergies"
- [x] Vital signs at each visit (temperature, blood pressure, pulse, breaths, oxygen, weight, height) with the last values beside them; the weight goes on the prescription
- [x] Measurements over time on the card: one small drawing per vital sign and per lab value taken more than once, with the newest value, the change, the lowest and the highest
- [x] Patients who did not come to their appointment and have not been back: a list to call, with a new appointment in one tap
- [x] The change to give back is worked out when a visit is paid in cash
- [x] Income by doctor for a month (owner and managers), by kind of service, with a percentage share worked out on the spot for clinics that pay doctors that way
- [x] Visits still open from earlier days are listed under the queue, so no bill is forgotten
- [x] Correct the bill of a closed visit (owner and managers): it opens again with its services, and the corrected bill counts on the day of the first one; the first bill is kept with the reason
- [x] Take back a payment on an old balance written down by mistake, with a reason

## M-offline: a phone that opens anywhere, and a phone that is shared

- [x] Every screen a person opened by tapping also opens without a network, with its scripts, and so do the visits in the queue (a patient card is never fetched twice: every opening is written down), even if nobody opened them; until now only a screen loaded whole was kept, so a tapped one could answer "no internet" during a power cut
- [x] Log out removes the kept screens from the phone, also those of anyone who was logged in there before, and waits until everything recorded without a network is sent, so it never goes out under the next person's name
- [x] A broken connection never throws away the doctor's notes or any other form: what was typed stays, and the screen says whether it was sent
- [x] Lines a doctor writes often (own diagnoses and treatments) are one tap away under the notes; leaving with unsaved notes asks first
- [x] The doctor of a visit: the one who writes the first notes, or chosen by reception; so walk-in visits count for a doctor too (with one doctor in the clinic it is filled in already)

## M-reach: a word to the patient from the clinic's own phone

- [x] Appointments of today and tomorrow, patients who did not come, and balances still to pay: the messages are written and open in the SMS app one tap at a time; the list remembers who was written to. A text carries the clinic, card number, day, time or sum, never a name or anything about health
- [x] A paid bill as text for the patient: the sum and the day, not what it was for
- [x] Diagnoses of the month for the health office: each diagnosis counted once per visit by sex and age group from the doctors' notes, on the screen, on paper and as an Excel file (doctors only, like the notes)
- [x] Waiting room screen for a tablet or television: the number that was called and the next ones, words in three languages, numbers only and never a name; it rings on a new number, stays awake and says when the internet is gone
- [x] Finished lab tests by day, to print the results again for a patient who comes back
- [x] Lab tests of the month: how many of each, still waiting, not normal, and the results in words counted (malaria seen or not seen), on paper and as an Excel file
- [x] The month for the accountant as an Excel file: billed, left on credit and money taken in by day and by payment method, old balances paid back apart, the services, and every payment with its transaction number

## M-drawer: money that leaves the drawer without a sale

- [x] Expenses, what the owner took, what went to the bank and change put in are written down when they happen; a wrong one is struck out with a reason; expenses of the month by kind for owner and manager
- [x] The cash of the day takes them off in one figure and says how it was worked out, per person too, also on the printed closing sheet; everybody who only sees their own money sees their own moves
- [x] In the Excel export

## M-return: patients who should come back, and prices to hand out

- [x] Long-term patients (doctors only): who has a long-term illness on the card, was not here for one, two, three or six months and has no appointment, longest away first; call, book or send a text that says nothing of the illness
- [x] The prices for the wall of the waiting room on A4, in Amharic, Afaan Oromo or English
- [x] Proforma for a factory, a school or an insurance that sends its people, with the clinic's own prices, on A4 or as a text
- [x] The full export also has the bills as they were before they were corrected, with the reason
- [x] Nothing but the paper is printed from a phone either: the bar at the bottom stays off
- [x] A doctor's notes never replace newer ones: when they were changed on another phone meanwhile, or could not be read, the screen says so and keeps what was typed
- [x] Diagnoses of the month: names that are probably one diagnosis in two spellings are pointed out
