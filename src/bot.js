const { Client, GatewayIntentBits, Collection } = require('discord.js');
const fs = require('fs');
const path = require('path');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildVoiceStates,
    ],
});

client.commands = new Collection();
const commandFiles = fs.readdirSync(path.join(__dirname, 'commands')).filter(f => f.endsWith('.js'));
for (const file of commandFiles) {
    const cmd = require(`./commands/${file}`);
    client.commands.set(cmd.data.name, cmd);
}

client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;
    const command = client.commands.get(interaction.commandName);
    if (!command) return;
    try {
        await command.execute(interaction);
    } catch (err) {
        console.error('Command error:', err.message);
        const msg = { content: '❌ เกิดข้อผิดพลาด', flags: 64 };
        try {
            if (interaction.deferred || interaction.replied) {
                await interaction.followUp(msg);
            } else if (interaction.isRepliable()) {
                await interaction.reply(msg);
            }
        } catch (replyErr) {
            console.error('Reply error (ignored):', replyErr.message);
        }
    }
});

async function startBot() {
    await client.login(process.env.DISCORD_TOKEN);
    return client;
}

client.once('ready', () => {
    console.log(`🤖 Bot is ready! Logged in as ${client.user.tag}`);
});

module.exports = { startBot, client };
