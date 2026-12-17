# Step 3f: a preview of the film itself

**Built:** `wf preview` opens at once with whatever was drawn before, follows every edit, and draws what is missing in the background. Everything it shows comes from the same compiled film as a final, and every picture that is not the film's own says so. `docs/decisions/011-a-preview-of-the-film-itself.md` has the reasons and the alternatives.

| Check                                                             | Result                                                                            |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| The whole suite, with the proofs that render                      | 392 quick tests and 23 of 23 proofs, exit code 0. 794 finished files as they were |
| Opened with nothing drawn: the page answers, the first 3D picture | 2.3 s, 4.5 s. The objective is 10 s                                               |
| A word changed: shown                                             | 0.8 s. The objective is 2 s                                                       |
| A drawing moved away in a real preview, then put back             | It said so, kept the film, and recovered by itself                                |
| A second film previewed while the first is open                   | Each has its own window, and its own address                                      |
| Both told to stop                                                 | Nothing was left running                                                          |

**The fresh reviewer said it was not ready,** with 12 confirmed bugs, and 25 of their 39 planted mistakes survived. Every one of those 25 is now caught, and so are eight more. The bugs, each fixed with a test:

- **Moving a drawing away ended the preview and left its server running.** The next preview then showed the wrong film, and said nothing.
- **A wrong picture was not marked:** a drawing that moves with a 3D part that nobody had measured yet.
- **A slow older version could land on a newer one,** and stay.
- **Edits did not stop measuring,** so five quick edits left twelve Blenders running.
- **Messages were false or hidden:** a failure to draw was called a mistake in the last edit, and took the place of every other problem.
- **A new recording was not heard** until the playhead left the shot, because its name had not changed.
- **A renderer that cannot say what it keeps never showed anything.**
- **One failure to show stopped all later updates.**

My own new test found one more: if the first showing after an edit failed, that edit was never shown.

**One mistake of mine:** the commit before this one's fixes, `a7e4886`, went in while nine proofs failed, because I read the result of a piped command. `0ee1112` repaired them.

**Tests:** none removed. The wording of two messages changed, and the tests with them.

**Limits**

- Remotion's window says nothing while a shot's first pictures are drawn, apart from the marks.
- Every edit reads all kept pictures again, to be sure they are intact. That took 0.8 s in all for a film of 18 seconds. A 90-second film was not measured.
- Not checked: hearing the sound, a full disk while a preview is open, and any computer but this Mac.

**Departures:** the plan calls the marker "out of date". It has four wordings, because "nearest picture", "no picture yet" and "moves with something not measured yet" mean different things to whoever is looking.
