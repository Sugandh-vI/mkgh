#!/usr/bin/env node
import { login, logout, whoami } from "../src/auth.js";
import { create, credential } from "../src/repo.js";

const args = process.argv.slice(2);
const commands = {
  login,
  logout,
  whoami,
  credential: () => credential(args[1]),
};

commands.help = () => console.log('Usage: mkgh [name] [--private] [--yes]\n       mkgh login | whoami | logout');

try {
  if (Object.hasOwn(commands, args[0])) {
    await commands[args[0]]();
  } else if (
    args.some((a) => a.startsWith("-") && !["--private", "--yes"].includes(a))
  ) {
    console.log(
      "Usage: mkgh [name] [--private] [--yes]\n       mkgh login | whoami | logout"
    );
  } else {
    await create({
      name: args.find((a) => !a.startsWith("-")),
      isPublic: !args.includes("--private"),
      yes: args.includes("--yes"),
    });
  }
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
