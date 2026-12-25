const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const sandbox = process.env.E2E_SANDBOX;
const defaultStore = process.env.E2E_DEFAULT_STORE;
const customStore = process.env.E2E_CUSTOM_STORE;

// These tests delete entries. Refuse to run anywhere but in the sandbox from scripts/test-e2e.mjs.
if (!sandbox?.includes('/pwgui-e2e-') || os.homedir() !== path.join(sandbox, 'home')) {
  throw new Error('Not in the e2e sandbox. Run these tests with "npm run test:e2e".');
}

jest.mock('fix-path', () => ({ __esModule: true, default: () => {} }));
jest.mock('../../src/main/util/electronApp', () => ({ getPath: () => process.env.E2E_SANDBOX }));

const {
  deletePasswordStoreEntry,
  getPasswordStoreEntries,
  getPasswordStoreEntry,
  savePasswordStoreEntry,
  saveSettingsData,
} = require('../../src/main/util/passwordstore');

const pass = (store, args, input) =>
  execFileSync('pass', args, {
    env: { ...process.env, PASSWORD_STORE_DIR: store },
    encoding: 'utf8',
    input,
  });
const seed = (store, entry, content) => pass(store, ['insert', '-m', '-f', entry], content);
const show = (store, entry) => pass(store, ['show', entry]);
const exists = (store, entry) => fs.existsSync(path.join(store, `${entry}.gpg`));

describe('store in the default location', () => {
  beforeEach(() => saveSettingsData({ path: defaultStore }));

  test('lists entries', async () => {
    seed(defaultStore, 'list/entry', 'secret\n');

    const entries = await getPasswordStoreEntries('list/entry');

    expect(entries).toEqual([
      {
        name: 'list',
        path: 'list',
        children: [{ name: 'entry', path: 'list/entry', children: [] }],
      },
    ]);
  });

  test('saves, views and deletes an entry', async () => {
    await savePasswordStoreEntry('crud/entry', "it's $HOME `x`\nuser: me");

    expect(await getPasswordStoreEntry('crud/entry')).toBe("it's $HOME `x`\nuser: me\n");

    await deletePasswordStoreEntry('crud/entry');

    expect(exists(defaultStore, 'crud/entry')).toBe(false);
  });

  test('keeps backslashes when saving', async () => {
    await savePasswordStoreEntry('bug/backslash', 'a\\nb\\\\c');

    expect(show(defaultStore, 'bug/backslash').trimEnd()).toBe('a\\nb\\\\c');
  });

  test('saving unchanged content does not add a blank line', async () => {
    seed(defaultStore, 'bug/newline', 'secret\n');

    await savePasswordStoreEntry('bug/newline', await getPasswordStoreEntry('bug/newline'));

    expect(show(defaultStore, 'bug/newline')).toBe('secret\n');
  });

  test('handles entries named like a pass command or option', async () => {
    for (const name of ['git', '-c']) {
      await savePasswordStoreEntry(name, 'secret');
      expect(await getPasswordStoreEntry(name)).toBe('secret\n');
      await deletePasswordStoreEntry(name);
      expect(exists(defaultStore, name)).toBe(false);
    }
  });
});

describe('store in a custom location', () => {
  beforeEach(async () => {
    seed(defaultStore, 'shared', 'default-secret\n');
    seed(customStore, 'shared', 'custom-secret\n');
    await saveSettingsData({ path: customStore });
  });

  test('views the entry from the custom store', async () => {
    expect(await getPasswordStoreEntry('shared')).toBe('custom-secret\n');
  });

  test('saves to the custom store only', async () => {
    await savePasswordStoreEntry('shared', 'edited');

    expect(show(defaultStore, 'shared')).toBe('default-secret\n');
    expect(show(customStore, 'shared')).toBe('edited\n');
  });

  test('deletes from the custom store only', async () => {
    await deletePasswordStoreEntry('shared');

    expect(exists(defaultStore, 'shared')).toBe(true);
    expect(exists(customStore, 'shared')).toBe(false);
  });
});

test('sandbox mode does not delete from a store outside the sandbox', async () => {
  seed(defaultStore, 'outside', 'secret\n');
  await saveSettingsData({ path: defaultStore });
  process.env.PASSWORDSTORE_GUI_SANDBOX = customStore;

  try {
    await expect(deletePasswordStoreEntry('outside')).rejects.toThrow('Sandbox mode');
  } finally {
    delete process.env.PASSWORDSTORE_GUI_SANDBOX;
  }

  expect(exists(defaultStore, 'outside')).toBe(true);
});
