---
name: wf-review
description: Review a production or a change before it is called finished.
---
# Review

1. `npm run wf -- check <project>` and `npm run wf -- doctor`.
2. Check that nothing leaked between layers, and that every value `npm run wf -- explain <project>` lists was chosen.
3. Say what you did not or could not verify.
