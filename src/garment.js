import * as THREE from 'three';

const tau = Math.PI * 2;
const vector = ([x, y, z]) => new THREE.Vector3(x, y, z);

function leatherMap() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  const context = canvas.getContext('2d');
  const image = context.createImageData(canvas.width, canvas.height);
  let seed = 73;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      seed = (seed * 16807) % 2147483647;
      const grain = Math.sin(x * .74 + Math.sin(y * 1.19)) * Math.cos(y * .91) * 22;
      const pixel = 129 + grain + (seed % 55) - 27;
      image.data.set([pixel, pixel, pixel, 255], (y * canvas.width + x) * 4);
    }
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(5, 4);
  return texture;
}

function mesh(geometry, material, position) {
  const part = new THREE.Mesh(geometry, material);
  if (position) part.position.set(...position);
  return part;
}

function skin(rows, section, material, columns = 64) {
  const vertices = [];
  const uv = [];
  const indexes = [];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const u = column / columns;
      const v = row / rows;
      vertices.push(...section(v, u));
      uv.push(u, v);
      if (row && column) {
        const end = row * (columns + 1) + column;
        const start = end - columns - 2;
        indexes.push(start, end, end - 1, start, start + 1, end);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indexes);
  geometry.computeVertexNormals();
  return mesh(geometry, material);
}

function welt(points, material, radius, segments, sides) {
  const curve = new THREE.CatmullRomCurve3(points.map(vector));
  return mesh(new THREE.TubeGeometry(curve, segments, radius, sides, false), material);
}

function panel(points, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geometry.setIndex(points.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]);
  geometry.computeVertexNormals();
  return mesh(geometry, material);
}

