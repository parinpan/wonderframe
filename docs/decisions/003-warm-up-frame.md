# 3. Every render starts with a speck of frame 0

Fur takes its lie from the first frame a Blender process renders. Frame 40 of a shot with a furry character, rendered alone, differed from the finished plate (39.9 dB). After a 2%-size, one-sample render of frame 0 it matched (65.1 dB). Without this, resuming a render or rendering a still would change the fur.

`rendering.warm_up` does it and costs about 1 s a process. Evaluating frame 0 without rendering is not enough. Persistent data with motion blur was not at fault: frames rendered in sequence match.
