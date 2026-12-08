import React, { useState } from 'react';
import { Download, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { CaptionCue } from '../../types/project';
import type { GeminiModelId } from '../../types/ai';
import { formatShortDuration, formatSrtTimestamp } from '../../engine/timecode';

interface CaptionsPanelProps {
  captions: CaptionCue[];
  currentTime: number;
  onAddCaptionAtPlayhead: () => void;
  onUpdateCaption: (id: string, patch: Partial<CaptionCue>) => void;
  onDeleteCaption: (id: string) => void;
  onSeek: (time: number) => void;
  onGenerateAiCaptions: (language: string, model: GeminiModelId) => Promise<void>;
  selectedModel: GeminiModelId;
  isGenerating: boolean;
  aiError: string | null;
}

export const CaptionsPanel: React.FC<CaptionsPanelProps> = ({
  captions,
  currentTime,
  onAddCaptionAtPlayhead,
  onUpdateCaption,
  onDeleteCaption,
  onSeek,
  onGenerateAiCaptions,
  selectedModel,
  isGenerating,
  aiError,
}) => {
  const [targetLanguage, setTargetLanguage] = useState('English');

  const downloadSrt = () => {
    const sorted = [...captions].sort((a, b) => a.startTime - b.startTime);
    const srt = sorted
      .map(
        (c, i) =>
          `${i + 1}\n${formatSrtTimestamp(c.startTime)} --> ${formatSrtTimestamp(c.endTime)}\n${c.text}\n`
      )
      .join('\n');
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'orbcut_captions.srt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/10 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-200">Captions & Subtitles</h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={downloadSrt}
              disabled={captions.length === 0}
              title="Export SRT file"
              className="p-1.5 rounded bg-white/8 hover:bg-white/15 disabled:opacity-35 text-slate-200 transition-colors cursor-pointer"
              aria-label="Export SRT"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onAddCaptionAtPlayhead}
              className="flex items-center gap-1 px-2 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500 text-cyan-200 hover:text-slate-950 text-[11px] font-medium transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Add Cue</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <select
            aria-label="Caption language"
            value={targetLanguage}
            onChange={(e) => setTargetLanguage(e.target.value)}
            className="flex-1 bg-[#0B0D11] border border-white/10 rounded px-2 py-1 text-xs text-slate-200 outline-none"
          >
            <option value="English">English</option>
            <option value="Spanish">Spanish</option>
            <option value="French">French</option>
            <option value="German">German</option>
            <option value="Japanese">Japanese</option>
            <option value="Portuguese">Portuguese</option>
          </select>
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => void onGenerateAiCaptions(targetLanguage, selectedModel)}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 disabled:opacity-50 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-3 h-3 text-cyan-400" />
            <span>{isGenerating ? 'Generating...' : 'AI Subtitles'}</span>
          </button>
        </div>

        {aiError && (
          <p className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded px-2 py-1.5">
            {aiError}
          </p>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {captions.length === 0 ? (
          <div className="text-center py-8 px-2 space-y-2">
            <p className="text-xs text-slate-400">
              No subtitle cues yet. Click Add Cue to place a caption at{' '}
              <span className="font-mono-tabular text-slate-200">
                {formatShortDuration(currentTime)}
              </span>
              .
            </p>
          </div>
        ) : (
          captions
            .slice()
            .sort((a, b) => a.startTime - b.startTime)
            .map((cue) => {
              const isActive = currentTime >= cue.startTime && currentTime <= cue.endTime;
              return (
                <div
                  key={cue.id}
                  className={`rounded-lg border p-2.5 space-y-2 transition-colors ${
                    isActive
                      ? 'bg-cyan-500/10 border-cyan-500/40'
                      : 'bg-[#191D26] border-white/8'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSeek(cue.startTime)}
                      className="text-[11px] font-mono-tabular text-cyan-300 hover:underline"
                    >
                      {formatShortDuration(cue.startTime)} – {formatShortDuration(cue.endTime)}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCaption(cue.id)}
                      aria-label="Delete caption cue"
                      className="text-slate-400 hover:text-rose-400 p-0.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    aria-label="Caption text"
                    value={cue.text}
                    onChange={(e) => onUpdateCaption(cue.id, { text: e.target.value })}
                    className="w-full bg-[#0B0D11] border border-white/10 rounded px-2 py-1 text-xs text-slate-100 outline-none focus:border-cyan-500/50 resize-none"
                  />
                </div>
              );
            })
        )}
      </div>
    </div>
  );
};
