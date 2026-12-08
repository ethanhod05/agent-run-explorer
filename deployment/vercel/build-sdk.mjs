// The Function loader runs CommonJS. Bundle the SDK's mixed CommonJS/ESM graph
// together so @vercel/drives can use @workflow/serde even under that loader.
import {build} from 'esbuild';

await build({
  stdin: {contents: "export {Sandbox} from '@vercel/sandbox'", resolveDir: process.cwd()},
  platform: 'node',
  target: 'node24',
  format: 'cjs',
  bundle: true,
  outfile: 'generated/sandbox.cjs',
});
