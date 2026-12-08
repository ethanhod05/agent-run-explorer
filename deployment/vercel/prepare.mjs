import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {Sandbox} from '@vercel/sandbox';

const revision = '65dc474eac64018257135ee5d7aeb329d9628836';
const repo = process.argv[2];
if (!repo) throw Error('Pass the path to the framework repository.');
// Only pinned source and dependency manifest cross the project boundary.
const archive = execFileSync('git', ['-C', repo, 'archive', revision, 'src', 'requirements.txt']);
const auth = process.env.VERCEL_TOKEN ? {
  token: process.env.VERCEL_TOKEN, projectId: process.env.VERCEL_PROJECT_ID, teamId: process.env.VERCEL_TEAM_ID
} : {};
const box = await Sandbox.create({...auth, image: 'vercel/sandbox/python:3.14', timeout: 40 * 60_000, region: 'iad1'});
let finished = false;
try {
  const cwd = '/vercel/research-office';
  await box.mkDir(cwd);
  await box.writeFiles([{path: cwd + '/source.tar', content: archive}]);
  async function command(cmd, args, env = {}) {
    const result = await box.runCommand({cmd, args, cwd, env});
    if (result.exitCode) throw Error(cmd + ' failed: ' + (await result.stderr()).slice(-2200));
  }
  await command('tar', ['xf', 'source.tar']);
  await command('uv', ['venv', '--python', '3.12', 'venv']);
  await command('uv', ['pip', 'install', '--python', 'venv/bin/python', '--no-cache', '-r', 'requirements.txt']);
  const files = [
    ['worker.py', './sandbox_worker.py'],
    ['export_cases.py', '../../tools/export_cases.py'],
    ['public.py', '../../service/public.py']
  ];
  await box.writeFiles(await Promise.all(files.map(async ([name, source]) => ({
    path: cwd + '/' + name, content: await readFile(new URL(source, import.meta.url))
  }))));
  await command('venv/bin/python', ['-c',
    "import sys;sys.path.insert(0,'src');from small_cap_multi_agent_framework.crew import InstitutionalAnalysisCrew;import worker"],
    {OPENAI_API_KEY: "offline-import-only", OTEL_SDK_DISABLED: "true", CREWAI_DISABLE_TELEMETRY: "true"});
  const snap = await box.snapshot({expiration: 0});
  finished = true;
  console.log('LIVE_SNAPSHOT_ID=' + snap.snapshotId);
} finally {
  if (!finished) await box.stop();
}
