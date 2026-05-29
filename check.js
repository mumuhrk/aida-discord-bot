const fs = require('fs');
const files = fs.readdirSync('./src/commands').filter(f => f.endsWith('.js'));
for (const f of files) {
    const cmd = require('./src/commands/' + f);
    console.log(f, '-> data:', cmd.data ? cmd.data.name : '❌ MISSING');
}