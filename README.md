<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/9f386c66-8b84-4567-bf62-62703c1f34f5

## Environment Variables

Configure these values in Vercel Project Settings or in your local .env.local file:

- `APP_URL`
- `VECTOR_ENGINE_API_KEY`
- `VECTOR_ENGINE_BASE_URL`

## API Routing

All model requests are sent through `VECTOR_ENGINE_BASE_URL` using the gateway's Gemini native endpoint:

- `POST /v1beta/models/{model}:generateContent`

The server authenticates with:

- `Authorization: Bearer $VECTOR_ENGINE_API_KEY`

## Run Locally

1. Install dependencies:
   `npm install`
2. For frontend-only preview:
   `npm run dev`
3. For full local testing with backend functions, run the project through Vercel's local runtime so `/api/*` endpoints are available.
