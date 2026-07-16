import React, { useRef, useState, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import {
  Grid,
  Environment as DreiEnvironment,
  Instances,
  Instance,
} from "@react-three/drei";
import { Robot } from "./Robot";
import { InstancedRacks } from "./InstancedRacks";
import {
  RigidBody,
  RapierRigidBody,
  CuboidCollider,
  InstancedRigidBodies,
} from "@react-three/rapier";
import { globalState, triggerHaptic } from "../store";
import * as THREE from "three";

const DROP_ZONE_POS = new THREE.Vector3(12, 0, -8);
const DROP_ZONE_RADIUS = 3.0;

const DropZone = ({ lightsOn }: { lightsOn?: boolean }) => {
  return (
    <group position={[DROP_ZONE_POS.x, 0.05, DROP_ZONE_POS.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[DROP_ZONE_RADIUS * 2, DROP_ZONE_RADIUS * 2]} />
        <meshBasicMaterial
          color={lightsOn ? "#3b82f6" : "#0284c7"}
          transparent={true}
          opacity={lightsOn ? 0.3 : 0.2}
          side={THREE.DoubleSide}
          depthWrite={false}
          wireframe={!lightsOn}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry
          args={[DROP_ZONE_RADIUS * 2 - 0.2, DROP_ZONE_RADIUS * 2, 32]}
        />
        <meshBasicMaterial
          color={lightsOn ? "#60a5fa" : "#0ea5e9"}
          side={THREE.DoubleSide}
          transparent={!lightsOn}
        />
      </mesh>
    </group>
  );
};

const SimpleCardboardBox = ({
  args,
  color,
}: {
  args: [number, number, number];
  color: string;
}) => {
  let mappedColor = color;
  if (
    color === "#334155" ||
    color === "#0284c7" ||
    color === "#06b6d4" ||
    color === "#0ea5e9" ||
    color === "#3b82f6"
  ) {
    if (color === "#334155") mappedColor = "#78350f";
    else if (color === "#0284c7") mappedColor = "#d97706";
    else if (color === "#06b6d4") mappedColor = "#b45309";
    else if (color === "#0ea5e9") mappedColor = "#a16207";
    else mappedColor = "#92400e";
  }

  return (
    <mesh castShadow receiveShadow>
      <boxGeometry args={args} />
      <meshStandardMaterial color={mappedColor} roughness={0.9} />
    </mesh>
  );
};

const DetailedCardboardBox = ({
  args,
  color,
  lightsOn,
}: {
  args: [number, number, number];
  color: string;
  lightsOn?: boolean;
}) => {
  const [w, h, d] = args;

  let mappedColor = color;
  if (
    color === "#334155" ||
    color === "#0284c7" ||
    color === "#06b6d4" ||
    color === "#0ea5e9" ||
    color === "#3b82f6"
  ) {
    if (color === "#334155") mappedColor = "#78350f";
    else if (color === "#0284c7") mappedColor = "#d97706";
    else if (color === "#06b6d4") mappedColor = "#b45309";
    else if (color === "#0ea5e9") mappedColor = "#a16207";
    else mappedColor = "#92400e";
  }

  const sum = w + h + d;
  const showRedLabel = sum % 0.3 > 0.15;
  const isBlueTape = sum % 0.4 > 0.2;

  const tapeWidth = Math.min(w, d) * 0.12;
  const tapeColor = isBlueTape ? "#1e40af" : "#78350f";

  return (
    <group>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial
          color={mappedColor}
          roughness={0.88}
          metalness={0.0}
        />
      </mesh>

      <mesh position={[0, h / 2 + 0.001, 0]}>
        <boxGeometry args={[tapeWidth, 0.003, d + 0.008]} />
        <meshStandardMaterial
          color={tapeColor}
          roughness={0.7}
          metalness={0.1}
        />
      </mesh>

      <mesh position={[0, h / 2 - h * 0.1, d / 2 + 0.001]}>
        <boxGeometry args={[tapeWidth, h * 0.2, 0.003]} />
        <meshStandardMaterial color={tapeColor} roughness={0.7} />
      </mesh>
      <mesh position={[0, h / 2 - h * 0.1, -(d / 2 + 0.001)]}>
        <boxGeometry args={[tapeWidth, h * 0.2, 0.003]} />
        <meshStandardMaterial color={tapeColor} roughness={0.7} />
      </mesh>

      <group position={[w * 0.15, -h * 0.08, d / 2 + 0.002]}>
        <mesh>
          <planeGeometry args={[w * 0.35, h * 0.28]} />
          <meshBasicMaterial color="#f8fafc" />
        </mesh>
        <mesh position={[0, -h * 0.05, 0.001]}>
          <planeGeometry args={[w * 0.28, h * 0.04]} />
          <meshBasicMaterial color="#0f172a" />
        </mesh>
        <mesh position={[0, 0.04, 0.001]}>
          <planeGeometry args={[w * 0.24, h * 0.02]} />
          <meshBasicMaterial color="#334155" />
        </mesh>
      </group>

      <group
        position={[w / 2 + 0.002, h * 0.05, -d * 0.1]}
        rotation={[0, Math.PI / 2, 0]}
      >
        <mesh>
          <planeGeometry args={[d * 0.3, h * 0.25]} />
          <meshBasicMaterial color={showRedLabel ? "#ef4444" : "#f1f5f9"} />
        </mesh>
        <mesh position={[0, 0, 0.001]}>
          <planeGeometry args={[d * 0.22, h * 0.08]} />
          <meshBasicMaterial color={showRedLabel ? "#f8fafc" : "#1e293b"} />
        </mesh>
      </group>
    </group>
  );
};

const PickupBox = ({
  id,
  initialPosition,
  args,
  color,
  lightsOn,
}: {
  id: string;
  initialPosition: [number, number, number];
  args: [number, number, number];
  color: string;
  lightsOn?: boolean;
}) => {
  const rbRef = useRef<RapierRigidBody>(null);
  const [isInInventory, setIsInInventory] = useState(false);
  const [isDropped, setIsDropped] = useState(false);

  useFrame(() => {
    if (isDropped) return; // Don't check physics if permanently dropped in zone

    if (isInInventory) {
      if (!globalState.inventory.includes(id)) {
        // Box slipped involuntarily!
        setIsInInventory(false);
        triggerHaptic(1.0, 300, { waveform: "ramp", frequency: 25 });
        if (rbRef.current) {
          rbRef.current.setTranslation(globalState.forksWorldPos, true);
          rbRef.current.setLinvel({ x: 0, y: -2, z: 0 }, true);
        }
        return;
      }

      // The box is picked up, it doesn't need physics calculation,
      // it is represented visually by the warehouse / forklift inventory.
      // But we can check if the user dropped it.
      if (globalState.action === 1 && globalState.inventory.includes(id)) {
        // Check if near drop zone
        const distanceToDropZone = globalState.forksWorldPos
          .clone()
          .setY(0)
          .distanceTo(DROP_ZONE_POS);

        if (distanceToDropZone < DROP_ZONE_RADIUS + 1.0) {
          // Successfully dropped in zone
          globalState.inventory = globalState.inventory.filter((i) => i !== id);
          setIsInInventory(false);
          setIsDropped(true);
          globalState.action = 0; // Consume action
          triggerHaptic(0.7, 100, { waveform: "ramp", frequency: 20 });

          if (rbRef.current) {
            // jitter drop position to prevent physics explosion
            const jitterX = (Math.random() - 0.5) * 1.5;
            const jitterZ = (Math.random() - 0.5) * 1.5;
            rbRef.current.setTranslation(
              {
                x: DROP_ZONE_POS.x + jitterX,
                y: 0.5,
                z: DROP_ZONE_POS.z + jitterZ,
              },
              true,
            );
            rbRef.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
          }
        } else {
          // Normal drop
          globalState.inventory = globalState.inventory.filter((i) => i !== id);
          setIsInInventory(false);
          globalState.action = 0; // Consume action
          triggerHaptic(0.7, 100, { waveform: "ramp", frequency: 20 });

          if (rbRef.current) {
            rbRef.current.setTranslation(globalState.forksWorldPos, true);
            rbRef.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
          }
        }
      }
      return;
    }

    if (!rbRef.current) return;

    // Check pickup
    const pos = rbRef.current.translation();
    const distanceToForks = new THREE.Vector3(pos.x, pos.y, pos.z).distanceTo(
      globalState.forksWorldPos,
    );

    // Phase 3: High-Fidelity Slide-In Alignment Check (No Magnetism)
    // 1. Calculate Forklift forward vector
    const forkliftForward = new THREE.Vector3(0, 0, 1).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      globalState.forkliftHeading,
    );

    // 2. Calculate Box orientation vectors
    const boxQuat = new THREE.Quaternion(
      rbRef.current.rotation().x,
      rbRef.current.rotation().y,
      rbRef.current.rotation().z,
      rbRef.current.rotation().w,
    );
    const boxForward = new THREE.Vector3(0, 0, 1).applyQuaternion(boxQuat);
    const boxRight = new THREE.Vector3(1, 0, 0).applyQuaternion(boxQuat);

    // 3. Dot product alignment (must be within ~25 degrees of any 90-deg face)
    const dotFwd = Math.abs(forkliftForward.dot(boxForward));
    const dotRight = Math.abs(forkliftForward.dot(boxRight));
    const isAligned = dotFwd > 0.9 || dotRight > 0.9;

    // 4. Height check (forks must be near ground/pallet height)
    const heightDiff = Math.abs(globalState.forksWorldPos.y - (pos.y - 0.5)); // Box center minus half height

    if (
      globalState.action === 1 &&
      distanceToForks < 1.7 &&
      isAligned &&
      heightDiff < 0.3 &&
      globalState.inventory.length === 0
    ) {
      // Pick up!
      globalState.inventory = [...globalState.inventory, id];
      setIsInInventory(true);
      globalState.action = 0; // Consume action
      triggerHaptic(1.0, 150, { waveform: "sine", frequency: 15 });

      // Move body far away so it doesn't collide
      rbRef.current.setTranslation({ x: 0, y: -100, z: 0 }, true);
      rbRef.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
    }
  });

  if (isInInventory) return null;

  return (
    <RigidBody
      ref={rbRef}
      type="dynamic"
      colliders="cuboid"
      position={initialPosition}
      mass={50}
      friction={1.0}
      restitution={0.1}
      onCollisionEnter={(e: any) => {
        const totalForceMagnitude = e.totalForceMagnitude;
        if (totalForceMagnitude && totalForceMagnitude > 200) {
           triggerHaptic(Math.min(1.0, totalForceMagnitude / 1000), 200, { context: "collision" });
        }
      }}
    >
      <DetailedCardboardBox args={args} color={color} lightsOn={lightsOn} />
    </RigidBody>
  );
};

const Rack = ({
  position,
  rotation = [0, 0, 0],
  lightsOn,
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
  lightsOn?: boolean;
}) => {
  // Use a pseudo-random seed based on position to generate deterministic variations
  const seed = Math.abs(position[0] * 100 + position[2] * 10);
  const heights = [0.5, 2.0, 4.0, 5.5, 7.5];

  return (
    <group position={position} rotation={rotation as any}>
      <RigidBody type="fixed" colliders="cuboid">
        {/* Uprights */}
        <mesh
          position={[-2.4, heights[heights.length - 1] / 2, 0.4]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.1, heights[heights.length - 1] + 1, 0.1]} />
          <meshStandardMaterial color="#444" />
        </mesh>
        <mesh
          position={[2.4, heights[heights.length - 1] / 2, 0.4]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.1, heights[heights.length - 1] + 1, 0.1]} />
          <meshStandardMaterial color="#444" />
        </mesh>
        <mesh
          position={[-2.4, heights[heights.length - 1] / 2, -0.4]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.1, heights[heights.length - 1] + 1, 0.1]} />
          <meshStandardMaterial color="#444" />
        </mesh>
        <mesh
          position={[2.4, heights[heights.length - 1] / 2, -0.4]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.1, heights[heights.length - 1] + 1, 0.1]} />
          <meshStandardMaterial color="#444" />
        </mesh>

        {/* Shelves */}
        {heights.map((y, i) => (
          <group key={i}>
            <mesh position={[0, y, 0]} castShadow receiveShadow>
              <boxGeometry args={[5, 0.05, 1]} />
              <meshStandardMaterial color="#333" roughness={0.7} />
            </mesh>
            {/* Static Boxes on upper shelves */}
            {i !== 0 && (seed + i) % 2 === 0 && (
              <group position={[-1.5, y + 0.4, 0]}>
                <SimpleCardboardBox args={[0.8, 0.8, 0.8]} color="#0284c7" />
              </group>
            )}
            {i !== 0 && (seed + i * 3) % 4 !== 0 && (
              <group position={[0, y + 0.5, 0]}>
                <SimpleCardboardBox args={[1, 1, 0.8]} color="#06b6d4" />
              </group>
            )}
            {i !== 0 && (seed + i * 5) % 3 === 0 && (
              <group position={[1.5, y + 0.3, 0]}>
                <SimpleCardboardBox args={[1.2, 0.6, 0.6]} color="#334155" />
              </group>
            )}
            {i !== 0 && (seed + i * 7) % 5 === 0 && (
              <group position={[-0.5, y + 0.6, 0]}>
                <SimpleCardboardBox args={[1.0, 1.2, 0.9]} color="#3b82f6" />
              </group>
            )}
            {i !== 0 && (seed + i * 11) % 4 === 1 && (
              <group position={[2.0, y + 0.4, 0]}>
                <SimpleCardboardBox args={[0.8, 0.8, 0.8]} color="#3b82f6" />
              </group>
            )}
          </group>
        ))}
      </RigidBody>
    </group>
  );
};

