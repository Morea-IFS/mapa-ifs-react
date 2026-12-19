'use client';

import { Building, ArrowDown, ArrowUp } from 'lucide-react';

export type FloorLevel = 'terreo' | 'superior' | 'subsolo';

interface FloorSwitcherProps {
  currentFloor: FloorLevel;
  onFloorChange: (floor: FloorLevel) => void;
}

const floorOptions: { value: FloorLevel; label: string; icon: typeof Building }[] = [
  { value: 'subsolo', label: 'Subsolo', icon: ArrowDown },
  { value: 'terreo', label: 'Térreo', icon: Building },
  { value: 'superior', label: 'Superior', icon: ArrowUp },
];

export default function FloorSwitcher({ currentFloor, onFloorChange }: FloorSwitcherProps) {
  return (
    <div
      className="mero-floors"
      role="group"
      aria-label="Selecionar andar do mapa"
    >
      {floorOptions.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          onClick={() => onFloorChange(value)}
          className="mero-floor-button"
          title={label}
          aria-label={`Ver mapa do ${label}`}
          aria-pressed={currentFloor === value}
        >
          <Icon size={14} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}
