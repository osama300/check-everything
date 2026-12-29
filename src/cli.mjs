#!/usr/bin/env node
import { spawn } from 'node:child_process';
import readline from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { tidy } from './lib/system.mjs';
import { WORDS } from './report/words.mjs';

const HELP = `Check Everything: see what your apps and AI agents collect about you.

  check-everything                 what can they reach, and what did they use?
  check-everything watch [24h]     what do they do over 24 hours? Runs in the background
  check-everything watch status | report | stop
  check-everything off             how to turn off data collection in your programs
  check-everything affected        look for traces of stories in the news
  check-everything record -- <command>
                                   run one terminal program and see which of your
                                   identifiers it sends (needs mitmproxy)
  check-everything setup           add this tool to your AI agents. Shows the plan first
  check-everything setup --remove  take it out again
  check-everything mcp             start as an MCP server

Options
  --lang en|ar    language of the report
  --json          print the result as JSON
  --no-open       do not open the report in the browser
  --offline       with record: block every request, so nothing is sent
  --yes           with setup: do not ask

Everything runs on this computer. Nothing is uploaded.`;

const { values: options, positionals } = parseArgs({
  args: process.argv.slice(2, process.argv.includes('--') ? process.argv.indexOf('--') : undefined),
  allowPositionals: true,
  options: { lang: { type: 'string' }, json: { type: 'boolean' }, 'no-open': { type: 'boolean' }, offline: { type: 'boolean' }, yes: { type: 'boolean' }, remove: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean' } },
});
const systemLanguage = process.env.LC_ALL || process.env.LANG || Intl.DateTimeFormat().resolvedOptions().locale;
const lang = WORDS[options.lang] ? options.lang : /^ar/i.test(systemLanguage) ? 'ar' : 'en';
const words = WORDS[lang].cli;
const say = (...lines) => console.log(lines.join('\n'));
const clock = ms => new Date(ms).toLocaleString(lang === 'ar' ? 'ar-u-nu-latn-ca-gregory' : 'en-GB', { weekday: 'long', hour: 'numeric', minute: '2-digit' });

function open(file) {
  if (options['no-open'] || !process.stdout.isTTY) return;
  const [command, args] = { darwin: ['open', [file]], win32: ['explorer.exe', [file]] }[process.platform] || ['xdg-open', [file]];
  spawn(command, args, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
}

const commands = {
  async scan() {
    const { collect } = await import('./inspect/collect.mjs');
    const { runAllChecks } = await import('./affected/index.mjs');
    const { latestWatch } = await import('./watch/index.mjs');
    const { saveReport } = await import('./report/index.mjs');
    const progress = (done, total) => { if (process.stderr.isTTY) process.stderr.write(`\r${words.reading}: ${done}/${total} `); };
    const result = { ...await collect({ onProgress: progress }), affected: runAllChecks(), watch: latestWatch() };
    if (process.stderr.isTTY) process.stderr.write('\r\x1b[K');
    if (options.json) { say(JSON.stringify(result)); return; }
    const saved = saveReport(result, lang);
    say('', saved.text.split('\n').slice(0, -3).join('\n'), '', `${words.saved}: ${tidy(saved.report)}`, '', `${words.next}:`, `  check-everything watch      ${words.nextWatch}`, `  check-everything off        ${words.nextOff}`, `  check-everything affected   ${words.nextAffected}`, '');
    open(saved.report);
  },

  async watch(action = '24h') {
    const watch = await import('./watch/index.mjs');
    if (action === 'status') {
      const current = watch.currentWatch();
      say(current ? words.watchStatus(Math.round((Date.now() - current.started) / 60000), clock(current.until)) : words.watchNone);
    } else if (action === 'stop' || action === 'report') {
      if (action === 'stop') { await watch.stopWatch(); if (!options.json) say(words.watchStopped); }
      const latest = watch.latestWatch();
      if (options.json) { say(JSON.stringify(latest)); return; }
      if (!latest) { say(words.watchEmpty); return; }
      const { saveReport } = await import('./report/index.mjs');
      const saved = saveReport({ date: new Date().toISOString(), watch: latest }, lang);
      say(`${words.saved}: ${tidy(saved.report)}`);
      open(saved.report);
    } else say(words.watchStarted(clock(watch.startWatch(action, lang).until)), words.watchHow, '', '  check-everything watch status | report | stop');
  },

  async off() {
    const { findSwitches } = await import('./stop/index.mjs');
    const { platform } = await import('./platform/index.mjs');
    const { findAgents } = await import('./inspect/agents.mjs');
    const found = findSwitches([...platform.apps().map(a => ({ ...a, kind: 'app' })), ...(await findAgents()).map(a => ({ ...a, kind: 'agent' }))], platform.name);
    if (options.json) { say(JSON.stringify(found)); return; }
    const w = WORDS[lang];
    say('', found.length ? w.stopNote : w.noSwitches);
    for (const s of found) say('', `${s.program}${s.state === 'off' ? ` (${w.isOff})` : ''}`, `  ${s.stops[lang]}`, ...s.steps[lang].map((step, i) => `  ${i + 1}. ${step}`), ...(s.keeps ? [`  ${w.keeps}: ${s.keeps[lang]}`] : []), `  ${s.source}`);
  },

  async affected() {
    const { runAllChecks } = await import('./affected/index.mjs');
    const results = runAllChecks();
    if (options.json) { say(JSON.stringify(results)); return; }
    const w = WORDS[lang];
    for (const { result, version, traces, check } of results) {
      say('', check.title[lang], `  ${w.story[result]}.${version ? ` ${w.yourVersion}: ${version}` : ''}`, ...traces.flatMap(t => [`  ${t.file}`, `    ${check.traceMeaning[t.id][lang]}`]), `  ${check.limits[lang]}`, `  ${w.company}: ${check.company[lang]}`, `  ${w.sources}:`, ...check.sources.map(s => `    ${s}`), '');
    }
  },

  async record() {
    const at = process.argv.indexOf('--');
    const command = at > 0 ? process.argv.slice(at + 1) : [];
    if (!command.length) throw new Error('Write the program after two dashes, for example: check-everything record -- claude');
    const { record, describeRecording } = await import('./record/index.mjs');
    const report = await record(command, { offline: options.offline });
    say(options.json ? JSON.stringify(report) : `\n${describeRecording(report)}`);
  },

  async setup() {
    const { plan, apply } = await import('./setup/index.mjs');
    const steps = plan({ remove: options.remove });
    const change = options.remove ? 'remove from' : 'add to';
    const what = { skill: 'skill', server: 'MCP server' };
    for (const s of steps) say(s.problem ? `  skip    ${s.client}: ${s.problem}. ${tidy(s.file)}` : s.already ? `  ready   ${s.client}` : `  ${change}  ${s.client}: ${what[s.kind]} in ${tidy(s.file)}`);
    if (!steps.some(s => !s.problem && !s.already)) { say('Nothing to change.'); return; }
    if (!options.yes) {
      if (!process.stdin.isTTY) { say('', 'Nothing was changed. Add --yes to go ahead.'); return; }
      const input = readline.createInterface({ input: process.stdin, output: process.stdout });
      const answer = await input.question('\nMake these changes? A copy of each file is kept. [y/N] ');
      input.close();
      if (!/^y(es)?$/i.test(answer.trim())) { say('Nothing was changed.'); return; }
    }
    const backup = apply(steps);
    say('Done. Restart your agents to see the change.', ...(backup ? [`Copies of the old files: ${tidy(backup)}`] : []));
  },

  async mcp() { (await import('./mcp.mjs')).serve(); },
};

try {
  const [name = 'scan', ...rest] = positionals;
  if (options.version) say(JSON.parse((await import('node:fs')).readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  else if (options.help || !Object.hasOwn(commands, name)) { say(HELP); if (!options.help) process.exitCode = 1; } else await commands[name](...rest);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
