import React, { useRef, useState, useEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Group } from "three";
import {
  RigidBody,
  RapierRigidBody,
  CuboidCollider,
} from "@react-three/rapier";
import {
  Text,
  RenderTexture,
  PerspectiveCamera,
  useFBO,
  SpotLight,
} from "@react-three/drei";
import { globalState, triggerHaptic } from "../store";
import { InteractiveDashboardButtons } from "./DashboardButtons";

const CRATE_MASS_MAP: Record<string, number> = {
  "red-crate": 500, // Light
  "blue-crate": 1000, // Medium-Light
  "brown-crate": 1500, // Medium
  "yellow-crate": 2500, // Heavy
  "green-crate": 4000, // Super Heavy / Extra dense lead-acid crate
};

function useForkliftAudio() {
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Oscillators and Gain Nodes
  const engineOscRef = useRef<OscillatorNode | null>(null);
  const engineGainRef = useRef<GainNode | null>(null);
  const movementOscRef = useRef<OscillatorNode | null>(null);
  const movementGainRef = useRef<GainNode | null>(null);
  const mastOscRef = useRef<OscillatorNode | null>(null);
  const mastGainRef = useRef<GainNode | null>(null);
  const alertOscRef = useRef<OscillatorNode | null>(null);
  const alertGainRef = useRef<GainNode | null>(null);
  const scrapeOscRef = useRef<OscillatorNode | null>(null);
  const scrapeGainRef = useRef<GainNode | null>(null);

  // Spatial Panners
  const chassisPannerRef = useRef<PannerNode | null>(null);
  const mastPannerRef = useRef<PannerNode | null>(null);

  const [isInitialized, setIsInitialized] = useState(false);

  // Initialize Web Audio API on first user interaction to comply with autoplay policies
  useEffect(() => {
    const initAudio = () => {
      if (audioCtxRef.current) return;

      const ctx = new window.AudioContext();
      audioCtxRef.current = ctx;

      // Create Panner Nodes
      const chassisPanner = ctx.createPanner();
      chassisPanner.panningModel = "HRTF";
      chassisPanner.distanceModel = "inverse";
      chassisPanner.refDistance = 1;
      chassisPanner.maxDistance = 50;
      chassisPanner.rolloffFactor = 1;
      chassisPanner.connect(ctx.destination);
      chassisPannerRef.current = chassisPanner;

      const mastPanner = ctx.createPanner();
      mastPanner.panningModel = "HRTF";
      mastPanner.distanceModel = "inverse";
      mastPanner.refDistance = 1;
      mastPanner.maxDistance = 50;
      mastPanner.rolloffFactor = 1;
      mastPanner.connect(ctx.destination);
      mastPannerRef.current = mastPanner;

      // --- Engine Hum (Low frequency, continuous) ---
      const engOsc = ctx.createOscillator();
      engOsc.type = "sine";
      engOsc.frequency.value = 40; // Base hum frequency
      const engGain = ctx.createGain();
      engGain.gain.value = 0.02; // Base volume
      engOsc.connect(engGain);
      engGain.connect(chassisPanner);
      engOsc.start();
      engineOscRef.current = engOsc;
      engineGainRef.current = engGain;

      // --- Movement Whine (Electric motor whine) ---
      const movOsc = ctx.createOscillator();
      movOsc.type = "sine";
      movOsc.frequency.value = 100;
      const movGain = ctx.createGain();
      movGain.gain.value = 0; // Starts silent
      // Filter for movement to make it sound more like an electric motor
      const movFilter = ctx.createBiquadFilter();
      movFilter.type = "lowpass";
      movFilter.frequency.value = 800;
      movOsc.connect(movFilter);
      movFilter.connect(movGain);
      movGain.connect(chassisPanner);
      movOsc.start();
      movementOscRef.current = movOsc;
      movementGainRef.current = movGain;

      // --- Mast movement sound ---
      const mstOsc = ctx.createOscillator();
      mstOsc.type = "sine";
      mstOsc.frequency.value = 200;
      const mstGain = ctx.createGain();
      mstGain.gain.value = 0;
      const mstFilter = ctx.createBiquadFilter();
      mstFilter.type = "bandpass";
      mstFilter.frequency.value = 300;
      mstFilter.Q.value = 1;
      mstOsc.connect(mstFilter);
      mstFilter.connect(mstGain);
      mstGain.connect(mastPanner);
      mstOsc.start();
      mastOscRef.current = mstOsc;
      mastGainRef.current = mstGain;

      // --- Reverse Alert Beep ---
      const altOsc = ctx.createOscillator();
      altOsc.type = "sine";
      altOsc.frequency.value = 800;
      const altGain = ctx.createGain();
      altGain.gain.value = 0;
      altOsc.connect(altGain);
      altGain.connect(chassisPanner); // Beepers normally in the back chassis
      altOsc.start();
      alertOscRef.current = altOsc;
      alertGainRef.current = altGain;

      // Scrape / Slide
      const scrpOsc = ctx.createOscillator();
      scrpOsc.type = "sawtooth";
      scrpOsc.frequency.value = 1500;
      const scrpGain = ctx.createGain();
      scrpGain.gain.value = 0;
      scrpOsc.connect(scrpGain);
      scrpGain.connect(mastPanner);
      scrpOsc.start();
      scrapeOscRef.current = scrpOsc;
      scrapeGainRef.current = scrpGain;

      setIsInitialized(true);

      // Remove listeners once initialized
      window.removeEventListener("keydown", initAudio);
      window.removeEventListener("pointerdown", initAudio);
    };

    window.addEventListener("keydown", initAudio);
    window.addEventListener("pointerdown", initAudio);

    return () => {
      window.removeEventListener("keydown", initAudio);
      window.removeEventListener("pointerdown", initAudio);
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(console.error);
      }
    };
  }, []);

  useFrame((state, delta) => {
    if (!isInitialized || !audioCtxRef.current) return;
    const now = audioCtxRef.current.currentTime;
    const ctx = audioCtxRef.current;

    // --- SPATIAL UPDATES ---
    // Update listener to match camera position and orientation
    const camera = state.camera;
    const listener = ctx.listener;
    if (listener.positionX) {
      listener.positionX.value = camera.position.x;
      listener.positionY.value = camera.position.y;
      listener.positionZ.value = camera.position.z;

      const v = new THREE.Vector3();
      camera.getWorldDirection(v);
      const u = new THREE.Vector3(0, 1, 0);
      u.applyQuaternion(camera.quaternion);

      listener.forwardX.value = v.x;
      listener.forwardY.value = v.y;
      listener.forwardZ.value = v.z;
      listener.upX.value = u.x;
      listener.upY.value = u.y;
      listener.upZ.value = u.z;
    } else {
      // Fallback for older browsers
      listener.setPosition(
        camera.position.x,
        camera.position.y,
        camera.position.z,
      );
      const v = new THREE.Vector3();
      camera.getWorldDirection(v);
      const u = new THREE.Vector3(0, 1, 0);
      u.applyQuaternion(camera.quaternion);
      listener.setOrientation(v.x, v.y, v.z, u.x, u.y, u.z);
    }

    // Update Panners relative to the Forklift and Mast
    const chassisPos = globalState.forkliftPosition;
    if (chassisPannerRef.current) {
      chassisPannerRef.current.positionX.value = chassisPos.x;
      chassisPannerRef.current.positionY.value = chassisPos.y + 0.5; // Roughly engine height
      chassisPannerRef.current.positionZ.value = chassisPos.z;
    }

    if (mastPannerRef.current) {
      // Track the active carriage height up the mast vertically
      const mastWorldPos = globalState.forksWorldPos;
      mastPannerRef.current.positionX.value = mastWorldPos.x;
      mastPannerRef.current.positionY.value = mastWorldPos.y;
      mastPannerRef.current.positionZ.value = mastWorldPos.z;
    }

    const driveInput = globalState.inputDrive; // -1 to 1
    const absDrive = Math.abs(driveInput);
    const speed = globalState.forkliftSpeed;
    const mastInput = Math.abs(globalState.inputMast);

    const heldCrateId =
      globalState.inventory.length > 0 ? globalState.inventory[0] : null;
    const currentCargoWeight = heldCrateId
      ? CRATE_MASS_MAP[heldCrateId] || 1000
      : 0;
    const currentLoadRatio = currentCargoWeight / 2500;
    const loadStrain = absDrive * 0.45 + currentLoadRatio * 0.55;

    // 1. Engine Hum (Deep, rumbling low-frequency core)
    if (engineOscRef.current && engineGainRef.current) {
      engineOscRef.current.frequency.setTargetAtTime(
        36 + speed * 1.8 - loadStrain * 5.0, // Base hum drops and rumbles heavily when torque increases
        now,
        0.1,
      );
      engineGainRef.current.gain.setTargetAtTime(
        0.025 + loadStrain * 0.03 + Math.abs(mastInput) * 0.015,
        now,
        0.1,
      );
    }

    // 2. Movement Motor Whine (Power electric drivetrain + Hydrostatic steering pump)
    if (movementOscRef.current && movementGainRef.current) {
      // Pitch represents electrical rotor/gear train frequency
      movementOscRef.current.frequency.setTargetAtTime(
        85 + speed * 28,
        now,
        0.1,
      );

      const steerStrainVolume = Math.abs(globalState.inputSteer) * 0.006; // Hydraulic pump strain when fighting static friction
      movementGainRef.current.gain.setTargetAtTime(
        Math.min((absDrive + speed / 10) * 0.024 + steerStrainVolume, 0.048),
        now,
        0.1,
      );
    }

    // 3. Mast Lift Whine
    if (mastOscRef.current && mastGainRef.current) {
      const heldCrate =
        globalState.inventory.length > 0 ? globalState.inventory[0] : null;
      const crateMass = heldCrate ? CRATE_MASS_MAP[heldCrate] || 1000 : 0;

      let targetFreq = 200;
      let targetVolume = 0;

      // inputMast is +1 when lifting and -1 when lowering
      if (globalState.inputMast > 0.1) {
        // Lifting under load stress: Pitch drops and introduces groaning flutter based on mass
        const freqDrop = (crateMass / 4000) * 85; // up to 85Hz pitch drop for super heavy
        const strainWobble =
          Math.sin(state.clock.elapsedTime * 45) *
          (crateMass / 4000) *
          85 *
          0.1;
        targetFreq = 200 - freqDrop + strainWobble;

        // Gain also scales to sound strained and loud with cargo mass
        targetVolume = 0.02 + (crateMass / 4000) * 0.035;
      } else if (globalState.inputMast < -0.1) {
        // Lowering: assisted by gravity, less tension/strain
        const freqDrop = (crateMass / 4000) * 25;
        const strainWobble =
          Math.sin(state.clock.elapsedTime * 25) * (crateMass / 4000) * 2;
        targetFreq = 200 - freqDrop + strainWobble;

        targetVolume = 0.018 + (crateMass / 4000) * 0.007;
      } else {
        // Not active
        targetVolume = 0;
      }

      mastOscRef.current.frequency.setTargetAtTime(targetFreq, now, 0.05);
      mastGainRef.current.gain.setTargetAtTime(targetVolume, now, 0.05);
    }

    // 4. Reverse Alert Beep
    if (alertGainRef.current) {
      // Beep if driving in reverse
      if (driveInput < -0.1) {
        // Toggle beep based on time (2 beeps per second)
        const isBeeping = state.clock.elapsedTime % 0.5 < 0.25;
        alertGainRef.current.gain.setTargetAtTime(
          isBeeping ? 0.02 : 0,
          now,
          0.02,
        );
      } else {
        alertGainRef.current.gain.setTargetAtTime(0, now, 0.05);
      }
    }

    // 5. Cargo Scrape & Slide Audio
    if (scrapeGainRef.current && scrapeOscRef.current) {
      if (globalState.cargoSlipSpeed > 0.05) {
        // High frequency scraping sound
        const scrapePitch = 800 + Math.random() * 200 + globalState.cargoSlipSpeed * 400;
        const scrapeVolume = Math.min(globalState.cargoSlipSpeed * 0.015, 0.08);
        scrapeOscRef.current.frequency.setTargetAtTime(scrapePitch, now, 0.02);
        scrapeGainRef.current.gain.setTargetAtTime(scrapeVolume, now, 0.02);
      } else {
        scrapeGainRef.current.gain.setTargetAtTime(0, now, 0.1);
      }
    }
  });
}

interface ForkliftProps {
  getInput: () => {
    drive: number;
    steer: number;
    mastUp: number;
    mastDown: number;
    tiltUp?: number;
    tiltDown?: number;
    action: number;
  };
  lightsOn?: boolean;
}

