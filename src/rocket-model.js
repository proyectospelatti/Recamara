import * as T from 'three';

// Cohete: ojiva gris con punta de latón, cuerpo verde oliva, franja amarilla y cuatro aletas.
export function rocketModel() {
  const g = new T.Group(),
    olive = new T.MeshStandardMaterial({ color: 0x4f5638, roughness: 0.6, metalness: 0.2 }),
    steel = new T.MeshStandardMaterial({ color: 0x5c6058, roughness: 0.4, metalness: 0.6 }),
    brass = new T.MeshStandardMaterial({ color: 0xb08f4c, roughness: 0.3, metalness: 0.85 }),
    band = new T.MeshStandardMaterial({ color: 0xc9a33a, roughness: 0.5 }),
    fire = new T.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: 0.95, depthWrite: false });
  const add = (geo, mat, z) => {
    const m = new T.Mesh(geo.rotateX(-Math.PI / 2), mat);
    m.position.z = z;
    g.add(m);
    return m;
  };
  add(new T.ConeGeometry(0.04, 0.16, 16), steel, -0.36);
  add(new T.SphereGeometry(0.009, 8, 6), brass, -0.445);
  add(new T.CylinderGeometry(0.042, 0.042, 0.18, 16), steel, -0.2);
  add(new T.CylinderGeometry(0.03, 0.036, 0.36, 16), olive, 0.07);
  add(new T.CylinderGeometry(0.0305, 0.0305, 0.03, 16), band, -0.05);
  add(new T.CylinderGeometry(0.024, 0.02, 0.05, 12), steel, 0.27);
  for (let i = 0; i < 4; i++) {
    const fin = new T.Mesh(new T.BoxGeometry(0.004, 0.06, 0.09), olive);
    fin.position.set(0, 0, 0.21);
    fin.rotation.z = (i * Math.PI) / 2;
    fin.geometry.translate(0, 0.045, 0);
    g.add(fin);
  }
  // Llama del motor: un cono brillante que titila.
  const flame = add(new T.ConeGeometry(0.03, 0.34, 10, 1, true), fire, 0.46);
  flame.rotation.x = Math.PI; // la punta de la llama hacia atrás (+Z)
  flame.name = 'flame';
  g.traverse((m) => (m.castShadow = m.isMesh && m.material !== fire));
  return g;
}

