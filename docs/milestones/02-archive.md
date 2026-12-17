# Step 2: archive the first engine and its films

**Built:** one folder outside the repository, 1.8 GB, that restores the finished films and everything that made them with a single script. It holds Git history, source, plates, films, the first voice take, Node, npm packages, the browser, Blender and a recovery guide. It is read-only, in [BagIt](https://www.rfc-editor.org/rfc/rfc8493) layout with SHA-512 checksums. It has no key in it.

## The restore test

Done with the network blocked, and this repository, Homebrew, the npm cache and the installed Blender unreadable.

| Check                                    | Result                      |
| ---------------------------------------- | --------------------------- |
| Archive checksums                        | All match                   |
| The 794 protected files, after unpacking | All match                   |
| The first engine's own tests and types   | 41 pass, types clean        |
| A still from each film, against today's  | Identical                   |
| A final Blender frame, against its plate | 66.6 dB, where 60 is needed |
| Both films, played from start to end     | No errors                   |

**The first attempt did not count.** My network block was too loose, so the network was on. I fixed the rule, proved that it blocks, and ran everything again.

## Status

Proof 13: **passed** with a local restore. **Deferred to step 10:** a restore from independent storage.

**Not verified:** another Mac, or another version of macOS. **Risk:** the only copy is on the same disk as the originals until the owner connects a drive. **Departures:** none. The one download was Node, from nodejs.org, checked against its published checksum.
