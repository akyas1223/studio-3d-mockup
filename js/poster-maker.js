const EXPORT_SIZES = {
  '1:1': { width: 1080, height: 1080 },
  '9:16': { width: 1080, height: 1920 }
};

const BADGE_COLORS = ['#ff6b5f', '#6759e8', '#08a88a'];
let currentPosterCanvas = null;
let currentPosterTitle = 'product';

/**
 * Loads an image URL, Blob, or existing image element.
 * @param {string|Blob|HTMLImageElement} source Image source.
 * @returns {Promise<HTMLImageElement>}
 */
export function loadImage(source) {
  const verifyCanvasAccess = (image) => {
    try {
      const probe = document.createElement('canvas');
      probe.width = 1;
      probe.height = 1;
      const probeContext = probe.getContext('2d');
      if (!probeContext) throw new Error('Browser tidak dapat membuat kanvas pemeriksaan.');
      probeContext.drawImage(image, 0, 0, 1, 1);
      probeContext.getImageData(0, 0, 1, 1);
      return image;
    } catch (error) {
      throw new Error(`Gambar latar tidak dapat digunakan pada kanvas: ${error.message}`);
    }
  };

  if (source instanceof HTMLImageElement) {
    if (source.complete) {
      return source.naturalWidth > 0
        ? Promise.resolve(verifyCanvasAccess(source))
        : Promise.reject(new Error('Gambar tidak dapat dimuat.'));
    }
    return new Promise((resolve, reject) => {
      source.addEventListener('load', () => {
        try {
          resolve(verifyCanvasAccess(source));
        } catch (error) {
          reject(error);
        }
      }, { once: true });
      source.addEventListener('error', () => reject(new Error('Gambar tidak dapat dimuat.')), { once: true });
    });
  }

  const image = new Image();
  if (typeof source === 'string' && !source.startsWith('data:') && !source.startsWith('blob:')) {
    image.crossOrigin = 'anonymous';
  }

  const objectUrl = source instanceof Blob ? URL.createObjectURL(source) : null;
  const imageSource = objectUrl || source;

  return new Promise((resolve, reject) => {
    image.onload = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      reject(new Error('Gambar latar tidak dapat dimuat atau tidak mengizinkan akses lintas-origin.'));
    };
    image.src = imageSource;
  });
}

