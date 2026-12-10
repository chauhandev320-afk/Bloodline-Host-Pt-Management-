# Supabase setup notes

`schema.sql` is an initial schema/security draft, not a one-click production guarantee. Apply it to a fresh test Supabase project first and review it before inviting real staff.

## Required dashboard setup

1. Create a Supabase project.
2. Enable Phone provider under Authentication and configure an SMS provider.
3. Ensure phone numbers in `staff_invitations` use E.164 format (for example `+9198XXXXXXXX`).
4. Run `schema.sql` in the SQL editor.
5. Sign in the first owner/admin through your test process, then promote that exact auth user from the SQL editor using the bootstrap statement at the bottom of `schema.sql`.
6. Create the private Storage bucket for work proofs. Do not make proof images public; use signed URLs and ownership-aware Storage policies.
7. Add an admin-only invitation creation screen / edge function. Staff must never be able to invite themselves.
8. Configure Vercel environment variables only with the Supabase project URL and anon/publishable key. Never expose a service-role key in Vite/browser code.

## Important follow-up work before production

- Add and test a secure invite-management function and phone normalization.
- Review auth trigger behavior for phone OTP sign-up in the project's exact Supabase Auth configuration.
- Add Storage object policies and signed upload/download flow.
- Add weekly payment batch RPCs that include only approved, not-yet-paid submissions; do not claim a payment was transferred until the admin confirms it externally.
- Add rate-change audit/versioning and decide how historical rate changes are handled.
- Confirm the monetary unit: current draft treats Host/PT/Full MGM base rates as one charge per lobby submission, and PP Clear as ₹1 per reported clear. The supplied rate card did not explicitly state whether the base amount is per lobby or per match.
- Test concurrency: two staff claiming the same position, two users creating the same lobby identity, invite reuse/expiry, account suspension, and duplicate submission attempts.
