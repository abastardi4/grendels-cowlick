import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";
import * as THREE from "three";
import { grendelStyle } from "../config";

const BODY_CENTER = new THREE.Vector3(0, -0.04, 0);
const IMPORTED_MODEL_HEIGHT = 2.2;
const BODY_PATH = `${import.meta.env.BASE_URL}models/grendel.glb`;
const FUR_HAIR_COUNT = 18000;
const OUTER_FUR_HAIR_COUNT = 2300;
const EYE_FUR_MASKS = [
  {
    center: new THREE.Vector3(0.2, 0.76, -0.15),
    radius: new THREE.Vector3(0.11, 0.14, 0.1),
  },
  {
    center: new THREE.Vector3(0.2, 0.76, 0.15),
    radius: new THREE.Vector3(0.11, 0.14, 0.1),
  },
];
const MOUTH_FUR_MASK = {
  center: new THREE.Vector3(0.258, 0.72, 0),
  radius: new THREE.Vector3(0.125, 0.12, 0.255),
};
const TWO_COWLICK_CENTERS = [
  new THREE.Vector3(0.24, 0.7, -0.28),
  new THREE.Vector3(0.24, 0.7, 0.28),
];
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const WORLD_DOWN = new THREE.Vector3(0, -1, 0);
const WORLD_SIDE = new THREE.Vector3(0, 0, 1);
const WORLD_FRONT = new THREE.Vector3(1, 0, 0);
const FRISVAD_FRAME_X = WORLD_SIDE;
const FRISVAD_FRAME_Y = WORLD_UP;
const FRISVAD_FRAME_Z = WORLD_FRONT;
const FRISVAD_FOCUS = new THREE.Vector3(-0.29, 0.62, 0);

