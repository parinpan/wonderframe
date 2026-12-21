# Wonderframe

A portable video production engine. Orchestration runs on macOS or Linux; rendering (from M1) runs on a rented GPU.

Needs Node 24 or newer, Git, the OpenSSH client and `tar`.

```
npm ci
node tools/gitleaks.mjs install
npm run wf -- setup     # in your own terminal; offline, no account or key
npm run wf -- doctor
```
