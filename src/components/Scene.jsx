import { Canvas } from "@react-three/fiber";
import { OrbitControls, PerspectiveCamera, Sparkles } from "@react-three/drei";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Grendel } from "./Grendel";

function CameraRig({ cameraPreset, resetSignal }) {
  const cameraRef = useRef(null);
  const controlsRef = useRef(null);

  useEffect(() => {
    if (!cameraRef.current || !controlsRef.current) {
      return;
    }

    cameraRef.current.position.set(...cameraPreset.position);
    controlsRef.current.target.set(...cameraPreset.target);
    controlsRef.current.update();
  }, [cameraPreset, resetSignal]);

  return (
    <>
      <PerspectiveCamera
        ref={cameraRef}
        makeDefault
        fov={cameraPreset.fov}
        position={cameraPreset.position}
      />
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={cameraPreset.minDistance}
        maxDistance={cameraPreset.maxDistance}
        minPolarAngle={cameraPreset.minPolarAngle}
        maxPolarAngle={cameraPreset.maxPolarAngle}
        target={cameraPreset.target}
      />
    </>
  );
}

function ForestBackdrop() {
  const geometry = useMemo(() => new THREE.SphereGeometry(12, 32, 32), []);
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#0f160f",
        side: THREE.BackSide,
        transparent: true,
        opacity: 0.72,
      }),
    [],
  );

  return <mesh geometry={geometry} material={material} position={[0, 0, 0]} />;
}

export function Scene({ cameraPreset, hairMode, resetSignal }) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: true }}
      shadows
      className="grendel-canvas"
    >
      <Suspense fallback={null}>
        <color attach="background" args={["#000000"]} />
        <fog attach="fog" args={["#10150f", 7, 13]} />
        <CameraRig cameraPreset={cameraPreset} resetSignal={resetSignal} />
        <ForestBackdrop />
        <ambientLight intensity={1.1} color="#a7ae7b" />
        <hemisphereLight
          intensity={0.92}
          color="#c6cb95"
          groundColor="#121807"
          position={[0, 4, 0]}
        />
        <directionalLight
          castShadow
          intensity={1.5}
          color="#f4dd98"
          position={[3.8, 4.4, 3.6]}
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <pointLight intensity={22} color="#ffcf7c" position={[-3.8, 1.1, 2.1]} />
        <pointLight intensity={16} color="#ffe7ab" position={[4.5, 1.8, 0.5]} />
        <spotLight
          intensity={14}
          angle={0.48}
          penumbra={0.8}
          color="#efd59c"
          position={[0, 5.5, 3.2]}
          target-position={[0, 0.2, 0]}
        />
        <Sparkles
          count={55}
          size={3.2}
          speed={0.18}
          opacity={0.35}
          scale={[8, 6, 8]}
          color="#dfd67f"
          position={[0, 1.2, 0]}
        />
        <Grendel hairMode={hairMode} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.12, 0]} receiveShadow>
          <circleGeometry args={[5.2, 64]} />
          <shadowMaterial transparent opacity={0.28} />
        </mesh>
      </Suspense>
    </Canvas>
  );
}
