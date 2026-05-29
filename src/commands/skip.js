const { SlashCommandBuilder } = require('discord.js');
const { getQueue } = require('../queue');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('skip')
        .setDescription('ข้ามเพลงปัจจุบัน'),
    async execute(interaction) {
        const q = getQueue(interaction.guildId);
        if (!q.currentTrack) {
            return interaction.reply({ content: '❌ ไม่มีเพลงเล่นอยู่', flags: 64 });
        }
        const skippedTitle = q.currentTrack.title;
        if (q.ffmpegProcess) q.ffmpegProcess.kill();
        q.player?.stop();
        await interaction.reply(`⏭️ ${interaction.user} ข้ามเพลง **${skippedTitle}**`);
    },
};