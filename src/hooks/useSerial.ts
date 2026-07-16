import { useState, useRef, useEffect } from "react";

export interface VibeHardwareInput {
  drive: number;
  steer: number;
  mastUp: number;
  mastDown: number;
  action: number;
  isConnected: boolean;
}

export function useSerial() {
  const inputRef = useRef<VibeHardwareInput>({
    drive: 0,
    steer: 0,
    mastUp: 0,
    mastDown: 0,
    action: 0,
    isConnected: false,
  });

  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connect = async () => {
    try {
      if (!("serial" in navigator)) {
        const isIframe = window !== window.top;
        if (isIframe) {
          throw new Error("Web Serial API is blocked in the preview iframe. Please click 'Open in New Tab' (top right of the preview) to connect your Arduino.");
        } else {
          throw new Error("Web Serial API not supported in this browser. Please use Chrome or Edge.");
        }
      }

      const port = await (navigator as any).serial.requestPort();
      await port.open({ baudRate: 115200 });

      setIsConnected(true);
      inputRef.current.isConnected = true;
      setError(null);

      const textDecoder = new TextDecoderStream();
      const readableStreamClosed = port.readable.pipeTo(textDecoder.writable);
      const reader = textDecoder.readable.getReader();

      let buffer = "";

      // Keep reading
      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          reader.releaseLock();
          break;
        }

        buffer += value;
        const lines = buffer.split("\n");
        // The last element might be incomplete, so keep it in buffer
        buffer = lines.pop() || "";

        if (lines.length > 0) {
          const lastLine = lines[lines.length - 1].trim();
          const parts = lastLine.split(",");
          if (parts.length >= 4) {
            const rawDrive = parseInt(parts[0], 10);
            const rawSteer = parseInt(parts[1], 10);

            // Map values like in Unity: (val - 512) / 512f
            const drive = isNaN(rawDrive) ? 0 : (rawDrive - 512) / 512;
            const steer = isNaN(rawSteer) ? 0 : (rawSteer - 512) / 512;

            const mastUp = parseInt(parts[2], 10) === 1 ? 1 : 0;
            const mastDown = parseInt(parts[3], 10) === 1 ? 1 : 0;

            inputRef.current.drive = Math.max(-1, Math.min(1, drive));
            inputRef.current.steer = Math.max(-1, Math.min(1, steer));
            inputRef.current.mastUp = isNaN(mastUp) ? 0 : mastUp;
            inputRef.current.mastDown = isNaN(mastDown) ? 0 : mastDown;
          }
        }
      }
    } catch (err: any) {
      console.error("Serial connection error:", err);
      setError(err.message || "Failed to connect to Serial Port.");
      setIsConnected(false);
      inputRef.current.isConnected = false;
    }
  };

  return { inputRef, isConnected, connect, error };
}
