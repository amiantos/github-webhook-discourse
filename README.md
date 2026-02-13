# GitHub Webhook Relay to Discourse Chat

A lightweight relay server that receives GitHub webhook events and posts formatted notifications to a Discourse chat channel via the Slack-compatible webhook endpoint.

## Supported Events

- **Stars** — when someone stars a repo
- **Forks** — when someone forks a repo
- **Issues** — opened, closed, reopened
- **Pull Requests** — opened, closed, merged, reopened
- **Releases** — published

All other events are silently ignored.

## Setup

1. Copy `.env.example` to `.env` and fill in your values:

```
cp .env.example .env
```

- `GITHUB_WEBHOOK_SECRET` — a random secret string (shared with GitHub)
- `DISCOURSE_WEBHOOK_URL` — your Discourse chat channel's `/hooks/<key>/slack` endpoint
- `PORT` — server port (default 3000)

2. Start the server:

```
docker-compose up -d --build
```

3. Expose the server externally (e.g. via cloudflared) and configure your GitHub repo webhooks to point to `https://your-domain/webhook` with content type `application/json`.

## Adding Webhooks

Add a webhook to a single repo:

```
./add-webhook.sh owner/repo
```

Add webhooks to all your public, non-fork repos:

```
./add-webhook-all.sh
```

Both scripts read the secret from your `.env` file.

## Health Check

```
curl http://localhost:3000/health
```
