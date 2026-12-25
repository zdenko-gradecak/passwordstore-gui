// Starts the app in development with its own test key, fake passwords and app settings, all kept in
// ~/.passwordstore-gui-dev. The real ~/.gnupg, ~/.password-store and app settings are not used.
// This script never deletes anything. To start over, delete that folder yourself.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const sandbox = join(homedir(), '.passwordstore-gui-dev');
const gnupgHome = join(sandbox, 'gnupg');
const store = join(sandbox, 'store');
const appData = join(sandbox, 'app');
const settingsFile = join(appData, 'settings.json');

// Not a secret: it only protects the test key, so that the passphrase prompt can be tried out.
const TEST_PASSPHRASE = 'test';

const FAKE_ENTRIES = {
  'email/example.com': 'fake-email-password\nuser: test@example.com\n',
  'shopping/example.org': 'fake-shop-password\nuser: test\nurl: https://example.org\n',
  'work/servers/staging': 'fake \\n back\\\\slash $HOME `id` \'"\n',
  wifi: 'fake-wifi-password\n',
};

const env = {
  ...process.env,
  GNUPGHOME: gnupgHome,
  PASSWORD_STORE_DIR: store,
  // Makes the app refuse any store outside this folder, also when it is changed in Settings.
  PASSWORDSTORE_GUI_SANDBOX: sandbox,
};
for (const name of Object.keys(env)) {
  if (name.startsWith('PASSWORD_STORE_') && name !== 'PASSWORD_STORE_DIR') {
    delete env[name];
  }
}

const run = (command, args, input = '') =>
  execFileSync(command, args, { env, input, encoding: 'utf8', stdio: 'pipe' });

// Resolves symlinks, also when the last parts of the path don't exist yet.
const realPath = (path) =>
  existsSync(path)
    ? realpathSync(path)
    : join(realPath(dirname(path)), path.slice(dirname(path).length));

const assertInSandbox = (path, label) => {
  // The sandbox itself must not be a symlink to somewhere else either.
  const root = join(realpathSync(homedir()), '.passwordstore-gui-dev');
  const actual = realPath(resolve(path));

  if (actual !== root && !actual.startsWith(root + sep)) {
    throw new Error(`Refusing to start: the ${label} is ${actual}, which is outside ${root}.`);
  }
};

const assertIsolated = () => {
  assertInSandbox(gnupgHome, 'GnuPG folder');
  assertInSandbox(store, 'password store');
  assertInSandbox(appData, 'app data folder');
  assertInSandbox(settingsFile, 'app settings file');

  if (existsSync(settingsFile)) {
    const { path } = JSON.parse(readFileSync(settingsFile, 'utf8'));
    if (path) {
      assertInSandbox(path, `store path saved in ${settingsFile}`);
    }
  }
};

const findInPath = (command) =>
  (process.env.PATH ?? '')
    .split(delimiter)
    .map((folder) => join(folder, command))
    .find((file) => existsSync(file));

const setUp = () => {
  mkdirSync(gnupgHome, { recursive: true, mode: 0o700 });
  mkdirSync(appData, { recursive: true });

  const agentConfig = join(gnupgHome, 'gpg-agent.conf');
  if (process.platform === 'darwin' && !existsSync(agentConfig)) {
    const pinentry = findInPath('pinentry-mac');
    if (pinentry) {
      writeFileSync(agentConfig, `pinentry-program ${pinentry}\n`);
    } else {
      console.warn(
        'pinentry-mac not found, so viewing entries may fail: brew install pinentry-mac'
      );
    }
  }

  const findKey = () =>
    run('gpg', ['--list-secret-keys', '--with-colons']).match(/^fpr:+([0-9A-F]+):/m)?.[1];

  if (!findKey()) {
    const user = 'Development only <dev@example.invalid>';
    const passphrase = ['--batch', '--pinentry-mode', 'loopback', '--passphrase-fd', '0'];
    run(
      'gpg',
      [...passphrase, '--quick-gen-key', user, 'default', 'default', 'never'],
      TEST_PASSPHRASE
    );
  }

  if (!existsSync(join(store, '.gpg-id'))) {
    run('pass', ['init', findKey()]);
    for (const [entry, content] of Object.entries(FAKE_ENTRIES)) {
      run('pass', ['insert', '-m', '-f', '--', entry], content);
    }
  }

  if (!existsSync(settingsFile)) {
    writeFileSync(settingsFile, JSON.stringify({ path: store }, null, 2));
  }
};

// Only stops the agent of the test key, so the next start asks for the passphrase again.
const stopAgent = () => run('gpgconf', ['--kill', 'gpg-agent']);

try {
  assertIsolated();
  setUp();
  assertIsolated();
  stopAgent();
} catch (error) {
  console.error(
    error.code === 'ENOENT' && error.path
      ? `"${error.path}" not found. The sandbox needs pass and GnuPG installed.`
      : error.stderr || error.message
  );
  process.exit(1);
}

console.log(`Sandbox: ${sandbox}\nPassphrase of the test key: ${TEST_PASSPHRASE}\n`);

const electronVite = join(projectRoot, 'node_modules/electron-vite/bin/electron-vite.js');
const args = [electronVite, 'dev', '--', `--user-data-dir=${appData}`, ...process.argv.slice(2)];
const app = spawn(process.execPath, args, { cwd: projectRoot, env, stdio: 'inherit' });

// On Ctrl+C, kill or a closed terminal: close the app, stay alive until it has closed, then clean up.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => app.kill());
}
app.on('exit', (code) => {
  stopAgent();
  process.exit(code ?? 0);
});
