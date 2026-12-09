#!/usr/bin/env node
import { createClient } from './client.js';
import { run } from './run.js';

const code = await run(process.argv.slice(2), {
  client: createClient(),
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
});
process.exitCode = code;
