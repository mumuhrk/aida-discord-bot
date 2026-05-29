const { SlashCommandBuilder } = require('discord.js');
const { getQueue, clearQueue } = require('../queue');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('s')
        .setDescription('หยุดเพลงและออกจากห้องเสียง'),
    async execute(interaction) {
        const q = getQueue(interaction.guildId);
        if (!q.connection) {
            return interaction.reply({ content: '❌ บอทไม่ได้อยู่ในห้องเสียง', flags: 64 });
        }
        clearQueue(interaction.guildId);
        await interaction.reply('⏹️ หยุดเพลงและออกจากห้องเสียงแล้ว');
    },
};