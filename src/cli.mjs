#!/usr/bin/env node
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { dataDir, tidy } from './lib/system.mjs';
import { WORDS } from './report/words.mjs';

const HELP = `Check Everything: see what your apps and AI agents collect about you.

  check-everything                 opens a page: see live what your apps send, test one,
                                   turn it off and test again
  check-everything report          what can they reach, and what did they use?
  check-everything test <app>      what does a clean copy of this app send by itself?
                   [--off]         the same, with its official switch turned off
                   [--times 3]     repeat it, to see whether the number is stable
  check-everything watch [24h]     what do they do over 24 hours? Runs in the background
  check-everything watch status | report | stop
  check-everything off             how to turn off data collection in your programs
  check-everything off <app>       turn it off in your app. Shows the change and asks first
  check-everything affected        look for traces of stories in the news
  check-everything record -- <command>
                                   run one terminal program and see which of your
                                   identifiers it sends
  check-everything setup           add this tool to your AI agents. Shows the plan first
  check-everything setup --remove  take it out again
  check-everything mcp             start as an MCP server

Options
  --lang en|ar    language of the report
  --json          print the result as JSON
  --no-open       do not open the report in the browser
  --offline       with record: block every request, so nothing is sent
  --yes           with setup and off <app>: do not ask

Everything runs on this computer. Nothing is uploaded.`;

