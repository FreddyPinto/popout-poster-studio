export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Normalizes raw DeviceOrientationEvent angles according to screen orientation.
 * Returns null if beta or gamma is missing or non-finite.
 */
export function normalizeOrientationReading({ beta, gamma, screenAngle = 0 } = {}) {
  if (beta === null || beta === undefined || gamma === null || gamma === undefined) {
    return null;
  }
  const numBeta = Number(beta);
  const numGamma = Number(gamma);
  if (!Number.isFinite(numBeta) || !Number.isFinite(numGamma)) {
    return null;
  }

  const angle = ((Number(screenAngle) || 0) % 360 + 360) % 360;
  if (angle === 90) {
    return { pitch: -numGamma, roll: numBeta };
  }
  if (angle === 270) {
    return { pitch: numGamma, roll: -numBeta };
  }
  if (angle === 180) {
    return { pitch: -numBeta, roll: -numGamma };
  }
  return { pitch: numBeta, roll: numGamma };
}

/**
 * Converts normalized handheld pitch/roll readings relative to a calibrated baseline
 * into clamped 3D poster rotation targets (degrees).
 */
export function computeSensorTilt({
  pitch,
  roll,
  basePitch = 0,
  baseRoll = 0,
  maxX = 14,
  maxY = 18,
  pitchSensitivity = 0.55,
  rollSensitivity = 0.65,
} = {}) {
  const dPitch = Number(pitch) - Number(basePitch);
  const dRoll = Number(roll) - Number(baseRoll);
  return {
    tiltX: clamp(-dPitch * pitchSensitivity, -maxX, maxX),
    tiltY: clamp(dRoll * rollSensitivity, -maxY, maxY),
  };
}
