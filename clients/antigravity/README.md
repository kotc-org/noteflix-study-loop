# Noteflix Study Loop for Antigravity

Noteflix Study Loop turns study material you supply as text into source-faithful study guides, flashcards, quiz-first review, and study plans. With your explicit approval, it saves the result as a private Noteflix note.

## Package contents

| File | Purpose |
|---|---|
| `plugin.json` | Plugin identity, logo, suggested prompts, author, and homepage |
| `mcp_config.json` | Noteflix MCP server at `https://chatgpt.noteflix.com/mcp` |
| `skills/noteflix-study-loop/SKILL.md` | The complete Study Loop workflow |
| `assets/noteflix-icon.png` | Plugin logo |

## Install

1. Clone the repository:

   ```bash
   git clone https://github.com/kotc-org/noteflix-study-loop.git
   ```

2. Add `clients/antigravity` as a plugin in Antigravity.
3. Open the MCP servers panel, confirm the `noteflix` server from `mcp_config.json`, and complete the OAuth sign-in.

## Try it

- "Turn my lecture notes below into a source-faithful study guide and flag anything that conflicts."
- "Quiz me one question at a time on the chapter excerpt below and focus on whatever I miss."
- "My exam is Friday and I have 45 minutes each night. Build a review plan for these three topics."
- "Save the study guide you just drafted to Noteflix."

## Private save flow

1. You ask to save an artifact to Noteflix.
2. The agent shows the destination, private visibility, exact title, exact Markdown content, and any summary or key points.
3. The agent asks "Save this as a private Noteflix note?" and waits for your yes.
4. After you confirm, the agent calls `create_private_note` once with an idempotency request ID.
5. Noteflix returns the private in-app note link.

The Noteflix server exposes only `create_private_note`. It cannot list, read, search, update, publish, share, or delete existing notes. The connection uses OAuth with the `notes:create` scope, and you never paste a Noteflix password or API key into the agent.

## Privacy and support

- Privacy policy: https://chatgpt.noteflix.com/privacy
- Support: https://chatgpt.noteflix.com/support
