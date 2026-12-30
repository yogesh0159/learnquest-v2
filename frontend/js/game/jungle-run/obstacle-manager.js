import * as THREE from "three";

/**
 * Pooled lane obstacles.
 *  - rock : the supplied Stone_Sanctua GLB. Jump over it or change lane.
 *  - log  : a tree trunk across all three lanes, jump over it.       - arch : a crossbar over all three lanes, slide under it.
 *  - beam : overhead log across one lane, slide under it. No GLB exists for this, so it is a
 *           minimal wooden crossbar + posts, dressed with the supplied bush GLB.
 */
export class ObstacleManager {
  constructor({ scene, assets, rockPool = 8, beamPool = 4 }) {
    this.assets = assets; this.root = new THREE.Group(); this.root.name = "Obstacles"; scene.add(this.root);
    this.free = { rock: [], beam: [], log: [], arch: [] }; this.active = [];
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a4a26, roughness: 0.9 });
    this.beamGeo = new THREE.CylinderGeometry(0.16, 0.16, 2.0, 10); this.beamGeo.rotateZ(Math.PI / 2);
    this.postGeo = new THREE.CylinderGeometry(0.1, 0.13, 1.35, 8);
    this.wood = wood;
    for (let i = 0; i < rockPool; i++) this.free.rock.push(this._makeRock());
    for (let i = 0; i < beamPool; i++) this.free.beam.push(this._makeBeam());
    for (let i = 0; i < 3; i++) { this.free.log.push(this._makeLog()); this.free.arch.push(this._makeArch()); }
  }
  _makeRock() {
    const holder = new THREE.Group(); holder.visible = false; holder.name = "rockObstacle";
    const m = this.assets.instantiate("rock"); if (m) { m.scale.setScalar(1.0); holder.add(m); m.traverse((o) => { if (o.isMesh) { o.castShadow = true; } }); }
    const far = this.assets.hasLod("rock") ? this.assets.instantiate("rock", { lod: true }) : null; if (far) { far.visible = false; holder.add(far); }
    this.root.add(holder);
    return { kind: "rock", near: m, far, holder, x: 0, z: 0, halfX: 0.68, halfZ: 0.62, yBottom: 0, yTop: 1.05 };
  }
  _makeBeam() {
    const holder = new THREE.Group(); holder.visible = false; holder.name = "beamObstacle";
    const bar = new THREE.Mesh(this.beamGeo, this.wood); bar.position.y = 1.12; bar.castShadow = true;
    for (const sx of [-0.92, 0.92]) { const p = new THREE.Mesh(this.postGeo, this.wood); p.position.set(sx, 0.67, 0); p.castShadow = true; holder.add(p);
      const b = this.assets.instantiate("bush", { lod: true }); if (b) { b.scale.setScalar(0.5); b.position.set(sx * 1.02, 0.95, 0.05); holder.add(b); } }
    holder.add(bar);
    this.root.add(holder);
    return { kind: "beam", holder, x: 0, z: 0, halfX: 0.95, halfZ: 0.4, yBottom: 0.98, yTop: 1.3 };
  }
  _bush(holder, x, y, z, s) { const b = this.assets.instantiate("bush", { lod: true }); if (b) { b.scale.setScalar(s); b.position.set(x, y, z); holder.add(b); } }
  _makeLog() {
    const holder = new THREE.Group(); holder.visible = false; holder.name = "logObstacle"; const bark = (this.bark ||= new THREE.MeshStandardMaterial({ color: 0x6a4526, roughness: 0.95 })), cut = (this.cut ||= new THREE.MeshStandardMaterial({ color: 0xd9ad72, roughness: 0.9 }));
    const trunk = new THREE.Mesh((this.logGeo ||= new THREE.CylinderGeometry(0.37, 0.41, 6.5, 14, 1, true).rotateZ(Math.PI / 2)), bark); trunk.position.y = 0.39; trunk.castShadow = true; holder.add(trunk);
    for (const s of [-1, 1]) { const end = new THREE.Mesh((this.endGeo ||= new THREE.CircleGeometry(0.4, 14)), cut); end.position.set(s * 3.25, 0.39, 0); end.rotation.y = s * Math.PI / 2; holder.add(end); this._bush(holder, s * 3.35, 0, 0.1, 0.55); }
    for (const [x, a] of [[-1.5, 0.5], [0.9, -0.4], [2.2, 0.6]]) { const stub = new THREE.Mesh((this.stubGeo ||= new THREE.CylinderGeometry(0.07, 0.11, 0.42, 7)), bark); stub.position.set(x, 0.62, 0.22); stub.rotation.set(0.9, 0, a); holder.add(stub); }
    this.root.add(holder); return { kind: "log", holder, x: 0, z: 0, halfX: 3.2, halfZ: 0.38, yBottom: 0, yTop: 0.8 };
  }
  _makeArch() {
    const holder = new THREE.Group(); holder.visible = false; holder.name = "archObstacle";
    const bar = new THREE.Mesh((this.archGeo ||= new THREE.CylinderGeometry(0.17, 0.17, 6.9, 10).rotateZ(Math.PI / 2)), this.wood); bar.position.y = 1.14; bar.castShadow = true; holder.add(bar);
    for (const s of [-1, 1]) { const p = new THREE.Mesh((this.archPost ||= new THREE.CylinderGeometry(0.13, 0.17, 1.4, 8)), this.wood); p.position.set(s * 3.3, 0.7, 0); p.castShadow = true; holder.add(p); this._bush(holder, s * 3.3, 1.0, 0.05, 0.6); }
    this._bush(holder, -1.1, 1.12, 0, 0.3); this._bush(holder, 1.1, 1.12, 0, 0.3);
    this.root.add(holder); return { kind: "arch", holder, x: 0, z: 0, halfX: 3.2, halfZ: 0.4, yBottom: 0.98, yTop: 1.35 };
  }
  spawn(kind, x, z) {
    const o = this.free[kind].pop(); if (!o) return null;
    o.x = x; o.z = z; o.holder.position.set(x, 0, z); o.holder.rotation.y = kind === "rock" ? Math.random() * Math.PI * 2 : 0; o.holder.visible = true;
    this.active.push(o); return o;
  }
  release(o) { o.holder.visible = false; const i = this.active.indexOf(o); if (i >= 0) this.active.splice(i, 1); this.free[o.kind].push(o); }
  clear() { [...this.active].forEach((o) => this.release(o)); }
  update(dz) { for (let i = this.active.length - 1; i >= 0; i--) { const o = this.active[i]; o.z += dz; o.holder.position.z = o.z; if (o.far) { const near = o.z > -26; if (o.near.visible !== near) { o.near.visible = near; o.far.visible = !near; } } if (o.z > 12) this.release(o); } }
}
