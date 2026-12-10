# Deploy preview on Vercel

1. Push the project to the GitHub repository.
2. Sign in to Vercel and choose **Add New → Project**.
3. Import `Bloodline-Host-Pt-Management-` from GitHub.
4. Framework preset: Vite. Build command: `npm run build`. Output directory: `dist`.
5. Deploy. The current build is a browser-local demo; it is not connected to live authentication or a shared database.
6. Connect Supabase only after the backend schema, RLS, invitations and storage policies have been reviewed and tested.
