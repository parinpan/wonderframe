---
name: wf-develop
description: Change Wonderframe itself, such as the engine, a capability or a contract. Use before editing engine, library or infra code.
---
# Change the framework

1. Read `docs/architecture.md` and `docs/conventions.md`. Find the layer that owns the change.
2. Make the smallest whole change, with a test that would catch the mistake.
3. Run `npm run check`. Never weaken a boundary test to get something through.
4. Record a design choice in `docs/decisions/` and a shared lesson in `docs/lessons.md`.
