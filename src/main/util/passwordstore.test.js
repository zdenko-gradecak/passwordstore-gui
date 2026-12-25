const { vol } = require('memfs');
import fs from 'fs';
const { execFile } = require('child_process');
const path = require('path');

const mockedSettingsFileFolder = '/mocked/userData/path';

jest.mock('../util/electronApp.js', () => ({
  getPath: jest.fn().mockReturnValue(mockedSettingsFileFolder),
}));

const {
  getSettingsData,
  saveSettingsData,
  getPasswordStoreEntries,
  getPasswordStoreEntry,
  savePasswordStoreEntry,
  deletePasswordStoreEntry,
} = require('../util/passwordstore.js');

jest.mock('fs', () => require('memfs').fs);

const getMockSettingsFilePath = () => {
  return path.join(mockedSettingsFileFolder, 'settings.json');
};
const getMockedSettingsFileContent = () =>
  JSON.stringify({ path: '/home/fake-user/.password-store' });

describe('getSettingsData', () => {
  afterEach(() => {
    vol.reset();
  });

  test('returns the content of settings file as JSON', async () => {
    vol.fromJSON({
      [getMockSettingsFilePath()]: getMockedSettingsFileContent(),
    });

    const result = await getSettingsData();

    expect(result).toEqual(JSON.parse(getMockedSettingsFileContent()));
  });
});

describe('saveSettingsData', () => {
  beforeEach(() => {
    vol.reset();
  });

  test('should save filtered settings data to a file', async () => {
    // Arrange
    vol.fromJSON({
      [getMockSettingsFilePath()]: getMockedSettingsFileContent(),
    });

    const mockData = { path: '/some/path', invalidKey: 'should be removed' };
    const expectedData = JSON.stringify({ path: '/some/path' }, null, 2);

    // Act
    await saveSettingsData(mockData);

    // Assert
    const savedData = await fs.promises.readFile(getMockSettingsFilePath(), 'utf8');
    expect(savedData).toBe(expectedData);
  });

  test.each([
    ['~', '/home/fake-user'],
    ['~/.password-store', '/home/fake-user/.password-store'],
    ['~other/store', '~other/store'],
    ['/data/~/store', '/data/~/store'],
  ])('should save the path %s as %s', async (entered, saved) => {
    vol.fromJSON({ [getMockSettingsFilePath()]: getMockedSettingsFileContent() });
    const homedir = jest.spyOn(require('os'), 'homedir').mockReturnValue('/home/fake-user');

    await saveSettingsData({ path: entered });
    homedir.mockRestore();

    expect(await getSettingsData()).toEqual({ path: saved });
  });

  test('should throw an error for invalid input', async () => {
    await expect(saveSettingsData(null)).rejects.toThrow(
      'Invalid input: settingsDataToSave must be a valid JSON object'
    );
  });
});

