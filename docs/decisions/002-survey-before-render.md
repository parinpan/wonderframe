# 2. Look through the camera before rendering

The survey measures where each subject is on every frame, and how much of it is covered, without rendering. It takes about 3 s a shot.

**Calibration** (17 December 2026, one mechanical close-up): against masks of real pixels, coverage agreed within about 0.05, except for parts near the picture's edge, which differed by up to 0.12. The first version sampled points on surfaces and was wrong by up to 0.28; a grid of sight lines replaced it. Run `wf survey <project> --calibrate` after changing `survey.py`.

**We use Workbench masks rather than Cryptomatte.** They answer the same question faster and without reading a special file format.
