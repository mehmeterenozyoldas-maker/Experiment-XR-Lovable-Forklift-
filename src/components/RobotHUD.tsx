import React, { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Text, Line } from "@react-three/drei";
import { globalState } from "../store";

export function RobotHUD({ robotIndex }: { robotIndex: number }) {
  const speedRef = useRef<any>(null);
  const statusRef = useRef<any>(null);
  const behaviorRef = useRef<any>(null);
  const pingRef = useRef<any>(null);
  const batteryRef = useRef<any>(null);
  const batteryBarRef = useRef<any>(null);
  const dataStreamRef = useRef<any>(null);
  const reticleGroupRef = useRef<any>(null);
  const leftGlowRef = useRef<any>(null);
  const rightGlowRef = useRef<any>(null);

  const batteryLevel = useRef(85 + Math.random() * 15);

  const streamLines = useMemo(() => {
    return Array.from({ length: 5 }).map(() => "0000 0000 0000");
  }, []);

  useFrame((state, delta) => {
    if (
      globalState.activeView !== "robot" ||
      globalState.activeRobotIndex !== robotIndex
    )
      return;

    // Battery drain
    const drainRate = Math.abs(globalState.robotInputDrive) > 0.1 ? 0.2 : 0.05;
    batteryLevel.current -= drainRate * delta;
    if (batteryLevel.current <= 0) batteryLevel.current = 100;

    if (batteryRef.current && batteryBarRef.current) {
      batteryRef.current.text = `PWR: ${batteryLevel.current.toFixed(1)}%`;
      const scaleX = Math.max(0.001, batteryLevel.current / 100);
      batteryBarRef.current.scale.x = scaleX;
      batteryBarRef.current.material.color.set(
        batteryLevel.current > 20 ? "#0ea5e9" : "#ef4444",
      );
    }

    if (speedRef.current) {
      const speed =
        Math.abs(globalState.robotInputDrive * 4) + Math.random() * 0.1;
      speedRef.current.text = `${speed.toFixed(2)} M/S`;
    }

    if (statusRef.current) {
      statusRef.current.color =
        state.clock.elapsedTime % 1 > 0.5 ? "#22d3ee" : "#0284c7";
    }

    if (pingRef.current && Math.random() < 0.05) {
      const ping = 15 + Math.random() * 10;
      pingRef.current.text = `LATENCY: ${ping.toFixed(0)}MS`;
    }

    if (dataStreamRef.current && Math.random() < 0.1) {
      streamLines.pop();
      const hex = Math.floor(Math.random() * 0xffffffff)
        .toString(16)
        .toUpperCase()
        .padStart(8, "0");
      const bin = Math.floor(Math.random() * 0xff)
        .toString(2)
        .padStart(8, "0");
      streamLines.unshift(`EX-${hex} | ${bin}`);
      dataStreamRef.current.text = streamLines.join("\n");
    }

    // --- PROXIMITY ALERT LOGIC ---
    let closestDist = Infinity;
    const robotPos = globalState.robotPositions[robotIndex];
    if (robotPos) {
      // Check distance to forklift
      const dx = globalState.forkliftPosition.x - robotPos.x;
      const dz = globalState.forkliftPosition.z - robotPos.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < closestDist) closestDist = dist;

      // Check距離 to shelves
      const shelves = [
        [-8, -5],
        [-8, 3],
        [-2, -5],
        [-2, 3],
        [4, -5],
        [4, 3],
        [10, -5],
        [10, 3],
      ];
      shelves.forEach(([sx, sz]) => {
        const dx = sx - robotPos.x;
        const dz = sz - robotPos.z;
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d < closestDist) closestDist = d;
      });
    }

    const threatLevel = Math.max(0, 1 - closestDist / 3.0); // 0 if > 3m, 1 if 0m
    const pulse = Math.abs(Math.sin(state.clock.elapsedTime * 10)); // rapid pulse

    if (leftGlowRef.current && rightGlowRef.current) {
      const opacity = threatLevel > 0.1 ? threatLevel * pulse * 0.8 : 0;
      leftGlowRef.current.opacity = opacity;
      rightGlowRef.current.opacity = opacity;
    }

    if (reticleGroupRef.current) {
      // Subtle rotational shift based on steering
      const steer = globalState.robotInputSteer * 0.2;
      reticleGroupRef.current.rotation.z = THREE.MathUtils.lerp(
        reticleGroupRef.current.rotation.z,
        -steer,
        5 * delta,
      );
    }
  });

  if (
    globalState.activeView !== "robot" ||
    globalState.activeRobotIndex !== robotIndex
  ) {
    return null;
  }

  return (
    <group position={[0, -0.05, -0.45]} rotation={[-Math.PI / 16, 0, 0]}>
      {/* 3D Cyan Dashboard for Swarm Bot */}

      {/* Peripheral Threat Glows */}
      <mesh position={[-0.4, 0, 0]} rotation={[0, Math.PI / 4, 0]}>
        <planeGeometry args={[0.1, 0.4]} />
        <meshBasicMaterial
          ref={leftGlowRef}
          color="#ef4444"
          transparent
          opacity={0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <mesh position={[0.4, 0, 0]} rotation={[0, -Math.PI / 4, 0]}>
        <planeGeometry args={[0.1, 0.4]} />
        <meshBasicMaterial
          ref={rightGlowRef}
          color="#ef4444"
          transparent
          opacity={0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Target Reticle */}
      <group position={[0, 0, -1]} ref={reticleGroupRef}>
        <mesh>
          <ringGeometry args={[0.08, 0.085, 64]} />
          <meshBasicMaterial color="#0ea5e9" transparent opacity={0.5} />
        </mesh>
        <mesh>
          <ringGeometry args={[0.05, 0.052, 32, 1, 0, Math.PI * 0.6]} />
          <meshBasicMaterial color="#38bdf8" />
        </mesh>
        <mesh>
          <ringGeometry args={[0.05, 0.052, 32, 1, Math.PI, Math.PI * 0.6]} />
          <meshBasicMaterial color="#38bdf8" />
        </mesh>
        <mesh position={[-0.12, 0, 0]}>
          <planeGeometry args={[0.04, 0.002]} />
          <meshBasicMaterial color="#0ea5e9" />
        </mesh>
        <mesh position={[0.12, 0, 0]}>
          <planeGeometry args={[0.04, 0.002]} />
          <meshBasicMaterial color="#0ea5e9" />
        </mesh>
        <mesh position={[0, 0.12, 0]}>
          <planeGeometry args={[0.002, 0.04]} />
          <meshBasicMaterial color="#0ea5e9" />
        </mesh>
        <mesh position={[0, -0.12, 0]}>
          <planeGeometry args={[0.002, 0.04]} />
          <meshBasicMaterial color="#0ea5e9" />
        </mesh>

        {/* Center dot */}
        <mesh>
          <circleGeometry args={[0.005, 16]} />
          <meshBasicMaterial color="#bae6fd" transparent opacity={0.8} />
        </mesh>
      </group>

      {/* Info Panels */}
      <group position={[-0.25, -0.1, 0]} rotation={[0, Math.PI / 6, 0]}>
        {/* Background Glass */}
        <mesh position={[0, 0, -0.01]}>
          <planeGeometry args={[0.22, 0.12]} />
          <meshBasicMaterial
            color="#082f49"
            transparent
            opacity={0.6}
            depthWrite={false}
          />
        </mesh>
        {/* Borders */}
        <Line
          points={[
            [-0.11, 0.06, 0],
            [0.11, 0.06, 0],
            [0.11, -0.06, 0],
            [-0.11, -0.06, 0],
            [-0.11, 0.06, 0],
          ]}
          color="#0ea5e9"
          lineWidth={1}
          transparent
          opacity={0.4}
        />

        <Text
          position={[-0.1, 0.04, 0]}
          fontSize={0.012}
          color="#7dd3fc"
          anchorX="left"
        >
          SWARM UNIT {robotIndex + 1}
        </Text>
        <Text
          ref={statusRef}
          position={[-0.1, 0.01, 0]}
          fontSize={0.014}
          color="#22d3ee"
          anchorX="left"
        >
          SWARM_LINK ACTIVE
        </Text>
        <Text
          ref={behaviorRef}
          position={[-0.1, -0.02, 0]}
          fontSize={0.01}
          color="#38bdf8"
          anchorX="left"
        >
          ROLE: WAREHOUSE DRONE
        </Text>

        {/* Mini Battery Bar */}
        <Text
          ref={batteryRef}
          position={[-0.1, -0.045, 0]}
          fontSize={0.01}
          color="#0ea5e9"
          anchorX="left"
        >
          PWR: 100%
        </Text>
        <mesh position={[-0.03, -0.045, 0]}>
          <planeGeometry args={[0.1, 0.008]} />
          <meshBasicMaterial color="#022c22" />
        </mesh>
        <mesh position={[-0.08, -0.045, 0.001]} ref={batteryBarRef}>
          <planeGeometry args={[0.1, 0.008]} />
          <meshBasicMaterial color="#0ea5e9" />
        </mesh>
      </group>

      <group position={[0.25, -0.1, 0]} rotation={[0, -Math.PI / 6, 0]}>
        <mesh position={[0, 0, -0.01]}>
          <planeGeometry args={[0.22, 0.12]} />
          <meshBasicMaterial
            color="#082f49"
            transparent
            opacity={0.6}
            depthWrite={false}
          />
        </mesh>
        <Line
          points={[
            [-0.11, 0.06, 0],
            [0.11, 0.06, 0],
            [0.11, -0.06, 0],
            [-0.11, -0.06, 0],
            [-0.11, 0.06, 0],
          ]}
          color="#0ea5e9"
          lineWidth={1}
          transparent
          opacity={0.4}
        />

        <Text
          position={[0.1, 0.04, 0]}
          fontSize={0.012}
          color="#7dd3fc"
          anchorX="right"
        >
          TELEMETRY_DAT
        </Text>
        <Text
          ref={speedRef}
          position={[0.1, 0.01, 0]}
          fontSize={0.02}
          color="#bae6fd"
          anchorX="right"
        >
          0.00 M/S
        </Text>
        <Text
          ref={pingRef}
          position={[0.1, -0.02, 0]}
          fontSize={0.01}
          color="#38bdf8"
          anchorX="right"
        >
          LATENCY: 24MS
        </Text>
        <Text
          position={[0.1, -0.045, 0]}
          fontSize={0.01}
          color="#0ea5e9"
          anchorX="right"
        >
          POS: LINKED
        </Text>
      </group>

      {/* Top Datastream */}
      <group position={[0, 0.15, -0.1]}>
        <Text
          ref={dataStreamRef}
          position={[0, 0, 0]}
          fontSize={0.008}
          color="#0284c7"
          anchorX="center"
          anchorY="bottom"
          lineHeight={1.5}
          characters="0123456789ABCDEF| X-"
        >
          0000 0000
        </Text>
      </group>

      {/* Connection lines */}
      <Line
        points={[
          [-0.15, -0.1, -0.01],
          [0, -0.08, -0.2],
          [0.15, -0.1, -0.01],
        ]}
        color="#0284c7"
        lineWidth={1}
        transparent
        opacity={0.3}
      />
    </group>
  );
}
