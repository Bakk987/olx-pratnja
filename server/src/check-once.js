// Jedna provjera pa izlaz — za cron / GitHub Actions / Cloud Scheduler umjesto stalno upaljenog servera.
import { runCycle } from './watcher.js';

const result = await runCycle();
console.log(result);
process.exit(0);