/** Draws an image using object-fit: cover geometry, optionally cropping bottom watermark strip. */
function drawCover(context, image, width, height, cropBottomRatio = 0) {
  const usableHeight = image.naturalHeight * (1 - cropBottomRatio);
  const scale = Math.max(width / image.naturalWidth, height / usableHeight);
  const drawWidth = image.naturalWidth * scale;
  const drawHeight = usableHeight * scale;
  context.drawImage(
    image,
    0, 0, image.naturalWidth, usableHeight,
    (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight
  );
}

/** Estimates perceived brightness (0-255) of a region on the canvas. */
function getRegionBrightness(context, x, y, w, h) {
  try {
    const data = context.getImageData(
      Math.max(0, Math.round(x)),
      Math.max(0, Math.round(y)),
      Math.max(1, Math.round(w)),
      Math.max(1, Math.round(h))
    ).data;
    let sum = 0;
    let count = 0;
    const step = 16 * 4;
    for (let i = 0; i < data.length; i += step) {
      sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      count += 1;
    }
    return count > 0 ? sum / count : 180;
  } catch {
    return 180;
  }
}

/** Detects Pollinations "Busy right now" placeholder banner (flat solid top & bottom bands). */
function isPlaceholderErrorImage(image) {
  try {
    const probe = document.createElement('canvas');
    probe.width = 64;
    probe.height = 64;
    const ctx = probe.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;
    ctx.drawImage(image, 0, 0, 64, 64);

    const isFlatRow = (y) => {
      const row = ctx.getImageData(0, y, 64, 1).data;
      const r0 = row[0];
      const g0 = row[1];
      const b0 = row[2];
      for (let i = 4; i < row.length; i += 4) {
        if (Math.abs(row[i] - r0) > 4 || Math.abs(row[i + 1] - g0) > 4 || Math.abs(row[i + 2] - b0) > 4) {
          return false;
        }
      }
      return true;
    };

    return isFlatRow(2) && isFlatRow(61);
  } catch {
    return false;
  }
}

/** Draws an HD procedural studio background (tabletop, wood grain, bokeh, or studio spotlight). */
function drawFallbackBackground(context, width, height, scenePrompt = '', sceneType = '') {
  const prompt = `${sceneType} ${scenePrompt}`.toLowerCase();
  let mode = 'minimal-pastel';
  if (sceneType && ['warm-wood', 'festive-bokeh', 'minimal-pastel', 'modern-desk', 'studio-dark'].includes(sceneType)) {
    mode = sceneType;
  } else if (/\b(cozy|warm|wood|golden|hangat|kayu|sore)\b/.test(prompt)) {
    mode = 'warm-wood';
  } else if (/\b(festive|gift|natal|christmas|bokeh|kado|hadiah)\b/.test(prompt)) {
    mode = 'festive-bokeh';
  } else if (/\b(desk|modern|keyboard|tech|kerja|setup)\b/.test(prompt)) {
    mode = 'modern-desk';
  } else if (/\b(dark|gelap|dramatis|dramatic|luxury|mewah)\b/.test(prompt)) {
    mode = 'studio-dark';
  }

  const palettes = {
    'warm-wood': { top: '#3c2415', mid: '#7c4d2b', floorTop: '#b67d4e', floorBot: '#8b5730', glow: 'rgba(255, 205, 130, 0.55)', bokeh: 'rgba(255, 214, 138, 0.32)' },
    'festive-bokeh': { top: '#4a1c24', mid: '#84343e', floorTop: '#e7c6a5', floorBot: '#c79b76', glow: 'rgba(255, 224, 166, 0.58)', bokeh: 'rgba(255, 232, 175, 0.36)' },
    'minimal-pastel': { top: '#dde7f8', mid: '#edf2fb', floorTop: '#f8fafc', floorBot: '#e2e8f0', glow: 'rgba(255, 255, 255, 0.85)', bokeh: 'rgba(255, 255, 255, 0.45)' },
    'modern-desk': { top: '#1e293b', mid: '#334155', floorTop: '#475569', floorBot: '#1e293b', glow: 'rgba(125, 185, 255, 0.38)', bokeh: 'rgba(96, 165, 250, 0.22)' },
    'studio-dark': { top: '#090d16', mid: '#141b2d', floorTop: '#1e293b', floorBot: '#090d16', glow: 'rgba(148, 187, 255, 0.35)', bokeh: 'rgba(165, 180, 252, 0.18)' }
  };
  const pal = palettes[mode];
  const horizon = height * 0.62;

  // Latar belakang atas (dinding/ruang)
  const wallGrad = context.createLinearGradient(0, 0, 0, horizon);
  wallGrad.addColorStop(0, pal.top);
  wallGrad.addColorStop(1, pal.mid);
  context.fillStyle = wallGrad;
  context.fillRect(0, 0, width, horizon + 4);

  // Efek bokeh lembut di area atas
  if (mode === 'warm-wood' || mode === 'festive-bokeh' || mode === 'modern-desk') {
    const spots = [
      [0.14, 0.22, 0.08], [0.28, 0.14, 0.055], [0.76, 0.18, 0.095],
      [0.88, 0.34, 0.065], [0.18, 0.44, 0.07], [0.64, 0.38, 0.05]
    ];
    spots.forEach(([sx, sy, sr]) => {
      const cx = width * sx;
      const cy = height * sy;
      const r = width * sr;
      const bg = context.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      bg.addColorStop(0, pal.bokeh);
      bg.addColorStop(0.7, pal.bokeh.replace(/[\d.]+\)$/, '0.08)'));
      bg.addColorStop(1, 'rgba(255,255,255,0)');
      context.fillStyle = bg;
      context.beginPath();
      context.arc(cx, cy, r, 0, Math.PI * 2);
      context.fill();
    });
  }

  // Permukaan meja / lantai studio
  const floorGrad = context.createLinearGradient(0, horizon, 0, height);
  floorGrad.addColorStop(0, pal.floorTop);
  floorGrad.addColorStop(1, pal.floorBot);
  context.fillStyle = floorGrad;
  context.fillRect(0, horizon, width, height - horizon);

  // Serat kayu halus untuk mode warm-wood
  if (mode === 'warm-wood') {
    context.save();
    context.strokeStyle = 'rgba(55, 28, 10, 0.14)';
    context.lineWidth = 2;
    for (let i = 0; i < 18; i += 1) {
      const y = horizon + ((height - horizon) * (i + 0.5)) / 18;
      context.beginPath();
      context.moveTo(0, y);
      context.bezierCurveTo(width * 0.33, y + (i % 2 === 0 ? 6 : -6), width * 0.66, y + (i % 2 === 0 ? -5 : 5), width, y);
      context.stroke();
    }
    context.restore();
  }

  // Spotlight lembut di belakang & bawah produk
  const spotGrad = context.createRadialGradient(width * 0.5, height * 0.56, 10, width * 0.5, height * 0.56, width * 0.62);
  spotGrad.addColorStop(0, pal.glow);
  spotGrad.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = spotGrad;
  context.fillRect(0, 0, width, height);

  // Garis horizon halus
  const horizonGlow = context.createLinearGradient(0, horizon - 12, 0, horizon + 12);
  horizonGlow.addColorStop(0, 'rgba(0,0,0,0)');
  horizonGlow.addColorStop(0.5, 'rgba(0,0,0,0.12)');
  horizonGlow.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = horizonGlow;
  context.fillRect(0, horizon - 12, width, 24);
}

