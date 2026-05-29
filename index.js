require('dotenv').config();
const { startBot } = require('./src/bot');
const { startApi } = require('./src/api');
const { clearAllQueues } = require('./src/queue');

let discordClient = null;
let shuttingDown = false;

async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n📴 ${signal} received — cleaning up...`);

    try {
        clearAllQueues();
        console.log('🧹 queues cleared, voice connections destroyed');
    } catch (err) {
        console.error('clearAllQueues error:', err.message);
    }

    try {
        if (discordClient) {
            await discordClient.destroy();
            console.log('👋 Discord client destroyed');
        }
    } catch (err) {
        console.error('client.destroy error:', err.message);
    }

    // Hard exit after 5s in case something is stuck
    setTimeout(() => process.exit(0), 500).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('uncaughtException', err => {
    console.error('uncaughtException:', err);
});
process.on('unhandledRejection', err => {
    console.error('unhandledRejection:', err);
});

async function main() {
    try {
        console.log('Starting Discord bot...');
        discordClient = await startBot();

        console.log('Starting Express API...');
        startApi(discordClient);
    } catch (error) {
        console.error('Failed to start application:', error);
        process.exit(1);
    }
}

main();
