/** Draws a subtle readability scrim tailored to brightness and style. */
function drawPosterReadabilityScrim(context, width, height, style) {
  const topBrightness = getRegionBrightness(context, width * 0.1, 0, width * 0.8, height * 0.22);
  const topAlpha = style === 'playful' ? 0.16 : (topBrightness < 145 ? 0.22 : 0.08);
  const topScrim = context.createLinearGradient(0, 0, 0, height * 0.25);
  topScrim.addColorStop(0, `rgba(15, 23, 42, ${topAlpha})`);
  topScrim.addColorStop(1, 'rgba(15, 23, 42, 0)');
  context.fillStyle = topScrim;
  context.fillRect(0, 0, width, height * 0.25);

  const bottomBrightness = getRegionBrightness(context, width * 0.1, height * 0.78, width * 0.8, height * 0.2);
  const bottomAlpha = style === 'playful' ? 0.24 : (bottomBrightness < 145 ? 0.26 : 0.12);
  const bottomScrim = context.createLinearGradient(0, height * 0.76, 0, height);
  bottomScrim.addColorStop(0, 'rgba(15, 23, 42, 0)');
  bottomScrim.addColorStop(1, `rgba(15, 23, 42, ${bottomAlpha})`);
  context.fillStyle = bottomScrim;
  context.fillRect(0, height * 0.76, width, height * 0.24);
}

/** Draws a clean bottom catalog strip so the exported PNG is immediately ready to share or list. */
function drawCatalogFooterStrip(context, width, height, style) {
  const isStory = height > width;
  const barHeight = Math.round(height * (isStory ? 0.032 : 0.038));
  const barY = height - barHeight;

  context.save();
  context.fillStyle = style === 'playful' ? 'rgba(15, 23, 42, 0.72)' : 'rgba(15, 23, 42, 0.62)';
  context.fillRect(0, barY, width, barHeight);

  context.fillStyle = '#ffffff';
  context.font = `700 ${Math.round(barHeight * 0.36)}px Arial, sans-serif`;
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  context.fillText('KATALOG PRODUK • SIAP JUAL', width * 0.05, barY + barHeight / 2);

  context.font = `600 ${Math.round(barHeight * 0.32)}px Arial, sans-serif`;
  context.textAlign = 'right';
  context.fillStyle = 'rgba(255, 255, 255, 0.88)';
  context.fillText('3D PRODUCT STUDIO', width * 0.95, barY + barHeight / 2);
  context.restore();
}