import { readFileSync, statSync } from 'node:fs';

const BAD_NAMES = /(^|\/)(\.env(\.(?!example|sample|template)[\w.-]+)?|id_rsa|id_ed25519|[^/]+\.(pem|p12|pfx))$/;

const PATTERNS = {
  'GitHub token': /gh[pousr]_[A-Za-z0-9]{36,}|github_pat_\w{50,}/,
  'AWS key': /AKIA[0-9A-Z]{16}/,
  'OpenAI/Anthropic key': /\bsk-(proj-|ant-)?[A-Za-z0-9_-]{32,}/,
  'Google API key': /AIza[0-9A-Za-z_-]{35}/,
  'Private key': /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
};

export function scan(files) {
  const problems = [];
  for (const file of files) {
    let size;
    try { size = statSync(file).size; } catch { continue; }

    if (BAD_NAMES.test(file)) problems.push(`${file}: sensitive file`);
    if (size > 100 * 1024 * 1024) problems.push(`${file}: over 100 MB`);
    if (size > 1024 * 1024) continue; // don't read big files

    let text;
    try { text = readFileSync(file, 'utf8'); } catch { continue; }
    for (const [label, regex] of Object.entries(PATTERNS)) {
      if (regex.test(text)) problems.push(`${file}: looks like a ${label}`);
    }
  }
  return problems;
}