import React from 'react';
import { X } from 'lucide-react';
import type { OrbcutProject } from '../../types/project';
import type { SystemCapabilities } from '../../services/platformBridge';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: OrbcutProject;
  capabilities: SystemCapabilities | null;
  onUpdateProjectSettings: (fps: number, backgroundColor: string) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  project,
  capabilities,
  onUpdateProjectSettings,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#13161D] border border-white/15 shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <h2 id="settings-modal-title" className="text-sm font-semibold text-slate-100">
            Studio Settings & Environment
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs">
          <div className="space-y-2.5">
            <h3 className="font-semibold text-slate-200">Sequence Settings</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="set-fps" className="text-slate-400">Timeline Frame Rate</label>
                <select
                  id="set-fps"
                  value={project.settings.fps}
                  onChange={(e) =>
                    onUpdateProjectSettings(Number(e.target.value), project.settings.backgroundColor)
                  }
                  className="w-full bg-[#0B0D11] border border-white/10 rounded px-2.5 py-1.5 text-slate-100"
                >
                  <option value={24}>24 fps</option>
                  <option value={30}>30 fps</option>
                  <option value={60}>60 fps</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="set-bg" className="text-slate-400">Stage Matte Color</label>
                <input
                  id="set-bg"
                  type="color"
                  value={project.settings.backgroundColor}
                  onChange={(e) =>
                    onUpdateProjectSettings(project.settings.fps, e.target.value)
                  }
                  className="w-full h-8 bg-[#0B0D11] border border-white/10 rounded cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-white/10">
            <h3 className="font-semibold text-slate-200">Native & Multimedia Engines</h3>
            <div className="rounded-lg bg-[#0B0D11] border border-white/10 p-3 space-y-1.5 font-mono-tabular text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-400">Execution Runtime</span>
                <span className="text-slate-200">
                  {capabilities?.runtime === 'tauri-native' ? 'Tauri 2 Desktop' : 'Local Express Multimedia Server'}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400 shrink-0">FFmpeg Engine</span>
                <span className="text-slate-200 truncate">
                  {capabilities?.ffmpegAvailable ? capabilities.ffmpegVersion : 'Not found'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">SQLite Persistence</span>
                <span className="text-slate-200">
                  {capabilities?.sqliteReady ? 'Connected (application data)' : 'Unavailable'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Gemini AI Service</span>
                <span className="text-slate-200">
                  {capabilities?.geminiConfigured
                    ? (capabilities?.runtime === 'tauri-native' ? 'Credential stored in OS vault' : 'Configured via server secret')
                    : 'Not configured (offline editing active)'}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-white/10">
            <h3 className="font-semibold text-slate-200">Keyboard Shortcuts</h3>
            <div className="grid grid-cols-2 gap-y-1.5 text-[11px] text-slate-300">
              <span>Play / Pause</span>
              <span className="font-mono-tabular text-slate-400">Space</span>
              <span>Split Clip at Playhead</span>
              <span className="font-mono-tabular text-slate-400">S</span>
              <span>Delete Selected Clip</span>
              <span className="font-mono-tabular text-slate-400">Delete / Backspace</span>
              <span>Step Frame Back / Forward</span>
              <span className="font-mono-tabular text-slate-400">Arrow Left / Right</span>
              <span>Undo / Redo</span>
              <span className="font-mono-tabular text-slate-400">Ctrl+Z / Ctrl+Shift+Z</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
