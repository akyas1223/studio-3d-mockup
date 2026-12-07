import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const MATERIAL_FINISHES = {
  matte: { roughness: 0.82, metalness: 0.05, clearcoat: 0 },
  glossy: { roughness: 0.16, metalness: 0.05, clearcoat: 0.85, clearcoatRoughness: 0.1 },
  metallic: { roughness: 0.26, metalness: 0.9, clearcoat: 0.3 }
};

const SNAPSHOT_MIN_DIMENSION = 2048;

const LIGHTING_PRESETS = {
  studio: {
    hemisphere: 1.35, sky: 0xffffff, ground: 0x64748b,
    key: 2.4, keyColor: 0xffffff, keyPosition: [4, 6, 5],
    fill: 1.15, fillColor: 0xffffff, fillPosition: [-5, 2, 3],
    rim: 1.7, rimColor: 0xffffff, rimPosition: [1, 4, -5]
  },
  warm: {
    hemisphere: 1.25, sky: 0xffedcf, ground: 0x76513b,
    key: 2.2, keyColor: 0xfff1d6, keyPosition: [3, 5, 4],
    fill: 1.0, fillColor: 0xffd7a3, fillPosition: [-4, 2, 4],
    rim: 1.55, rimColor: 0xffb36b, rimPosition: [0, 3, -4]
  },
  dramatic: {
    hemisphere: 1.05, sky: 0xcbd5e1, ground: 0x25304a,
    key: 2.8, keyColor: 0xffffff, keyPosition: [5, 3, 1],
    fill: 0.9, fillColor: 0x7087c9, fillPosition: [-4, 1, 3],
    rim: 2.2, rimColor: 0x8dbbff, rimPosition: [-2, 4, -5]
  }
};

/**
 * Builds an interactive, transparent Three.js product viewer.
 */
export class ThreeStudio {
  /**
   * @param {string|HTMLElement} containerTarget Canvas container or its element ID.
   */
  constructor(containerTarget = 'three-canvas-container') {
    this.container = typeof containerTarget === 'string'
      ? document.getElementById(containerTarget)
      : containerTarget;

    if (!this.container) {
      throw new Error(`Three.js container not found: ${containerTarget}`);
    }

    this.loader = new STLLoader();
    this.model = null;
    this.color = '#f8fafc';
    this.materialFinish = 'matte';
    this.lightingPreset = 'studio';
    this.animationFrame = null;
    this.disposed = false;
    this.lightingTransition = null;
    this.cameraTransition = null;

    this.scene = new THREE.Scene();
    this.scene.background = null;

    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    this.camera.position.set(4.5, 3.5, 5.5);
    this.initialCameraPosition = this.camera.position.clone();

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.container.clientWidth || 1, this.container.clientHeight || 1);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.setAttribute('aria-label', 'Pratinjau model produk 3D');
    this.renderer.domElement.tabIndex = 0;
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.minDistance = 2.2;
    this.controls.maxDistance = 20;
    this.controls.target.set(0, 0, 0);

