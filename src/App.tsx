import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { TopBar } from './components/layout/TopBar';
import { LeftSidebarRail, type SidebarTabId } from './components/sidebar/LeftSidebarRail';
import { MediaPanel } from './components/sidebar/MediaPanel';
import { AudioPanel } from './components/sidebar/AudioPanel';
import { TextPanel } from './components/sidebar/TextPanel';
import { CaptionsPanel } from './components/sidebar/CaptionsPanel';
import { StickersPanel } from './components/sidebar/StickersPanel';
import { EffectsPanel } from './components/sidebar/EffectsPanel';
import { TransitionsPanel } from './components/sidebar/TransitionsPanel';
import { FiltersPanel } from './components/sidebar/FiltersPanel';
import { AiAssistantPanel } from './components/sidebar/AiAssistantPanel';
import { VideoPreviewStage } from './components/preview/VideoPreviewStage';
import { PropertiesInspector } from './components/inspector/PropertiesInspector';
import { MultitrackTimeline } from './components/timeline/MultitrackTimeline';
import { ExportModal } from './components/modals/ExportModal';
import { ProjectsModal } from './components/modals/ProjectsModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { useProjectHistory } from './hooks/useProjectHistory';
import { usePlaybackEngine } from './hooks/usePlaybackEngine';
import {
  applyFilterPresetToClip,
  computeProjectDuration,
  createClipFromAsset,
  createDefaultEffects,
  createDefaultTransform,
  createEmptyProject,
  deleteClipById,
  detachAudioFromClip,
  duplicateClipById,
  findCompatibleTrack,
  getTrackEndTime,
  moveClip,
  roundTime,
  splitClipAtTime,
  trimClipLeft,
  trimClipRight,
} from './engine/timelineEngine';
import { executeValidatedAiPlan } from './ai/commandExecutor';
import {
  deleteMediaAsset,
  getSystemCapabilities,
  isTauriRuntime,
  listMediaAssets,
  listSavedProjects,
  loadProjectById,
  pickAndImportMediaFiles,
  requestAiCaptions,
  saveProject,
  uploadMediaFile,
  type SystemCapabilities,
} from './services/platformBridge';
import type { AiActionPlan, GeminiModelId } from './types/ai';
import type {
  CaptionCue,
  ClipEffects,
  ClipStickerConfig,
  ClipTextConfig,
  ClipTransition,
  FilterPresetId,
  MediaAsset,
  OrbcutProject,
  TimelineClip,
  TrackType,
} from './types/project';

