# passwordstore-gui

Electron + React GUI around [`pass`](https://www.passwordstore.org/). It handles real passwords and
can delete them, so safety comes before speed.

## Always check the work, yours and every subagent's

This is the most important rule here. An AI subagent once wrote a test that ran a real `rsync`
command. It deleted the user's home folder, and the main agent didn't catch it.

**Before running** any test, script or command that you or a subagent wrote or changed:

1. Read all of it, including the helpers it calls. A passing result or a summary is not a review.
2. Find everything that deletes, overwrites, moves or syncs files (`rm`, `rsync`, `mv`, `fs.rm`,
   `pass rm`, ...) and every process it starts.
3. For each one, work out the exact path it will touch, including when a variable is empty or unset.
   Run it only if that path is inside a temporary folder created by that same run.
4. If you can't tell what it will touch, don't run it. Ask the user.

**When you use subagents:**

- Copy this section and "Safety rules" into the brief. Don't assume they have read this file.
- Tell them not to run new or changed code that deletes files or starts processes. They hand it back,
  you review it, and then you run it.
- When they finish, read the full `git diff` and new untracked files yourself, and rerun the checks.
  Their report is a claim, not proof.

**Before saying you are done:** reread your own diff, run the checks below, and tell the user what you
did not verify.

## Safety rules

- Never read, write or delete anything in the real `~/.password-store` or `~/.gnupg`.
- Never run a destructive command for real in a test. Mock it, or use the e2e sandbox.
- Never weaken a guard to make something pass: the `--permission` flags in `npm test`, the
  `child_process` block in `jest.setup.js`, the sandbox checks in `test/e2e`, `dev-sandbox.mjs` and
  `passwordstore.js`, `.claude/settings.json`.
- Never log passwords or put them in command arguments, error messages or fixtures.
- Never build shell command strings. Call `pass` through `runPass` in `passwordstore.js`, which uses
  the configured store, an argument array, and stdin for secrets.

## Commands

- `npm run dev:sandbox`: start the app with a test key, fake passwords and its own settings, kept in
  `~/.passwordstore-gui-dev`. Use this for development. The app refuses any store outside that
  folder (`PASSWORDSTORE_GUI_SANDBOX`, checked in `passwordstore.js`).
- `npm run dev`: start the app with the real key, store and settings, so ask the user first.
- `npm test`: unit tests. One file: `npm test -- src/main/util/passwordstore.test.js`. Don't use
  `npx jest`, which skips the write protection.
- `npm run test:e2e`: backend against real `pass` and `gpg` in a throwaway home folder. Unlike
  `npm test`, nothing stops a bad e2e test from reaching real files, so review changes first.
- `npm run lint` / `npm run format:check`: check only. `lint:fix` and `format` change files.
- `npm run check`: everything above except the `dev` commands, plus the build. It must pass before work is done.

## How it fits together

UI route (`src/renderer/src/routes`) → `window.api` (`src/preload/index.js`) → `ipcMain.handle`
(`src/main/index.js`) → `src/main/util/passwordstore.js` → `pass` command or store folder.

- A new backend call changes all four, plus the `window.api` mock in `jest.setup.js`.
- Routes load and save data through React Router `loader` and `action` functions.
- The list is read directly from the store folder. View, save and delete go through `pass`.
- Build and read entry URLs only with the helpers in `src/renderer/src/util/entryUrl.js`.

## Conventions and gotchas

- Plain JavaScript, Prettier formatting. Unit tests sit next to the code as `*.test.js`.
- A bug fix comes with a test. Use `test.failing` for a known bug you are not fixing yet.
- `fix-path` is ESM-only and starts a login shell, so tests mock it.
- Packaging is configured in `electron-builder.yml`. Don't add a `build` block to `package.json`: it
  would silently replace that whole file.
