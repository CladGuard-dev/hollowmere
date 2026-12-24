# Turning on AI writing

The game works without any of this: Your Tale then uses plain pre-written pages. Do these steps after
the Your Tale release is live. The key is a password that spends money: type it only into Anthropic's
and Fly's own pages, never into the code (the repository is public), an email or a chat.

1. Go to <https://platform.claude.com> and create an account for CladGuard Ltd. This is separate from a
   claude.ai subscription.
2. In Billing, add a payment card or a small amount of credit.
3. Open <https://platform.claude.com/settings/workspaces>, choose **Create workspace**, and call it `Wyrdmere`.
4. Open <https://platform.claude.com/spending/spend-limits>. Under **Workspace limits**, pick `Wyrdmere`
   and set the monthly spend limit to **$25** (about £20).
5. In the API keys page, create a key **inside the Wyrdmere workspace** and copy it. It is shown once.
6. Open <https://fly.io/apps/hollowmere-server/secrets>, add a secret named `ANTHROPIC_API_KEY`, paste the
   key, and save. If it offers to deploy the secret, accept: the server restarts and players reconnect.
7. In the game, finish a quest or walk to a new town, then open Journal, Tale. A page written by AI says
   so underneath. Only one new page a day.

**To switch it off:** remove the `ANTHROPIC_API_KEY` secret on Fly. **If the key leaks:** delete it in the
Anthropic console first, then make a new one.