function ForkliftPedals() {
  const gasRef = useRef<THREE.Mesh>(null);
  const brakeRef = useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    if (gasRef.current && brakeRef.current) {
      const isGas = Math.abs(globalState.inputDrive) > 0.1;
      const isBrake =
        globalState.inputDrive === 0 && globalState.forkliftSpeed > 0.2;

      const targetGasRot = isGas ? Math.PI / 8 : Math.PI / 5;
      const targetBrakeRot = isBrake ? Math.PI / 8 : Math.PI / 5;

      gasRef.current.rotation.x +=
        (targetGasRot - gasRef.current.rotation.x) * 15 * delta;
      brakeRef.current.rotation.x +=
        (targetBrakeRot - brakeRef.current.rotation.x) * 15 * delta;
    }
  });

  return (
    <group position={[0, 0.48, 0.32]}>
      {/* Brake Pedal (Wide) */}
      <mesh
        ref={brakeRef}
        position={[-0.15, 0.05, 0]}
        rotation={[Math.PI / 4, 0, 0]}
      >
        <boxGeometry args={[0.12, 0.08, 0.02]} />
        <meshPhysicalMaterial color="#222" />
      </mesh>
      {/* Gas Pedal (Tall) */}
      <mesh
        ref={gasRef}
        position={[0.15, 0.05, 0]}
        rotation={[Math.PI / 6, 0, 0]}
      >
        <boxGeometry args={[0.06, 0.14, 0.02]} />
        <meshPhysicalMaterial color="#222" />
      </mesh>
      {/* Pedal Stems */}
      <mesh position={[-0.15, 0.02, 0.02]}>
        <boxGeometry args={[0.02, 0.08, 0.02]} />
        <meshPhysicalMaterial color="#111" />
      </mesh>
      <mesh position={[0.15, 0.02, 0.02]}>
        <boxGeometry args={[0.02, 0.08, 0.02]} />
        <meshPhysicalMaterial color="#111" />
      </mesh>
    </group>
  );
}

function SteeringWheel({
  position = [0, 0.95, 0.15],
  rotation = [Math.PI / 8, 0, 0],
}: {
  position?: any;
  rotation?: any;
}) {
  const wheelRef = useRef<THREE.Group>(null);
  const [isGrabbing, setIsGrabbing] = useState(false);
  const grabStartRef = useRef<{ x: number; angle: number } | null>(null);

  useFrame(() => {
    if (wheelRef.current) {
      if (!isGrabbing && globalState.manualSteer !== null) {
        // Return to center or fallback to gamepad after release
        globalState.manualSteer = null;
      }
      wheelRef.current.rotation.z = -globalState.inputSteer * 2;
    }
  });

  const handlePointerDown = (e: any) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    setIsGrabbing(true);

    if (wheelRef.current) {
      const point = wheelRef.current.parent!.worldToLocal(e.point.clone());
      grabStartRef.current = { x: point.x, angle: globalState.inputSteer };
    }
    triggerHaptic(0.5, 30);
  };

  const handlePointerUp = (e: any) => {
    e.stopPropagation();
    (e.target as Element).releasePointerCapture(e.pointerId);
    setIsGrabbing(false);
    globalState.manualSteer = null;
    triggerHaptic(0.2, 15);
  };

  const handlePointerMove = (e: any) => {
    if (!isGrabbing || !wheelRef.current || !grabStartRef.current) return;
    e.stopPropagation();

    const point = wheelRef.current.parent!.worldToLocal(e.point.clone());
    const deltaX = point.x - grabStartRef.current.x;

    let newSteer = grabStartRef.current.angle + deltaX * 6.0; // 6.0 is sensitivity
    newSteer = Math.max(-1, Math.min(1, newSteer));
    globalState.manualSteer = newSteer;
  };

  return (
    <group position={position} rotation={rotation}>
      {/* Base/Column connecting to dashboard */}
      <mesh position={[0, 0, 0.15]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.04, 0.08, 0.3, 16]} />
        <meshPhysicalMaterial color="#1a1a1a" roughness={0.8} />
      </mesh>

      {/* Steering Column Tech details */}
      <mesh position={[0, 0, 0.08]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.045, 0.045, 0.05, 16]} />
        <meshPhysicalMaterial
          color="#34d399"
          emissive="#10b981"
          emissiveIntensity={1}
        />
      </mesh>

      <group
        ref={wheelRef}
        position={[0, 0, 0]}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerOut={handlePointerUp}
        onPointerMove={handlePointerMove}
      >
        <mesh>
          <cylinderGeometry args={[0.2, 0.2, 0.1, 16]} />
          <meshBasicMaterial transparent opacity={0.0} visible={false} />
        </mesh>

        {/* Ring */}
        <mesh rotation={[0, 0, 0]}>
          <torusGeometry args={[0.16, 0.022, 16, 32]} />
          <meshPhysicalMaterial color="#0f0f0f" roughness={0.9} />
        </mesh>

        {/* Side Grips */}
        <mesh position={[-0.16, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <capsuleGeometry args={[0.028, 0.1, 4, 16]} />
          <meshPhysicalMaterial color="#022c22" roughness={0.9} />
        </mesh>
        <mesh position={[0.16, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <capsuleGeometry args={[0.028, 0.1, 4, 16]} />
          <meshPhysicalMaterial color="#022c22" roughness={0.9} />
        </mesh>

        {/* Spokes */}
        <mesh rotation={[0, 0, 0]}>
          <boxGeometry args={[0.3, 0.05, 0.015]} />
          <meshPhysicalMaterial
            color="#111"
            metalness={0.5}
            clearcoat={1.0}
            clearcoatRoughness={0.2}
            roughness={0.5}
          />
        </mesh>
        <mesh position={[0, -0.08, 0]} rotation={[0, 0, 0]}>
          <boxGeometry args={[0.05, 0.16, 0.015]} />
          <meshPhysicalMaterial
            color="#111"
            metalness={0.5}
            clearcoat={1.0}
            clearcoatRoughness={0.2}
            roughness={0.5}
          />
        </mesh>

        {/* Center cap / Mini Display */}
        <group position={[0, -0.01, 0.01]}>
          <mesh rotation={[0, 0, 0]}>
            <boxGeometry args={[0.08, 0.08, 0.01]} />
            <meshPhysicalMaterial color="#111" />
          </mesh>
          <mesh position={[0, 0, 0.005]}>
            <planeGeometry args={[0.07, 0.07]} />
            <meshBasicMaterial color="#064e3b" />
          </mesh>
          <Text
            position={[0, 0, 0.006]}
            fontSize={0.015}
            color="#10b981"
            anchorX="center"
            anchorY="middle"
          >
            SYS_OK
          </Text>
        </group>

        {/* Spinner Knob */}
        <group position={[0.12, 0.08, 0.02]}>
          <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.005, 0.005, 0.03, 8]} />
            <meshPhysicalMaterial
              color="#888"
              metalness={0.8}
              clearcoat={1.0}
              clearcoatRoughness={0.2}
            />
          </mesh>
          <mesh position={[0, 0, 0.015]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 0.03, 16]} />
            <meshPhysicalMaterial color="#111" roughness={0.6} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

function ControlLevers({
  position = [-0.3, -0.15, 0.05],
  rotation = [0, 0, 0],
}: {
  position?: any;
  rotation?: any;
}) {
  const driveLeverRef = useRef<THREE.Group>(null);
  const mastLeverRef = useRef<THREE.Group>(null);

  const driveSphereMaterial = useRef<THREE.MeshPhysicalMaterial>(null);
  const mastSphereMaterial = useRef<THREE.MeshPhysicalMaterial>(null);

  const [isDriveGrabbing, setIsDriveGrabbing] = useState(false);
  const [isMastGrabbing, setIsMastGrabbing] = useState(false);

  const driveStartRef = useRef<{ z: number; val: number } | null>(null);
  const mastStartRef = useRef<{ z: number; val: number } | null>(null);

  useFrame((_, delta) => {
    if (driveLeverRef.current) {
      if (!isDriveGrabbing && globalState.manualDrive !== null) {
        // Linear return to center after release
        globalState.manualDrive = THREE.MathUtils.lerp(
          globalState.manualDrive,
          0,
          delta * 5.0,
        );
        if (Math.abs(globalState.manualDrive) < 0.05)
          globalState.manualDrive = null;
      }
      const targetDrive =
        (globalState.manualDrive !== null
          ? globalState.manualDrive
          : globalState.inputDrive) *
        (Math.PI / 4);
      driveLeverRef.current.rotation.x +=
        (targetDrive - driveLeverRef.current.rotation.x) * 10 * delta;

      if (driveSphereMaterial.current) {
        driveSphereMaterial.current.emissiveIntensity =
          Math.abs(globalState.inputDrive) * 0.8;
      }
    }
    if (mastLeverRef.current) {
      if (!isMastGrabbing && globalState.manualMast !== null) {
        globalState.manualMast = THREE.MathUtils.lerp(
          globalState.manualMast,
          0,
          delta * 5.0,
        );
        if (Math.abs(globalState.manualMast) < 0.05)
          globalState.manualMast = null;
      }
      const targetMast =
        (globalState.manualMast !== null
          ? globalState.manualMast
          : globalState.inputMast) *
        (Math.PI / 4);
      mastLeverRef.current.rotation.x +=
        (targetMast - mastLeverRef.current.rotation.x) * 10 * delta;

      if (mastSphereMaterial.current) {
        mastSphereMaterial.current.emissiveIntensity =
          Math.abs(globalState.inputMast) * 0.8;
      }
    }
  });

  const handleDriveDown = (e: any) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    setIsDriveGrabbing(true);
    if (driveLeverRef.current) {
      const pt = driveLeverRef.current.parent!.worldToLocal(e.point.clone());
      driveStartRef.current = { z: pt.z, val: globalState.inputDrive };
    }
    triggerHaptic(0.5, 30);
  };
  const handleDriveUp = (e: any) => {
    e.stopPropagation();
    (e.target as Element).releasePointerCapture(e.pointerId);
    setIsDriveGrabbing(false);
    triggerHaptic(0.2, 15);
  };
  const handleDriveMove = (e: any) => {
    if (!isDriveGrabbing || !driveLeverRef.current || !driveStartRef.current)
      return;
    e.stopPropagation();
    const pt = driveLeverRef.current.parent!.worldToLocal(e.point.clone());
    const deltaZ = pt.z - driveStartRef.current.z;
    let nv = driveStartRef.current.val + deltaZ * 8.0; // push forward = negative Z
    nv = Math.max(-1, Math.min(1, nv));
    globalState.manualDrive = nv;

    // Simulate mechanical resistance via continuous haptics
    if (Math.abs(nv) > 0.1) {
      triggerHaptic(Math.abs(nv) * 0.4, 10);
    }
  };

  const handleMastDown = (e: any) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    setIsMastGrabbing(true);
    if (mastLeverRef.current) {
      const pt = mastLeverRef.current.parent!.worldToLocal(e.point.clone());
      mastStartRef.current = { z: pt.z, val: globalState.inputMast };
    }
    triggerHaptic(0.5, 30);
  };
  const handleMastUp = (e: any) => {
    e.stopPropagation();
    (e.target as Element).releasePointerCapture(e.pointerId);
    setIsMastGrabbing(false);
    triggerHaptic(0.2, 15);
  };
  const handleMastMove = (e: any) => {
    if (!isMastGrabbing || !mastLeverRef.current || !mastStartRef.current)
      return;
    e.stopPropagation();
    const pt = mastLeverRef.current.parent!.worldToLocal(e.point.clone());
    const deltaZ = pt.z - mastStartRef.current.z;
    let nv = mastStartRef.current.val + deltaZ * 8.0;
    nv = Math.max(-1, Math.min(1, nv));
    globalState.manualMast = nv;

    // Simulate hydraulic resistance via continuous haptics
    if (Math.abs(nv) > 0.1) {
      triggerHaptic(Math.abs(nv) * 0.6, 10);
    }
  };

  return (
    <group position={position} rotation={rotation}>
      {/* Console Base Extension */}
      <mesh position={[0.075, -0.05, 0]} rotation={[0, 0, 0]}>
        <boxGeometry args={[0.3, 0.15, 0.35]} />
        <meshPhysicalMaterial color="#0f0f0f" roughness={0.8} />
      </mesh>

      {/* Top Plate */}
      <mesh position={[0.075, 0.03, 0]} rotation={[Math.PI / 16, 0, 0]}>
        <boxGeometry args={[0.25, 0.02, 0.3]} />
        <meshPhysicalMaterial color="#111" metalness={0.7} roughness={0.4} />
      </mesh>

      {/* LED Strip */}
      <mesh position={[0.075, 0.02, -0.16]} rotation={[Math.PI / 16, 0, 0]}>
        <boxGeometry args={[0.2, 0.01, 0.02]} />
        <meshPhysicalMaterial
          color="#10b981"
          emissive="#10b981"
          emissiveIntensity={1}
        />
      </mesh>

      {/* Drive Lever */}
      <group
        position={[0, 0.04, 0]}
        ref={driveLeverRef}
        onPointerDown={handleDriveDown}
        onPointerUp={handleDriveUp}
        onPointerOut={handleDriveUp}
        onPointerMove={handleDriveMove}
      >
        <mesh position={[0, 0.01, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.02]} />
          <meshPhysicalMaterial color="#222" />
        </mesh>
        <mesh position={[0, 0.08, 0]}>
          <cylinderGeometry args={[0.008, 0.012, 0.14]} />
          <meshPhysicalMaterial
            color="#444"
            metalness={0.8}
            clearcoat={1.0}
            clearcoatRoughness={0.2}
          />
        </mesh>
        <mesh position={[0, 0.16, 0.01]} rotation={[-Math.PI / 12, 0, 0]}>
          <capsuleGeometry args={[0.025, 0.08, 4, 16]} />
          <meshPhysicalMaterial
            ref={driveSphereMaterial}
            color="#1a1a1a"
            emissive="#10b981"
            emissiveIntensity={0}
            roughness={0.8}
          />
        </mesh>
      </group>
      {/* Drive Label */}
      <Text
        position={[0, 0.04, -0.06]}
        rotation={[-Math.PI / 2 + Math.PI / 16, 0, 0]}
        fontSize={0.015}
        color="#34d399"
      >
        DRV_SYS
      </Text>

      {/* Mast Lever */}
      <group
        position={[0.15, 0.04, 0]}
        ref={mastLeverRef}
        onPointerDown={handleMastDown}
        onPointerUp={handleMastUp}
        onPointerOut={handleMastUp}
        onPointerMove={handleMastMove}
      >
        <mesh position={[0, 0.01, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.02]} />
          <meshPhysicalMaterial color="#222" />
        </mesh>
        <mesh position={[0, 0.08, 0]}>
          <cylinderGeometry args={[0.008, 0.012, 0.14]} />
          <meshPhysicalMaterial
            color="#444"
            metalness={0.8}
            clearcoat={1.0}
            clearcoatRoughness={0.2}
          />
        </mesh>
        <mesh position={[0, 0.16, 0.01]} rotation={[-Math.PI / 12, 0, 0]}>
          <capsuleGeometry args={[0.025, 0.08, 4, 16]} />
          <meshPhysicalMaterial
            ref={mastSphereMaterial}
            color="#1a1a1a"
            emissive="#10b981"
            emissiveIntensity={0}
            roughness={0.8}
          />
        </mesh>
      </group>
      {/* Mast Label */}
      <Text
        position={[0.15, 0.04, -0.06]}
        rotation={[-Math.PI / 2 + Math.PI / 16, 0, 0]}
        fontSize={0.015}
        color="#34d399"
      >
        MST_CTRL
      </Text>
    </group>
  );
}

