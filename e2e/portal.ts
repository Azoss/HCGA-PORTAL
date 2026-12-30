/** Starts the built portal with its own throwaway database, and drives it with agent-browser. */
import { existsSync, rmSync } from "node:fs";
import { $, sleep, spawn } from "bun";

export const URL_ROOT = "http://localhost:3100";
const STATE = ".wrangler/e2e";
const PREINSTALLED_BROWSER = "/opt/pw-browsers/chromium";
const PIN = "246810";

export async function startPortal() {
  rmSync(STATE, { force: true, recursive: true });
  await $`bunx wrangler d1 migrations apply DB --local --persist-to ${STATE}`.quiet();
  await $`bun scripts/seed-demo.ts`.quiet();
  await $`bunx wrangler d1 execute DB --local --persist-to ${STATE} --file seed/local.sql`.quiet();
  const server = spawn(
    ["bunx", "vite", "preview", "--port", "3100", "--strictPort"],
    {
      env: { ...process.env, PORTAL_STATE: STATE },
      stderr: "ignore",
      stdout: "ignore",
    }
  );
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) {
      throw new Error("The portal stopped. Is port 3100 already in use?");
    }
    const ready = await fetch(`${URL_ROOT}/login`).catch(() => null);
    if (ready?.ok) {
      return server;
    }
    await sleep(500);
  }
  throw new Error("The portal did not start.");
}

/** Runs the hourly job as if it were this many days from now. */
export const runHousekeepingIn = async (days: number) => {
  const response = await fetch(
    `${URL_ROOT}/cdn-cgi/local/explorer/api/local/scheduled?worker=hcga-portal`,
    {
      body: JSON.stringify({
        cron: "0 * * * *",
        scheduled_time: Date.now() + days * 24 * 60 * 60 * 1000,
      }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    }
  );
  if (!response.ok) {
    throw new Error(`Housekeeping failed: ${await response.text()}`);
  }
};

/** One person with their own browser. */
export class Person {
  readonly nrp: string;
  private readonly session: string;

  constructor(nrp: string) {
    this.nrp = nrp;
    this.session = `hcga-e2e-${nrp}`;
  }

  async run(...args: string[]) {
    const { exitCode, stderr, stdout } =
      await $`bunx agent-browser --session ${this.session} ${args}`
        .env({
          ...process.env,
          AGENT_BROWSER_DEFAULT_TIMEOUT: "10000",
          ...(existsSync(PREINSTALLED_BROWSER) && {
            AGENT_BROWSER_EXECUTABLE_PATH: PREINSTALLED_BROWSER,
          }),
        })
        .quiet()
        .nothrow();
    if (exitCode !== 0) {
      await $`bunx agent-browser --session ${this.session} screenshot e2e/output/failure-${this.nrp}.png`
        .quiet()
        .nothrow();
      const page =
        await $`bunx agent-browser --session ${this.session} get text body`
          .quiet()
          .nothrow();
      throw new Error(
        `${this.nrp}: ${args.join(" ")}\n${stderr}${stdout}\nPage says:\n${page.stdout}`
      );
    }
    return stdout.toString().trim();
  }

  open(path: string) {
    return this.run("open", `${URL_ROOT}${path}`);
  }
  async signIn(pin = PIN) {
    await this.open("/login");
    await this.fill("NRP", this.nrp);
    await this.fill("PIN", pin);
    await this.click("Sign in");
  }
  /** Signs in and waits for the home page. */
  async arrive(pin = PIN) {
    await this.signIn(pin);
    await this.see("What do you need today?");
    return this;
  }
  fill(label: string, value: string) {
    return this.run("find", "label", label, "fill", value, "--exact");
  }
  click(name: string, role = "button") {
    return this.run("find", "role", role, "click", "--name", name, "--exact");
  }
  async choose(label: string, option: string) {
    // A closed select reads as its label followed by its value.
    await this.run("find", "role", "combobox", "click", "--name", `${label} `);
    await this.run("find", "role", "option", "click", "--name", option);
  }
  see(text: string) {
    return this.run("wait", "--text", text);
  }
  text() {
    return this.run("get", "text", "body");
  }
  /** Evaluates an expression in the page and returns its JSON value. */
  async evaluate<Value>(expression: string): Promise<Value> {
    return JSON.parse(await this.run("eval", expression)) as Value;
  }
  /** The HTTP status this person gets for a path. */
  status(path: string) {
    return this.evaluate<number>(`fetch("${path}").then((r) => r.status)`);
  }
  async requestNumber() {
    await this.run("wait", "--url", "**/requests/*-*");
    const url = await this.run("get", "url");
    return url.split("/").at(-1) ?? "";
  }
  leave() {
    return this.run("close");
  }
}
