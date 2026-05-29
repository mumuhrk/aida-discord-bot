require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { REST, Routes } = require('discord.js');
const fs = require('fs');
const path = require('path');

const commands = fs
    .readdirSync(path.join(__dirname, 'commands'))
    .filter(f => f.endsWith('.js'))
    .map(f => require(`./commands/${f}`).data.toJSON());

const rest = new REST().setToken(process.env.DISCORD_TOKEN);

(async () => {
    try {
        console.log(`Deploying ${commands.length} global command(s)...`);
        const result = await rest.put(
            Routes.applicationCommands(process.env.CLIENT_ID),
            { body: commands },
        );
        console.log(`Done. ${result.length} command(s) registered globally.`);
        console.log(result.map(c => `  /${c.name} — ${c.description}`).join('\n'));
    } catch (err) {
        console.error('Deploy failed:', err);
        process.exit(1);
    }
})();
