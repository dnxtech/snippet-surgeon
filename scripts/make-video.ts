/**
 * Builds the pitch video from real command output: `npx tsx scripts/make-video.ts`.
 * macOS only (uses `say`), and needs Google Chrome, ffmpeg, Foundry, `npm run check`
 * run once before (for the SDK in .cache/) and verify/build.sh. Writes video/.
 * Set FFMPEG_DIR if `ffmpeg` and `ffprobe` are not on the PATH.
 */
import "../src/node-wasm.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { failingBlocks, readReport } from "../src/checker/report.ts";
import { ROOT } from "../src/checker/typecheck.ts";
import { circuitsBuilt } from "../src/standin/circuits.ts";
import { createServer } from "../src/mcp.ts";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const VOICE = process.env.VOICE ?? "Samantha";
const OUT = join(ROOT, "video");
const ffmpeg = join(process.env.FFMPEG_DIR ?? "", "ffmpeg");
const ffprobe = join(process.env.FFMPEG_DIR ?? "", "ffprobe");

execFileSync(ffmpeg, ["-version"], { stdio: "ignore" });
execFileSync(ffprobe, ["-version"], { stdio: "ignore" });
assert.ok(circuitsBuilt(), "run verify/build.sh first: the video says Anoma's circuits check the demo");

/** Runs a command and returns what it printed, whatever its exit code. */
const run = (command: string, args: string[], cwd = ROOT) => {
  try {
    return execFileSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    return (error as { stdout: string }).stdout;
  }
};
const lines = (text: string) => text.split("\n").filter((line) => line.trim() !== "" && !/^(>|npm notice)/.test(line));

// The numbers spoken below must be the ones in the report.
const report = await readReport();
const latest = report.results.at(-1)!;
const blocks = report.pages.reduce((sum, page) => sum + page.blocks, 0);
assert.deepEqual(
  [latest.missingNames.length, latest.importedNames.length, failingBlocks(latest).size, blocks],
  [26, 51, 41, 85],
  "the report changed: update the narration",
);

console.log("running the commands");
const tsc = lines(
  run(
    join(ROOT, "node_modules/.bin/tsc"),
    "--noEmit --strict --target es2023 --module esnext --moduleResolution bundler --skipLibCheck --pretty false blocks/build-simple-app-8.ts".split(" "),
    join(ROOT, ".cache/sdk/2.0.1"),
  ),
).filter((line) => !line.includes("TS2307")); // the snippet's own `../config`, not the SDK's fault
assert.ok(tsc.some((line) => line.includes("TransferBackendClient")), "the docs' send example now compiles");

const project = await mkdtemp(join(tmpdir(), "my-app-"));
const swap = lines(run("node", [join(ROOT, "bin/snippet-surgeon.mjs"), "swap", "send", "--dir", "anomapay"], project)).map(
  (line) => line.replace(/ to \/.*anomapay$/, " to ./anomapay"),
);
await rm(project, { recursive: true, force: true });

