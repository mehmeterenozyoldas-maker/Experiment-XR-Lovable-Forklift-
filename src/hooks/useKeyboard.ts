import { useEffect, useRef } from "react";
import { VibeHardwareInput } from "./useSerial";

export function useKeyboard(
  serialInputRef: React.MutableRefObject<VibeHardwareInput>,
) {
  const keyboardRef = useRef({
    w: false,
    a: false,
    s: false,
    d: false,
    up: false,
    down: false,
    space: false,
    i: false,
    k: false,
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key.toLowerCase()) {
        case "w":
        case "arrowup":
          keyboardRef.current.w = true;
          break;
        case "s":
        case "arrowdown":
          keyboardRef.current.s = true;
          break;
        case "a":
        case "arrowleft":
          keyboardRef.current.a = true;
          break;
        case "d":
        case "arrowright":
          keyboardRef.current.d = true;
          break;
        case "q":
          keyboardRef.current.up = true;
          break;
        case "e":
          keyboardRef.current.down = true;
          break;
        case " ":
          keyboardRef.current.space = true;
          break;
        case "i":
          keyboardRef.current.i = true;
          break;
        case "k":
          keyboardRef.current.k = true;
          break;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      switch (e.key.toLowerCase()) {
        case "w":
        case "arrowup":
          keyboardRef.current.w = false;
          break;
        case "s":
        case "arrowdown":
          keyboardRef.current.s = false;
          break;
        case "a":
        case "arrowleft":
          keyboardRef.current.a = false;
          break;
        case "d":
        case "arrowright":
          keyboardRef.current.d = false;
          break;
        case "q":
          keyboardRef.current.up = false;
          break;
        case "e":
          keyboardRef.current.down = false;
          break;
        case " ":
          keyboardRef.current.space = false;
          break;
        case "i":
          keyboardRef.current.i = false;
          break;
        case "k":
          keyboardRef.current.k = false;
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  useEffect(() => {
    // Try to auto-focus window to ensure keyboard events are captured
    const autoFocus = () => {
      window.focus();
    };
    document.addEventListener("click", autoFocus);
    autoFocus();
    return () => document.removeEventListener("click", autoFocus);
  }, []);

  // Provide a function to get the current merged input
  // Returns hardware input if connected, else keyboard
  const getMergedInput = () => {
    if (serialInputRef.current.isConnected) {
      return {
        ...serialInputRef.current,
        action: keyboardRef.current.space ? 1 : 0,
      };
    }

    // Keyboard fallback
    let drive = 0;
    if (keyboardRef.current.w) {
      drive += 1;
    }
    if (keyboardRef.current.s) drive -= 1;

    let steer = 0;
    if (keyboardRef.current.a) steer -= 1; // Steering left
    if (keyboardRef.current.d) steer += 1; // Steering right

    let mastUp = keyboardRef.current.up ? 1 : 0;
    let mastDown = keyboardRef.current.down ? 1 : 0;
    let tiltUp = keyboardRef.current.i ? 1 : 0;
    let tiltDown = keyboardRef.current.k ? 1 : 0;
    let action = keyboardRef.current.space ? 1 : 0;

    return {
      drive,
      steer,
      mastUp,
      mastDown,
      tiltUp,
      tiltDown,
      action,
      isConnected: false,
    };
  };

  return getMergedInput;
}
