const radians = Math.PI / 180;
const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const xyz = ['x', 'y', 'z'];
const gyroAxes = ['alpha', 'beta', 'gamma'];
const has = (sample, keys) => keys.some(key => Number.isFinite(sample?.[key]));
const values = (sample, keys) => keys.map(key => Number.isFinite(sample?.[key]) ? sample[key] : 0);

export function saberMotion({ sensitivity = () => .56 } = {}) {
  let last, started, steady, gravity, reference, pitch = 0, roll = 0, yaw = 0;
  let filtered = [0, 0, 0], jab = 0, stroke, previous, quiet = true, noise = 0;

  return (event, time, screenAngle = 0) => {
    const hasGravity = has(event.accelerationIncludingGravity, xyz);
    const hasAcceleration = has(event.acceleration, xyz);
    const hasGyro = has(event.rotationRate, gyroAxes);
    if (!hasGravity && !hasAcceleration && !hasGyro) return null;
    const dt = clamp((time - (last ?? time - 16)) / 1000, .004, .06);
    if (time - last > 260) { filtered = [0, 0, 0]; stroke = undefined; quiet = true; }
    last = time;
    started ??= time;
    const measured = values(event.accelerationIncludingGravity, xyz);
    const [alpha, beta, gamma] = values(event.rotationRate, gyroAxes);
    const spin = Math.hypot(alpha, beta, gamma);
    gravity ??= measured;
    const linear = hasAcceleration ? values(event.acceleration, xyz) : measured.map((value, index) => value - gravity[index]);
    const linearSize = Math.hypot(...linear);
    const still = linearSize < 2.4 && spin < 42;
    const pull = 1 - Math.exp(-dt / (still ? .085 : .56));
    gravity = gravity.map((value, index) => value + (measured[index] - value) * pull);
    const [gx, gy, gz] = gravity;
    const flat = Math.hypot(gx, gy);
    const gravityRoll = Math.atan2(-gx, -gy) + screenAngle;
    const gravityPitch = Math.atan2(gz, flat);
    if (!reference) {
      steady = still ? steady ?? time : undefined;
      if (time - (steady ?? time) < 310 && time - started < 2100) return { calibrating: true };
      reference = { roll: gravityRoll, pitch: gravityPitch, screenAngle };
    }

    const screenShift = screenAngle - reference.screenAngle;
    roll = wrap(roll - alpha * dt * radians + screenShift);
    reference.screenAngle = screenAngle;
    pitch = clamp(pitch - beta * dt * radians, -1.24, 1.24);
    yaw = clamp(yaw + gamma * dt * radians, -1.65, 1.65) * Math.exp(-dt * (spin < 24 ? .82 : .07));
    if (hasGravity && Math.abs(Math.hypot(...measured) - 9.81) < 2.8 && linearSize < 4) {
      const correction = 1 - Math.exp(-dt / (hasGyro ? .34 : .075));
      if (flat > 3.1) roll = wrap(roll + wrap(gravityRoll - reference.roll - roll) * correction);
      pitch += (gravityPitch - reference.pitch - pitch) * correction;
    }
    const cos = Math.cos(screenAngle), sin = Math.sin(screenAngle);
    const side = -alpha / 102, lift = beta / 112;
    const sideways = (side + linear[0] / 10) * cos - (lift + linear[1] / 14) * sin;
    const vertical = (lift + linear[1] / 14) * cos + (side + linear[0] / 10) * sin;
    jab += (linear[2] / (spin > 130 ? 14 : 6.6) - jab) * .72;
    const axis = [sideways, vertical, jab];
    const smooth = 1 - Math.exp(-dt / .019);
    filtered = filtered.map((value, index) => value + (axis[index] - value) * smooth);
    const energy = Math.hypot(...filtered);
    if (still) noise += (Math.min(.42, energy) - noise) * .02;
    const threshold = 1.13 - clamp(sensitivity()) * .63 + noise * .39;
    const unit = filtered.map(value => value / (energy || 1));
    if (energy < threshold * .52) quiet = true;
    const reversal = previous && unit.reduce((dot, value, index) => dot + value * previous.unit[index], 0) < -.55;
    if (!stroke && energy > threshold * .72 && (!previous || time - previous.time >= 145 && (quiet || reversal))) {
      stroke = { started: time, samples: 0, vector: [0, 0, 0], peak: 0 };
    }

    let strike;
    if (stroke) {
      stroke.samples++;
      stroke.peak = Math.max(stroke.peak, energy);
      stroke.vector = stroke.vector.map((value, index) => value + filtered[index]);
      const [x, y, z] = stroke.vector;
      const length = Math.hypot(x, y, z);
      if (stroke.samples >= 2 && stroke.peak >= threshold && length / stroke.samples >= threshold * .67) {
        const across = Math.abs(x), up = Math.abs(y);
        const kind = Math.abs(z) > Math.hypot(x, y) * 1.16 ? 'thrust' : Math.min(across, up) > Math.max(across, up) * .58 ? 'diagonal' : across >= up ? 'horizontal' : 'vertical';
        const direction = Math.sign(kind === 'thrust' ? z : kind === 'horizontal' ? x : y) || 1;
        const vector = stroke.vector.map(value => value / length);
        strike = { kind, direction, vector, strength: .5 + .5 * clamp((stroke.peak - threshold) / 1.65) };
        previous = { time, unit: vector };
        quiet = false;
        stroke = undefined;
      } else if (time - stroke.started > 105 || energy < threshold * .37) stroke = undefined;
    }

    return { strike, steady: still && energy < threshold * .52, pose: { roll, pitch, yaw },
      upright: flat > 7.3 && Math.abs(gx) < 2.8 && spin < 26, energy: clamp(energy / (threshold * 1.8)), threshold: 1 / 1.8 };
  };
}
