import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  Play,
  Sparkles,
  Square,
  Wand2,
  X,
} from 'lucide-react';
import {
  GEMINI_MODELS,
  type AiActionPlan,
  type AiMetadataPackage,
  type AiSceneAnalysis,
  type GeminiModelId,
} from '../../types/ai';
import type { OrbcutProject } from '../../types/project';
import {
  requestAiCommands,
  requestAiMetadata,
  requestAiSceneAnalysis,
  testAiConnection,
} from '../../services/platformBridge';
import { formatShortDuration } from '../../engine/timecode';

interface AiAssistantPanelProps {
  project: OrbcutProject;
  selectedModel: GeminiModelId;
  onSelectModel: (model: GeminiModelId) => void;
  geminiConfigured: boolean;
  onApplyAiPlan: (plan: AiActionPlan) => void;
  onSeek: (time: number) => void;
}

export const AiAssistantPanel: React.FC<AiAssistantPanelProps> = ({
  project,
  selectedModel,
  onSelectModel,
  geminiConfigured,
  onApplyAiPlan,
  onSeek,
}) => {
  const [mode, setMode] = useState<'commands' | 'analyze' | 'metadata'>('commands');
  const [prompt, setPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pendingPlan, setPendingPlan] = useState<AiActionPlan | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [analysis, setAnalysis] = useState<AiSceneAnalysis | null>(null);
  const [metadata, setMetadata] = useState<AiMetadataPackage | null>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const cancelRequest = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsLoading(false);
  };

  const handleTestConnection = async () => {
    setError(null);
    setTestResult(null);
    setIsLoading(true);
    try {
      const res = await testAiConnection(selectedModel);
      setTestResult({
        ok: true,
        text: `${res.message} (${res.latencyMs}ms)`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        text: err instanceof Error ? err.message : 'Connection failed',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerateCommands = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setError(null);
    setPendingPlan(null);
    setValidationErrors([]);

    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);

    try {
      const { validation } = await requestAiCommands(
        selectedModel,
        prompt.trim(),
        project,
        controller.signal
      );
      if (!validation.valid || !validation.plan) {
        setValidationErrors(validation.errors);
      } else {
        setPendingPlan(validation.plan);
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'AI command generation failed.');
      }
    } finally {
      setIsLoading(false);
      abortRef.current = null;
    }
  };

  const handleAnalyzeScenes = async () => {
    setError(null);
    setAnalysis(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);

    try {
      const res = await requestAiSceneAnalysis(selectedModel, project, controller.signal);
      setAnalysis(res.analysis);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Scene analysis failed.');
      }
    } finally {
      setIsLoading(false);
      abortRef.current = null;
    }
  };

  const handleGenerateMetadata = async () => {
    setError(null);
    setMetadata(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);

    try {
      const res = await requestAiMetadata(selectedModel, project, controller.signal);
      setMetadata(res.metadata);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Metadata generation failed.');
      }
    } finally {
      setIsLoading(false);
      abortRef.current = null;
    }
  };

  const copyValue = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(null), 1500);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/10 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            <span>Gemini AI Assistant</span>
          </h2>
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={isLoading}
            className="text-[11px] font-medium px-2 py-1 rounded bg-white/8 hover:bg-white/15 text-slate-200 transition-colors cursor-pointer"
          >
            Test Connection
          </button>
        </div>

        <div className="space-y-1">
          <label htmlFor="ai-model-select" className="text-[11px] text-slate-400">
            Model
          </label>
          <select
            id="ai-model-select"
            value={selectedModel}
            onChange={(e) => onSelectModel(e.target.value as GeminiModelId)}
            className="w-full bg-[#0B0D11] border border-white/10 rounded px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-cyan-500/50"
          >
            {GEMINI_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        {!geminiConfigured && (
          <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded px-2 py-1.5">
            Optional AI service requires GEMINI_API_KEY configured in Settings &gt; Secrets (or OS Keychain in Tauri). Offline editing remains fully active.
          </p>
        )}

        {testResult && (
          <div
            className={`text-[11px] rounded px-2 py-1.5 border ${
              testResult.ok
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/25 text-rose-300'
            }`}
          >
            {testResult.text}
          </div>
        )}

        <div className="flex items-center gap-1 bg-[#0B0D11] p-1 rounded-md">
          {(
            [
              { id: 'commands', label: 'Commands' },
              { id: 'analyze', label: 'Scenes' },
              { id: 'metadata', label: 'Titles' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`flex-1 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                mode === tab.id ? 'bg-[#1D222E] text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {error && (
          <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 p-2.5 text-xs text-rose-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {mode === 'commands' && (
          <div className="space-y-3">
            <form onSubmit={handleGenerateCommands} className="space-y-2">
              <label htmlFor="ai-command-input" className="text-[11px] text-slate-300 block">
                Natural-Language Editing Instruction
              </label>
              <textarea
                id="ai-command-input"
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g. Split clip_001 at 3.5 seconds, apply cinematic-teal filter, and add an intro title at 0s."
                className="w-full bg-[#0B0D11] border border-white/10 rounded-md p-2 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-cyan-500/50 resize-none"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={isLoading || !prompt.trim()}
                  className="flex-1 py-1.5 px-3 rounded-md bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Planning...</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>Plan Timeline Edits</span>
                    </>
                  )}
                </button>
                {isLoading && (
                  <button
                    type="button"
                    onClick={cancelRequest}
                    aria-label="Cancel AI request"
                    className="p-1.5 rounded-md bg-rose-500/20 hover:bg-rose-500/30 text-rose-300"
                  >
                    <Square className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </form>

            {validationErrors.length > 0 && (
              <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-2.5 space-y-1">
                <p className="text-xs font-medium text-amber-300">Schema Validation Rejected Plan</p>
                {validationErrors.map((errMsg, idx) => (
                  <p key={idx} className="text-[11px] text-amber-200/90">
                    {errMsg}
                  </p>
                ))}
              </div>
            )}

            {pendingPlan && (
              <div className="rounded-lg bg-[#191D26] border border-cyan-500/40 p-3 space-y-2.5">
                <div>
                  <p className="text-xs font-semibold text-cyan-300">
                    Proposed Edits (Confirmation Required)
                  </p>
                  <p className="text-[11px] text-slate-300 mt-0.5">{pendingPlan.summary}</p>
                </div>

                <div className="space-y-1.5">
                  {pendingPlan.actions.map((act, idx) => (
                    <div
                      key={idx}
                      className="rounded bg-[#0B0D11] px-2.5 py-1.5 text-[11px] font-mono-tabular text-slate-200"
                    >
                      <span className="text-cyan-400 font-semibold">{act.type}</span>{' '}
                      <span className="text-slate-400">{JSON.stringify(act)}</span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onApplyAiPlan(pendingPlan);
                      setPendingPlan(null);
                    }}
                    className="flex-1 py-1.5 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Apply Changes</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingPlan(null)}
                    className="px-3 py-1.5 rounded bg-white/8 hover:bg-white/15 text-slate-200 text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Discard</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {mode === 'analyze' && (
          <div className="space-y-3">
            <p className="text-[11px] text-slate-400">
              Extracts representative frames with FFmpeg and detects key moments & pacing recommendations via Gemini.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAnalyzeScenes}
                disabled={isLoading || project.clips.length === 0}
                className="flex-1 py-1.5 px-3 rounded-md bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isLoading ? 'Analyzing Frames...' : 'Analyze Video Scenes'}</span>
              </button>
              {isLoading && (
                <button
                  type="button"
                  onClick={cancelRequest}
                  aria-label="Cancel scene analysis"
                  className="p-1.5 rounded-md bg-rose-500/20 text-rose-300"
                >
                  <Square className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {analysis && (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-200 bg-[#191D26] rounded-lg p-2.5 border border-white/8">
                  {analysis.summary}
                </p>
                {analysis.moments.map((m, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onSeek(m.timestamp)}
                    className="w-full text-left rounded-lg bg-[#191D26] border border-white/8 hover:border-cyan-500/40 p-2.5 space-y-1 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-100">{m.label}</span>
                      <span className="text-[11px] font-mono-tabular text-cyan-300">
                        {formatShortDuration(m.timestamp)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{m.description}</p>
                    <p className="text-[11px] text-cyan-200/80">{m.suggestedAction}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {mode === 'metadata' && (
          <div className="space-y-3">
            <p className="text-[11px] text-slate-400">
              Generates ready-to-publish video titles, descriptions, and search tags from your timeline and keyframes.
            </p>
            <button
              type="button"
              onClick={handleGenerateMetadata}
              disabled={isLoading || project.clips.length === 0}
              className="w-full py-1.5 px-3 rounded-md bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>{isLoading ? 'Generating...' : 'Generate Titles & Description'}</span>
            </button>

            {metadata && (
              <div className="space-y-2.5">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-slate-400">Suggested Titles</p>
                  {metadata.titles.map((title, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 bg-[#191D26] border border-white/8 rounded px-2.5 py-1.5"
                    >
                      <span className="text-xs text-slate-100">{title}</span>
                      <button
                        type="button"
                        onClick={() => void copyValue(title)}
                        aria-label="Copy title"
                        className="text-slate-400 hover:text-cyan-300 shrink-0"
                      >
                        {copiedText === title ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  ))}
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-slate-400">Description</p>
                  <p className="text-xs text-slate-200 bg-[#191D26] border border-white/8 rounded p-2.5">
                    {metadata.description}
                  </p>
                </div>
                <div className="text-[11px] text-slate-400">
                  Tags: {metadata.tags.join(' · ')}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
