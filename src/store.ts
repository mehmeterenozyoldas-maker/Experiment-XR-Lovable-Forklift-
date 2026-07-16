import * as THREE from "three";
import { createXRStore } from "@react-three/xr";

export const xrStore = createXRStore({
  emulate: false,
  foveation: 1,
  frameBufferScaling: 1,
});

// Global state for shared positions between entities
export const globalState = {
  forkliftPosition: new THREE.Vector3(0, 0, 0),
  forksWorldPos: new THREE.Vector3(0, 0, 0),
  activeView: "orbit" as "orbit" | "forklift" | "robot" | "forkliftOperator" | "human" | "forkliftExterior",
  activeRobotIndex: 0,
  lightsOn: true,
  forkliftCameraPos: new THREE.Vector3(),
  forkliftCameraQuat: new THREE.Quaternion(),
  forkliftExteriorCameraPos: new THREE.Vector3(),
  forkliftExteriorCameraQuat: new THREE.Quaternion(),
  forkliftVrOriginPos: new THREE.Vector3(),
  forkliftVrOriginQuat: new THREE.Quaternion(),
  robotCameraPos: new THREE.Vector3(),
  robotCameraQuat: new THREE.Quaternion(),
  robotPositions: [] as THREE.Vector3[],
  robotStates: [] as ("idle" | "pathfinding" | "error" | "active")[],
  robotBehaviors: [] as ("patrol" | "goto" | "pickup" | "idle")[],
  forkliftSpeed: 0,
  forkliftMastHeight: 0,
  buttonMastUp: false,
  buttonMastDown: false,
  buttonSpace: false,
  buttonGrip: false,
  inputDrive: 0,
  inputSteer: 0,
  inputMast: 0,
  manualSteer: null as number | null,
  manualDrive: null as number | null,
  manualMast: null as number | null,
  robotInputDrive: 0,
  robotInputSteer: 0,
  inventory: [] as string[],
  action: 0, // 0 or 1 for pickup/drop
  forkliftPitch: 0,
  forkliftRoll: 0,
  forkliftHeading: 0,
  radarSweepAngle: 0,
  cargoDisplacement: new THREE.Vector3(0, 0, 0),
  cargoSlipSpeed: 0,
  forkliftStability: 0,
  forkliftMastTilt: 0,
};

export type HapticContext = "button_press" | "heavy_load" | "collision" | "engine_idle" | "error" | "light_tick";

export const triggerHaptic = (
  intensity: number = 0.5,
  duration: number = 100,
  options?: {
    frequency?: number;
    waveform?: "constant" | "sine" | "pulse" | "ramp";
    context?: HapticContext;
  },
) => {
  const session = xrStore.getState().session;
  if (!session) return;
  const inputSources = session.inputSources;
  if (!inputSources) return;

  // Apply predefined patterns based on context if provided
  let finalIntensity = intensity;
  let finalDuration = duration;
  let waveform = options?.waveform || "constant";
  let frequency = options?.frequency || 0;

  if (options?.context) {
    switch (options.context) {
      case "button_press":
        finalIntensity = 0.8;
        finalDuration = 30;
        waveform = "constant";
        frequency = 0;
        break;
      case "light_tick":
        finalIntensity = 0.3;
        finalDuration = 15;
        waveform = "constant";
        frequency = 0;
        break;
      case "heavy_load":
        finalIntensity = 0.6;
        finalDuration = 200;
        waveform = "sine";
        frequency = 10;
        break;
      case "collision":
        finalIntensity = 1.0;
        finalDuration = 300;
        waveform = "ramp";
        frequency = 25;
        break;
      case "engine_idle":
        finalIntensity = 0.15;
        finalDuration = 1000;
        waveform = "sine";
        frequency = 2;
        break;
      case "error":
        finalIntensity = 0.9;
        finalDuration = 150;
        waveform = "pulse";
        frequency = 15;
        break;
    }
  }

  for (const source of inputSources) {
    if (
      source.gamepad &&
      source.gamepad.hapticActuators &&
      source.gamepad.hapticActuators.length > 0
    ) {
      const actuator = source.gamepad.hapticActuators[0];
      if (actuator && actuator.pulse) {
        if (waveform === "constant" || frequency <= 0) {
          actuator.pulse(finalIntensity, finalDuration);
        } else {
          // Simulate complex waveforms using repeating short pulses
          const intervalMs = Math.max(20, 1000 / frequency);
          const steps = Math.floor(finalDuration / intervalMs);
          let currentStep = 0;

          const intervalId = setInterval(() => {
            if (currentStep > steps) {
              clearInterval(intervalId);
              return;
            }

            let stepIntensity = finalIntensity;
            if (waveform === "ramp") {
              stepIntensity = finalIntensity * (currentStep / Math.max(1, steps));
            } else if (waveform === "sine") {
              stepIntensity =
                finalIntensity *
                (0.5 +
                  0.5 *
                    Math.sin((currentStep / Math.max(1, steps)) * Math.PI * 2));
            } else if (waveform === "pulse") {
              stepIntensity = currentStep % 2 === 0 ? finalIntensity : 0.01;
            }

            if (stepIntensity > 0) {
              actuator.pulse(stepIntensity, intervalMs * 0.9); // slightly less than interval to prevent overlap issues
            }

            currentStep++;
          }, intervalMs);
        }
      }
    }
  }
};
