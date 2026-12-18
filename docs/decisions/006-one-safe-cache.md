# 6. One safe cache, for every renderer

**Before:** each renderer kept its own files, and three faults were reproduced on purpose. An edit during a render stored the wrong picture under a valid key. An empty file counted as a finished frame. Two commands at once broke each other.

**Now:** `engine/cache`. A renderer says what it wants and how to make it. The cache returns a private folder with every file whole, making only what is missing.

## How it stays right

- **Inputs are copied first.** Keys are worked out from a command's private, read-only copies, imports are followed through them, and Blender is given nothing else: not the person's own settings, nor the shell's environment. If a part opens a file that was not declared, anywhere on the disk, the render stops. Blender's importers read files unseen, so a part that calls one is refused.
- **A stored file carries its own hash in its name**, such as `0012-<sha256>.png`. One rename publishes the file and its proof together. Every file is checked before use. A damaged one is named and made again.
- **A lock saves work, and correctness never depends on it.** The operating system releases it when a process dies. Locks stay on the computer itself, so two computers sharing a cache on a network drive may draw the same frame twice, but never a wrong one.
- **What a command is using stays whole**, through hard links, or copies where a disk has none, even if the cache is emptied meanwhile.
- **Films and stills are delivered by a rename**, so a stopped command never leaves half a film under a finished name. What a killed command leaves behind is removed a day later.

## Considered

- **[cacache](https://github.com/npm/cacache), npm's cache:** checks contents, but has no way for one command to wait for another's work, and Remotion needs files under plain names. Both would still be ours to write.
- **A lock with a process number and signs of life**, as first planned. Process numbers are reused, and a sleeping laptop looks dead. Node's built-in SQLite gives a lock that the system cleans up itself. Nothing is stored in it.
- **A separate file for each hash.** Two steps to publish, so two ways to be interrupted.
- **Instant copies on every disk.** Node asks for them, and Linux can give them. On macOS, Node 26 makes a real copy: 95 ms for 190 MB, where `cp -c` takes 3 ms. Not worth a special case yet.

## Measured, on battery

| Job                       | Before       | After        |
| ------------------------- | ------------ | ------------ |
| Survey, cold / warm       | 3.9 / 0.01 s | 4.0 / 0.01 s |
| Storyboard, cold          | 15.9 s       | 15.6 s       |
| Storyboard, warm          | 2.1 s        | 2.1 s        |
| Storyboard, one more word | 8.3 s        | 8.1 s        |

The first version made a warm storyboard take 5.2 s, because Remotion caches a bundle by the path of its entry file and each command now has a folder of its own. The entry file no longer contains the film, so the same skin always gives the same file.

## Cost

Every wanted file is hashed on every command: 2,000 files of 4 GB took 1.9 s.

## Proof

`engine/cache/test` breaks the cache in separate processes, with kills. `test/proofs/09-breaking-cache.slow.ts` does it with the real renderer: an edit at seven moments, with and without a kill, two commands at once, and a full disk. A fresh reviewer then found nine more ways to break it, such as a colour setting in the shell and a stray `.DS_Store`. Each is fixed and has a test.

**Not tested:** a real network drive, Linux, Windows, and a loss of power.

**Since:** `wf cache --keep` trims every film's cache together (decision 16), and a final checks its lock before drawing and again before publishing (decision 14). Nothing trims the cache by itself.