    this.createStudioLights();
    this.applyLighting(this.lightingPreset);
    this.attachResizeHandling();
    this.animate();
  }

  /** Adds soft ambient fill plus key, fill, and rim studio lights. */
  createStudioLights() {
    this.hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x64748b, 1.35);
    this.scene.add(this.hemisphereLight);

    this.keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    this.keyLight.position.set(4, 6, 5);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 20;
    this.keyLight.shadow.camera.left = -4;
    this.keyLight.shadow.camera.right = 4;
    this.keyLight.shadow.camera.top = 4;
    this.keyLight.shadow.camera.bottom = -4;
    this.keyLight.shadow.bias = -0.00015;
    this.keyLight.shadow.normalBias = 0.02;
    this.keyLight.shadow.radius = 4;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0xffffff, 1.15);
    this.fillLight.position.set(-5, 2, 3);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(0xffffff, 1.7);
    this.rimLight.position.set(1, 4, -5);
    this.scene.add(this.rimLight);
  }

  /** Keeps the renderer and camera aspect ratio aligned with the canvas container. */
  attachResizeHandling() {
    this.resize = () => {
      if (this.disposed) return;
      const width = this.container.clientWidth;
      const height = this.container.clientHeight;
      if (width <= 0 || height <= 0) return;

      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(width, height);
    };

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.resize);
      this.resizeObserver.observe(this.container);
    } else {
      window.addEventListener('resize', this.resize);
    }
    this.resize();
  }

  /** Applies a named studio-lighting preset. */
  applyLighting(preset = 'studio') {
    const settings = LIGHTING_PRESETS[preset];
    if (!settings) {
      throw new RangeError(`Unknown lighting preset: ${preset}`);
    }

    this.lightingPreset = preset;
    this.lightingTransition = {
      hemisphereIntensity: settings.hemisphere,
      skyColor: new THREE.Color(settings.sky),
      groundColor: new THREE.Color(settings.ground),
      keyIntensity: settings.key,
      keyColor: new THREE.Color(settings.keyColor),
      keyPosition: new THREE.Vector3(...settings.keyPosition),
      fillIntensity: settings.fill,
      fillColor: new THREE.Color(settings.fillColor),
      fillPosition: new THREE.Vector3(...settings.fillPosition),
      rimIntensity: settings.rim,
      rimColor: new THREE.Color(settings.rimColor),
      rimPosition: new THREE.Vector3(...settings.rimPosition)
    };
  }

  /** Creates the current physical product material. */
  createProductMaterial() {
    return new THREE.MeshPhysicalMaterial({
      color: this.color,
      ...MATERIAL_FINISHES[this.materialFinish]
    });
  }

  /**
   * Loads STL data from a browser File or ArrayBuffer, centers it, and scales its largest dimension to 2.5 units.
   * @param {File|ArrayBuffer} source STL file or raw STL data.
   * @returns {Promise<THREE.Mesh>}
   */
  async loadSTLFile(source) {
    let geometry;
    try {
      const data = source instanceof ArrayBuffer ? source : await source.arrayBuffer();
      if (!(data instanceof ArrayBuffer) || data.byteLength === 0) {
        throw new Error('The STL file is empty or could not be read.');
      }

      geometry = this.loader.parse(data);
      this.prepareGeometry(geometry);
      return this.replaceModel(geometry);
    } catch (error) {
      if (geometry) geometry.dispose();
      console.error('[ThreeStudio] Failed to parse STL file.', error);
      throw new Error(`Gagal memuat file STL: ${error.message}`, { cause: error });
    }
  }

  /**
   * Loads an STL model from a URL, then centers and scales it.
   * @param {string} url URL to an STL file.
   * @returns {Promise<THREE.Mesh>}
   */
  loadSTLFromURL(url) {
    return new Promise((resolve, reject) => {
      this.loader.load(
        url,
        (geometry) => {
          try {
            this.prepareGeometry(geometry);
            resolve(this.replaceModel(geometry));
          } catch (error) {
            geometry.dispose();
            console.error(`[ThreeStudio] Failed to process STL from ${url}.`, error);
            reject(new Error(`Gagal memproses model STL dari URL: ${error.message}`, { cause: error }));
          }
        },
        undefined,
        (error) => {
          console.error(`[ThreeStudio] Failed to load STL from ${url}.`, error);
          reject(new Error(`Gagal memuat model STL dari URL: ${url}`, { cause: error }));
        }
      );
    });
  }

  /** Validates, centers, normalizes, and shades a loaded STL geometry. */
  prepareGeometry(geometry) {
    const position = geometry.getAttribute('position');
    if (!position || position.count === 0) {
      throw new Error('STL tidak berisi geometri yang dapat ditampilkan.');
    }

    geometry.computeBoundingBox();
    const size = new THREE.Vector3();
    geometry.boundingBox.getSize(size);
    const largestDimension = Math.max(size.x, size.y, size.z);
    if (!Number.isFinite(largestDimension) || largestDimension <= 0) {
      throw new Error('Ukuran geometri STL tidak valid.');
    }

    geometry.center();
    geometry.scale(2.5 / largestDimension, 2.5 / largestDimension, 2.5 / largestDimension);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }

  /** Replaces and disposes the previous model before adding the new one. */
  replaceModel(geometry) {
    if (this.model) {
      this.scene.remove(this.model);
      this.model.geometry.dispose();
      this.model.material.dispose();
    }

    this.model = new THREE.Mesh(geometry, this.createProductMaterial());
    this.model.castShadow = true;
    this.model.receiveShadow = true;
    this.scene.add(this.model);
    this.setCameraPreset('isometric');
    return this.model;
  }

  /** Updates the product color using a CSS hex color. */
  setColor(color) {
    if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) {
      throw new TypeError(`Invalid product color: ${color}`);
    }
    this.color = color;
    if (this.model) this.model.material.color.set(color);
  }

  /** Changes the product's physical material finish. */
  setMaterial(finish) {
    if (!Object.prototype.hasOwnProperty.call(MATERIAL_FINISHES, finish)) {
      throw new RangeError(`Unknown material finish: ${finish}`);
    }
    this.materialFinish = finish;
    if (this.model) {
      const previousMaterial = this.model.material;
      this.model.material = this.createProductMaterial();
      previousMaterial.dispose();
    }
  }

  /** Moves the camera to a front, isometric, top, side, or reset view. */
  setCameraPreset(preset) {
    const distance = this.model && this.model.geometry.boundingSphere
      ? Math.max(4.5, this.model.geometry.boundingSphere.radius * 4)
      : this.initialCameraPosition.length();

    const targetPosition = new THREE.Vector3();
    const targetUp = new THREE.Vector3(0, 1, 0);
    switch (preset) {
      case 'front':
        targetPosition.set(0, 0, distance);
        break;
      case 'top':
        targetPosition.set(0, distance, 0);
        targetUp.set(0, 0, -1);
        break;
      case 'side':
        targetPosition.set(distance, 0, 0);
        break;
      case 'isometric':
      case '3d':
        targetPosition.set(distance * 0.62, distance * 0.48, distance * 0.62);
        break;
      case 'reset':
        targetPosition.copy(this.initialCameraPosition).setLength(distance);
        break;
      default:
        throw new RangeError(`Unknown camera preset: ${preset}`);
    }

    this.cameraTransition = { position: targetPosition, up: targetUp };
  }

  /**
   * Renders a transparent, high-resolution PNG while restoring the interactive preview state.
   * @param {{aspectRatio?: number}} options Desired output aspect ratio; defaults to 1:1.
   * @returns {string} PNG data URL.
   */
  captureTransparentSnapshot({ aspectRatio = 1 } = {}) {
    if (!Number.isFinite(aspectRatio) || aspectRatio <= 0) {
      throw new TypeError(`Invalid snapshot aspect ratio: ${aspectRatio}`);
    }

    const width = aspectRatio >= 1
      ? Math.ceil(SNAPSHOT_MIN_DIMENSION * aspectRatio)
      : SNAPSHOT_MIN_DIMENSION;
    const height = aspectRatio >= 1
      ? SNAPSHOT_MIN_DIMENSION
      : Math.ceil(SNAPSHOT_MIN_DIMENSION / aspectRatio);
    const maxTextureSize = this.renderer.capabilities.maxTextureSize;
    if (width > maxTextureSize || height > maxTextureSize) {
      throw new RangeError(
        `Resolusi snapshot ${width}x${height} melebihi batas perangkat ${maxTextureSize}px.`
      );
    }

    const background = this.scene.background;
    const previousSize = this.renderer.getSize(new THREE.Vector2());
    const previousPixelRatio = this.renderer.getPixelRatio();
    const previousCameraAspect = this.camera.aspect;
    const previousCameraPosition = this.camera.position.clone();
    const previousCameraQuaternion = this.camera.quaternion.clone();
    const previousClearColor = this.renderer.getClearColor(new THREE.Color()).clone();
    const previousClearAlpha = this.renderer.getClearAlpha();

    try {
      this.scene.background = null;
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(width, height, false);

      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();

      const target = this.controls.target;
      const direction = previousCameraPosition.clone().sub(target);
      const cameraDistance = direction.length();
      if (cameraDistance > 0) {
        direction.divideScalar(cameraDistance);
      } else {
        direction.set(0, 0, 1);
      }

      const verticalHalfFov = THREE.MathUtils.degToRad(this.camera.fov / 2);
      const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * this.camera.aspect);
      const limitingHalfFov = Math.min(verticalHalfFov, horizontalHalfFov);
      const modelRadius = this.model?.geometry.boundingSphere?.radius || 0;
      const fitDistance = modelRadius > 0
        ? modelRadius / Math.sin(limitingHalfFov) * 1.1
        : cameraDistance;
      this.camera.position.copy(target).add(
        direction.multiplyScalar(Math.max(cameraDistance, fitDistance))
      );
      this.camera.lookAt(target);

      this.renderer.render(this.scene, this.camera);
      return this.renderer.domElement.toDataURL('image/png');
    } catch (error) {
      console.error('[ThreeStudio] Failed to capture transparent snapshot.', error);
      throw new Error(`Gagal mengambil snapshot transparan: ${error.message}`, { cause: error });
    } finally {
      this.scene.background = background;
      this.camera.aspect = previousCameraAspect;
      this.camera.position.copy(previousCameraPosition);
      this.camera.quaternion.copy(previousCameraQuaternion);
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(previousPixelRatio);
      this.renderer.setSize(previousSize.x, previousSize.y, false);
      this.renderer.setClearColor(previousClearColor, previousClearAlpha);
    }
  }

  /** Starts the render loop and updates damped orbit controls. */
  animate() {
    const renderFrame = () => {
      if (this.disposed) return;
      this.animationFrame = window.requestAnimationFrame(renderFrame);
      this.updateTransitions();
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    renderFrame();
  }

  /** Smoothly interpolates lights and camera toward the selected presets. */
  updateTransitions() {
    const factor = 0.1;
    const lighting = this.lightingTransition;
    if (lighting) {
      this.hemisphereLight.intensity += (lighting.hemisphereIntensity - this.hemisphereLight.intensity) * factor;
      this.hemisphereLight.color.lerp(lighting.skyColor, factor);
      this.hemisphereLight.groundColor.lerp(lighting.groundColor, factor);

      for (const [light, prefix] of [
        [this.keyLight, 'key'],
        [this.fillLight, 'fill'],
        [this.rimLight, 'rim']
      ]) {
        light.intensity += (lighting[`${prefix}Intensity`] - light.intensity) * factor;
        light.color.lerp(lighting[`${prefix}Color`], factor);
        light.position.lerp(lighting[`${prefix}Position`], factor);
      }

      if (Math.abs(this.keyLight.intensity - lighting.keyIntensity) < 0.001 &&
          Math.abs(this.fillLight.intensity - lighting.fillIntensity) < 0.001 &&
          Math.abs(this.rimLight.intensity - lighting.rimIntensity) < 0.001) {
        this.hemisphereLight.intensity = lighting.hemisphereIntensity;
        this.hemisphereLight.color.copy(lighting.skyColor);
        this.hemisphereLight.groundColor.copy(lighting.groundColor);
        this.keyLight.intensity = lighting.keyIntensity;
        this.keyLight.color.copy(lighting.keyColor);
        this.keyLight.position.copy(lighting.keyPosition);
        this.fillLight.intensity = lighting.fillIntensity;
        this.fillLight.color.copy(lighting.fillColor);
        this.fillLight.position.copy(lighting.fillPosition);
        this.rimLight.intensity = lighting.rimIntensity;
        this.rimLight.color.copy(lighting.rimColor);
        this.rimLight.position.copy(lighting.rimPosition);
        this.lightingTransition = null;
      }
    }

    const camera = this.cameraTransition;
    if (camera) {
      this.camera.position.lerp(camera.position, factor);
      this.camera.up.lerp(camera.up, factor).normalize();
      this.camera.lookAt(this.controls.target);
      if (this.camera.position.distanceToSquared(camera.position) < 0.0001) {
        this.camera.position.copy(camera.position);
        this.camera.up.copy(camera.up);
        this.cameraTransition = null;
      }
    }
  }

  /** Disposes renderer resources and unregisters resize handling. */
  dispose() {
    this.disposed = true;
    if (this.animationFrame !== null) window.cancelAnimationFrame(this.animationFrame);
    if (this.resizeObserver) this.resizeObserver.disconnect();
    else window.removeEventListener('resize', this.resize);

    if (this.model) {
      this.scene.remove(this.model);
      this.model.geometry.dispose();
      this.model.material.dispose();
      this.model = null;
    }
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

export default ThreeStudio;