describe('getPasswordStoreEntries', () => {
  afterEach(() => {
    vol.reset();
  });

  test('correctly transfers directory hierarchy to JSON data structure (up to 4 levels of depth)', async () => {
    vol.fromJSON({
      [getMockSettingsFilePath()]: getMockedSettingsFileContent(),
      '/home/fake-user/.password-store/level1/level2/level3/level4/file1.gpg': '',
      '/home/fake-user/.password-store/level1/level2/level3/level4/file2.pgp': '',
      '/home/fake-user/.password-store/level1/level2/level3/level4/file3.asc': '',
    });

    const expectedResult = [
      {
        name: 'level1',
        path: 'level1',
        children: [
          {
            name: 'level2',
            path: 'level1/level2',
            children: [
              {
                name: 'level3',
                path: 'level1/level2/level3',
                children: [
                  {
                    name: 'level4',
                    path: 'level1/level2/level3/level4',
                    children: [
                      { name: 'file1', path: 'level1/level2/level3/level4/file1', children: [] },
                      { name: 'file2', path: 'level1/level2/level3/level4/file2', children: [] },
                      { name: 'file3', path: 'level1/level2/level3/level4/file3', children: [] },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ];

    const result = await getPasswordStoreEntries();
    expect(result).toEqual(expectedResult);
  });

  test('excludes patterns correctly', async () => {
    vol.fromJSON({
      [getMockSettingsFilePath()]: getMockedSettingsFileContent(),
      '/home/fake-user/.password-store/folder1/file1.gpg': '',
      '/home/fake-user/.password-store/folder2/file2.pgp': '',
      '/home/fake-user/.password-store/folder3/file3.asc': '',
      '/home/fake-user/.password-store/folder3/file4.txt': '',
    });

    const expectedResult = [
      {
        name: 'folder1',
        path: 'folder1',
        children: [
          {
            name: 'file1',
            path: 'folder1/file1',
            children: [],
          },
        ],
      },
      {
        name: 'folder2',
        path: 'folder2',
        children: [
          {
            name: 'file2',
            path: 'folder2/file2',
            children: [],
          },
        ],
      },
      {
        name: 'folder3',
        path: 'folder3',
        children: [
          {
            name: 'file3',
            path: 'folder3/file3',
            children: [],
          },
        ],
      },
    ];

    const result = await getPasswordStoreEntries(); // Ensure this is awaited since the implementation is async
    expect(result).toEqual(expectedResult);
  });

  test('returns an empty array for an empty directory', async () => {
    vol.fromJSON({
      [getMockSettingsFilePath()]: getMockedSettingsFileContent(),
      '/home/fake-user/.password-store/empty': {},
    });

    const result = await getPasswordStoreEntries('/empty');
    expect(result).toEqual([]);
  });

  test('handles folder not found (incorrect path) case', async () => {
    vol.fromJSON({
      [getMockSettingsFilePath()]: getMockedSettingsFileContent(),
    });

    await expect(getPasswordStoreEntries('/invalid/path')).rejects.toThrow(
      "ENOENT: no such file or directory, scandir '/home/fake-user/.password-store'"
    );
  });

  test('filters folders and files by given search term', async () => {
    vol.fromJSON({
      [getMockSettingsFilePath()]: getMockedSettingsFileContent(),
      '/home/fake-user/.password-store/Ron/Amazon/aws.gpg': '',
      '/home/fake-user/.password-store/Ron/Google/rons_gmail.gpg': '',
      '/home/fake-user/.password-store/Bob/Google/bobs_gmail.gpg': '',
    });

    // Test filter by folder name
    const expectedResultByFolderName = [
      {
        name: 'Bob',
        path: 'Bob',
        children: [
          {
            name: 'Google',
            path: 'Bob/Google',
            children: [
              {
                name: 'bobs_gmail',
                path: 'Bob/Google/bobs_gmail',
                children: [],
              },
            ],
          },
        ],
      },
      {
        name: 'Ron',
        path: 'Ron',
        children: [
          {
            name: 'Google',
            path: 'Ron/Google',
            children: [
              {
                name: 'rons_gmail',
                path: 'Ron/Google/rons_gmail',
                children: [],
              },
            ],
          },
        ],
      },
    ];

    const resultForSearchByFolderName = await getPasswordStoreEntries('Google');
    expect(resultForSearchByFolderName).toEqual(expectedResultByFolderName);

    // Test filter by file name
    const expectedResultByFileName = [
      {
        name: 'Ron',
        path: 'Ron',
        children: [
          {
            name: 'Amazon',
            path: 'Ron/Amazon',
            children: [
              {
                name: 'aws',
                path: 'Ron/Amazon/aws',
                children: [],
              },
            ],
          },
        ],
      },
    ];

    const resultForSearchByFileName = await getPasswordStoreEntries('aws');
    expect(resultForSearchByFileName).toEqual(expectedResultByFileName);
  });
});

jest.mock('child_process', () => ({
  execFile: jest.fn(),
}));

describe('pass commands', () => {
  const storePath = '/home/fake-user/.password-store';
  // Special characters must reach pass unchanged, because no shell is involved.
  const entryPath = 'Rocketbook("getrocketbook.co.uk") $HOME';
  let stdin;

  const mockPass = ({ error = null, stdout = '', stderr = '' } = {}) => {
    stdin = { on: jest.fn(), end: jest.fn() };
    execFile.mockImplementation((command, args, options, callback) => {
      process.nextTick(callback, error, stdout, stderr);
      return { stdin };
    });
  };

  const expectPassCalledWith = (args) => {
    expect(execFile).toHaveBeenCalledTimes(1);
    expect(execFile).toHaveBeenCalledWith(
      'pass',
      args,
      { env: expect.objectContaining({ PASSWORD_STORE_DIR: storePath }) },
      expect.any(Function)
    );
  };

  beforeEach(() => {
    vol.fromJSON({ [getMockSettingsFilePath()]: getMockedSettingsFileContent() });
  });

  afterEach(() => {
    vol.reset();
    jest.clearAllMocks();
  });

  test('getPasswordStoreEntry shows the entry from the configured store', async () => {
    mockPass({ stdout: 'mocked output' });

    expect(await getPasswordStoreEntry(entryPath)).toBe('mocked output');
    expectPassCalledWith(['show', '--', entryPath]);
  });

  test('deletePasswordStoreEntry removes the entry from the configured store', async () => {
    mockPass({ stdout: 'mocked output' });

    expect(await deletePasswordStoreEntry(entryPath)).toBe('mocked output');
    expectPassCalledWith(['rm', '-f', '--', entryPath]);
  });

  test('savePasswordStoreEntry sends the content through stdin, not in the arguments', async () => {
    mockPass({ stdout: 'mocked output' });
    const content =
      'rocket-password\nSpecial chars: \\n \\\\ \' " & | ; $ ( ) < > * ? [ ] { } ~ !\n';

    expect(await savePasswordStoreEntry(entryPath, content)).toBe('mocked output');
    expectPassCalledWith(['insert', '-m', '-f', '--', entryPath]);
    expect(stdin.end).toHaveBeenCalledWith(content);
  });

  test('savePasswordStoreEntry adds the final newline when it is missing', async () => {
    mockPass();

    await savePasswordStoreEntry(entryPath, 'secret');

    expect(stdin.end).toHaveBeenCalledWith('secret\n');
  });

  test('rejects with stderr when pass fails', async () => {
    mockPass({ error: new Error('error'), stderr: 'error message' });

    await expect(getPasswordStoreEntry(entryPath)).rejects.toBe('error message');
  });

  test('rejects with the error message when pass cannot be started', async () => {
    mockPass({ error: new Error('spawn pass ENOENT') });

    await expect(getPasswordStoreEntry(entryPath)).rejects.toBe('spawn pass ENOENT');
  });

  test.each([
    ['settings file is missing', {}],
    ['path is empty', { [getMockSettingsFilePath()]: JSON.stringify({ path: '' }) }],
  ])('does not run pass when the %s', async (_, files) => {
    vol.reset();
    vol.fromJSON(files);

    await expect(deletePasswordStoreEntry(entryPath)).rejects.toThrow('path is not set');
    expect(execFile).not.toHaveBeenCalled();
  });
});

describe('sandbox mode', () => {
  const sandbox = '/home/fake-user/.passwordstore-gui-dev';
  const settingsWith = (storePath) => ({
    [getMockSettingsFilePath()]: JSON.stringify({ path: storePath }),
  });

  beforeEach(() => {
    process.env.PASSWORDSTORE_GUI_SANDBOX = sandbox;
    vol.fromJSON({
      ...settingsWith(''),
      [`${sandbox}/store/fake.gpg`]: '',
      [`${sandbox}-other/real.gpg`]: '',
      '/home/fake-user/.password-store/real.gpg': '',
    });
    fs.symlinkSync('/home/fake-user/.password-store', `${sandbox}/link`);
  });

  afterEach(() => {
    delete process.env.PASSWORDSTORE_GUI_SANDBOX;
    vol.reset();
    jest.clearAllMocks();
  });

  test('allows a store inside the sandbox', async () => {
    await saveSettingsData({ path: `${sandbox}/store` });

    expect(await getPasswordStoreEntries()).toEqual([{ name: 'fake', path: 'fake', children: [] }]);
  });

  test.each([
    ['the real store', '/home/fake-user/.password-store', 'Sandbox mode'],
    ['a folder with a similar name', `${sandbox}-other`, 'Sandbox mode'],
    ['a path that climbs out', `${sandbox}/store/../../.password-store`, 'Sandbox mode'],
    ['a symlink to the real store', `${sandbox}/link`, 'Sandbox mode'],
    ['a missing folder', '/home/fake-user/missing', 'ENOENT'],
  ])('refuses %s', async (_, storePath, message) => {
    vol.fromJSON(settingsWith(storePath));

    await expect(getPasswordStoreEntries()).rejects.toThrow(message);
    await expect(getPasswordStoreEntry('real')).rejects.toThrow(message);
    await expect(savePasswordStoreEntry('real', 'x')).rejects.toThrow(message);
    await expect(deletePasswordStoreEntry('real')).rejects.toThrow(message);
    expect(execFile).not.toHaveBeenCalled();
  });

  test('does not save a store outside the sandbox in the settings', async () => {
    await saveSettingsData({ path: `${sandbox}/store` });

    await expect(saveSettingsData({ path: '/home/fake-user/.password-store' })).rejects.toThrow(
      'Sandbox mode'
    );
    expect(await getSettingsData()).toEqual({ path: `${sandbox}/store` });
  });
});
