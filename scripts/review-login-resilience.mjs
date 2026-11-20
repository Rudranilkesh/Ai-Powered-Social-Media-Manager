import { spawn } from "node:child_process";
import { mkdtemp, readFile, realpath, rm, unlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve, basename } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repository = fileURLToPath(new URL("../", import.meta.url));
const workspace = dirname(resolve(repository));
const scratch = await mkdtemp(join(workspace, ".login-review-"));
const emptyEnvironment = join(scratch, "empty.env");
const guard = join(scratch, "offline.mjs");
const probe = join(repository, "frontend/tests/login-resilience.review.test.tsx");
let ownsProbe = false;

// Inherit operating-system paths only, never developer credentials or NODE_OPTIONS.
const environment = Object.fromEntries([
    "PATH", "SYSTEMROOT", "WINDIR", "COMSPEC", "PATHEXT", "TEMP", "TMP",
    "USERPROFILE", "APPDATA", "LOCALAPPDATA", "NUMBER_OF_PROCESSORS",
    "PROCESSOR_ARCHITECTURE", "SYSTEMDRIVE",
].filter(name => process.env[name]).map(name => [name, process.env[name]]));
Object.assign(environment, {
    NODE_ENV: "test", CI: "1", CLERK_TELEMETRY_DISABLED: "1",
    DOTENV_CONFIG_PATH: emptyEnvironment, DOTENV_CONFIG_QUIET: "true",
});

await writeFile(emptyEnvironment, "");
await writeFile(guard, `
import net from "node:net";
const allowed = new Set(["127.0.0.1", "::1", "localhost"]);
const livePorts = new Set([5000, 5173, 37777]);
let denied = 0;
function check(host, port) {
    if (!allowed.has(String(host ?? "localhost").replace(/^\\[|\\]$/g, "").toLowerCase()) || livePorts.has(Number(port))) {
        denied++;
        throw Object.assign(new Error("Offline review blocked an out-of-scope connection"), { code: "OFFLINE_REVIEW_NETWORK" });
    }
}
const fetchOriginal = globalThis.fetch;
globalThis.fetch = (input, options) => {
    const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
    check(url.hostname, url.port || (url.protocol === "https:" ? 443 : 80));
    return fetchOriginal(input, options);
};
const connectOriginal = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
    const list = Array.isArray(args[0]) ? args[0] : args;
    const options = typeof list[0] === "object" ? list[0] : { port: list[0], host: typeof list[1] === "string" ? list[1] : "localhost" };
    const pipe = options.path ?? (typeof list[0] === "string" && !/^\\d+$/.test(list[0]) ? list[0] : null);
    if (!pipe) check(options.host, options.port);
    return connectOriginal.apply(this, args);
};
process.on("exit", () => {
    if (denied) { console.error("OFFLINE_REVIEW: denied outbound connections:", denied); process.exitCode = 1; }
});
`);

async function run(label, directory, args) {
    console.log(`\n${label}`);
    const child = spawn(process.execPath, ["--import", pathToFileURL(guard).href, ...args], {
        cwd: join(repository, directory), env: environment, shell: false,
        windowsHide: true, stdio: "inherit",
    });
    const code = await new Promise((resolveExit, reject) => {
        child.once("error", reject); child.once("exit", code => resolveExit(code ?? 1));
    });
    console.log(`${label}: exit ${code}`);
    return code;
}

async function frontend(files, namePattern) {
    const options = { run: true, config: false, environment: "jsdom", restoreMocks: true,
        maxWorkers: 1, fileParallelism: false, ...(namePattern ? { testNamePattern: namePattern } : {}) };
    const overrides = { envDir: scratch, cacheDir: join(scratch, "vite-cache") };
    const source = `import { startVitest } from "vitest/node";
const context = await startVitest("test", ${JSON.stringify(files)}, ${JSON.stringify(options)}, ${JSON.stringify(overrides)});
await context?.close();`;
    return run(namePattern ? "Focused stale-link regression probe" : "Existing frontend auth tests", "frontend", ["--input-type=module", "--eval", source]);
}

try {
    if (process.argv.includes("--probe")) {
        const source = await readFile(join(repository, "frontend/tests/auth-context.test.tsx"), "utf8");
        await writeFile(probe, source + `
it("keeps the new workspace when a late linking response belongs to the old session", async () => {
    let finishLink: (value: unknown) => void = () => {};
    mocks.post.mockReturnValue(new Promise(resolve => { finishLink = resolve; }));
    const view = render(tree());
    await act(async () => mocks.requests[0].reject({ isAxiosError: true, response: { status: 409, data: { code: "ACCOUNT_LINK_REQUIRED" } } }));
    fireEvent.click(screen.getByText("Link"));
    mocks.auth.sessionId = "session-fictional-b"; mocks.clerk.session.id = "session-fictional-b";
    view.rerender(tree());
    await act(async () => mocks.requests[1].resolve({ data: { _id: "mongo-fictional-b", name: "Fictional User B", email: "b@example.test" } }));
    expect(screen.getByTestId("status").textContent).toBe("Fictional User B");
    await act(async () => finishLink({ data: { _id: "mongo-fictional-a", name: "Fictional User A", email: "a@example.test" } }));
    expect(screen.getByTestId("status").textContent).toBe("Fictional User B");
});
`, { flag: "wx" });
        ownsProbe = true;
        process.exitCode = await frontend(["tests/login-resilience.review.test.tsx"], "late linking response");
    } else {
        const files = ["tests/clerk-auth.test.mjs", "tests/server-startup.test.mjs"];
        if (process.argv.includes("--focused")) files.push("tests/login-resilience.test.mjs");
        const results = await Promise.all([
            run("Backend auth tests", "backend", ["--import", "tsx", "--test", "--test-concurrency=1", ...files]),
            frontend(["tests/auth-context.test.tsx", "tests/api.test.ts"]),
            run("Frontend source type-check", "frontend", ["node_modules/typescript/bin/tsc", "-p", "tsconfig.app.json", "--noEmit", "--incremental", "--tsBuildInfoFile", join(scratch, "frontend.tsbuildinfo")]),
        ]);
        process.exitCode = results.some(code => code !== 0) ? 1 : 0;
    }
} finally {
    if (ownsProbe) await unlink(probe);
    // Delete only this freshly-created scratch directory, after verifying its real parent.
    const actual = await realpath(scratch);
    if (dirname(actual).toLowerCase() !== (await realpath(workspace)).toLowerCase() || !basename(actual).startsWith(".login-review-")) {
        throw new Error("Refusing to remove a scratch path outside the review workspace");
    }
    await rm(actual, { recursive: true, force: true });
}
