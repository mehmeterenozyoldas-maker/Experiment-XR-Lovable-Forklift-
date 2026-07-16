# Meta Quest 3 VR Mode Investigation & Fixes

## Current State & Identified Issues

### 1. iFrame Permissions (WebXR Security)
**Issue:** WebXR requires a secure context (HTTPS) and explicit permission when running inside an iframe. In AI Studio, the application runs inside a preview iframe. If the iframe doesn't explicitly allow XR features, the browser (or Meta Quest browser) will block immersive WebXR sessions.
**Fix applied:** We have added `"xr-spatial-tracking"` to the `requestFramePermissions` array in `metadata.json`. This ensures that the platform sets `allow="xr-spatial-tracking"` on the enclosing iframe, which is mandatory for Meta Quest 3 to prompt the user to enter VR.

### 2. `@react-three/xr` Version 6 API Usage
**Issue:** The project uses `@react-three/xr` v6, which introduced a new state-driven API (`createXRStore`). Older r3f VR implementations used `<VRButton />` and `<XR>`, but v6 requires creating an isolated store and using it to trigger XR sessions.
**Implementation in app:** 
- `xrStore` is created in `src/store.ts`.
- The entry calls `xrStore.enterVR()` inside standard React button `onClick` handlers (`App.tsx`). This is the correct pattern for v6, as the user-interaction requirement for XR sessions must stem from a direct user gesture.

### 3. Canvas Container Styles and Fullscreen Behavior
**Issue:** Sometimes, when `enterVR()` is triggered, the canvas does not transition to immersive AR/VR because the DOM overlay or background fails to hide correctly, or the Quest 3 browser requires specific WebXR features not requested.
**Investigation:** We need to ensure that when calling `enterVR()`, it is requesting the `immersive-vr` session correctly (which is the default). Meta Quest 3 works best with `immersive-vr` for full virtual reality.

### 4. Controller & Hand Tracking Logic (`VrHandMenu.tsx`)
**Issue:** We've re-enabled `<VrHandMenu />`, which accesses the XR frame and session directly. If `vr-hand-menu` loops logic without properly checking `session` presence, it might throw errors disrupting the whole render cycle.
**Investigation:** Ensure `xrStore.getState().session` and the frame are handled safely inside the `useFrame` loop of any XR component.

### 5. AI Studio Runtime Limitations
**Limitation:** AI Studio's preview iframe environment can sometimes inherently block WebXR due to cross-origin limitations. 
**Workaround for Quest 3:** To ensure VR works on the Quest 3 headset, users must open the **Shared App URL** or **Development App URL** in a **New Tab / Direct Window** rather than trying to enter VR from inside the AI Studio editor iframe. 
- You can find the direct URL by clicking the "Open in New Tab" icon in the preview window toolbar.

## Next Steps for Debugging on Quest 3

1. **Open App Directly:** Put on the Quest 3, open the Meta Quest Browser, and navigate to the direct App URL (not the AI Studio editor URL).
2. **Review Console Logs:** If it still fails, connect the Quest 3 via USB, open `chrome://inspect/#devices` on your desktop, and inspect the Meta Quest Browser to look for exact WebXR DOMExceptions (e.g., "Session not supported" or "User gesture required").
3. **Fallback to AR:** Test if `xrStore.enterAR()` works as a fallback to see if the issue is isolated to VR sessions or the WebXR API entirely.