export default function App() {
  const {
    project,
    canUndo,
    canRedo,
    commit,
    resetHistory,
    undo,
    redo,
  } = useProjectHistory(createEmptyProject('ORBCut Studio'));

  const [activeTab, setActiveTab] = useState<SidebarTabId>('media');
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<SystemCapabilities | null>(null);
  const [selectedModel, setSelectedModel] = useState<GeminiModelId>('gemini-4-hydrogen');

  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedText, setLastSavedText] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [projectReady, setProjectReady] = useState(false);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());

  const [isGeneratingCaptions, setIsGeneratingCaptions] = useState(false);
  const [captionAiError, setCaptionAiError] = useState<string | null>(null);

  const [exportOpen, setExportOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Resizable panel dimensions
  const [leftDrawerWidth, setLeftDrawerWidth] = useState(296);
  const [rightInspectorWidth, setRightInspectorWidth] = useState(280);
  const [timelineHeight, setTimelineHeight] = useState(272);

  const totalDuration = useMemo(() => computeProjectDuration(project.clips), [project.clips]);
  const playback = usePlaybackEngine(totalDuration, project.settings.fps);

  const selectedClip = useMemo(
    () => project.clips.find((c) => c.id === selectedClipId) ?? null,
    [project.clips, selectedClipId]
  );

  // Boot: load SQLite project + media library + capabilities
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [caps, mediaList, projectSummaries] = await Promise.all([
          getSystemCapabilities(),
          listMediaAssets(),
          listSavedProjects(),
        ]);
        if (!mounted) return;
        setCapabilities(caps);

        if (projectSummaries.length > 0) {
          const loaded = await loadProjectById(projectSummaries[0].id);
          if (!mounted) return;
          // Merge any newly imported media assets into the active project asset list
          const existingIds = new Set(loaded.assets.map((a) => a.id));
          const mergedAssets = [
            ...loaded.assets,
            ...mediaList.filter((m) => !existingIds.has(m.id)),
          ];
          resetHistory({ ...loaded, assets: mergedAssets });
          if (loaded.clips.length > 0) {
            setSelectedClipId(loaded.clips[0].id);
          }
        } else {
          resetHistory({ ...createEmptyProject('ORBCut Launch Cut'), assets: mediaList });
        }
      } catch {
        // Initial offline fallback stays usable
      } finally {
        if (mounted) setProjectReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [resetHistory]);

  const enqueueProjectSave = useCallback((snapshot: OrbcutProject) => {
    const queuedSave = saveQueueRef.current.catch(() => undefined).then(() => saveProject(snapshot));
    saveQueueRef.current = queuedSave.then(() => undefined, () => undefined);
    return queuedSave;
  }, []);

  const handleSaveProject = useCallback(async () => {
    setIsSaving(true);
    setSaveError(null);
    try {
      await enqueueProjectSave(project);
      setLastSavedText(`Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Project save failed');
    } finally {
      setIsSaving(false);
    }
  }, [project, enqueueProjectSave]);

  // Debounce persistence so edits survive closing the app without writing every keystroke.
  useEffect(() => {
    if (!projectReady) return;
    const timer = window.setTimeout(() => {
      void enqueueProjectSave(project).then(() => {
        setSaveError(null);
        setLastSavedText(`Auto-saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
      }).catch((err: unknown) => {
        setSaveError(err instanceof Error ? err.message : 'Automatic project save failed');
      });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [project, projectReady, enqueueProjectSave]);

  const handleSplitAtPlayhead = useCallback(() => {
    const target =
      selectedClip ??
      project.clips.find(
        (c) => playback.currentTime > c.startTime + 0.2 && playback.currentTime < c.startTime + c.duration - 0.2
      );
    if (!target) return;
    commit((prev) => ({
      ...prev,
      clips: splitClipAtTime(prev.clips, target.id, playback.currentTime),
    }));
  }, [selectedClip, project.clips, playback.currentTime, commit]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedClipId) return;
    commit((prev) => ({
      ...prev,
      clips: deleteClipById(prev.clips, selectedClipId),
    }));
    setSelectedClipId(null);
  }, [selectedClipId, commit]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        playback.togglePlay();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveProject();
      } else if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteSelected();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        playback.stepFrames(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        playback.stepFrames(1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playback, undo, redo, handleSaveProject, handleSplitAtPlayhead, handleDeleteSelected]);

  const handleImportFiles = async (files: FileList) => {
    setIsUploading(true);
    setUploadError(null);
    try {
      const imported: MediaAsset[] = [];
      const errors: string[] = [];
      for (const file of Array.from(files)) {
        try {
          const asset = await uploadMediaFile(file);
          imported.push(asset);
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Media import failed';
          errors.push(`${file.name}: ${message}`);
        }
      }
      if (imported.length > 0) {
        commit((prev) => {
          const existingIds = new Set(prev.assets.map((asset) => asset.id));
          return {
            ...prev,
            assets: [...imported.filter((asset) => !existingIds.has(asset.id)), ...prev.assets],
          };
        });
      }
      if (errors.length > 0) {
        const details = errors.slice(0, 3).join('; ');
        const more = errors.length > 3 ? `; and ${errors.length - 3} more` : '';
        setUploadError(
          `${imported.length} imported; ${errors.length} failed. ${details}${more}`
        );
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Media import failed');
    } finally {
      setIsUploading(false);
    }
  };

  const handlePickMediaFiles = async () => {
    setIsUploading(true);
    setUploadError(null);
    try {
      const { assets: imported, errors } = await pickAndImportMediaFiles();
      if (imported.length > 0) {
        commit((prev) => {
          const existingIds = new Set(prev.assets.map((asset) => asset.id));
          return {
            ...prev,
            assets: [...imported.filter((asset) => !existingIds.has(asset.id)), ...prev.assets],
          };
        });
      }
      if (errors.length > 0) {
        const details = errors.slice(0, 3).join('; ');
        const more = errors.length > 3 ? `; and ${errors.length - 3} more` : '';
        setUploadError(
          `${imported.length} imported; ${errors.length} failed. ${details}${more}`
        );
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Media import failed');
    } finally {
      setIsUploading(false);
    }
  };

  const handleAddAssetToTimeline = (asset: MediaAsset) => {
    commit((prev) => {
      const track = findCompatibleTrack(prev.tracks, asset.type);
      if (!track) return prev;
      const startTime = getTrackEndTime(prev.clips, track.id);
      const clip = createClipFromAsset(asset, track.id, startTime);
      setSelectedClipId(clip.id);
      return {
        ...prev,
        clips: [...prev.clips, clip],
      };
    });
  };

  const handleAddTextClip = (name: string, textConfig: ClipTextConfig) => {
    commit((prev) => {
      const track = findCompatibleTrack(prev.tracks, 'text');
      if (!track) return prev;
      const clip: TimelineClip = {
        id: `clip_txt_${Date.now().toString(36)}`,
        trackId: track.id,
        type: 'text',
        name,
        startTime: roundTime(playback.currentTime),
        duration: 4,
        sourceStart: 0,
        sourceDuration: 120,
        speed: 1,
        transform: createDefaultTransform(),
        keyframes: [],
        effects: createDefaultEffects(),
        transitionIn: { type: 'fade', duration: 0.25 },
        transitionOut: { type: 'fade', duration: 0.25 },
        audio: { volume: 1, muted: true, fadeIn: 0, fadeOut: 0 },
        text: { ...textConfig },
      };
      setSelectedClipId(clip.id);
      return { ...prev, clips: [...prev.clips, clip] };
    });
  };

  const handleAddStickerClip = (name: string, stickerConfig: ClipStickerConfig) => {
    commit((prev) => {
      const track = findCompatibleTrack(prev.tracks, 'sticker');
      if (!track) return prev;
      const clip: TimelineClip = {
        id: `clip_stk_${Date.now().toString(36)}`,
        trackId: track.id,
        type: 'sticker',
        name,
        startTime: roundTime(playback.currentTime),
        duration: 3.5,
        sourceStart: 0,
        sourceDuration: 120,
        speed: 1,
        transform: { ...createDefaultTransform(), y: -90 },
        keyframes: [],
        effects: createDefaultEffects(),
        transitionIn: { type: 'fade', duration: 0.2 },
        transitionOut: { type: 'fade', duration: 0.2 },
        audio: { volume: 1, muted: true, fadeIn: 0, fadeOut: 0 },
        sticker: { ...stickerConfig },
      };
      setSelectedClipId(clip.id);
      return { ...prev, clips: [...prev.clips, clip] };
    });
  };

  const startHorizontalResize = (
    e: React.PointerEvent,
    initialWidth: number,
    setter: (w: number) => void,
    direction: 1 | -1
  ) => {
    const startX = e.clientX;
    const onMove = (ev: PointerEvent) => {
      const next = initialWidth + (ev.clientX - startX) * direction;
      setter(Math.max(230, Math.min(440, next)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startTimelineResize = (e: React.PointerEvent) => {
    const startY = e.clientY;
    const initialH = timelineHeight;
    const onMove = (ev: PointerEvent) => {
      const next = initialH - (ev.clientY - startY);
      setTimelineHeight(Math.max(180, Math.min(440, next)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="h-screen w-screen flex flex-col bg-[#0B0D11] text-slate-100 overflow-hidden">
        <TopBar
          projectName={project.name}
          onRenameProject={(name) => commit((p) => ({ ...p, name }))}
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={undo}
          onRedo={redo}
          onSave={() => void handleSaveProject()}
          isSaving={isSaving}
          lastSavedText={lastSavedText}
          saveError={saveError}
          onOpenProjects={() => setProjectsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenExport={() => setExportOpen(true)}
        />

        {/* Upper Studio Workspace */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <LeftSidebarRail activeTab={activeTab} onSelectTab={setActiveTab} />

          {/* Left Drawer Panel */}
          <aside
            aria-label="Asset and tool drawer"
            style={{ width: `${leftDrawerWidth}px` }}
            className="shrink-0 bg-[#13161D] border-r border-white/10 overflow-hidden"
          >
            {activeTab === 'media' && (
              <MediaPanel
                assets={project.assets}
                onImportFiles={handleImportFiles}
                onPickFiles={isTauriRuntime() ? handlePickMediaFiles : undefined}
                onAddAssetToTimeline={handleAddAssetToTimeline}
                onDeleteAsset={async (assetId) => {
                  await deleteMediaAsset(assetId);
                  commit((prev) => ({
                    ...prev,
                    assets: prev.assets.filter((a) => a.id !== assetId),
                    clips: prev.clips.filter((c) => c.assetId !== assetId),
                  }));
                }}
                isUploading={isUploading}
                uploadError={uploadError}
              />
            )}
            {activeTab === 'audio' && (
              <AudioPanel
                assets={project.assets}
                onAddAssetToTimeline={handleAddAssetToTimeline}
                onImportFiles={handleImportFiles}
                onPickFiles={isTauriRuntime() ? handlePickMediaFiles : undefined}
                isUploading={isUploading}
                uploadError={uploadError}
              />
            )}
            {activeTab === 'text' && <TextPanel onAddTextClip={handleAddTextClip} />}
            {activeTab === 'captions' && (
              <CaptionsPanel
                captions={project.captions}
                currentTime={playback.currentTime}
                onAddCaptionAtPlayhead={() => {
                  const cue: CaptionCue = {
                    id: `cap_${Date.now().toString(36)}`,
                    startTime: roundTime(playback.currentTime),
                    endTime: roundTime(playback.currentTime + 2.5),
                    text: 'New subtitle line',
                    language: 'English',
                  };
                  commit((p) => ({ ...p, captions: [...p.captions, cue] }));
                }}
                onUpdateCaption={(id, patch) =>
                  commit((p) => ({
                    ...p,
                    captions: p.captions.map((c) => (c.id === id ? { ...c, ...patch } : c)),
                  }))
                }
                onDeleteCaption={(id) =>
                  commit((p) => ({
                    ...p,
                    captions: p.captions.filter((c) => c.id !== id),
                  }))
                }
                onSeek={playback.seek}
                selectedModel={selectedModel}
                isGenerating={isGeneratingCaptions}
                aiError={captionAiError}
                onGenerateAiCaptions={async (language, model) => {
                  setIsGeneratingCaptions(true);
                  setCaptionAiError(null);
                  try {
                    const { captions } = await requestAiCaptions(model, project, language);
                    commit((prev) => ({
                      ...prev,
                      captions: captions.cues.map((c, idx) => ({
                        id: `cap_ai_${Date.now().toString(36)}_${idx}`,
                        startTime: c.startTime,
                        endTime: c.endTime,
                        text: c.text,
                        language: captions.language,
                      })),
                    }));
                  } catch (err) {
                    setCaptionAiError(err instanceof Error ? err.message : 'AI caption error');
                  } finally {
                    setIsGeneratingCaptions(false);
                  }
                }}
              />
            )}
            {activeTab === 'stickers' && <StickersPanel onAddStickerClip={handleAddStickerClip} />}
            {activeTab === 'effects' && (
              <EffectsPanel
                selectedClip={selectedClip}
                onUpdateClipEffects={(clipId, effects: ClipEffects) =>
                  commit((p) => ({
                    ...p,
                    clips: p.clips.map((c) => (c.id === clipId ? { ...c, effects } : c)),
                  }))
                }
              />
            )}
            {activeTab === 'transitions' && (
              <TransitionsPanel
                selectedClip={selectedClip}
                onUpdateTransition={(clipId, edge, transition: ClipTransition) =>
                  commit((p) => ({
                    ...p,
                    clips: p.clips.map((c) =>
                      c.id === clipId
                        ? edge === 'in'
                          ? { ...c, transitionIn: transition }
                          : { ...c, transitionOut: transition }
                        : c
                    ),
                  }))
                }
              />
            )}
            {activeTab === 'filters' && (
              <FiltersPanel
                selectedClip={selectedClip}
                onApplyFilterPreset={(clipId, preset: FilterPresetId) =>
                  commit((p) => ({
                    ...p,
                    clips: p.clips.map((c) =>
                      c.id === clipId ? applyFilterPresetToClip(c, preset) : c
                    ),
                  }))
                }
              />
            )}
            {activeTab === 'ai' && (
              <AiAssistantPanel
                project={project}
                selectedModel={selectedModel}
                onSelectModel={setSelectedModel}
                geminiConfigured={Boolean(capabilities?.geminiConfigured)}
                onApplyAiPlan={(plan: AiActionPlan) =>
                  commit((prev) => executeValidatedAiPlan(prev, plan))
                }
                onSeek={playback.seek}
              />
            )}
          </aside>

          {/* Left Resize Handle */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize left drawer"
            onPointerDown={(e) => startHorizontalResize(e, leftDrawerWidth, setLeftDrawerWidth, 1)}
            className="w-1 shrink-0 bg-transparent hover:bg-cyan-500/50 cursor-col-resize transition-colors"
          />

          {/* Center Preview */}
          <VideoPreviewStage
            project={project}
            currentTime={playback.currentTime}
            isPlaying={playback.isPlaying}
            loop={playback.loop}
            onTogglePlay={playback.togglePlay}
            onSeek={playback.seek}
            onStepFrames={playback.stepFrames}
            onToggleLoop={() => playback.setLoop((l) => !l)}
            onChangeResolution={(width, height) =>
              commit((p) => ({ ...p, settings: { ...p.settings, width, height } }))
            }
            selectedClipId={selectedClipId}
            onSelectClip={setSelectedClipId}
          />

          {/* Right Resize Handle */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize inspector"
            onPointerDown={(e) =>
              startHorizontalResize(e, rightInspectorWidth, setRightInspectorWidth, -1)
            }
            className="w-1 shrink-0 bg-transparent hover:bg-cyan-500/50 cursor-col-resize transition-colors"
          />

          {/* Right Properties Inspector */}
          <div style={{ width: `${rightInspectorWidth}px` }} className="shrink-0 border-l border-white/10">
            <PropertiesInspector
              project={project}
              selectedClip={selectedClip}
              onUpdateClip={(clipId, updater) =>
                commit((p) => ({
                  ...p,
                  clips: p.clips.map((c) => (c.id === clipId ? updater(c) : c)),
                }))
              }
              onDetachAudio={(clipId) => commit((p) => detachAudioFromClip(p, clipId))}
            />
          </div>
        </div>

        {/* Horizontal Timeline Resize Handle */}
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize timeline height"
          onPointerDown={startTimelineResize}
          className="h-1 shrink-0 bg-transparent hover:bg-cyan-500/50 cursor-row-resize transition-colors"
        />

        {/* Bottom Multitrack Timeline */}
        <div style={{ height: `${timelineHeight}px` }} className="shrink-0">
          <MultitrackTimeline
            project={project}
            currentTime={playback.currentTime}
            selectedClipId={selectedClipId}
            onSelectClip={setSelectedClipId}
            onSeek={playback.seek}
            onSplitAtPlayhead={handleSplitAtPlayhead}
            onDeleteSelected={handleDeleteSelected}
            onDuplicateSelected={() => {
              if (!selectedClipId) return;
              commit((p) => ({ ...p, clips: duplicateClipById(p.clips, selectedClipId) }));
            }}
            onDetachAudioSelected={() => {
              if (!selectedClipId) return;
              commit((p) => detachAudioFromClip(p, selectedClipId));
            }}
            onMoveClip={(clipId, newStartTime, newTrackId, snap) =>
              commit((p) => {
                const snapPoints = snap
                  ? [
                      0,
                      playback.currentTime,
                      ...p.clips
                        .filter((c) => c.id !== clipId)
                        .flatMap((c) => [c.startTime, c.startTime + c.duration]),
                    ]
                  : [];
                return {
                  ...p,
                  clips: moveClip(p.clips, clipId, newStartTime, newTrackId, snapPoints, snap ? 0.18 : 0),
                };
              })
            }
            onTrimClipLeft={(clipId, newStartTime) =>
              commit((p) => ({ ...p, clips: trimClipLeft(p.clips, clipId, newStartTime) }))
            }
            onTrimClipRight={(clipId, newEndTime) =>
              commit((p) => ({ ...p, clips: trimClipRight(p.clips, clipId, newEndTime) }))
            }
            onToggleTrackMute={(trackId) =>
              commit((p) => ({
                ...p,
                tracks: p.tracks.map((t) => (t.id === trackId ? { ...t, muted: !t.muted } : t)),
              }))
            }
            onToggleTrackLock={(trackId) =>
              commit((p) => ({
                ...p,
                tracks: p.tracks.map((t) => (t.id === trackId ? { ...t, locked: !t.locked } : t)),
              }))
            }
            onToggleTrackVisible={(trackId) =>
              commit((p) => ({
                ...p,
                tracks: p.tracks.map((t) =>
                  t.id === trackId ? { ...t, visible: !t.visible } : t
                ),
              }))
            }
            onAddTrack={(type: TrackType) =>
              commit((p) => ({
                ...p,
                tracks: [
                  ...p.tracks,
                  {
                    id: `track_${type[0]}_${Date.now().toString(36)}`,
                    name: `${type.charAt(0).toUpperCase() + type.slice(1)} ${
                      p.tracks.filter((t) => t.type === type).length + 1
                    }`,
                    type,
                    muted: false,
                    locked: false,
                    visible: true,
                    order: p.tracks.length,
                  },
                ],
              }))
            }
            onDropAssetOnTrack={(assetId, trackId, startTime) => {
              const asset = project.assets.find((a) => a.id === assetId);
              if (!asset) return;
              commit((p) => {
                const clip = createClipFromAsset(asset, trackId, startTime);
                setSelectedClipId(clip.id);
                return { ...p, clips: [...p.clips, clip] };
              });
            }}
          />
        </div>

        {/* Modals */}
        <ExportModal project={project} isOpen={exportOpen} onClose={() => setExportOpen(false)} />
        <ProjectsModal
          isOpen={projectsOpen}
          onClose={() => setProjectsOpen(false)}
          currentProject={project}
          onSelectProject={(nextProj) => {
            resetHistory(nextProj);
            setSelectedClipId(nextProj.clips[0]?.id ?? null);
            playback.seek(0);
          }}
        />
        <SettingsModal
          isOpen={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          project={project}
          capabilities={capabilities}
          onUpdateProjectSettings={(fps, backgroundColor) =>
            commit((p) => ({
              ...p,
              settings: { ...p.settings, fps, backgroundColor },
            }))
          }
        />
      </div>
    </MotionConfig>
  );
}
