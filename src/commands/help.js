const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('help')
        .setDescription('แสดงคำสั่งทั้งหมด'),
    async execute(interaction) {
        const embed = new EmbedBuilder()
            .setTitle('🎵 คำสั่งทั้งหมด')
            .setColor(0x5865F2)
            .addFields(
                { name: '/p <url>', value: 'เล่นเพลงจาก YouTube URL' },
                { name: '/skip', value: 'ข้ามเพลงปัจจุบัน' },
                { name: '/q', value: 'ดูรายการเพลงในคิว' },
                { name: '/s', value: 'หยุดเพลงและออกจากห้องเสียง' },
                { name: '/join', value: 'เรียกบอทเข้าห้องเสียง' },
                { name: '/help', value: 'แสดงคำสั่งทั้งหมด' },
            )
            .setFooter({ text: 'ต้องอยู่ในห้องเสียงก่อนใช้คำสั่ง /p' });

        await interaction.reply({ embeds: [embed] });
    },
};