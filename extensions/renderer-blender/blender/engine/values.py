"""Every number that this renderer decides for itself. The rest of `engine` may hold none, and a test refuses one.

A number that a viewer could call a choice is never here. It comes from the film, its profile or the resource.
Samples and picture size for each quality are tuning too. They are in `src/quality.ts`, which sends them.
"""


class Technical:
    """Right or wrong. Each has one correct value, or a margin that cannot be seen."""

    FULL_PERCENT = 100
    # A camera's frame, as 35 mm film measures it. A focal length means nothing without it.
    SENSOR_HEIGHT = 36
    # Blender ignores what is farther away than this. Where there is more to see, it is so many times as far as the
    # farthest thing is from the middle, since the camera may be as far on the other side.
    FARTHEST = 500
    ACROSS_EVERYTHING = 2
    # Degrees on a globe.
    AROUND = 360
    HALF_AROUND = 180
    QUARTER_AROUND = 90
    # A joint that has less say than this over a point has none.
    NO_SHARE = 1e-3
    # Where a camera starts backing off from, before it finds its place.
    FIRST_DISTANCE = 10
    # How near to a cut at y = 0 a face must be to lie on it, and how squarely it must face the viewer.
    ON_THE_CUT = 1e-4
    FACING_THE_CUT = 0.99
    # A rounded corner may use this much of each side, so that the corners at both ends of one never meet.
    CORNER_SHARE = 0.45
    # How smoothly a tube follows its points. 4 is the least that has no visible joints.
    TUBE_ORDER = 4
    # Straight down from here, to find what something stands on.
    ABOVE_EVERYTHING = 1000
    # Of a mask that is black and white. Less is an edge.
    WHITE = 0.9
    # A pixel is red, green, blue and how solid it is.
    CHANNELS = 4
    BRIGHTEST_BYTE = 255
    # From the sRGB standard, IEC 61966-2-1.
    SRGB_LINEAR_BELOW = 0.04045
    SRGB_SLOPE = 12.92
    SRGB_OFFSET = 0.055
    SRGB_POWER = 2.4
    BYTES_IN_GB = 1e9
    KILOBYTES_IN_GB = 1e6
    # Blender's own word for "say only what went wrong".
    ONLY_ERRORS = 40


class Tuning:
    """Cost against quality. A change needs `wf bench`, and pictures that look the same at full size."""

    # Cycles stops adding samples to a pixel that varies less than this.
    NOISE_THRESHOLD = 0.02
    # Light that arrives by a bounce is cut off here, which removes fireflies.
    BRIGHTEST_BOUNCE = 6.0
    BOUNCES = 6
    DIFFUSE_BOUNCES = 3
    GLOSSY_BOUNCES = 3
    # Fur and glass are many layers deep.
    TRANSPARENT_BOUNCES = 24
    # Of a storyboard panel. Blender wants it in quotes.
    BOARD_SAMPLES = "8"
    # How large the frame is that only warms up Cycles.
    SPECK_PERCENT = 2
    # How round things are.
    EDGE_SEGMENTS = 6
    DRESSED_SEGMENTS = 2
    CORNER_STEPS = 4
    ROD_SIDES = 48
    LATHE_SIDES = 96
    PILLOW_COLUMNS = 64
    PILLOW_ROWS = 32
    TUBE_STEPS = 10
    TUBE_SIDES = 6
    COIL_STEPS = 28
    COIL_SIDES = 10
    FIBRE_STEPS = 3
    # Of a globe, when its map is looked up. More takes more memory, and is no faster.
    POINTS_AT_ONCE = 250_000
    # How often a camera checks what its subject will do, and how long it looks for its place.
    FRAMES_BETWEEN_LOOKS = 5
    FITTING_STEPS = 24
    # How closely a survey looks: frames apart, and sight lines across a part, each way.
    FRAMES_BETWEEN_SIGHTINGS = 4
    SIGHT_LINES = 24
    # How closely a surface is examined, each way, and to how many decimals.
    SPOTS = 41
    SPOT_DECIMALS = 5
    PLACE_DECIMALS = 6
    REPORT_DECIMALS = 3
    MASK_PERCENT = 50
    FRAMES_BETWEEN_REPORTS = 15
    # How an endurance run compares its start with its end.
    FRAMES_COMPARED = 5
    FRAMES_BETWEEN_WEIGHINGS = 50
