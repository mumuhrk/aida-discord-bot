# Aida — Discord YouTube Music Bot

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-22-339933?logo=node.js&logoColor=white)
![discord.js](https://img.shields.io/badge/discord.js-14-5865F2?logo=discord&logoColor=white)

A lightweight Discord music bot that streams YouTube audio into a voice channel,
with a small REST API for remote control. Built with `discord.js` + `@discordjs/voice`,
using `yt-dlp` for extraction and `ffmpeg` for transcoding.

## Features

- Slash commands: `/play`, `/skip`, `/queue`, `/join`, `/stop`, `/help`
- Per-guild in-memory queue (up to 50 tracks)
- Express REST API: `/api/health`, `/api/play`, `/api/queue`, `/api/metrics`
- YouTube cookie rotation with automatic dead-cookie skipping
- Graceful shutdown (kills ffmpeg, destroys voice connections)

## Architecture

Single Node.js process running two things:

1. **Discord bot** — loads commands from `src/commands/`, dispatches interactions.
2. **Express API** — `/api/health` is open; `/api/play`, `/api/queue`, `/api/metrics`
   are gated by an `X-API-Key` header.

**Audio pipeline:**

```
YouTube URL → yt-dlp --dump-json → stream URL
            → ffmpeg -i <url> -acodec libopus -f opus pipe:1
            → createAudioResource (OggOpus)
            → AudioPlayer → VoiceConnection → Discord
```

## Requirements

- Node.js 22 (voice modules are unstable on newer majors)
- `ffmpeg` on PATH
- `yt-dlp` binary (set its path via `YT_DLP_PATH`)

## Setup

```bash
git clone <this-repo>
cd aida-discord-bot
npm install
cp .env.example .env      # then fill in your values
npm run deploy            # register slash commands (run once)
npm start
```

See [.env.example](.env.example) for every supported environment variable.

## Scripts

| Command | Description |
|---|---|
| `npm start` | Run the bot |
| `npm run dev` | Run with `--watch` (auto-reload) |
| `npm run deploy` | Register slash commands with Discord (run once) |

## YouTube cookies (optional)

To bypass YouTube bot-detection on some hosts, you can supply base64-encoded
`cookies.txt` files via `YT_CK_1` .. `YT_CK_10`:

1. Use a **throwaway** YouTube account — never a personal one.
2. Export `cookies.txt` (e.g. the "Get cookies.txt LOCALLY" browser extension).
3. Encode: `base64 -w 0 cookies.txt` and paste into `.env` as `YT_CK_1`.
4. Restart the bot.

> ⚠️ Cookies are account credentials. They are git-ignored by default —
> never commit `cookies.txt` or any `.env` file.

## Notes

- A residential IP avoids most YouTube bot-detection; datacenter IPs get flagged fast.
- `ffmpeg-static` and `play-dl` are listed in dependencies but not used at runtime
  (the system `ffmpeg` binary is spawned directly).

## Related repositories

Part of the **Aida** project:

- 🤖 **aida-discord-bot** — this repo (Discord bot + REST API)
- 🌐 [aida-website](https://github.com/mumuhrk/aida-website) — landing page, privacy & terms
- 🧩 [aida-extension](https://github.com/mumuhrk/aida-extension) — Chrome extension

## License

[MIT](LICENSE)
