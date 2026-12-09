const clamp = value => Math.max(0, Math.min(1, value));
const usable = (value, axes) => axes.some(axis => Number.isFinite(value?.[axis]));

export function saberMotion() {
  let gravity;
  let lastSwing = -Infinity;
  let armed = true;
  let stillSince;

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
    const [x, y, z] = hasLinear ? axes.map(key => axis(acceleration, key)) : measured.map((value, index) => value - (gravity?.[index] || 0));
    // The phone's long edge is the blade. Z rotation slices across the screen.
    // X rotation pitches the tip up or down when the phone is held in portrait.
    const alpha = axis(rotation, 'alpha');
    const beta = axis(rotation, 'beta');
    const spin = Math.hypot(alpha, beta, axis(rotation, 'gamma'));
    const lateral = Math.abs(x) / 7.2;
    const vertical = Math.abs(y) / 7.2;
    const thrust = Math.abs(z) / 8.6;
    const across = Math.max(lateral, Math.abs(alpha) / 145);
    const rise = Math.max(vertical, Math.abs(beta) / 150);
    const push = thrust * (spin < 135 ? 1 : .53);
    const energy = Math.max(across, rise, push);
    if (energy < .43 && spin < 92) {
      if (time - lastSwing > 140) armed = true;
      stillSince ??= time;
    } else stillSince = undefined;

    let strike;
    if (energy >= 1 && armed && time - lastSwing >= 310) {
      const kind = push > Math.max(across, rise) ? 'thrust' : across >= rise ? 'horizontal' : 'vertical';
      const signed = kind === 'horizontal' ? (lateral >= Math.abs(alpha) / 145 ? x : -alpha)
        : kind === 'vertical' ? (vertical >= Math.abs(beta) / 150 ? y : beta) : z;
      strike = { kind, direction: signed < 0 ? -1 : 1, strength: .44 + .56 * clamp((energy - 1) / 2.4) };
      lastSwing = time;
      armed = false;
    }
    const upright = Boolean(stillSince !== undefined && time - stillSince >= 460 && gravity && Math.abs(gravity[1]) > 7.2);
    return { strike, upright, energy: clamp(Math.max(energy / 2.4, spin / 430)) };
  };
}
