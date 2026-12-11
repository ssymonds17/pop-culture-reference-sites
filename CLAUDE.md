# pop-culture-reference-sites

Each app is a separate npm project with its own `package.json`. Run each command from its app folder.

- Base branch: `main`.
- Node 24 (see `.nvmrc`).
- Run `npm ci` in the app folder before you run a command. If you do not run `npm ci`, `npx` asks before it downloads a package.

## Apps

- `film`: the Next.js site for films.
- `film-api`: the Lambdas and the CDK stack for the film site. `film-api/scripts/` contains Node scripts with `node --test` tests.
- `music`: the Next.js site for music.
- `music-api`: the Lambdas and the CDK stack for the music site.
- `populate-music-db`: Node scripts that fill and update the music database.

## Commands

A file argument is relative to the app folder. "none" means that the app has no such command.

| App | One test file | All tests | Typecheck | Lint |
| --- | --- | --- | --- | --- |
| `film` | `npx jest <file>` | `npm test` | `npx tsc --noEmit` | `npm run lint` |
| `film-api` | `npx jest <file>` | `npm test` | `npx tsc --noEmit` | none |
| `film-api` integration | `npx jest -c jest.int.config.js <file>` | `npm run test:int` | `npx tsc --noEmit` | none |
| `film-api` scripts | `node --test <file>` | `npm run test:scripts` | none | none |
| `music` | none | none | `npx tsc --noEmit` | `npm run lint` |
| `music-api` | `npx jest <file>` | `npm test` | `npx tsc --noEmit` | none |
| `populate-music-db` | none | none | none | none |
