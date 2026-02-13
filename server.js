const crypto = require("crypto");
const express = require("express");

const PORT = process.env.PORT || 3000;
const GITHUB_WEBHOOK_SECRET = process.env.GITHUB_WEBHOOK_SECRET;
const DISCOURSE_WEBHOOK_URL = process.env.DISCOURSE_WEBHOOK_URL;

if (!GITHUB_WEBHOOK_SECRET) {
  console.error("GITHUB_WEBHOOK_SECRET is required");
  process.exit(1);
}
if (!DISCOURSE_WEBHOOK_URL) {
  console.error("DISCOURSE_WEBHOOK_URL is required");
  process.exit(1);
}

// --- Signature verification ---

function verifySignature(rawBody, signatureHeader) {
  if (!signatureHeader) return false;
  const expected = Buffer.from(
    "sha256=" +
      crypto
        .createHmac("sha256", GITHUB_WEBHOOK_SECRET)
        .update(rawBody)
        .digest("hex"),
    "utf8"
  );
  const actual = Buffer.from(signatureHeader, "utf8");
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

// --- Message formatters (Slack mrkdwn) ---

function formatFork(payload) {
  const user = payload.sender.login;
  const repo = payload.repository.full_name;
  const forkee = payload.forkee;
  const forkName = forkee.full_name;
  const url = forkee.html_url;
  return `🍴 *${user}* forked *${repo}* → <${url}|${forkName}>`;
}

function formatIssue(payload) {
  const action = payload.action;
  if (!["opened", "closed", "reopened"].includes(action)) return null;
  const user = payload.sender.login;
  const repo = payload.repository.full_name;
  const issue = payload.issue;
  const number = issue.number;
  const title = issue.title;
  const url = issue.html_url;
  return `📋 *${user}* ${action} issue #${number}: *${title}* in *${repo}* → <${url}|link>`;
}

function formatPullRequest(payload) {
  const action = payload.action;
  if (!["opened", "closed", "reopened"].includes(action)) return null;
  const user = payload.sender.login;
  const repo = payload.repository.full_name;
  const pr = payload.pull_request;
  const number = pr.number;
  const title = pr.title;
  const url = pr.html_url;
  const verb = action === "closed" && pr.merged ? "merged" : action;
  return `🔀 *${user}* ${verb} PR #${number}: *${title}* in *${repo}* → <${url}|link>`;
}

function formatRelease(payload) {
  if (payload.action !== "published") return null;
  const user = payload.sender.login;
  const repo = payload.repository.full_name;
  const release = payload.release;
  const tag = release.tag_name;
  const url = release.html_url;
  return `🚀 *${tag}* of *${repo}* released by *${user}* → <${url}|link>`;
}

function formatStar(payload) {
  if (payload.action !== "started") return null;
  const user = payload.sender.login;
  const repo = payload.repository.full_name;
  return `⭐ *${user}* starred *${repo}*`;
}

const formatters = {
  fork: formatFork,
  issues: formatIssue,
  pull_request: formatPullRequest,
  release: formatRelease,
  watch: formatStar,
};

// --- Discourse posting ---

async function postToDiscourse(message) {
  if (message.length > 2000) {
    message = message.slice(0, 1997) + "...";
  }
  const body = "text=" + encodeURIComponent(message);
  const res = await fetch(DISCOURSE_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Discourse responded ${res.status}: ${text}`);
  }
}

// --- Express app ---

const app = express();

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.post("/webhook", async (req, res) => {
  const signature = req.headers["x-hub-signature-256"];
  if (!verifySignature(req.rawBody, signature)) {
    console.log("Rejected: invalid signature");
    return res.status(401).json({ error: "Invalid signature" });
  }

  const event = req.headers["x-github-event"];
  if (!event) {
    return res.status(400).json({ error: "Missing X-GitHub-Event header" });
  }

  console.log(`Received event: ${event}${req.body.action ? ` (${req.body.action})` : ""}`);

  if (event === "ping") {
    console.log("Ping received, webhook is configured correctly");
    return res.json({ message: "pong" });
  }

  const formatter = formatters[event];
  if (!formatter) {
    console.log(`Ignoring unhandled event: ${event}`);
    return res.json({ message: "ignored" });
  }

  const message = formatter(req.body);
  if (!message) {
    console.log(`Ignoring filtered action for event: ${event}`);
    return res.json({ message: "ignored" });
  }

  try {
    await postToDiscourse(message);
    console.log(`Posted to Discourse: ${message}`);
    return res.json({ message: "posted" });
  } catch (err) {
    console.error(`Failed to post to Discourse: ${err.message}`);
    return res.status(502).json({ error: "Failed to post to Discourse" });
  }
});

app.listen(PORT, () => {
  console.log(`Webhook relay listening on port ${PORT}`);
});