const { values: options, positionals } = parseArgs({
  args: process.argv.slice(2, process.argv.includes('--') ? process.argv.indexOf('--') : undefined),
  allowPositionals: true,
  options: { lang: { type: 'string' }, json: { type: 'boolean' }, 'no-open': { type: 'boolean' }, open: { type: 'boolean' }, offline: { type: 'boolean' }, off: { type: 'boolean' }, times: { type: 'string' }, yes: { type: 'boolean' }, remove: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean' } },
});
const systemLanguage = process.env.LC_ALL || process.env.LANG || Intl.DateTimeFormat().resolvedOptions().locale;
const lang = WORDS[options.lang] ? options.lang : /^ar/i.test(systemLanguage) ? 'ar' : 'en';
const words = WORDS[lang].cli;
const say = (...lines) => console.log(lines.join('\n'));
const clock = ms => new Date(ms).toLocaleString(lang === 'ar' ? 'ar-u-nu-latn-ca-gregory' : 'en-GB', { weekday: 'long', hour: 'numeric', minute: '2-digit' });

function open(file) {
  if (options['no-open'] || !(process.stdout.isTTY || options.open)) return;
  const [command, args] = { darwin: ['open', [file]], win32: ['explorer.exe', [file]] }[process.platform] || ['xdg-open', [file]];
  spawn(command, args, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
}

async function agreed(question) {
  if (options.yes) return true;
  if (!process.stdin.isTTY) { say('', 'Nothing was changed. Add --yes to go ahead.'); return false; }
  const input = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await input.question(`\n${question} [y/N] `);
  input.close();
  if (/^y(es)?$/i.test(answer.trim())) return true;
  say('Nothing was changed.');
  return false;
}
/** Changes the real settings of one app, after showing what will change. */
async function turnOffApp(wanted) {
  const { planOff, turnOff } = await import('./stop/apply.mjs');
  const { platform } = await import('./platform/index.mjs');
  const x = WORDS[lang].explain;
  const plans = platform.apps().map(a => ({ ...a, kind: 'app' })).map(app => ({ app, plan: planOff(app) })).filter(p => p.plan);
  const found = plans.find(p => p.app.name.toLowerCase() === wanted.toLowerCase());
  if (!found) throw new Error(`This can be turned off from here for: ${plans.map(p => p.app.name).join(', ') || 'no app on this computer'}. For the steps of all others, run: check-everything off`);
  if (found.plan.already) { say(`${found.app.name}: ${WORDS[lang].isOff}`); return; }
  say('', `${found.app.name}. ${x.plan}${found.plan.closeFirst ? ` ${x.closeFirst}` : ''}`, ...found.plan.changes.map(c => `  ${c.file}\n    ${c.key}: ${JSON.stringify(c.value)}`));
  if (!await agreed('Make this change?')) return;
  const { backup } = turnOff(found.app);
  say(x.applied, ...(backup ? [`Copy of the old settings: ${backup}`] : []));
}

const commands = {
  async live() {
    const { serveLive } = await import('./live/index.mjs');
    let page;
    const openReport = () => new Promise((resolve, reject) => {
      // A process of its own, so that the page keeps working while the report is made.
      spawn(process.execPath, [fileURLToPath(import.meta.url), 'report', '--lang', lang, '--open'], { stdio: 'ignore', windowsHide: true }).on('error', reject).on('close', code => (code ? reject(new Error('The report failed.')) : resolve()));
    });
    page = await serveLive({ lang, openReport, onClosed: () => { fs.rmSync(dataDir('open-live-page.html'), { force: true }); process.exit(0); } });
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => page.close());
    say('', `${words.liveReady} ${page.url}`, words.liveStop, '');
    // Other users of this computer can see the arguments of a program, so the address with its secret goes through a private file.
    const door = dataDir('open-live-page.html');
    fs.mkdirSync(dataDir(), { recursive: true, mode: 0o700 });
    fs.writeFileSync(door, `<!DOCTYPE html><meta charset="utf-8"><title>Check Everything</title><script>location.replace(${JSON.stringify(page.url)})</script>`, { mode: 0o600 });
    open(door);
  },

  async test(...name) {
    const { testApp, howToOpen } = await import('./test/index.mjs');
    const { platform } = await import('./platform/index.mjs');
    const wanted = name.join(' ').toLowerCase();
    const apps = platform.apps().filter(a => howToOpen(a));
    const app = apps.find(a => a.name.toLowerCase() === wanted) || (wanted && apps.find(a => a.name.toLowerCase().includes(wanted)));
    if (!app) throw new Error(`Give the name of an app that can be tested here: ${apps.map(a => a.name).join(', ') || 'none was found'}`);
    const results = [];
    for (let i = 0; i < Math.min(10, Math.max(1, Number(options.times) || 1)); i++) {
      const result = await testApp(app, { off: options.off });
      results.push(result);
      if (!options.json) say(`${result.app}: ${result.events} events, ${result.eventsWithDevice} with a device or installation ID field, ${result.requests} requests, ${result.bytes} bytes in ${result.seconds} s${result.off ? ', switch off' : ''}`, `  Planted private files it opened: ${result.openedFiles?.join(', ') || (result.openedFiles ? 'none' : 'not known on this disk')}. System commands about the computer: ${result.askedSystem?.join(', ') || (result.askedSystem ? 'none seen' : 'not watched here')}. Sealed device fields: ${result.sealed.join(', ') || 'none seen'}`);
    }
    if (options.json) say(JSON.stringify(results));
    else say('', 'Servers:', ...results.at(-1).hosts.map(h => `  ${h.host}: ${h.requests} requests, ${h.events} events, ${h.bytes} bytes`), ...(results.at(-1).outsideProxy ? [`${results.at(-1).outsideProxy} connections went around the test, so the real number can be higher.`] : []));
  },

  async report() {
    const { collect } = await import('./inspect/collect.mjs');
    const { runAllChecks } = await import('./affected/index.mjs');
    const { latestWatch } = await import('./watch/index.mjs');
    const { saveReport } = await import('./report/index.mjs');
    const { latestTests } = await import('./test/index.mjs');
    const progress = (done, total) => { if (process.stderr.isTTY) process.stderr.write(`\r${words.reading}: ${done}/${total} `); };
    const found = await collect({ onProgress: progress });
    const result = { ...found, affected: runAllChecks(found.items), tests: latestTests(), watch: latestWatch() };
    if (process.stderr.isTTY) process.stderr.write('\r\x1b[K');
    if (options.json) { say(JSON.stringify(result)); return; }
    const saved = saveReport(result, lang);
    say('', saved.text.split('\n').slice(0, -3).join('\n'), '', `${words.saved}: ${tidy(saved.report)}`, '', `${words.next}:`, `  check-everything live       ${words.nextLive}`, `  check-everything watch      ${words.nextWatch}`, `  check-everything off        ${words.nextOff}`, `  check-everything affected   ${words.nextAffected}`, '');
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

  async off(...name) {
    if (name.length) { await turnOffApp(name.join(' ')); return; }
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
    for (const { result, version, traces, code, check } of results) {
      say('', check.title[lang], `  ${w.story[result]}.${version ? ` ${w.yourVersion}: ${version}` : ''}`, ...(code ? [`  ${w.codeFound}: ${code.name}  (${code.file})`] : []), ...traces.flatMap(t => [`  ${t.file}`, `    ${check.traceMeaning[t.id][lang]}`]), `  ${check.limits[lang]}`, `  ${w.company}: ${check.company[lang]}`, `  ${w.sources}:`, ...check.sources.map(s => `    ${s}`), '');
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
    if (!await agreed('Make these changes? A copy of each file is kept.')) return;
    const backup = apply(steps);
    say('Done. Restart your agents to see the change.', ...(backup ? [`Copies of the old files: ${tidy(backup)}`] : []));
  },

  async mcp() { (await import('./mcp.mjs')).serve(); },
};

try {
  // Without a terminal, for example inside an agent, the plain report is more useful than a page.
  const [name = process.stdout.isTTY && !options.json ? 'live' : 'report', ...rest] = positionals;
  if (options.version) say(JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  else if (options.help || !Object.hasOwn(commands, name)) { say(HELP); if (!options.help) process.exitCode = 1; } else await commands[name](...rest);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
