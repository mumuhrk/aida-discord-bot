const {
    joinVoiceChannel,
    createAudioPlayer,
    createAudioResource,
    StreamType,
    AudioPlayerStatus,
    VoiceConnectionStatus,
    entersState,
} = require('@discordjs/voice');
const ytdlExec = require('./ytdl');
const { spawn } = require('child_process');
const { getQueue, clearQueue } = require('./queue');

const ffmpegBinary = 'ffmpeg';
const MAX_QUEUE = 50;
const IDLE_DISCONNECT_MS = 2 * 60 * 1000;
const GUILD_RATE_WINDOW_MS = 60_000;
const GUILD_RATE_MAX = 20;

const guildRateHits = new Map();

function checkGuildRate(guildId) {
    const now = Date.now();
    const rec = guildRateHits.get(guildId);
    if (!rec || rec.start < now - GUILD_RATE_WINDOW_MS) {
        guildRateHits.set(guildId, { start: now, count: 1 });
        return true;
    }
    rec.count++;
    return rec.count <= GUILD_RATE_MAX;
}

function playNext(guildId) {
    const q = getQueue(guildId);
    if (q.tracks.length === 0) {
        q.currentTrack = null;
        setTimeout(() => {
            const current = getQueue(guildId);
            if (current.tracks.length === 0 && !current.currentTrack) {
                console.log(`💤 idle ${IDLE_DISCONNECT_MS / 1000}s — disconnect ${guildId}`);
                clearQueue(guildId);
            }
        }, IDLE_DISCONNECT_MS);
        return;
    }

    const track = q.tracks.shift();
    q.currentTrack = track;
    console.log(`▶️ กำลังเล่น: ${track.title}`);

    const ffmpeg = spawn(ffmpegBinary, [
        '-reconnect', '1',
        '-reconnect_streamed', '1',
        '-reconnect_delay_max', '5',
        '-i', track.url,
        '-vn',
        '-acodec', 'libopus',
        '-b:a', '128k',
        '-ar', '48000',
        '-ac', '2',
        '-f', 'opus',
        'pipe:1',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });

    q.ffmpegProcess = ffmpeg;
    ffmpeg.on('error', err => console.error('ffmpeg spawn error:', err.message));
    ffmpeg.stderr.on('data', d => {
        const msg = d.toString().trim();
        if (msg && !msg.includes('size=')) console.error('ffmpeg:', msg.slice(0, 200));
    });
    ffmpeg.on('exit', (code, sig) => console.log(`ffmpeg exited: code=${code} sig=${sig}`));

    const resource = createAudioResource(ffmpeg.stdout, {
        inputType: StreamType.OggOpus,
        inlineVolume: true,
    });
    resource.volume?.setVolume(1.0);
    q.player.play(resource);
}

async function setupPlayer(guildId, channel) {
    const q = getQueue(guildId);
    if (q.connection && q.connection.state.status !== VoiceConnectionStatus.Destroyed) return;

    const connection = joinVoiceChannel({
        channelId: channel.id,
        guildId,
        adapterCreator: channel.guild.voiceAdapterCreator,
        selfDeaf: false,
    });

    try {
        await entersState(connection, VoiceConnectionStatus.Ready, 15_000);
    } catch {
        connection.destroy();
        throw new Error('เชื่อมต่อห้องเสียงไม่สำเร็จ');
    }

    connection.on(VoiceConnectionStatus.Disconnected, async () => {
        try {
            await Promise.race([
                entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
                entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
            ]);
        } catch {
            const current = getQueue(guildId);
            if (current.connection === connection) {
                console.log(`🔌 ถูกเตะออกจากห้องเสียง — ล้างคิว`);
                clearQueue(guildId);
            }
        }
    });

    const player = createAudioPlayer({
        behaviors: { noSubscriber: 'play', maxMissedFrames: 250 },
    });

    player.on('stateChange', (o, n) => {
        if (n.status === AudioPlayerStatus.AutoPaused) player.unpause();
        if (n.status === AudioPlayerStatus.Idle) {
            if (q.ffmpegProcess) q.ffmpegProcess.kill();
            playNext(guildId);
        }
    });

    player.on('error', err => {
        console.error('Player error:', err.message);
        playNext(guildId);
    });

    connection.subscribe(player);
    q.connection = connection;
    q.player = player;
}

async function queueTrack(guildId, channel, track) {
    if (!checkGuildRate(guildId)) {
        throw new Error(`คิวเร็วเกินไป (สูงสุด ${GUILD_RATE_MAX} เพลง/นาที ต่อเซิร์ฟเวอร์)`);
    }
    await setupPlayer(guildId, channel);
    const q = getQueue(guildId);
    if (q.tracks.length >= MAX_QUEUE) {
        throw new Error(`คิวเต็มแล้ว (สูงสุด ${MAX_QUEUE} เพลง)`);
    }
    q.tracks.push(track);
    const position = q.tracks.length;
    if (!q.currentTrack) playNext(guildId);
    return position;
}

async function addToQueue(interaction, url) {
    const channel = interaction.member?.voice?.channel;
    if (!channel) {
        return interaction.followUp({ content: '❌ คุณต้องอยู่ในห้องเสียงก่อน', flags: 64 });
    }

    let videoInfo;
    try {
        videoInfo = await ytdlExec.extract(url.split('&')[0]);
    } catch (err) {
        console.error('yt-dlp error:', err?.stderr || err?.message || err);
        const msg = err?.cookiesExhausted
            ? '⏳ มีผู้ใช้งานจำนวนมาก ลองอีกครั้งภายหลัง'
            : '❌ ไม่พบวิดีโอหรือ URL ไม่ถูกต้อง';
        return interaction.followUp({ content: msg, flags: 64 });
    }

    const track = {
        title: videoInfo.title,
        url: videoInfo.url,
        duration: videoInfo.duration_string || '?',
        requestedBy: interaction.user.username,
    };

    try {
        const position = await queueTrack(interaction.guildId, channel, track);
        const wasPlaying = position === 0 || getQueue(interaction.guildId).currentTrack?.title === track.title;
        if (wasPlaying) {
            await interaction.followUp({ content: `▶️ กำลังโหลด **${track.title}**` });
        } else {
            await interaction.followUp({ content: `📥 เพิ่ม **${track.title}** เข้าคิวแล้ว (ตำแหน่งที่ ${position})` });
        }
    } catch (err) {
        await interaction.followUp({ content: `❌ ${err.message}`, flags: 64 });
    }
}

module.exports = { playNext, setupPlayer, queueTrack, addToQueue, MAX_QUEUE };
