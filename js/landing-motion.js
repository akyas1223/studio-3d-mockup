/**
 * landing-motion.js
 * Smooth scroll (Lenis) dan animasi masuk/scroll (GSAP + ScrollTrigger)
 * untuk halaman beranda (index.html).
 */
(() => {
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) return;

  const hasLenis = typeof window.Lenis === 'function';
  const hasGsap = typeof window.gsap !== 'undefined';
  const hasScrollTrigger = hasGsap && typeof window.ScrollTrigger !== 'undefined';

  if (hasGsap && hasScrollTrigger) {
    window.gsap.registerPlugin(window.ScrollTrigger);
  }

  let lenis = null;
  if (hasLenis) {
    lenis = new window.Lenis({
      lerp: 0.085,
      smoothWheel: true,
      wheelMultiplier: 0.95
    });

    if (hasScrollTrigger) {
      lenis.on('scroll', window.ScrollTrigger.update);
    }

    if (hasGsap) {
      window.gsap.ticker.add((time) => {
        lenis.raf(time * 1000);
      });
      window.gsap.ticker.lagSmoothing(0);
    } else {
      const raf = (time) => {
        lenis.raf(time);
        requestAnimationFrame(raf);
      };
      requestAnimationFrame(raf);
    }

    // Smooth scroll untuk tautan anchor internal (#contoh-model, #cara-kerja, #fitur)
    document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
      anchor.addEventListener('click', (e) => {
        const id = anchor.getAttribute('href');
        if (!id || id === '#') return;
        const target = document.querySelector(id);
        if (!target) return;
        e.preventDefault();
        lenis.scrollTo(target, { offset: -76, duration: 1.1 });
      });
    });
  }

  if (!hasGsap) return;
  const gsap = window.gsap;

  // 1. Hero staggered entrance
  gsap.from('.hero-content > *', {
    y: 26,
    opacity: 0,
    duration: 0.85,
    stagger: 0.08,
    ease: 'power3.out',
    clearProps: 'transform,opacity'
  });

  gsap.from('.hero-visual', {
    y: 30,
    scale: 0.97,
    opacity: 0,
    duration: 0.95,
    delay: 0.16,
    ease: 'power3.out',
    clearProps: 'transform,opacity'
  });

  if (!hasScrollTrigger) return;

  // 2. Parallax halus pada ilustrasi kubus hero saat di-scroll
  gsap.to('.plate-drawing', {
    y: -18,
    ease: 'none',
    scrollTrigger: {
      trigger: '.hero',
      start: 'top top',
      end: 'bottom top',
      scrub: true
    }
  });

  // 3. Animasi bertahap kartu Contoh Model 3D
  gsap.from('.sample-card', {
    y: 32,
    opacity: 0,
    scale: 0.97,
    duration: 0.75,
    stagger: 0.1,
    ease: 'power3.out',
    clearProps: 'transform,opacity',
    scrollTrigger: {
      trigger: '.sample-gallery',
      start: 'top 85%',
      once: true
    }
  });

  // 4. Animasi bertahap kartu Cara Kerja & Fitur
  document.querySelectorAll('.grid-3').forEach((grid) => {
    const cards = grid.querySelectorAll('.card');
    if (!cards.length) return;
    gsap.from(cards, {
      y: 28,
      opacity: 0,
      duration: 0.7,
      stagger: 0.1,
      ease: 'power3.out',
      clearProps: 'transform,opacity',
      scrollTrigger: {
        trigger: grid,
        start: 'top 86%',
        once: true
      }
    });
  });
})();

/**
 * Pratinjau STL pada kartu Contoh Model 3D.
 * Satu WebGLRenderer dipakai bersama, hasilnya disalin ke tiap kanvas.
 * Render hanya saat kartu terlihat dan ada perubahan.
 */
