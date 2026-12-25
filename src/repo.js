import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, appendFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename } from "node:path";
import { createInterface } from "node:readline/promises";
import { getToken, getUser } from "./auth.js";
import { scan } from "./scan.js";

function git(args, show = false) {
  const r = spawnSync("git", args, {
    encoding: "utf8",
    maxBuffer: 50 * 1024 * 1024,
    stdio: show ? "inherit" : "pipe",
  });
  if (r.error)
    throw new Error("Git not found. Install it from https://git-scm.com");
  return { ok: r.status === 0, out: (r.stdout || "").trim() };
}

function must(args, show) {
  if (!git(args, show).ok) throw new Error(`Failed: git ${args.join(" ")}`);
}

function updateGitignore() {
  const wanted = [
    ".env",
    ".env.*",
    "!.env.example",
    "node_modules/",
    ".venv/",
    "__pycache__/",
    ".DS_Store",
  ];
  const current = existsSync(".gitignore")
    ? readFileSync(".gitignore", "utf8")
    : "";
  const have = current.split(/\r?\n/);
  const missing = wanted.filter((line) => !have.includes(line));
  if (missing.length) appendFileSync(".gitignore", `\n${missing.join("\n")}\n`);
}

export async function create({ name, isPublic, yes }) {
  if (process.cwd() === homedir())
    throw new Error("Don't run mkgh in your home folder.");
  const token = await getToken();
  if (!token) throw new Error("Not logged in. Run: mkgh login");

  if (!existsSync(".git")) {
    if (git(["rev-parse", "--git-dir"]).ok)
      throw new Error("This folder is inside another Git repo.");
    must(["init", "-b", "main"]);
  }
  if (git(["remote", "get-url", "origin"]).ok) {
    throw new Error("This project already has a remote. Use git push.");
  }

  updateGitignore();
  const files = git([
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
  ])
    .out.split("\0")
    .filter(Boolean);

  const problems = scan(files);
  if (problems.length) {
    throw new Error(
      `Stopped, nothing was uploaded:\n  ${problems.join("\n  ")}`
    );
  }

  const folder = basename(process.cwd());
  const rl = yes
    ? null
    : createInterface({ input: process.stdin, output: process.stdout });

  // ask for a name only if none was typed in the command
  let wanted = name;
  if (!wanted && rl)
    wanted = (await rl.question(`Repo name (${folder}): `)).trim();
  const repo = (wanted || folder).replace(/[^\w.-]+/g, "-");

  const visibility = isPublic ? "PUBLIC" : "private";
  const warning = isPublic ? " (anyone can see it)" : "";
  console.log(
    `${files.length} files -> ${visibility} repo "${repo}"${warning}`
  );
  console.log(
    files
      .slice(0, 15)
      .map((f) => `  ${f}`)
      .join("\n")
  );
  if (files.length > 15) console.log(`  ...and ${files.length - 15} more`);

  if (rl) {
    const answer = await rl.question("Continue? (y/N) ");
    rl.close();
    if (answer.trim().toLowerCase() !== "y") return console.log("Cancelled.");
  }

  const user = await getUser(token);
  if (!git(["config", "user.name"]).ok)
    must(["config", "user.name", user.name || user.login]);
  if (!git(["config", "user.email"]).ok) {
    must([
      "config",
      "user.email",
      `${user.id}+${user.login}@users.noreply.github.com`,
    ]);
  }

  must(["add", "-A"]);
  if (!git(["diff", "--cached", "--quiet"]).ok)
    must(["commit", "-m", "Initial commit"], true);

  const res = await fetch("https://api.github.com/user/repos", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "User-Agent": "mkgh" },
    body: JSON.stringify({ name: repo, private: !isPublic }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.errors?.[0]?.message || data.message);

  must(["remote", "add", "origin", data.clone_url]);

  // make plain `git push` use the mkgh login, for this repo only
  const key = "credential.https://github.com.helper";
  must(["config", "--replace-all", key, ""]);
  must(["config", "--add", key, "!mkgh credential"]);

  must(["push", "-u", "origin", "HEAD"], true);
  console.log(`Done: ${data.html_url}`);
}

// Git calls this when it needs a password
export async function credential(action) {
  if (action !== "get") return;
  const token = await getToken();
  if (token)
    process.stdout.write(`username=x-access-token\npassword=${token}\n`);
}
