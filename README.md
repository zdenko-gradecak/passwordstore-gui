# passwordstore-gui

An Electron application with React

## Recommended IDE Setup

- [VSCode](https://code.visualstudio.com/) + [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint) + [Prettier](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode)

## Requirements

- Node.js, version in `.nvmrc`
- [pass](https://www.passwordstore.org/) and GnuPG
  - macOS: `brew install pass gnupg`
  - Debian/Ubuntu: `sudo apt install pass gnupg`

## Project Setup

### Install

```bash
$ npm install
```

### Development

```bash
$ npm run dev:sandbox
```

This starts the app with a test key, fake passwords and its own settings, so your real passwords
aren't used. The passphrase of the test key is `test`. On macOS, install the passphrase window first:
`brew install pinentry-mac`.

Everything is kept in `~/.passwordstore-gui-dev`. To start over, delete that folder.

`npm run dev` starts the app with your real key, password store and settings instead.

### Tests

```bash
$ npm run test
```

`npm test` can't start processes or write outside its cache folder. To test against the real `pass`
in a throwaway store, run `npm run test:e2e`. To run every check, run `npm run check`.

### Build

```bash
$ npm run build:mac
$ npm run build:linux
$ npm run build:win
```

The files are saved in the `dist` folder. Windows is not tested or released.

### Release

1. Run `npm version patch` (or `minor` or `major`) on `master`. It updates the version and creates a tag.
2. Run `git push --follow-tags`.
3. GitHub Actions runs all checks, builds the Linux and macOS files and creates a **draft** release.
4. Check the files, then publish the draft on GitHub.

To only build the files, start the "Release" workflow by hand on GitHub and download them from the run.

The macOS app is not signed with an Apple developer certificate, so macOS blocks it the first time.
To allow it, open System Settings → Privacy & Security and choose "Open Anyway".
