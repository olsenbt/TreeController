const clamp = value => Math.max(0, Math.min(1, value));
const usable = (value, axes) => axes.some(axis => Number.isFinite(value?.[axis]));

export function saberMotion({ calibrate = true, angle = () => 0, sensitivity = () => .56 } = {}) {
  let gravity;
  let lastSwing = -Infinity;
  let armed = true;
  let stillSince;
  let neutral;
  let filtered = [0, 0, 0];
  let lastTime;
  let turn = 0;
  let impulse, noise = .08;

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
    const rotationSide = (-alpha * cos - beta * sin) / 80;
    const rotationUp = (beta * cos - alpha * sin) / 86;
    const useRotation = Math.hypot(rotationSide, rotationUp) >= .40;
    const sideways = useRotation ? rotationSide : x / 6.4;
    const upwards = useRotation ? rotationUp : y / 6.4;
    const depth = z / (spin < 86 ? 7 : 20);
    filtered = [sideways, upwards, depth].map((value, index) => .65 * value + .35 * filtered[index]);
    const [across, rise, push] = filtered.map(Math.abs);
    const energy = Math.max(Math.hypot(across, rise) * .91, push);
    const elapsed = Math.min(.065, Math.max(0, (time - (lastTime ?? time)) / 1000));
    lastTime = time;
    if (spin < 72) turn += gamma * elapsed * Math.PI / 180;
    const threshold = 1.06 - .45 * clamp(sensitivity()) + Math.min(.18, noise * .48);
    if (energy < .38 && spin < 55) {
      if (stationary) noise = noise * .96 + energy * .04;
      if (time - lastSwing > 125) armed = true;
      stillSince ??= time;
    } else stillSince = undefined;

    let strike;
    if (!impulse && energy >= threshold * .79 && armed && time - lastSwing >= 225) {
      impulse = { start: time, peak: 0, vector: [0,0,0], samples: 0, rotation: false };
    }
    if (impulse) {
      const age = time - impulse.start;
      if (energy >= threshold * .67 && age <= 95) {
        impulse.peak = Math.max(impulse.peak, energy);
        impulse.samples++;
        impulse.rotation ||= useRotation;
        for (let i=0; i<3; i++) impulse.vector[i] += filtered[i];
      }
      if (age >= 48 || (age >= 25 && energy < threshold * .49)) {
        const [vx,vy,vz] = impulse.vector;
        const horizontal = Math.abs(vx), vertical = Math.abs(vy), forward = Math.abs(vz);
        const length = Math.hypot(vx,vy,vz);
        if (impulse.peak >= threshold && impulse.samples >= 2 && length / impulse.samples >= threshold * .52) {
          const thrust = !impulse.rotation && forward > Math.hypot(vx,vy) * 1.12;
          const diagonal = Math.min(horizontal, vertical) >= Math.max(horizontal, vertical) * .56;
          const kind = thrust ? 'thrust' : diagonal ? 'diagonal' : horizontal >= vertical ? 'horizontal' : 'vertical';
          const signed = thrust ? vz : kind === 'horizontal' ? vx : vy;
          strike = { kind, direction: signed < 0 ? -1 : 1, vector: impulse.vector.map(value => value / length),
            strength: .38 + .62 * clamp((impulse.peak - threshold) / 2.35), timestamp: Date.now() };
          lastSwing = time; armed = false;
        }
        impulse = undefined;
      }
    }
    const upright = Boolean(stillSince !== undefined && time - stillSince >= 460 && gravity && Math.abs(gravity[1]) > 7.2);
    const orientation = Math.atan2(Math.sin(angle() - neutral.orientation + turn), Math.cos(angle() - neutral.orientation + turn));
    return { strike, upright, orientation, energy: clamp(Math.max(energy / 2.2, spin / 330)) };
  };
}
