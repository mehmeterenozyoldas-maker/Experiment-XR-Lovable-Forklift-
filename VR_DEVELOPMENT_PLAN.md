# VR Forklift Simulator: Horizon XR interaction Design & Development Plan

This document serves as the architectural design log and developmental blueprint for implementing native **WebXR and VR capabilities** in the Forklift Simulator. It aligns our design system with modern immersive performance targets and interaction frameworks outlined by Meta Horizon.

### Primary References:
- **Meta Horizon Design Framework**: [https://developers.meta.com/horizon/design/](https://developers.meta.com/horizon/design/)
- **Meta Horizon WebXR Development**: [https://developers.meta.com/horizon/develop/web/](https://developers.meta.com/horizon/develop/web/)

---

## 1. Interaction Philosophy & Core Design Pillar

Our fundamental design constraint is translating a high-fidelity desktop forklift simulation with robust physics into a comfortable, deeply immersive, and tactile VR simulation experience.

### A. The "Cockpit Paradigm" for Vestibular Comfort
Meta Horizon's design guidelines emphasize reducing motion sickness caused by vestibular/visual mismatch (when the visual camera accelerates while the user is physically stationary). 
- **Fixed Physical Frame**: The forklift chassis, cab pillars, and ceiling cage serve as a constant *visual anchor*. This heavily stabilizes the user’s sensory system during movement.
- **Dynamic Vignette/Tunnel Vision**: During rapid forward torque, braking, or sharp rear-wheel pivots, a subtle dark vignette will choke the user's peripheral field-of-view (FOVs) to compress high-frequency optical flow.
- **Locomotion Mechanics**:
  - **Drive Control**: Gentle, non-linear analog acceleration curve rather than stepping keys.
  - **Camera Steering**: Rotations are rigidly aligned to the forklift's physical carriage, with an optional comfort *snap-turn* toggle (15/30 degree jumps) when viewing the world on foot.

### B. Dual Hand Interaction Models (Controllers & Hand Tracking)
To ensure accessibility, the simulator supports both standard Meta Quest or Horizon touch controllers (Standard model) and native optical Meta Quest Hand Tracking (Tactile mode).

```
 ┌────────────────────────────────────────────────────────────────────────┐
 │                      Dual Immersive Interaction                        │
 └───────────────────┬────────────────────────────────┬───────────────────┘
                     ▼                                ▼
        [1. Physical Hand Tracking]       [2. Touch Controller Mode]
        - Optical skeletal skeleton       - Grip buttons for levers
        - Pinch gestures for levers       - Analog joysticks for drive
        - Wheel physical grab/turn        - Haptic feedback pulses
```

---

## 2. Core Immersive System Architecture

### A. The Industrial Cockpit Layout (Ergonomics Zone)
Following physical ergonomic limits inside a VR dome:
- **Optimal Interactive Arc**: All levers and UI control anchors are placed between **0.45m and 0.7m** from the pilot's center-eye point. This sits inside the "Optimal Reach Zone" to prevent shoulder fatigue.
- **Safety Horizon**: The principal HUD is angled inward at **15° tilted upwards** and resides at a visual focus plane of exactly **1.5 meters** to eliminate accommodation-vergence conflict.

| Interaction Element | Placement Vector (Local) | Interaction Type | Gesture / Bind |
| :--- | :--- | :--- | :--- |
| **Steering Wheel** | `[ -0.2, -0.2, 0.45 ]` | Grasp & Orbit Pivot | Hold Grab & Turn (Left/Right) |
| **Lift Lever** | `[ 0.35, -0.22, 0.45 ]` | Direct Linear Axis | Drag Up/Down (Y-Axis) |
| **Tilt Lever** | `[ 0.42, -0.22, 0.45 ]` | Direct Linear Axis | Drag Forward/Backward (Z-Axis) |
| **Gear/Direction Shifter** | `[ -0.4, -0.2, 0.4 ]` | Step Toggle | Push Forward (FWD) / Pull Back (REV) |
| **HUD Console** | `[ 0.0, 0.1, 0.55 ]` | Diegetic Canvas | Spatial Glance / Cast Ray Pointer |

---

## 3. WebXR Implementation Roadmap (React Three Fiber)

Implementing full immersive compatibility is broken down into structured technical milestones:

### Phase 1: WebXR Session Setup & Camera Hijacking
Introduce standard scene wraps to boot our canvas in virtual reality:
1. Integrate the latest WebXR hooks from `@react-three/xr`.
2. Wrap the core simulation root inside an `<XRStore>`-managed `<XR>` state loop.
3. Replace traditional pointer/camera orbits with automatic stereoscopic rendering:
   ```tsx
   import { XR, createXRStore } from '@react-three/xr';
   
   const store = createXRStore({
     hand: { grab: true },
     controller: { grab: true },
     modes: ['immersive-vr']
   });
   ```

### Phase 2: Dual Driving Controls & Hand Rigging
Ensure physical contact maps straight to the forklift physics engine:
1. **Interactive Steering Wheel**: Apply angular physical drag calculations. When a controller/hand enters the bounding cylinder of the wheel to trigger the *grab* state, map parent relative spatial angles straight to `globalState.inputSteer`.
2. **Dynamic Levers**: Configure one-dimensional linear constraints on custom lever visual assemblies to pipe values straight into the mast hoist controls.
3. **Proprioceptive Cabin Haptics**: Trigger tiny high-frequency vibration signals (e.g. `pulse(0.2, 50)`) via the controller Gamepad API whenever levers lock, tyres lose traction, or forklift bumpers collide with storage shelves.

### Phase 3: Spatial Diegetic Soundscape (Web Audio API)
Enhance acoustic spatialization and structural material awareness:
1. Hook our existing physical engine sound synthesis straight to sub-nodes of dynamic three-dimensional `THREE.AudioListener` and `THREE.PositionalAudio`.
2. Bind engine hum source points to the chassis' visual origin.
3. Move lift/hydraulic whine to the exact center point on the active lifting forks carriage, so raising masts creates a distinct elevation in vertical acoustic volume.

### Phase 4: Horizon Mobile Performance Optimization
Targeting the lightweight standalone Meta Quest browser stack:
1. **Draw Call Compaction**: Utilize manual component instancing (`<instancedMesh>`) on identical heavy storage rack layouts.
2. **Visual/Shading Simplification**: Swap out highly complex multi-sample `MeshPhysicalMaterial` types on smaller details and secondary background components with cheaper, static high-performance `MeshStandardMaterial` shaders.
3. **Foveated Rendering Hooks**: Leverage native Quest WebXR dynamic foveation features to render peripheral screen pixels at reduced horizontal resolutions, maintaining a crisp, locked **72 FPS** inside the vr headset core.

---

## 4. VR Emulation & Testing Strategies

To verify Horizon-ready behaviors with iterative testing safely and fast inside local dev browsers:
1. **WebXR API Emulator Extension**: Install Chrome/Edge developer tool components to control and move simulated dual VR controllers, head rotations, and system bounds directly inside the live AI Studio dev preview frames.
2. **Meta Quest Link / Virtual Desktop Air Link**: Boot Quest standalone browsers pointed directly to the dynamic `Shared App URL` over local Wi-Fi, using the console's integrated debug logging system to monitor CPU/GPU profile loads during active cargo deliveries.

---

*Prepared in full accordance with the industrial design limits of modern VR flight controls and warehouse simulation standard configurations.*
