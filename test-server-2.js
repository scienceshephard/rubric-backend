import { spawn } from 'child_process';
import fs from 'fs';
const child = spawn('node', ['src/server.js']);
let errStr = '';
child.stderr.on('data', d => errStr += d.toString());
child.on('exit', () => {
    fs.writeFileSync('error_out.json', JSON.stringify({ error: errStr }));
    process.exit(0);
});
