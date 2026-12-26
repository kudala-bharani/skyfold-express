// Each photo is a frame from the WebGL stage. Store the six latest ones in
// memory, including their original stamps, without retaining six GPU surfaces.
// The lightweight 768 × 444 crops in Desk double as fallbacks on small devices.
export class Album {
  #photos = new Map();

  file(game, scene, thumb) {
    const { index, stars, stamps, variant } = game;
    const record = {
      index,
      stars: stars.slice(),
      stamps: stamps.slice(),
      variant,
      thumb,
      jpeg: null,
    };
    this.#photos.set(index, record);
    try {
      scene.toBlob(
        (blob) => {
          // A slow encoder may finish after a second picture of the same view.
          if (blob?.size && this.#photos.get(index) === record) record.jpeg = blob;
        },
        'image/jpeg',
        0.963
      );
    } catch {
      // The small print is already available, even if encoding fails.
    }
  }

  has(index) {
    return this.#photos.has(index);
  }

  // Keep the high-resolution decoder alive for only a single synchronous
  // draw, even if the player has left this page or the printer throws.
  async print(index, draw, mounted, decode = (jpeg) => createImageBitmap(jpeg)) {
    const record = this.#photos.get(index);
    if (!record || !mounted()) return;
    let bitmap;
    try {
      if (record.jpeg) {
        try {
          bitmap = await decode(record.jpeg);
        } catch {
          /* Fall back to the travel-pass image. */
        }
      }
      if (record !== this.#photos.get(index) || !mounted()) return;
      return draw({
        index,
        stamps: record.stamps,
        stars: record.stars,
        variant: record.variant,
        scene: bitmap || record.thumb,
      });
    } finally {
      bitmap?.close?.();
    }
  }
}
