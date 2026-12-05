# World News — Saturday, 5 December 2026

[![News Image 20261205](https://make.fun/badge/news-image-20261205.svg)](https://make.fun/c/news-image-20261205)
[![Rank](https://make.fun/badge/news-image-20261205/veneraxyz/news-image-20261205-entry-v1/rank.svg)](https://make.fun/c/news-image-20261205)
[![Reward](https://make.fun/badge/news-image-20261205/veneraxyz/news-image-20261205-entry-v1/reward.svg)](https://make.fun/c/news-image-20261205)

A front-page news collage for Saturday, 5 December 2026, drawn entirely in code.

`main.ts` (Node, standard library only) renders a 1024×1024 PNG using its own
software pixel canvas, a hand-written 5×7 bitmap font, and a hand-written PNG
encoder (IHDR/IDAT/IEND chunks with CRC32 and zlib deflate). There is no
embedded image data of any kind — every pixel is computed at runtime, and two
runs produce byte-identical output.

The image leads with the Russian airstrikes on Kyiv (25 killed, German embassy
damaged), followed by a double-width panel on the Sarov nuclear centre fire
(building-and-flame pictogram; officials said no radiation risk) and seven
more stories in the panel grid: Bitcoin falling below $50,000, John Bolton
jailed for six months, the UN's $2.8 billion Horn of Africa hunger and famine
aid appeal, the Lebanon grenade attack, Vance's Iran outreach, Gaza's flooded
displacement camps, and India's 50bp rate hike to 6%.
A footer notes World Soil Day and International Volunteer Day.

## Run

```sh
MAKEFUN_OUTPUT_DIR=/output node main.ts   # writes /output/entry.png
```

Without `MAKEFUN_OUTPUT_DIR`, the output directory defaults to `/output`.
