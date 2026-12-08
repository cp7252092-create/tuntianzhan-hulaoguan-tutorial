(() => {
  const frameWidth = 384;
  const frameHeight = 354;
  const tipY = 337;
  const trailMargin = 24;
  // The ParticleFX reference repeats its bright ribbon phase about three times in two seconds.
  const turnsPerSecond = 3 / 2;
  const image = new Image();
  image.src = new URL("art/vfx-v029/storm-turn.png", document.currentScript.src);

  // All painted angles share one canvas size and a common tip anchor.
  const frames = Array.from({ length: 6 }, (_, index) => ({
    image,
    rect: [index * frameWidth, 0, frameWidth, frameHeight],
  }));
  const movingFrames = [];

  function withRibbonTrail(frame) {
    const canvas = document.createElement('canvas');
    canvas.width = frameWidth + trailMargin * 2;
    canvas.height = frameHeight;
    const context = canvas.getContext('2d');
    const draw = () => context.drawImage(image, ...frame.rect, 0, 0, frameWidth, frameHeight);

    // The front ribbon sweeps right to left. The larger coils have a longer
    // projected trail, while all exposures converge at the fixed tip.
    for (let sample = 10; sample >= 1; sample--) {
      const travel = sample * 2.3;
      context.globalAlpha = .18 * (1.1 - sample / 10) ** 1.75;
      context.setTransform(1, 0, -travel / tipY, 1, trailMargin + travel, 0);
      draw();
    }
    context.setTransform(1, 0, 0, 1, trailMargin, 0);
    context.globalAlpha = 1;
    draw();
    return {image:canvas, rect:[0,0,canvas.width,canvas.height]};
  }

  window.S1StormRotor = {
    frame(original, time, motionBlur = false) {
      if (image.naturalWidth !== frameWidth * frames.length) return original;
      const phase = Math.max(0, time) * turnsPerSecond % 1;
      const index = Math.floor(phase * frames.length);
      return motionBlur ? (movingFrames[index] ??= withRibbonTrail(frames[index])) : frames[index];
    },
  };
})();
