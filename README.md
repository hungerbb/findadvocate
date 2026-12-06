# Advocate Finder (Vercel version)

Customers search with no login and chat with advocates on WhatsApp.
Advocates log in with mobile number + password. The owner approves them at /admin.
Data is stored in a hosted Redis (Upstash). No npm packages needed.

NOTE: Vercel's free Hobby plan is for personal, non-commercial use only.
Fine for testing and a pilot. Move to a paid plan or another host before running this as a business.

## Deploy
1. Put this folder on GitHub (create a repository, upload all files: api, public, package.json, vercel.json).
2. In Vercel: Add New > Project > import that repository. No build settings needed. Deploy.
3. Create the database: in your Vercel project open Storage (or Marketplace) and add Upstash Redis. Connect it to the project.
   It adds the database address and token as environment variables.
   Accepted names: UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN, or KV_REST_API_URL + KV_REST_API_TOKEN.
   If your setup uses other names, create the first pair by hand from the Upstash dashboard (REST URL and REST token).
4. Add two more environment variables (Project > Settings > Environment Variables):
   - ADMIN_PASSWORD  at least 10 characters. Your admin login.
   - SECRET          at least 16 random characters. Keep it fixed.
5. Redeploy (Deployments > Redeploy) so the variables take effect.
6. Open your-link/admin, log in, register a test advocate on the main page, approve it, then test search and WhatsApp.

## Notes
- The advocate list is cached for about 30 seconds, so a newly approved advocate can take up to 30 seconds to show.
- "Server is not configured yet" means a variable is missing or you have not redeployed.
- Lost passwords: no SMS OTP yet. Use "Set new password" in /admin.
- Check each Bar Council enrolment number yourself before approving.
- Check Upstash's free limits in its dashboard so you know when you would need to pay.
