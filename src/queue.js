const queues = new Map();

function getQueue(guildId) {
    if (!queues.has(guildId)) {
        queues.set(guildId, {
            tracks: [],
            currentTrack: null,
            connection: null,
            player: null,
            ffmpegProcess: null,
        });
    }
    return queues.get(guildId);
}

function clearQueue(guildId) {
    const q = queues.get(guildId);
    if (!q) return;
    if (q.ffmpegProcess) q.ffmpegProcess.kill();
    if (q.player) q.player.stop();
    if (q.connection) q.connection.destroy();
    queues.delete(guildId);
}

function clearAllQueues() {
    for (const guildId of [...queues.keys()]) clearQueue(guildId);
}

function snapshotQueues() {
    let activeFfmpeg = 0;
    let totalTracks = 0;
    const guilds = [];
    for (const [guildId, q] of queues) {
        const playing = !!q.currentTrack;
        if (q.ffmpegProcess && !q.ffmpegProcess.killed) activeFfmpeg++;
        totalTracks += q.tracks.length;
        guilds.push({
            guildId,
            playing,
            queueDepth: q.tracks.length,
            currentTitle: q.currentTrack?.title || null,
        });
    }
    return { activeGuilds: queues.size, activeFfmpeg, totalTracks, guilds };
}

module.exports = { getQueue, clearQueue, clearAllQueues, snapshotQueues };
