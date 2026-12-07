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

/** Draws an image using object-fit: cover geometry. */
function drawCover(context, image, width, height) {
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const drawWidth = image.naturalWidth * scale;
  const drawHeight = image.naturalHeight * scale;
  context.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
}

/** Draws a studio gradient background when no usable scene image is available. */
function drawFallbackBackground(context, width, height, scenePrompt = '') {
  const prompt = scenePrompt.toLowerCase();
  let colors = ['#e5dafa', '#d7e7f5', '#c5d8e8'];
  if (/\b(cozy|warm|wood|golden|hangat|kayu)\b/.test(prompt)) {
    colors = ['#f5dfc2', '#e7c99f', '#c7a582'];
  } else if (/\b(festive|gift|pink|rose|kado|hadiah)\b/.test(prompt)) {
    colors = ['#f8e1e9', '#f4d9c7', '#dfc7df'];
  } else if (/\b(desk|modern|keyboard|tech|meja kerja)\b/.test(prompt)) {
    colors = ['#d8e5f2', '#b9c9de', '#899bb5'];
  }

  const gradient = context.createLinearGradient(0, 0, width * 0.9, height);
  gradient.addColorStop(0, colors[0]);
  gradient.addColorStop(0.48, colors[1]);
  gradient.addColorStop(1, colors[2]);
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);

  const glow = context.createRadialGradient(width * 0.7, height * 0.3, 10, width * 0.7, height * 0.3, width * 0.72);
  glow.addColorStop(0, 'rgba(255,255,255,0.82)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);

  const horizon = height * 0.74;
  const floor = context.createLinearGradient(0, horizon, 0, height);
  floor.addColorStop(0, 'rgba(255,255,255,0.08)');
  floor.addColorStop(1, 'rgba(255,255,255,0.62)');
  context.fillStyle = floor;
  context.fillRect(0, horizon, width, height - horizon);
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
  const titleTop = height * (isStory ? 0.075 : 0.065);
  const titleHeight = height * (isStory ? 0.145 : 0.19);
  const titleX = width / 2;
  const playful = style === 'playful';
  const titleOptions = {
    maxWidth: width * 0.84,
    maxHeight: titleHeight,
    fontFamily: playful ? '"Trebuchet MS", Arial, sans-serif' : 'Arial, sans-serif',
    fontWeight: playful ? '900' : '750',
    baseSize: width * (playful ? 0.078 : 0.064),
    minSize: width * 0.028,
    lineHeightRatio: 1.08,
    color: playful ? '#ffffff' : '#182230',
    stroke: playful ? '#5140b8' : null,
    shadow: playful ? 'rgba(40,31,104,0.34)' : 'rgba(22,34,52,0.12)'
  };
  drawWrappedText(context, title, titleX, titleTop + titleHeight / 2, titleOptions);

  if (subtitle) {
    const subtitleTop = titleTop + titleHeight * 0.68;
    drawWrappedText(
      context,
      subtitle,
      titleX,
      subtitleTop + height * (isStory ? 0.045 : 0.035),
      {
        maxWidth: width * 0.78,
        maxHeight: height * 0.075,
        fontFamily: 'Arial, sans-serif',
        fontWeight: '500',
        baseSize: width * 0.029,
        minSize: width * 0.018,
        lineHeightRatio: 1.2,
        color: playful ? '#514b78' : '#536273',
        stroke: playful ? 'rgba(255,255,255,0.88)' : null,
        shadow: playful ? 'rgba(255,255,255,0.35)' : null
      }
    );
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
    y: height * (isStory ? 0.27 : 0.28),
    width: width * 0.84,
    height: height * (isStory ? 0.45 : 0.44)
  };
  const centerX = width / 2;
  const shadowY = productBox.y + productBox.height * 0.79;

  const shadow = context.createRadialGradient(
    centerX, shadowY, width * 0.015,
    centerX, shadowY, width * 0.3
  );
  shadow.addColorStop(0, 'rgba(35,47,63,0.25)');
  shadow.addColorStop(0.55, 'rgba(35,47,63,0.1)');
  shadow.addColorStop(1, 'rgba(35,47,63,0)');
  context.fillStyle = shadow;
  context.beginPath();
  context.ellipse(centerX, shadowY, width * 0.29, height * 0.035, 0, 0, Math.PI * 2);
  context.fill();

  const bounds = getVisibleImageBounds(image);
  const source = bounds || { x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight };
  const scale = Math.min(productBox.width / source.width, productBox.height / source.height);
  const drawWidth = source.width * scale;
  const drawHeight = source.height * scale;
  const x = (width - drawWidth) / 2;
  const y = productBox.y + (productBox.height - drawHeight) / 2;

  context.save();
  context.shadowColor = 'rgba(31,43,59,0.16)';
  context.shadowBlur = width * 0.018;
  context.shadowOffsetY = height * 0.012;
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
  if (!settings.title) throw new Error('Judul produk wajib diisi sebelum membuat poster.');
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

  let backgroundSource = settings.backgroundImage;
  let generatedBgUrl = '';

  if (!backgroundSource && window.StudioDB && settings.scenePrompt) {
    generatedBgUrl = window.StudioDB.buildAIBackgroundURL(settings.scenePrompt, settings.ratio);
    backgroundSource = generatedBgUrl;
  }

  if (backgroundSource) {
    try {
      const background = window.StudioDB && typeof window.StudioDB.loadImageElement === 'function'
        ? await window.StudioDB.loadImageElement(backgroundSource)
        : await loadImage(backgroundSource);
      drawCover(context, background, size.width, size.height);
    } catch (error) {
      console.warn('[PosterMaker] Latar AI tidak tersedia; menggunakan latar studio.', error);
      drawFallbackBackground(context, size.width, size.height, settings.scenePrompt);
    }
  } else {
    drawFallbackBackground(context, size.width, size.height, settings.scenePrompt);
  }

  const snapshot = settings.threeStudio.captureTransparentSnapshot();
  const productImage = await loadImage(snapshot);
  drawTitle(context, settings.title, settings.subtitle, size.width, size.height, settings.style);
  drawProduct(context, productImage, size.width, size.height);
  drawBadges(context, Array.isArray(settings.badges) ? settings.badges : [], size.width, size.height, settings.style);

  context.save();
  context.fillStyle = settings.style === 'playful' ? 'rgba(255,255,255,0.76)' : 'rgba(36,50,70,0.58)';
  context.font = `600 ${Math.round(size.width * 0.014)}px Arial, sans-serif`;
  context.textAlign = 'right';
  context.textBaseline = 'bottom';
  context.fillText('3D PRODUCT STUDIO', size.width * 0.95, size.height * 0.97);
  context.restore();

  if (window.StudioDB && typeof window.StudioDB.saveCatalogHistory === 'function') {
    window.StudioDB.saveCatalogHistory({
      fileName: settings.fileName,
      title: settings.title,
      subtitle: settings.subtitle,
      badges: (Array.isArray(settings.badges) ? settings.badges : []).filter(Boolean),
      prompt: settings.scenePrompt,
      preset: settings.preset,
      style: settings.style,
      ratio: settings.ratio,
      backgroundUrl: generatedBgUrl || (typeof backgroundSource === 'string' ? backgroundSource : '')
    });
  }

  currentPosterTitle = settings.title;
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