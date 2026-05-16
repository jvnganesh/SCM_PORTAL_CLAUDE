# SCM Portal

A single-page **Supply Chain Management** knowledge portal with a built-in AI assistant powered by Anthropic's Claude API. **No Node.js, no build tools.**

## Features

- Responsive single-page site (HTML + CSS + vanilla JS)
- Seven sections: Overview, SCM Flow, Processes, Tools, Glossary, KPIs, Contact
- SVG-based end-to-end SCM flow diagram with reverse logistics path
- Floating chat assistant powered by `claude-sonnet-4-20250514`
- Conversation history, typing indicator, graceful error handling
- Navy / white / orange palette, fade-in animations, mobile-friendly

## Setup

1. **Copy the env template**
   - Duplicate `.env.example` and rename the copy to `.env`.

2. **Add your Anthropic API key**
   - Open `.env` and replace `your-api-key-here` with your real key.
   - Get a key at [console.anthropic.com](https://console.anthropic.com/).
   ```
   CLAUDE_API_KEY=sk-ant-...
   ```

3. **Serve the site with Live Server**
   - In VS Code, right-click `index.html` → **Open with Live Server**.
   - **Don't** double-click `index.html` — browsers block `fetch('.env')` over `file://`.
     Any local HTTP server works (Live Server, `python -m http.server`, etc.).

## Project Structure

```
SCM-Portal/
├── index.html        Main page (hero, 7 sections, chat panel)
├── style.css         Stylesheet — navy / white / orange theme
├── script.js         Frontend logic + .env loader + direct Anthropic call
├── .env              Your local API key  (gitignored)
├── .env.example      Placeholder template (safe to commit)
├── profile-pic18.png Contact-section photo
├── .gitignore
└── README.md
```

## How It Works

On page load, `script.js` does `fetch('.env')`, parses the text, and pulls `CLAUDE_API_KEY` into memory. When you send a chat message, the browser POSTs the conversation history directly to `https://api.anthropic.com/v1/messages` with the key in the `x-api-key` header.

The system prompt scopes the assistant to supply chain topics only. A typing indicator runs until the reply lands; errors are rendered as a red error bubble and the failed user message is removed from history so you can retry.

## Important Security Note

> Because the API key sits in `.env` and is loaded into the browser, **anyone who can open the site can read the key** (it's visible in DevTools → Network → `.env` response).
>
> Fine for: local development, personal use, demos on your own machine.
>
> **Do not deploy this publicly with a real key.** For production, route the API call through a server-side proxy that holds the key.

`.env` is gitignored — only `.env.example` is safe to commit.

## Customization

- **System prompt** — edit `SYSTEM_PROMPT` near the top of `script.js`.
- **Model** — change `ANTHROPIC_MODEL` in `script.js`.
- **Colors** — tweak CSS variables at the top of `style.css`.

## Troubleshooting

| Symptom | Fix |
|---|---|
| "Could not load .env" | You opened the page with `file://`. Use Live Server or any local HTTP server. |
| "CLAUDE_API_KEY is missing" | `.env` still has the placeholder, or the key isn't on a `CLAUDE_API_KEY=` line. |
| 401 in the chat bubble | Your key in `.env` is invalid or revoked. |
| 429 | Rate limit — wait and retry. |
| Chat sends nothing | Open DevTools → Console for the actual error. |
