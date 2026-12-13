require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { queueTrack } = require('./player');
const { snapshotQueues } = require('./queue');
const ytdlExec = require('./ytdl');

const API_KEY = process.env.API_KEY || null;
const YT_URL_RE = /^https?:\/\/(www\.|m\.|music\.)?(youtube\.com\/(watch|shorts\/|live\/)|youtu\.be\/)/i;
const DISCORD_ID_RE = /^\d{17,20}$/;

function requireApiKey(req, res, next) {
    if (!API_KEY) return next();
    if (req.get('x-api-key') !== API_KEY) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    next();
}

function rateLimit({ windowMs, max }) {
    const hits = new Map();
    setInterval(() => {
        const cutoff = Date.now() - windowMs;
        for (const [k, v] of hits) if (v.start < cutoff) hits.delete(k);
    }, windowMs).unref();

    return (req, res, next) => {
        const ip = req.ip || req.socket.remoteAddress || 'unknown';
        const now = Date.now();
        const rec = hits.get(ip);
        if (!rec || rec.start < now - windowMs) {
            hits.set(ip, { start: now, count: 1 });
            return next();
        }
        rec.count++;
        if (rec.count > max) {
            return res.status(429).json({ error: 'Too many requests' });
        }
        next();
    };
}

function findUserVoiceChannel(client, userId) {
    for (const guild of client.guilds.cache.values()) {
        const voiceState = guild.voiceStates.cache.get(userId);
        if (voiceState?.channel) return voiceState.channel;
    }
    return null;
}

function startApi(client) {
    const app = express();
    const startedAt = Date.now();
    app.set('trust proxy', 1);
    app.use(cors());
    app.use(express.json({ limit: '4kb' }));

    app.get('/api/health', (_req, res) => {
        res.json({
            status: 'ok',
            guilds: client.guilds.cache.size,
            uptime: Math.floor((Date.now() - startedAt) / 1000),
        });
    });

    app.get('/api/metrics', requireApiKey, (_req, res) => {
        const snap = snapshotQueues();
        const mem = process.memoryUsage();
        res.json({
            uptime: Math.floor((Date.now() - startedAt) / 1000),
            guildsCachedByBot: client.guilds.cache.size,
            activeGuilds: snap.activeGuilds,
            activeFfmpeg: snap.activeFfmpeg,
            totalQueuedTracks: snap.totalTracks,
            guilds: snap.guilds,
            cookies: ytdlExec.getCookieStatus ? ytdlExec.getCookieStatus() : [],
            memoryMB: {
                rss: Math.round(mem.rss / 1024 / 1024),
                heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
                external: Math.round(mem.external / 1024 / 1024),
            },
        });
    });

    app.get('/api/queue', requireApiKey, (req, res) => {
        const userId = req.query.userId;
        if (!userId || !DISCORD_ID_RE.test(userId)) {
            return res.status(400).json({ error: 'Invalid userId' });
        }

        const channel = findUserVoiceChannel(client, userId);
        if (!channel) return res.json({ currentTrack: null, tracks: [] });

        const { getQueue } = require('./queue');
        const q = getQueue(channel.guild.id);
        return res.json({
            currentTrack: q.currentTrack
                ? { title: q.currentTrack.title, duration: q.currentTrack.duration, requestedBy: q.currentTrack.requestedBy }
                : null,
            tracks: q.tracks.map(t => ({ title: t.title, duration: t.duration, requestedBy: t.requestedBy })),
        });
    });

    const playLimiter = rateLimit({ windowMs: 60_000, max: 15 });

    app.post('/api/play', requireApiKey, playLimiter, async (req, res) => {
        const { url, userId } = req.body || {};

        if (!url || typeof url !== 'string' || !YT_URL_RE.test(url)) {
            return res.status(400).json({ error: 'Invalid YouTube URL' });
        }
        if (userId && !DISCORD_ID_RE.test(userId)) {
            return res.status(400).json({ error: 'Invalid userId' });
        }

        let videoInfo;
        try {
            videoInfo = await ytdlExec.extract(url.split('&')[0]);
        } catch (err) {
            console.error('yt-dlp error:', err?.stderr || err?.message || err);
            if (err?.timedOut) {
                return res.status(504).json({ error: 'Extraction timed out — try again' });
            }
            if (err?.cookiesExhausted) {
                return res.status(503).json({ error: 'มีผู้ใช้งานจำนวนมาก ลองอีกครั้งภายหลัง' });
            }
            return res.status(400).json({ error: 'Invalid URL or video not found', detail: err?.stderr || err?.message });
        }

        const track = {
            title: videoInfo.title,
            url: videoInfo.url,
            duration: videoInfo.duration_string || '?',
            requestedBy: 'Extension',
        };

        let channel = null;

        if (userId) {
            channel = findUserVoiceChannel(client, userId);
            if (!channel) {
                return res.status(404).json({ error: 'You are not in a voice channel on any server this bot is in' });
            }
        } else {
            const fallbackId = process.env.VOICE_CHANNEL_ID;
            if (!fallbackId) {
                return res.status(400).json({ error: 'Missing "userId" and no VOICE_CHANNEL_ID configured' });
            }
            channel = client.channels.cache.get(fallbackId);
            if (!channel) {
                return res.status(500).json({ error: 'Fallback VOICE_CHANNEL_ID not found' });
            }
        }

        try {
            console.log(`📥 Extension เพิ่มเพลง: ${track.title} → #${channel.name}`);
            await queueTrack(channel.guild.id, channel, track);
            return res.status(200).json({
                success: true,
                title: track.title,
                channel: channel.name,
            });
        } catch (error) {
            return res.status(500).json({ success: false, error: error.message });
        }
    });

    app.get('/', (_req, res) => {
        res.json({ name: 'aida-discord-bot', api: ['/api/health', '/api/play', '/api/queue', '/api/metrics'] });
    });

    // Anything unmatched must still be JSON — Express' default handler answers
    // with an HTML page, which makes clients blow up on res.json() with
    // "Unexpected token '<', \"<!doctype \"... is not valid JSON".
    app.use((req, res) => {
        res.status(404).json({ error: 'Not found', method: req.method, path: req.path });
    });

    // Same for thrown errors (bad JSON body, oversized body, unexpected crash).
    app.use((err, req, res, _next) => {
        if (res.headersSent) return;
        if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
            return res.status(400).json({ error: 'Malformed JSON body' });
        }
        if (err?.type === 'entity.too.large') {
            return res.status(413).json({ error: 'Body too large' });
        }
        console.error('unhandled API error:', err?.stack || err);
        res.status(err?.status || 500).json({ error: 'Internal server error' });
    });

    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => {
        console.log(`Express API server running on port ${PORT}`);
        console.log(API_KEY ? '🔐 API key required' : '⚠️  API_KEY not set — endpoints open');
    });
}

module.exports = { startApi };
