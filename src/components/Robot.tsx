import React, { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  RigidBody,
  RapierRigidBody,
  CuboidCollider,
} from "@react-three/rapier";
import { Line, Grid } from "@react-three/drei";
import { globalState } from "../store";
import { RobotHUD } from "./RobotHUD";

interface RobotProps {
  waypoints: [number, number, number][];
  speed?: number;
  color?: string;
  carryBox?: boolean;
  robotIndex?: number;
}

export function Robot({
  waypoints,
  speed = 2,
  color = "#3b82f6",
  carryBox = true,
  robotIndex = 0,
  lightsOn = false,
}: RobotProps & { lightsOn?: boolean }) {
  const rbRef = useRef<RapierRigidBody>(null);
  const cameraTargetRef = useRef<THREE.Group>(null);
  const lidarGridRef = useRef<THREE.Group>(null);
  const statusLightRef1 = useRef<THREE.MeshBasicMaterial>(null);
  const statusLightRef2 = useRef<THREE.MeshBasicMaterial>(null);
  const statusIconRef = useRef<THREE.Mesh>(null);
  const statusIconMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const visualsGroupRef = useRef<THREE.Group>(null);
  const sideLedRefL = useRef<THREE.MeshBasicMaterial>(null);
  const sideLedRefR = useRef<THREE.MeshBasicMaterial>(null);
  const targetIndex = useRef(0);
  const [isCarrying, setIsCarrying] = React.useState(carryBox);

  // Apply dark factory look to robot
  React.useEffect(() => {
    if (!visualsGroupRef.current) return;
    visualsGroupRef.current.traverse((child: any) => {
      if (child.userData?.preserveStyle) return;
      if (
        child.isMesh &&
        child.material &&
        (child.material.isMeshStandardMaterial ||
          child.material.isMeshPhysicalMaterial ||
          child.material.isMeshBasicMaterial)
      ) {
        if (!lightsOn) {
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

          if (child.material.color) child.material.color.set("#a855f7"); // Purple
          if (child.material.emissive) {
            child.material.emissive.set("#c084fc");
            child.material.emissiveIntensity = 2.0;
          }
          child.material.wireframe = true;
          child.material.transparent = true;
          child.material.opacity = 0.5;
        } else {
          if (child.userData.originalColor && child.material.color) {
            child.material.color.copy(child.userData.originalColor);
          }
          if (child.userData.originalEmissive && child.material.emissive) {
            child.material.emissive.copy(child.userData.originalEmissive);
            child.material.emissiveIntensity =
              child.userData.originalEmissiveIntensity;
          }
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

  const points = useMemo(
    () => waypoints.map((p) => new THREE.Vector3(...p)),
    [waypoints],
  );

  const pathPoints = useMemo(() => {
    // Connect the path in a loop
    const pts = [...waypoints];
    if (pts.length > 0) {
      pts.push(pts[0]);
    }
    // slightly elevate to avoid z-fighting with the floor
    return pts.map((p) => new THREE.Vector3(p[0], 0.05, p[2]));
  }, [waypoints]);

  useFrame((state, delta) => {
    if (!rbRef.current || points.length === 0) return;

    const isCameraTarget = globalState.activeRobotIndex === robotIndex;

    if (isCameraTarget && cameraTargetRef.current) {
      cameraTargetRef.current.getWorldPosition(globalState.robotCameraPos);
      cameraTargetRef.current.getWorldQuaternion(globalState.robotCameraQuat);
    }

    if (lidarGridRef.current) {
      lidarGridRef.current.visible =
        isCameraTarget && globalState.activeView === "robot";
      // rotate counter to the robot rotation so the grid stays locked to world coords, but follows robot position
      lidarGridRef.current.rotation.y = -rbRef.current.rotation().y;

      // Animate Sonar Ping
      if (lidarGridRef.current.visible) {
        lidarGridRef.current.children.forEach((child: any) => {
          if (child.userData?.isSonarRing) {
            const currentScale = child.scale.x;
            const newScale = currentScale + delta * 2;
            if (newScale > 10) {
              // Max radius 10m
              child.scale.set(0.1, 0.1, 0.1);
              child.material.opacity = 0.5;
            } else {
              child.scale.set(newScale, newScale, newScale);
              child.material.opacity = Math.max(0, 0.5 - newScale / 20);
            }
          }
        });
      }
    }

    const currentTrans = rbRef.current.translation();
    const currentPos = new THREE.Vector3(
      currentTrans.x,
      currentTrans.y,
      currentTrans.z,
    );

    globalState.robotPositions[robotIndex] = currentPos;

    // Teleoperation Override
    if (isCameraTarget && globalState.activeView === "robot") {
      const drive = globalState.robotInputDrive;
      const steer = globalState.robotInputSteer;

      const maxTeleopSpeed = 4;
      const turnSpeed = 2.5;

      const currentRot = rbRef.current.rotation();
      const currentQuat = new THREE.Quaternion(
        currentRot.x,
        currentRot.y,
        currentRot.z,
        currentRot.w,
      );

      // Calculate rotation
      const euler = new THREE.Euler().setFromQuaternion(currentQuat);
      euler.y -= steer * turnSpeed * delta;
      const targetQuat = new THREE.Quaternion().setFromEuler(euler);
      rbRef.current.setNextKinematicRotation(targetQuat);

      rbRef.current.setRotation(targetQuat, true);

      // Calculate forward velocity vector based on new rotation
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(targetQuat);
      const velocity = forward.multiplyScalar(drive * maxTeleopSpeed);

      // Apply gravity by keeping current Y velocity
      const currentLinvel = rbRef.current.linvel();
      rbRef.current.setLinvel(
        { x: velocity.x, y: currentLinvel.y, z: velocity.z },
        true,
      );

      // If we press SPACE (buttonGrip), toggle grip
      if (globalState.buttonGrip) {
        setIsCarrying(!isCarrying);
        globalState.buttonGrip = false; // Reset to avoid flickering
      }
      return; // Skip AI pathfinding
    }

    const behavior = globalState.robotBehaviors[robotIndex] || "patrol";

    // Default light state
    globalState.robotStates[robotIndex] = "active";

    if (behavior === "idle") {
      rbRef.current.setLinvel(
        { x: 0, y: rbRef.current.linvel().y, z: 0 },
        true,
      );
      globalState.robotStates[robotIndex] = "idle";
    } else {
      const target = points[targetIndex.current];

      // 2D distance for pathfinding
      const distanceToTarget = Math.sqrt(
        Math.pow(currentPos.x - target.x, 2) +
          Math.pow(currentPos.z - target.z, 2),
      );

      if (distanceToTarget < 0.2) {
        targetIndex.current = (targetIndex.current + 1) % points.length;

        // Simulate task intelligence -> Pick up / Drop off at waypoints
        if (targetIndex.current === 0) {
          setIsCarrying(true);
        } else if (targetIndex.current === Math.floor(points.length / 2)) {
          setIsCarrying(false);
        }
      } else {
        const forkliftPos = globalState.forkliftPosition;

        // 2D distance to forklift
        const distToForklift = Math.sqrt(
          Math.pow(currentPos.x - forkliftPos.x, 2) +
            Math.pow(currentPos.z - forkliftPos.z, 2),
        );

        let direction = new THREE.Vector3().subVectors(target, currentPos);
        direction.y = 0;
        direction.normalize();

        let currentSpeed = speed;
        const avoidanceRadius = 6;

        globalState.robotStates[robotIndex] = "pathfinding";

        // Sophisticated AI: Smoothly avoid the forklift
        if (distToForklift < avoidanceRadius) {
          const toForklift = new THREE.Vector3(
            forkliftPos.x - currentPos.x,
            0,
            forkliftPos.z - currentPos.z,
          ).normalize();

          const awayVector = new THREE.Vector3(
            currentPos.x - forkliftPos.x,
            0,
            currentPos.z - forkliftPos.z,
          ).normalize();

          // Calculate a tangent vector to skirt around the forklift
          const upVector = new THREE.Vector3(0, 1, 0);
          let tangentVector = toForklift.clone().cross(upVector).normalize();

          // Decide which tangent to take based on the dot product with our current target direction
          if (tangentVector.dot(direction) < 0) {
            tangentVector.negate();
          }

          const avoidanceStrength = Math.pow(
            1 - distToForklift / avoidanceRadius,
            1.5,
          );

          // If we're very close, we want to push away; otherwise, we want to move tangentially
          const avoidanceDir = new THREE.Vector3().lerpVectors(
            tangentVector,
            awayVector,
            avoidanceStrength,
          );

          // Blend target direction and avoidance direction
          direction.lerp(avoidanceDir, avoidanceStrength * 2.0).normalize();

          if (distToForklift < 2.5) {
            // Very close: move slowly around in tangent path
            currentSpeed = speed * Math.max(0.2, (distToForklift / 2.5) * 0.5);
            globalState.robotStates[robotIndex] = "error"; // Use error color for close proximity
          } else {
            // Smoothly reduce speed as we get closer, but never stop completely
            currentSpeed = Math.max(
              speed * 0.4,
              speed * (1.0 - avoidanceStrength),
            );
          }
        }

        const velocity = direction.multiplyScalar(currentSpeed);
        const currentLinvel = rbRef.current.linvel();
        rbRef.current.setLinvel(
          { x: velocity.x, y: currentLinvel.y, z: velocity.z },
          true,
        );

        // Only rotate if we are actually moving
        if (Math.abs(currentSpeed) > 0.01) {
          const facingDirection =
            currentSpeed < 0 ? direction.clone().multiplyScalar(-1) : direction;
          const targetRotation = Math.atan2(
            facingDirection.x,
            facingDirection.z,
          );
          const targetQuaternion = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            targetRotation,
          );

          const currentRot = rbRef.current.rotation();
          const currentQuat = new THREE.Quaternion(
            currentRot.x,
            currentRot.y,
            currentRot.z,
            currentRot.w,
          );
          currentQuat.slerp(targetQuaternion, 8 * delta);
          rbRef.current.setRotation(currentQuat, true);
        }
      }
    }

    // Update status lights visually based on computed state
    let stateColor = "#22c55e"; // Active (green)
    const currentState = globalState.robotStates[robotIndex];
    if (currentState === "pathfinding") stateColor = "#eab308"; // Yellow
    if (currentState === "error") stateColor = "#ef4444"; // Red
    if (currentState === "idle") stateColor = "#3b82f6"; // Blue

    if (statusLightRef1.current && statusLightRef2.current) {
      statusLightRef1.current.color.set(stateColor);
      statusLightRef2.current.color.set(stateColor);
    }
    if (sideLedRefL.current && sideLedRefR.current) {
      sideLedRefL.current.color.set(stateColor);
      sideLedRefR.current.color.set(stateColor);
    }
    if (statusIconMatRef.current) {
      statusIconMatRef.current.color.set(stateColor);
    }
    if (statusIconRef.current) {
      statusIconRef.current.rotation.y += delta * 2;
      statusIconRef.current.position.y =
        1.35 + Math.sin(state.clock.elapsedTime * 4 + robotIndex) * 0.05;
    }
  });

  return (
    <group>
      <Line
        points={pathPoints}
        color={color}
        lineWidth={2}
        dashed={true}
        dashSize={0.5}
        gapSize={0.2}
      />
      <RigidBody
        ref={rbRef}
        type="dynamic"
        colliders={false}
        position={[waypoints[0][0], 0.05, waypoints[0][2]]}
        enabledRotations={[false, true, false]}
        enabledTranslations={[true, false, true]}
        mass={100}
      >
        <CuboidCollider args={[0.45, 0.15, 0.45]} position={[0, 0.15, 0]} />
        <group ref={visualsGroupRef}>
          {/* Base Drive Unit - Ultra Premium Autonomous Mobile Robot (AMR) */}
          <group position={[0, 0.2, 0]}>
            {/* Rounded Rectangular Main Chassis body */}
            <group position={[0, 0, 0]}>
              {/* Central Core block */}
              <mesh castShadow receiveShadow position={[0, 0, 0]}>
                <boxGeometry args={[0.6, 0.22, 0.88]} />
                <meshStandardMaterial
                  color="#1e293b"
                  metalness={0.6}
                  roughness={0.4}
                />
              </mesh>
              {/* Left End */}
              <mesh castShadow receiveShadow position={[-0.3, 0, 0]}>
                <boxGeometry args={[0.12, 0.22, 0.88]} />
                <meshStandardMaterial
                  color="#1e293b"
                  metalness={0.6}
                  roughness={0.4}
                />
              </mesh>
              {/* Right End */}
              <mesh castShadow receiveShadow position={[0.3, 0, 0]}>
                <boxGeometry args={[0.12, 0.22, 0.88]} />
                <meshStandardMaterial
                  color="#1e293b"
                  metalness={0.6}
                  roughness={0.4}
                />
              </mesh>
              {/* Front Segment */}
              <mesh castShadow receiveShadow position={[0, 0, 0.44]}>
                <boxGeometry args={[0.6, 0.22, 0.12]} />
                <meshStandardMaterial
                  color="#1e293b"
                  metalness={0.6}
                  roughness={0.4}
                />
              </mesh>
              {/* Back Segment */}
              <mesh castShadow receiveShadow position={[0, 0, -0.44]}>
                <boxGeometry args={[0.6, 0.22, 0.12]} />
                <meshStandardMaterial
                  color="#1e293b"
                  metalness={0.6}
                  roughness={0.4}
                />
              </mesh>
              {/* Corner Cylinders for Rounded Profile */}
              <mesh castShadow receiveShadow position={[0.3, 0, 0.44]}>
                <cylinderGeometry args={[0.06, 0.06, 0.22, 16]} />
                <meshStandardMaterial
                  color="#1e293b"
                  metalness={0.6}
                  roughness={0.4}
                />
              </mesh>
              <mesh castShadow receiveShadow position={[-0.3, 0, 0.44]}>
                <cylinderGeometry args={[0.06, 0.06, 0.22, 16]} />
                <meshStandardMaterial
                  color="#1e293b"
                  metalness={0.6}
                  roughness={0.4}
                />
              </mesh>
              <mesh castShadow receiveShadow position={[0.3, 0, -0.44]}>
                <cylinderGeometry args={[0.06, 0.06, 0.22, 16]} />
                <meshStandardMaterial
                  color="#1e293b"
                  metalness={0.6}
                  roughness={0.4}
                />
              </mesh>
              <mesh castShadow receiveShadow position={[-0.3, 0, -0.44]}>
                <cylinderGeometry args={[0.06, 0.06, 0.22, 16]} />
                <meshStandardMaterial
                  color="#1e293b"
                  metalness={0.6}
                  roughness={0.4}
                />
              </mesh>
            </group>

            {/* Side Accent Brand Stripe / Colored styling lines */}
            <mesh position={[0, 0.06, 0.441]} castShadow>
              <boxGeometry args={[0.4, 0.02, 0.121]} />
              <meshStandardMaterial
                color={color}
                metalness={0.5}
                roughness={0.5}
              />
            </mesh>
            <mesh position={[0, 0.06, -0.441]} castShadow>
              <boxGeometry args={[0.4, 0.02, 0.121]} />
              <meshStandardMaterial
                color={color}
                metalness={0.5}
                roughness={0.5}
              />
            </mesh>

            {/* Recessed Ventilation Grilles & Panel details */}
            <mesh position={[0.362, 0, 0]}>
              <boxGeometry args={[0.005, 0.12, 0.4]} />
              <meshStandardMaterial color="#0f172a" roughness={0.9} />
            </mesh>
            <mesh position={[-0.362, 0, 0]}>
              <boxGeometry args={[0.005, 0.12, 0.4]} />
              <meshStandardMaterial color="#0f172a" roughness={0.9} />
            </mesh>

            {/* Dynamic Status Glowing LED Side Bands */}
            <mesh position={[-0.363, 0, 0]} userData={{ preserveStyle: true }}>
              <boxGeometry args={[0.005, 0.02, 0.6]} />
              <meshBasicMaterial ref={sideLedRefL} color="#22c55e" />
            </mesh>
            <mesh position={[0.363, 0, 0]} userData={{ preserveStyle: true }}>
              <boxGeometry args={[0.005, 0.02, 0.6]} />
              <meshBasicMaterial ref={sideLedRefR} color="#22c55e" />
            </mesh>

            {/* Corner Laser scanner pods (LIDAR) */}
            <group position={[-0.31, -0.04, 0.45]}>
              <mesh castShadow>
                <boxGeometry args={[0.08, 0.08, 0.08]} />
                <meshStandardMaterial
                  color="#0f172a"
                  roughness={0.2}
                  metalness={0.8}
                />
              </mesh>
              <mesh position={[0, 0.02, 0.01]}>
                <boxGeometry args={[0.06, 0.01, 0.06]} />
                <meshBasicMaterial color="#06b6d4" />
              </mesh>
            </group>
            <group position={[0.31, -0.04, -0.45]}>
              <mesh castShadow>
                <boxGeometry args={[0.08, 0.08, 0.08]} />
                <meshStandardMaterial
                  color="#0f172a"
                  roughness={0.2}
                  metalness={0.8}
                />
              </mesh>
              <mesh position={[0, 0.02, -0.01]}>
                <boxGeometry args={[0.06, 0.01, 0.06]} />
                <meshBasicMaterial color="#06b6d4" />
              </mesh>
            </group>

            {/* Matte Heavy Bottom Bumper Collar and Safety E-Stops */}
            <group position={[0, -0.1, 0]}>
              {/* Core bumper */}
              <mesh castShadow receiveShadow>
                <boxGeometry args={[0.73, 0.05, 1.01]} />
                <meshStandardMaterial
                  color="#0f172a"
                  metalness={0.2}
                  roughness={0.9}
                />
              </mesh>
              {/* Emergency Stop Button - Corner Front-Right */}
              <group position={[0.31, 0.06, 0.44]}>
                <mesh castShadow>
                  <cylinderGeometry args={[0.025, 0.025, 0.02, 8]} />
                  <meshStandardMaterial color="#eab308" roughness={0.5} />
                </mesh>
                <mesh castShadow position={[0, 0.015, 0]}>
                  <cylinderGeometry args={[0.015, 0.015, 0.02, 8]} />
                  <meshStandardMaterial color="#ef4444" roughness={0.3} />
                </mesh>
              </group>
              {/* Emergency Stop Button - Corner Back-Left */}
              <group position={[-0.31, 0.06, -0.44]}>
                <mesh castShadow>
                  <cylinderGeometry args={[0.025, 0.025, 0.02, 8]} />
                  <meshStandardMaterial color="#eab308" roughness={0.5} />
                </mesh>
                <mesh castShadow position={[0, 0.015, 0]}>
                  <cylinderGeometry args={[0.015, 0.015, 0.02, 8]} />
                  <meshStandardMaterial color="#ef4444" roughness={0.3} />
                </mesh>
              </group>
            </group>

            {/* Top Load Deck Plate (Lifting Surface) */}
            <group position={[0, isCarrying ? 0.16 : 0.11, 0]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[0.68, 0.02, 0.96]} />
                <meshStandardMaterial
                  color="#475569"
                  metalness={0.7}
                  roughness={0.3}
                />
              </mesh>
              {/* Heavy Grip Runner Rails */}
              <mesh castShadow receiveShadow position={[-0.18, 0.015, 0]}>
                <boxGeometry args={[0.07, 0.01, 0.85]} />
                <meshStandardMaterial
                  color="#111827"
                  metalness={0.1}
                  roughness={0.9}
                />
              </mesh>
              <mesh castShadow receiveShadow position={[0.18, 0.015, 0]}>
                <boxGeometry args={[0.07, 0.01, 0.85]} />
                <meshStandardMaterial
                  color="#111827"
                  metalness={0.1}
                  roughness={0.9}
                />
              </mesh>
            </group>

            {/* Lifting Heavy Piston Shafts */}
            {isCarrying && (
              <mesh position={[0, 0.08, 0]} castShadow>
                <boxGeometry args={[0.3, 0.06, 0.5]} />
                <meshStandardMaterial
                  color="#64748b"
                  metalness={0.95}
                  roughness={0.1}
                />
              </mesh>
            )}

            {/* Navigation/Stereo Camera Bar */}
            <group position={[0, 0.11, 0.38]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[0.2, 0.06, 0.08]} />
                <meshStandardMaterial
                  color="#0f172a"
                  metalness={0.9}
                  roughness={0.1}
                />
              </mesh>
              {/* Spinning LiDAR spinning dome */}
              <mesh position={[0, 0.04, 0]} castShadow>
                <cylinderGeometry args={[0.05, 0.05, 0.02, 16]} />
                <meshStandardMaterial color="#111827" metalness={0.8} />
              </mesh>
              <mesh position={[0, 0.051, 0]}>
                <cylinderGeometry args={[0.045, 0.045, 0.015, 16]} />
                <meshBasicMaterial color={lightsOn ? "#06b6d4" : "#a855f7"} />
              </mesh>
              {/* Stereo lenses */}
              <mesh position={[-0.06, 0, 0.041]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.012, 0.012, 0.005, 12]} />
                <meshStandardMaterial
                  color="#111827"
                  roughness={0.1}
                  metalness={0.9}
                />
              </mesh>
              <mesh position={[0.06, 0, 0.041]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.012, 0.012, 0.005, 12]} />
                <meshStandardMaterial
                  color="#111827"
                  roughness={0.1}
                  metalness={0.9}
                />
              </mesh>
              {/* Status Indicator LEDs */}
              <mesh
                position={[-0.09, 0.02, 0.038]}
                userData={{ preserveStyle: true }}
              >
                <sphereGeometry args={[0.012, 8, 8]} />
                <meshBasicMaterial ref={statusLightRef1} color="#22c55e" />
              </mesh>
              <mesh
                position={[0.09, 0.02, 0.038]}
                userData={{ preserveStyle: true }}
              >
                <sphereGeometry args={[0.012, 8, 8]} />
                <meshBasicMaterial ref={statusLightRef2} color="#22c55e" />
              </mesh>

              {/* Camera Target for Telepresence Persp */}
              <group
                ref={cameraTargetRef}
                position={[0, 0.5, 0.4]}
                rotation={[0, Math.PI, 0]}
              >
                <RobotHUD robotIndex={robotIndex} />
              </group>

              {/* Scanner laser projection beam */}
              <mesh position={[0, -0.05, 1.2]} rotation={[-Math.PI / 16, 0, 0]}>
                <coneGeometry args={[1.2, 2.5, 16, 1, true]} />
                <meshBasicMaterial
                  color={lightsOn ? "#38bdf8" : "#22d3ee"}
                  transparent
                  opacity={lightsOn ? 0.08 : 0.22}
                  depthWrite={false}
                  side={THREE.DoubleSide}
                />
              </mesh>
            </group>
          </group>

          {/* Floating Status Icon above Boxes */}
          <group position={[0, 1.35, 0]}>
            <mesh
              ref={statusIconRef}
              castShadow
              userData={{ preserveStyle: true }}
            >
              <octahedronGeometry args={[0.08]} />
              <meshBasicMaterial
                ref={statusIconMatRef}
                color="#22c55e"
                wireframe={true}
              />
            </mesh>
          </group>

          {/* Premium Industrial Slatted Pallet & Stacked Cargo Boxes */}
          {isCarrying && (
            <group position={[0, 0.385, 0]}>
              {/* Pallet structure */}
              <group position={[0, 0.05, 0]}>
                {/* Runners */}
                <mesh castShadow receiveShadow position={[-0.35, -0.04, 0]}>
                  <boxGeometry args={[0.08, 0.04, 0.82]} />
                  <meshStandardMaterial
                    color="#111827"
                    metalness={0.1}
                    roughness={0.9}
                  />
                </mesh>
                <mesh castShadow receiveShadow position={[0, -0.04, 0]}>
                  <boxGeometry args={[0.08, 0.04, 0.82]} />
                  <meshStandardMaterial
                    color="#111827"
                    metalness={0.1}
                    roughness={0.9}
                  />
                </mesh>
                <mesh castShadow receiveShadow position={[0.35, -0.04, 0]}>
                  <boxGeometry args={[0.08, 0.04, 0.82]} />
                  <meshStandardMaterial
                    color="#111827"
                    metalness={0.1}
                    roughness={0.9}
                  />
                </mesh>

                {/* Lateral spacer slatted frame */}
                <mesh castShadow receiveShadow position={[0, -0.01, 0.35]}>
                  <boxGeometry args={[0.82, 0.02, 0.08]} />
                  <meshStandardMaterial
                    color="#111827"
                    metalness={0.1}
                    roughness={0.9}
                  />
                </mesh>
                <mesh castShadow receiveShadow position={[0, -0.01, 0]}>
                  <boxGeometry args={[0.82, 0.02, 0.08]} />
                  <meshStandardMaterial
                    color="#111827"
                    metalness={0.1}
                    roughness={0.9}
                  />
                </mesh>
                <mesh castShadow receiveShadow position={[0, -0.01, -0.35]}>
                  <boxGeometry args={[0.82, 0.02, 0.08]} />
                  <meshStandardMaterial
                    color="#111827"
                    metalness={0.1}
                    roughness={0.9}
                  />
                </mesh>

                {/* top deck boards slats */}
                <mesh castShadow receiveShadow position={[-0.34, 0.01, 0]}>
                  <boxGeometry args={[0.11, 0.02, 0.82]} />
                  <meshStandardMaterial
                    color="#111827"
                    metalness={0.1}
                    roughness={0.9}
                  />
                </mesh>
                <mesh castShadow receiveShadow position={[-0.17, 0.01, 0]}>
                  <boxGeometry args={[0.11, 0.02, 0.82]} />
                  <meshStandardMaterial
                    color="#111827"
                    metalness={0.1}
                    roughness={0.9}
                  />
                </mesh>
                <mesh castShadow receiveShadow position={[0, 0.01, 0]}>
                  <boxGeometry args={[0.11, 0.02, 0.82]} />
                  <meshStandardMaterial
                    color="#111827"
                    metalness={0.1}
                    roughness={0.9}
                  />
                </mesh>
                <mesh castShadow receiveShadow position={[0.17, 0.01, 0]}>
                  <boxGeometry args={[0.11, 0.02, 0.82]} />
                  <meshStandardMaterial
                    color="#111827"
                    metalness={0.1}
                    roughness={0.9}
                  />
                </mesh>
                <mesh castShadow receiveShadow position={[0.34, 0.01, 0]}>
                  <boxGeometry args={[0.11, 0.02, 0.82]} />
                  <meshStandardMaterial
                    color="#111827"
                    metalness={0.1}
                    roughness={0.9}
                  />
                </mesh>
              </group>

              {/* Stacked Cargo boxes */}
              <group position={[0, 0.08, 0]}>
                {/* Box 1 (Front Left) */}
                <group position={[-0.19, 0.175, 0.19]}>
                  <mesh castShadow receiveShadow>
                    <boxGeometry args={[0.36, 0.35, 0.36]} />
                    <meshStandardMaterial
                      color="#b45309"
                      roughness={0.9}
                      metalness={0.0}
                    />
                  </mesh>
                  {/* Labels and stencils */}
                  <mesh
                    position={[-0.181, 0.05, 0.05]}
                    rotation={[0, -Math.PI / 2, 0]}
                  >
                    <planeGeometry args={[0.12, 0.12]} />
                    <meshBasicMaterial color="#f8fafc" />
                  </mesh>
                  <mesh
                    position={[-0.182, 0.05, 0.05]}
                    rotation={[0, -Math.PI / 2, 0]}
                  >
                    <planeGeometry args={[0.08, 0.02]} />
                    <meshBasicMaterial color="#0f172a" />
                  </mesh>
                  {/* Adhesive seam tape */}
                  <mesh position={[0, 0.176, 0]}>
                    <boxGeometry args={[0.37, 0.005, 0.05]} />
                    <meshStandardMaterial color="#92400e" roughness={0.7} />
                  </mesh>
                </group>

                {/* Box 2 (Front Right) */}
                <group position={[0.19, 0.155, 0.19]}>
                  <mesh castShadow receiveShadow>
                    <boxGeometry args={[0.34, 0.31, 0.34]} />
                    <meshStandardMaterial
                      color="#d97706"
                      roughness={0.95}
                      metalness={0.05}
                    />
                  </mesh>
                  <mesh position={[0, 0.02, 0.171]}>
                    <planeGeometry args={[0.14, 0.09]} />
                    <meshBasicMaterial color="#f8fafc" />
                  </mesh>
                  <mesh position={[0, 0.02, 0.172]}>
                    <planeGeometry args={[0.1, 0.015]} />
                    <meshBasicMaterial color="#111827" />
                  </mesh>
                  <mesh position={[0, 0.156, 0]}>
                    <boxGeometry args={[0.04, 0.005, 0.35]} />
                    <meshStandardMaterial color="#1e40af" roughness={0.5} />
                  </mesh>
                </group>

                {/* Box 3 (Back Left - taller) */}
                <group position={[-0.18, 0.2, -0.19]}>
                  <mesh castShadow receiveShadow>
                    <boxGeometry args={[0.34, 0.4, 0.34]} />
                    <meshStandardMaterial color="#78350f" roughness={0.9} />
                  </mesh>
                  <mesh
                    position={[-0.05, 0.08, -0.171]}
                    rotation={[0, Math.PI, 0]}
                  >
                    <planeGeometry args={[0.1, 0.06]} />
                    <meshBasicMaterial color="#ef4444" />
                  </mesh>
                  <mesh
                    position={[-0.05, 0.08, -0.172]}
                    rotation={[0, Math.PI, 0]}
                  >
                    <planeGeometry args={[0.08, 0.04]} />
                    <meshBasicMaterial color="#f8fafc" />
                  </mesh>
                  <mesh position={[0, 0.201, 0]}>
                    <boxGeometry args={[0.35, 0.005, 0.04]} />
                    <meshStandardMaterial color="#451a03" roughness={0.8} />
                  </mesh>
                </group>

                {/* Box 4 (Back Right - flatter box) */}
                <group position={[0.18, 0.11, -0.19]}>
                  <mesh castShadow receiveShadow>
                    <boxGeometry args={[0.34, 0.22, 0.34]} />
                    <meshStandardMaterial color="#92400e" roughness={0.85} />
                  </mesh>
                  <mesh
                    position={[0.171, 0.02, -0.05]}
                    rotation={[0, Math.PI / 2, 0]}
                  >
                    <planeGeometry args={[0.12, 0.08]} />
                    <meshBasicMaterial color="#f8fafc" />
                  </mesh>
                </group>

                {/* Upper Layer Boxes */}
                {/* Box 5 (Top Center Front) */}
                <group position={[-0.02, 0.495, 0.08]}>
                  <mesh castShadow receiveShadow>
                    <boxGeometry args={[0.42, 0.28, 0.42]} />
                    <meshStandardMaterial color="#d97706" roughness={0.9} />
                  </mesh>
                  <mesh position={[0, 0.141, 0]}>
                    <boxGeometry args={[0.04, 0.005, 0.43]} />
                    <meshStandardMaterial color="#78350f" roughness={0.6} />
                  </mesh>
                  <mesh
                    position={[0.211, 0.04, 0]}
                    rotation={[0, Math.PI / 2, 0]}
                  >
                    <circleGeometry args={[0.05]} />
                    <meshBasicMaterial color="#ea580c" />
                  </mesh>
                </group>

                {/* Box 6 (Top Center Back - tilted) */}
                <group position={[0.04, 0.46, -0.18]} rotation={[0, 0.05, 0]}>
                  <mesh castShadow receiveShadow>
                    <boxGeometry args={[0.38, 0.24, 0.32]} />
                    <meshStandardMaterial color="#b45309" roughness={0.95} />
                  </mesh>
                  <mesh position={[0, 0.121, 0]}>
                    <boxGeometry args={[0.39, 0.005, 0.04]} />
                    <meshStandardMaterial color="#fae8ff" roughness={0.9} />
                  </mesh>
                </group>
              </group>
            </group>
          )}

          {/* LiDAR Overlay for possessed view */}
          <group ref={lidarGridRef} position={[0, -0.15, 0]} visible={false}>
            {/* Ambient Base Grid */}
            <Grid
              args={[20, 20]} // size
              position={[0, 0.01, 0]} // slightly above floor
              cellSize={0.5}
              cellThickness={1}
              cellColor="#0ea5e9"
              sectionSize={2.5}
              sectionThickness={1.5}
              sectionColor="#0284c7"
              fadeDistance={10}
              fadeStrength={2}
            />
            {/* Expanding Sonar Ping Ring */}
            <mesh
              userData={{ isSonarRing: true }}
              rotation={[-Math.PI / 2, 0, 0]}
              position={[0, 0.02, 0]}
            >
              <ringGeometry args={[0, 1, 32]} />
              <meshBasicMaterial
                color="#0ea5e9"
                transparent
                opacity={0.3}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
          </group>
        </group>
      </RigidBody>
    </group>
  );
}
