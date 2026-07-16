# Creating Realistic & Functional VR Spaces (Forklift Example)

This metaprompt is designed to help AI agents build highly immersive, realistic, and functional VR interiors (like vehicle cabins) for WebXR applications using React Three Fiber.

## Core Principles for VR Interiors

### 1. Spatial Grounding & Enclosure
In VR, users need to feel physically present. A floating camera with some UI isn't enough.
- **Provide a structure:** Build an enclosure (bars, canopy, floor). Even simple primitives arranged correctly create the illusion of a confined space.
- **Reference points for the body:** The user is likely sitting. Always create a **Seat**, **Floor**, and **Dashboard**. This grounds the user's virtual body.
- *Implementation Note:* Use `group` with appropriate positioning to organize "Cabin Structure". Provide roll-cage bars (e.g., thin `cylinderGeometry` or `boxGeometry`).

### 2. Physical & Tactile Interfaces (HMI)
VR interactions should mimic physical reality.
- **Controls as 3D Objects:** Steering wheels should have spokes and depth, not just a thin torus. Add steering knobs (spinners).
- **Levers that react:** Create control levers (mast, drive) that physically tilt and move based on user input, matching the real vehicle's state. Add emissive glowing indicators on lever tips that brighten as the input strength increases.
- **Action Buttons:** Add 3D buttons that indent and light up (change emissive color) when pressed.
- *Implementation Note:* Use `useRef` and `useFrame` to interpolate rotations and emissive intensities over delta time for smooth mechanical movement.

### 3. The Dashboard & HUD
Replace flat textual overlays with integrated diegetic "screens".
- **Screen Depth:** A screen should have a backplate, a dark glass/LCD plane (`#030712`), and a bezel.
- **UI Grid:** Organize metrics just like a real industrial dashboard.
  - Top row: Critical driving metrics (Speed, Gear, RPM).
  - Center: Status indicators or warnings.
  - Bottom row: Secondary metrics (Battery, Steering angle, Load weight).
- **Typography & Color:** Use `color` and `fontSize` carefully. Muted grays (`#64748b`) for labels, bright high-contrast colors (white, orange, bright blue, green) for the actual values. Use smaller text for labels and large numeric fonts for readability from a distance in VR.
- *Implementation Note:* Use `@react-three/drei`'s `<Text>` component with `anchorX="center"` and fine-tuned Z-positions (`0.03`, `0.02`) to prevent Z-fighting on the screen plane.

### 4. Immersion and Audio/Haptics
- **Audio:** Tie engine pitch and volume to input velocity.
- **Haptics:** Provide physical feedback when buttons are clicked or limits are reached (e.g., heavy bumps).

## Prompting Template (How to instruct an AI)
When asking an AI to build a vehicle cabin, use the following template:

```markdown
Build a highly realistic, interactive WebXR 3D interior cabin for a [VEHICLE TYPE].

1. **Structure:** Construct a detailed [CABIN/COCKPIT] using basic primitives. Include a floor, structural pillars, roof/canopy, a detailed seat with armrests, and foot pedals.
2. **Dashboard HUD:** Build a "diegetic" screen mounted in front of the driver. It must have a bezel, dark screen background, and use `@react-three/drei` Text elements. Organize the UI systematically (Labels in gray, Values in bright colors like green/amber). Include: [LIST METRICS].
3. **Physical Controls:** 
   - A steering wheel with spokes, center cap, and a driver's knob. It must actually rotate based on steering input.
   - [NUMBER] levers for [ACTIONS] that physically tilt in `useFrame` based on current input values. Give them glowing emissive tips.
   - 3D buttons for actions that physically press in (scale down) and light up when active.
4. **Scale:** Use standard VR scale (1 unit = 1 meter). The seat should be around Y=0.5. The dashboard screen should be rotated slightly back (e.g., `rotation={[-Math.PI / 6, 0, 0]}`).
```
