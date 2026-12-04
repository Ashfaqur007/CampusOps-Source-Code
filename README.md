# CampusOps

CampusOps combines a campus maintenance tracker and **LabLedger**, a checkout system for shared lab equipment. A student can report a broken projector or reserve an Arduino kit. Staff can manage repairs, assignments, pickups, returns, and equipment condition from the same workspace.

![CampusOps dashboard with maintenance totals and lab equipment availability](docs/overview.png)

## What you can do

- **Maintenance** — Submit a report with a location and priority, assign it to staff, leave updates, start work, and resolve or reopen the report. The report history records who made each change.
- **LabLedger** — Browse inventory, reserve an item for 1, 3, or 7 days, generate a QR label, and scan that label at pickup and return. Damaged returns move the asset to maintenance until staff return it to service.
- **Role-based access** — Students see their own reports and loans. Staff manage all records in their workspace. Each demo gets its own data.

## Run locally

Install **Node.js 22.16 or newer**, then open a terminal in the project folder.

```sh
npm start
```

Open **http://localhost:3000**. The local app uses Node’s built-in HTTP server and SQLite, so the demo needs no package installation or API keys. Data persists in `.data/campus.sqlite` by default. Set `PORT` if you need another port.

## Try both workflows

1. **Report a repair.** Switch **Demo role** to Ashfaqur, select **Report an issue**, and submit one. Switch to Maya, open it in **Maintenance**, and start or resolve it.
2. **Try the last-kit reservation.** As Ashfaqur, reserve the **Arduino Starter Kit**. Switch to Nadia and check the catalog. The kit shows **Reserved**. The database also enforces the rule if both students submit reservations at the same moment.
3. **Check out and return the kit.** Switch to Maya, open **Scan asset**, and enter **KIT-101**. You can also scan the QR label or upload a photo of it. Check out the item, then record a good or damaged return.

![Maintenance report list with search, filters, and repair status](docs/maintenance.png)

![LabLedger equipment catalog with availability badges and asset codes](docs/labledger.png)

## Add real accounts

The role switcher is for the demo workspace. To run a local workspace with password sign-in, provision one account per person. In Bash:

```sh
read -rs CAMPUS_ACCOUNT_PASSWORD
export CAMPUS_ACCOUNT_PASSWORD
npm run account -- staff "Lab Coordinator" coordinator@example.edu
unset CAMPUS_ACCOUNT_PASSWORD
ENABLE_DEMO=0 npm start
```

Repeat the account command with role `student` and a distinct email for each student. The account command and server use the same `CAMPUS_DATABASE` if you set a custom database path.

## How it works

The frontend uses HTML, CSS, and vanilla JavaScript. The API runs on Node.js locally and uses parameterized SQLite queries. The database enforces one active loan per equipment item with a partial unique index. Conditional state updates handle concurrent actions, and database triggers record issue activity and quarantine damaged returns.

```text
public/           Interface, QR tools, fonts, and imagery
server/           API, sessions, and local SQLite adapter
drizzle/          Database schema and state-change triggers
tests/            Workflow and access-control tests
scripts/          Account provisioning and optional Sites build
```

## Tests

```sh
npm test
```

The suite checks competing reservations, role and workspace isolation, work-order history, checkout and returns, damaged equipment, input validation, and persistent sign-in.

## License and credits

The original application code is available under the [MIT License](LICENSE).

- Campus photograph from [Unsplash](https://images.unsplash.com/photo-1562774053-701939374585), under the [Unsplash License](https://unsplash.com/license).
- DM Sans and Space Grotesk are distributed under the SIL Open Font License. Their license texts are in `public/assets/`.
- The QR label generator and QR reader are [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) and [jsQR](https://github.com/cozmo/jsQR). Their license texts are in `public/vendor/`.
