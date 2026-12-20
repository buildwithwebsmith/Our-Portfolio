<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/f5cd9c80-e968-4416-8e27-f1d64f5fcd83

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Contact form

The Vite dev server proxies `/api/contact` to Express. Vercel runs the same handler from `api/contact.js`. All enquiries go to `buildwithwebsmith@gmail.com`, with the visitor's address in Reply-To.

For automatic email delivery, create a [Google app password](https://myaccount.google.com/apppasswords) for that account and save it in [Vercel's Production environment variables](https://vercel.com/web-smith-projects/our-portfolio/settings/environment-variables) as `GMAIL_APP_PASSWORD`. Redeploy after changing the variable. Keep it server-side and out of Git. For local development, use `.env.local`.

Without mail credentials, the form prepares a draft that visitors send from their own email app. `GET /api/contact` reports the current mode. A `form` response means credentials are present. Submit a test and check the inbox to verify delivery.

Run `node --test test/contact.test.js` to check validation and delivery handling without sending mail.