const HighBayLight = ({
  position,
  color,
  intensity,
  lightsOn,
}: {
  position: [number, number, number];
  color: string;
  intensity: number;
  lightsOn: boolean;
}) => {
  return (
    <group position={position}>
      {/* Visual light fixture housing */}
      <mesh castShadow={false} receiveShadow={false}>
        <boxGeometry args={[1.8, 0.15, 0.5]} />
        <meshStandardMaterial
          color={lightsOn ? "#475569" : "#0f172a"}
          roughness={0.2}
          metalness={0.9}
        />
      </mesh>

      {/* Light-emitting LED panel on bottom */}
      <mesh position={[0, -0.08, 0]}>
        <boxGeometry args={[1.6, 0.02, 0.4]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>

      {/* Actual PointLight projection */}
      <pointLight
        position={[0, -0.3, 0]}
        intensity={intensity}
        color={color}
        distance={24}
        decay={1.6}
        castShadow={!lightsOn} // enable soft dynamic shadows in dark mode for incredible fidelity
        shadow-bias={-0.0005}
        shadow-mapSize={[512, 512]}
      />

      {/* Futuristic beacon ring floating above the fixture (Sci-Fi touch) */}
      {!lightsOn && (
        <mesh position={[0, 0.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.3, 0.35, 16]} />
          <meshBasicMaterial
            color={color}
            side={THREE.DoubleSide}
            transparent
            opacity={0.4}
          />
        </mesh>
      )}
    </group>
  );
};

export function Warehouse({ lightsOn }: { lightsOn: boolean }) {
  const environmentRef = useRef<THREE.Group>(null);

  useEffect(() => {
    if (!environmentRef.current) return;
    environmentRef.current.traverse((child: any) => {
      if (child.userData.isFloor) return;
      if (
        child.isMesh &&
        child.material &&
        (child.material.isMeshPhysicalMaterial ||
          child.material.isMeshStandardMaterial ||
          child.material.isMeshBasicMaterial)
      ) {
        if (!lightsOn) {
          // Store original colors
          if (!child.userData.originalColor)
            child.userData.originalColor = child.material.color
              ? child.material.color.clone()
              : new THREE.Color();
          if (!child.userData.originalEmissive)
            child.userData.originalEmissive = child.material.emissive
              ? child.material.emissive.clone()
              : new THREE.Color();
          if (child.userData.originalEmissiveIntensity === undefined)
            child.userData.originalEmissiveIntensity =
              child.material.emissiveIntensity;
          if (child.userData.originalWireframe === undefined)
            child.userData.originalWireframe = child.material.wireframe;
          if (child.userData.originalTransparent === undefined)
            child.userData.originalTransparent = child.material.transparent;
          if (child.userData.originalOpacity === undefined)
            child.userData.originalOpacity = child.material.opacity;
          if (child.userData.originalRoughness === undefined)
            child.userData.originalRoughness = child.material.roughness;
          if (child.userData.originalMetalness === undefined)
            child.userData.originalMetalness = child.material.metalness;

          if (child.material.isMeshBasicMaterial) {
            if (child.material.color) child.material.color.set("#0ea5e9"); // Emissive cyan for basic
          } else {
            if (child.material.color) child.material.color.set("#222222"); // Dark grey base
            if (child.material.emissive) {
              child.material.emissive.set("#14b8a6"); // Teal emissive
              child.material.emissiveIntensity = 2.0;
            }
            if (child.material.roughness !== undefined)
              child.material.roughness = 0.1;
            if (child.material.metalness !== undefined)
              child.material.metalness = 1.0;
          }
          child.material.wireframe = true;
          child.material.transparent = true;
          child.material.opacity = 0.4;
        } else {
          // Restore original colors
          if (child.userData.originalColor && child.material.color) {
            child.material.color.copy(child.userData.originalColor);
          }
          if (child.userData.originalEmissive && child.material.emissive) {
            child.material.emissive.copy(child.userData.originalEmissive);
            child.material.emissiveIntensity =
              child.userData.originalEmissiveIntensity;
          }
          if (
            child.userData.originalRoughness !== undefined &&
            child.material.roughness !== undefined
          )
            child.material.roughness = child.userData.originalRoughness;
          if (
            child.userData.originalMetalness !== undefined &&
            child.material.metalness !== undefined
          )
            child.material.metalness = child.userData.originalMetalness;
          if (child.userData.originalWireframe !== undefined)
            child.material.wireframe = child.userData.originalWireframe;
          if (child.userData.originalTransparent !== undefined)
            child.material.transparent = child.userData.originalTransparent;
          if (child.userData.originalOpacity !== undefined)
            child.material.opacity = child.userData.originalOpacity;
        }
      }
    });
  }, [lightsOn]);

  return (
    <group>
      {/* Environment for Image-Based Lighting (Reflections) */}
      <DreiEnvironment
        preset={lightsOn ? "warehouse" : "night"}
        background={false}
        environmentIntensity={0.6}
      />

      {/* Enhanced Ambient Lighting */}
      <ambientLight intensity={lightsOn ? 0.35 : 0.15} />

      {/* Primary Key / Sunlight high direction */}
      <directionalLight
        position={[15, 35, 20]}
        intensity={lightsOn ? 1.5 : 0.4}
        color={lightsOn ? "#fff5e6" : "#38bdf8"}
        castShadow={true}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0002}
        shadow-camera-left={-35}
        shadow-camera-right={35}
        shadow-camera-top={35}
        shadow-camera-bottom={-35}
        shadow-camera-near={0.1}
        shadow-camera-far={160}
      />

      {/* Secondary Fill - Opposing angle */}
      <directionalLight
        position={[-15, 25, -15]}
        intensity={lightsOn ? 1.0 : 0.3}
        color={lightsOn ? "#e0f2fe" : "#1e1b4b"}
        castShadow={false}
      />

      {/* High-Bay Overhead Lighting Fixtures */}
      {/* Aisle A lights */}
      <HighBayLight
        position={[-5, 9.5, -4]}
        color={lightsOn ? "#fffaed" : "#22d3ee"} // Soft white / Cyber Cyan
        intensity={lightsOn ? 8.0 : 35.0}
        lightsOn={lightsOn}
      />
      <HighBayLight
        position={[-5, 9.5, 4]}
        color={lightsOn ? "#fffaed" : "#06b6d4"} // Soft white / Dark Cyan
        intensity={lightsOn ? 8.0 : 35.0}
        lightsOn={lightsOn}
      />

      {/* Aisle B lights */}
      <HighBayLight
        position={[1, 9.5, -1]}
        color={lightsOn ? "#fffaed" : "#818cf8"} // Soft white / Electric Purple-Indigo
        intensity={lightsOn ? 8.0 : 35.0}
        lightsOn={lightsOn}
      />

      {/* Aisle C lights */}
      <HighBayLight
        position={[7, 9.5, -4]}
        color={lightsOn ? "#fffaed" : "#a855f7"} // Soft white / Orchid Purple
        intensity={lightsOn ? 8.0 : 35.0}
        lightsOn={lightsOn}
      />
      <HighBayLight
        position={[7, 9.5, 4]}
        color={lightsOn ? "#fffaed" : "#ec4899"} // Soft white / Neon Pink
        intensity={lightsOn ? 8.0 : 35.0}
        lightsOn={lightsOn}
      />

      {/* Drop Zone focus spotlight */}
      <spotLight
        position={[12, 12, -8]}
        angle={0.5}
        penumbra={0.7}
        intensity={lightsOn ? 5.0 : 25.0}
        color={lightsOn ? "#ffffff" : "#10b981"} // Safe Emerald Green spotlight
        castShadow={true}
        shadow-mapSize={[1024, 1024]}
        distance={25}
      >
        <object3D attach="target" position={[12, 0, -8]} />
      </spotLight>

      {/* Crate spawn spotlight */}
      <spotLight
        position={[0, 12, 8]}
        angle={0.6}
        penumbra={0.5}
        intensity={lightsOn ? 6.0 : 30.0}
        color={lightsOn ? "#ffffff" : "#0ea5e9"} // Bright Blue spotlight
        castShadow={true}
        shadow-mapSize={[1024, 1024]}
        distance={25}
      >
        <object3D attach="target" position={[0, 0, 8]} />
      </spotLight>

      {/* Ground/Grid */}
      <Grid
        position={[0, -0.01, 0]}
        args={[100, 100]}
        cellSize={1}
        cellThickness={0.5}
        cellColor={lightsOn ? "#a1a1aa" : "#1e293b"}
        sectionSize={5}
        sectionThickness={1.5}
        sectionColor={lightsOn ? "#71717a" : "#334155"}
        fadeDistance={45}
        fadeStrength={lightsOn ? 1.0 : 1.8}
      />
      <RigidBody type="fixed" friction={2}>
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
          userData={{ isFloor: true }}
        >
          <planeGeometry args={[100, 100]} />
          {/* Glass-smooth epoxy polished concrete floor with clearcoat reflecting overhead highbays */}
          <meshPhysicalMaterial
            color={lightsOn ? "#f1f5f9" : "#090a0f"}
            roughness={lightsOn ? 0.28 : 0.16}
            metalness={lightsOn ? 0.15 : 0.35}
            clearcoat={lightsOn ? 0.8 : 1.0}
            clearcoatRoughness={lightsOn ? 0.25 : 0.12}
            reflectivity={0.9}
          />
        </mesh>
      </RigidBody>

      <group ref={environmentRef}>
        {/* Dynamic Pallet & Box (User can pick this up) */}
        <PickupBox
          id="yellow-crate"
          initialPosition={[0, 1, 8]}
          args={[1.5, 1.2, 1.5]}
          color="#334155"
          lightsOn={lightsOn}
        />
        <PickupBox
          id="brown-crate"
          initialPosition={[-3, 1, 8]}
          args={[1, 1, 1]}
          color="#0284c7"
          lightsOn={lightsOn}
        />
        <PickupBox
          id="blue-crate"
          initialPosition={[3, 1, 8]}
          args={[1.2, 0.8, 1.2]}
          color="#06b6d4"
          lightsOn={lightsOn}
        />
        <PickupBox
          id="green-crate"
          initialPosition={[-5, 1, 8]}
          args={[0.8, 1.5, 0.8]}
          color="#0ea5e9"
          lightsOn={lightsOn}
        />
        <PickupBox
          id="red-crate"
          initialPosition={[5, 1, 8]}
          args={[2, 0.5, 1]}
          color="#3b82f6"
          lightsOn={lightsOn}
        />

        {/* Drawing all Racks and static boxes with 3 manual Draw Calls for VR compaction */}
        <InstancedRacks lightsOn={lightsOn} />

        {/* Simple walls */}
        <RigidBody type="fixed" colliders="cuboid">
          <mesh position={[0, 5, -25]} receiveShadow>
            <boxGeometry args={[50, 10, 1]} />
            <meshPhysicalMaterial
              color={lightsOn ? "#cbd5e1" : "#050505"}
              roughness={0.9}
            />
          </mesh>
        </RigidBody>
      </group>

      {/* Autonomous Robots patrolling Aisles */}
      <Robot
        robotIndex={0}
        waypoints={[
          [-5, 0, -8],
          [-5, 0, -2],
          [-5, 0, 6],
          [-5, 0, 2],
        ]}
        color="#3b82f6"
        speed={1.5}
        lightsOn={lightsOn}
      />

      <Robot
        robotIndex={1}
        waypoints={[
          [1, 0, 6],
          [1, 0, -8],
        ]}
        color="#334155"
        carryBox={false}
        speed={2}
        lightsOn={lightsOn}
      />

      <Robot
        robotIndex={2}
        waypoints={[
          [8, 0, 5],
          [8, 0, -5],
          [12, 0, -5],
          [12, 0, 5],
        ]}
        color="#0ea5e9"
        speed={1.2}
        lightsOn={lightsOn}
      />

      <Robot
        robotIndex={3}
        waypoints={[
          [-11, 0, 6],
          [-11, 0, -8],
          [-2, 0, -8],
          [-2, 0, 6],
        ]}
        color="#3b82f6"
        speed={1.8}
        carryBox={true}
        lightsOn={lightsOn}
      />

      <Robot
        robotIndex={4}
        waypoints={[
          [7, 0, -2],
          [-2, 0, -2],
          [-2, 0, 4],
          [7, 0, 4],
        ]}
        color="#0369a1"
        speed={2.2}
        carryBox={false}
        lightsOn={lightsOn}
      />

      <DropZone lightsOn={lightsOn} />
    </group>
  );
}
