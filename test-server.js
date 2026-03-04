import { spawn } from 'child_process';
const child = spawn('node', ['src/server.js']);
child.stdout.on('data', (d) => process.stdout.write(d));
child.stderr.on('data', (d) => process.stdout.write(d));
child.on('exit', () => process.exit(0));
