const scales = [1, 0.82, 0.67, 0.56];

export class PixelBudget {
  constructor(quality) {
    this.limit = quality === 1 ? 1740000 : 3240000;
    this.level = 0;
    this.seconds = 0;
    this.frames = 0;
  }

  ratio(width, height, dpr) {
    const scale = scales[this.level];
    // Keep small screens readable. On a large display the pixel limit
    // takes precedence, even when the initial ratio is already below 0.67.
    const native = Math.min(dpr, 1.8);
    const cap = Math.sqrt(this.limit / (width * height));
    return Math.min(native, Math.max(0.67, native * scale), cap * scale);
  }

  sample(seconds) {
    if (this.level === scales.length - 1 || !Number.isFinite(seconds) || seconds <= 0) return false;
    // Average a whole interval so 30 Hz displays and uneven frame pacing
    // keep their detail. Limit the influence of one long upload or tab switch.
    this.seconds += Math.min(seconds, 0.08);
    this.frames++;
    if (this.seconds < 1.6) return false;
    const slow = this.frames / this.seconds < 27;
    this.frames = this.seconds = 0;
    if (slow) this.level++;
    return slow;
  }
}
