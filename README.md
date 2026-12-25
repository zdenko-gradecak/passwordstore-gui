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

#### Linux

```bash
$ npm run build:linux
```

The built file will be saved in `dist` folder

#### macOS

If building on mac OS, the command is:

```bash
$ npm run build:mac
```

However, if you're working on Linux machine, push the commit to the repo where pipeline will build the app and save it
to artifacts from where it can be downloaded.

#### Windows

```bash
$ npm run build:win
```
