const clamp = value => Math.max(0, Math.min(1, value));
const usable = (value, axes) => axes.some(axis => Number.isFinite(value?.[axis]));

export function saberMotion({ calibrate = true, angle = () => 0 } = {}) {
  let gravity;
  let lastSwing = -Infinity;
  let armed = true;
  let stillSince;
  let neutral;
  let filtered = [0, 0, 0];
  let lastTime;
  let turn = 0;

  return (event, time) => {
    const rotation = event.rotationRate;
    const raw = event.accelerationIncludingGravity;
    const acceleration = event.acceleration;
    const axes = ['x', 'y', 'z'];
    const hasGravity = usable(raw, axes);
    const hasLinear = usable(acceleration, axes);
    const hasRotation = usable(rotation, ['alpha', 'beta', 'gamma']);
    if (!hasGravity && !hasLinear && !hasRotation) return null;

    const axis = (data, key) => Number.isFinite(data?.[key]) ? data[key] : 0;
    const measured = axes.map(key => axis(raw, key));
    if (hasGravity) {
      gravity ||= measured;
      const weight = Math.min(.24, (event.interval || 16) / (230 + (event.interval || 16)));
      gravity = gravity.map((previous, index) => previous + (measured[index] - previous) * weight);
    }
    const linear = hasLinear ? axes.map(key => axis(acceleration, key)) : measured.map((value, index) => value - (gravity?.[index] || 0));
    // The phone's long edge is the blade. Z rotation slices across the screen.
    // X rotation pitches the tip up or down when the phone is held in portrait.
    const alpha = axis(rotation, 'alpha'), beta = axis(rotation, 'beta'), gamma = axis(rotation, 'gamma');
    const spin = Math.hypot(alpha, beta, gamma);
    const stationary = Math.hypot(...linear) < 2.6 && spin < 42;
    if (!neutral && !calibrate) neutral = { roll: 0, orientation: angle() };
    if (!neutral) {
      if (stationary) stillSince ??= time;
      else stillSince = undefined;
      if (stillSince === undefined || time - stillSince < 480) return { calibrating: true };
      neutral = { roll: gravity ? Math.atan2(gravity[0] * (Math.sign(gravity[1]) || 1), Math.abs(gravity[1])) : 0, orientation: angle() };
    }
    // Rotate the phone axes into the user's initial holding position.
    const ref = neutral.roll;
    const cos = Math.cos(ref), sin = Math.sin(ref);
    const x = linear[0] * cos - linear[1] * sin, y = linear[1] * cos + linear[0] * sin, z = linear[2];
    const sideways = Math.abs(x / 4.6) >= Math.abs(alpha / 105) ? x / 4.6 : -alpha / 105;
    const upwards = Math.abs(y / 4.6) >= Math.abs(beta / 110) ? y / 4.6 : beta / 110;
    const depth = z / (spin < 110 ? 5.8 : 10.4);
    filtered = [sideways, upwards, depth].map((value, index) => .68 * value + .32 * filtered[index]);
    const [across, rise, push] = filtered.map(Math.abs);
    const energy = Math.max(Math.hypot(across, rise) * .91, push);
    const elapsed = Math.min(.065, Math.max(0, (time - (lastTime ?? time)) / 1000));
    lastTime = time;
    if (spin < 95) turn += gamma * elapsed * Math.PI / 180;
    if (energy < .43 && spin < 92) {
      if (time - lastSwing > 140) armed = true;
      stillSince ??= time;
    } else stillSince = undefined;

    let strike;
    if (energy >= .92 && armed && time - lastSwing >= 260) {
      const thrust = push > Math.hypot(across, rise) * .95;
      const diagonal = Math.min(across, rise) >= Math.max(across, rise) * .55;
      const kind = thrust ? 'thrust' : diagonal ? 'diagonal' : across >= rise ? 'horizontal' : 'vertical';
      const signed = thrust ? filtered[2] : kind === 'horizontal' ? filtered[0] : filtered[1];
      const magnitude = Math.hypot(...filtered) || 1;
      strike = { kind, direction: signed < 0 ? -1 : 1, vector: filtered.map(value => value / magnitude),
        strength: .40 + .60 * clamp((energy - .92) / 2.3), timestamp: Date.now() };
      lastSwing = time;
      armed = false;
    }
    const upright = Boolean(stillSince !== undefined && time - stillSince >= 460 && gravity && Math.abs(gravity[1]) > 7.2);
    const orientation = Math.atan2(Math.sin(angle() - neutral.orientation + turn), Math.cos(angle() - neutral.orientation + turn));
    return { strike, upright, orientation, energy: clamp(Math.max(energy / 2.2, spin / 330)) };
  };
}
