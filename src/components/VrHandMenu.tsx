import React, { useRef, useState, useEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Text, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { xrStore, triggerHaptic, globalState } from "../store";

function MenuButton({
  position,
  label,
  onClick,
  isActive = false,
}: {
  position: [number, number, number];
  label: string;
  onClick: () => void;
  isActive?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  // Scale down slightly when pressed
  const scale = pressed ? 0.95 : hovered ? 1.05 : 1.0;

  return (
    <group position={position} scale={[scale, scale, scale]}>
      <RoundedBox
        args={[0.12, 0.04, 0.005]}
        radius={0.008}
        smoothness={4}
        onPointerDown={(e) => {
          e.stopPropagation();
          setPressed(true);
          triggerHaptic(0.5, 15, { context: "button_press" });
          onClick();
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          setPressed(false);
        }}
        onPointerEnter={(e) => {
          e.stopPropagation();
          setHovered(true);
          triggerHaptic(0.2, 5, { context: "light_tick" });
        }}
        onPointerLeave={(e) => {
          e.stopPropagation();
          setHovered(false);
          setPressed(false);
        }}
      >
        <meshStandardMaterial
          color={
            isActive
              ? "#0ea5e9"
              : pressed
                ? "#10b981"
                : hovered
                  ? "#52525b"
                  : "#3f3f46"
          }
          emissive={isActive ? "#0ea5e9" : "#000000"}
          emissiveIntensity={0.2}
          roughness={0.5}
        />
      </RoundedBox>
      <Text
        position={[0, 0, 0.003]}
        fontSize={0.01}
        color={isActive ? "#ffffff" : "#e4e4e7"}
      >
        {label}
      </Text>
    </group>
  );
}

export function VrHandMenu() {
  const groupRef = useRef<THREE.Group>(null);
  const [viewMode, setViewMode] = useState(globalState.activeView);
  const { camera } = useThree();

  // A temporary matrix for doing calculations
  const tempMat = new THREE.Matrix4();
  const tempPos = new THREE.Vector3();
  const tempQuat = new THREE.Quaternion();
  const tempScale = new THREE.Vector3();

  const handUp = new THREE.Vector3();
  const camToHand = new THREE.Vector3();
  const menuScale = useRef(0);
  const targetScale = useRef(0);

  useFrame((state, delta, xrFrame: any) => {
    const session = xrStore.getState().session;
    if (!session || !groupRef.current) {
      if (groupRef.current) {
        groupRef.current.visible = false;
      }
      return;
    }

    let leftSource: XRInputSource | null = null;
    for (const source of session.inputSources) {
      if (source.handedness === "left") {
        leftSource = source;
        break;
      }
    }

    if (!leftSource || !leftSource.gripSpace) {
      groupRef.current.visible = false;
      return;
    }

    // Try to use the frame provided by r3f, fallback to gl.xr.getFrame if possible
    const frame =
      xrFrame ||
      (state.gl.xr && typeof state.gl.xr.getFrame === "function"
        ? state.gl.xr.getFrame()
        : null);
    const referenceSpace =
      (state.gl.xr && typeof state.gl.xr.getReferenceSpace === "function"
        ? state.gl.xr.getReferenceSpace()
        : null) || xrStore.getState().originReferenceSpace;

    if (frame && referenceSpace) {
      const pose = frame.getPose(leftSource.gripSpace, referenceSpace);
      if (pose) {
        // Convert Float32Array to Matrix4
        tempMat.fromArray(pose.transform.matrix);
        // Decompose to Position, Quaternion, Scale
        tempMat.decompose(tempPos, tempQuat, tempScale);

        // Gesture Logic: check if palm/wrist faces camera
        handUp.set(0, 1, 0).applyQuaternion(tempQuat);
        camToHand.subVectors(camera.position, tempPos).normalize();

        // Use absolute value of Y or X to be more forgiving, or just a simple distance check.
        // Actually, let's make it simpler: when the controller is raised (Y > center of body) and close to head
        const distanceToHead = camera.position.distanceTo(tempPos);

        // Show if distance is less than 0.8 meters (bringing hand closer to look at it)
        if (distanceToHead < 0.65) {
          targetScale.current = 1;
        } else {
          targetScale.current = 0;
        }

        // Smoothly interpolate scale for popping effect
        menuScale.current = THREE.MathUtils.lerp(
          menuScale.current,
          targetScale.current,
          delta * 15,
        );

        if (menuScale.current > 0.01) {
          groupRef.current.visible = true;
          groupRef.current.scale.setScalar(menuScale.current);
        } else {
          groupRef.current.visible = false;
        }

        groupRef.current.position.copy(tempPos);
        groupRef.current.quaternion.copy(tempQuat);

        // Offset the menu slightly above and angled towards the user compared to the wrist
        // In local controller space, Z is forward (negative), Y is up.
        groupRef.current.translateY(0.12);
        groupRef.current.translateZ(-0.05);
        groupRef.current.rotateX(-Math.PI / 4);
      } else {
        groupRef.current.visible = false;
      }
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      {/* 
        Phase 1: Basic Horizon-inspired VR Panel structure.
        Uses dark glass-like materials, rounded corners, and clear separation of areas, typical of the Meta Horizon design guidelines.
      */}
      <RoundedBox
        args={[0.3, 0.2, 0.01]}
        radius={0.015}
        smoothness={4}
        castShadow
      >
        <meshPhysicalMaterial
          color="#1e1e1e"
          roughness={0.2}
          metalness={0.1}
          clearcoat={1.0}
          clearcoatRoughness={0.2}
          transparent={true}
          opacity={0.85}
        />
      </RoundedBox>

      {/* Header Bar */}
      <RoundedBox
        position={[0, 0.08, 0.006]}
        args={[0.28, 0.03, 0.005]}
        radius={0.005}
        smoothness={4}
      >
        <meshStandardMaterial color="#2d2d2d" />
      </RoundedBox>
      <Text
        position={[-0.13, 0.08, 0.01]}
        fontSize={0.012}
        color="#ffffff"
        anchorX="left"
        anchorY="middle"
      >
        TELEMETRY // AXIS-30
      </Text>

      {/* Status Info */}
      <Text
        position={[-0.12, 0.04, 0.006]}
        fontSize={0.01}
        color="#a1a1aa"
        anchorX="left"
      >
        LINK STATUS
      </Text>
      <Text
        position={[0.12, 0.04, 0.006]}
        fontSize={0.01}
        color="#10b981"
        anchorX="right"
      >
        ONLINE
      </Text>

      <Text
        position={[-0.12, 0.01, 0.006]}
        fontSize={0.01}
        color="#a1a1aa"
        anchorX="left"
      >
        BATTERY
      </Text>
      <Text
        position={[0.12, 0.01, 0.006]}
        fontSize={0.01}
        color="#38bdf8"
        anchorX="right"
      >
        92%
      </Text>

      <MenuButton
        position={[-0.08, -0.05, 0.006]}
        label="MODE: SWARM"
        isActive={viewMode === "robot"}
        onClick={() => {
          window.dispatchEvent(
            new CustomEvent("vr-menu-action", {
              detail: { action: "toggle-robot" },
            }),
          );
          setViewMode("robot");
        }}
      />

      <MenuButton
        position={[0.08, -0.05, 0.006]}
        label="ABORT ROUTINE"
        onClick={() => {
          window.dispatchEvent(
            new CustomEvent("vr-menu-action", {
              detail: { action: "toggle-orbit" },
            }),
          );
          setViewMode("orbit");
        }}
      />
    </group>
  );
}
