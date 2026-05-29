const { SlashCommandBuilder } = require('discord.js');
const { setupPlayer } = require('../player');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('join')
        .setDescription('เรียกบอทเข้าห้องเสียง'),
    async execute(interaction) {
        const channel = interaction.member?.voice?.channel;
        if (!channel) {
            return interaction.reply({ content: '❌ คุณต้องอยู่ในห้องเสียงก่อน', flags: 64 });
        }
        try {
            await setupPlayer(interaction.guildId, channel);
            await interaction.reply({ content: `✅ เข้าร่วม **${channel.name}** แล้ว` });
        } catch (err) {
            await interaction.reply({ content: `❌ ${err.message}`, flags: 64 });
        }
    },
};
