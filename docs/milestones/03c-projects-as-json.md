# Step 3c: a project is JSON

**Built:** `project.json` names every choice and `production.json` holds the shots. A film is no longer a package. `docs/decisions/008-projects-are-json.md` has the reasons.

| Check                                            | Result                                                 |
| ------------------------------------------------ | ------------------------------------------------------ |
| The film in production, two looks, before, after | Same plans and surveys. 9,464 values, no difference    |
| `wf check` after an edit                         | 0.77 s, where the objective is 1 s                     |
| Proof 7, switching between films                 | **passed**, with three planted leaks caught            |
| After one changed word, on battery               | check 0.38 s, storyboard 7.5 s                         |
| After one slower movement, on battery            | storyboard 6.9 s, redrawing only the shot that changed |

**The fresh reviewer said it was not ready,** and was right. 15 of 18 mistakes they planted survived, because finding parts by name was barely tested. Twelve findings, all fixed:

- A key written twice in JSON silently lost one value, so a whole line could vanish. It is now refused.
- `wf check` said "nothing wrong" of a narrator with no directions, and of `lock.constructor`. Neither passes now.
- Proof 7 missed leaks kept in the environment or in a file. Its films are now compared with one made alone, somewhere clean.
- A film could read another film's words through its `language`.
- The rest were unclear errors, a schema that refused some valid films, and old instructions.

**Tests removed, and why**

| Removed                                   | Replaced by                                                      |
| ----------------------------------------- | ---------------------------------------------------------------- |
| Generated names match the assets          | Names are no longer generated; `wf check` compares the real ones |
| A film's misspelled part fails to compile | The same in `wf check`, when you run it, not as you type         |
| A film has no logic in its declaration    | Stricter: a film has no code outside `assets/` and `code/`       |
| `missingChoices`                          | The same cases, against `ProjectSchema`                          |

**Departures:** `renderer` stays singular until layers arrive. A film cannot keep a review of its own, because none has asked. The time after an edited asset is measured in step 4. This part and 3d share one commit, because I began 3d while the review of this one was running.