function Seat(props: any) {
  return (
    <group {...props}>
      {/* Base/Pedestal */}
      <mesh position={[0, -0.15, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 0.2, 16]} />
        <meshPhysicalMaterial color="#111" />
      </mesh>

      {/* Lower suspension mechanics */}
      <group position={[0, -0.05, 0]}>
        <mesh>
          <boxGeometry args={[0.3, 0.1, 0.3]} />
          <meshPhysicalMaterial color="#1a1a1a" roughness={0.7} />
        </mesh>
        {/* Accordion rubber boot for suspension */}
        {[...Array(4)].map((_, i) => (
          <mesh key={`susp-${i}`} position={[0, 0.02 + i * 0.015, 0]}>
            <boxGeometry args={[0.26, 0.008, 0.26]} />
            <meshPhysicalMaterial color="#0f0f0f" roughness={0.9} />
          </mesh>
        ))}
      </group>

      {/* Seat Bottom Cushion */}
      <mesh position={[0, 0.06, 0]}>
        <boxGeometry args={[0.45, 0.12, 0.45]} />
        <meshPhysicalMaterial color="#1c2536" roughness={0.95} />
      </mesh>
      {/* Tufting/Stitching details for Bottom */}
      <group position={[0, 0.121, 0.05]}>
        {[-0.1, 0, 0.1].map((x, i) => (
          <mesh key={`stitch-b-${i}`} position={[x, 0, 0]}>
            <boxGeometry args={[0.01, 0.002, 0.25]} />
            <meshPhysicalMaterial color="#0f172a" />
          </mesh>
        ))}
      </group>

      {/* Seat Side Bolsters (Bottom) */}
      <mesh position={[-0.23, 0.1, 0]}>
        <boxGeometry args={[0.12, 0.12, 0.45]} />
        <meshPhysicalMaterial color="#1c2536" roughness={0.9} />
      </mesh>
      <mesh position={[0.23, 0.1, 0]}>
        <boxGeometry args={[0.12, 0.12, 0.45]} />
        <meshPhysicalMaterial color="#1c2536" roughness={0.9} />
      </mesh>

      {/* Seat Back */}
      <mesh position={[0, 0.3, -0.18]} rotation={[0.1, 0, 0]}>
        <boxGeometry args={[0.45, 0.4, 0.12]} />
        <meshPhysicalMaterial color="#1c2536" roughness={0.95} />
      </mesh>
      {/* Tufting/Stitching details for Back */}
      <group position={[0, 0.3, -0.119]} rotation={[0.1, 0, 0]}>
        {[-0.1, 0, 0.1].map((x, i) => (
          <mesh key={`stitch-bk-${i}`} position={[x, 0, 0]}>
            <boxGeometry args={[0.01, 0.3, 0.002]} />
            <meshPhysicalMaterial color="#0f172a" />
          </mesh>
        ))}
      </group>

      {/* Seat Side Bolsters (Back) */}
      <mesh position={[-0.23, 0.35, -0.15]} rotation={[0.1, 0.1, 0]}>
        <boxGeometry args={[0.12, 0.42, 0.14]} />
        <meshPhysicalMaterial color="#1c2536" roughness={0.9} />
      </mesh>
      <mesh position={[0.23, 0.35, -0.15]} rotation={[0.1, -0.1, 0]}>
        <boxGeometry args={[0.12, 0.42, 0.14]} />
        <meshPhysicalMaterial color="#1c2536" roughness={0.9} />
      </mesh>

      {/* Upper Back / Headrest */}
      <mesh position={[0, 0.58, -0.22]} rotation={[0.1, 0, 0]}>
        <boxGeometry args={[0.25, 0.15, 0.1]} />
        <meshPhysicalMaterial color="#1c2536" roughness={0.95} />
      </mesh>
      {/* Headrest Supports */}
      <mesh position={[-0.08, 0.52, -0.21]} rotation={[0.1, 0, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 0.08]} />
        <meshPhysicalMaterial
          color="#888"
          metalness={0.8}
          clearcoat={1.0}
          clearcoatRoughness={0.2}
        />
      </mesh>
      <mesh position={[0.08, 0.52, -0.21]} rotation={[0.1, 0, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 0.08]} />
        <meshPhysicalMaterial
          color="#888"
          metalness={0.8}
          clearcoat={1.0}
          clearcoatRoughness={0.2}
        />
      </mesh>

      {/* Armrests */}
      <mesh position={[-0.28, 0.25, -0.05]}>
        <boxGeometry args={[0.08, 0.04, 0.3]} />
        <meshPhysicalMaterial color="#111827" />
      </mesh>
      {/* Right Armrest Base (Extended for controls) */}
      <mesh position={[0.28, 0.25, -0.05]}>
        <boxGeometry args={[0.12, 0.04, 0.35]} />
        <meshPhysicalMaterial color="#111827" />
      </mesh>

      {/* Armrest Supports */}
      <mesh position={[-0.26, 0.15, -0.15]}>
        <boxGeometry args={[0.02, 0.2, 0.04]} />
        <meshPhysicalMaterial color="#111" />
      </mesh>
      <mesh position={[0.26, 0.15, -0.15]}>
        <boxGeometry args={[0.02, 0.2, 0.04]} />
        <meshPhysicalMaterial color="#111" />
      </mesh>

      {/* Control Console on Right Armrest */}
      <group position={[0.28, 0.28, 0.05]}>
        {/* Console Base */}
        <mesh position={[0, -0.005, 0]}>
          <boxGeometry args={[0.08, 0.015, 0.12]} />
          <meshPhysicalMaterial color="#222" roughness={0.8} />
        </mesh>

        {/* Joystick Rubber Boot */}
        <group position={[0.01, 0.01, 0.02]}>
          {[...Array(3)].map((_, i) => (
            <mesh key={`boot-${i}`} position={[0, i * 0.008, 0]}>
              <torusGeometry args={[0.015 - i * 0.002, 0.004, 8, 16]} />
              <meshPhysicalMaterial color="#111" />
            </mesh>
          ))}
          {/* Joystick Shaft */}
          <mesh position={[0, 0.04, 0]} rotation={[0.1, 0, 0]}>
            <cylinderGeometry args={[0.006, 0.008, 0.06]} />
            <meshPhysicalMaterial
              color="#555"
              metalness={0.8}
              clearcoat={1.0}
              clearcoatRoughness={0.2}
            />
          </mesh>
          {/* Ergonomic Joystick Grip */}
          <group position={[0, 0.08, -0.005]} rotation={[0.2, 0, 0]}>
            <mesh position={[0, 0, 0]}>
              <cylinderGeometry args={[0.018, 0.012, 0.05, 16]} />
              <meshPhysicalMaterial color="#1a1a1a" roughness={0.6} />
            </mesh>
            <mesh
              position={[-0.015, 0.01, 0.01]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <cylinderGeometry args={[0.006, 0.006, 0.01]} />
              <meshPhysicalMaterial color="#1e293b" />
            </mesh>
          </group>
        </group>

        {/* Small Armrest Buttons */}
        {[-0.02, 0.02].map((z, i) => (
          <mesh key={`btn-${i}`} position={[-0.02, 0.005, z]}>
            <boxGeometry args={[0.015, 0.01, 0.015]} />
            <meshPhysicalMaterial color={i === 0 ? "#1e293b" : "#334155"} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function TemporalGhost() {
  const ghostRef = useRef<THREE.Group>(null);

  useFrame(() => {
    if (!ghostRef.current) return;

    // Ghost prediction: 2.5 seconds into the future
    const predictTime = 2.5;

    // speed is in m/s, forward is negative Z in local space usually, but the vehicle moves...
    // Let's use globalState.inputDrive and inputSteer to estimate future local position
    // Since inputDrive = 1 means forward at max speed (~5 m/s)
    const maxSpeed = 5;
    const forwardVel = globalState.inputDrive * maxSpeed;

    // Steer angle
    const maxSteer = Math.PI / 4;
    const steerVel = globalState.inputSteer * maxSteer;

    // Approximate arc length calculation for future local position
    // If going straight:
    const zOffset = forwardVel * predictTime;
    const xOffset = Math.sin(-steerVel) * zOffset;

    // Smoothly move the ghost towards the predicted offset
    ghostRef.current.position.lerp(new THREE.Vector3(xOffset, 0, zOffset), 0.1);

    // Ghost should rotate slightly based on steer
    const targetRotation = new THREE.Euler(
      0,
      steerVel * globalState.inputDrive * 0.5,
      0,
    );
    const currentQuat = new THREE.Quaternion().copy(
      ghostRef.current.quaternion,
    );
    const targetQuat = new THREE.Quaternion().setFromEuler(targetRotation);
    currentQuat.slerp(targetQuat, 0.1);
    ghostRef.current.quaternion.copy(currentQuat);

    // Fade out ghost if not moving
    const speedMagnitude = Math.abs(globalState.inputDrive);
    ghostRef.current.visible = speedMagnitude > 0.05;
  });

  return (
    <group ref={ghostRef}>
      <mesh position={[0, -0.05, 0]}>
        <boxGeometry args={[1.5, 1.0, 3]} />
        <meshBasicMaterial
          color="#10b981"
          wireframe
          transparent
          opacity={0.3}
          depthTest={false}
        />
      </mesh>
      <mesh position={[0, 0.75, -1.25]}>
        <boxGeometry args={[1.5, 0.6, 0.5]} />
        <meshBasicMaterial
          color="#10b981"
          wireframe
          transparent
          opacity={0.3}
          depthTest={false}
        />
      </mesh>
      <mesh position={[0, 2.4, -0.2]}>
        <boxGeometry args={[1.4, 0.1, 1.6]} />
        <meshBasicMaterial
          color="#10b981"
          wireframe
          transparent
          opacity={0.3}
          depthTest={false}
        />
      </mesh>
    </group>
  );
}

function ForkliftHUD({
  position = [0, 0.95, 0.3],
  rotation = [0, Math.PI, 0],
}: {
  position?: any;
  rotation?: any;
}) {
  const speedRef = useRef<any>(null);
  const mastRef = useRef<any>(null);
  const gearRef = useRef<any>(null);
  const steerRef = useRef<any>(null);
  const batteryRef = useRef<any>(null);
  const batteryBarRef = useRef<any>(null);
  const speedBarRef = useRef<any>(null);
  const mastBarRef = useRef<any>(null);
  const stabilityRef = useRef<any>(null);
  const stabilityBarRef = useRef<any>(null);
  const inventoryRef = useRef<any>(null);
  const pingRef = useRef<any>(null);
  const proximityWarningRef = useRef<any>(null);
  const steerPointerRef = useRef<any>(null);

  const batteryLevel = useRef(100);

  useFrame((state, delta) => {
    // Battery Drain Simulation
    const drainRate = Math.abs(globalState.inputDrive) > 0.1 ? 0.05 : 0.01;
    batteryLevel.current -= drainRate * delta;
    if (batteryLevel.current <= 0) batteryLevel.current = 100;

    if (pingRef.current && Math.random() < 0.05) {
      // Simulate ping varying between 100ms to 400ms
      const currentPing = 100 + Math.random() * 300;
      pingRef.current.text = `UPLINK: ${currentPing.toFixed(0)}ms`;
      pingRef.current.color =
        currentPing > 300
          ? "#ef4444"
          : currentPing > 200
            ? "#f59e0b"
            : "#10b981";
    }

    if (speedRef.current) {
      speedRef.current.text = `${globalState.forkliftSpeed.toFixed(1)}`;
    }
    if (mastRef.current) {
      mastRef.current.text = `${globalState.forkliftMastHeight.toFixed(2)}m`;
    }
    if (steerRef.current) {
      const angle = (globalState.inputSteer * 60).toFixed(0);
      steerRef.current.text = `${angle}°`;
      // Recolor steering if extreme
      steerRef.current.color =
        Math.abs(globalState.inputSteer) > 0.8 ? "#f59e0b" : "#34d399";
    }
    if (batteryRef.current) {
      batteryRef.current.text = `${batteryLevel.current.toFixed(0)}%`;
      batteryRef.current.color =
        batteryLevel.current > 20 ? "#34d399" : "#ef4444";
    }
    if (batteryBarRef.current) {
      // Scale battery bar based on level
      const scaleX = Math.max(0.001, batteryLevel.current / 100);
      batteryBarRef.current.scale.x = scaleX;
      batteryBarRef.current.material.color.set(
        batteryLevel.current > 20 ? "#10b981" : "#ef4444",
      );
    }
    if (speedBarRef.current) {
      const speedFactor = Math.max(
        0.001,
        Math.min(1, globalState.forkliftSpeed / 5.5),
      ); // max driveSpeed is ~5.5
      speedBarRef.current.scale.x = speedFactor;
      speedBarRef.current.material.color.set(
        speedFactor > 0.8 ? "#f59e0b" : "#34d399",
      );
    }
    if (mastBarRef.current) {
      const mastFactor = Math.max(
        0.001,
        Math.min(1, globalState.forkliftMastHeight / 3.2),
      );
      mastBarRef.current.scale.y = mastFactor;
      mastBarRef.current.position.y = -0.065 + (mastFactor * 0.13) / 2;
    }
    if (stabilityRef.current) {
      stabilityRef.current.text = `${(globalState.forkliftStability * 100).toFixed(0)}%`;
      stabilityRef.current.color =
        globalState.forkliftStability < 0.3
          ? "#ef4444"
          : globalState.forkliftStability < 0.6
            ? "#f59e0b"
            : "#10b981";
    }
    if (stabilityBarRef.current) {
      const margin = Math.max(0.001, globalState.forkliftStability);
      stabilityBarRef.current.scale.x = margin;
      stabilityBarRef.current.material.color.set(
        margin < 0.3 ? "#ef4444" : margin < 0.6 ? "#f59e0b" : "#10b981",
      );
    }
    if (steerPointerRef.current) {
      // Rotate kinetic indicator disk
      steerPointerRef.current.rotation.z =
        -globalState.inputSteer * (Math.PI / 4);
    }
    if (gearRef.current) {
      if (Math.abs(globalState.inputDrive) < 0.1) {
        gearRef.current.text = "NEUTRAL";
        gearRef.current.color = "#10b981";
      } else if (globalState.inputDrive > 0) {
        gearRef.current.text = "FORWARD";
        gearRef.current.color = "#34d399";
      } else {
        gearRef.current.text = "REVERSE";
        gearRef.current.color = "#f59e0b";
      }
    }
    if (inventoryRef.current) {
      const hasCargo = globalState.inventory.length > 0;
      inventoryRef.current.text = hasCargo
        ? `[ ${globalState.inventory[0]} ]`
        : "NO PAYLOAD DETECTED";
      inventoryRef.current.color = hasCargo ? "#f59e0b" : "#34d399";
    }

    // Proximity Risk Collision Tracking
    let closestDist = Infinity;
    let closestObject = "";

    // Calculate nearest robot
    globalState.robotPositions.forEach((pos, idx) => {
      if (!pos) return;
      const dx = pos.x - globalState.forkliftPosition.x;
      const dz = pos.z - globalState.forkliftPosition.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < closestDist) {
        closestDist = d;
        closestObject = `ROB-0${idx + 1}`;
      }
    });

    // Calculate nearest shelf grid station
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
    shelves.forEach(([sx, sz], idx) => {
      const dx = sx - globalState.forkliftPosition.x;
      const dz = sz - globalState.forkliftPosition.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < closestDist) {
        closestDist = d;
        closestObject = `SHELF-S${idx + 1}`;
      }
    });

    if (closestDist < 4.5) {
      if (proximityWarningRef.current) {
        proximityWarningRef.current.text = `PROX WARNING: ${closestObject} AT ${closestDist.toFixed(1)}m`;
        proximityWarningRef.current.color =
          closestDist < 2.5 ? "#ef4444" : "#f59e0b";
        // Flashing frequency depends on danger distance
        const rate = closestDist < 2.5 ? 0.2 : 0.4;
        proximityWarningRef.current.visible =
          state.clock.elapsedTime % rate < rate / 1.5;
      }
    } else {
      if (proximityWarningRef.current) {
        proximityWarningRef.current.text = "PROXIMITY SECURE // ACTIVE SCAN";
        proximityWarningRef.current.color = "#059669";
        proximityWarningRef.current.visible = true;
      }
    }
  });

  // Shelves for radar plotting
  const shelvesStatic = [
    [-8, -5],
    [-8, 3],
    [-2, -5],
    [-2, 3],
    [4, -5],
    [4, 3],
    [10, -5],
    [10, 3],
  ];

  return (
    <group position={position} rotation={rotation}>
      {/* HUD Projector Base on Dashboard */}
      <mesh position={[0, -0.05, 0]}>
        <boxGeometry args={[0.42, 0.08, 0.1]} />
        <meshPhysicalMaterial color="#0f0f0f" roughness={0.9} metalness={0.5} />
      </mesh>

      {/* Side Projectors with neon emitter heads */}
      <mesh position={[-0.19, 0, 0]} rotation={[Math.PI / 4, 0, Math.PI / 4]}>
        <cylinderGeometry args={[0.012, 0.015, 0.05, 8]} />
        <meshPhysicalMaterial
          color="#047857"
          emissive="#10b981"
          emissiveIntensity={1.5}
        />
      </mesh>
      <mesh position={[0.19, 0, 0]} rotation={[Math.PI / 4, 0, -Math.PI / 4]}>
        <cylinderGeometry args={[0.012, 0.015, 0.05, 8]} />
        <meshPhysicalMaterial
          color="#047857"
          emissive="#10b981"
          emissiveIntensity={1.5}
        />
      </mesh>

      {/* AR Windshield Holographic Display (Projected at 1.5m focal distance) */}
      <group
        position={[0, 0.6, -0.15]}
        rotation={[-Math.PI / 16, 0, 0]}
        scale={[1.3, 1.3, 1.3]}
      >
        {/* CENTER PANEL (COMMAND SCANNER) */}
        <group position={[0, 0, 0]}>
          <mesh>
            <planeGeometry args={[0.42, 0.26]} />
            <meshPhysicalMaterial
              color="#021c15"
              emissive="#021510"
              emissiveIntensity={0.6}
              transparent
              opacity={0.3}
              roughness={0.05}
              metalness={0.9}
              clearcoat={1.0}
              side={THREE.DoubleSide}
              depthWrite={false}
              depthTest={false}
            />
          </mesh>
          <mesh position={[0, 0.13, 0.001]} renderOrder={999}>
            <planeGeometry args={[0.42, 0.003]} />
            <meshBasicMaterial
              color="#10b981"
              transparent
              opacity={0.6}
              depthWrite={false}
              depthTest={false}
            />
          </mesh>
          <mesh position={[0, -0.13, 0.001]} renderOrder={999}>
            <planeGeometry args={[0.42, 0.003]} />
            <meshBasicMaterial
              color="#10b981"
              transparent
              opacity={0.6}
              depthWrite={false}
              depthTest={false}
            />
          </mesh>

          <Text
            position={[0, 0.11, 0.002]}
            fontSize={0.012}
            color="#10b981"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.15}
            material-depthWrite={false}
            material-depthTest={false}
            renderOrder={999}
          >
            ■ WINDSHIELD AR LINK ■
          </Text>

          {/* Central LiDAR Scanner Sweep Radar */}
          <group position={[0, 0.015, 0.001]}>
            {/* Concentric rings */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.045, 0.046, 32]} />
              <meshBasicMaterial color="#059669" transparent opacity={0.2} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.025, 0.026, 32]} />
              <meshBasicMaterial color="#059669" transparent opacity={0.1} />
            </mesh>

            {/* Dynamic radar sweeping slice pointer */}
            <group
              rotation={[
                0,
                0,
                THREE.MathUtils.degToRad(-globalState.radarSweepAngle),
              ]}
            >
              <mesh position={[0, 0.0225, 0.001]}>
                <planeGeometry args={[0.0015, 0.045]} />
                <meshBasicMaterial color="#10b981" transparent opacity={0.5} />
              </mesh>
            </group>

            {/* Axis ticks */}
            <mesh position={[-0.045, 0, 0.001]}>
              <planeGeometry args={[0.008, 0.0015]} />
              <meshBasicMaterial color="#059669" transparent opacity={0.5} />
            </mesh>
            <mesh position={[0.045, 0, 0.001]}>
              <planeGeometry args={[0.008, 0.0015]} />
              <meshBasicMaterial color="#059669" transparent opacity={0.5} />
            </mesh>
            <mesh position={[0, 0.045, 0.001]}>
              <planeGeometry args={[0.0015, 0.008]} />
              <meshBasicMaterial color="#059669" transparent opacity={0.5} />
            </mesh>
            <mesh position={[0, -0.045, 0.001]}>
              <planeGeometry args={[0.0015, 0.008]} />
              <meshBasicMaterial color="#059669" transparent opacity={0.5} />
            </mesh>
            <mesh>
              <circleGeometry args={[0.0015, 8]} />
              <meshBasicMaterial color="#34d399" />
            </mesh>

            {/* Plotting Robots inside Local Radar Space */}
            {globalState.robotPositions.map((pos, idx) => {
              if (!pos) return null;
              const dx = pos.x - globalState.forkliftPosition.x;
              const dz = pos.z - globalState.forkliftPosition.z;
              const dist = Math.sqrt(dx * dx + dz * dz);

              const range = 25; // max radar scale (25 meters)
              if (dist > range) return null;

              // Inverse yaw heading of forklift to project global onto local HUD screen
              const angleRef = -globalState.forkliftHeading;
              const cos = Math.cos(angleRef);
              const sin = Math.sin(angleRef);
              const rx = dx * cos - dz * sin;
              const rz = dx * sin + dz * cos;

              // Scale factor: 0.045 rad units maps to 25m range
              const radarScale = 0.045 / range;
              const px = rx * radarScale;
              const py = -rz * radarScale; // map forward is Z- to Y+

              return (
                <group key={`radar-bot-${idx}`} position={[px, py, 0.003]}>
                  <mesh>
                    <circleGeometry args={[0.002, 6]} />
                    <meshBasicMaterial color="#22d3ee" />
                  </mesh>
                  {dist < 10 && (
                    <Text
                      position={[0, -0.005, 0]}
                      fontSize={0.004}
                      color="#22d3ee"
                      anchorX="center"
                      anchorY="middle"
                    >
                      {`U0${idx + 1}`}
                    </Text>
                  )}
                </group>
              );
            })}

            {/* Plotting Shelf grids onto local HUD screen */}
            {shelvesStatic.map(([sx, sz], idx) => {
              const dx = sx - globalState.forkliftPosition.x;
              const dz = sz - globalState.forkliftPosition.z;
              const dist = Math.sqrt(dx * dx + dz * dz);

              const range = 25;
              if (dist > range) return null;

              const angleRef = -globalState.forkliftHeading;
              const cos = Math.cos(angleRef);
              const sin = Math.sin(angleRef);
              const rx = dx * cos - dz * sin;
              const rz = dx * sin + dz * cos;

              const radarScale = 0.045 / range;
              const px = rx * radarScale;
              const py = -rz * radarScale;

              return (
                <mesh key={`radar-shelf-${idx}`} position={[px, py, 0.002]}>
                  <circleGeometry args={[0.001, 4]} />
                  <meshBasicMaterial
                    color="#f59e0b"
                    transparent
                    opacity={0.6}
                  />
                </mesh>
              );
            })}
          </group>

          <Text
            ref={inventoryRef}
            position={[0, -0.045, 0.002]}
            fontSize={0.016}
            color="#34d399"
            anchorX="center"
            anchorY="middle"
          >
            NO PAYLOAD DETECTED
          </Text>
          <Text
            ref={proximityWarningRef}
            position={[0, -0.065, 0.002]}
            fontSize={0.009}
            color="#059669"
            anchorX="center"
            anchorY="middle"
          >
            PROXIMITY SECURE // ACTIVE SCAN
          </Text>

          <mesh position={[0, -0.088, 0.002]}>
            <planeGeometry args={[0.3, 0.001]} />
            <meshBasicMaterial color="#10b981" transparent opacity={0.3} />
          </mesh>

          <Text
            ref={pingRef}
            position={[0, -0.105, 0.002]}
            fontSize={0.011}
            color="#10b981"
            anchorX="center"
            anchorY="middle"
          >
            UPLINK: --ms
          </Text>
        </group>

        {/* LEFT PANEL - DRIVE SYSTEMS */}
        <group position={[-0.24, 0, 0.08]} rotation={[0, Math.PI / 6, 0]}>
          <mesh>
            <planeGeometry args={[0.2, 0.23]} />
            <meshPhysicalMaterial
              color="#021c15"
              emissive="#02120e"
              emissiveIntensity={0.5}
              transparent
              opacity={0.6}
              roughness={0.05}
              metalness={0.9}
              clearcoat={1.0}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[0, 0.115, 0.001]}>
            <planeGeometry args={[0.2, 0.003]} />
            <meshBasicMaterial color="#10b981" transparent opacity={0.6} />
          </mesh>
          <mesh position={[0, -0.115, 0.001]}>
            <planeGeometry args={[0.2, 0.003]} />
            <meshBasicMaterial color="#10b981" transparent opacity={0.6} />
          </mesh>

          <Text
            position={[-0.08, 0.09, 0.002]}
            fontSize={0.011}
            color="#10b981"
            anchorX="left"
            anchorY="middle"
          >
            DRIVE SYSTEMS
          </Text>

          <Text
            position={[-0.08, 0.05, 0.002]}
            fontSize={0.008}
            color="#059669"
            anchorX="left"
            anchorY="middle"
          >
            VELOCITY [m/s]
          </Text>
          <Text
            ref={speedRef}
            position={[0, 0.015, 0.002]}
            fontSize={0.065}
            color="#ffffff"
            anchorX="center"
            anchorY="middle"
          >
            0.0
          </Text>

          {/* Kinetic Speedometer Progress Arc/Bar */}
          <group position={[0, -0.025, 0.002]}>
            <mesh>
              <planeGeometry args={[0.16, 0.004]} />
              <meshBasicMaterial color="#062f22" />
            </mesh>
            <mesh
              ref={speedBarRef}
              position={[-0.08, 0, 0.001]}
              scale={[1, 1, 1]}
            >
              <planeGeometry args={[0.16, 0.004]} />
              <meshBasicMaterial color="#10b981" />
            </mesh>
          </group>

          <Text
            position={[-0.08, -0.055, 0.002]}
            fontSize={0.009}
            color="#059669"
            anchorX="left"
            anchorY="middle"
          >
            TRANSMISSION (D/R)
          </Text>
          <Text
            ref={gearRef}
            position={[-0.08, -0.082, 0.002]}
            fontSize={0.018}
            color="#34d399"
            anchorX="left"
            anchorY="middle"
          >
            NEUTRAL
          </Text>
        </group>

        {/* RIGHT PANEL - ACTUATOR & POWER */}
        <group position={[0.24, 0, 0.08]} rotation={[0, -Math.PI / 6, 0]}>
          <mesh>
            <planeGeometry args={[0.2, 0.23]} />
            <meshPhysicalMaterial
              color="#021c15"
              emissive="#02120e"
              emissiveIntensity={0.5}
              transparent
              opacity={0.6}
              roughness={0.05}
              metalness={0.9}
              clearcoat={1.0}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[0, 0.115, 0.001]}>
            <planeGeometry args={[0.2, 0.003]} />
            <meshBasicMaterial color="#10b981" transparent opacity={0.6} />
          </mesh>
          <mesh position={[0, -0.115, 0.001]}>
            <planeGeometry args={[0.2, 0.003]} />
            <meshBasicMaterial color="#10b981" transparent opacity={0.6} />
          </mesh>

          <Text
            position={[-0.08, 0.09, 0.002]}
            fontSize={0.011}
            color="#10b981"
            anchorX="left"
            anchorY="middle"
          >
            ACTUATOR TELEMETRY
          </Text>

          {/* Steer visual overlay */}
          <group position={[-0.04, 0.035, 0.002]}>
            <Text
              position={[0, 0.045, 0]}
              fontSize={0.007}
              color="#059669"
              anchorX="center"
              anchorY="middle"
            >
              STEER VALUE
            </Text>
            <Text
              ref={steerRef}
              position={[0, 0.025, 0]}
              fontSize={0.013}
              color="#34d399"
              anchorX="center"
              anchorY="middle"
            >
              0°
            </Text>
            {/* Small rotating mechanical wheel indicator */}
            <group ref={steerPointerRef}>
              {/* Outliner ring */}
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.014, 0.015, 16]} />
                <meshBasicMaterial color="#059669" transparent opacity={0.6} />
              </mesh>
              {/* pointer needle */}
              <mesh position={[0, 0.008, 0]}>
                <planeGeometry args={[0.002, 0.01]} />
                <meshBasicMaterial color="#34d399" />
              </mesh>
            </group>
          </group>

          {/* Mast Height layout with kinetic vertical bar */}
          <group position={[0.05, 0.02, 0.002]}>
            <Text
              position={[-0.01, 0.055, 0]}
              fontSize={0.007}
              color="#059669"
              anchorX="right"
              anchorY="middle"
            >
              HEIGHT
            </Text>
            <Text
              ref={mastRef}
              position={[-0.01, 0.04, 0]}
              fontSize={0.014}
              color="#ffffff"
              anchorX="right"
              anchorY="middle"
            >
              0.00m
            </Text>

            {/* Vertical bar */}
            <group position={[0.015, 0.03, 0]}>
              <mesh>
                <planeGeometry args={[0.006, 0.13]} />
                <meshBasicMaterial color="#062f22" />
              </mesh>
              <mesh
                ref={mastBarRef}
                position={[0, -0.065, 0.001]}
                scale={[1, 0.001, 1]}
              >
                <planeGeometry args={[0.006, 0.13]} />
                <meshBasicMaterial color="#e5e7eb" />
              </mesh>
            </group>
          </group>

          <Text
            position={[-0.08, -0.055, 0.002]}
            fontSize={0.008}
            color="#059669"
            anchorX="left"
            anchorY="middle"
          >
            BATTERY INVENTORY
          </Text>
          <Text
            ref={batteryRef}
            position={[0.08, -0.055, 0.002]}
            fontSize={0.012}
            color="#34d399"
            anchorX="right"
            anchorY="middle"
          >
            100%
          </Text>

          {/* Battery Progress Bar */}
          <group position={[0, -0.085, 0.002]}>
            <mesh position={[0, 0, 0]}>
              <planeGeometry args={[0.16, 0.006]} />
              <meshBasicMaterial color="#062f22" />
            </mesh>
            <mesh
              ref={batteryBarRef}
              position={[-0.08, 0, 0.001]}
              scale={[1, 1, 1]}
            >
              {/* Translate geometry so origin is at left edge for proper scaling */}
              <planeGeometry args={[0.16, 0.006]} />
              <meshBasicMaterial color="#10b981" />
            </mesh>
          </group>

          {/* Stability Triangle Margin Line */}
          <Text
            position={[-0.08, -0.105, 0.002]}
            fontSize={0.008}
            color="#059669"
            anchorX="left"
            anchorY="middle"
          >
            STABLE MARGIN
          </Text>
          <Text
            ref={stabilityRef}
            position={[0.08, -0.105, 0.002]}
            fontSize={0.012}
            color="#10b981"
            anchorX="right"
            anchorY="middle"
          >
            100%
          </Text>
          <group position={[0, -0.12, 0.002]}>
            <mesh position={[0, 0, 0]}>
              <planeGeometry args={[0.16, 0.006]} />
              <meshBasicMaterial color="#451a03" />
            </mesh>
            <mesh
              ref={stabilityBarRef}
              position={[-0.08, 0, 0.001]}
              scale={[1, 1, 1]}
            >
              <planeGeometry args={[0.16, 0.006]} />
              <meshBasicMaterial color="#10b981" />
            </mesh>
            <mesh position={[-0.08, 0, 0]}>
              <planeGeometry args={[0.001, 0.001]} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

