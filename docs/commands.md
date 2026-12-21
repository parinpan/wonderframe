# Commands

Run as `npm run wf -- <verb>`. A test compares this table with `engine/cli/src/commands.ts`.

| Verb      | Class   | Claude  | Built |
| --------- | ------- | ------- | ----- |
| `setup`   | offline | denied  | M0    |
| `new`     | offline | allowed | M0    |
| `check`   | offline | allowed | M0    |
| `explain` | offline | allowed | M0    |
| `doctor`  | read    | allowed | M0    |
| `approve` | read    | denied  | M0    |
