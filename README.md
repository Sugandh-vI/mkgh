# mkgh

Create a GitHub repo and push your project with one command.

## Install
Needs Node 18+ and Git.

**Install globally** (with `-g`), so `mkgh` works in every project folder:

```bash
npm i -g @sugandh_vi/mkgh
mkgh login
```

You log in only once per computer. A global install is required because `git push` relies on the `mkgh` command being available.

If you see `EACCES: permission denied`, check the fix at the bottom of this page.

## Use
Run inside your project folder.

```bash
mkgh                      # asks for a name, PUBLIC repo
mkgh my-app --private     # private repo
mkgh my-app --yes         # no questions (still public)
mkgh whoami
mkgh logout
```

After that, `git push` and `git pull` work as usual.

## Security
- mkgh asks GitHub for the `repo` and `workflow` permissions.
- Your login token is stored in `~/.config/mkgh/auth.json`.
- The secret scan catches common keys only and doesn't check old commits.

## "EACCES: permission denied" while installing (Mac/Linux)

```bash
mkdir -p ~/.npm-global
npm config set prefix ~/.npm-global
echo 'export PATH="$HOME/.npm-global/bin:$PATH"' >> ~/.bash_profile
source ~/.bash_profile
```

On zsh, use `~/.zshrc` instead of `~/.bash_profile`. Then install again.