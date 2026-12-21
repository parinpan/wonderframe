# Conventions

- TypeScript, strict. Zod for anything a person writes. Format with `npm run format`.
- Files are written only by `engine/cli/src/write.ts`; programs are started only by `engine/cli/src/spawn.ts`.
- OS branches only under `engine/cli/src/platform/`.
- Money is whole cents and time whole seconds, rounded up.
- Errors are `WfError` with a registered `WF-E-*` code.
