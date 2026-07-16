import React, { useMemo } from "react";
import * as THREE from "three";
import { CuboidCollider, RigidBody } from "@react-three/rapier";

export const InstancedRacks = ({ lightsOn }: { lightsOn?: boolean }) => {
  const RACK_POSITIONS = [
    [-8, 0, -5],
    [-8, 0, 3],
    [-2, 0, -5],
    [-2, 0, 3],
    [4, 0, -5],
    [4, 0, 3],
    [10, 0, -5],
    [10, 0, 3],
  ];

  const heights = [0.5, 2.0, 4.0, 5.5, 7.5];

  const uprightCount = RACK_POSITIONS.length * 4;
  const uprightMatrices = useMemo(() => {
    const matrices = new Float32Array(uprightCount * 16);
    const dummy = new THREE.Object3D();
    let i = 0;
    RACK_POSITIONS.forEach((pos) => {
      const baseRack = new THREE.Group();
      baseRack.position.set(pos[0], pos[1], pos[2]);
      baseRack.rotation.set(0, Math.PI / 2, 0);
      baseRack.updateMatrixWorld(true);

      const uprightOffsets = [
        [-2.4, heights[heights.length - 1] / 2, 0.4],
        [2.4, heights[heights.length - 1] / 2, 0.4],
        [-2.4, heights[heights.length - 1] / 2, -0.4],
        [2.4, heights[heights.length - 1] / 2, -0.4],
      ];

      uprightOffsets.forEach((offset) => {
        dummy.position.set(offset[0], offset[1], offset[2]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        dummy.applyMatrix4(baseRack.matrixWorld);
        dummy.matrix.toArray(matrices, i * 16);
        i++;
      });
    });
    return matrices;
  }, []);

  const shelfCount = RACK_POSITIONS.length * heights.length;
  // Box layout parameters
  const boxConfigs = [
    {
      offset: [-1.5, 0.4, 0],
      args: [0.8, 0.8, 0.8],
      condition: (s: number, i: number) => (s + i) % 2 === 0,
      color: "#d97706",
    }, // #0284c7 mapped
    {
      offset: [0, 0.5, 0],
      args: [1, 1, 0.8],
      condition: (s: number, i: number) => (s + i * 3) % 4 !== 0,
      color: "#b45309",
    }, // #06b6d4 mapped
    {
      offset: [1.5, 0.3, 0],
      args: [1.2, 0.6, 0.6],
      condition: (s: number, i: number) => (s + i * 5) % 3 === 0,
      color: "#78350f",
    }, // #334155 mapped
    {
      offset: [-0.5, 0.6, 0],
      args: [1.0, 1.2, 0.9],
      condition: (s: number, i: number) => (s + i * 7) % 5 === 0,
      color: "#92400e",
    }, // #3b82f6 mapped
    {
      offset: [2.0, 0.4, 0],
      args: [0.8, 0.8, 0.8],
      condition: (s: number, i: number) => (s + i * 11) % 4 === 1,
      color: "#92400e",
    }, // #3b82f6 mapped
  ];

  type BoxConfig = {
    matrices: Float32Array;
    count: number;
    args: number[];
    color: string;
  };
  const boxInstances = useMemo(() => {
    const counts = boxConfigs.map(() => 0);
    // 1st pass: count
    RACK_POSITIONS.forEach((pos) => {
      const seed = Math.abs(pos[0] * 100 + pos[2] * 10);
      heights.forEach((y, i) => {
        if (i === 0) return;
        boxConfigs.forEach((cfg, cIdx) => {
          if (cfg.condition(seed, i)) counts[cIdx]++;
        });
      });
    });

    const instances: BoxConfig[] = boxConfigs.map((cfg, idx) => ({
      matrices: new Float32Array(counts[idx] * 16),
      count: 0,
      args: cfg.args,
      color: cfg.color,
    }));

    const dummy = new THREE.Object3D();
    RACK_POSITIONS.forEach((pos) => {
      const seed = Math.abs(pos[0] * 100 + pos[2] * 10);
      const baseRack = new THREE.Group();
      baseRack.position.set(pos[0], pos[1], pos[2]);
      baseRack.rotation.set(0, Math.PI / 2, 0);
      baseRack.updateMatrixWorld(true);

      heights.forEach((y, i) => {
        if (i === 0) return;
        boxConfigs.forEach((cfg, cIdx) => {
          if (cfg.condition(seed, i)) {
            dummy.position.set(cfg.offset[0], y + cfg.offset[1], cfg.offset[2]);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            dummy.applyMatrix4(baseRack.matrixWorld);
            dummy.matrix.toArray(
              instances[cIdx].matrices,
              instances[cIdx].count * 16,
            );
            instances[cIdx].count++;
          }
        });
      });
    });
    return instances;
  }, []);

  const shelfMatrices = useMemo(() => {
    const matrices = new Float32Array(shelfCount * 16);
    const dummy = new THREE.Object3D();
    let i = 0;
    RACK_POSITIONS.forEach((pos) => {
      const baseRack = new THREE.Group();
      baseRack.position.set(pos[0], pos[1], pos[2]);
      baseRack.rotation.set(0, Math.PI / 2, 0);
      baseRack.updateMatrixWorld(true);

      heights.forEach((y) => {
        dummy.position.set(0, y, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();

        dummy.applyMatrix4(baseRack.matrixWorld);
        dummy.matrix.toArray(matrices, i * 16);
        i++;
      });
    });
    return matrices;
  }, []);

  return (
    <group>
      {/* 1. SINGLE DRAW CALL for all 32 Uprights */}
      <instancedMesh
        args={[undefined, undefined, uprightCount]}
        castShadow
        receiveShadow
        userData={{ isFloor: false }}
      >
        <boxGeometry args={[0.1, heights[heights.length - 1] + 1, 0.1]} />
        <meshStandardMaterial color={lightsOn ? "#444" : "#222"} />
        <instancedBufferAttribute
          attach="instanceMatrix"
          args={[uprightMatrices, 16]}
        />
      </instancedMesh>

      {/* 2. SINGLE DRAW CALL for all 40 Shelves */}
      <instancedMesh
        args={[undefined, undefined, shelfCount]}
        castShadow
        receiveShadow
        userData={{ isFloor: false }}
      >
        <boxGeometry args={[5, 0.05, 1]} />
        <meshStandardMaterial color="#333" roughness={0.7} />
        <instancedBufferAttribute
          attach="instanceMatrix"
          args={[shelfMatrices, 16]}
        />
      </instancedMesh>

      {/* 3. STATIC BOXES (Manual Batching per box type) */}
      {boxInstances.map((box, idx) => {
        if (box.count === 0) return null;
        return (
          <instancedMesh
            key={`box-${idx}`}
            args={[undefined, undefined, box.count]}
            castShadow
            receiveShadow
            userData={{ isFloor: false }}
          >
            <boxGeometry
              args={[box.args[0], box.args[1], box.args[2]] as any}
            />
            <meshStandardMaterial color={box.color} roughness={0.9} />
            <instancedBufferAttribute
              attach="instanceMatrix"
              args={[box.matrices, 16]}
            />
          </instancedMesh>
        );
      })}

      {/* 4. INVISIBLE PHYSICS COLLIDERS */}
      {RACK_POSITIONS.map((pos, i) => (
        <RigidBody
          key={`rack-collider-${i}`}
          type="fixed"
          position={[pos[0], pos[1], pos[2]]}
          rotation={[0, Math.PI / 2, 0]}
        >
          {heights.map((y, hIdx) => (
            <CuboidCollider
              key={`shelf-col-${hIdx}`}
              args={[2.5, 0.025, 0.5]}
              position={[0, y, 0]}
            />
          ))}
          <CuboidCollider
            args={[0.05, (heights[heights.length - 1] + 1) / 2, 0.05]}
            position={[-2.4, heights[heights.length - 1] / 2, 0.4]}
          />
          <CuboidCollider
            args={[0.05, (heights[heights.length - 1] + 1) / 2, 0.05]}
            position={[2.4, heights[heights.length - 1] / 2, 0.4]}
          />
          <CuboidCollider
            args={[0.05, (heights[heights.length - 1] + 1) / 2, 0.05]}
            position={[-2.4, heights[heights.length - 1] / 2, -0.4]}
          />
          <CuboidCollider
            args={[0.05, (heights[heights.length - 1] + 1) / 2, 0.05]}
            position={[2.4, heights[heights.length - 1] / 2, -0.4]}
          />
        </RigidBody>
      ))}
    </group>
  );
};
