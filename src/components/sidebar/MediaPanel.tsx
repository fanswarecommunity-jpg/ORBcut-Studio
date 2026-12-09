import React, { useRef, useState } from 'react';
import { Film, Image as ImageIcon, Music, Plus, Trash2, Upload } from 'lucide-react';
import type { MediaAsset } from '../../types/project';
import { formatShortDuration } from '../../engine/timecode';
import { isTauriRuntime } from '../../services/platformBridge';

interface MediaPanelProps {
  assets: MediaAsset[];
  onImportFiles: (files: FileList) => Promise<void>;
  onAddAssetToTimeline: (asset: MediaAsset) => void;
  onDeleteAsset: (assetId: string) => void;
  isUploading: boolean;
  uploadError: string | null;
}

export const MediaPanel: React.FC<MediaPanelProps> = ({
  assets,
  onImportFiles,
  onAddAssetToTimeline,
  onDeleteAsset,
  isUploading,
  uploadError,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<'all' | 'video' | 'image' | 'audio'>('all');
  const [isDragging, setIsDragging] = useState(false);

  const visibleAssets = assets.filter((a) => filter === 'all' || a.type === filter);

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/10 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-200 tracking-tight">Project Media</h2>
          <span className="text-[11px] text-slate-400 tabular-nums">{assets.length} files</span>
        </div>

        <input
          ref={inputRef}
          type="file"
          multiple
          accept="video/*,audio/*,image/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void onImportFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              void onImportFiles(e.dataTransfer.files);
            }
          }}
          className={`border border-dashed rounded-lg p-3 text-center transition-colors ${
            isDragging
              ? 'border-cyan-400 bg-cyan-500/10'
              : 'border-white/15 bg-[#0B0D11]/60 hover:border-white/25'
          }`}
        >
          <button
            type="button"
            onClick={() => { if (isTauriRuntime()) void onImportFiles(new DataTransfer().files); else inputRef.current?.click(); }}
            disabled={isUploading}
            className="w-full flex flex-col items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-medium text-slate-200">
              {isUploading ? 'Probing with FFmpeg...' : 'Import Video, Audio or Image'}
            </span>
            <span className="text-[11px] text-slate-400">
              Drop files here or click to browse
            </span>
          </button>
        </div>

        {uploadError && (
          <p className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded px-2 py-1.5">
            {uploadError}
          </p>
        )}

        <div className="flex items-center gap-1 bg-[#0B0D11] p-1 rounded-md">
          {(['all', 'video', 'image', 'audio'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`flex-1 py-1 text-[11px] font-medium rounded capitalize transition-colors whitespace-nowrap ${
                filter === tab
                  ? 'bg-[#1D222E] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {visibleAssets.length === 0 ? (
          <div className="text-center py-8 px-3">
            <p className="text-xs text-slate-400">No media files in this filter.</p>
          </div>
        ) : (
          visibleAssets.map((asset) => (
            <div
              key={asset.id}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/orbcut-asset', asset.id);
              }}
              className="group rounded-lg bg-[#191D26] border border-white/8 hover:border-cyan-500/40 overflow-hidden transition-colors"
            >
              <div className="flex items-center gap-2.5 p-2">
                <div className="w-16 h-11 rounded bg-[#0B0D11] shrink-0 overflow-hidden flex items-center justify-center relative">
                  {asset.thumbnailUrl ? (
                    <img
                      src={asset.thumbnailUrl}
                      alt={asset.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : asset.type === 'audio' ? (
                    <Music className="w-4 h-4 text-amber-400" />
                  ) : asset.type === 'image' ? (
                    <ImageIcon className="w-4 h-4 text-sky-400" />
                  ) : (
                    <Film className="w-4 h-4 text-cyan-400" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-slate-100 truncate" title={asset.name}>
                    {asset.name}
                  </p>
                  <p className="text-[11px] text-slate-400 font-mono-tabular truncate mt-0.5">
                    {formatShortDuration(asset.duration)}
                    {asset.width && asset.height ? ` · ${asset.width}x${asset.height}` : ''}
                    {asset.codec ? ` · ${asset.codec}` : asset.audioCodec ? ` · ${asset.audioCodec}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onAddAssetToTimeline(asset)}
                    aria-label={`Add ${asset.name} to timeline`}
                    title="Add to timeline"
                    className="p-1.5 rounded bg-cyan-500/15 hover:bg-cyan-500 text-cyan-300 hover:text-slate-950 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  {!asset.isSample && (
                    <button
                      type="button"
                      onClick={() => onDeleteAsset(asset.id)}
                      aria-label={`Delete ${asset.name}`}
                      title="Remove from media bin"
                      className="p-1.5 rounded text-slate-400 hover:text-rose-400 hover:bg-white/5 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
