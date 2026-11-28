import { Color, Matrix3, Matrix4, Vector3 } from 'three';

const keyLight = new Vector3(-.55, .7, .9).normalize();
const rimLight = new Vector3(.7, .3, -.8).normalize();
const highlight = new Vector3(-.35, .48, 1).normalize();

function prepareMesh(jacket) {
  const vertices = [];
  const faces = [];
  jacket.updateMatrixWorld(true);
  jacket.traverse((part) => {
    if (!part.isMesh) return;

    const { position, normal } = part.geometry.attributes;
    const index = part.geometry.index;
    const worldNormals = new Matrix3().getNormalMatrix(part.matrixWorld);
    const base = vertices.length;
    for (let i = 0; i < position.count; i++) {
      const world = new Vector3().fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld);
      vertices.push({ world, screen: new Vector3() });
    }

    const direction = new Vector3();
    const vertexNormal = new Vector3();
    const shade = new Color();
    const count = index?.count ?? position.count;
    for (let i = 0; i < count; i += 3) {
      const a = index ? index.getX(i) : i;
      const b = index ? index.getX(i + 1) : i + 1;
      const c = index ? index.getX(i + 2) : i + 2;
      direction.fromBufferAttribute(normal, a)
        .add(vertexNormal.fromBufferAttribute(normal, b))
        .add(vertexNormal.fromBufferAttribute(normal, c))
        .applyNormalMatrix(worldNormals);
      const light = 1.1 + Math.max(0, direction.dot(keyLight)) * 1.9 + Math.max(0, direction.dot(rimLight)) * 1.45;
      const shine = Math.max(0, direction.dot(highlight)) ** 15 * .035;
      shade.copy(part.material.color).multiplyScalar(light).addScalar(shine);
      faces.push({
        a: vertices[base + a].screen,
        b: vertices[base + b].screen,
        c: vertices[base + c].screen,
        color: `#${shade.getHexString()}`,
        depth: 0,
      });
    }
  });
  return { vertices, faces };
}

export function createCanvasRenderer(jacket) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return null;

  const { vertices, faces } = prepareMesh(jacket);
  const projection = new Matrix4();
  canvas.style.width = '100%';
  canvas.style.height = '100%';

  return {
    domElement: canvas,
    setSize(width, height) {
      const scale = Math.min(1, 560 / height);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
    },
    render(_scene, camera) {
      camera.updateMatrixWorld();
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const { width, height } = canvas;
      for (const { world, screen } of vertices) {
        screen.copy(world).applyMatrix4(projection);
        screen.x = (screen.x + 1) * width * .5;
        screen.y = (1 - screen.y) * height * .5;
      }
      for (const face of faces) face.depth = (face.a.z + face.b.z + face.c.z) / 3;
      faces.sort((left, right) => right.depth - left.depth);

      context.clearRect(0, 0, width, height);
      context.lineWidth = .6;
      context.lineJoin = 'round';
      for (const { a, b, c, color } of faces) {
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.lineTo(b.x, b.y);
        context.lineTo(c.x, c.y);
        context.closePath();
        context.fillStyle = color;
        context.strokeStyle = color;
        context.fill();
        context.stroke();
      }
    },
  };
}
