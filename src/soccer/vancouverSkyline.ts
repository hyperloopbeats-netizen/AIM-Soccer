import * as THREE from 'three';

function createBuildingFacadeTexture(
  baseHex: string,
  litHex: string,
  warmLitHex: string,
  rows: number,
  cols: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle architectural glass mullion bands
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let c = 0; c < cols; c++) {
    ctx.fillRect((c / cols) * 256, 0, 2, 512);
  }

  const cw = 256 / cols;
  const rh = 512 / rows;
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 0; c < cols; c++) {
      const hash = Math.sin(r * 19.3 + c * 7.7) * 43758.5453;
      const frac = hash - Math.floor(hash);
      if (frac > 0.42) {
        ctx.fillStyle = frac > 0.78 ? warmLitHex : litHex;
        ctx.fillRect(c * cw + 3, r * rh + 3, Math.max(2, cw - 6), Math.max(2, rh - 5));
      } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
        ctx.fillRect(c * cw + 3, r * rh + 3, Math.max(2, cw - 6), Math.max(2, rh - 5));
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function buildDowntownVancouver(
  parent: THREE.Group,
  disposables: Array<{ dispose: () => void }>
): { windowMaterials: THREE.MeshStandardMaterial[] } {
  const cityGroup = new THREE.Group();
  const windowMaterials: THREE.MeshStandardMaterial[] = [];

  // 1. Burrard Inlet & False Creek Harbor Water Plane
  const waterGeo = new THREE.PlaneGeometry(540, 440);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0c4a6e,
    roughness: 0.22,
    metalness: 0.55,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(0, -0.35, -35);
  cityGroup.add(waterMesh);
  disposables.push(waterGeo, waterMat);

  // 2. Concrete Downtown Peninsula & False Creek Seawall Promenade
  const seawallBaseGeo = new THREE.BoxGeometry(275, 1.4, 210);
  const seawallMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.86,
    metalness: 0.08,
  });
  const seawallBase = new THREE.Mesh(seawallBaseGeo, seawallMat);
  seawallBase.position.set(0, -0.72, 16);
  cityGroup.add(seawallBase);
  disposables.push(seawallBaseGeo, seawallMat);

  // Seawall pedestrian rim along False Creek harbor edge
  const promenadeGeo = new THREE.BoxGeometry(278, 0.45, 5.2);
  const promenadeMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.72,
    metalness: 0.1,
  });
  const northPromenade = new THREE.Mesh(promenadeGeo, promenadeMat);
  northPromenade.position.set(0, 0.12, -88);
  const westPromenade = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.45, 210), promenadeMat);
  westPromenade.position.set(-136, 0.12, 16);
  const eastPromenade = new THREE.Mesh(westPromenade.geometry, promenadeMat);
  eastPromenade.position.set(136, 0.12, 16);
  cityGroup.add(northPromenade, westPromenade, eastPromenade);
  disposables.push(promenadeGeo, promenadeMat, westPromenade.geometry);

  // 3. Greenbelt / Stanley Park Seawall Lawn & Evergreen Conifers
  const parkLawnGeo = new THREE.BoxGeometry(246, 0.18, 36);
  const parkLawnMat = new THREE.MeshStandardMaterial({
    color: 0x1e5631,
    roughness: 0.9,
  });
  const parkLawn = new THREE.Mesh(parkLawnGeo, parkLawnMat);
  parkLawn.position.set(0, 0.02, -68);
  cityGroup.add(parkLawn);
  disposables.push(parkLawnGeo, parkLawnMat);

  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.4, 2.2, 6);
  const pineGeo = new THREE.ConeGeometry(1.75, 5.8, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x452b18, roughness: 0.9 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x164e2e, roughness: 0.85 });
  disposables.push(trunkGeo, pineGeo, trunkMat, pineMat);

  const treeCoords: Array<[number, number, number]> = [];
  for (let x = -118; x <= 118; x += 11) {
    treeCoords.push([x + ((x * 7) % 3), -83 + (Math.abs(x) % 5) * 0.6, 0.85 + (Math.abs(x) % 4) * 0.16]);
    if (Math.abs(x) > 68) {
      treeCoords.push([x, -56, 0.9 + (Math.abs(x) % 3) * 0.14]);
    }
  }
  for (let z = -66; z <= 64; z += 13) {
    treeCoords.push([-125, z, 0.95]);
    treeCoords.push([125, z, 1.0]);
  }
  const treeTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const treeCrowns = new THREE.InstancedMesh(pineGeo, pineMat, treeCoords.length);
  const dummy = new THREE.Object3D();
  treeCoords.forEach(([tx, tz, sc], i) => {
    dummy.position.set(tx, 1.1 * sc, tz);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    treeTrunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 3.8 * sc, tz);
    dummy.updateMatrix();
    treeCrowns.setMatrixAt(i, dummy.matrix);
  });
  cityGroup.add(treeTrunks, treeCrowns);

  // 4. Downtown Vancouver Glass Towers (Coastal Teal, Ice Blue, Charcoal & Warm Lit Windows)
  const facadeTexA = createBuildingFacadeTexture('#1e3a5f', '#7dd3fc', '#fde68a', 26, 8);
  const facadeTexB = createBuildingFacadeTexture('#253347', '#93c5fd', '#fed7aa', 22, 6);
  const facadeTexC = createBuildingFacadeTexture('#134e4a', '#5eead4', '#fef08a', 28, 7);
  disposables.push(facadeTexA, facadeTexB, facadeTexC);

  const towerMatA = new THREE.MeshStandardMaterial({
    map: facadeTexA,
    roughness: 0.25,
    metalness: 0.45,
    emissive: 0x1e3a5f,
    emissiveMap: facadeTexA,
    emissiveIntensity: 0.42,
  });
  const towerMatB = new THREE.MeshStandardMaterial({
    map: facadeTexB,
    roughness: 0.28,
    metalness: 0.4,
    emissive: 0x1e293b,
    emissiveMap: facadeTexB,
    emissiveIntensity: 0.38,
  });
  const towerMatC = new THREE.MeshStandardMaterial({
    map: facadeTexC,
    roughness: 0.22,
    metalness: 0.5,
    emissive: 0x0f3d3e,
    emissiveMap: facadeTexC,
    emissiveIntensity: 0.45,
  });
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.35,
    metalness: 0.65,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  windowMaterials.push(towerMatA, towerMatB, towerMatC);
  disposables.push(towerMatA, towerMatB, towerMatC, crownMat, beaconMat);

  const towerMats = [towerMatA, towerMatB, towerMatC];
  const towerSpecs: Array<{
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    matIdx: number;
    stepped?: boolean;
    spire?: boolean;
  }> = [
    // North skyline behind upper grandstand & harbourfront
    { x: -102, z: -74, w: 12, d: 11, h: 42, matIdx: 0, stepped: true },
    { x: -84, z: -72, w: 14, d: 12, h: 58, matIdx: 2, stepped: true, spire: true },
    { x: -64, z: -75, w: 11, d: 11, h: 36, matIdx: 1 },
    { x: -46, z: -73, w: 13, d: 12, h: 52, matIdx: 0, stepped: true },
    { x: -24, z: -76, w: 15, d: 12, h: 46, matIdx: 2 },
    { x: -2, z: -74, w: 14, d: 12, h: 64, matIdx: 0, stepped: true, spire: true },
    { x: 22, z: -75, w: 12, d: 11, h: 40, matIdx: 1 },
    { x: 44, z: -72, w: 14, d: 13, h: 56, matIdx: 2, stepped: true },
    { x: 66, z: -74, w: 13, d: 11, h: 48, matIdx: 0, spire: true },
    { x: 88, z: -72, w: 14, d: 12, h: 61, matIdx: 1, stepped: true },
    { x: 108, z: -75, w: 12, d: 11, h: 38, matIdx: 2 },

    // West Yaletown / Coal Harbour flank
    { x: -108, z: -42, w: 13, d: 13, h: 50, matIdx: 2, stepped: true },
    { x: -112, z: -14, w: 14, d: 12, h: 44, matIdx: 0 },
    { x: -110, z: 16, w: 13, d: 13, h: 54, matIdx: 1, spire: true },
    { x: -106, z: 46, w: 12, d: 12, h: 39, matIdx: 2 },

    // East False Creek / Olympic Village flank
    { x: 108, z: -42, w: 14, d: 12, h: 47, matIdx: 1, stepped: true },
    { x: 112, z: -12, w: 13, d: 13, h: 57, matIdx: 0, spire: true },
    { x: 110, z: 18, w: 14, d: 12, h: 42, matIdx: 2 },
    { x: 106, z: 46, w: 12, d: 12, h: 35, matIdx: 1 },
  ];

  const spireGeo = new THREE.CylinderGeometry(0.12, 0.28, 12, 6);
  const podiumGeo = new THREE.BoxGeometry(1, 5.5, 1);
  disposables.push(spireGeo, podiumGeo);

  for (const spec of towerSpecs) {
    const tGroup = new THREE.Group();
    tGroup.position.set(spec.x, 0, spec.z);

    // Architectural podium base
    const podium = new THREE.Mesh(podiumGeo, crownMat);
    podium.scale.set(spec.w * 1.15, 1, spec.d * 1.15);
    podium.position.y = 2.75;
    tGroup.add(podium);

    const mainGeo = new THREE.BoxGeometry(spec.w, spec.h, spec.d);
    disposables.push(mainGeo);
    const mainTower = new THREE.Mesh(mainGeo, towerMats[spec.matIdx]);
    mainTower.position.y = spec.h / 2 + 2;
    tGroup.add(mainTower);

    if (spec.stepped) {
      const upperGeo = new THREE.BoxGeometry(spec.w * 0.68, spec.h * 0.24, spec.d * 0.68);
      disposables.push(upperGeo);
      const upper = new THREE.Mesh(upperGeo, towerMats[spec.matIdx]);
      upper.position.y = spec.h + 2 + spec.h * 0.12;
      tGroup.add(upper);

      const trimGeo = new THREE.BoxGeometry(spec.w * 0.71, 0.65, spec.d * 0.71);
      disposables.push(trimGeo);
      const trim = new THREE.Mesh(trimGeo, beaconMat);
      trim.position.y = spec.h + 2 + spec.h * 0.24 + 0.3;
      tGroup.add(trim);
    }

    if (spec.spire) {
      const spire = new THREE.Mesh(spireGeo, crownMat);
      spire.position.y = spec.h + (spec.stepped ? spec.h * 0.24 : 0) + 8;
      tGroup.add(spire);
    }

    cityGroup.add(tGroup);
  }

  // 5. Vancouver Harbour Centre Look-Out Tower (North-West Skyline Landmark)
  const hcGroup = new THREE.Group();
  hcGroup.position.set(34, 0, -82);
  const hcShaftGeo = new THREE.CylinderGeometry(2.8, 3.6, 62, 12);
  const hcPodGeo = new THREE.CylinderGeometry(8.2, 6.2, 4.6, 20);
  const hcRingGeo = new THREE.TorusGeometry(7.9, 0.35, 8, 24);
  const hcSpireGeo = new THREE.CylinderGeometry(0.14, 0.55, 20, 8);
  const hcShaftMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65 });
  const hcPodMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.3,
    metalness: 0.35,
  });
  disposables.push(hcShaftGeo, hcPodGeo, hcRingGeo, hcSpireGeo, hcShaftMat, hcPodMat);

  const hcShaft = new THREE.Mesh(hcShaftGeo, hcShaftMat);
  hcShaft.position.y = 31;
  const hcPod = new THREE.Mesh(hcPodGeo, hcPodMat);
  hcPod.position.y = 58;
  const hcRing = new THREE.Mesh(hcRingGeo, beaconMat);
  hcRing.rotation.x = Math.PI / 2;
  hcRing.position.y = 58.3;
  const hcSpire = new THREE.Mesh(hcSpireGeo, hcPodMat);
  hcSpire.position.y = 70;
  hcGroup.add(hcShaft, hcPod, hcRing, hcSpire);
  cityGroup.add(hcGroup);

  // 6. Canada Place Five Sails Along Waterfront Edge
  const sailGeo = new THREE.ConeGeometry(5.6, 11.5, 4);
  const sailMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.38,
    metalness: 0.05,
    emissive: 0x1e293b,
    emissiveIntensity: 0.18,
  });
  const deckGeo = new THREE.BoxGeometry(58, 1.8, 15);
  disposables.push(sailGeo, sailMat, deckGeo);

  const canadaPlace = new THREE.Group();
  canadaPlace.position.set(-16, 0, -98);
  const cpDeck = new THREE.Mesh(deckGeo, seawallMat);
  cpDeck.position.y = 0.9;
  canadaPlace.add(cpDeck);
  for (let s = 0; s < 5; s++) {
    const sail = new THREE.Mesh(sailGeo, sailMat);
    sail.position.set(-20 + s * 10, 7.2, 0);
    sail.scale.set(0.75, 1.0, 1.15);
    sail.rotation.y = Math.PI / 4;
    canadaPlace.add(sail);
  }
  cityGroup.add(canadaPlace);

  // 7. Lions Gate Bridge Silhouette Crossing the Distant Inlet
  const bridgeMat = new THREE.MeshStandardMaterial({
    color: 0x2d6a5b,
    roughness: 0.45,
    metalness: 0.55,
  });
  const bridgeTowerGeo = new THREE.BoxGeometry(2.6, 36, 5.2);
  const bridgeDeckGeo = new THREE.BoxGeometry(190, 1.5, 5.5);
  disposables.push(bridgeMat, bridgeTowerGeo, bridgeDeckGeo);

  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(-72, 0, -142);
  bridgeGroup.rotation.y = 0.22;
  const bDeck = new THREE.Mesh(bridgeDeckGeo, bridgeMat);
  bDeck.position.y = 14;
  const bTow1 = new THREE.Mesh(bridgeTowerGeo, bridgeMat);
  bTow1.position.set(-42, 18, 0);
  const bTow2 = new THREE.Mesh(bridgeTowerGeo, bridgeMat);
  bTow2.position.set(42, 18, 0);
  bridgeGroup.add(bDeck, bTow1, bTow2);
  cityGroup.add(bridgeGroup);

  // 8. North Shore Coastal Mountains Ring (Grouse / Crown / Seymour backdrop)
  const mountainMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a4c,
    roughness: 0.92,
    metalness: 0.04,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.65,
  });
  disposables.push(mountainMat, snowCapMat);

  const mountainSpecs: Array<[number, number, number, number]> = [
    [-195, -195, 56, 68],
    [-130, -205, 68, 84],
    [-65, -210, 62, 96],
    [10, -206, 74, 88],
    [82, -208, 65, 102],
    [152, -200, 60, 78],
    [212, -192, 54, 64],
  ];
  for (const [mx, mz, mr, mh] of mountainSpecs) {
    const mGeo = new THREE.ConeGeometry(mr, mh, 7);
    const capGeo = new THREE.ConeGeometry(mr * 0.34, mh * 0.34, 7);
    disposables.push(mGeo, capGeo);

    const mMesh = new THREE.Mesh(mGeo, mountainMat);
    mMesh.position.set(mx, mh * 0.5 - 2, mz);
    mMesh.rotation.y = mx * 0.03;

    const capMesh = new THREE.Mesh(capGeo, snowCapMat);
    capMesh.position.set(mx, mh * 0.83 - 1.9, mz);
    capMesh.rotation.y = mx * 0.03;

    cityGroup.add(mMesh, capMesh);
  }

  parent.add(cityGroup);
  return { windowMaterials };
}
