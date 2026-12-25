// Runs the e2e tests against the real `pass` and `gpg`, using a throwaway home folder, key and
// stores. The real ~/.password-store and ~/.gnupg are never used.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

// A short path on purpose: gpg-agent sockets fail when the path is over ~100 characters.
const sandbox = realpathSync(mkdtempSync('/tmp/pwgui-e2e-'));
const home = join(sandbox, 'home');
const defaultStore = join(home, '.password-store');
const customStore = join(sandbox, 'custom-store');

// Built from scratch, so nothing like PASSWORD_STORE_DIR or GNUPGHOME leaks in from the shell.
const env = {
  PATH: process.env.PATH,
  LANG: 'en_US.UTF-8',
  HOME: home,
  GNUPGHOME: join(home, '.gnupg'),
  TMPDIR: sandbox,
  E2E_SANDBOX: sandbox,
  E2E_DEFAULT_STORE: defaultStore,
  E2E_CUSTOM_STORE: customStore,
};

const run = (command, args, extraEnv = {}) =>
  execFileSync(command, args, {
    env: { ...env, ...extraEnv },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

let exitCode = 1;

try {
  mkdirSync(env.GNUPGHOME, { recursive: true, mode: 0o700 });

  const user = 'E2E Test <e2e@example.invalid>';
  run('gpg', ['--batch', '--passphrase', '', '--quick-gen-key', user, 'default', 'default']);
  const keys = run('gpg', ['--list-keys', '--with-colons']);
  const fingerprint = keys.match(/^fpr:+([0-9A-F]+):/m)[1];

  run('pass', ['init', fingerprint]);
  run('pass', ['init', fingerprint], { PASSWORD_STORE_DIR: customStore });

  const jest = join(projectRoot, 'node_modules/jest/bin/jest.js');
  const args = [jest, '--config', 'jest.e2e.config.js', '--runInBand', ...process.argv.slice(2)];
  exitCode =
    spawnSync(process.execPath, args, { cwd: projectRoot, env, stdio: 'inherit' }).status ?? 1;
} catch (error) {
  console.error(
    error.code === 'ENOENT'
      ? `"${error.path}" not found. The e2e tests need pass and GnuPG installed.`
      : error.stderr || error
  );
} finally {
  try {
    run('gpgconf', ['--kill', 'all']);
  } catch {
    // gpg is missing or its agent never started.
  }
  // Only ever the folder mkdtemp created above.
  rmSync(sandbox, { recursive: true, force: true });
}

process.exit(exitCode);
