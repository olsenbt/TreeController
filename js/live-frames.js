// The Pi timestamps the first RGB frame with its fractional playback tick.
// Keep a small playout buffer and ease out network jitter between windows.
export function liveFrames(bytes, size, previous, sent, received, clockBase) {
  const delay = received - sent;
  let start, interval, frames, tick, source, next, clockRate, fps;
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length === size) {
    const from = previous?.sample(received);
    interval = Math.min(260, Math.max(80, received - (previous?.received ?? received)));
    frames = bytes;
    start = received;
    if (from?.length === size && !previous.source) {
      frames = new Uint8Array(size * 2);
      frames.set(from);
      frames.set(bytes, size);
    }
    next = Math.max(0, 100 - delay);
  } else {
    if (bytes.length < 20 + 2 * size || (bytes.length - 20) % size || header.getUint32(0) !== 0x52474231) return;
    fps = header.getUint32(4);
    source = header.getUint32(8);
    const position = header.getFloat64(12);
    if (![22, 30].includes(fps) || !Number.isFinite(position) || position < 0) return;
    tick = Math.floor(position);
    interval = 1000 / fps;
    frames = bytes.subarray(20);
    start = received - Math.min(delay * .5, 300) - (position - tick) * interval;
    // Countdown packets use Unix time. Snap to the Pi clock and keep the
    // previous digit intact until the beat, including the first midnight frame.
    if (tick > 1e10 && Number.isFinite(clockBase)) {
      clockRate = fps;
      start = tick * interval - clockBase;
    } else if (previous?.source === source) {
      const expected = previous.start + (tick - previous.tick) * interval;
      if (Math.abs(expected - start) < 200) start = .85 * expected + .15 * start;
    }
    next = Math.max(60, start + (frames.length / size - 1) * interval - received - Math.max(350, 1.3 * delay));
  }

  const last = frames.length / size - 1;
  const output = new Uint8Array(size);
  function sample(now) {
    const position = Math.max(0, Math.min(last, (now - start) / interval));
    const index = Math.floor(position), offset = index * size;
    if (index === last || (clockRate && (tick + index + 1) % clockRate === 0)) {
      return frames.subarray(offset, offset + size);
    }
    const fraction = position - index;
    for (let i = 0; i < size; i++) {
      const a = frames[offset + i], b = frames[offset + size + i];
      output[i] = Math.round(a + (b - a) * fraction);
    }
    return output;
  }
  return { sample, source, start, tick, fps, received, next, end: start + interval * last };
}
