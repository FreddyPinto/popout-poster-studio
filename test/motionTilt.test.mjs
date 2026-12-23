import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp,
  normalizeOrientationReading,
  computeSensorTilt,
} from '../public/motionTilt.js';

test('clamp constrains values to [min, max]', () => {
  assert.equal(clamp(5, -10, 10), 5);
  assert.equal(clamp(-25, -10, 10), -10);
  assert.equal(clamp(25, -10, 10), 10);
});

test('normalizeOrientationReading handles missing values and all screen orientations', () => {
  assert.equal(normalizeOrientationReading({ beta: null, gamma: 10 }), null);
  assert.equal(normalizeOrientationReading({ beta: 10, gamma: undefined }), null);
  assert.equal(normalizeOrientationReading({ beta: Number.NaN, gamma: 0 }), null);

  assert.deepEqual(normalizeOrientationReading({ beta: 40, gamma: -15, screenAngle: 0 }), {
    pitch: 40,
    roll: -15,
  });
  assert.deepEqual(normalizeOrientationReading({ beta: 20, gamma: 12, screenAngle: 90 }), {
    pitch: -12,
    roll: 20,
  });
  assert.deepEqual(normalizeOrientationReading({ beta: 20, gamma: 12, screenAngle: 180 }), {
    pitch: -20,
    roll: -12,
  });
  assert.deepEqual(normalizeOrientationReading({ beta: 20, gamma: 12, screenAngle: 270 }), {
    pitch: 12,
    roll: -20,
  });
  assert.deepEqual(normalizeOrientationReading({ beta: 20, gamma: 12, screenAngle: -90 }), {
    pitch: 12,
    roll: -20,
  });
});

test('computeSensorTilt zeroes relative to baseline, scales sensitivity, and clamps angles', () => {
  assert.deepEqual(
    computeSensorTilt({ pitch: 45, roll: 5, basePitch: 45, baseRoll: 5 }),
    { tiltX: -0, tiltY: 0 }
  );

  const tilted = computeSensorTilt({ pitch: 35, roll: 15, basePitch: 45, baseRoll: 5 });
  assert.equal(Number(tilted.tiltX.toFixed(2)), 5.5);
  assert.equal(Number(tilted.tiltY.toFixed(2)), 6.5);

  const extreme = computeSensorTilt({ pitch: -90, roll: 90, basePitch: 45, baseRoll: 0 });
  assert.deepEqual(extreme, { tiltX: 14, tiltY: 18 });

  const extremeNeg = computeSensorTilt({ pitch: 120, roll: -90, basePitch: 0, baseRoll: 0 });
  assert.deepEqual(extremeNeg, { tiltX: -14, tiltY: -18 });
});