function VirtualMirror({
  position,
  rotation,
  mirrorOffset = [0, 0, -0.1],
  mirrorRot = [0, Math.PI, 0],
}: {
  position: [number, number, number];
  rotation: [number, number, number];
  mirrorOffset?: [number, number, number];
  mirrorRot?: [number, number, number];
}) {
  const fbo = useFBO(512, 256);
  const cameraRef = useRef<THREE.PerspectiveCamera>(null);
  const { gl, scene } = useThree();

  useFrame(() => {
    if (cameraRef.current) {
      const oldTarget = gl.getRenderTarget();
      gl.setRenderTarget(fbo);
      gl.clear();
      gl.render(scene, cameraRef.current);
      gl.setRenderTarget(oldTarget);
    }
  });

  return (
    <group position={position} rotation={rotation}>
      {/* Frame */}
      <mesh position={[0, 0, -0.01]}>
        <boxGeometry args={[0.55, 0.25, 0.02]} />
        <meshPhysicalMaterial color="#111" roughness={0.8} />
      </mesh>

      {/* Glass with FBO Texture */}
      <mesh>
        <planeGeometry args={[0.5, 0.2]} />
        {/* We flip the texture horizontally for a true mirror effect */}
        <meshBasicMaterial
          map={fbo.texture}
          map-repeat={[-1, 1]}
          map-offset={[1, 0]}
        />
      </mesh>

      {/* Embedded Camera facing backwards */}
      <PerspectiveCamera
        ref={cameraRef}
        position={mirrorOffset}
        rotation={mirrorRot}
        fov={60}
        near={0.1}
        far={50}
      />
    </group>
  );
}

