import { useEffect, useState, useRef } from "react";
import { globalState } from "../store";
import {
  Activity,
  Cpu,
  AlertTriangle,
  Crosshair,
  Zap,
  Navigation,
  Shield,
  Wifi,
  Terminal,
} from "lucide-react";

type RobotData = {
  id: number;
  state: "idle" | "pathfinding" | "error" | "active";
  behavior: string;
  x: number;
  z: number;
  battery: number;
};

export function SwarmTerminal() {
  const [robots, setRobots] = useState<RobotData[]>([]);
  const [forkliftData, setForkliftData] = useState({ x: 0, z: 0, heading: 0 });
  const [activeView, setActiveView] = useState("orbit");
  const [logs, setLogs] = useState<string[]>([
    "[17:30:00] NET_SYS: Establishing telepresent neural handshakes...",
    "[17:30:02] NET_SYS: Uplink secured. 5 Swarm nodes detected.",
    "[17:30:05] SENSORS: LIDAR matrix calibrated successfully.",
  ]);
  const [systemAlert, setSystemAlert] = useState<string | null>(null);

  useEffect(() => {
    let animationFrameId: number;
    let frameCount = 0;

    const updateData = () => {
      frameCount++;
      if (frameCount % 3 === 0) {
        // Track active robots
        const syncedData: RobotData[] = [];
        const robotCount = globalState.robotStates.length;
        for (let i = 0; i < Math.max(5, robotCount); i++) {
          const state = globalState.robotStates[i] || "idle";
          const behavior = globalState.robotBehaviors[i] || "patrol";
          const pos = globalState.robotPositions[i] || { x: 0, z: 0 };

          syncedData.push({
            id: i + 1,
            state: state,
            behavior: behavior,
            x: pos.x,
            z: pos.z,
            battery:
              100 - i * 12 - (i === 4 ? (frameCount % 100 < 50 ? 2 : 3) : 0), // slightly dynamic
          });
        }
        setRobots(syncedData);

        // Track forklift heading/position
        setForkliftData({
          x: globalState.forkliftPosition.x,
          z: globalState.forkliftPosition.z,
          heading: (globalState.forkliftHeading * 180) / Math.PI,
        });

        // Track active lens
        setActiveView(globalState.activeView);
      }
      animationFrameId = requestAnimationFrame(updateData);
    };

    updateData();
    return () => cancelAnimationFrame(animationFrameId);
  }, []);

  // Periodic simulated logs
  useEffect(() => {
    const logInterval = setInterval(() => {
      const securityMessages = [
        "SYS_LINK: Telemetry signal noise floor is -98dBm (Optimal)",
        "GRID_MAPPING: Recalculating path mesh coefficients",
        `SWARM: Unit-0${1 + Math.floor(Math.random() * 5)} completing load scan`,
        "HARDWARE: Regenerative brake active - recharging caps",
        "LOG_LOGISTICS: Collision threat calculation: 0.00% risk",
        "UPLINK_MESH: 5G industrial node handover: SUCCESS",
        "SENSORS: Motor coil temperatures stable at 42°C",
      ];
      const randomMsg =
        securityMessages[Math.floor(Math.random() * securityMessages.length)];
      const timeString = new Date().toTimeString().split(" ")[0];
      setLogs((prev) => [`[${timeString}] ${randomMsg}`, ...prev].slice(0, 10));
    }, 5000);

    return () => clearInterval(logInterval);
  }, []);

  const totalErrors = robots.filter((r) => r.state === "error").length;
  const activeCount = robots.filter(
    (r) => r.state === "active" || r.state === "pathfinding",
  ).length;

  // Coordinate mapper for Minimap (bounds X & Z are approx [-16, 16])
  const mapCoord = (val: number) => {
    const minVal = -16;
    const maxVal = 16;
    return `${((val - minVal) / (maxVal - minVal)) * 100}%`;
  };

  const staticShelves = [
    { x: -8, z: -5 },
    { x: -8, z: 3 },
    { x: -2, z: -5 },
    { x: -2, z: 3 },
    { x: 4, z: -5 },
    { x: 4, z: 3 },
    { x: 10, z: -5 },
    { x: 10, z: 3 },
  ];

  const handleCommandDeck = (command: string) => {
    const nowStr = new Date().toTimeString().split(" ")[0];
    if (command === "emergency_lock") {
      setSystemAlert("SWARM IN EMERGENCY LOCKDOWN");
      robots.forEach((_, idx) => {
        globalState.robotBehaviors[idx] = "idle";
      });
      setLogs((prev) => [
        `[${nowStr}] OVERRIDE: INITIATED GLOBAL SECURITY SHUTDOWN! All units locked!`,
        ...prev,
      ]);
    } else if (command === "clear_lock") {
      setSystemAlert(null);
      setLogs((prev) => [
        `[${nowStr}] OVERRIDE: Global safety lock released. Swarm resuming.`,
        ...prev,
      ]);
    } else if (command === "scan_sweep") {
      setLogs((prev) => [
        `[${nowStr}] RADAR: Global sensor recalibration completed. 0 obstructions.`,
        ...prev,
      ]);
    }
  };

  return (
    <div className="absolute right-6 top-24 bottom-6 w-80 pointer-events-auto flex flex-col gap-4 font-mono z-30 overflow-y-auto pr-1 select-none">
      {/* 1. Header / Network Deck */}
      <div className="bg-[#0b0f14]/85 backdrop-blur-xl border border-cyan-500/20 p-4 shadow-[0_8px_32px_rgba(0,0,0,0.5)] rounded-[4px] relative overflow-hidden group">
        <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-cyan-500/10 via-cyan-400/80 to-cyan-500/10" />

        <div className="flex items-center justify-between border-b border-cyan-500/10 pb-3 mb-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-cyan-400 animate-pulse" />
            <span className="text-xs font-display uppercase tracking-[0.2em] font-bold text-white">
              Swarm Supervision
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[9px] bg-cyan-950/50 text-cyan-300 px-2.5 py-1 rounded-[3px] border border-cyan-500/20 font-mono tracking-wider">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
            LIVE LINK
          </div>
        </div>

        {systemAlert && (
          <div className="mb-3 flex items-center gap-2.5 bg-red-950/60 border border-red-500/30 p-2.5 text-[10px] text-red-400 rounded-[3px] animate-pulse">
            <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
            <span className="font-bold tracking-widest uppercase">
              {systemAlert}
            </span>
          </div>
        )}

        {/* Diagnostic KPIs */}
        <div className="grid grid-cols-3 gap-2 text-[10px] uppercase">
          <div className="p-2.5 bg-zinc-950/40 border border-cyan-500/10 rounded-[3px] flex flex-col justify-between transition-colors hover:bg-cyan-950/10">
            <div className="text-cyan-500/50 text-[8px] tracking-wider">
              ACTIVE NODES
            </div>
            <div className="text-sm font-bold mt-1 text-white font-mono tracking-tight">
              {activeCount} / {robots.length}
            </div>
          </div>
          <div className="p-2.5 bg-zinc-950/40 border border-cyan-500/10 rounded-[3px] flex flex-col justify-between transition-colors hover:bg-cyan-950/10">
            <div className="text-cyan-500/50 text-[8px] tracking-wider">
              ALERT STATUS
            </div>
            <div
              className={`text-sm font-bold mt-1 font-mono tracking-tight ${totalErrors > 0 ? "text-red-400 animate-pulse" : "text-emerald-400"}`}
            >
              {totalErrors > 0 ? `${totalErrors} FAIL` : "0 CRIT"}
            </div>
          </div>
          <div className="p-2.5 bg-zinc-950/40 border border-cyan-500/10 rounded-[3px] flex flex-col justify-between transition-colors hover:bg-cyan-950/10">
            <div className="text-cyan-500/50 text-[8px] tracking-wider">
              PING LATENCY
            </div>
            <div className="text-sm font-bold mt-1 text-cyan-300 font-mono tracking-tight">
              {(122 + Math.random() * 8).toFixed(0)}
              <span className="text-[10px] text-cyan-500 ml-0.5">MS</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Tactical Map (Real-time Spatial Radar) */}
      <div className="bg-[#0b0f14]/85 backdrop-blur-xl border border-cyan-500/20 p-3 rounded-[4px] shadow-[0_8px_32px_rgba(0,0,0,0.5)]">
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-cyan-500/10 pl-1">
          <div className="flex items-center gap-1.5 text-cyan-400">
            <Wifi className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-display uppercase tracking-[0.25em] font-bold text-white">
              Tactical Radar
            </span>
          </div>
          <span className="text-[8px] text-cyan-500/60 font-mono uppercase tracking-widest">
            32M SCAN
          </span>
        </div>

        {/* 2D Grid Representation */}
        <div className="aspect-square w-full rounded-[4px] border border-cyan-500/15 relative bg-[#070b0e] overflow-hidden select-none">
          {/* Glowing Scope Target Corner Brackets */}
          <div className="absolute top-2 left-2 w-3 h-3 border-t border-l border-cyan-500/30" />
          <div className="absolute top-2 right-2 w-3 h-3 border-t border-r border-cyan-500/30" />
          <div className="absolute bottom-2 left-2 w-3 h-3 border-b border-l border-cyan-500/30" />
          <div className="absolute bottom-2 right-2 w-3 h-3 border-b border-r border-cyan-500/30" />

          {/* Sweeping LIDAR Radar Conic lines */}
          <div className="absolute inset-1 border border-cyan-500/5 rounded-full pointer-events-none" />
          <div className="absolute inset-8 border border-cyan-500/5 rounded-full pointer-events-none" />
          <div className="absolute inset-16 border border-cyan-500/5 rounded-full pointer-events-none" />
          <div className="absolute inset-24 border border-cyan-500/3 rounded-full pointer-events-none" />
          <div className="absolute inset-32 border border-cyan-500/3 rounded-full pointer-events-none" />

          <div className="absolute top-0 bottom-0 left-1/2 w-[1 px] bg-cyan-500/5" />
          <div className="absolute left-0 right-0 top-1/2 h-[1 px] bg-cyan-500/5" />

          {/* Dynamic sweeping spotlight beam */}
          <div className="absolute inset-2 rounded-full border border-cyan-500/5 pointer-events-none bg-[conic-gradient(from_0deg,transparent_45%,rgba(6,182,212,0.1)_100%)] animate-[spin_8s_linear_infinite]" />

          {/* SVG Map Layer */}
          <svg className="w-full h-full absolute inset-0 text-cyan-500 z-10">
            {/* Draw shelves */}
            {staticShelves.map((shelf, idx) => (
              <rect
                key={`map-shelf-${idx}`}
                x={`calc(${mapCoord(shelf.x)} - 14px)`}
                y={`calc(${mapCoord(shelf.z)} - 6px)`}
                width="28px"
                height="12px"
                rx="1.5"
                className="fill-[#10161d]/90 stroke-cyan-500/30"
                strokeWidth="1"
              />
            ))}

            {/* Draw Forklift Tri-Marker with heading */}
            <g
              transform={`translate(${parseFloat(mapCoord(forkliftData.x).replace("%", "")) * 3.32 - 10}, ${parseFloat(mapCoord(forkliftData.z).replace("%", "")) * 3.32 - 10})`}
            >
              <g transform={`rotate(${forkliftData.heading + 180})`}>
                <polygon
                  points="0,-8 6,6 -6,6"
                  className="fill-emerald-500/40 stroke-emerald-400"
                  strokeWidth="1.5"
                />
                <line
                  x1="0"
                  y1="-8"
                  x2="0"
                  y2="-13"
                  className="stroke-emerald-400/80 animate-pulse"
                  strokeWidth="1"
                />
              </g>
            </g>

            {/* Draw Swarm Robots */}
            {robots.map((robot) => {
              const isPossessed =
                activeView === "robot" &&
                globalState.activeRobotIndex === robot.id - 1;
              const isError = robot.state === "error";
              return (
                <g key={`map-bot-${robot.id}`}>
                  {/* pulsing background aura */}
                  <circle
                    cx={mapCoord(robot.x)}
                    cy={mapCoord(robot.z)}
                    r={isPossessed ? 10 : 6}
                    className={`${isError ? "fill-red-500/25 animate-ping" : "fill-cyan-500/20 animate-pulse"}`}
                  />
                  {/* solid core */}
                  <circle
                    cx={mapCoord(robot.x)}
                    cy={mapCoord(robot.z)}
                    r={isPossessed ? 4 : 2.5}
                    className={`${isError ? "fill-red-500 hover:fill-red-400" : isPossessed ? "fill-cyan-400" : "fill-cyan-500 hover:fill-cyan-300"} cursor-pointer transition-colors`}
                    onClick={() => {
                      window.dispatchEvent(
                        new CustomEvent("vr-menu-action", {
                          detail: {
                            action: "toggle-robot",
                            index: robot.id - 1,
                          },
                        }),
                      );
                    }}
                  />
                  <text
                    x={mapCoord(robot.x)}
                    y={`calc(${mapCoord(robot.z)} - 7px)`}
                    fontSize="8px"
                    fontWeight="bold"
                    className={`${isError ? "fill-red-400" : isPossessed ? "fill-cyan-300 font-black" : "fill-cyan-500/80"} select-none`}
                    textAnchor="middle"
                  >
                    {`U-${robot.id}`}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* 3. Global Control Deck (Interactive Toggles) */}
      <div className="bg-[#0b0f14]/85 backdrop-blur-xl border border-cyan-500/20 p-3 rounded-[4px] shadow-[0_8px_32px_rgba(0,0,0,0.5)]">
        <div className="text-[10px] font-display uppercase tracking-[0.2em] font-bold text-white mb-2 pb-1.5 border-b border-cyan-500/10 flex items-center gap-1.5">
          <Shield className="w-3.5 h-3.5 text-cyan-400" />
          Command Board
        </div>
        <div className="flex flex-col gap-1.5 text-[10px]">
          {!systemAlert ? (
            <button
              onClick={() => handleCommandDeck("emergency_lock")}
              className="w-full bg-red-950/20 hover:bg-red-950/60 text-red-400 hover:text-red-300 border border-red-900/40 hover:border-red-500 py-1.5 uppercase font-bold tracking-[0.15em] rounded-[3px] transition-all duration-300 cursor-pointer text-center"
            >
              CRITICAL LOCKDOWN
            </button>
          ) : (
            <button
              onClick={() => handleCommandDeck("clear_lock")}
              className="w-full bg-emerald-950/30 hover:bg-emerald-950/60 text-emerald-400 border border-emerald-900/50 hover:border-emerald-500 py-1.5 uppercase font-bold tracking-[0.15em] rounded-[3px] transition-all duration-300 animate-pulse cursor-pointer text-center"
            >
              RELEASE SECURITY LOCK
            </button>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => handleCommandDeck("scan_sweep")}
              className="bg-cyan-950/20 hover:bg-cyan-950/60 text-cyan-400 hover:text-cyan-300 border border-cyan-800/20 hover:border-cyan-500/60 py-1.5 uppercase tracking-widest rounded-[3px] transition-colors duration-200 cursor-pointer"
            >
              GRID PING
            </button>
            <button
              onClick={() => {
                window.dispatchEvent(
                  new CustomEvent("vr-menu-action", {
                    detail: { action: "toggle-orbit" },
                  }),
                );
              }}
              className="bg-cyan-950/20 hover:bg-cyan-950/60 text-cyan-400 hover:text-cyan-300 border border-cyan-800/20 hover:border-cyan-500/60 py-1.5 uppercase tracking-widest rounded-[3px] transition-colors duration-200 cursor-pointer"
            >
              ORBIT CALIB
            </button>
          </div>
        </div>
      </div>

      {/* 4. Swarm Diagnostics List */}
      <div className="flex flex-col gap-2">
        {robots.map((robot, index) => {
          const isError = robot.state === "error";
          const isPathfinding = robot.state === "pathfinding";
          const isPossessed =
            activeView === "robot" && globalState.activeRobotIndex === index;

          let stateColor = "text-cyan-400";
          let borderColor = isPossessed
            ? "border-cyan-500/40 shadow-[0_4px_16px_rgba(6,182,212,0.15)]"
            : "border-zinc-800/80";
          let bgColor = isPossessed
            ? "bg-[#101a24]/90 border-cyan-500/50"
            : "bg-[#0b0f14]/80 hover:bg-[#11171f]/90";

          if (isError) {
            stateColor = "text-red-400";
            borderColor = "border-red-900/40";
            bgColor = "bg-red-950/10 hover:bg-red-950/20";
          } else if (isPathfinding) {
            stateColor = "text-amber-300";
          }

          return (
            <div
              key={robot.id}
              className={`p-3 backdrop-blur-xl border rounded-[4px] ${borderColor} ${bgColor} transition-all duration-300 flex flex-col gap-2 group relative overflow-hidden`}
            >
              {/* Dynamic decorative status stripe */}
              <div
                className={`absolute left-0 top-0 bottom-0 w-[4px] ${isPossessed ? "bg-cyan-400" : isError ? "bg-red-400 animate-pulse" : "bg-transparent"}`}
              />

              <div className="flex justify-between items-start">
                <div className="flex items-center gap-2 pl-1">
                  <span
                    className={`text-[11px] font-mono font-bold tracking-[0.1em] ${stateColor}`}
                  >
                    UNIT-0{robot.id}
                  </span>
                  {isPossessed && (
                    <span className="text-[7px] bg-cyan-400 text-cyan-950 font-black px-1.5 py-0.5 rounded-[2px] uppercase tracking-wider scale-95 origin-left">
                      CONTROLLED
                    </span>
                  )}
                  {isError && (
                    <span className="text-[7px] bg-red-950 text-red-400 font-bold px-1.5 py-0.5 rounded-[2px] border border-red-900/30 uppercase tracking-wider scale-95 origin-left animate-pulse">
                      FAULT
                    </span>
                  )}
                </div>

                {/* Visual Battery charge bar */}
                <div className="flex items-center gap-1.5">
                  <div className="h-1 w-8 bg-zinc-800 rounded-full overflow-hidden inline-flex">
                    <div
                      className={`h-full ${robot.battery < 20 ? "bg-red-400 animate-pulse" : "bg-cyan-400"}`}
                      style={{ width: `${robot.battery}%` }}
                    />
                  </div>
                  <span className="text-[9px] text-cyan-300/80 font-mono">
                    {robot.battery}%
                  </span>
                </div>
              </div>

              {/* Status and Diagnostics */}
              <div className="flex items-center justify-between text-[10px] space-x-2 pl-1 font-mono">
                <div className="flex items-center gap-1 text-cyan-400/70 uppercase">
                  <Activity className="w-3.5 h-3.5 text-cyan-400/50" />
                  <span className="truncate w-24 text-[9px] font-bold text-cyan-300/90">
                    {robot.state}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-cyan-500/40 text-[9px]">
                  <span>X:</span>
                  <span className="text-white font-medium">
                    {robot.x.toFixed(1)}
                  </span>
                  <span>Z:</span>
                  <span className="text-white font-medium">
                    {robot.z.toFixed(1)}
                  </span>
                </div>
              </div>

              {/* Behavior Dropdown with clean layout */}
              <div className="flex gap-2 mt-1 pt-2 border-t border-zinc-900 pointer-events-auto pl-1">
                <div className="text-[9px] text-cyan-500/70 uppercase tracking-widest flex items-center gap-1.5 w-full relative">
                  <Navigation className="w-3.5 h-3.5 text-cyan-500/40" />
                  <div className="relative w-full">
                    <select
                      className="bg-[#0e141a]/90 text-cyan-300 w-full outline-none uppercase tracking-wider cursor-pointer appearance-none rounded-[3px] border border-zinc-800 px-2 py-1 text-[9px] focus:border-cyan-500/50 transition-colors"
                      value={robot.behavior}
                      disabled={!!systemAlert}
                      onChange={(e) => {
                        globalState.robotBehaviors[index] = e.target
                          .value as any;
                      }}
                    >
                      <option
                        value="patrol"
                        className="bg-zinc-950 text-cyan-300 text-[10px]"
                      >
                        BEHAVIOR: PATROL
                      </option>
                      <option
                        value="idle"
                        className="bg-zinc-950 text-cyan-300 text-[10px]"
                      >
                        BEHAVIOR: IDLE
                      </option>
                      <option
                        value="goto"
                        className="bg-zinc-950 text-cyan-300 text-[10px]"
                      >
                        BEHAVIOR: FOLLOW MESH
                      </option>
                      <option
                        value="pickup"
                        className="bg-zinc-950 text-cyan-300 text-[10px]"
                      >
                        BEHAVIOR: PICKUP ITEM
                      </option>
                    </select>
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-[8px] text-cyan-500">
                      ▼
                    </div>
                  </div>
                </div>
              </div>

              {/* Take Control Action Overlay (shows on card hover, provides beautiful interaction) */}
              <div className="absolute top-1/2 -translate-y-1/2 right-3 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-auto z-10">
                <button
                  onClick={() => {
                    window.dispatchEvent(
                      new CustomEvent("vr-menu-action", {
                        detail: { action: "toggle-robot", index: index },
                      }),
                    );
                  }}
                  className={`${isError ? "bg-red-500/20 hover:bg-red-500/40 text-red-300 border-red-500/40" : "bg-cyan-400/10 hover:bg-cyan-400/30 text-cyan-200 border-cyan-400/40"} text-[9px] font-bold uppercase py-1 px-2.5 rounded-[2px] border flex items-center gap-1 backdrop-blur-md tracking-wider transition-all duration-200 cursor-pointer shadow-lg`}
                >
                  <Crosshair className="w-3 h-3" />
                  POSSESS
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* 5. Terminal Logs Deck */}
      <div className="bg-[#0b0f14]/85 backdrop-blur-xl border border-cyan-500/20 p-3 rounded-[4px] shadow-[0_8px_32px_rgba(0,0,0,0.5)] flex flex-col gap-2">
        <div className="text-[10px] font-display uppercase tracking-[0.2em] font-bold text-white pb-2 border-b border-cyan-500/15 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Terminal className="w-3.5 h-3.5 text-cyan-400" />
            Active Neural Stream
          </div>
          <span className="animate-pulse text-cyan-400">_</span>
        </div>
        <div className="flex flex-col gap-1.5 overflow-x-hidden text-[9px] text-cyan-500/80 leading-relaxed font-mono max-h-40 overflow-y-auto pr-1">
          {logs.map((log, index) => {
            const isCritical =
              log.includes("OVERRIDE") || log.includes("FAULT");
            const isSuccess =
              log.includes("SUCCESS") || log.includes("calibrated");
            return (
              <div
                key={index}
                className={`border-l pl-2 py-0.5 hover:text-cyan-200 transition-colors ${isCritical ? "border-red-500/60 text-red-400 bg-red-950/5" : isSuccess ? "border-emerald-500/60 text-emerald-400" : "border-cyan-500/20 text-cyan-500/85"}`}
              >
                {log}
              </div>
            );
          })}
        </div>
      </div>

      <style>{`
        /* Scrollbar ergonomics for futuristic dashboard panels */
        ::-webkit-scrollbar {
          width: 3px;
        }
        ::-webkit-scrollbar-track {
          background: rgba(0, 0, 0, 0.4);
        }
        ::-webkit-scrollbar-thumb {
          background: rgba(6, 182, 212, 0.2);
          border-radius: 2px;
        }
        ::-webkit-scrollbar-thumb:hover {
          background: rgba(6, 182, 212, 0.45);
        }
      `}</style>
    </div>
  );
}
