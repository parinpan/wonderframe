# Solar system

Measured globes, and the machine that shows how they move. Any look can dress them: this pack says what each surface is, and gives numbers to paint it with.

- One unit of `moon` and `earth` is 1,000 km. 0 degrees east is +X, 90 east is +Y and north is +Z. Both at their true size and distance is 384.4 units apart.
- `orrery` is a machine for a bench, 2 units across. Earth, the Moon and Earth's tilt are to one scale. **The distance between them is not:** a film that cares must say so.
- Relief is exaggerated by every choice but `true`, because the real Moon would look smooth. That too is for the film to say.

## Where the numbers come from

| File                 | What it is                         | From                                                                              | Licence             |
| -------------------- | ---------------------------------- | --------------------------------------------------------------------------------- | ------------------- |
| `moon/elevation.tif` | Height of the Moon, 16 to a degree | LRO's laser altimeter: [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720)             | NASA, public domain |
| `moon/colour.tif`    | Brightness of the Moon             | LRO's camera: the same kit                                                        | NASA, public domain |
| `earth/land.geojson` | Coastlines, 1:50m                  | [Natural Earth](https://www.naturalearthdata.com/downloads/50m-physical-vectors/) | Public domain       |
| `earth/ice.geojson`  | Permanent ice, 1:50m               | The same                                                                          | Public domain       |

Where dry land is, in `earth/maps.py`, is drawn by hand: broadly right, not surveyed. Clouds are decoration.