export function makeJacket(product, { software = false } = {}) {
  const biker = product.cut === 'Biker';
  const bomber = product.cut === 'Bomber';
  const jacket = new THREE.Group();
  const bumpMap = software ? null : leatherMap();
  const resolution = software ? .5 : 1;
  const surface = (rows, section, material, columns = 64) =>
    skin(Math.ceil(rows * resolution), section, material, Math.ceil(columns * resolution));
  const seam = (points, material, radius = .012) =>
    welt(points, material, radius, software ? 14 : 24, software ? 4 : 6);
  const tone = new THREE.Color(product.tone);
  const leather = new THREE.MeshPhysicalMaterial({
    color: tone, roughness: .54, metalness: .065, clearcoat: .18, clearcoatRoughness: .44,
    bumpMap, bumpScale: .024, side: THREE.DoubleSide,
  });
  const edge = new THREE.MeshStandardMaterial({ color: tone.clone().multiplyScalar(.65), roughness: .67, side: THREE.DoubleSide });
  const satin = new THREE.MeshStandardMaterial({ color: '#131313', roughness: .96, side: THREE.DoubleSide });
  const metal = new THREE.MeshStandardMaterial({ color: '#aaa8a0', metalness: .78, roughness: .28 });
  const stitch = new THREE.MeshStandardMaterial({ color: tone.clone().lerp(new THREE.Color('#a8947d'), .33), roughness: .8 });
  const torso = new THREE.CatmullRomCurve3([
    [-.91, .43, .22], [-.72, .47, .24], [-.36, .49, .28], [.05, .53, .30],
    [.40, .58, .29], [.57, .54, .24], [.66, .37, .20], [.76, .25, .18],
  ].map(vector));

  function torsoSection(v, u, scale = 1) {
    const [y, width, depth] = torso.getPoint(v).toArray();
    const gap = biker ? Math.max(0, y - .08) * 1.67 : Math.max(0, y - .63) * .5;
    const angle = gap + u * (tau - 2 * gap);
    const front = Math.cos(angle);
    const ripple = Math.sin(angle * 6 + y * 8) * .008 + Math.sin(y * 26 + angle * 3) * .006;
    return [(width + ripple) * Math.sin(angle) * scale, y, (depth + ripple) * Math.sign(front) * Math.pow(Math.abs(front), .57) * scale];
  }

  jacket.add(surface(50, torsoSection, leather));
  jacket.add(surface(24, (v, u) => torsoSection(.60 + v * .4, u, .945), satin));
  const hemY = bomber ? -.858 : -.9;
  jacket.add(surface(8, (v, u) => {
    const a = u * tau;
    const ribs = bomber ? Math.cos(a * 104) * .005 : 0;
    return [(bomber ? .45 + ribs : .433) * Math.sin(a), hemY + (v - .5) * (bomber ? .135 : .04), (.224 + ribs) * Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), .57)];
  }, edge, 160));
  jacket.add(seam(Array.from({ length: 33 }, (_, index) => torsoSection(.08, index / 32)), stitch, .0035));

  for (const direction of [-1, 1]) {
    const sleeve = new THREE.CatmullRomCurve3([
      [direction * .44, .46, -.008], [direction * .55, .40, -.012], [direction * .63, .25, -.018],
      [direction * .72, -.03, -.03], [direction * .78, -.34, -.055], [direction * .85, -.68, -.034],
      [direction * .91, -1.01, -.005],
    ].map(vector));
    function sleeveSection(v, u, cuff = false) {
      const center = sleeve.getPoint(v);
      const tangent = sleeve.getTangent(v);
      const side = new THREE.Vector3(-tangent.y, tangent.x, 0).normalize();
      const angle = u * tau;
      const radius = .23 - .118 * v + Math.sin(angle * 3 + v * 30) * .012 + (cuff ? .008 : 0);
      center.addScaledVector(side, radius * Math.cos(angle));
      center.z += radius * .84 * Math.sin(angle);
      return center.toArray();
    }
    jacket.add(surface(36, sleeveSection, leather, 44));
    jacket.add(surface(8, (v, u) => sleeveSection(.91 + v * .09, u, true), edge, 48));
    jacket.add(seam(Array.from({ length: 33 }, (_, index) => sleeveSection(.93, index / 32, true)), stitch, .0035));
    jacket.add(seam(Array.from({ length: 20 }, (_, index) => sleeveSection(index / 26, .65)), edge, .006));

    const pocket = [[direction * .29, -.58, .262], [direction * .36, -.41, .237], [direction * .39, -.28, .219]];
    jacket.add(seam(pocket, edge, .024));
    jacket.add(seam(pocket.map(([x, y, z]) => [x, y, z + .014]), bomber ? stitch : metal, .005));
    jacket.add(seam([[direction * .22, .59, .146], [direction * .38, .53, .166], [direction * .49, .43, .131], [direction * .56, .23, .125]], stitch, .004));

    if (biker) {
      const lapel = [[direction * .18, .745, .16], [direction * .40, .57, .21], [direction * .23, .28, .344], [direction * .045, .10, .319]];
      jacket.add(panel(lapel, leather));
      jacket.add(seam(lapel, edge, .013));
      jacket.add(mesh(new THREE.SphereGeometry(.022, 10, 8), metal, [direction * .34, .536, .244]));
    } else if (bomber) {
      const lapel = [[direction * .16, .753, .161], [direction * .32, .66, .186], [direction * .38, .42, .217], [direction * .125, .49, .318]];
      jacket.add(panel(lapel, leather));
      jacket.add(seam(lapel, edge, .009));
    }
  }

  if (!biker) {
    jacket.add(surface(10, (v, u) => {
      const a = .06 + u * (tau - .12);
      return [(.246 - v * .012) * Math.sin(a), .71 + v * (bomber ? .071 : .125), .18 * Math.cos(a)];
    }, leather));
  }
  const zipper = biker
    ? [[-.12, -.89, .231], [-.14, -.63, .267], [-.14, -.30, .298], [-.11, -.05, .313], [.03, .11, .329], [.29, .38, .279]]
    : [[0, -.9, .231], [0, -.65, .252], [0, -.34, .294], [0, .06, .322], [0, .37, .31], [0, .60, .237], [0, .73, .196]];
  jacket.add(seam(zipper, edge, .027));
  jacket.add(seam(zipper.map(([x, y, z]) => [x, y, z + .016]), metal, .009));
  const pull = mesh(new THREE.BoxGeometry(.032, .066, .018), metal, [zipper.at(-1)[0], zipper.at(-1)[1] - .038, zipper.at(-1)[2] + .028]);
  pull.rotation.z = biker ? -.49 : .08;
  jacket.add(pull);
  if (biker) jacket.add(mesh(new THREE.TorusGeometry(.041, .008, 6, 4), metal, [-.04, -.84, .251]));

  jacket.position.y = .06;
  return jacket;
}
