const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getQueue } = require('../queue');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('q')
        .setDescription('ดูรายการเพลงในคิว'),
    async execute(interaction) {
        const q = getQueue(interaction.guildId);
        if (!q.currentTrack && q.tracks.length === 0) {
            return interaction.reply({ content: '📭 ไม่มีเพลงในคิว', flags: 64 });
        }

        const embed = new EmbedBuilder()
            .setTitle('🎵 คิวเพลง')
            .setColor(0x5865F2);

        if (q.currentTrack) {
            embed.addFields({
                name: '▶️ กำลังเล่น',
                value: `**${q.currentTrack.title}** (${q.currentTrack.duration}) — โดย ${q.currentTrack.requestedBy}`,
            });
        }

        if (q.tracks.length > 0) {
            const list = q.tracks
                .slice(0, 10)
                .map((t, i) => `${i + 1}. **${t.title}** (${t.duration}) — โดย ${t.requestedBy}`)
                .join('\n');
            embed.addFields({
                name: `📋 รอคิว (${q.tracks.length} เพลง)`,
                value: list,
            });
        }

        await interaction.reply({ embeds: [embed] });
    },
};