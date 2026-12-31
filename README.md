# Ink Relay

**[Open the visual comparison](https://guille-torri.github.io/ink-relay/)** · [All seven turns](extension.json) · [Inputs and checksums](sources.json)

Different surface reconstructions cover different parts of a scroll. Ink Relay moves scores through the common 3D scan into a single view. A reviewer can keep the better-covered map, inspect the additions and trace both original predictions in a disagreement. No training or generated strokes.

## What changed

The June 23 and July 1 w126–127 surfaces use the same PHerc. Paris. 4 scan (20260411134726, 2.4 µm) and prediction recipe. For each VOLUTA turn, we selected the map with greater geometric coverage as primary, with June winning ties. Each eligible target cell center contributes once per turn. One cell corresponds to a nominal 153.6 µm grid step. A match can contain a score of zero.

| Turn | Eligible | Primary | Primary cells | Added | Combined | Overlap Dice |
|---|---:|---|---:|---:|---:|---:|
| 138 | 181,927 | June | 20,744 | 63 | 20,807 | 0.841 |
| 139 | 182,869 | June | 33,838 | 13,349 | 47,187 | 0.661 |
| 140 | 207,306 | June | 68,382 | 30,211 | 98,593 | 0.781 |
| 141 | 188,120 | July | 38,454 | 23,181 | 61,635 | 0.647 |
| 142 | 156,214 | July | 35,656 | 10,904 | 46,560 | 0.566 |
| 143 | 109,199 | July | 26,043 | 5,017 | 31,060 | 0.507 |
| 144 | 15,463 | July | 1,985 | 900 | 2,885 | 0.548 |
| **Total** | **1,041,098** | | **225,102** | **83,625** | **308,727** | **0.720** |

The four [initial turns](results.json) gained 39.4%. The additional three (139, 143 and 144) gained 31.1% at the same settings. Combined, this is **37.15% more projections**, from 21.62% to 29.65% of eligible cells. These counts represent available scores. They cannot establish new text, new ink or scroll-wide performance.

## Cross-map check

At all 53,417 overlap locations, predict the primary class using only the secondary score at the geometrically matched position. Compare with the primary class at 128/255. The [test program](concordance.cjs) uses the original, unmerged projections. No score influences the choice of source position.

| Primary | Secondary high | Secondary low |
|---|---:|---:|
| High | 5,393 | 2,141 |
| Low | 2,057 | 43,826 |

High-response recall is 71.6% and precision is 72.4% relative to the primary map. Dice is twice the joint high count divided by the sum of both high counts. On a common subset of 8,515 locations with valid secondary values at all offsets, Dice is 0.788 at the match and 0.272–0.331 at shifts of ±8 and ±16 target cells. The original four-turn [threshold report](concordance.json) also evaluates 15 µm and score cutoffs of 96 and 160.

On the initial four turns, the VOLUTA reference image supplies a complementary spatial check in the gaps. Of 8,310 high additions, 4,272 were high in that rendering after polarity correction. On the 5,162 with valid reference samples at all five offsets, 52.1% were high against 23.3–26.0% with horizontal shifts. Turn 138 contributes no cells to this latter subset.

All tests are retrospective, with spatially dependent samples, shared CT data and possible common errors. Agreement measured on overlaps need not generalize to gaps. No ground-truth ink labels or independent reading test were used.

### Why refuse a transfer?

We challenged the combined pair with a third projection from the neighboring June 23 w124–125 segment. Of 3,697 shared cells, only one had a high response in both. The pair was high in 78 and the third projection in 36. Raw agreement including background was 97.0%, yet high-response Dice was only 0.018. The 85,727 potential additions are excluded. Most overlap comes from turn 143. A mismatch could reflect different sheets, model behavior, segmentation or registration.

The renderer now checks for at least 256 overlapping sites, 16 high scores on each side of that overlap and Dice ≥0.40. These exploratory cutoffs were chosen after inspecting this dataset. The third-map comparison motivates the check, so it cannot independently validate it. The seven individual June/July pairs pass. For the neighboring map, six turns have insufficient evidence and one has poor agreement. Inspect every transfer locally even when its global score passes.

## Reproduce the test

Tested with Node.js 24.13, Python 3.14 and Pillow 12.3.0. Allow 3 GB free disk. The preparation tool downloads about 973 MB. It verifies 26 inputs and ten decoded grayscale images. We replayed the analysis from a verified cache. Availability of external URLs can change.

```sh
node --test relay.test.cjs evaluate.test.cjs concordance.test.cjs
python -m pip install Pillow==12.3.0
python prepare.py
node map.cjs data work june
node map.cjs data work july
node report.cjs data work replay
node concordance.cjs work replay
node extension.cjs data work june
node extension.cjs data work july
node extension.cjs data work west
node extension.cjs data work report replay
node -e "for(const f of ['results','concordance','extension']) require('node:assert/strict').deepEqual(require('./replay/'+f+'.json'),require('./'+f+'.json'))"
```

Use `python prepare.py --offline` with an existing data directory. JPEG rounding may vary across libraries, so the decoder checks exact bytes against the build in the manifest. Each map runs in a separate process to release the spatial index. Run `python -m http.server 8000 --bind 127.0.0.1` from the repository root to serve the demonstration locally.

## Apply to another surface

```sh
node render.cjs data/t140/fine.bin.gz 64 data/june data/july output140
node render.cjs data/t143/fine.bin.gz 64 data/july data/west review143
```

The first example produces before.png, after.png, target.json, two source records and merged score and mask rasters. The second tests a direct July versus neighboring-map pair. It retains both records and the diagnostic JSON and declines to merge. Supply a new output directory each time.

The target may also be a tifxyz directory. Pass pitch in native voxels, two source directories and an output path. Use coordinates from this same scan. The reader expects x.tif, y.tif and z.tif, each one little-endian uncompressed aligned float32 strip. Sources use a 20-voxel pitch and an 8× downsampled headerless grayscale ink.lum with 2.5 image samples per mesh node on each axis. File tags june and july label the first and second inputs respectively.

1. Reject target quads with missing corners, nonpositive coordinates, invalid VOLUTA flags or edge lengths outside 0.5–1.5 times pitch. Use one center per remaining nondegenerate quad.
2. Find the closest source node within 32 voxels. Fit up to four incident bilinear faces with four clamped Gauss–Newton steps. Accept the closest fit only within 30 µm and 30° normal difference up to sign. The local search can miss a better match or select a nearby sheet.
3. Sample the nearest ds8 pixel with a 3.5-voxel center offset. Preserve every primary score. Transfer only to gaps. Keep unmatched cells empty.

Outputs are row-major. Each source .bin record uses 12 bytes in order — eligible, matched, score, reserved, x and y as uint16 LE, residual in µm as float32 LE. The .u8 raster requires its .mask. Bits 0–4 indicate primary, added, overlap, disagreement and eligible. Gray in exported previews is ambiguous without the mask. Dimensions are in the JSON. Display PNGs in this repository stack scores over flags. The five rotated examples are sampled more densely than the benchmark and excluded from totals.

## Related checks

These notes explain design choices. They are separate exploratory work and fall outside the reproducible Paris 4 benchmark.

- [PHerc. 211](https://scrollprize.org/data_browser/PHerc0211), volume 20250821151803, panel 03. On a 256 × 136 crop we tested four-neighbor, top-to-bottom connectivity. At 0.50, Reader V3 and V4 broke the path while V5 and Studio connected it. Two evaluations of V5 used different fields of view and each connected. Predictions share inputs and have different scales. [Forrest public maps](https://dl.ash2txt.org/community-uploads/forrest/volcomp/PHerc0211/representations/predictions/ink/reader-v3-v4-studio-max-unroll-20261227-vctomo/), Domenico Russo and Priyank Aranke.
- [PHerc. 257](https://scrollprize.org/data_browser/PHerc0257), volume 20250821151750, strip 010. A post hoc shape test used 57 reference signs from David de Meij. Nine passed, including five from other classes. Credit to Forrest and the Reader contributors. This small test cannot estimate character recognition accuracy.
- [PHerc. 1447](https://scrollprize.org/data_browser/PHerc1447), 20250521151220, turn 62, origin (1984, 2208). Two joined windows, texture alignment and comparison to existing annotations. Youssef Nader, Reader V3 and Vesuvius Challenge. This is a qualitative check.

The three scrolls are held by Biblioteca Nazionale di Napoli, Officina dei Papiri Ercolanesi. See the [official awards](https://scrollprize.org/winners) for Priyank Aranke's prior First Letters work on 211 and 257. No priority or new textual reading is claimed.

## Credits and scope

Guillermo Torrigino, with OpenAI Codex for implementation and testing. Independent technical demonstration.

[Dataset citation](https://scrollprize.org/data#how-to-cite) — Giorgio Angelotti, Stephen Parsons, Sean Johnson, Elian Rafael Dal Prà, Johannes Rudolph, Paul Tafforeau, Alessandro Mirone, Paul Henderson, Hendrik Schilling, Forrest McDonald, David Josey, Youssef Nader, C. Seth Parker, W. Brent Seales. *Vesuvius Challenge - CT Scans of Herculaneum Papyri.* Vesuvius Challenge.

[PHerc. Paris. 4](https://scrollprize.org/data_browser/PHercParis4) — Vesuvius Challenge, EduceLab, Institut de France and ESRF. [VOLUTA Paris 4](https://github.com/AndreasHad04/voluta-paris4) — AndreasHad04. The examples reproject, rotate, crop and color-code derived data. See [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) and the [additional publication restrictions](https://scrollprize.org/data_browser/PHercParis4).
