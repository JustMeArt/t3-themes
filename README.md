# T3 Code themes

Animated pixel-art backgrounds for [T3 Code](https://t3.codes).

## New York

Day in light mode, lights off in dark mode. Ferries, the metro, a few cars and birds move through a 48-second loop, and the chat sits in solid game boxes.

| Light mode | Dark mode |
| --- | --- |
| ![Pixel New York by day, with a fire escape on the left](images/fire-escape-day.png) | ![The same view at night with most lights off](images/fire-escape-lights-off.png) |

Three versions, which differ in what stands on the left:

| Fire escape | Open skyline | Brick house |
| --- | --- | --- |
| ![Fire escape](images/fire-escape-day.png) | ![Open skyline](images/open-skyline.png) | ![Brick house](images/brick-house.png) |
| Someone out for a smoke | A bench and a lamp by the river | Spider-Man in a hammock on the roof |
| `new-york-escape` | `new-york-open` | `new-york-game` |

To see the picture on its own, download the repo and open `nyc.html` in a browser.

## Black hole · coral mint

A turning disk, dust spiralling in and stars circling inside the hole. Dark only. Also in the [T3 themes gallery](https://t3themes.com).

![Pixel-art black hole with a coral and mint disk](images/black-hole.png)

`blackhole-h7-slow`

## Install

Copy both files of a theme, `<id>.json` and `<id>.png`, from `theme/` to `~/.t3/userdata/themes/`, then pick it in T3 Code's theme list.

## Build

- New York: `node nyc_theme.js` (needs ffmpeg). The drawing is in `nyc_bg.js`.
- Black hole: `mkdir -p renders/x && python3 blackhole_bg.py renders/x` renders the picture.

## Licence

[MIT](LICENSE). The brick house version is unofficial fan art: Spider-Man belongs to Marvel, and the licence does not cover the character.
