import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const CLIENT_ID = "Ov23liPZQoAfL3gt7i49";
const DIR = join(homedir(), ".config", "mkgh");
const FILE = join(DIR, "auth.json");

async function post(url, data) {
  const res = await fetch(url, {
    method: "POST",
    headers: { Accept: "application/json" },
    body: new URLSearchParams(data),
  });
  return res.json();
}

function openBrowser(url) {
  const [cmd, args] =
    process.platform === "darwin"
      ? ["open", [url]]
      : process.platform === "win32"
      ? ["cmd", ["/c", "start", "", url]]
      : ["xdg-open", [url]];
  // if it fails, the user can still open the printed link
  spawn(cmd, args, { stdio: "ignore" }).on("error", () => {});
}

async function saveTokens(t) {
  await mkdir(DIR, { recursive: true, mode: 0o700 });
  await writeFile(
    FILE,
    JSON.stringify({
      token: t.access_token,
      refresh: t.refresh_token,
      expiresAt: t.expires_in ? Date.now() + t.expires_in * 1000 : null,
    }),
    { mode: 0o600 }
  );
}

export async function getToken() {
  let saved;
  try {
    saved = JSON.parse(await readFile(FILE, "utf8"));
  } catch {
    return null;
  }
  // still valid for more than a minute
  if (!saved.expiresAt || saved.expiresAt - Date.now() > 60_000)
    return saved.token;

  const t = await post("https://github.com/login/oauth/access_token", {
    client_id: CLIENT_ID,
    grant_type: "refresh_token",
    refresh_token: saved.refresh,
  });
  if (!t.access_token) throw new Error("Session expired. Run: mkgh login");
  await saveTokens(t);
  return t.access_token;
}

export async function getUser(token) {
  const res = await fetch("https://api.github.com/user", {
    headers: { Authorization: `Bearer ${token}`, "User-Agent": "mkgh" },
  });
  if (!res.ok) throw new Error("Session invalid. Run: mkgh login");
  return res.json();
}

export async function login() {
  // 1. ask GitHub for a code
  const code = await post("https://github.com/login/device/code", {
    client_id: CLIENT_ID,
    scope: "repo workflow",
  });
  if (!code.device_code) throw new Error(code.error_description || code.error);

  console.log(`Open ${code.verification_uri} and enter: ${code.user_code}`);
  openBrowser(code.verification_uri);

  // 2. keep asking until the user approves
  let interval = code.interval;
  const deadline = Date.now() + code.expires_in * 1000;

  while (Date.now() < deadline) {
    await sleep(interval * 1000);
    const result = await post("https://github.com/login/oauth/access_token", {
      client_id: CLIENT_ID,
      device_code: code.device_code,
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
    });

    if (result.access_token) {
      // 3. save both tokens, readable only by this user (macOS/Linux)
      await saveTokens(result);
      const user = await getUser(result.access_token);
      console.log(`Logged in as ${user.login}`);
      return;
    }
    if (result.error === "slow_down") interval += 5;
    else if (result.error !== "authorization_pending") {
      throw new Error(result.error_description || result.error);
    }
  }
  throw new Error("Code expired. Run: mkgh login");
}

export async function whoami() {
  const token = await getToken();
  if (!token) return console.log("Not logged in. Run: mkgh login");
  console.log((await getUser(token)).login);
}

export async function logout() {
  await rm(FILE, { force: true });
  console.log("Logged out.");
}