import React, { useEffect, useRef, useState } from 'react';
import { Download, FolderOpen, Plus, Trash2, Upload, X } from 'lucide-react';
import type { OrbcutProject, ProjectSummary } from '../../types/project';
import {
  deleteSavedProject,
  listSavedProjects,
  loadProjectById,
} from '../../services/platformBridge';
import { createEmptyProject } from '../../engine/timelineEngine';

interface ProjectsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentProject: OrbcutProject;
  onSelectProject: (project: OrbcutProject) => void;
}

export const ProjectsModal: React.FC<ProjectsModalProps> = ({
  isOpen,
  onClose,
  currentProject,
  onSelectProject,
}) => {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    try {
      const list = await listSavedProjects();
      setProjects(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load SQLite projects');
    }
  };

  useEffect(() => {
    if (isOpen) {
      void refresh();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(currentProject, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentProject.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'project'}.orbcut.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as OrbcutProject;
      if (!parsed.id || !Array.isArray(parsed.tracks) || !Array.isArray(parsed.clips)) {
        throw new Error('Invalid ORBCut project JSON schema.');
      }
      onSelectProject(parsed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse project JSON');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="projects-modal-title"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#13161D] border border-white/15 shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <h2 id="projects-modal-title" className="text-sm font-semibold text-slate-100">
            Projects (SQLite & JSON)
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close projects dialog"
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onSelectProject(createEmptyProject(`Studio Project ${projects.length + 1}`));
                onClose();
              }}
              className="px-3 py-1.5 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Blank Project</span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="px-3 py-1.5 rounded bg-white/8 hover:bg-white/15 text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export .orbcut.json</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportJson(file);
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded bg-white/8 hover:bg-white/15 text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import JSON</span>
            </button>
          </div>

          {error && <p className="text-rose-400">{error}</p>}

          <div className="max-h-64 overflow-y-auto divide-y divide-white/8 border border-white/10 rounded-lg bg-[#0B0D11]">
            {projects.length === 0 ? (
              <p className="p-4 text-center text-slate-400">No saved projects in SQLite yet.</p>
            ) : (
              projects.map((p) => (
                <div key={p.id} className="px-3 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-100 truncate">
                      {p.name}
                      {p.id === currentProject.id ? ' (Open)' : ''}
                    </p>
                    <p className="text-[11px] text-slate-400 font-mono-tabular">
                      {p.width}x{p.height} · {p.clipCount} clips · {p.duration.toFixed(1)}s
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        const loaded = await loadProjectById(p.id);
                        onSelectProject(loaded);
                        onClose();
                      }}
                      className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-slate-100 flex items-center gap-1 cursor-pointer"
                    >
                      <FolderOpen className="w-3 h-3" />
                      <span>Open</span>
                    </button>
                    {p.id !== currentProject.id && (
                      <button
                        type="button"
                        aria-label={`Delete ${p.name}`}
                        onClick={async () => {
                          await deleteSavedProject(p.id);
                          await refresh();
                        }}
                        className="p-1.5 rounded text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