const demo = lines(run("node", [join(ROOT, "bin/snippet-surgeon.mjs"), "demo"])).map((line) =>
  line.replace(/(0x[0-9a-f]{8})[0-9a-f]{56}/, "$1…"),
);
assert.match(demo.join("\n"), /Alice's wallet: 3 USDT/, "the demo did not finish");

const circuits = lines(run("node", ["--import", "tsx", "--test", "--test-reporter=spec", "test/circuits.test.ts"]))
  .filter((line) => /^\s*[✔✖]|^ℹ (pass|fail)/.test(line))
  .map((line) => line.replace(/ \([\d.]+ms\)/, ""));
assert.ok(circuits.some((line) => line.includes("fail 0")), "a circuit test failed");

const [near, far] = InMemoryTransport.createLinkedPair();
const agent = new Client({ name: "video", version: "1" });
await Promise.all([createServer().connect(far), agent.connect(near)]);
const answer = (await agent.callTool({ name: "list_broken_examples", arguments: { page: "build-simple-app" } })).content as {
  text: string;
}[];
const mcp = answer[0]!.text.split("\n").map((line) => (line.length > 92 ? `${line.slice(0, 91)}…` : line));
await agent.close();

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const colour = (line: string) =>
  /error|✖/.test(line) ? "bad" : /✔|balance|wallet: 3/.test(line) ? "good" : /^SIMULATED/.test(line) ? "warn" : "";

const page = (body: string, badge = "") => `<!doctype html><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0; }
  body { width: 1280px; height: 720px; overflow: hidden; background: #0f1420; color: #e8ecf4;
    font: 22px/1.45 -apple-system, "Helvetica Neue", sans-serif; padding: 44px 56px; }
  h1 { font-size: 58px; line-height: 1.15; } h2 { font-size: 30px; margin-bottom: 22px; }
  p { margin-top: 18px; max-width: 1050px; } .dim { color: #9aa6bd; }
  pre { background: #070a12; border-radius: 12px; padding: 24px 28px; font: 17px/1.65 Menlo, monospace;
    white-space: pre-wrap; word-break: break-word; }
  .bad { color: #ff7b72; } .good { color: #7ee787; } .warn { color: #f2cc60; } .cmd { color: #79c0ff; }
  .badge { position: absolute; right: 0; bottom: 0; background: #f2cc60; color: #111; font-weight: 700;
    font-size: 19px; padding: 10px 18px; border-top-left-radius: 12px; }
</style>${body}${badge ? `<div class="badge">${escape(badge)}</div>` : ""}`;

const terminal = (title: string, command: string, output: string[], badge?: string) =>
  page(
    `<h2>${escape(title)}</h2><pre><span class="cmd">$ ${escape(command)}</span>\n${output
      .map((line) => `<span class="${colour(line)}">${escape(line)}</span>`)
      .join("\n")}</pre>`,
    badge,
  );

const SIMULATED = "SIMULATED: local fork, proof checking off, made-up tokens";

type Frame = { html?: string; url?: string; share: number };
type Scene = { say: string; frames: Frame[] };

const scenes: Scene[] = [
  {
    say: "Snippet Surgeon, for the AnomaPay track. It finds AnomaPay code examples that no longer compile, and hands you ones that run in a simulation.",
    frames: [
      {
        share: 1,
        html: page(
          `<div style="margin-top:170px"><h1>Snippet Surgeon</h1><p style="font-size:30px">Finds AnomaPay's broken code examples and hands you fixed ones.</p><p class="dim">BNB Privacy Hackathon · AnomaPay track · independent project, not affiliated with Anoma or Heliax</p></div>`,
        ),
      },
    ],
  },
  {
    say: "The S D K docs are how a developer starts building private payments. We type checked every code block against the published package. Twenty six of the fifty one names the docs import are gone, and forty one of eighty five blocks do not compile.",
    frames: [{ share: 1, url: pathToFileURL(join(ROOT, "site/index.html")).href }],
  },
  {
    say: "Here is the docs' own private send example. The compiler stops on the first import, because the backend client no longer exists. Three calls also have the wrong arguments.",
    frames: [
      {
        share: 1,
        html: terminal("Before: the docs' “Send a private transfer”, SDK 2.0.1", "tsc --noEmit build-simple-app-8.ts", tsc),
      },
    ],
  },
  {
    say: "One command puts a working version into your project.",
    frames: [{ share: 1, html: terminal("The fix", "snippet-surgeon swap send --dir anomapay", swap) }],
  },
  {
    say: "Now run it. This is a simulation: a local fork of B N B Chain, with proof checking off, and made up tokens. Alice deposits ten U S D T. She sends Bob four, privately. Then Bob withdraws three, to an ordinary wallet.",
    // One frame per step, so the balances appear as they are described.
    frames: [3, 4, 5, demo.length].map((shown, i) => ({
      share: [3.2, 1.2, 1.2, 1.8][i]!,
      html: terminal("After: deposit, private send, withdraw", "snippet-surgeon demo", demo.slice(0, shown), SIMULATED),
    })),
  },
  {
    say: "A simulation we wrote could easily agree with itself. So every request also runs through Anoma's own circuits, the two named by the contracts live on B N B Chain. They accept what the examples build, and refuse a forged signature, or amounts that do not add up. The circuits are executed, not proved.",
    frames: [
      {
        share: 1,
        html: terminal("Checked by Anoma's circuits, not only by us", "node --test test/circuits.test.ts", circuits, "Circuits executed, not proved"),
      },
    ],
  },
  {
    say: "Coding agents can ask the same questions over M C P: which examples are broken, and give me one that works.",
    frames: [{ share: 1, html: terminal("For coding agents", "list_broken_examples { page: \"build-simple-app\" }   (MCP tool)", mcp.slice(0, 16)) }],
  },
  {
    say: "What we have not shown: a generated proof, or a run against Anoma's live service. The rest you can reproduce yourself, for free. Snippet Surgeon.",
    frames: [
      {
        share: 1,
        html: page(
          `<div style="margin-top:110px"><h2>Not shown yet</h2><p>No proof was generated or verified on chain.<br>Not run against Anoma's service: the backend and indexer are our stand-in.<br>The mapping from a request to the circuits' inputs is ours.</p><p class="dim" style="margin-top:60px">Reproduce it: <b>npm run check</b> · <b>./verify/build.sh</b> · <b>npm run demo</b></p><h1 style="margin-top:50px">Snippet Surgeon</h1></div>`,
        ),
      },
    ],
  },
];

console.log("rendering");
await mkdir(OUT, { recursive: true });
const work = await mkdtemp(join(tmpdir(), "video-"));
const images: string[] = [];
const captions: string[] = [];
const audio: string[] = [];
let clock = 0;
const stamp = (seconds: number) => new Date(seconds * 1000).toISOString().slice(11, 23).replace(".", ",");

for (const [i, scene] of scenes.entries()) {
  const voice = join(work, `voice-${i}.aiff`);
  execFileSync("say", ["-v", VOICE, "-r", "172", "-o", voice, scene.say]);
  const spoken = Number(run(ffprobe, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", voice]));
  const length = spoken + 1.1;
  const padded = join(work, `scene-${i}.wav`);
  execFileSync(ffmpeg, ["-v", "error", "-i", voice, "-af", "adelay=400:all=1,apad", "-t", length.toFixed(3), "-ar", "48000", "-ac", "2", padded]);
  audio.push(`file '${padded}'`);
  captions.push(`${i + 1}\n${stamp(clock + 0.4)} --> ${stamp(clock + 0.4 + spoken)}\n${scene.say}\n`);

  const total = scene.frames.reduce((sum, frame) => sum + frame.share, 0);
  for (const [j, frame] of scene.frames.entries()) {
    const image = join(work, `frame-${i}-${j}.png`);
    let url = frame.url;
    if (!url) {
      const file = join(work, `frame-${i}-${j}.html`);
      await writeFile(file, frame.html!);
      url = pathToFileURL(file).href;
    }
    execFileSync(CHROME, [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      `--user-data-dir=${join(work, "chrome")}`,
      "--force-device-scale-factor=1.5",
      "--window-size=1280,720",
      `--screenshot=${image}`,
      url,
    ], { stdio: "ignore", timeout: 60_000 });
    images.push(`file '${image}'\nduration ${((length * frame.share) / total).toFixed(3)}`);
  }
  clock += length;
}

// The concat demuxer ignores the last duration unless the image is listed again.
images.push(images.at(-1)!.split("\n")[0]!);
await writeFile(join(work, "images.txt"), images.join("\n"));
await writeFile(join(work, "audio.txt"), audio.join("\n"));
const video = join(OUT, "snippet-surgeon.mp4");
execFileSync(ffmpeg, [
  "-v", "error", "-y",
  "-f", "concat", "-safe", "0", "-i", join(work, "images.txt"),
  "-f", "concat", "-safe", "0", "-i", join(work, "audio.txt"),
  "-vf", "scale=1920:1080,fps=30,format=yuv420p",
  "-c:v", "libx264", "-crf", "20", "-c:a", "aac", "-b:a", "128k", "-t", clock.toFixed(3),
  "-movflags", "+faststart", video,
]);
await writeFile(join(OUT, "snippet-surgeon.srt"), captions.join("\n"));
await rm(work, { recursive: true, force: true });
console.log(`${video}  (${Math.floor(clock / 60)}:${String(Math.round(clock % 60)).padStart(2, "0")})`);
