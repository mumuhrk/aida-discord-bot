const { SlashCommandBuilder } = require('discord.js');
const { addToQueue } = require('../player');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('p')
        .setDescription('เล่นเพลงจาก YouTube')
        .addStringOption(opt =>
            opt.setName('url')
                .setDescription('URL ของ YouTube')
                .setRequired(true)
        ),
    async execute(interaction) {
        await interaction.deferReply();
        await addToQueue(interaction, interaction.options.getString('url'));
    },
};