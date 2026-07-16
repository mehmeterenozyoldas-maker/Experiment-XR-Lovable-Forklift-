import React, { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Text } from "@react-three/drei";
import { globalState, triggerHaptic } from "../store";

function PushButton({
  position,
  color = "#ef4444",
  label,
  onPress,
}: {
  position: [number, number, number];
  color?: string;
  label: string;
  onPress: () => void;
}) {
  const buttonRef = useRef<THREE.Mesh>(null);
  const [isPressed, setIsPressed] = useState(false);

  useFrame((_, delta) => {
    if (buttonRef.current) {
      // Animate physical press depth
      const targetY = isPressed ? 0.005 : 0.02;
      buttonRef.current.position.y = THREE.MathUtils.lerp(
        buttonRef.current.position.y,
        targetY,
        delta * 20,
      );
    }
  });

  const handlePointerDown = (e: any) => {
    e.stopPropagation();
    setIsPressed(true);
    triggerHaptic(0.6, 20);
  };

  const handlePointerUp = (e: any) => {
    e.stopPropagation();
    if (isPressed) {
      setIsPressed(false);
      triggerHaptic(0.2, 10);
      onPress();
    }
  };

  return (
    <group position={position}>
      {/* Button Housing */}
      <mesh position={[0, 0.01, 0]}>
        <cylinderGeometry args={[0.025, 0.028, 0.02]} />
        <meshPhysicalMaterial color="#111" />
      </mesh>
      {/* Pushable Button */}
      <mesh
        ref={buttonRef}
        position={[0, 0.02, 0]}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerOut={handlePointerUp}
      >
        <cylinderGeometry args={[0.02, 0.02, 0.01]} />
        <meshPhysicalMaterial
          color={color}
          emissive={color}
          emissiveIntensity={isPressed ? 0.8 : 0.2}
        />
      </mesh>
      {/* Label */}
      <Text
        position={[0, 0.01, 0.04]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.012}
        color="#fff"
      >
        {label}
      </Text>
    </group>
  );
}

export function InteractiveDashboardButtons({
  position = [-0.3, 0.95, 0.15],
  rotation = [0, 0, 0],
}: {
  position?: any;
  rotation?: any;
}) {
  const handleIgnition = () => {
    // optional reset logic
  };

  const handleLights = () => {
    globalState.lightsOn = !globalState.lightsOn;
  };

  const handleHorn = () => {
    // optional horn logic
  };

  return (
    <group position={position} rotation={rotation}>
      {/* Dashboard Panel Base */}
      <mesh position={[0, -0.015, 0]} rotation={[Math.PI / 16, 0, 0]}>
        <boxGeometry args={[0.2, 0.03, 0.15]} />
        <meshPhysicalMaterial color="#1f2937" roughness={0.8} />
      </mesh>

      <group rotation={[Math.PI / 16, 0, 0]}>
        <PushButton
          position={[-0.06, 0, -0.02]}
          color="#ef4444"
          label="IGNIT"
          onPress={handleIgnition}
        />
        <PushButton
          position={[0, 0, -0.02]}
          color="#3b82f6"
          label="LIGHTS"
          onPress={handleLights}
        />
        <PushButton
          position={[0.06, 0, -0.02]}
          color="#f59e0b"
          label="HORN"
          onPress={handleHorn}
        />
      </group>
    </group>
  );
}
