import React, { useState } from 'react';
import {
  Download,
  FolderOpen,
  Redo2,
  Save,
  Settings,
  Undo2,
} from 'lucide-react';

interface TopBarProps {
  projectName: string;
  onRenameProject: (name: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSave: () => void;
  isSaving: boolean;
  lastSavedText: string | null;
  saveError: string | null;
  onOpenProjects: () => void;
  onOpenSettings: () => void;
  onOpenExport: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  onRenameProject,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSave,
  isSaving,
  lastSavedText,
  saveError,
  onOpenProjects,
  onOpenSettings,
  onOpenExport,
}) => {
  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState(projectName);

  const commitName = () => {
    setIsEditingName(false);
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== projectName) {
      onRenameProject(trimmed);
    } else {
      setDraftName(projectName);
    }
  };

  return (
    <header className="h-12 shrink-0 bg-[#13161D] border-b border-white/10 px-4 flex items-center justify-between gap-6 select-none">
      {/* Zone 1: Brand & Project */}
      <div className="flex items-center gap-4 min-w-0">
        <div className="flex items-center gap-2.5 shrink-0">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect x="2" y="2" width="20" height="20" rx="5" stroke="#06B6D4" strokeWidth="2" />
            <circle cx="12" cy="12" r="4" fill="#06B6D4" />
            <path d="M12 2V6M12 18V22M2 12H6M18 12H22" stroke="#94A3B8" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <span className="text-sm font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
            ORBCut Studio
          </span>
        </div>

        <span className="text-slate-600" aria-hidden="true">/</span>

        {isEditingName ? (
          <input
            type="text"
            aria-label="Project name"
            value={draftName}
            autoFocus
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitName();
              if (e.key === 'Escape') {
                setDraftName(projectName);
                setIsEditingName(false);
              }
            }}
            className="bg-[#0B0D11] border border-cyan-500/60 rounded px-2 py-1 text-xs font-medium text-slate-100 outline-none w-52"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraftName(projectName);
              setIsEditingName(true);
            }}
            title="Click to rename project"
            className="text-xs font-medium text-slate-300 hover:text-white truncate max-w-[220px] px-2 py-1 rounded hover:bg-white/5 transition-colors text-left"
          >
            {projectName}
          </button>
        )}

        {saveError ? (
          <span role="status" className="hidden lg:inline text-[11px] text-rose-400 whitespace-nowrap shrink-0" title={saveError}>
            Save failed
          </span>
        ) : lastSavedText ? (
          <span className="hidden lg:inline text-[11px] text-slate-400 whitespace-nowrap shrink-0">
            {lastSavedText}
          </span>
        ) : null}
      </div>

      {/* Zone 2: Edit & File Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
          className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Redo"
          title="Redo (Ctrl+Shift+Z)"
          className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <div className="w-px h-4 bg-white/10 mx-1" aria-hidden="true" />

        <button
          type="button"
          onClick={onOpenProjects}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
        >
          <FolderOpen className="w-3.5 h-3.5 text-slate-400" />
          <span>Projects</span>
        </button>

        <button
          type="button"
          onClick={onSave}
          disabled={isSaving}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Save className="w-3.5 h-3.5 text-slate-400" />
          <span>{isSaving ? 'Saving...' : 'Save'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Settings"
          title="Studio & System Settings"
          className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>

      {/* Zone 3: Primary Export CTA */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onOpenExport}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
};
