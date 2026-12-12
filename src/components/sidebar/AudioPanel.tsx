import React, { useRef } from 'react';
import { Music, Plus, Upload } from 'lucide-react';
import type { MediaAsset } from '../../types/project';
import { formatShortDuration } from '../../engine/timecode';

interface AudioPanelProps {
  assets: MediaAsset[];
  onAddAssetToTimeline: (asset: MediaAsset) => void;
  onImportFiles: (files: FileList) => Promise<void>;
  onPickFiles?: () => Promise<void>;
  isUploading: boolean;
  uploadError: string | null;
}

export const AudioPanel: React.FC<AudioPanelProps> = ({
  assets,
  onAddAssetToTimeline,
  onImportFiles,
  onPickFiles,
  isUploading,
  uploadError,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const audioAssets = assets.filter((a) => a.type === 'audio' || Boolean(a.audioCodec));

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/10 flex items-center justify-between">
        <h2 className="text-xs font-semibold text-slate-200">Audio & Music</h2>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void onImportFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <button
          type="button"
          onClick={() => { if (onPickFiles) void onPickFiles(); else inputRef.current?.click(); }}
          disabled={isUploading}
          className="flex items-center gap-1 px-2 py-1 rounded bg-white/8 hover:bg-white/15 disabled:opacity-50 text-[11px] font-medium text-slate-200 transition-colors whitespace-nowrap"
        >
          <Upload className="w-3 h-3" />
          <span>{isUploading ? 'Importing audio…' : 'Import Audio'}</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {uploadError && (
          <p className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded px-2 py-1.5">
            {uploadError}
          </p>
        )}
        {audioAssets.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-8">
            Import WAV, MP3, or AAC tracks to layer music and dialogue.
          </p>
        ) : (
          audioAssets.map((asset) => {
            const peaks = asset.waveformPeaks ?? Array.from({ length: 32 }, () => 0.35);
            return (
              <div
                key={asset.id}
                className="rounded-lg bg-[#191D26] border border-white/8 p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Music className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="text-xs font-medium text-slate-100 truncate">
                      {asset.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddAssetToTimeline(asset)}
                    aria-label={`Add ${asset.name} audio to timeline`}
                    className="p-1 rounded bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Real extracted FFmpeg waveform visualization */}
                <div className="h-7 flex items-end gap-[2px] bg-[#0B0D11] rounded px-1.5 py-1">
                  {peaks.slice(0, 36).map((p, idx) => (
                    <div
                      key={idx}
                      className="flex-1 bg-amber-400/70 rounded-t-[1px]"
                      style={{ height: `${Math.max(12, Math.round(p * 100))}%` }}
                    />
                  ))}
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono-tabular">
                  <span>{formatShortDuration(asset.duration)}</span>
                  <span>
                    {asset.channels ? `${asset.channels}ch` : 'stereo'}
                    {asset.audioCodec ? ` · ${asset.audioCodec}` : ''}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
