# Stay on version 1 of the Cloudflare Vite plugin

Version 2 no longer reads `wrangler.jsonc` and can only deploy with the `cf` tool. This project deploys with Wrangler, so it stays on the version 1 line. Moving to version 2 means running `cf migrate` and replacing the database and deploy scripts.
