import '@testing-library/jest-dom';
import { ipcRenderer } from 'electron';
import { enableFetchMocks } from 'jest-fetch-mock';
import { TextDecoder, TextEncoder } from 'util';

// React Router needs these, but jsdom doesn't provide them.
Object.assign(global, { TextDecoder, TextEncoder });

// mock fetch request (for router)
enableFetchMocks();

// Unit tests must never start a real process. A test that needs child_process has to mock it itself.
jest.mock('child_process', () => {
  const block = (name) => () => {
    throw new Error(`child_process.${name} is blocked in unit tests. Mock it instead.`);
  };
  const names = ['exec', 'execFile', 'execFileSync', 'execSync', 'fork', 'spawn', 'spawnSync'];

  return Object.fromEntries(names.map((name) => [name, block(name)]));
});

// ESM-only, and it starts a login shell on macOS to read $PATH.
jest.mock('fix-path', () => ({ __esModule: true, default: jest.fn() }));

// Mock the IPC Renderer
jest.mock('electron', () => ({
  ipcRenderer: {
    invoke: jest.fn(),
  },
}));

// Mock the contextBridge and expose methods to the window object
window.api = {
  getPasswordStoreEntries: () => ipcRenderer.invoke('get-password-store-entries'),
  getPasswordStoreEntry: async (entryPath) => {
    return await ipcRenderer.invoke('get-password-store-entry', entryPath);
  },
  savePasswordStoreEntry: async (entryPath, content) => {
    return await ipcRenderer.invoke('save-password-store-entry', entryPath, content);
  },
};
