# Building the add-on (for Mozilla reviewers)

Requirements: any OS, Node.js 22 or newer, npm 10 or newer.

```sh
npm ci
WXT_APP_URL=https://telejam.tv npm run zip -w apps/extension
```

Windows (PowerShell): `$env:WXT_APP_URL="https://telejam.tv"; npm run zip -w apps/extension`

Result: `apps/extension/.output/telejam-firefox.zip`. Unpacked files are in `apps/extension/.output/firefox-mv2`.

The add-on is written in TypeScript and React and bundled with [WXT](https://wxt.dev) (Vite). There is no remote code. Full source: https://github.com/Drnknnn/telejam (AGPL-3.0).

- `apps/extension/entrypoints`: background, content scripts, popup, sidebar
- `packages/shared`: sync logic, messages and UI shared with the website
