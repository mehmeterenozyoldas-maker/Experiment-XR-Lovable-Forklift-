/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Canvas, useThree, useFrame } from "@react-three/fiber";
import { OrbitControls, Environment } from "@react-three/drei";
import { EffectComposer, Bloom, N8AO, ToneMapping, DepthOfField, Vignette, HueSaturation, BrightnessContrast } from "@react-three/postprocessing";
import { useSerial } from "./hooks/useSerial";
import { useKeyboard } from "./hooks/useKeyboard";
import { Forklift } from "./components/Forklift";
import { Warehouse } from "./components/Warehouse";
import { Plug, Keyboard, AlertCircle, Glasses, ShieldAlert, Zap, Compass, Activity, Shield, Battery, Navigation, Trash, RotateCcw, Sun, Moon, Eye } from "lucide-react";
import { Physics } from "@react-three/rapier";
import { Suspense, useRef, useState, useEffect } from "react";
import { XR, XROrigin } from "@react-three/xr";
import { globalState, xrStore, triggerHaptic } from "./store";
import * as THREE from "three";

import { VrHandMenu } from "./components/VrHandMenu";
import { SwarmTerminal } from "./components/SwarmTerminal";

function PlayerRig({ controlsRef }: { controlsRef: any }) {
  const { camera } = useThree();
  const originRef = useRef<THREE.Group>(null);
  
  // Blink Transition & Scale Shift State
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.MeshBasicMaterial>(null);
  const currentOpacity = useRef(0);
  const lastView = useRef(globalState.activeView);
  const targetScale = useRef(1.0);

  useFrame((_, delta) => {
    const view = globalState.activeView;

    // Check for view transition (Blink)
    if (view !== lastView.current) {
      currentOpacity.current = 1.3; // Overshoot to hold black securely during the transition frame
      lastView.current = view;

      // Adjust scale based on spatial presence
      if (view === "robot") {
        targetScale.current = 0.35; // Make the VR user feel physically smaller
      } else {
        targetScale.current = 1.0;
      }
    }

    // Fade out blink
    if (currentOpacity.current > 0) {
      currentOpacity.current -= delta * 3.5; // Fade over ~280ms
    }

    // Apply Blink mesh to camera in world space
    if (meshRef.current && materialRef.current) {
      camera.updateMatrixWorld();
      meshRef.current.position.copy(camera.position);
      meshRef.current.quaternion.copy(camera.quaternion);
      meshRef.current.translateZ(-0.2); // Place exactly in front of the lens
      
      const blinkAlpha = Math.max(0, Math.min(1, currentOpacity.current));
      materialRef.current.opacity = blinkAlpha;
      meshRef.current.visible = blinkAlpha > 0.01;
    }

    // Smooth origin scaling
    if (originRef.current) {
      originRef.current.scale.lerp(new THREE.Vector3(targetScale.current, targetScale.current, targetScale.current), 0.15);
    }

    // Disable orbit controls if not in orbit mode
    if (controlsRef.current) {
      controlsRef.current.enabled = view === "orbit";
    }

    if (view === "forklift" || view === "forkliftOperator") {
      if (originRef.current) {
        originRef.current.position.copy(globalState.forkliftVrOriginPos);
        originRef.current.quaternion.copy(globalState.forkliftVrOriginQuat);
      }
      // If not in VR we also snap the camera
      if (!xrStore.getState().session) {
        camera.position.copy(globalState.forkliftCameraPos);
        camera.quaternion.copy(globalState.forkliftCameraQuat);
      }
    } else if (view === "forkliftExterior") {
      // Smoothly interpolate to external camera
      camera.position.lerp(globalState.forkliftExteriorCameraPos, 0.1);
      camera.quaternion.slerp(globalState.forkliftExteriorCameraQuat, 0.1);
    } else if (view === "robot") {
      if (originRef.current) {
        // Adjust for the target scale offset so head height feels correct for a short robot
        const pos = globalState.robotCameraPos.clone();
        pos.y -= 0.5 * targetScale.current; // simulate robot local floor
        originRef.current.position.copy(pos);
        originRef.current.quaternion.copy(globalState.robotCameraQuat);
      }
      if (!xrStore.getState().session) {
        camera.position.copy(globalState.robotCameraPos);
        camera.quaternion.copy(globalState.robotCameraQuat);
      }
    } else if (view === "human") {
      if (originRef.current) {
        originRef.current.position.set(0, 0, 8);
        originRef.current.quaternion.identity();
      }
    }
  });

  return (
    <group ref={originRef}>
      <XROrigin />
      <mesh ref={meshRef} renderOrder={9999}>
        <planeGeometry args={[10, 10]} />
        <meshBasicMaterial ref={materialRef} color="black" transparent opacity={0} depthTest={false} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function TeleopHUDOverlay() {
  const [telemetry, setTelemetry] = useState({
    speed: 0,
    mastHeight: 0,
    steer: 0,
    pitch: 0,
    roll: 0,
    hasPayload: false,
    payloadName: "",
    battery: 100,
    latency: 24,
    closestDist: Infinity,
    closestObject: ""
  });

  useEffect(() => {
    let animId: number;
    let counter = 0;
    const run = () => {
      counter++;
      
      // Calculate proximate danger
      let closestDist = Infinity;
      let closestObject = "";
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

      // Battery rate
      const batteryVal = 100 - (counter * 0.003) % 100;

      setTelemetry({
        speed: globalState.forkliftSpeed,
        mastHeight: globalState.forkliftMastHeight,
        steer: globalState.inputSteer,
        pitch: globalState.forkliftPitch || 0,
        roll: globalState.forkliftRoll || 0,
        hasPayload: globalState.inventory.length > 0,
        payloadName: globalState.inventory[0] || "",
        battery: Math.max(1, Math.round(batteryVal)),
        latency: 24 + Math.round(Math.random() * 6),
        closestDist,
        closestObject
      });

      animId = requestAnimationFrame(run);
    };
    run();
    return () => cancelAnimationFrame(animId);
  }, []);

  const {
    speed, mastHeight, steer, pitch, roll, hasPayload, payloadName, battery, latency, closestDist, closestObject
  } = telemetry;

  // convert radians to degrees for rendering
  const rollDeg = (roll * 180 / Math.PI).toFixed(1);
  const pitchDeg = (pitch * 180 / Math.PI).toFixed(1);

  const isDanger = closestDist < 3.2;

  return (
    <div className="absolute inset-0 pointer-events-none z-10 font-mono select-none">
       {/* Ambient scanlines on telepresent video */}
       <div className="absolute inset-0 opacity-[0.05] bg-[linear-gradient(transparent_50%,rgba(0,0,0,0.8)_50%)] bg-[length:100%_4px]" />
       
       {/* Holographic grid vignette frame */}
       <div className="absolute inset-0 border-[1px] border-emerald-500/10 m-4 rounded-[4px]" />
       
       {/* Corner bracket lines */}
       <div className="absolute top-6 left-6 w-12 h-12 border-t border-l border-emerald-500/30 animate-pulse duration-[4000ms]" />
       <div className="absolute top-6 right-6 w-12 h-12 border-t border-r border-emerald-500/30 animate-pulse duration-[4000ms]" />
       <div className="absolute bottom-6 left-6 w-12 h-12 border-b border-l border-emerald-500/30 animate-pulse duration-[4000ms]" />
       <div className="absolute bottom-6 right-6 w-12 h-12 border-b border-r border-emerald-500/30 animate-pulse duration-[4000ms]" />

       {/* 1. TOP HEADER DECK */}
       <div className="absolute top-8 left-8 right-8 flex justify-between items-start pointer-events-auto">
          <div className="flex flex-col gap-1.5 bg-[#050907]/85 backdrop-blur-xl p-3 px-4 border border-emerald-500/20 rounded-[4px] relative overflow-hidden shadow-[0_8px_32px_rgba(0,0,0,0.5)]">
             <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-emerald-500/10 via-emerald-400/80 to-emerald-500/10" />
             <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                <span className="text-[11px] font-display font-bold tracking-[0.15em] text-white">COCKPIT LIVE LINKED</span>
             </div>
             <div className="text-[9px] text-emerald-400/60 leading-none">STREAMING NODE: FL-01 // LATENCY: {latency}MS</div>
          </div>

          {isDanger && (
             <div className="bg-red-950/70 border border-red-500/40 text-red-400 text-[10px] px-4 py-2.5 font-bold tracking-[0.2em] rounded-[4px] animate-pulse shadow-[0_8px_32px_rgba(239,68,68,0.2)]">
                ⚠ COLLISION RISK: PROXIMITY OBSTRUCTION ({closestObject} - {closestDist.toFixed(1)}M) ⚠
             </div>
          )}

          <div className="flex gap-3 bg-[#050907]/85 backdrop-blur-xl p-3 px-4 border border-emerald-500/20 rounded-[4px] text-right text-[10px] text-emerald-300 relative overflow-hidden shadow-[0_8px_32px_rgba(0,0,0,0.5)]">
             <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-emerald-500/10 via-emerald-400/80 to-emerald-500/10" />
             <div>
                <div className="text-emerald-500/50 text-[8px] tracking-wider">POS_X</div>
                <div className="font-bold text-white mt-0.5">{globalState.forkliftPosition.x.toFixed(2)}</div>
             </div>
             <div className="w-[1px] bg-emerald-500/10 my-1" />
             <div>
                <div className="text-emerald-500/50 text-[8px] tracking-wider">POS_Z</div>
                <div className="font-bold text-white mt-0.5">{globalState.forkliftPosition.z.toFixed(2)}</div>
             </div>
             <div className="w-[1px] bg-emerald-500/10 my-1" />
             <div>
                <div className="text-emerald-500/50 text-[8px] tracking-wider">BATTERY</div>
                <div className="font-bold text-emerald-400 mt-0.5">{battery}%</div>
             </div>
          </div>
       </div>

       {/* 2. ARTIFICIAL HORIZON (CENTER PANEL) */}
       <div className="absolute top-[45%] left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
          {/* Horizon Dial Ring */}
          <div 
             className="w-56 h-56 rounded-full border border-emerald-500/10 relative flex items-center justify-center transition-transform"
             style={{
                transform: `rotate(${-(roll * 180 / Math.PI)}deg) translateY(${pitch * 160}px)`
             }}
          >
             {/* Center indicator level line */}
             <div className="w-48 h-[1px] bg-emerald-500/20 relative">
                {/* Horizontal Pitch ladders */}
                <div className="absolute top-12 left-1/2 -translate-x-1/2 w-8 h-[2px] bg-emerald-500/40 flex justify-between text-[8px] text-emerald-400/70">
                   <span className="absolute -left-5 -top-1">-5°</span>
                   <span className="absolute -right-5 -top-1">-5°</span>
                </div>
                <div className="absolute bottom-12 left-1/2 -translate-x-1/2 w-8 h-[2px] bg-emerald-500/40 flex justify-between text-[8px] text-emerald-400/70">
                   <span className="absolute -left-5 -top-1">+5°</span>
                   <span className="absolute -right-5 -top-1">+5°</span>
                </div>
             </div>
             
             {/* Dynamic Angle Ticks */}
             {[0, 30, 45, 60, 90, -30, -45, -60, -90].map((deg) => (
                <div 
                   key={deg} 
                   className="absolute w-2 h-0.5 bg-emerald-500/20"
                   style={{ transform: `rotate(${deg}deg) translateY(-110px)` }}
                />
             ))}
          </div>

          {/* Absolute fixed HUD crosshair targeting reference */}
          <div className="absolute w-16 h-16 pointer-events-none flex items-center justify-center">
             <div className="w-4 h-4 border-t-2 border-l-2 border-emerald-400/60 absolute top-0 left-0" />
             <div className="w-4 h-4 border-t-2 border-r-2 border-emerald-400/60 absolute top-0 right-0" />
             <div className="w-4 h-4 border-b-2 border-l-2 border-emerald-400/60 absolute bottom-0 left-0" />
             <div className="w-4 h-4 border-b-2 border-r-2 border-emerald-400/60 absolute bottom-0 right-0" />
             <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-ping" />
          </div>

          <div className="absolute -bottom-10 bg-black/60 border border-emerald-500/15 px-3 py-1 rounded-[3px] text-[8px] text-emerald-400/90 font-bold uppercase tracking-widest flex gap-2">
             <span>PITCH: {pitchDeg}°</span>
             <span>|</span>
             <span>ROLL: {rollDeg}°</span>
          </div>
       </div>

       {/* 3. LEFT MARGIN: SPEED TAPE SLIDER */}
       <div className="absolute left-8 top-1/4 bottom-1/4 w-20 bg-[#050907]/85 border border-emerald-500/20 backdrop-blur-xl p-3 flex flex-col justify-between items-center text-[10px] text-emerald-400 rounded-[4px] shadow-[0_8px_32px_rgba(0,0,0,0.5)] relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-emerald-500/10 via-emerald-400/80 to-emerald-500/10" />
          <div className="text-[8px] font-bold text-emerald-500/50 uppercase text-center border-b border-emerald-500/10 pb-1.5 w-full tracking-wider font-display text-white">VEL METERS</div>
          
          <div className="flex-1 w-full relative flex items-center justify-center overflow-hidden my-4 py-2">
             {/* Scrolling index marks */}
             <div className="absolute h-full w-[1px] bg-emerald-500/15 left-4" />
             <div className="flex flex-col gap-3.5 items-start justify-center pl-6 transition-transform h-full" style={{ transform: `translateY(${speed * 12}px)` }}>
                {[12, 10, 8, 6, 4, 2, 0].map((v) => (
                   <div key={v} className="flex items-center gap-2 text-emerald-500/40 text-[9px]">
                      <span className="w-4.5 h-[1px] bg-emerald-500/20" />
                      <span className={speed.toFixed(1) === v.toFixed(1) ? "text-white font-bold" : ""}>{v}</span>
                   </div>
                ))}
             </div>
             {/* Center marker pointer */}
             <div className="absolute left-1 right-1 h-6 bg-emerald-950/80 border border-emerald-400/50 rounded-[3px] flex items-center justify-center text-xs font-black text-white shadow-[0_4px_12px_rgba(52,211,153,0.2)]">
                {speed.toFixed(1)} <sub className="text-[7px] ml-0.5 font-normal text-emerald-400/80">M/S</sub>
             </div>
          </div>

          <div className="text-[8px] text-center text-emerald-500/70 border-t border-emerald-500/10 pt-1.5 w-full">
             STR: {(steer * 60).toFixed(0)}°
          </div>
       </div>

       {/* 4. RIGHT MARGIN: ACTUATOR ELEVATION COLUMN */}
       <div className="absolute right-8 top-1/5 bottom-1/5 w-24 bg-[#050907]/85 border border-emerald-500/20 backdrop-blur-xl p-3 flex flex-col items-center justify-between text-[10px] text-emerald-400 rounded-[4px] pointer-events-auto shadow-[0_8px_32px_rgba(0,0,0,0.5)] relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-emerald-500/10 via-emerald-400/80 to-emerald-500/10" />
          <div className="text-[8px] font-bold text-emerald-500/50 uppercase text-center border-b border-emerald-500/10 pb-1.5 w-full tracking-wider font-display text-white">FORK MAST</div>

          {/* Elevation Slider Scale indicator */}
          <div className="flex-1 w-full relative h-32 flex justify-center my-4 overflow-hidden">
             <div className="w-[4px] bg-zinc-950 rounded-full h-full relative border border-emerald-500/10">
                {/* Active height fill */}
                <div 
                   className="absolute bottom-0 left-0 right-0 bg-emerald-400 rounded-full transition-all shadow-[0_0_8px_rgba(52,211,153,0.5)]"
                   style={{ height: `${(mastHeight / 3.22) * 100}%` }}
                />
             </div>
             <div className="absolute right-1 top-0 bottom-0 flex flex-col justify-between text-[8px] text-emerald-500/40 font-mono">
                <span>3.2M</span>
                <span>2.0M</span>
                <span>1.0M</span>
                <span>0.0M</span>
             </div>
             
             {/* Floating marker pointer */}
             <div 
                className="absolute left-[3px] border border-emerald-500/30 w-11 h-5 bg-zinc-950/90 text-[8px] flex items-center justify-center rounded-[2px] font-bold text-white shadow-lg"
                style={{ bottom: `calc(${(mastHeight / 3.22) * 100}% - 10px)` }}
              >
                  {mastHeight.toFixed(2)}M
              </div>
          </div>

          {/* Interactive Rig Buttons */}
          <div className="flex flex-col gap-1.5 w-full text-[9px] uppercase font-bold text-center">
             <button
                onMouseDown={() => { globalState.buttonMastUp = true; triggerHaptic(); }}
                onMouseUp={() => { globalState.buttonMastUp = false; }}
                onMouseLeave={() => { globalState.buttonMastUp = false; }}
                className="bg-emerald-950/20 hover:bg-emerald-950/50 border border-emerald-800/40 hover:border-emerald-500/60 py-1 rounded-[3px] text-emerald-300 active:bg-emerald-500 active:text-black transition-all cursor-pointer text-center"
             >
                ▲ RAISE (Q)
             </button>
             <button
                onMouseDown={() => { globalState.buttonMastDown = true; triggerHaptic(); }}
                onMouseUp={() => { globalState.buttonMastDown = false; }}
                onMouseLeave={() => { globalState.buttonMastDown = false; }}
                className="bg-emerald-950/20 hover:bg-emerald-950/50 border border-emerald-800/40 hover:border-emerald-500/60 py-1 rounded-[3px] text-emerald-300 active:bg-emerald-500 active:text-black transition-all cursor-pointer text-center"
             >
                ▼ LOWER (E)
             </button>
             <button
                onClick={() => {
                  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
                  triggerHaptic();
                }}
                className={`py-1 rounded-[3px] border mt-1 font-bold tracking-wider transition-all cursor-pointer text-center ${hasPayload ? 'bg-red-950/40 hover:bg-red-950/60 text-red-400 border-red-500/40' : 'bg-emerald-950/20 hover:bg-emerald-950/50 text-emerald-300 border-emerald-600/40 hover:border-emerald-400'}`}
             >
                {hasPayload ? "▼ DROP" : "▲ GRIP"}
             </button>
          </div>
       </div>

       {/* 5. BOTTOM CARGO HUD */}
       <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-4 bg-[#050907]/85 border border-emerald-500/20 p-3 px-5 rounded-[4px] backdrop-blur-xl shadow-[0_8px_32px_rgba(0,0,0,0.5)] relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-emerald-500/10 via-emerald-400/80 to-emerald-500/10" />
          <div className="text-[10px] uppercase text-emerald-500/50 flex items-center gap-1.5 font-display font-medium tracking-wider">
             <Activity className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
             <span>Active Payload:</span>
          </div>
          <span className={`text-xs font-bold uppercase tracking-wider ${hasPayload ? "text-amber-400 animate-pulse" : "text-emerald-400"}`}>
             {hasPayload ? `[ CARGO DETECTED : ${payloadName} ]` : "NO DIRECT LOAD ENGAGED"}
          </span>
       </div>
    </div>
  );
}

import { Component, ErrorInfo } from "react";

class ErrorBoundary extends Component<{children: React.ReactNode}, {hasError: boolean, error: Error | null}> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("ErrorBoundary caught:", error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 20, color: 'red', background: 'black', fontFamily: 'monospace', height: '100vh', width: '100vw', zIndex: 9999, position: 'relative' }}>
          <h2>React Rendering Error</h2>
          <pre>{this.state.error?.toString()}</pre>
          <pre>{this.state.error?.stack}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

function PostProcessing() {
  const { gl } = useThree();
  const [isPresenting, setIsPresenting] = useState(false);

  useEffect(() => {
    const onSessionStart = () => setIsPresenting(true);
    const onSessionEnd = () => setIsPresenting(false);

    gl.xr.addEventListener("sessionstart", onSessionStart);
    gl.xr.addEventListener("sessionend", onSessionEnd);

    // Initial check
    setIsPresenting(gl.xr.isPresenting);

    return () => {
      gl.xr.removeEventListener("sessionstart", onSessionStart);
      gl.xr.removeEventListener("sessionend", onSessionEnd);
    };
  }, [gl.xr]);

  if (isPresenting) return null;

  return (
    <EffectComposer multisampling={4}>
      <N8AO aoRadius={2.0} intensity={2.0} distanceFalloff={0.2} color="black" />
      <Bloom luminanceThreshold={1.2} mipmapBlur intensity={0.8} />
      <HueSaturation saturation={0.1} />
      <BrightnessContrast contrast={0.05} />
      <Vignette eskil={false} offset={0.15} darkness={0.7} />
      <ToneMapping adaptive /> 
    </EffectComposer>
  );
}

export default function AppWrapper() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

function App() {
  const { inputRef, isConnected, connect, error } = useSerial();
  const getMergedInput = useKeyboard(inputRef);
  const controlsRef = useRef<any>(null);
  const [, setTriggerRender] = useState(0); // Used to force React render when mode changes
  const prevThumbstickClick = useRef(false);
  const [systemTime, setSystemTime] = useState("");
  const [vrError, setVrError] = useState<string | null>(null);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setSystemTime(now.toLocaleTimeString("en-US", { hour12: false }));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const activeView = globalState.activeView;

  const getXrAwareInput = () => {
    let baseInput = getMergedInput();
    const session = xrStore.getState().session;

    // Interactive Buttons logic fallback
    if (globalState.buttonMastUp) {
      baseInput.mastUp = 1;
      baseInput.mastDown = 0;
    }
    if (globalState.buttonMastDown) {
      baseInput.mastDown = 1;
      baseInput.mastUp = 0;
    }
    if (globalState.buttonSpace) {
      baseInput.action = 1;
    }

    if (session) {
      const inputSources = session.inputSources;
      if (inputSources) {
        let isThumbstickPressedNow = false;

        for (const source of inputSources) {
          if (source.gamepad) {
            // Check Action button (Grip, A/X, or B/Y) on both controllers
            if (
              (source.gamepad.buttons[1] &&
                source.gamepad.buttons[1].pressed) || // Grip (usually index 1)
              (source.gamepad.buttons[4] &&
                source.gamepad.buttons[4].pressed) || // A / X
              (source.gamepad.buttons[5] && source.gamepad.buttons[5].pressed) // B / Y
            ) {
              baseInput.action = 1;
              if (Math.random() < 0.1) {
                triggerHaptic(0.8, 30, { context: "button_press" });
              }
            }

            // Check Thumbstick click for Swarm Possession toggle (button 3)
            if (source.gamepad.buttons[3] && source.gamepad.buttons[3].pressed) {
              isThumbstickPressedNow = true;
            }

            // Analog trigger (button 0) for proportional mast control
            const triggerValue = source.gamepad.buttons[0]?.value || 0;

            // Quest 3 / standard VR controllers
            // Right controller
            if (source.handedness === "right") {
              if (triggerValue > 0.05) {
                baseInput.mastUp = triggerValue;
                if (Math.random() < 0.1) {
                  triggerHaptic(0.3 * triggerValue, 10, {
                    waveform: "pulse",
                    frequency: 10,
                  });
                }
              }

              // thumbstick Y for drive (axis 3 or 1)
              const yAxis =
                source.gamepad.axes.length > 3
                  ? source.gamepad.axes[3]
                  : source.gamepad.axes[1];
              if (Math.abs(yAxis) > 0.1) {
                baseInput.drive = -yAxis;
                if (Math.random() < 0.2)
                  triggerHaptic(0.2, 5, { waveform: "constant" }); // Light continuous vibration
              }
              // thumbstick X for steer (axis 2 or 0)
              const xAxis =
                source.gamepad.axes.length > 2
                  ? source.gamepad.axes[2]
                  : source.gamepad.axes[0];
              if (Math.abs(xAxis) > 0.1) {
                baseInput.steer = xAxis;
                if (Math.random() < 0.2)
                  triggerHaptic(0.2, 5, { waveform: "constant" }); // Light continuous vibration
              }
            }
            // Left controller
            if (source.handedness === "left") {
              if (triggerValue > 0.05) {
                baseInput.mastDown = triggerValue;
                if (Math.random() < 0.1) {
                  triggerHaptic(0.3 * triggerValue, 10, {
                    waveform: "pulse",
                    frequency: 10,
                  });
                }
              }
            }
          }
        }

        if (isThumbstickPressedNow && !prevThumbstickClick.current) {
          if (globalState.activeView === "robot") {
            setNormalView("forklift");
          } else {
            setNormalView("robot");
          }
        }
        prevThumbstickClick.current = isThumbstickPressedNow;
      }
    }

    if (globalState.manualSteer !== null) {
      baseInput.steer = globalState.manualSteer;
    }
    if (globalState.manualDrive !== null) {
      baseInput.drive = globalState.manualDrive;
    }
    if (globalState.manualMast !== null) {
      if (globalState.manualMast > 0) {
        baseInput.mastUp = globalState.manualMast;
        baseInput.mastDown = 0;
      } else {
        baseInput.mastDown = -globalState.manualMast;
        baseInput.mastUp = 0;
      }
    }

    if (globalState.activeView === "robot") {
      globalState.robotInputDrive = baseInput.drive;
      globalState.robotInputSteer = baseInput.steer;
      // return 0 for forklift
      return {
        drive: 0,
        steer: 0,
        mastUp: 0,
        mastDown: 0,
        action: baseInput.action,
        isConnected: baseInput.isConnected,
      };
    } else {
      globalState.robotInputDrive = 0;
      globalState.robotInputSteer = 0;
      return baseInput;
    }
  };

  const enterVR = (view: "forklift" | "robot" | "forkliftOperator" | "human") => {
    // Call enterVR immediately to not lose the user gesture token
    setVrError(null);

    const handleNoXr = (errorMsg: string) => {
      setVrError(`VR LINK REJECTED: ${errorMsg.toUpperCase()}`);
      // Auto-clear after 6 seconds
      setTimeout(() => {
        setVrError(current => (current && current.includes(errorMsg.toUpperCase()) ? null : current));
      }, 6000);
    };

    if (!navigator || !navigator.xr) {
      handleNoXr("WebXR is not supported in this browser. Please use a compatible browser.");
    } else {
      // Check session support first to avoid throwing in requestSession
      navigator.xr.isSessionSupported("immersive-vr").then((supported) => {
        if (!supported) {
          handleNoXr("WebXR Device Not Found. Please connect a compatible VR headset or use a WebXR emulator.");
        } else {
          xrStore.enterVR().catch((e: any) => {
            console.warn("Failed to enter VR", e);
            let errorMsg = e?.message || "Unknown error";
            if (errorMsg.includes("No XR hardware found") || errorMsg.includes("No devices found")) {
              errorMsg = "WebXR Device Not Found. Please connect a compatible VR headset or use a WebXR emulator.";
            }
            handleNoXr(errorMsg);
          });
        }
      }).catch((e) => {
        console.warn("WebXR support check failed", e);
        // Fallback to calling enterVR directly if isSessionSupported throws or is not allowed in iframe
        xrStore.enterVR().catch((e: any) => {
          console.warn("Failed to enter VR", e);
          let errorMsg = e?.message || "Unknown error";
          if (errorMsg.includes("No XR hardware found") || errorMsg.includes("No devices found")) {
            errorMsg = "WebXR Device Not Found. Please connect a compatible VR headset or use a WebXR emulator.";
          }
          handleNoXr(errorMsg);
        });
      });
    }

    if (view === "robot") {
      let nearestDist = Infinity;
      let nearestIdx = 0;
      let camPos = new THREE.Vector3();
      if (controlsRef.current && controlsRef.current.object) {
        camPos.copy(controlsRef.current.object.position);
      }

      globalState.robotPositions.forEach((pos, idx) => {
        if (!pos) return;
        const dist = pos.distanceTo(camPos);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestIdx = idx;
        }
      });
      globalState.activeRobotIndex = nearestIdx;
    }
    globalState.activeView = view;
    setTriggerRender((prev) => prev + 1);
  };

  const setNormalView = (view: "orbit" | "forklift" | "robot" | "human" | "forkliftExterior", specificRobotIndex?: number) => {
    if (view === "robot") {
      if (specificRobotIndex !== undefined) {
        globalState.activeRobotIndex = specificRobotIndex;
      } else {
        let nearestDist = Infinity;
        let nearestIdx = 0;
        let camPos = new THREE.Vector3();
        if (controlsRef.current && controlsRef.current.object) {
          camPos.copy(controlsRef.current.object.position);
        }

        globalState.robotPositions.forEach((pos, idx) => {
          if (!pos) return;
          const dist = pos.distanceTo(camPos);
          if (dist < nearestDist) {
            nearestDist = dist;
            nearestIdx = idx;
          }
        });
        globalState.activeRobotIndex = nearestIdx;
      }
    }
    globalState.activeView = view;
    setTriggerRender((prev) => prev + 1);
  };

  useEffect(() => {
    const handleVrMenuAction = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail.action === 'toggle-robot') {
        setNormalView('robot', customEvent.detail.index);
      } else if (customEvent.detail.action === 'toggle-orbit') {
        setNormalView('orbit');
      }
    };
    
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.repeat) return;
      if (e.key === '1') setNormalView('orbit');
      if (e.key === '2') setNormalView('forklift');
      if (e.key === '3') setNormalView('robot');
      
      if (globalState.activeView === 'robot') {
        if (e.key === 'Tab') {
          e.preventDefault();
          if (e.shiftKey) {
            globalState.activeRobotIndex = (globalState.activeRobotIndex - 1 + 5) % 5;
          } else {
            globalState.activeRobotIndex = (globalState.activeRobotIndex + 1) % 5;
          }
        }
      }
    };

    window.addEventListener('vr-menu-action', handleVrMenuAction);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('vr-menu-action', handleVrMenuAction);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const toggleLights = () => {
    globalState.lightsOn = !globalState.lightsOn;
    setTriggerRender((prev) => prev + 1);
  };

  return (
    <div className="flex flex-col w-full h-screen bg-[#050608] text-[#ededed] font-sans overflow-hidden select-none">
      {/* Top Banner / Command Center Header */}
      <div className="flex items-center justify-between p-4 px-6 border-b border-white/5 bg-[#080c10]/80 backdrop-blur-md shadow-[0_4px_24px_rgba(0,0,0,0.4)] z-10 relative">
        <div className="flex items-center gap-4">
          <div className="p-2.5 bg-zinc-900/60 rounded-[4px] border border-zinc-500/10 flex items-center justify-center">
            <Activity className="w-5 h-5 text-emerald-400 animate-pulse" />
          </div>
          <div>
            <h1 className="text-sm font-display font-bold tracking-[0.2em] text-white">
              AXIS 2030 // COGNITIVE TWIN
            </h1>
            <div className="flex items-center gap-2 mt-0.5 font-mono text-[9px] text-zinc-500 uppercase tracking-widest">
              <span>FACILITY ID: LOMBARDY_O45</span>
              <span className="text-zinc-700">|</span>
              <span className="text-emerald-400/80">SYSTEM ACTIVE ({systemTime || "12:00:00"})</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Daylight Selector */}
          <button
            onClick={toggleLights}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-[4px] border text-[10px] uppercase tracking-wider font-mono transition-all duration-300 cursor-pointer ${
              globalState.lightsOn
                ? "bg-zinc-850 border-zinc-750 text-amber-400 hover:bg-zinc-805 hover:text-amber-300"
                : "bg-white/5 border-white/5 text-zinc-400 hover:bg-white/10 hover:text-white"
            }`}
          >
            {globalState.lightsOn ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400 animate-[spin_10s_linear_infinite]" />
                <span>Simulated Daylight</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-zinc-400" />
                <span>Dark Factory</span>
              </>
            )}
          </button>

          {/* Controls indicators panel */}
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-white/5 rounded-[4px] border border-white/5 text-[10px] font-mono text-zinc-400">
            <Keyboard className="w-3.5 h-3.5 text-zinc-500" />
            <span>WASD · Q/E · SPACE</span>
          </div>

          {/* Serial Link Hardware Link */}
          <button
            onClick={connect}
            disabled={isConnected}
            className={`flex items-center gap-2 px-4 py-1.5 text-[10px] font-mono uppercase tracking-wider rounded-[4px] transition-all duration-300 border cursor-pointer relative ${
              isConnected
                ? "bg-[#0b1b13] border-emerald-500/30 text-emerald-400 font-bold"
                : "bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-700"
            }`}
          >
            {isConnected && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
            )}
            <Plug className={`w-3.5 h-3.5 ${isConnected ? 'text-emerald-400' : 'text-zinc-400'}`} />
            {isConnected ? "HARDWARE ONLINE" : "LINK HARDWARE"}
          </button>
        </div>
      </div>

      {error && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-red-950/50 text-red-400 px-4 py-2.5 rounded-[4px] border border-red-900/50 font-mono text-xs">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}

      {/* 3D Canvas */}
      <div className="flex-1 relative cursor-crosshair">
        <Canvas shadows camera={{ position: [-12, 12, -12], fov: 45 }}>
          <XR store={xrStore}>
            <PlayerRig controlsRef={controlsRef} />
            <color
              attach="background"
              args={[globalState.lightsOn ? "#e2e8f0" : "#030303"]}
            />
            <Suspense fallback={null}>
              <VrHandMenu />
              <Physics>
                <Warehouse lightsOn={globalState.lightsOn} />
                <Forklift
                  getInput={getXrAwareInput}
                  lightsOn={globalState.lightsOn}
                />
              </Physics>

              {/* Neural Immersive Link / LiDAR Visuals */}
            </Suspense>

            <OrbitControls
              ref={controlsRef}
              makeDefault
              minPolarAngle={0}
              maxPolarAngle={Math.PI / 2 - 0.05}
            />

            <PostProcessing />
          </XR>
        </Canvas>

        {/* Overlay Instructions for connection */}
        {!isConnected && activeView !== "robot" && (
          <div className="absolute bottom-6 right-6 z-20 pointer-events-none">
            <div className="bg-emerald-950/40 backdrop-blur-md p-4 rounded-[2px] border border-emerald-500/30 text-xs font-mono max-w-sm shadow-[0_0_15px_rgba(16,185,129,0.1)]">
              <div className="flex items-center gap-3 mb-3 border-b border-emerald-500/20 pb-2">
                <div className="p-1 bg-emerald-500/20 text-emerald-400 rounded-sm">
                  <Plug className="w-3.5 h-3.5" />
                </div>
                <h3 className="font-bold text-emerald-400 tracking-widest uppercase">
                  Awaiting Telemetry
                </h3>
              </div>
              <p className="text-emerald-300/70 leading-relaxed mb-3 text-[10px]">
                Connect physical control rig via Web Serial for 1:1
                teleoperation. Falls back to simulated inputs.
              </p>
              <div className="bg-black/60 p-2 rounded-sm border border-emerald-900/50 text-[9px] text-emerald-500/80">
                <div className="flex justify-between border-b border-emerald-900/50 pb-1 mb-1">
                  <span className="uppercase">Protocol Rate</span>
                  <span className="text-emerald-400">115200 BAUD</span>
                </div>
                <div className="flex justify-between">
                  <span className="uppercase">Vector Frame</span>
                  <span className="text-emerald-400/60">DRV,STR,MST_U,MST_D</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Dynamic Posession HUD Overlay */}
        {activeView === "robot" && (
           <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-8 overflow-hidden font-mono" style={{ filter: 'hue-rotate(180deg)' }}>
             {/* Reticle / Vignette Frame - Blueish hue for robots */}
             <div className="absolute inset-0 border-[1px] border-cyan-500/10 m-4 rounded-sm" />
             <div className="absolute inset-0 bg-cyan-900/10 opacity-20 pointer-events-none" />
             
             {/* Scanlines effect overlay */}
             <div className="absolute inset-0 opacity-10 bg-[linear-gradient(transparent_50%,rgba(0,0,0,0.5)_50%)] bg-[length:100%_4px] pointer-events-none" />

             <div className="absolute top-4 left-4 w-12 h-12 border-t-2 border-l-2 border-cyan-500/50" />
             <div className="absolute top-4 right-4 w-12 h-12 border-t-2 border-r-2 border-cyan-500/50" />
             <div className="absolute bottom-4 left-4 w-12 h-12 border-b-2 border-l-2 border-cyan-500/50" />
             <div className="absolute bottom-4 right-4 w-12 h-12 border-b-2 border-r-2 border-cyan-500/50" />
             
             {/* Top Bar */}
             <div className="flex justify-between items-start text-cyan-500">
               <div className="flex items-center gap-2">
                 <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                 <span className="text-xs uppercase tracking-widest font-bold">SWARM UNIT {globalState.activeRobotIndex + 1}</span>
               </div>
               <div className="text-right">
                 <div className="text-[10px] tracking-[0.2em] opacity-60">LINK_ID</div>
                 <div className="text-sm border-b border-cyan-500/30 pb-1">BOTA-{Math.random().toString(36).substr(2, 4).toUpperCase()}</div>
               </div>
             </div>

             {/* Center Crosshair and Targeting Info */}
             <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
                 <div className="w-48 h-48 opacity-40 relative flex justify-center items-center">
                   <div className="w-full h-[1px] bg-cyan-500/80" />
                   <div className="h-full w-[1px] bg-cyan-500/80 absolute" />
                   <div className="w-12 h-12 border-2 border-cyan-500/50 rounded-sm absolute animate-[spin_4s_linear_infinite]" />
                   {/* Corners of targeting rect */}
                   <div className="absolute top-1/4 left-1/4 w-3 h-3 border-t border-l border-cyan-400" />
                   <div className="absolute top-1/4 right-1/4 w-3 h-3 border-t border-r border-cyan-400" />
                   <div className="absolute bottom-1/4 left-1/4 w-3 h-3 border-b border-l border-cyan-400" />
                   <div className="absolute bottom-1/4 right-1/4 w-3 h-3 border-b border-r border-cyan-400" />
                 </div>
                 <div className="mt-4 bg-cyan-900/60 border border-cyan-500/30 px-3 py-1 text-[10px] text-cyan-300 backdrop-blur-sm uppercase tracking-widest">
                    TARGET LOCK: <span className={Math.random() > 0.5 ? "text-cyan-400" : "text-amber-400"}> {Math.random() > 0.5 ? "ACQUIRED" : "SEARCHING"}</span>
                 </div>
             </div>
             
             {/* Bottom Data Streams */}
             <div className="flex justify-between items-end text-cyan-500/80">
                <div className="flex flex-col gap-1 text-[10px]">
                   <div className="opacity-60 mb-1">SENSOR DATA</div>
                   <div className="flex gap-4"><span>LIDAR</span><span className="text-cyan-300">ACTIVE</span></div>
                   <div className="flex gap-4"><span>SONAR</span><span className="text-cyan-300">PASSIVE</span></div>
                   <div className="flex gap-4"><span>TEMP</span><span className="text-cyan-300">34°C</span></div>
                   
                   <div className="mt-4 pointer-events-auto w-40">
                     <select
                       className="bg-cyan-900/60 border border-cyan-500/50 text-cyan-300 text-[10px] w-full p-2 outline-none uppercase tracking-widest cursor-pointer hover:bg-cyan-800/60 transition-colors"
                       value={globalState.robotBehaviors[globalState.activeRobotIndex] || "patrol"}
                       onChange={(e) => {
                         globalState.robotBehaviors[globalState.activeRobotIndex] = e.target.value as any;
                         setTriggerRender((p) => p + 1);
                       }}
                     >
                       <option value="patrol">BEHAVIOR: PATROL</option>
                       <option value="idle">BEHAVIOR: IDLE</option>
                       <option value="goto">BEHAVIOR: FOLLOW MESH</option>
                       <option value="pickup">BEHAVIOR: PICKUP ITEM</option>
                     </select>
                   </div>
                </div>
                
                <div className="flex flex-col text-right gap-1 text-[10px]">
                   <div className="opacity-60 mb-1">LOCALIZATION</div>
                   <div className="flex justify-end gap-4"><span>POS_X</span><span className="text-cyan-300 font-bold w-12">{globalState.robotPositions[globalState.activeRobotIndex]?.x?.toFixed(2) || '0.00'}</span></div>
                   <div className="flex justify-end gap-4"><span>POS_Z</span><span className="text-cyan-300 font-bold w-12">{globalState.robotPositions[globalState.activeRobotIndex]?.z?.toFixed(2) || '0.00'}</span></div>
                </div>
             </div>
           </div>
        )}

        {/* View Controls Overlay */}
        <div className="absolute bottom-6 left-6 z-20 flex flex-col gap-4 pointer-events-auto w-72">
          <div className="bg-emerald-950/25 border border-emerald-500/30 backdrop-blur-md p-5 rounded-[6px] flex flex-col gap-5 font-mono shadow-[0_8px_32px_rgba(0,0,0,0.5)]">
            <div>
              <div className="text-[10px] text-emerald-400 font-bold uppercase tracking-[0.2em] mb-3.5 flex items-center gap-2">
                <div className="w-[3px] h-3.5 bg-emerald-500" />
                SPATIAL LENS
              </div>
              <div className="flex flex-col gap-1 text-[11px]">
                <button
                  onClick={() => setNormalView("orbit")}
                  className={`w-full px-4 py-2.5 text-left rounded-[6px] text-[10px] font-bold tracking-widest uppercase transition-all duration-200 cursor-pointer border ${
                    globalState.activeView === "orbit"
                      ? "bg-emerald-950/40 text-emerald-300 border-emerald-500/40 shadow-[0_2px_10px_rgba(52,211,153,0.15)]"
                      : "bg-transparent text-emerald-500/60 border-transparent hover:text-emerald-400 hover:bg-emerald-950/15"
                  }`}
                >
                  [1] GOD MODE ORBIT
                </button>
                <button
                  onClick={() => setNormalView("forklift")}
                  className={`w-full px-4 py-2.5 text-left rounded-[6px] text-[10px] font-bold tracking-widest uppercase transition-all duration-200 cursor-pointer border ${
                    globalState.activeView === "forklift"
                      ? "bg-emerald-950/40 text-emerald-300 border-emerald-500/40 shadow-[0_2px_10px_rgba(52,211,153,0.15)]"
                      : "bg-transparent text-emerald-500/60 border-transparent hover:text-emerald-400 hover:bg-emerald-950/15"
                  }`}
                >
                  [2] COCKPIT VIEW
                </button>
                <button
                  onClick={() => setNormalView("forkliftExterior")}
                  className={`w-full px-4 py-2.5 text-left rounded-[6px] text-[10px] font-bold tracking-widest uppercase transition-all duration-200 cursor-pointer border ${
                    globalState.activeView === "forkliftExterior"
                      ? "bg-emerald-950/40 text-emerald-300 border-emerald-500/40 shadow-[0_2px_10px_rgba(52,211,153,0.15)]"
                      : "bg-transparent text-emerald-500/60 border-transparent hover:text-emerald-400 hover:bg-emerald-950/15"
                  }`}
                >
                  [3] EXTERIOR CAMERA
                </button>
                <button
                  onClick={() => setNormalView("robot")}
                  className={`w-full px-4 py-2.5 text-left rounded-[6px] text-[10px] font-bold tracking-widest uppercase transition-all duration-200 cursor-pointer border ${
                    globalState.activeView === "robot"
                      ? "bg-emerald-950/40 text-emerald-300 border-emerald-500/40 shadow-[0_2px_10px_rgba(52,211,153,0.15)]"
                      : "bg-transparent text-emerald-500/60 border-transparent hover:text-emerald-400 hover:bg-emerald-950/15"
                  }`}
                >
                  [4] SWARM POSSESSION
                </button>
              </div>
            </div>

            <div className="h-px bg-emerald-500/15" />

            <div>
              <div className="text-[10px] text-emerald-400 font-bold uppercase tracking-[0.2em] mb-3.5 flex items-center gap-2">
                <div className="w-[3px] h-3.5 bg-emerald-500" />
                HMI / INPUTS
              </div>
              <div className="flex flex-col gap-2 text-[10px] tracking-widest pl-1 font-mono">
                <div className="flex justify-between items-center">
                   <span className="text-emerald-500/60">DRIVE</span>
                   <span className="text-emerald-400 font-bold">W/S</span>
                </div>
                <div className="flex justify-between items-center">
                   <span className="text-emerald-500/60">STEER</span>
                   <span className="text-emerald-400 font-bold">A/D</span>
                </div>
                <div className="flex justify-between items-center">
                   <span className="text-emerald-500/60">MAST</span>
                   <span className="text-emerald-400 font-bold">Q/E</span>
                </div>
                <div className="flex justify-between items-center">
                   <span className="text-emerald-500/60">GRIP</span>
                   <span className="text-emerald-400 font-bold">SPACE</span>
                </div>
                <div className="flex justify-between items-center">
                   <span className="text-emerald-500/60">CYCLE BOT</span>
                   <span className="text-emerald-400 font-bold">TAB</span>
                </div>
              </div>
            </div>

            <div className="h-px bg-emerald-500/15" />

            <div>
              <div className="text-[10px] text-emerald-400 font-bold uppercase tracking-[0.2em] mb-3.5 flex items-center gap-2">
                <div className="w-[3px] h-3.5 bg-emerald-500" />
                NEURAL IMMERSIVE
              </div>
              <div className="flex flex-col gap-2">
                <button
                  onClick={() => enterVR("forklift")}
                  className="w-full flex items-center gap-3 px-4 py-2.5 bg-transparent hover:bg-emerald-950/20 text-emerald-400/80 rounded-[6px] border border-emerald-500/15 hover:border-emerald-500/30 transition-all duration-200 cursor-pointer text-left font-mono text-[10px] font-bold"
                >
                  <Glasses className="w-4 h-4 text-emerald-400" />
                  <span>Engage VR (Cab)</span>
                </button>
                <button
                  onClick={() => enterVR("forkliftOperator")}
                  className="w-full flex items-center gap-3 px-4 py-2.5 bg-transparent hover:bg-emerald-950/20 text-emerald-400/80 rounded-[6px] border border-emerald-500/15 hover:border-emerald-500/30 transition-all duration-200 cursor-pointer text-left font-mono text-[10px] font-bold"
                >
                  <Glasses className="w-4 h-4 text-emerald-400" />
                  <span>Engage VR (Stand)</span>
                </button>
                <button
                  onClick={() => enterVR("robot")}
                  className="w-full flex items-center gap-3 px-4 py-2.5 bg-transparent hover:bg-emerald-950/20 text-emerald-400/80 rounded-[6px] border border-emerald-500/15 hover:border-emerald-500/30 transition-all duration-200 cursor-pointer text-left font-mono text-[10px] font-bold"
                >
                  <Glasses className="w-4 h-4 text-emerald-400" />
                  <span>Swarm Possession</span>
                </button>
                <button
                  onClick={() => enterVR("human")}
                  className="w-full flex items-center gap-3 px-4 py-2.5 bg-transparent hover:bg-emerald-950/20 text-emerald-400/80 rounded-[6px] border border-emerald-500/15 hover:border-emerald-500/30 transition-all duration-200 cursor-pointer text-left font-mono text-[10px] font-bold"
                >
                  <Glasses className="w-4 h-4 text-emerald-400" />
                  <span>Engage VR (Human)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      {activeView === "orbit" && <SwarmTerminal />}
      {(activeView === "forklift" || activeView === "forkliftOperator" || activeView === "forkliftExterior") && <TeleopHUDOverlay />}

      {vrError && (
        <div className="absolute top-28 left-1/2 -translate-x-1/2 z-50 pointer-events-auto">
          <div className="bg-[#140808]/95 border border-red-500/50 backdrop-blur-md p-4 rounded-[4px] shadow-[0_8px_32px_rgba(239,68,68,0.25)] max-w-sm text-center flex flex-col items-center gap-2 relative">
            <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-red-600 via-red-400 to-red-600" />
            <div className="flex items-center gap-2 text-red-400 font-mono font-bold text-[10px] uppercase tracking-[0.15em]">
              <AlertCircle className="w-4 h-4 animate-pulse text-red-500" />
              <span>LINK REJECTION DETECTED</span>
            </div>
            <p className="text-red-200/90 font-mono text-[9px] leading-relaxed uppercase select-all tracking-wider">
              {vrError}
            </p>
            <button
              onClick={() => setVrError(null)}
              className="mt-1.5 text-[8px] font-bold tracking-widest bg-red-950/40 hover:bg-red-900/40 text-red-400 border border-red-500/30 px-3 py-1 rounded-[2px] transition-all duration-200 cursor-pointer"
            >
              DISMISS SYSTEM WARNING
            </button>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