function createSeededRandom(seed = 1936) {
  let value = seed;

  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

function isFurrableMesh(object) {
  const materials = Array.isArray(object.material) ? object.material : [object.material];
  return materials.some((material) => /body|skin|vertex/i.test(material?.name ?? ""));
}

function getMeshSignature(object) {
  const materials = Array.isArray(object.material) ? object.material : [object.material];
  const materialNames = materials.map((material) => material?.name ?? "").join(" ");
  return `${object.name ?? ""} ${materialNames}`;
}

function shouldSkipFurMesh(object) {
  return /eye|iris|pupil|tusk|tooth|teeth|claw|nail|mouth/i.test(
    getMeshSignature(object),
  );
}

function isInsideEllipsoid(point, { center, radius }) {
  const x = (point.x - center.x) / radius.x;
  const y = (point.y - center.y) / radius.y;
  const z = (point.z - center.z) / radius.z;
  return x * x + y * y + z * z < 1;
}

function isProtectedFurRoot(point, normal, protectedFeatures, modelBounds) {
  const modelHeight = modelBounds.max.y - modelBounds.min.y;
  const soleCutoff = modelBounds.min.y + modelHeight * 0.085;
  const onSole = point.y < soleCutoff && normal.y < -0.32;

  if (onSole) {
    return true;
  }

  return (
    protectedFeatures.some(
      (feature) => point.distanceToSquared(feature.center) < feature.radius ** 2,
    ) ||
    EYE_FUR_MASKS.some((mask) => isInsideEllipsoid(point, mask)) ||
    isInsideEllipsoid(point, MOUTH_FUR_MASK)
  );
}

function projectOntoTangent(vector, normal) {
  return vector.clone().addScaledVector(normal, -vector.dot(normal));
}

function normalizedOrFallback(vector, normal) {
  if (vector.lengthSq() > 0.0001) {
    return vector.normalize();
  }

  return new THREE.Vector3().crossVectors(normal, WORLD_UP).normalize();
}

function getSurfaceHuggingTip(position, normal, direction, hairLength, lift) {
  const surfaceDirection = projectOntoTangent(direction, normal);
  normalizedOrFallback(surfaceDirection, normal);

  return position
    .clone()
    .addScaledVector(surfaceDirection, hairLength)
    .addScaledVector(normal, lift);
}

function getTwoCowlickDirection(point, normal) {
  const direction = projectOntoTangent(WORLD_UP, normal).multiplyScalar(-0.1);

  TWO_COWLICK_CENTERS.forEach((center, index) => {
    const toCenter = projectOntoTangent(point.clone().sub(center), normal);
    const swirl = new THREE.Vector3().crossVectors(normal, toCenter);
    const pull = projectOntoTangent(center.clone().sub(point), normal);
    const sign = index === 0 ? 1 : -1;

    direction
      .addScaledVector(swirl, sign * 0.9)
      .addScaledVector(pull, 0.18);
  });

  direction.addScaledVector(projectOntoTangent(WORLD_SIDE, normal), 0.22);
  return normalizedOrFallback(direction, normal);
}

function getPartDirection(point, normal) {
  const sideSign = point.z < 0 ? -1 : 1;
  const sideSweep = projectOntoTangent(WORLD_SIDE, normal).multiplyScalar(sideSign);
  const downwardSweep = projectOntoTangent(WORLD_DOWN, normal);
  const direction = sideSweep
    .multiplyScalar(1.05)
    .addScaledVector(downwardSweep, 0.28)
    .normalize();

  if (direction.lengthSq() < 0.0001) {
    direction.crossVectors(normal, WORLD_UP).normalize();
  }

  return direction;
}

function getOneCowlickDirection(point, normal) {
  const nx = normal.dot(FRISVAD_FRAME_X);
  const ny = normal.dot(FRISVAD_FRAME_Y);
  const nz = normal.dot(FRISVAD_FRAME_Z);

  if (nz < -0.985) {
    return normalizedOrFallback(projectOntoTangent(WORLD_UP, normal), normal);
  }

  const denominator = 1 + nz;
  const frisvadX = 1 - (nx * nx) / denominator;
  const frisvadY = -(nx * ny) / denominator;
  const frisvadZ = -nx;
  const direction = FRISVAD_FRAME_X
    .clone()
    .multiplyScalar(frisvadX)
    .addScaledVector(FRISVAD_FRAME_Y, frisvadY)
    .addScaledVector(FRISVAD_FRAME_Z, frisvadZ);
  const focusPull = projectOntoTangent(FRISVAD_FOCUS.clone().sub(point), normal);
  const focusDistance = point.distanceTo(FRISVAD_FOCUS);
  const focusStrength = THREE.MathUtils.clamp(1 - focusDistance / 0.48, 0, 1);

  direction.addScaledVector(focusPull, focusStrength * 3.1);

  return normalizedOrFallback(projectOntoTangent(direction, normal), normal);
}

function getCombedDirection(point, normal, mode) {
  if (mode === "part") {
    return getPartDirection(point, normal);
  }

  if (mode === "one-cowlick") {
    return getOneCowlickDirection(point, normal);
  }

  return getTwoCowlickDirection(point, normal);
}

function createFurGeometry(scene, hairCount, { length, jitter, lift, mode, seed }) {
  const random = createSeededRandom(seed);
  const sampledMeshes = [];
  const protectedFeatures = [];
  const bounds = new THREE.Box3();
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();

  scene.updateMatrixWorld(true);
  const sceneNormalMatrix = new THREE.Matrix3()
    .getNormalMatrix(scene.matrixWorld)
    .invert();
  const modelBounds = new THREE.Box3().setFromObject(scene);
  scene.worldToLocal(modelBounds.min);
  scene.worldToLocal(modelBounds.max);

  scene.traverse((object) => {
    if (!object.isMesh || !object.geometry?.attributes?.position) {
      return;
    }

    if (shouldSkipFurMesh(object)) {
      bounds.setFromObject(object).getCenter(center);
      bounds.getSize(size);
      scene.worldToLocal(center);
      protectedFeatures.push({
        center: center.clone(),
        radius: Math.max(size.length() * 0.58, 0.12),
      });
      return;
    }

    const geometry = object.geometry.index
      ? object.geometry
      : object.geometry.toNonIndexed();
    const sampler = new MeshSurfaceSampler({ ...object, geometry })
      .setRandomGenerator(random)
      .build();
    const area = sampler.distribution[sampler.distribution.length - 1] || 0;

    if (area > 0) {
      sampledMeshes.push({
        object,
        sampler,
        area,
        preferred: isFurrableMesh(object),
      });
    }
  });

  const preferredMeshes = sampledMeshes.filter((meshData) => meshData.preferred);
  const furrableMeshes = preferredMeshes.length > 0 ? preferredMeshes : sampledMeshes;
  const totalArea = furrableMeshes.reduce((sum, meshData) => sum + meshData.area, 0);

  const positions = new Float32Array(hairCount * 2 * 3);
  const colors = new Float32Array(hairCount * 2 * 3);
  const rootColor = new THREE.Color("#3f351f");
  const middleColor = new THREE.Color("#8b7037");
  const tipColor = new THREE.Color("#d2a859");
  const localPosition = new THREE.Vector3();
  const localNormal = new THREE.Vector3();
  const position = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const bitangent = new THREE.Vector3();
  const tip = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3();

  if (totalArea <= 0) {
    return new THREE.BufferGeometry();
  }

  for (let i = 0; i < hairCount; i += 1) {
    let pick = random() * totalArea;
    let selected = furrableMeshes[0];

    for (const meshData of furrableMeshes) {
      pick -= meshData.area;
      if (pick <= 0) {
        selected = meshData;
        break;
      }
    }

    selected.sampler.sample(localPosition, localNormal);
    selected.object.localToWorld(position.copy(localPosition));
    scene.worldToLocal(position);
    normalMatrix.getNormalMatrix(selected.object.matrixWorld);
    normal
      .copy(localNormal)
      .applyMatrix3(normalMatrix)
      .applyMatrix3(sceneNormalMatrix)
      .normalize();

    for (let attempts = 0; attempts < 24; attempts += 1) {
      if (!isProtectedFurRoot(position, normal, protectedFeatures, modelBounds)) {
        break;
      }
      let retryPick = random() * totalArea;

      for (const meshData of furrableMeshes) {
        retryPick -= meshData.area;
        if (retryPick <= 0) {
          selected = meshData;
          break;
        }
      }
      selected.sampler.sample(localPosition, localNormal);
      selected.object.localToWorld(position.copy(localPosition));
      scene.worldToLocal(position);
      normalMatrix.getNormalMatrix(selected.object.matrixWorld);
      normal
        .copy(localNormal)
        .applyMatrix3(normalMatrix)
        .applyMatrix3(sceneNormalMatrix)
        .normalize();
    }

    tangent.set(normal.y, -normal.x, normal.z * 0.2).normalize();
    if (tangent.lengthSq() < 0.0001) {
      tangent.set(1, 0, 0);
    }
    bitangent.crossVectors(normal, tangent).normalize();

    const hairLength = length * (0.48 + random() * 0.85);
    const wildness = jitter * (random() - 0.5);
    const sideSweep = jitter * (random() - 0.5);

    if (mode !== "all-out") {
      const combDirection = getCombedDirection(position, normal, mode);
      const strandLift = lift * (0.38 + random() * 0.42);

      tip.copy(getSurfaceHuggingTip(position, normal, combDirection, hairLength, strandLift))
        .addScaledVector(bitangent, sideSweep * 0.4)
        .addScaledVector(tangent, wildness * 0.22);
    } else {
      tip.copy(position)
        .addScaledVector(normal, hairLength + lift * random())
        .addScaledVector(tangent, wildness)
        .addScaledVector(bitangent, sideSweep);
    }

    const rootOffset = i * 6;
    positions[rootOffset] = position.x;
    positions[rootOffset + 1] = position.y;
    positions[rootOffset + 2] = position.z;
    positions[rootOffset + 3] = tip.x;
    positions[rootOffset + 4] = tip.y;
    positions[rootOffset + 5] = tip.z;

    const colorOffset = i * 6;
    colors[colorOffset] = rootColor.r;
    colors[colorOffset + 1] = rootColor.g;
    colors[colorOffset + 2] = rootColor.b;

    const strandColor = middleColor.clone().lerp(tipColor, 0.35 + random() * 0.65);
    colors[colorOffset + 3] = strandColor.r;
    colors[colorOffset + 4] = strandColor.g;
    colors[colorOffset + 5] = strandColor.b;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();

  return geometry;
}

function tuneSceneMaterials(scene) {
  scene.traverse((object) => {
    if (!object.isMesh) {
      return;
    }

    object.castShadow = true;
    object.receiveShadow = true;

    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach((material) => {
      if (!material?.isMaterial) {
        return;
      }

      material.roughness = 0.88;
      material.metalness = 0;
      material.envMapIntensity = 0;

      if (material.name === "Grendel_Body_VertexTint") {
        material.color = new THREE.Color(grendelStyle.skinTint);
      }
    });
  });
}

function cloneScene(scene) {
  const cloned = scene.clone(true);
  tuneSceneMaterials(cloned);
  return cloned;
}

export function Grendel({ hairMode }) {
  const bodyGltf = useGLTF(BODY_PATH);
  const bodyRef = useRef(null);

  const bodyScene = useMemo(() => cloneScene(bodyGltf.scene), [bodyGltf.scene]);
  const denseFurGeometry = useMemo(
    () =>
      createFurGeometry(bodyScene, FUR_HAIR_COUNT, {
        length: hairMode === "all-out" ? 0.076 : 0.058,
        jitter: hairMode === "all-out" ? 0.024 : 0.01,
        lift: hairMode === "all-out" ? 0.028 : 0.018,
        mode: hairMode,
        seed: 2401,
      }),
    [bodyScene, hairMode],
  );
  const haloFurGeometry = useMemo(
    () =>
      createFurGeometry(bodyScene, hairMode === "all-out" ? OUTER_FUR_HAIR_COUNT : 0, {
        length: hairMode === "all-out" ? 0.16 : 0.072,
        jitter: hairMode === "all-out" ? 0.048 : 0.014,
        lift: hairMode === "all-out" ? 0.064 : 0.022,
        mode: hairMode,
        seed: 9182,
      }),
    [bodyScene, hairMode],
  );
  const fitTransform = useMemo(() => {
    const bounds = new THREE.Box3().setFromObject(bodyScene);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const scale = IMPORTED_MODEL_HEIGHT / Math.max(size.y, 1e-4);
    return {
      position: [
        -center.x * scale,
        BODY_CENTER.y - center.y * scale,
        -center.z * scale,
      ],
      scale,
    };
  }, [bodyScene]);

  useFrame((state) => {
    if (!bodyRef.current) {
      return;
    }

    const time = state.clock.getElapsedTime();
    bodyRef.current.rotation.y = Math.sin(time * 0.16) * 0.03;
  });

  return (
    <group position={[0, -0.84, -0.55]}>
      <group
        ref={bodyRef}
        position={fitTransform.position}
        scale={fitTransform.scale}
      >
        <primitive object={bodyScene} />
        <lineSegments geometry={denseFurGeometry} renderOrder={3}>
          <lineBasicMaterial
            vertexColors
            transparent
            opacity={0.88}
            toneMapped={false}
          />
        </lineSegments>
        <lineSegments geometry={haloFurGeometry} renderOrder={4}>
          <lineBasicMaterial
            vertexColors
            transparent
            opacity={0.74}
            toneMapped={false}
          />
        </lineSegments>
      </group>
    </group>
  );
}

useGLTF.preload(BODY_PATH);
