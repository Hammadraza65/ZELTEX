import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Minus, Plus, RotateCcw, RotateCw, Scan } from 'lucide-react';
import { createCanvasRenderer } from './canvas-renderer.js';
import { makeJacket } from './garment.js';

function createWebGLScene(scene) {
  let renderer;
  let room;
  let generator;
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
    if (!context) return null;
    renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.27;
    room = new RoomEnvironment();
    generator = new THREE.PMREMGenerator(renderer);
    const environment = generator.fromScene(room, .05);
    scene.environment = environment.texture;
    scene.environmentIntensity = .83;

    scene.add(new THREE.HemisphereLight('#faebd8', '#574130', 1.5));
    const key = new THREE.DirectionalLight('#fff2e0', 3.4);
    key.position.set(-3, 4, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#d5ac82', 2.5);
    rim.position.set(3, 1, -3);
    scene.add(rim);
    return { renderer, environment };
  } catch {
    renderer?.dispose();
    renderer?.forceContextLoss();
    return null;
  } finally {
    room?.dispose();
    generator?.dispose();
  }
}

function disposeJacket(jacket) {
  const materials = new Set();
  jacket.traverse((part) => {
    part.geometry?.dispose();
    if (part.material) materials.add(part.material);
  });
  for (const material of materials) {
    material.bumpMap?.dispose();
    material.dispose();
  }
}

export default function JacketViewer({ product }) {
  const { cut, tone } = product;
  const host = useRef(null);
  const view = useRef(null);
  const [softwareOnly, setSoftwareOnly] = useState(false);
  const [failure, setFailure] = useState(false);

  useEffect(() => {
    if (failure) return;
    const mount = host.current;
    const scene = new THREE.Scene();
    const webgl = softwareOnly ? null : createWebGLScene(scene);
    const jacket = makeJacket({ cut, tone }, { software: !webgl });
    const renderer = webgl?.renderer ?? createCanvasRenderer(jacket);
    if (!renderer) {
      disposeJacket(jacket);
      setFailure(true);
      return;
    }
    scene.add(jacket);

    const canvas = renderer.domElement;
    canvas.setAttribute('aria-hidden', 'true');
    mount.appendChild(canvas);
    function switchToCanvas(event) {
      event.preventDefault();
      setSoftwareOnly(true);
    }
    canvas.addEventListener('webglcontextlost', switchToCanvas);

    const camera = new THREE.PerspectiveCamera(38, 1, .1, 50);
    camera.position.set(0, .13, 4.3);
    const controls = new OrbitControls(camera, canvas);
    controls.enablePan = false;
    controls.minDistance = 1.95;
    controls.maxDistance = 6.7;
    controls.minPolarAngle = .35;
    controls.maxPolarAngle = Math.PI - .35;
    controls.saveState();

    let frame;
    function render() {
      if (frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        try {
          renderer.render(scene, camera);
        } catch {
          if (webgl) setSoftwareOnly(true);
          else setFailure(true);
        }
      });
    }
    function resize() {
      const { clientWidth: width, clientHeight: height } = mount;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.zoom = Math.min(1, camera.aspect / .9);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      render();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(mount);
    controls.addEventListener('change', render);
    view.current = {
      turn(direction) {
        camera.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), direction * Math.PI / 6);
        controls.update();
      },
      zoom(factor) {
        camera.position.setLength(THREE.MathUtils.clamp(camera.position.length() * factor, controls.minDistance, controls.maxDistance));
        controls.update();
      },
      reset() { controls.reset(); },
    };
    resize();
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      disposeJacket(jacket);
      canvas.removeEventListener('webglcontextlost', switchToCanvas);
      webgl?.environment.dispose();
      webgl?.renderer.dispose();
      webgl?.renderer.forceContextLoss();
      canvas.remove();
      view.current = null;
    };
  }, [cut, tone, softwareOnly, failure]);

  return (
    <div className="jacket-viewer">
      {failure ? <div className="viewer-fallback"><img src={product.image} alt={product.name} /><p role="status">3D rendering is unavailable on this device.</p></div> : <>
        <div className="viewer-canvas" ref={host} />
        <div className="viewer-controls" aria-label="3D view controls">
          <button className="icon-button" aria-label="Rotate left" onClick={() => view.current?.turn(-1)}><RotateCcw size={18} /></button>
          <button className="icon-button" aria-label="Rotate right" onClick={() => view.current?.turn(1)}><RotateCw size={18} /></button>
          <button className="icon-button" aria-label="Zoom in" onClick={() => view.current?.zoom(.85)}><Plus size={19} /></button>
          <button className="icon-button" aria-label="Zoom out" onClick={() => view.current?.zoom(1.18)}><Minus size={19} /></button>
          <button className="icon-button" aria-label="Reset view" onClick={() => view.current?.reset()}><Scan size={18} /></button>
        </div>
      </>}
    </div>
  );
}
