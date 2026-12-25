import { getPath } from './electronApp';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');

(async () => {
  if (os.platform() === 'darwin') {
    const fixPath = (await import('fix-path')).default;
    fixPath();
  }
})();

const getSettingsData = async () => {
  const settingsFilePath = getSettingsFilePath();

  try {
    await fs.promises.access(settingsFilePath);
    const fileContents = await fs.promises.readFile(settingsFilePath, 'utf8');

    return JSON.parse(fileContents);
  } catch (error) {
    console.error('Error in getSettingsData:', error);
    if (error.code === 'ENOENT') {
      return { path: '' };
    }
    throw error;
  }
};

const saveSettingsData = async (settingsDataToSave) => {
  const allowedKeys = ['path'];
  const settingsFilePath = getSettingsFilePath();

  try {
    // Validate that the input is a valid JSON object
    if (typeof settingsDataToSave !== 'object' || settingsDataToSave === null) {
      throw new Error('Invalid input: settingsDataToSave must be a valid JSON object');
    }

    // Filter the input to only include allowed keys
    const filteredSettingsData = Object.keys(settingsDataToSave)
      .filter((key) => allowedKeys.includes(key))
      .reduce((obj, key) => {
        obj[key] = settingsDataToSave[key];
        return obj;
      }, {});

    const jsonData = JSON.stringify(filteredSettingsData, null, 2);

    await fs.promises.writeFile(settingsFilePath, jsonData, 'utf8');
  } catch (error) {
    console.error('Error saving settings data:', error);
    throw error;
  }
};

const filterDirectoryStructure = (structure, query) => {
  const lowerCaseQuery = query.toLowerCase();

  return structure
    .map((item) => {
      const lowerCasePath = item.path.toLowerCase();

      if (lowerCasePath.includes(lowerCaseQuery)) {
        // If the current item's path includes the query, include the item
        return {
          ...item,
          // Recursively filter the children
          children: filterDirectoryStructure(item.children, lowerCaseQuery),
        };
      } else {
        // Recursively filter the children
        const filteredChildren = filterDirectoryStructure(item.children, lowerCaseQuery);
        if (filteredChildren.length > 0) {
          // If any children match the query, include the item with the filtered children
          return {
            ...item,
            children: filteredChildren,
          };
        }
      }
      // Exclude the item if neither it nor its children match the query
      return null;
    })
    .filter((item) => item !== null); // Filter out null items and cast to DirectoryStructure
};

const getPasswordStoreEntries = async (query) => {
  const dirPath = await getApplicationDataPath();
  const excludePatterns = [/^\./];

  const directoryStructure = readDirectoryStructure(dirPath, excludePatterns);

  if (!query) {
    return directoryStructure;
  }

  return filterDirectoryStructure(directoryStructure, query);
};

// Runs `pass` on the configured store. There is no shell in between, so arguments need no escaping.
// Secrets go in through `input` (stdin), because other processes can read command arguments.
const runPass = async (args, input = '') => {
  const storePath = await getApplicationDataPath();
  const options = { env: { ...process.env, PASSWORD_STORE_DIR: storePath } };

  return new Promise((resolve, reject) => {
    const child = execFile('pass', args, options, (error, stdout, stderr) => {
      if (error) {
        return reject(stderr || error.message);
      }
      resolve(stdout);
    });

    // If pass exits before reading its input, the callback above reports why.
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
};

const getPasswordStoreEntry = async (entryPath) => {
  return runPass(['show', '--', entryPath]);
};

const savePasswordStoreEntry = async (entryPath, content) => {
  const contentWithNewline = content.endsWith('\n') ? content : `${content}\n`;

  return runPass(['insert', '-m', '-f', '--', entryPath], contentWithNewline);
};

const deletePasswordStoreEntry = async (entryPath) => {
  return runPass(['rm', '-f', '--', entryPath]);
};

const getSettingsFilePath = () => {
  const userDataPath = getPath('userData');

  return path.join(userDataPath, 'settings.json');
};

const getApplicationDataPath = async () => {
  const settingsData = await getSettingsData();

  // Without a path, pass would silently use its own default store.
  if (!settingsData.path) {
    throw new Error('Password store path is not set. Add it in Settings.');
  }

  return settingsData.path;
};

const readDirectoryStructure = (dirPath, excludePatterns = [], currentPath = '') => {
  const result = [];

  const items = fs.readdirSync(dirPath);
  items.forEach((item) => {
    if (excludePatterns.some((pattern) => pattern.test(item))) {
      return;
    }

    const fullPath = path.join(dirPath, item);
    const itemPath = path.join(currentPath, item);
    const stats = fs.statSync(fullPath);

    if (stats.isDirectory()) {
      result.push({
        name: item,
        path: itemPath,
        children: readDirectoryStructure(fullPath, excludePatterns, itemPath),
      });

      return;
    }

    if (stats.isFile()) {
      const ext = path.extname(item).toLowerCase();
      if (ext === '.gpg' || ext === '.pgp' || ext === '.asc') {
        const nameWithoutExtension = removeFileExtension(item);
        const itemPathWithoutExtension = removeFileExtension(itemPath);
        result.push({
          name: nameWithoutExtension,
          path: itemPathWithoutExtension,
          children: [],
        });
      }
    }
  });

  return result;
};

const removeFileExtension = (fileName) => {
  return fileName.replace(/^(.*?)(\.[^.]*$|$)/, '$1');
};

export {
  getSettingsData,
  saveSettingsData,
  getPasswordStoreEntries,
  getPasswordStoreEntry,
  savePasswordStoreEntry,
  deletePasswordStoreEntry,
};