export function Forklift({ getInput, lightsOn }: ForkliftProps) {
  useForkliftAudio();
  const rbRef = useRef<RapierRigidBody>(null);
  const forksRbRef = useRef<RapierRigidBody>(null);
  const cameraTargetRef = useRef<Group>(null);
  const exteriorCameraTargetRef = useRef<Group>(null);
  const vrOriginRef = useRef<Group>(null);

  // Wheel references and roll calculation trackers
  const wheelRollAngle = useRef(0);
  const frontLeftWheelRef = useRef<THREE.Group>(null);
  const frontRightWheelRef = useRef<THREE.Group>(null);
  const rearLeftWheelRef = useRef<THREE.Group>(null);
  const rearRightWheelRef = useRef<THREE.Group>(null);

  // Vibe variables matched from Unity script
  const driveSpeed = 5.5; // Authentic heavy forklift speed (around 14 km/h)
  const steerSpeed = 1.4; // Richer, heavier hydraulic steering ratio
  const mastLiftSpeed = 1.8; // Slower lifts feel heavier and move fluid hydraulically
  const maxMastHeight = 3.2; // Corrected height to fit the mast track
  const minMastHeight = 0;

  // Track height visually too, but we will sync it to global state
  const mastCurrentY = useRef(0);

  // Acceleration variables
  const currentSpeed = useRef(0);
  const currentSteer = useRef(0);
  const prevSpeedRef = useRef(0);
  const cargoVelRef = useRef(new THREE.Vector3(0, 0, 0));

  const chassisVisualRef = useRef<THREE.Group>(null);

  // Track previous action state for edge detection
  const prevAction = useRef(0);

  useFrame((state, delta) => {
    if (!rbRef.current || !forksRbRef.current) return;

    const input = getInput();

    globalState.inputDrive = input.drive;
    globalState.inputSteer = input.steer;
    globalState.inputMast = input.mastUp - input.mastDown;

    // Detect action key press down for pickup/drop
    const isActionPressed = input.action === 1 && prevAction.current === 0;
    if (isActionPressed) {
      // Toggle action in global state only when key is strictly pressed down
      globalState.action = 1;
    } else {
      globalState.action = 0;
    }
    prevAction.current = typeof input.action === "number" ? input.action : 0;

    // 1. READ ALL RAPHIER VALUES AT THE START OF THE FRAME
    const transVal = rbRef.current.translation();
    const transX = transVal.x;
    const transY = transVal.y;
    const transZ = transVal.z;

    const rotationVal = rbRef.current.rotation();
    const rotX = rotationVal.x;
    const rotY = rotationVal.y;
    const rotZ = rotationVal.z;
    const rotW = rotationVal.w;

    const linvelVal = rbRef.current.linvel();
    const linVelX = linvelVal.x;
    const linVelY = linvelVal.y;
    const linVelZ = linvelVal.z;

    const angvelVal = rbRef.current.angvel();
    const angVelX = angvelVal.x;
    const angVelY = angvelVal.y;
    const angVelZ = angvelVal.z;

    // Save position to global state
    globalState.forkliftPosition.set(transX, transY, transZ);

    if (cameraTargetRef.current) {
      cameraTargetRef.current.getWorldPosition(globalState.forkliftCameraPos);
      cameraTargetRef.current.getWorldQuaternion(
        globalState.forkliftCameraQuat,
      );
    }

    if (exteriorCameraTargetRef.current) {
      exteriorCameraTargetRef.current.getWorldPosition(
        globalState.forkliftExteriorCameraPos,
      );
      exteriorCameraTargetRef.current.getWorldQuaternion(
        globalState.forkliftExteriorCameraQuat,
      );
    }

    if (vrOriginRef.current) {
      vrOriginRef.current.getWorldPosition(globalState.forkliftVrOriginPos);
      vrOriginRef.current.getWorldQuaternion(globalState.forkliftVrOriginQuat);
    }

    // 2. Perform all local mathematics and quaternion calculations
    const quaternion = new THREE.Quaternion(rotX, rotY, rotZ, rotW);

    const euler = new THREE.Euler().setFromQuaternion(quaternion, "YXZ");
    globalState.forkliftPitch = euler.x;
    globalState.forkliftRoll = euler.z;
    globalState.forkliftHeading = euler.y;

    // Smooth radar sweep animation
    globalState.radarSweepAngle =
      (globalState.radarSweepAngle + 120 * delta) % 360;

    // Real-time weight/load calculations from cargo inventory
    const carryingCargo = globalState.inventory.length > 0;
    const currentCargoId = carryingCargo ? globalState.inventory[0] : null;
    const cargoMass = currentCargoId
      ? CRATE_MASS_MAP[currentCargoId] || 1000
      : 0;
    const loadFactor = cargoMass / 2500; // 0 to 1 scale based on maximum capacity yellow crate (2500kg)

    // Smooth speed (Acceleration/Deceleration)
    const targetSpeed = input.drive * driveSpeed;

    // True Heavy-Inertia Driving Physics
    let accelRate = 5.0; // Stronger electric acceleration (was 0.58)
    if (carryingCargo) {
      // Reduce power to weight ratio under heavy loads (sluggish realistic drag)
      accelRate *= 1.0 - loadFactor * 0.35;
    }

    if (input.drive === 0) {
      // Coasting: vehicle naturally drifts forwards / backwards carrying its multi-ton kinetic energy (very low braking friction)
      accelRate = 1.8;
    } else if (
      Math.sign(input.drive) !== Math.sign(currentSpeed.current) &&
      Math.abs(currentSpeed.current) > 0.15
    ) {
      // Dynamic dynamic hydrostatic braking when applying counter-force (W vs S keys)
      accelRate = 10.0; // faster braking
    }

    currentSpeed.current = THREE.MathUtils.lerp(
      currentSpeed.current,
      targetSpeed,
      accelRate * delta,
    );

    // Smooth steering with speed-sensitive dynamic damping
    const speedRatio = Math.abs(currentSpeed.current) / driveSpeed;
    const maxSteerForCurrentSpeed = steerSpeed * (1.1 - speedRatio * 0.45); // Keep high-speed sweeps wide and prevent rollovers
    const targetSteer = input.steer * maxSteerForCurrentSpeed;

    // Smooth turn-rate reflecting heavy steel hydraulic linkages
    currentSteer.current = THREE.MathUtils.lerp(
      currentSteer.current,
      targetSteer,
      14.0 * delta, // Quicker turn linkage
    );

    // Apply local forward (Z)
    const localForward = new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion);
    const forward = localForward.clone();
    forward.y = 0; // Strictly horizontal
    forward.normalize();
    const velocity = forward.multiplyScalar(currentSpeed.current);

    // Update global state HUD data
    const xzSpeed = Math.sqrt(linVelX * linVelX + linVelZ * linVelZ);
    globalState.forkliftSpeed = xzSpeed;

    // --- CARGO DISPLACEMENT SIMULATION (Requirement 1) ---
    const dt = delta || 0.016;
    const accelForward = (currentSpeed.current - prevSpeedRef.current) / dt;
    prevSpeedRef.current = currentSpeed.current;

    const accelLateral = -currentSteer.current * xzSpeed;

    // Inertial sliding forces on the wooden carried box
    let forceZ = -accelForward * 0.04;
    const forceX = -accelLateral * 0.06;

    // Phase 4: Mast Tilt Gravity Well
    // If tilt is negative (backward), this adds a negative forceZ (pulling backward)
    const tiltGravityWell =
      Math.sin(globalState.forkliftMastTilt) * 9.81 * 0.02;
    forceZ += tiltGravityWell;

    if (globalState.inventory.length > 0) {
      const springK = 4.0;
      const dampingC = 3.5;

      const totalForceX = forceX - globalState.cargoDisplacement.x * springK;
      const totalForceZ = forceZ - globalState.cargoDisplacement.z * springK;

      cargoVelRef.current.x +=
        (totalForceX - cargoVelRef.current.x * dampingC) * dt;
      cargoVelRef.current.z +=
        (totalForceZ - cargoVelRef.current.z * dampingC) * dt;

      globalState.cargoDisplacement.x += cargoVelRef.current.x * dt;
      globalState.cargoDisplacement.z += cargoVelRef.current.z * dt;

      // Slipping Consequences
      if (
        Math.abs(globalState.cargoDisplacement.x) > 0.4 ||
        Math.abs(globalState.cargoDisplacement.z) > 0.6
      ) {
        // Cargo Slip Event! Pop the box out of inventory
        globalState.inventory = [];
        globalState.cargoDisplacement.set(0, 0, 0);
        cargoVelRef.current.set(0, 0, 0);
      } else {
        // Soft bounds on tine limits so it stays roughly aligned on prongs before slipping
        if (Math.abs(globalState.cargoDisplacement.x) > 0.22)
          cargoVelRef.current.x *= 0.5;
        if (Math.abs(globalState.cargoDisplacement.z) > 0.35)
          cargoVelRef.current.z *= 0.5;
      }
      globalState.cargoSlipSpeed = cargoVelRef.current.length();
    } else {
      globalState.cargoDisplacement.lerp(new THREE.Vector3(0, 0, 0), 8 * dt);
      cargoVelRef.current.set(0, 0, 0);
      globalState.cargoSlipSpeed = 0;
    }

    // --- PHYSICAL DYNAMIC STABILITY SYSTEM (Requirement 2) ---
    // 1. Upright restore force: aligns local upright axes with world vertical direction
    const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion);
    const worldUp = new THREE.Vector3(0, 1, 0);
    const tiltDirection = new THREE.Vector3().crossVectors(localUp, worldUp);

    // Speed-dependent kinematic steer scaling - prevents unrealistic spinning in place when fully stationary
    const activeSpeed = Math.abs(currentSpeed.current);
    const turnAuthority = Math.min(
      1.0,
      0.65 + (activeSpeed / driveSpeed) * 0.35,
    );
    const targetAngvelY = -currentSteer.current * turnAuthority;

    // 3. WRITE PHYSICS STATES IN A SINGLE RE-ENTRANT SAFE SET OR WRITE ACTIONS
    rbRef.current.setLinvel({ x: velocity.x, y: linVelY, z: velocity.z }, true);
    rbRef.current.setAngvel({ x: 0, y: targetAngvelY, z: 0 }, true);

    // Apply visual body roll and pitch to the chassis visuals in addition to physics to look extremely dynamic
    if (chassisVisualRef.current) {
      // Body Pitch & Roll Dynamic Suspension Simulation
      const mastHeightRatio = mastCurrentY.current / maxMastHeight;
      // High loads and elevated masts heighten gravity centers, causing substantial, sluggish mechanical sway
      const swayMultiplier = 1.0 + loadFactor * 1.5 + mastHeightRatio * 2.5;

      // Roll: based on steering torque, centripetal speed, and cargo weight
      const targetRoll =
        -currentSteer.current * (xzSpeed / driveSpeed) * 0.08 * swayMultiplier;

      // Pitch: heavy nose dips under active braking/momentum shifting and cargo loading
      const pitchFactor =
        input.drive === 0
          ? -currentSpeed.current
          : targetSpeed - currentSpeed.current;
      const targetPitch = pitchFactor * 0.032 * swayMultiplier;

      chassisVisualRef.current.rotation.z = THREE.MathUtils.lerp(
        chassisVisualRef.current.rotation.z,
        targetRoll,
        5 * delta,
      );
      chassisVisualRef.current.rotation.x = THREE.MathUtils.lerp(
        chassisVisualRef.current.rotation.x,
        targetPitch,
        5 * delta,
      );
    }

    // 2. Mast Controls
    let mastDelta = 0;
    if (input.mastUp === 1) mastDelta += mastLiftSpeed * delta;
    if (input.mastDown === 1) mastDelta -= mastLiftSpeed * delta;

    if (mastDelta !== 0) {
      const newY = Math.max(
        minMastHeight,
        Math.min(mastCurrentY.current + mastDelta, maxMastHeight),
      );

      // Haptic feedback when hitting limits
      if (
        (newY === maxMastHeight && mastCurrentY.current < maxMastHeight) ||
        (newY === minMastHeight && mastCurrentY.current > minMastHeight)
      ) {
        triggerHaptic(0.6, 50, { waveform: "pulse", frequency: 20 });
      }

      mastCurrentY.current = newY;
    }
    globalState.forkliftMastHeight = mastCurrentY.current;

    // Mast Tilt Controls
    let tiltDelta = 0;
    const tiltSpeed = 0.5; // rad per sec
    if (input.tiltUp && input.tiltUp === 1) tiltDelta -= tiltSpeed * delta;
    if (input.tiltDown && input.tiltDown === 1) tiltDelta += tiltSpeed * delta;
    if (tiltDelta !== 0) {
      let newTilt = globalState.forkliftMastTilt + tiltDelta;
      newTilt = Math.max(-0.1047, Math.min(newTilt, 0.1047)); // +/- 6 degrees
      globalState.forkliftMastTilt = newTilt;
    }

    // Dynamic Stability calculations
    const speedRisk = Math.abs(xzSpeed) / 5.5;
    const mastRisk = mastCurrentY.current / maxMastHeight;
    const turnRisk = Math.abs(currentSteer.current);
    const cargoRisk = globalState.inventory.length > 0 ? 1 : 0.5;

    const risk =
      (speedRisk * 0.5 + turnRisk * speedRisk * 0.8 + mastRisk * 0.6) *
      cargoRisk;
    const stabilityMargin = Math.max(0, Math.min(1, 1 - risk));
    globalState.forkliftStability = stabilityMargin;

    // 3. Sync Kinematic Forks with the Forklift Position & Rotation
    // Local position offset of the forks base (x=0, y=-0.4, z=1.6)
    const localForksOffset = new THREE.Vector3(
      0,
      -0.4 + mastCurrentY.current,
      1.6,
    );

    // Convert local offset to world applying the forklift's current rotation
    localForksOffset.applyQuaternion(quaternion);

    // Calculate final world position
    const worldForksPos = new THREE.Vector3(transX, transY, transZ).add(
      localForksOffset,
    );

    // Save fork pos to global store so boxes can react
    globalState.forksWorldPos.copy(worldForksPos);

    // Apply mast tilt physically to the forks Kinematic body for cradling gravity
    const tiltQuat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(1, 0, 0),
      -globalState.forkliftMastTilt,
    );
    const finalForksQuat = quaternion.clone().multiply(tiltQuat);

    // Update the kinematic rigid body for the forks!
    forksRbRef.current.setNextKinematicTranslation(worldForksPos);
    forksRbRef.current.setNextKinematicRotation(finalForksQuat);

    // --- DYNAMIC WHEEL ANIMATION PHYSICS ---
    // Calculate rotational angle based on linear velocity (radius = 0.4m)
    wheelRollAngle.current =
      (wheelRollAngle.current + (currentSpeed.current / 0.4) * delta) %
      (Math.PI * 2);

    // 1. Front wheels: roll-only (fixed forward)
    if (frontLeftWheelRef.current) {
      const mesh = frontLeftWheelRef.current.children[0] as THREE.Mesh;
      if (mesh) {
        mesh.rotation.set(wheelRollAngle.current, 0, Math.PI / 2);
      }
    }
    if (frontRightWheelRef.current) {
      const mesh = frontRightWheelRef.current.children[0] as THREE.Mesh;
      if (mesh) {
        mesh.rotation.set(wheelRollAngle.current, 0, Math.PI / 2);
      }
    }

    // 2. Rear wheels: full active rear steering + roll!
    // Rear steering angle reverses the input direction to emulate rear-wheel pivoting kinematics.
    const rearSteerAngle = -currentSteer.current;
    if (rearLeftWheelRef.current) {
      rearLeftWheelRef.current.rotation.set(0, rearSteerAngle, 0);
      const mesh = rearLeftWheelRef.current.children[0] as THREE.Mesh;
      if (mesh) {
        mesh.rotation.set(wheelRollAngle.current, 0, Math.PI / 2);
      }
    }
    if (rearRightWheelRef.current) {
      rearRightWheelRef.current.rotation.set(0, rearSteerAngle, 0);
      const mesh = rearRightWheelRef.current.children[0] as THREE.Mesh;
      if (mesh) {
        mesh.rotation.set(wheelRollAngle.current, 0, Math.PI / 2);
      }
    }
  });

  const mainGroupRef = useRef<THREE.Group>(null);

  useEffect(() => {
    if (!mainGroupRef.current) return;

    mainGroupRef.current.traverse((child: any) => {
      // Apply wireframe and monochromatic look to Standard or Physical materials.
      // Exclude text which may use basic material, and we want HUD to stay readable.
      if (
        child.isMesh &&
        child.material &&
        (child.material.isMeshStandardMaterial ||
          child.material.isMeshPhysicalMaterial ||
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

          // Apply Dark Factory Look
          if (child.material.color) child.material.color.set("#14b8a6"); // Teal
          if (child.material.emissive) {
            child.material.emissive.set("#2dd4bf");
            child.material.emissiveIntensity = 2.0;
          }
          child.material.wireframe = true;
          child.material.transparent = true;
          child.material.opacity = 0.5;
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
    <group ref={mainGroupRef}>
      <RigidBody
        ref={rbRef}
        type="dynamic"
        colliders={false}
        position={[0, 1.0, 0]}
        enabledRotations={[false, true, false]}
        mass={7500}
        linearDamping={1.5}
        angularDamping={2.6}
      >
        {/* Manual Colliders for Chassis! */}
        {/* Chassis Base */}
        <CuboidCollider args={[0.75, 0.5, 1.5]} position={[0, 0, 0]} />{" "}
        {/* Counterweight */}
        <CuboidCollider
          args={[0.75, 0.3, 0.25]}
          position={[0, 0.75, -1.25]}
        />{" "}
        {/* Chassis body - raised so it doesn't drag */}
        {/* Wheel Colliders to roll smoothly */}
        <CuboidCollider
          args={[0.2, 0.4, 0.4]}
          position={[-0.8, -0.6, 1]}
          friction={1.2}
          restitution={0.1}
        />
        <CuboidCollider
          args={[0.2, 0.4, 0.4]}
          position={[0.8, -0.6, 1]}
          friction={1.2}
          restitution={0.1}
        />
        <CuboidCollider
          args={[0.2, 0.4, 0.4]}
          position={[-0.8, -0.6, -1]}
          friction={1.2}
          restitution={0.1}
        />
        <CuboidCollider
          args={[0.2, 0.4, 0.4]}
          position={[0.8, -0.6, -1]}
          friction={1.2}
          restitution={0.1}
        />
        {/* Cabin roof */}
        <CuboidCollider
          args={[0.7, 0.05, 0.8]}
          position={[0, 2.4, -0.2]}
        />{" "}
        <CuboidCollider args={[0.7, 2, 0.1]} position={[0, 1.6, 1.45]} />{" "}
        {/* Front Mast Track */}
        <group ref={chassisVisualRef}>
          {/* Headlights */}
          <group position={[0, -0.2, 1.45]}>
            <spotLight
              position={[-0.5, 0, 0]}
              angle={0.6}
              penumbra={0.7}
              intensity={40}
              distance={40}
              castShadow
              color="#e0f2fe"
            >
              <object3D attach="target" position={[-0.5, -2, 10]} />
            </spotLight>
            <spotLight
              position={[0.5, 0, 0]}
              angle={0.6}
              penumbra={0.7}
              intensity={40}
              distance={40}
              castShadow
              color="#e0f2fe"
            >
              <object3D attach="target" position={[0.5, -2, 10]} />
            </spotLight>
            <mesh position={[-0.5, 0, 0.05]}>
              <boxGeometry args={[0.2, 0.1, 0.05]} />
              <meshPhysicalMaterial
                color="#fff"
                emissive="#e0f2fe"
                emissiveIntensity={2}
              />
            </mesh>
            <mesh position={[0.5, 0, 0.05]}>
              <boxGeometry args={[0.2, 0.1, 0.05]} />
              <meshPhysicalMaterial
                color="#fff"
                emissive="#e0f2fe"
                emissiveIntensity={2}
              />
            </mesh>
          </group>

          {/* Temporal Prediction Ghost */}
          <TemporalGhost />

          {/* ==== Chassis Base ==== */}
          <mesh position={[0, -0.05, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.5, 1.0, 3]} />
            <meshPhysicalMaterial
              color="#eab308"
              roughness={0.4}
              metalness={0.6}
              clearcoat={1.0}
              clearcoatRoughness={0.2}
            />
          </mesh>

          {/* Side Vents & Details */}
          {[-1, 1].map((side, index) => (
            <group key={`vent-${index}`} position={[side * 0.76, 0.4, -0.2]}>
              <mesh>
                <boxGeometry args={[0.05, 0.6, 0.8]} />
                <meshPhysicalMaterial color="#111" roughness={0.8} />
              </mesh>
              {/* Grilles */}
              {[-0.2, 0, 0.2].map((z, j) => (
                <mesh key={`grill-${j}`} position={[side * 0.01, 0, z]}>
                  <boxGeometry args={[0.04, 0.5, 0.05]} />
                  <meshPhysicalMaterial color="#333" metalness={0.5} />
                </mesh>
              ))}
            </group>
          ))}

          {/* Engine Cover (Under Seat) */}
          <mesh position={[0, 0.575, -0.65]} castShadow receiveShadow>
            <boxGeometry args={[1.5, 0.25, 1.3]} />
            <meshPhysicalMaterial
              color="#18181b"
              roughness={0.9}
              metalness={0.1}
              clearcoat={1.0}
              clearcoatRoughness={0.2}
            />
          </mesh>

          {/* Exterior Exhaust Pipe */}
          <group position={[-0.7, 0.7, -1.0]}>
            <mesh position={[0, 0.5, 0]} castShadow>
              <cylinderGeometry args={[0.06, 0.08, 1, 16]} />
              <meshPhysicalMaterial
                color="#0f0f0f"
                roughness={0.9}
                metalness={0.7}
              />
            </mesh>
            <mesh position={[0, 1.0, 0]} rotation={[0, 0, Math.PI / 8]}>
              <cylinderGeometry args={[0.06, 0.06, 0.2, 16]} />
              <meshPhysicalMaterial color="#000" roughness={1.0} />
            </mesh>
          </group>

          {/* Exterior Warning Beacons */}
          <group position={[0, 2.45, -0.6]}>
            <spotLight
              position={[0, 0, 0]}
              angle={Math.PI}
              penumbra={0.1}
              distance={8}
              intensity={lightsOn ? 15 : 0}
              color="#f59e0b"
            />
            <mesh>
              <cylinderGeometry args={[0.08, 0.1, 0.15, 16]} />
              <meshPhysicalMaterial
                color="#f59e0b"
                emissive="#f59e0b"
                emissiveIntensity={lightsOn ? 3 : 0}
                roughness={0.2}
                transparent
                opacity={0.8}
              />
            </mesh>
          </group>

          {/* Side Mirrors */}
          <group position={[-0.8, 1.5, 0.3]} rotation={[0, -Math.PI / 6, 0]}>
            {/* Strut */}
            <mesh position={[0.1, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.02, 0.02, 0.2]} />
              <meshPhysicalMaterial color="#111" />
            </mesh>
            {/* Mirror Housing */}
            <mesh position={[0, 0, 0]}>
              <boxGeometry args={[0.05, 0.3, 0.15]} />
              <meshPhysicalMaterial color="#222" />
            </mesh>
            {/* Glass */}
            <mesh position={[0.026, 0, 0]}>
              <planeGeometry args={[0.13, 0.28]} />
              <meshPhysicalMaterial
                color="#fff"
                metalness={1.0}
                roughness={0.0}
              />
            </mesh>
          </group>

          <group position={[0.8, 1.5, 0.3]} rotation={[0, Math.PI / 6, 0]}>
            <mesh position={[-0.1, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.02, 0.02, 0.2]} />
              <meshPhysicalMaterial color="#111" />
            </mesh>
            <mesh position={[0, 0, 0]}>
              <boxGeometry args={[0.05, 0.3, 0.15]} />
              <meshPhysicalMaterial color="#222" />
            </mesh>
            <mesh position={[-0.026, 0, 0]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[0.13, 0.28]} />
              <meshPhysicalMaterial
                color="#fff"
                metalness={1.0}
                roughness={0.0}
              />
            </mesh>
          </group>

          {/* Rear Counterweight */}
          <mesh position={[0, 0.75, -1.25]} castShadow receiveShadow>
            <boxGeometry args={[1.5, 0.6, 0.5]} />
            <meshPhysicalMaterial
              color="#eab308"
              roughness={0.5}
              metalness={0.5}
              clearcoat={1.0}
              clearcoatRoughness={0.2}
            />
          </mesh>

          {/* Counterweight Stripes */}
          {[-0.6, -0.2, 0.2, 0.6].map((x, i) => (
            <mesh
              key={`stripe-${i}`}
              position={[x, 0.75, -1.501]}
              rotation={[0, 0, 0.2]}
            >
              <planeGeometry args={[0.15, 0.7]} />
              <meshPhysicalMaterial
                color="#475569"
                emissive="#334155"
                emissiveIntensity={0.2}
                roughness={0.9}
              />
            </mesh>
          ))}

          {/* Dashboard Body / Front Console */}
          <group position={[0, 0.65, 0.4]}>
            {/* Main Block - Lower to avoid clipping screen */}
            <mesh>
              <boxGeometry args={[1.4, 0.6, 0.5]} />
              <meshPhysicalMaterial
                color="#09090b"
                roughness={0.9}
                metalness={0.1}
                clearcoat={1.0}
                clearcoatRoughness={0.2}
              />
            </mesh>
            {/* Driver-facing slant / Knee bolster under the screen */}
            <mesh position={[0, 0.25, -0.22]} rotation={[Math.PI / 12, 0, 0]}>
              <boxGeometry args={[1.35, 0.4, 0.1]} />
              <meshPhysicalMaterial color="#09090b" roughness={0.85} />
            </mesh>
          </group>

          {/* Cabin/Roof Frame Outer */}
          <group position={[0, 2.4, -0.2]}>
            {/* Left Edge */}
            <mesh position={[-0.65, 0, 0]}>
              <boxGeometry args={[0.1, 0.1, 1.6]} />
              <meshPhysicalMaterial
                color="#222"
                roughness={0.8}
                metalness={0.5}
                clearcoat={1.0}
                clearcoatRoughness={0.2}
              />
            </mesh>
            {/* Right Edge */}
            <mesh position={[0.65, 0, 0]}>
              <boxGeometry args={[0.1, 0.1, 1.6]} />
              <meshPhysicalMaterial
                color="#222"
                roughness={0.8}
                metalness={0.5}
                clearcoat={1.0}
                clearcoatRoughness={0.2}
              />
            </mesh>
            {/* Front Edge */}
            <mesh position={[0, 0, 0.75]}>
              <boxGeometry args={[1.4, 0.1, 0.1]} />
              <meshPhysicalMaterial
                color="#222"
                roughness={0.8}
                metalness={0.5}
                clearcoat={1.0}
                clearcoatRoughness={0.2}
              />
            </mesh>
            {/* Back Edge */}
            <mesh position={[0, 0, -0.75]}>
              <boxGeometry args={[1.4, 0.1, 0.1]} />
              <meshPhysicalMaterial
                color="#222"
                roughness={0.8}
                metalness={0.5}
                clearcoat={1.0}
                clearcoatRoughness={0.2}
              />
            </mesh>
          </group>

          {/* Camera Target for driver's perspective (sitting up in the cabin for non-VR) */}
          <group
            ref={cameraTargetRef}
            position={[0, 1.6, -0.2]}
            rotation={[0, Math.PI, 0]}
          />

          {/* Exterior Camera Target for Chase View */}
          <group
            ref={exteriorCameraTargetRef}
            position={[0, 3.5, 4.5]}
            rotation={[-0.25, Math.PI, 0]}
          />

          {/* VR Origin Target (Floor level of the cabin so local-floor tracking gets correct head height) */}
          <group
            ref={vrOriginRef}
            position={[0, 0.45, -0.2]}
            rotation={[0, Math.PI, 0]}
          />

          {/* ==== Cabin Structure ==== */}
          {/* Left Front Pillar */}
          <mesh position={[-0.45, 1.45, 0.4]} rotation={[-0.1, 0, 0]}>
            <boxGeometry args={[0.08, 2.0, 0.08]} />
            <meshPhysicalMaterial
              color="#222"
              roughness={0.8}
              metalness={0.5}
              clearcoat={1.0}
              clearcoatRoughness={0.2}
            />
          </mesh>
          {/* Right Front Pillar */}
          <mesh position={[0.45, 1.45, 0.4]} rotation={[-0.1, 0, 0]}>
            <boxGeometry args={[0.08, 2.0, 0.08]} />
            <meshPhysicalMaterial
              color="#222"
              roughness={0.8}
              metalness={0.5}
              clearcoat={1.0}
              clearcoatRoughness={0.2}
            />
          </mesh>
          {/* Left Back Pillar */}
          <mesh position={[-0.45, 1.45, -0.6]} rotation={[0.05, 0, 0]}>
            <boxGeometry args={[0.08, 2.0, 0.08]} />
            <meshPhysicalMaterial
              color="#222"
              roughness={0.8}
              metalness={0.5}
              clearcoat={1.0}
              clearcoatRoughness={0.2}
            />
          </mesh>
          {/* Right Back Pillar */}
          <mesh position={[0.45, 1.45, -0.6]} rotation={[0.05, 0, 0]}>
            <boxGeometry args={[0.08, 2.0, 0.08]} />
            <meshPhysicalMaterial
              color="#222"
              roughness={0.8}
              metalness={0.5}
              clearcoat={1.0}
              clearcoatRoughness={0.2}
            />
          </mesh>

          {/* Windshield Glass */}
          <mesh position={[0, 1.45, 0.42]} rotation={[-0.1, 0, 0]}>
            <planeGeometry args={[0.82, 1.9]} />
            <meshPhysicalMaterial
              color="#e0f2fe"
              transparent
              opacity={0.3}
              roughness={0.05}
              metalness={0.1}
              clearcoat={1.0}
              clearcoatRoughness={0.1}
            />
          </mesh>

          {/* Roof Glass panel */}
          <mesh position={[0, 2.39, -0.2]}>
            <planeGeometry args={[1.2, 1.4]} />
            <meshPhysicalMaterial
              color="#e0f2fe"
              transparent
              opacity={0.4}
              roughness={0.05}
              metalness={0.1}
              clearcoat={1.0}
              clearcoatRoughness={0.1}
            />
          </mesh>

          {/* Outer Roof Frame */}
          <group position={[0, 2.45, -0.1]} rotation={[-0.02, 0, 0]}>
            {/* Front/Back Crossbars */}
            <mesh position={[0, 0, 0.525]}>
              <boxGeometry args={[1.0, 0.05, 0.05]} />
              <meshPhysicalMaterial
                color="#18181b"
                roughness={0.6}
                metalness={0.3}
                clearcoat={1.0}
                clearcoatRoughness={0.2}
              />
            </mesh>
            <mesh position={[0, 0, -0.525]}>
              <boxGeometry args={[1.0, 0.05, 0.05]} />
              <meshPhysicalMaterial
                color="#18181b"
                roughness={0.6}
                metalness={0.3}
                clearcoat={1.0}
                clearcoatRoughness={0.2}
              />
            </mesh>
            {/* Left/Right Crossbars */}
            <mesh position={[-0.475, 0, 0]}>
              <boxGeometry args={[0.05, 0.05, 1.0]} />
              <meshPhysicalMaterial
                color="#18181b"
                roughness={0.6}
                metalness={0.3}
                clearcoat={1.0}
                clearcoatRoughness={0.2}
              />
            </mesh>
            <mesh position={[0.475, 0, 0]}>
              <boxGeometry args={[0.05, 0.05, 1.0]} />
              <meshPhysicalMaterial
                color="#18181b"
                roughness={0.6}
                metalness={0.3}
                clearcoat={1.0}
                clearcoatRoughness={0.2}
              />
            </mesh>
          </group>

          {/* Overhead Guard Grid (Bars) */}
          {[...Array(5)].map((_, i) => (
            <mesh
              key={`roof-bar-${i}`}
              position={[0, 2.45, -0.45 + i * 0.2]}
              rotation={[-0.02, 0, 0]}
            >
              <boxGeometry args={[0.9, 0.08, 0.04]} />
              <meshPhysicalMaterial color="#222" />
            </mesh>
          ))}

          {/* Left Side Mirror */}
          <group position={[-0.55, 2.0, 0.45]} rotation={[0, -Math.PI / 6, 0]}>
            <mesh position={[0, 0, 0]}>
              <boxGeometry args={[0.02, 0.2, 0.1]} />
              <meshPhysicalMaterial color="#111" />
            </mesh>
            <mesh position={[0.01, 0, 0]}>
              <planeGeometry args={[0.08, 0.18]} />
              <meshPhysicalMaterial
                color="#e5e7eb"
                metalness={1}
                clearcoat={1.0}
                clearcoatRoughness={0.2}
                roughness={0.05}
              />
            </mesh>
          </group>

          {/* Right Side Mirror */}
          <group position={[0.55, 2.0, 0.45]} rotation={[0, Math.PI / 6, 0]}>
            <mesh position={[0, 0, 0]}>
              <boxGeometry args={[0.02, 0.2, 0.1]} />
              <meshPhysicalMaterial color="#111" />
            </mesh>
            <mesh position={[-0.01, 0, 0]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[0.08, 0.18]} />
              <meshPhysicalMaterial
                color="#e5e7eb"
                metalness={1}
                clearcoat={1.0}
                clearcoatRoughness={0.2}
                roughness={0.05}
              />
            </mesh>
          </group>

          {/* Center Rear View Mirror */}
          <mesh
            position={[0, 2.35, 0.35]}
            rotation={[Math.PI / 12, Math.PI, 0]}
          >
            <boxGeometry args={[0.3, 0.1, 0.02]} />
            <meshPhysicalMaterial
              color="#e5e7eb"
              metalness={1}
              clearcoat={1.0}
              clearcoatRoughness={0.2}
              roughness={0.05}
            />
          </mesh>
          <mesh
            position={[0, 2.35, 0.36]}
            rotation={[Math.PI / 12, Math.PI, 0]}
          >
            <boxGeometry args={[0.32, 0.12, 0.01]} />
            <meshPhysicalMaterial color="#111" />
          </mesh>

          <Seat position={[0, 0.85, -0.2]} />

          {/* Floor Mat / Cabin Base Details */}
          <mesh position={[0, 0.45, 0.1]}>
            <boxGeometry args={[1.0, 0.02, 1.0]} />
            <meshPhysicalMaterial color="#0f0f0f" roughness={1} />
          </mesh>

          {/* Pedals */}
          <ForkliftPedals />

          {/* Heads Up Display and Interactive Dashboard */}
          <VirtualMirror
            position={[0, 2.15, 0.4]}
            rotation={[0, Math.PI, 0]}
            mirrorOffset={[0, 2, -1]}
            mirrorRot={[0, Math.PI, 0]}
          />
          <InteractiveDashboardButtons
            position={[-0.35, 0.9, 0.05]}
            rotation={[0, Math.PI / 8, 0]}
          />
          <ForkliftHUD position={[0, 1.05, 0.45]} rotation={[0, Math.PI, 0]} />
          <SteeringWheel
            position={[0, 1.05, 0.05]}
            rotation={[Math.PI / 8, 0, 0]}
          />
          <ControlLevers
            position={[0.35, 0.9, 0.05]}
            rotation={[0, -Math.PI / 8, 0]}
          />

          {/* Mast track */}
          <mesh position={[0, 1.6, 1.6]} castShadow receiveShadow>
            <boxGeometry args={[1.4, 4, 0.2]} />
            <meshPhysicalMaterial
              color="#3f3f46"
              roughness={0.3}
              metalness={0.7}
              clearcoat={1.0}
              clearcoatRoughness={0.3}
            />
          </mesh>
        </group>
        {/* Wheels (Rendered outside of the visual swing group so they stay planted flat on the ground) */}
        {/* Front Left Wheel */}
        <group ref={frontLeftWheelRef} position={[-0.8, -0.6, 1]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
            <cylinderGeometry args={[0.4, 0.4, 0.3, 32]} />
            <meshPhysicalMaterial
              color="#1a1a1a"
              roughness={0.9}
              metalness={0.0}
              clearcoat={0.1}
              clearcoatRoughness={0.5}
            />
          </mesh>
        </group>
        {/* Front Right Wheel */}
        <group ref={frontRightWheelRef} position={[0.8, -0.6, 1]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
            <cylinderGeometry args={[0.4, 0.4, 0.3, 32]} />
            <meshPhysicalMaterial
              color="#1a1a1a"
              roughness={0.9}
              metalness={0.0}
              clearcoat={0.1}
              clearcoatRoughness={0.5}
            />
          </mesh>
        </group>
        {/* Rear Left Wheel */}
        <group ref={rearLeftWheelRef} position={[-0.8, -0.6, -1]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
            <cylinderGeometry args={[0.4, 0.4, 0.3, 32]} />
            <meshPhysicalMaterial
              color="#1a1a1a"
              roughness={0.9}
              metalness={0.0}
              clearcoat={0.1}
              clearcoatRoughness={0.5}
            />
          </mesh>
        </group>
        {/* Rear Right Wheel */}
        <group ref={rearRightWheelRef} position={[0.8, -0.6, -1]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
            <cylinderGeometry args={[0.4, 0.4, 0.3, 32]} />
            <meshPhysicalMaterial
              color="#1a1a1a"
              roughness={0.9}
              metalness={0.0}
              clearcoat={0.1}
              clearcoatRoughness={0.5}
            />
          </mesh>
        </group>
      </RigidBody>

      {/* Forks Kinematic RigidBody */}
      <RigidBody
        ref={forksRbRef}
        type="kinematicPosition"
        colliders={false}
        position={[0, 0, 1.6]}
      >
        {/* Depth Laser Guide Spotlight */}
        <group position={[0, 0.35, 1.2]}>
          {/* Volumetric Laser Beam */}
          <mesh position={[0, -1.25, 0]}>
            <cylinderGeometry args={[0.05, 0.25, 2.5, 12]} />
            <meshBasicMaterial
              color="#10b981"
              transparent
              opacity={0.15}
              depthWrite={false}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
          {/* Laser Emitter visuals */}
          <mesh position={[0, 0, 0]}>
            <cylinderGeometry args={[0.04, 0.03, 0.1]} />
            <meshPhysicalMaterial color="#000" />
          </mesh>
          <mesh position={[0, -0.051, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.03]} />
            <meshBasicMaterial color="#10b981" />
          </mesh>
        </group>
        {/* Manual Colliders for Forks */}
        <CuboidCollider args={[0.6, 0.2, 0.1]} position={[0, 0.5, 0.2]} />{" "}
        {/* Carriage */}
        <CuboidCollider
          args={[0.075, 0.05, 1]}
          position={[-0.4, 0.2, 1.2]}
        />{" "}
        {/* Left Fork */}
        <CuboidCollider
          args={[0.075, 0.05, 1]}
          position={[0.4, 0.2, 1.2]}
        />{" "}
        {/* Right Fork */}
        <group>
          {/* Fork carriage */}
          <mesh position={[0, 0.5, 0.2]} castShadow receiveShadow>
            <boxGeometry args={[1.2, 0.4, 0.2]} />
            <meshPhysicalMaterial color="#18181b" roughness={0.6} />
          </mesh>

          {/* Left Fork */}
          <mesh position={[-0.4, 0.2, 1.2]} castShadow receiveShadow>
            <boxGeometry args={[0.15, 0.1, 2]} />
            <meshPhysicalMaterial
              color="#3f3f46"
              metalness={0.9}
              roughness={0.4}
              clearcoat={1.0}
              clearcoatRoughness={0.5}
            />
          </mesh>
          {/* Right Fork */}
          <mesh position={[0.4, 0.2, 1.2]} castShadow receiveShadow>
            <boxGeometry args={[0.15, 0.1, 2]} />
            <meshPhysicalMaterial
              color="#3f3f46"
              metalness={0.9}
              roughness={0.4}
              clearcoat={1.0}
              clearcoatRoughness={0.5}
            />
          </mesh>

          {/* Render Held Box */}
          <HeldBox />
        </group>
      </RigidBody>
    </group>
  );
}

function HeldBox() {
  const [holding, setHolding] = useState<string | null>(null);
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame(() => {
    if (globalState.inventory.length > 0) {
      if (holding !== globalState.inventory[0])
        setHolding(globalState.inventory[0]);
    } else {
      if (holding !== null) setHolding(null);
    }

    if (meshRef.current && globalState.inventory.length > 0) {
      // Sit on top of the forks plus current sliding displacement
      let cargoHeight = 1.0;
      if (globalState.inventory[0] === "yellow-crate") cargoHeight = 1.2;
      else if (globalState.inventory[0] === "brown-crate") cargoHeight = 1.0;
      else if (globalState.inventory[0] === "blue-crate") cargoHeight = 0.8;
      else if (globalState.inventory[0] === "green-crate") cargoHeight = 1.5;
      else if (globalState.inventory[0] === "red-crate") cargoHeight = 0.5;

      meshRef.current.position.set(
        globalState.cargoDisplacement.x,
        0.25 + cargoHeight / 2 + globalState.cargoDisplacement.y,
        1.2 + globalState.cargoDisplacement.z,
      );
    }
  });

  if (!holding) return null;

  let args: [number, number, number] = [1, 1, 1];
  let color = "#1e293b";

  if (holding === "yellow-crate") {
    args = [1.5, 1.2, 1.5];
    color = "#1e293b";
  } else if (holding === "brown-crate") {
    args = [1, 1, 1];
    color = "#334155";
  } else if (holding === "blue-crate") {
    args = [1.2, 0.8, 1.2];
    color = "#1e293b";
  } else if (holding === "green-crate") {
    args = [0.8, 1.5, 0.8];
    color = "#1e293b";
  } else if (holding === "red-crate") {
    args = [2, 0.5, 1];
    color = "#334155";
  }

  // Position it to sit on top of the forks
  return (
    <mesh
      ref={meshRef}
      position={[0, 0.25 + args[1] / 2, 1.2]}
      castShadow
      receiveShadow
    >
      <boxGeometry args={args} />
      <meshPhysicalMaterial color={color} />
    </mesh>
  );
}