function roundedRect(context, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

function splitLongWord(context, word, maxWidth) {
  const parts = [];
  let part = '';
  for (const character of Array.from(word)) {
    if (part && context.measureText(part + character).width > maxWidth) {
      parts.push(part);
      part = character;
    } else {
      part += character;
    }
  }
  if (part) parts.push(part);
  return parts;
}

function wrapText(context, text, maxWidth) {
  const lines = [];
  for (const paragraph of String(text).split(/\r?\n/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }

    let line = '';
    for (const word of words) {
      const fragments = context.measureText(word).width > maxWidth
        ? splitLongWord(context, word, maxWidth)
        : [word];
      for (const fragment of fragments) {
        const candidate = line ? `${line} ${fragment}` : fragment;
        if (line && context.measureText(candidate).width > maxWidth) {
          lines.push(line);
          line = fragment;
        } else {
          line = candidate;
        }
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function fitWrappedText(context, text, options) {
  const { maxWidth, maxHeight, fontFamily, fontWeight, baseSize, minSize, lineHeightRatio = 1.12 } = options;
  for (let size = baseSize; size >= minSize; size -= 2) {
    context.font = `${fontWeight} ${size}px ${fontFamily}`;
    const lines = wrapText(context, text, maxWidth);
    const lineHeight = size * lineHeightRatio;
    if (lines.length * lineHeight <= maxHeight) return { lines, size, lineHeight };
  }

  context.font = `${fontWeight} ${minSize}px ${fontFamily}`;
  const lines = wrapText(context, text, maxWidth);
  const lineHeight = Math.min(minSize * lineHeightRatio, maxHeight / Math.max(lines.length, 1));
  return { lines, size: Math.max(1, lineHeight / lineHeightRatio), lineHeight };
}

function drawWrappedText(context, text, x, y, options) {
  const fitted = fitWrappedText(context, text, options);
  const { lines, size, lineHeight } = fitted;
  context.font = `${options.fontWeight} ${size}px ${options.fontFamily}`;
  context.textAlign = options.align || 'center';
  context.textBaseline = 'middle';
  const startY = y - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, index) => {
    const lineY = startY + index * lineHeight;
    if (options.stroke) {
      context.lineJoin = 'round';
      context.lineWidth = Math.max(4, size * 0.11);
      context.strokeStyle = options.stroke;
      context.strokeText(line, x, lineY, options.maxWidth);
    }
    if (options.shadow) {
      context.shadowColor = options.shadow;
      context.shadowBlur = size * 0.22;
      context.shadowOffsetX = 0;
      context.shadowOffsetY = size * 0.12;
    }
    context.fillStyle = options.color;
    context.fillText(line, x, lineY, options.maxWidth);
    context.shadowColor = 'transparent';
    context.shadowBlur = 0;
    context.shadowOffsetX = 0;
    context.shadowOffsetY = 0;
  });
  return { ...fitted, height: lines.length * lineHeight };
}

function drawTitle(context, title, subtitle, width, height, style) {
  const isStory = height > width;
  const titleTop = height * (isStory ? 0.065 : 0.055);
  const titleHeight = height * (isStory ? 0.135 : 0.165);
  const titleX = width / 2;
  const playful = style === 'playful';
  const topBrightness = getRegionBrightness(context, width * 0.1, titleTop, width * 0.8, titleHeight);
  const isDarkBg = topBrightness < 145;

  const titleOptions = {
    maxWidth: width * 0.86,
    maxHeight: titleHeight,
    fontFamily: playful ? '"Trebuchet MS", Arial, sans-serif' : 'Arial, sans-serif',
    fontWeight: playful ? '900' : '800',
    baseSize: width * (playful ? 0.078 : 0.066),
    minSize: width * 0.028,
    lineHeightRatio: 1.08,
    color: playful ? '#ffffff' : (isDarkBg ? '#ffffff' : '#141b29'),
    stroke: playful ? '#1e293b' : (isDarkBg ? 'rgba(10,15,28,0.65)' : 'rgba(255,255,255,0.85)'),
    shadow: playful ? 'rgba(15,23,42,0.45)' : (isDarkBg ? 'rgba(0,0,0,0.5)' : 'rgba(20,30,50,0.16)')
  };
  const renderedTitle = drawWrappedText(context, title, titleX, titleTop + titleHeight / 2, titleOptions);

  if (subtitle) {
    const subCenterY = titleTop + titleHeight / 2 + renderedTitle.height / 2 + height * (isStory ? 0.032 : 0.042);
    const subMaxWidth = width * 0.78;
    const fittedSub = fitWrappedText(context, subtitle, {
      maxWidth: subMaxWidth - width * 0.06,
      maxHeight: height * 0.065,
      fontFamily: 'Arial, sans-serif',
      fontWeight: '700',
      baseSize: width * 0.026,
      minSize: width * 0.017,
      lineHeightRatio: 1.15
    });

    context.save();
    context.font = `700 ${fittedSub.size}px Arial, sans-serif`;
    const longestLine = fittedSub.lines.reduce((max, l) => Math.max(max, context.measureText(l).width), 0);
    const pillPadX = width * 0.035;
    const pillPadY = height * 0.012;
    const pillW = Math.min(subMaxWidth, longestLine + pillPadX * 2);
    const pillH = fittedSub.lines.length * fittedSub.lineHeight + pillPadY * 2;
    const pillX = titleX - pillW / 2;
    const pillY = subCenterY - pillH / 2;

    context.shadowColor = 'rgba(15, 23, 42, 0.28)';
    context.shadowBlur = 14;
    context.shadowOffsetY = 4;
    roundedRect(context, pillX, pillY, pillW, pillH, pillH / 2);
    context.fillStyle = playful ? '#e11d48' : (isDarkBg ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.82)');
    context.fill();
    context.shadowColor = 'transparent';
    context.lineWidth = 2;
    context.strokeStyle = 'rgba(255,255,255,0.55)';
    context.stroke();

    context.fillStyle = '#ffffff';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const startY = subCenterY - ((fittedSub.lines.length - 1) * fittedSub.lineHeight) / 2;
    fittedSub.lines.forEach((line, idx) => {
      context.fillText(line, titleX, startY + idx * fittedSub.lineHeight, pillW - pillPadX);
    });
    context.restore();
  }
}

function getVisibleImageBounds(image) {
  const maxSide = 256;
  const scale = Math.min(maxSide / image.naturalWidth, maxSide / image.naturalHeight, 1);
  const probe = document.createElement('canvas');
  probe.width = Math.max(1, Math.round(image.naturalWidth * scale));
  probe.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const probeContext = probe.getContext('2d', { willReadFrequently: true });
  probeContext.drawImage(image, 0, 0, probe.width, probe.height);

  const pixels = probeContext.getImageData(0, 0, probe.width, probe.height).data;
  let minX = probe.width;
  let minY = probe.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < probe.height; y += 1) {
    for (let x = 0; x < probe.width; x += 1) {
      if (pixels[(y * probe.width + x) * 4 + 3] > 12) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  const scaleX = image.naturalWidth / probe.width;
  const scaleY = image.naturalHeight / probe.height;
  const padding = Math.max(image.naturalWidth, image.naturalHeight) * 0.025;
  const left = Math.max(0, minX * scaleX - padding);
  const top = Math.max(0, minY * scaleY - padding);
  const right = Math.min(image.naturalWidth, (maxX + 1) * scaleX + padding);
  const bottom = Math.min(image.naturalHeight, (maxY + 1) * scaleY + padding);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function drawProduct(context, image, width, height) {
  const isStory = height > width;
  const productBox = {
    x: width * 0.08,
    y: height * (isStory ? 0.27 : 0.29),
    width: width * 0.84,
    height: height * (isStory ? 0.45 : 0.45)
  };

  const bounds = getVisibleImageBounds(image);
  const source = bounds || { x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight };
  const scale = Math.min(productBox.width / source.width, productBox.height / source.height);
  const drawWidth = source.width * scale;
  const drawHeight = source.height * scale;
  const x = (width - drawWidth) / 2;
  const y = productBox.y + (productBox.height - drawHeight) / 2;

  // Bayangan kontak tepat di bawah alas objek agar tampak menapak di permukaan
  const centerX = width / 2;
  const contactY = y + drawHeight - Math.min(18, drawHeight * 0.035);
  const rx = Math.max(width * 0.14, drawWidth * 0.44);
  const ry = Math.max(height * 0.022, drawHeight * 0.075);
  const surfaceBrightness = getRegionBrightness(
    context,
    centerX - rx * 0.35,
    contactY + ry * 0.25,
    rx * 0.7,
    ry * 0.5
  );
  const isDarkTheme = document.documentElement.dataset.theme === 'dark';
  const shadowOpacity = Math.min(0.42, 0.13 + surfaceBrightness / 255 * 0.28 + (isDarkTheme ? 0.04 : 0));

  const ambientShadow = context.createRadialGradient(centerX, contactY, rx * 0.1, centerX, contactY, rx * 1.25);
  ambientShadow.addColorStop(0, `rgba(12, 18, 30, ${shadowOpacity * 0.72})`);
  ambientShadow.addColorStop(0.55, `rgba(12, 18, 30, ${shadowOpacity * 0.38})`);
  ambientShadow.addColorStop(1, 'rgba(12, 18, 30, 0)');
  context.fillStyle = ambientShadow;
  context.beginPath();
  context.ellipse(centerX, contactY, rx * 1.25, ry * 1.4, 0, 0, Math.PI * 2);
  context.fill();

  const contactShadow = context.createRadialGradient(centerX, contactY, 2, centerX, contactY, rx * 0.85);
  contactShadow.addColorStop(0, `rgba(8, 12, 22, ${Math.min(0.5, shadowOpacity * 1.3)})`);
  contactShadow.addColorStop(0.6, `rgba(8, 12, 22, ${shadowOpacity * 0.55})`);
  contactShadow.addColorStop(1, 'rgba(8, 12, 22, 0)');
  context.fillStyle = contactShadow;
  context.beginPath();
  context.ellipse(centerX, contactY, rx * 0.85, ry * 0.72, 0, 0, Math.PI * 2);
  context.fill();

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.save();
  context.shadowColor = `rgba(15, 23, 42, ${Math.min(0.24, shadowOpacity * 0.55)})`;
  context.shadowBlur = Math.min(width, height) * 0.015;
  context.shadowOffsetY = Math.min(height * 0.008, 10);
  context.drawImage(
    image,
    source.x, source.y, source.width, source.height,
    x, y, drawWidth, drawHeight
  );
  context.restore();
}

function drawBadge(context, label, x, y, width, height, style, index, isStory) {
  const playful = style === 'playful';
  const rotation = playful ? (index - 1) * (isStory ? 0.018 : 0.035) : 0;
  context.save();
  context.translate(x + width / 2, y + height / 2);
  context.rotate(rotation);
  context.shadowColor = playful ? 'rgba(37,34,78,0.24)' : 'rgba(22,34,52,0.12)';
  context.shadowBlur = height * 0.32;
  context.shadowOffsetY = height * 0.12;

  const radius = height / 2;
  roundedRect(context, -width / 2, -height / 2, width, height, radius);
  if (playful) {
    context.fillStyle = BADGE_COLORS[index % BADGE_COLORS.length];
    context.fill();
    context.lineWidth = Math.max(5, height * 0.09);
    context.strokeStyle = '#ffffff';
    context.stroke();
  } else {
    context.fillStyle = 'rgba(255,255,255,0.82)';
    context.fill();
    context.lineWidth = Math.max(2, height * 0.025);
    context.strokeStyle = 'rgba(255,255,255,0.95)';
    context.stroke();
    context.shadowColor = 'transparent';
    context.fillStyle = BADGE_COLORS[index % BADGE_COLORS.length];
    roundedRect(context, -width / 2 + height * 0.12, -height * 0.25, height * 0.12, height * 0.5, height * 0.06);
    context.fill();
  }

  const inset = playful ? height * 0.2 : height * 0.35;
  const textWidth = width - inset * 2;
  const fitted = fitWrappedText(context, label, {
    maxWidth: textWidth,
    maxHeight: height * 0.72,
    fontFamily: 'Arial, sans-serif',
    fontWeight: '700',
    baseSize: Math.min(height * 0.38, width * 0.065),
    minSize: Math.max(12, height * 0.16),
    lineHeightRatio: 1.05
  });
  context.font = `700 ${fitted.size}px Arial, sans-serif`;
  context.fillStyle = playful ? '#ffffff' : '#243246';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  fitted.lines.forEach((line, lineIndex) => {
    const lineY = -((fitted.lines.length - 1) * fitted.lineHeight) / 2 + lineIndex * fitted.lineHeight;
    context.fillText(line, playful ? 0 : height * 0.07, lineY, textWidth);
  });
  context.restore();
}

function drawBadges(context, badges, width, height, style) {
  const visibleBadges = badges.filter((badge) => String(badge || '').trim()).slice(0, 3);
  if (visibleBadges.length === 0) return;

  const isStory = height > width;
  if (isStory) {
    const badgeWidth = width * 0.76;
    const badgeHeight = height * 0.045;
    const gap = height * 0.014;
    const totalHeight = visibleBadges.length * badgeHeight + (visibleBadges.length - 1) * gap;
    const startY = height * 0.91 - totalHeight;
    visibleBadges.forEach((badge, index) => {
      drawBadge(context, badge.trim(), (width - badgeWidth) / 2, startY + index * (badgeHeight + gap), badgeWidth, badgeHeight, style, index, true);
    });
    return;
  }

  const gap = width * 0.018;
  const badgeWidth = (width * 0.88 - gap * (visibleBadges.length - 1)) / visibleBadges.length;
  const badgeHeight = height * 0.085;
  const startX = (width - (badgeWidth * visibleBadges.length + gap * (visibleBadges.length - 1))) / 2;
  const y = height * 0.865;
  visibleBadges.forEach((badge, index) => {
    drawBadge(context, badge.trim(), startX + index * (badgeWidth + gap), y, badgeWidth, badgeHeight, style, index, false);
  });
}

function getOptionsFromPage(options) {
  const read = (id) => document.getElementById(id)?.value?.trim() || '';
  const selectedStyle = document.querySelector('#style-options [data-style].active')?.dataset.style || 'playful';
  const selectedRatio = document.querySelector('#ratio-options [data-ratio].active')?.dataset.ratio || '1:1';
  return {
    fileName: options.fileName || document.getElementById('stl-upload')?.files?.[0]?.name || 'Model 3D',
    preset: options.preset || document.getElementById('scene-preset')?.value || 'custom',
    title: options.catalogText?.title || options.title || read('product-title'),
    subtitle: options.catalogText?.subtitle ?? options.subtitle ?? read('product-subtitle'),
    badges: options.catalogText?.badges || options.badges || [read('badge-1'), read('badge-2'), read('badge-3')],
    style: options.exportConfig?.style || options.style || selectedStyle,
    ratio: options.exportConfig?.ratio || options.ratio || selectedRatio,
    scenePrompt: options.aiPrompt || options.scenePrompt || read('ai-prompt'),
    backgroundImage: options.backgroundImage || options.backgroundUrl || options.sceneImageUrl || options.aiBackgroundUrl,
    threeStudio: options.threeStudio || window.ThreeStudio
  };
}

function showPosterPreview(canvas) {
  const preview = document.getElementById('poster-preview');
  if (preview && preview !== canvas) {
    preview.width = canvas.width;
    preview.height = canvas.height;
    preview.getContext('2d').drawImage(canvas, 0, 0);
    currentPosterCanvas = preview;
  } else {
    currentPosterCanvas = canvas;
    const previewImage = document.getElementById('preview-result-img');
    if (previewImage) {
      previewImage.src = canvas.toDataURL('image/png');
      previewImage.style.display = 'block';
      document.getElementById('preview-placeholder-box')?.classList.add('hidden');
    }
  }

  const dialog = document.getElementById('poster-preview-dialog');
  if (dialog) {
    if (typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
    else dialog.setAttribute('open', '');
    return;
  }

  document.getElementById('preview-modal')?.classList.remove('hidden');
}

/**
 * Generates a high-resolution product poster, updates the preview, and returns its canvas.
 * @param {object} options Product copy, export settings, optional background image, and ThreeStudio instance.
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function generatePoster(options = {}) {
  const settings = getOptionsFromPage(options);
  if (!EXPORT_SIZES[settings.ratio]) throw new RangeError(`Rasio ekspor tidak didukung: ${settings.ratio}`);
  if (!['playful', 'clean'].includes(settings.style)) throw new RangeError(`Gaya poster tidak didukung: ${settings.style}`);
  if (!settings.threeStudio || typeof settings.threeStudio.captureTransparentSnapshot !== 'function') {
    throw new Error('Mesin 3D belum tersedia untuk mengambil gambar produk.');
  }

  const size = EXPORT_SIZES[settings.ratio];
  const canvas = document.getElementById('poster-preview') || document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Browser tidak dapat membuat kanvas untuk poster.');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';

  if (settings.backgroundImage) {
    const composedPhoto = await loadImage(settings.backgroundImage);
    drawCover(context, composedPhoto, size.width, size.height);
  } else {
    const snapshot = settings.threeStudio.captureTransparentSnapshot({
      aspectRatio: size.width / size.height
    });
    drawFallbackBackground(context, size.width, size.height, settings.scenePrompt, options.sceneType || '');
    const productImage = await loadImage(snapshot);
    drawProduct(context, productImage, size.width, size.height);
  }

  if (settings.title) {
    drawTitle(context, settings.title, settings.subtitle, size.width, size.height, settings.style);
  }
  drawBadges(context, Array.isArray(settings.badges) ? settings.badges : [], size.width, size.height, settings.style);

  context.save();
  context.fillStyle = settings.style === 'playful' ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.55)';
  context.font = `600 ${Math.round(size.width * 0.014)}px Arial, sans-serif`;
  context.textAlign = 'right';
  context.textBaseline = 'bottom';
  context.fillText('3D PRODUCT STUDIO', size.width * 0.95, size.height * 0.97);
  context.restore();

  if (window.StudioDB && typeof window.StudioDB.saveCatalogHistory === 'function') {
    window.StudioDB.saveCatalogHistory({
      fileName: settings.fileName,
      title: settings.title || settings.fileName,
      subtitle: settings.subtitle,
      badges: (Array.isArray(settings.badges) ? settings.badges : []).filter(Boolean),
      prompt: settings.scenePrompt,
      preset: options.sceneType || settings.preset,
      style: settings.style,
      ratio: settings.ratio,
      backgroundUrl: ''
    });
  }

  currentPosterTitle = settings.title || settings.fileName || 'product';
  showPosterPreview(canvas);
  return canvas;
}

/**
 * Downloads the most recently generated poster as a full-resolution PNG.
 * @returns {boolean} Whether a poster was downloaded.
 */
export function downloadPosterPNG() {
  if (!currentPosterCanvas) {
    throw new Error('Buat poster terlebih dahulu sebelum mengunduh.');
  }

  const anchor = document.createElement('a');
  const safeName = currentPosterTitle
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .toLowerCase() || 'product';
  anchor.download = `${safeName}.png`;
  anchor.href = currentPosterCanvas.toDataURL('image/png');
  anchor.click();
  return true;
}