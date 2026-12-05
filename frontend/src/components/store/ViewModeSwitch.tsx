'use client';

import { Squares2X2Icon, ListBulletIcon } from '@heroicons/react/24/outline';

interface ViewModeSwitchProps {
  value: 'grid' | 'list';
  onChange: (mode: 'grid' | 'list') => void;
  gridLabel: string;
  listLabel: string;
}

export default function ViewModeSwitch({
  value,
  onChange,
  gridLabel,
  listLabel,
}: ViewModeSwitchProps) {
  return (
    <div className="kv-view-switch" role="group" aria-label="View mode">
      <button
        type="button"
        onClick={() => onChange('grid')}
        aria-pressed={value === 'grid'}
        title={gridLabel}
        className={`kv-view-btn ${value === 'grid' ? 'kv-view-btn-active' : ''}`}
      >
        <Squares2X2Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Grid</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('list')}
        aria-pressed={value === 'list'}
        title={listLabel}
        className={`kv-view-btn ${value === 'list' ? 'kv-view-btn-active' : ''}`}
      >
        <ListBulletIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">List</span>
      </button>
    </div>
  );
}
