# Free worker (GitHub Actions)
1. Push this project to GitHub (the .github/workflows/worker.yml file must be included).
2. GitHub repo -> Settings -> Secrets and variables -> Actions -> New repository secret. Add (same values as Vercel):
   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ENCRYPTION_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
3. Actions tab -> "worker" -> Run workflow (to start it now). After that it runs by itself every ~10 minutes.
Note: GitHub may delay scheduled runs by a few minutes. Free minutes: unlimited on public repos, 2000/month on private.
