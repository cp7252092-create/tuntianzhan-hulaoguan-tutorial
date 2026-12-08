(() => {
  const sourceSize = 288;
  const size = 144;
  const columns = 6;
  const frameCount = 18;
  const stages = {
    seed: {
      period: 3, amplitude: .19, separate: true,
      rows: [
        [38, 103, 101, [73, 143, 214]],
        [111, 172, 170, [73, 142, 213]],
        [180, 241, 239, [73, 142, 213]],
      ],
    },
    heading: {
      period: 2.8, amplitude: .18,
      rows: [
        [31, 99, 96, [69, 138, 203]],
        [104, 170, 167, [75, 143, 205]],
        [174, 243, 240, [75, 133, 203]],
      ],
    },
    ripe: {
      period: 3.15, amplitude: .14,
      rows: [
        [29, 102, 99, [59, 122, 185]],
        [102, 174, 171, [62, 123, 191]],
        [174, 246, 243, [62, 128, 192]],
      ],
    },
  };
  const clamp = value => Math.max(0, Math.min(1, value));

  function makeCanvas(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  function matte(source, left, top, right, bottom, root, roots) {
    const art = makeCanvas(right - left, bottom - top);
    const context = art.getContext('2d');
    const { width, height } = art;
    const pixels = source.getImageData(left, top, width, height);
    const distance = new Uint8Array(width * height);
    for (let i = 0; i < distance.length; i += 1) {
      distance[i] = pixels.data[i * 4 + 1] >= 68 ? 0 : 16;
    }
    // Keep ink next to the leaf or grain, while excluding faraway soil marks.
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = y * width + x;
        if (x > 0) distance[i] = Math.min(distance[i], distance[i - 1] + 1);
        if (y > 0) distance[i] = Math.min(distance[i], distance[i - width] + 1);
      }
    }
    for (let y = height - 1; y >= 0; y -= 1) {
      for (let x = width - 1; x >= 0; x -= 1) {
        const i = y * width + x;
        if (x < width - 1) distance[i] = Math.min(distance[i], distance[i + 1] + 1);
        if (y < height - 1) distance[i] = Math.min(distance[i], distance[i + width] + 1);
        const green = pixels.data[i * 4 + 1];
        const outline = (42 - green) / 21 * clamp((5 - distance[i]) / 2);
        const leaf = (green - 56) / 20;
        const below = y + top - root;
        // Trim the original ellipse at each root before adding a separate shadow.
        const rootFade = below >= -3
          ? clamp((15 - Math.max(0, below + 3) - Math.min(...roots.map(x0 => Math.abs(x + left - x0)))) / 3)
          : 1;
        pixels.data[i * 4 + 3] *= clamp(Math.max(outline, leaf * rootFade)) * (green >= 68 ? 1 : rootFade);
      }
    }
    context.putImageData(pixels, 0, 0);
    const shadow = makeCanvas(width, height);
    const shade = shadow.getContext('2d');
    shade.drawImage(art, 0, 0);
    shade.globalCompositeOperation = 'source-in';
    shade.fillStyle = '#27170f';
    shade.fillRect(0, 0, width, height);
    return { art, shadow, left, top, root, roots };
  }

  function create(stage, image) {
    const settings = stages[stage];
    const source = makeCanvas(sourceSize, sourceSize).getContext('2d', { willReadFrequently: true });
    source.drawImage(image, 0, 0, sourceSize, sourceSize);
    const pieces = settings.rows.flatMap(([top, bottom, root, roots], row) => {
      if (!settings.separate) return [{ ...matte(source, 27, top, 261, bottom, root, roots), phase: row * .64 }];
      return roots.map((x, column) => ({
        ...matte(source, x - 34, top, x + 34, bottom, root, [x]),
        phase: row * .31 + column * .38,
      }));
    });
    const plantAtlas = makeCanvas(columns * size, Math.ceil(frameCount / columns) * size);
    const shadowAtlas = makeCanvas(plantAtlas.width, plantAtlas.height);
    const plants = plantAtlas.getContext('2d');
    const shadows = shadowAtlas.getContext('2d');
    const scale = size / sourceSize;
    for (let index = 0; index < frameCount; index += 1) {
      const x = index % columns * size;
      const y = Math.floor(index / columns) * size;
      for (const { art, shadow, left, top, root, roots, phase } of pieces) {
        const wave = index / frameCount * 2 * Math.PI - phase;
        const lean = settings.amplitude * (Math.sin(wave) + .13 * Math.sin(wave * 2 + .7));
        plants.setTransform(scale, 0, 0, scale, x, y + root * scale);
        plants.transform(1, 0, -lean, 1, 0, 0);
        plants.drawImage(art, left, top - root);

        shadows.setTransform(scale, 0, 0, scale, x, y + root * scale);
        shadows.globalAlpha = .46;
        shadows.fillStyle = '#27170f';
        for (const foot of roots) {
          shadows.beginPath();
          shadows.ellipse(foot, 0, 12, 3.5, 0, 0, 2 * Math.PI);
          shadows.fill();
        }
        shadows.globalAlpha = .53;
        shadows.transform(1, 0, .55 - lean * .9, .29 + lean * .12, 0, 0);
        shadows.drawImage(shadow, left, top - root);
      }
    }
    return { plantAtlas, shadowAtlas, size, columns, frameCount, period: settings.period };
  }

  globalThis.PaddyMotion = { create };
})();
