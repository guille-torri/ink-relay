# Ink Relay

[Open the interactive comparison](https://guille-torri.github.io/ink-relay/) · [Results](results.json) · [Input files and checksums](sources.json)

A missing region in a flattened ink map can be present in another projection of the same scroll. Ink Relay transfers existing predictions to a common surface while retaining both source coordinates, distance residuals and a disagreement mask. No model training or generated strokes.

## What changed

We used the Vesuvius Challenge's June 23 and July 1 versions of w126–127 on PHerc. Paris. 4 (scan 20260411134726, 2.4 µm). For each selected VOLUTA turn, the single source with greater coverage is the baseline. June wins ties. Every metric counts target cells once.

| Turn | Eligible | Primary | Primary cells | Extra | Combined |
|---|---:|---|---:|---:|---:|
| 138 | 181,927 | June | 20,744 | 63 | 20,807 |
| 140 | 207,306 | June | 68,382 | 30,211 | 98,593 |
| 141 | 188,120 | July | 38,454 | 23,181 | 61,635 |
| 142 | 156,214 | July | 35,656 | 10,904 | 46,560 |
| **All** | **733,567** | | **163,236** | **64,359** | **227,595** |

The relative increase of **39.4%** measures projected score availability. It includes background values. The four grids were chosen during exploration and cannot establish scroll-wide coverage or reading accuracy. Of 39,224 overlapping cells, the sources disagree across a 128/255 threshold at 3,184.

### Spatial check

Of 8,310 added scores at or above 128, 4,272 also meet that threshold in the VOLUTA rendering, after correcting its polarity. To check alignment, we restricted the comparison to the same 5,162 high additions where all horizontal offsets lie on valid cells. This includes turns 140, 141 and 142.

| Offset in target cells | −16 | −8 | 0 | +8 | +16 |
|---|---:|---:|---:|---:|---:|
| High reference scores | 1,340 | 1,204 | 2,690 | 1,248 | 1,258 |
| Rate | 26.0% | 23.3% | 52.1% | 24.2% | 24.4% |

The maps share the underlying scan. This is a spatial check only. Correlated errors and matches to a nearby layer remain possible. The reference is never used for transfer or source selection.

## Reproduce the test

Tested using Node.js 24.13, Python 3.14 and Pillow 12.3.0. Allow about 2 GB of free disk. The preparation script downloads about 751 MB and verifies 16 source files and six decoded arrays. The benchmark was rerun from a verified local cache. The upstream URLs depend on external hosting.

```sh
node --test relay.test.cjs evaluate.test.cjs
python -m pip install Pillow==12.3.0
python prepare.py
node map.cjs data work june
node map.cjs data work july
node report.cjs data work replay
node -e "require('node:assert/strict').deepEqual(require('./replay/results.json'), require('./results.json'))"
```

To reuse an existing data directory, run `python prepare.py --offline`. The decoder checks exact bytes. Use the JPEG library in the manifest if your build rounds differently. Run each map separately to release the previous index. The other reports use a stricter 15 µm cutoff or thresholds of 96 and 160. Serve the repository root with `python -m http.server 8000 --bind 127.0.0.1` to view the shipped examples locally.

## Apply to another surface

```sh
node render.cjs data/t140/fine.bin.gz 64 data/june data/july output140
```

The first argument also accepts a tifxyz directory. Pass the target pitch in native voxels, two source directories and a new output directory. Use coordinates from this same scan. The included reader expects x.tif, y.tif and z.tif, each one little-endian, uncompressed, aligned float32 strip. Sources use a 20-voxel pitch and an 8× downsampled, headerless grayscale ink.lum with 2.5 image samples per mesh node on each axis. The file tags june and july refer to the first and second inputs respectively.

1. Reject target quads with missing corners, nonpositive coordinates, invalid VOLUTA flags or edge lengths outside 0.5–1.5 times the grid pitch. Evaluate one center per remaining nondegenerate quad.
2. Find the closest source node within 32 voxels. Fit up to four incident bilinear faces with four clamped Gauss–Newton steps. Accept the closest fit only within 30 µm and 30° normal difference, ignoring normal sign. This local search can miss a better face farther away.
3. Sample the nearest ds8 pixel using a 3.5-voxel center offset. Preserve the primary score, even zero. Use the second map only in gaps. Leave unmatched cells unmapped.

Outputs are row-major. Dimensions are in the JSON. Each source .bin record uses 12 bytes in order — eligible, matched, score, reserved, x and y as uint16 LE, residual in µm as float32 LE. The merged .u8 requires its .mask. Bits 0 to 4 denote primary, added, overlap, disagreement and eligible. The display PNGs stack the score plane above the mask plane. Rotated examples are sampled more densely than the benchmark and do not enter its totals.

## Credits and scope

Guillermo Torrigino, with OpenAI Codex for implementation and testing. This is an independent technical demonstration.

[PHerc. Paris. 4](https://scrollprize.org/data_browser/PHercParis4) — Vesuvius Challenge, EduceLab, Institut de France and ESRF. [VOLUTA Paris 4](https://github.com/AndreasHad04/voluta-paris4) — AndreasHad04. The examples reproject, rotate, crop and color-code derived data. See [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) and the [additional publication restrictions](https://scrollprize.org/data_browser/PHercParis4). This demonstration makes no claim about the text of the scroll.
