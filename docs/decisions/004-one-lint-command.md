# 4. One lint command, two linters

`npm run lint` checks every language in the repository. Behind it are Biome (TypeScript, React, JSON, CSS, Markdown) and Ruff (Python).

No single linter we know of covers both TypeScript and Python well. Wrappers that run many linters add a third tool and still need both configurations. Two fast tools behind one command are simpler.

- **Biome, not ESLint with Prettier:** one tool and one file do both jobs, and it does not need the TypeScript compiler's API.
- **Ruff, pinned in `ruff.toml` and run through `uv`:** nothing is installed into Blender's Python. Changing the version means changing it in `package.json` too; Ruff refuses to run if they differ.
- **No Python type checker yet.** Signatures are annotated and Ruff requires it, but nothing verifies them. Blender ships no types for `bpy`, so a checker would mostly see `Any`.
- **Complexity limits:** 12 in TypeScript and 8 in Python.
- **A finished project may opt out** with its own nested configuration, so old work stays as it was.
