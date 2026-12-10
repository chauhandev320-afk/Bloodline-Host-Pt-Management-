# BLOODLINE ESPORTS — Host & PT Management

A responsive React/Vite starter for Bloodline Esports' Host / PT staff workflow.

## Included in this preview

- Staff workspace dashboard and staff profile editor
- Staff-created lobby records with date, time, lobby ID and B2B category
- Lobby board to find/join available Host and PT positions
- Both-role staff can fill both positions when both are free
- Work submission form with match count, PP Clear count, hosted link and screenshot filename capture
- Admin preview for approving/rejecting work and releasing lobby positions
- Weekly earnings and payment-batch preview
- Fixed rate card
- Local browser persistence so you can test the UI without setting up a backend

## Confirmed rate card

| Category | Host | PT Maker | Full MGM | PP Clear |
|---|---:|---:|---:|---:|
| B2B 6 | ₹25 | ₹10 | ₹37 | ₹1 |
| B2B 4 | ₹17 | ₹8 | ₹26 | ₹1 |
| B2B 3 | ₹14 | ₹6 | ₹21 | ₹1 |

Both-role work uses Full MGM, not Host + PT. PP Clear is additional.

## Important: this is a frontend prototype, not production payroll software

- Demo mode has no real phone OTP, invite validation, staff accounts, multi-user sync or admin authorization.
- Demo data is stored in the current browser's local storage and is not shared between devices/users.
- Screenshot names are captured for the preview; files are not uploaded to private cloud storage.
- The "Mark paid" action records a demo payment only; it does not transfer money.
- Real lobby position locking must use a database transaction/unique constraints so two users cannot claim the same slot concurrently.
- Admin role must be granted server-side, never by a browser toggle.

## Rate-unit assumption to confirm

The prototype currently calculates the Host / PT / Full MGM base rate once per approved lobby submission, then adds ₹1 per entered PP Clear count. The supplied figures do not explicitly state whether base rates are per lobby, match, or another unit. Confirm this before enabling real salary calculations.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (usually http://localhost:5173).

Create a production build:

```bash
npm run build
```

## Push into the existing GitHub repository

1. Download and unzip this project.
2. Open your repository: https://github.com/chauhandev320-afk/Bloodline-Host-Pt-Management-
3. Choose **Add file → Upload files**.
4. Upload the contents of this folder (the files inside it, not the outer folder itself) to the repository root.
5. Commit the upload to `main`.

The connected GitHub integration returned HTTP 403 for direct file writes, so the starter must be uploaded through GitHub's website or your own Git client.

## Next production phase

1. Make the repository private before storing any operational information.
2. Create a Supabase project.
3. Add phone OTP with an SMS provider and invite-only server-side redemption.
4. Create Postgres tables and Row Level Security policies for profiles, invitations, lobbies, assignments, submissions, proofs, rates, weekly payouts and audit logs.
5. Implement atomic lobby slot claiming and admin-only release/approval/payment functions.
6. Add private screenshot storage with signed upload/download access.
7. Deploy on Vercel and test with separate Host, PT, Both and Admin accounts.
