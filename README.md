# KuroX WhatsApp Bot

A modular WhatsApp bot built with JavaScript ES modules and Baileys 7.3.0. It supports QR or pairing-code login, group moderation settings, and dynamically loaded commands and plugins.

> **Use responsibly:** Run this bot only with a WhatsApp account you control and in groups where you have permission. Baileys is an unofficial WhatsApp Web client; its use may be affected by WhatsApp changes or policies.

## Requirements

- Node.js 20 or newer
- A WhatsApp account and access to WhatsApp > Linked Devices

## Getting started

Clone the repository or download and extract the source ZIP, then open a terminal in the project folder. Copy `.env.example` to `.env` and install dependencies:

```sh
# macOS / Linux
cp .env.example .env

# Windows PowerShell
Copy-Item .env.example .env

npm install
npm start
```

By default, the bot prints a QR code in the terminal; scan it from WhatsApp > Linked Devices. For pairing-code login, set `AUTH_MODE=pairing` and `PAIRING_NUMBER` in `.env` (digits only, international format), then follow the printed instructions in Linked Devices.

The `.env` file and `session/` directory contain private configuration and WhatsApp login credentials. Never commit or share them. The GitHub source ZIP intentionally excludes `.env`, `session/`, and `node_modules/`; create a fresh `.env` from `.env.example` and authenticate on the machine where you run the bot.

## Configuration

See `.env.example` for all supported settings. The linked account can run commands by default; set `PROCESS_SELF_MESSAGES=false` to disable that. `OWNER_NUMBER` can authorize an additional owner (digits only, international format). API settings (`API_BASE_URL`, `API_KEY`, `API_TIMEOUT_MS`, and `API_MEDIA_TIMEOUT_MS`) configure the external API; AI questions are sent to that service. `BROADCAST_GROUPS` is an optional comma-separated allowlist of group JIDs, with broadcasts capped at 20 destinations. Prefix changes made using `.setprefix` are stored in `database/settings.json`.

Place custom `.jpg`, `.jpeg`, or `.png` images in `media/`: use `menu.jpg`, `alive.jpg`, `welcome.jpg`, or `goodbye.jpg` for each feature, then add numbered variants such as `menu-2.png` or `menu-3.jpg`. The bot randomly picks one matching image each time `.menu`, `.alive`, or a welcome/goodbye message is sent. If no matching image exists, the bot sends text only. Welcome/goodbye templates accept `{user}` and `{group}`. The `.owner` command sends the configured owner's contact card, using the linked WhatsApp number when `OWNER_NUMBER` is not set.

## Commands

The menu groups commands into General, AI, Fun, Anime, Reactions, Tools, Admin, and Owner sections. It reads command metadata dynamically, including plugins and aliases.

General: `.ping` (reports latency and sends a wave animation), `.alive`, `.menu` / `.help`, `.owner`, `.runtime`, `.info`, `.groupinfo`. The configured prefix and the common `.`, `!`, and `/` command prefixes are accepted.

Group admins: `.tagall`, `.hidetag`, `.kick @member`, `.add <number>`, `.promote @member`, `.demote @member`, `.delete`, `.antilink on|off|status|allow <domain>|remove <domain>|kickafter <0-10>`, `.welcome on|off|set <message>`, `.goodbye on|off|set <message>`, `.mute`, `.unmute`.

AI: `.ai <question>`, `.chat <question>`, `.ask <question>`.

Fun: `.joke`, `.meme`, `.roast`, `.insult`, `.compliment`, `.flirt`.

Anime images: `.waifu`, `.neko`, `.foxgirl` (or `.fox_girl`), `.kitsune`, `.holo`, `.wallpaper`, `.kemonomimi`.

Reactions: `.hug`, `.slap`, `.kiss`, `.pat`, `.cuddle`, `.poke`, `.dance`, `.cry`, `.bite`, `.blush`, `.bonk`, `.wave`, `.wink`, `.smile`, `.smug`, `.tickle`, `.highfive`, `.handhold`, `.yeet`, `.punch`, `.feed`, `.happy`, `.bored`, `.angry`, `.confused`, `.facepalm`, `.shrug`, `.sleep`, `.laugh`. Reaction GIFs are size-limited, optimized to MP4, and sent as looping WhatsApp animations.

Tools: `.ssweb <URL>`, `.download <video URL>` (download as MP4), `.tiktok <TikTok URL>` (or `.tt`), `.pinterest <Pinterest URL>` (or `.pin`; send a pin image or video), `.song <YouTube URL or song name and artist>` (download audio as 128kbps MP3), `.tts [language] <text>` (English by default), and `.qr <text or URL>`.

Owner: `.restart`, `.broadcast <message>`, `.setprefix <prefix>`. `.eval` is deliberately disabled; arbitrary code execution is not provided.

Group commands check sender and bot permissions before changing group state. Anti-link removes links (admins/owner are exempt); WhatsApp invitation links are always blocked when anti-link is enabled, even if a domain is allowlisted. Repeat-offender removal is off by default and can be enabled with `antilink kickafter`; the bot must be a group admin.

## Development and tests

```sh
npm run dev
npm test
```

For deployments, use a process manager (for example PM2 or systemd) to restart the process when needed. Do not upload `.env`, `session/`, or any generated authentication data to GitHub or public file-sharing services.
