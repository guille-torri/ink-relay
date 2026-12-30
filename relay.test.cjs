'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { face, target, fit, project, merge } = require('./relay.cjs');

// A 4 by 4 plane at 20-voxel pitch maps to a 10 by 10 score raster.
function plane() {
  const axis = fn => Float32Array.from({length: 16}, (_, i) => fn(i % 4, i >> 2));
  const axes = [axis(x => 100 + 20*x), axis((x,y) => 200 + 20*y), axis(() => 300)];
  return { w: 4, h: 4, axes, mark: new Uint8Array(16).fill(1) };
}
const query = (z, normal = [0, 0, 1]) => ({ point: [122, 245, z], normal });

test('fit recovers in-face coordinates and clamps outside the face', () => {
  const f = face(plane(), 0, 20);
  const inside = fit(f, { point: [105, 215, 303] });
  assert.deepEqual([inside.u, inside.v, inside.d2], [0.25, 0.75, 9]);
  const outside = fit(f, { point: [95, 225, 300] });
  assert.deepEqual([outside.u, outside.v, outside.d2], [0, 1, 50]);
});

test('a warped bilinear face interpolates height and local normal', () => {
  const mesh = plane();
  mesh.axes[2][5] += 8;
  const q = target(mesh, 0.25, 0.75, 20);
  assert.deepEqual(q.point, [105, 215, 301.5]);
  assert.deepEqual(q.normal, [-120, -40, 400]);
  const r = fit(face(mesh, 0, 20), q);
  assert.ok(r.d2 < 1e-12 && Math.abs(r.u - 0.25) < 1e-7 && Math.abs(r.v - 0.75) < 1e-7);
});

test('projection honors the raster origin, axis order and valid zero scores', () => {
  const image = Uint8Array.from({length: 100}, (_, i) => i);
  const map = project(plane(), image);
  assert.deepEqual(map(query(305)), { x: 2, y: 5, d: 12, score: 52 });
  image[52] = 0;
  assert.deepEqual(map(query(300)), { x: 2, y: 5, d: 0, score: 0 });
});

test('distance in microns is inclusive and reversed normals are allowed', () => {
  const map = project(plane(), new Uint8Array(100));
  assert.equal(map(query(312.5, [0, 0, -1])).d, 30);
  assert.equal(map(query(312.51)), null);
  assert.equal(map(query(300, [1, 0, 1])), null);
  assert.equal(map(query(300, [0, 0, 0])), null);
  assert.equal(map(query(1000)), null);
});

test('missing, masked and stretched geometry cannot supply a match', () => {
  const mesh = plane();
  mesh.mark[9] = 0;
  assert.equal(target(mesh, 1.1, 2.25, 20), null);
  assert.equal(target(mesh, 3, 0, 20), null);
  const map = project(mesh, new Uint8Array(100));
  assert.equal(map(null), null);
  assert.equal(map(query(300)), null);
  mesh.axes[0][0] = NaN;
  assert.equal(face(mesh, 0, 20), null);
  mesh.axes[0][0] = 50;
  assert.equal(face(mesh, 0, 20), null);
});

test('merge keeps the primary in conflicts and only fills missing observations', () => {
  const zero = { score: 0 }, high = { score: 128 };
  assert.deepEqual(merge(zero, high), { data: zero, source: 1, overlap: true, conflict: true });
  assert.deepEqual(merge(null, high), { data: high, source: 2, overlap: false, conflict: false });
  assert.deepEqual(merge(null, null), { data: null, source: 0, overlap: false, conflict: false });
  assert.equal(merge(high, zero, 129).conflict, false);
  assert.equal(merge(high, high).conflict, false);
});