(async () => {
  const canvases = [...document.querySelectorAll('.sample-3d-canvas')];
  if (!canvases.length) return;
  const markFailed = (canvas) => canvas.parentElement.classList.add('is-failed');

  let THREE, loader, renderer;
  try {
    THREE = await import('three');
    const { STLLoader } = await import('three/addons/loaders/STLLoader.js');
    loader = new STLLoader();
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (error) {
    console.error('[SamplePreview] Three.js gagal dimuat.', error);
    canvases.forEach(markFailed);
    return;
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ELEVATION = Math.atan(1 / Math.SQRT2); // isometrik, 35.26 derajat
  const SPEED = 0.8; // radian per detik
  const views = new Map();
  let frame = 0;
  let last = 0;

  // Bayangan lantai: gradasi lingkaran yang dipakai bersama
  const shade = document.createElement('canvas');
  shade.width = shade.height = 128;
  const brush = shade.getContext('2d');
  const gradient = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
  gradient.addColorStop(0.55, 'rgba(15, 23, 42, 0.2)');
  gradient.addColorStop(1, 'rgba(15, 23, 42, 0)');
  brush.fillStyle = gradient;
  brush.fillRect(0, 0, 128, 128);
  const shadowTexture = new THREE.CanvasTexture(shade);

  const draw = (view) => {
    const { canvas, ctx, scene, camera, radius, halfHeight } = view;
    const { width, height } = canvas;
    if (!ctx || !width || !height) return;
    const aspect = width / height;
    // Bingkai dihitung agar model tidak terpotong di sudut putar mana pun
    const vertical = halfHeight * Math.cos(ELEVATION) + radius * Math.sin(ELEVATION);
    const half = Math.max(vertical, radius / aspect) * 1.2;
    camera.left = -half * aspect;
    camera.right = half * aspect;
    camera.top = half;
    camera.bottom = -half;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(renderer.domElement, 0, 0);
  };

  const tick = (now) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    let busy = false;

    views.forEach((view) => {
      if (!view.visible) return;
      const spinning = view.hovered && !reducedMotion.matches;
      const ease = 1 - Math.exp(-dt * 6);
      view.speed += ((spinning ? SPEED : 0) - view.speed) * ease;
      if (spinning) {
        view.pivot.rotation.y += view.speed * dt;
      } else {
        // Kembali halus ke sudut awal lewat jalur terpendek
        view.speed = 0;
        const angle = view.pivot.rotation.y;
        const offset = Math.atan2(Math.sin(angle), Math.cos(angle));
        view.pivot.rotation.y = Math.abs(offset) < 0.002 ? 0 : offset * (1 - ease);
      }
      if (spinning || view.pivot.rotation.y !== 0) busy = true;
      draw(view);
    });

    frame = busy ? requestAnimationFrame(tick) : 0;
  };

  const wake = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const resizer = new ResizeObserver((entries) => {
    entries.forEach(({ target }) => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      target.width = Math.round(target.clientWidth * ratio);
      target.height = Math.round(target.clientHeight * ratio);
      const view = views.get(target);
      if (view) draw(view);
    });
  });

  const load = async (canvas) => {
    try {
      const geometry = await loader.loadAsync(canvas.dataset.stl);
      geometry.center();
      geometry.computeBoundingSphere();
      const scale = 1 / geometry.boundingSphere.radius;
      geometry.scale(scale, scale, scale);
      geometry.computeVertexNormals();

      const position = geometry.getAttribute('position');
      let radius = 0;
      let halfHeight = 0;
      for (let i = 0; i < position.count; i += 1) {
        radius = Math.max(radius, Math.hypot(position.getX(i), position.getZ(i)));
        halfHeight = Math.max(halfHeight, Math.abs(position.getY(i)));
      }

      const pivot = new THREE.Group();
      pivot.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
        color: canvas.dataset.color || '#e2e8f0',
        roughness: 0.45,
        metalness: 0.1,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1
      })));
      // Garis tepi tipis ala CAD agar bentuk terbaca di latar terang
      pivot.add(new THREE.LineSegments(
        new THREE.EdgesGeometry(geometry, 25),
        new THREE.LineBasicMaterial({ color: '#0f172a', transparent: true, opacity: 0.35 })
      ));

      const scene = new THREE.Scene();
      const key = new THREE.DirectionalLight(0xffffff, 2.2);
      key.position.set(-0.2, 1, 0.7);
      scene.add(pivot, new THREE.AmbientLight(0xffffff, 1.2), key);

      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(radius * 2.5, radius * 2.5),
        new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -halfHeight - 0.01;
      scene.add(floor);

      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
      const flat = Math.cos(ELEVATION) * Math.SQRT1_2;
      camera.position.set(flat, Math.sin(ELEVATION), flat).multiplyScalar(6);
      camera.lookAt(0, 0, 0);

      const card = canvas.closest('.sample-card');
      const view = {
        canvas, ctx: canvas.getContext('2d'), scene, camera, pivot,
        radius, halfHeight, visible: false, hovered: false, speed: 0
      };
      views.set(canvas, view);

      const setHover = (hovered) => {
        view.hovered = hovered;
        wake();
      };
      card.addEventListener('pointerenter', () => setHover(true));
      card.addEventListener('pointerleave', () => setHover(false));
      card.addEventListener('focus', () => setHover(true));
      card.addEventListener('blur', () => setHover(false));

      resizer.observe(canvas);
      visibility.observe(canvas);
    } catch (error) {
      console.error(`[SamplePreview] Gagal memuat ${canvas.dataset.stl}.`, error);
      markFailed(canvas);
    }
  };

  const visibility = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      const view = views.get(target);
      view.visible = isIntersecting;
      if (isIntersecting) {
        draw(view);
        wake();
      }
    });
  }, { rootMargin: '100px' });

  canvases.forEach(load);
})();