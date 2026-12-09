import type { ExportConfig } from '../types/export';
import type { MediaAsset, OrbcutProject, TimelineClip } from '../types/project';

export function buildProbeArgs(filePath: string): string[] {
  return [
    '-v',
    'quiet',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    filePath,
  ];
}

function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%')
    .replace(/\n/g, ' ');
}

function buildAtempoFilters(speed: number): string[] {
  let remaining = Math.max(0.25, Math.min(4, speed));
  const filters: string[] = [];
  while (remaining > 2.0) { filters.push('atempo=2.0'); remaining /= 2.0; }
  while (remaining < 0.5) { filters.push('atempo=0.5'); remaining /= 0.5; }
  filters.push(`atempo=${remaining.toFixed(4)}`);
  return filters;
}

function buildClipFilterChain(clip: TimelineClip, width: number, height: number, fps: number): string {
  const parts: string[] = [];

  // Trim & speed (FFmpeg's setpts/atempo ranges are kept within safe editor limits).
  const clipSpeed = Math.max(0.25, Math.min(4, Number.isFinite(clip.speed) ? clip.speed : 1));
  if (clip.type === 'image') {
    parts.push(`fps=${fps}`);
  } else {
    const start = Math.max(0, clip.sourceStart).toFixed(3);
    const end = Math.max(clip.sourceStart + 0.05, clip.sourceStart + clip.duration * clipSpeed).toFixed(3);
    parts.push(`trim=start=${start}:end=${end}`, 'setpts=PTS-STARTPTS');
    if (Math.abs(clipSpeed - 1) > 0.01) {
      parts.push(`setpts=${(1 / clipSpeed).toFixed(3)}*PTS`);
    }
    parts.push(`fps=${fps}`);
  }

  // Scale to canvas fit with padding
  const targetW = Math.max(16, Math.round((width * clip.transform.scale) / 2) * 2);
  const targetH = Math.max(16, Math.round((height * clip.transform.scale) / 2) * 2);
  parts.push(`scale=${targetW}:${targetH}:force_original_aspect_ratio=decrease`, 'format=rgba');
  if (Math.abs(clip.transform.rotation) > 0.01) {
    parts.push(`rotate=${(clip.transform.rotation * Math.PI / 180).toFixed(5)}:ow=rotw(iw):oh=roth(ih):c=black@0`);
  }

  // Color & effects
  const b = clip.effects.brightness;
  const c = clip.effects.contrast;
  const s = clip.effects.grayscale ? 0 : clip.effects.saturation;
  if (Math.abs(b) > 0.001 || Math.abs(c - 1) > 0.001 || Math.abs(s - 1) > 0.001) {
    parts.push(`eq=brightness=${b.toFixed(2)}:contrast=${c.toFixed(2)}:saturation=${s.toFixed(2)}`);
  }
  if (clip.effects.sepia) {
    parts.push('colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131');
  }
  if (clip.effects.blur > 0.2) {
    parts.push(`boxblur=${Math.min(10, Math.round(clip.effects.blur))}:1`);
  }
  if (clip.effects.vignette > 0.05) {
    parts.push(`vignette=PI/${(4 - clip.effects.vignette * 2).toFixed(2)}`);
  }

  // Transitions (fade in / out)
  if (['fade', 'dissolve', 'wipe'].includes(clip.transitionIn.type) && clip.transitionIn.duration > 0) {
    parts.push(`fade=t=in:st=0:d=${Math.min(clip.duration / 2, clip.transitionIn.duration).toFixed(2)}:alpha=1`);
  }
  if (['fade', 'dissolve', 'wipe'].includes(clip.transitionOut.type) && clip.transitionOut.duration > 0) {
    const d = Math.min(clip.duration / 2, clip.transitionOut.duration);
    const st = Math.max(0, clip.duration - d);
    parts.push(`fade=t=out:st=${st.toFixed(2)}:d=${d.toFixed(2)}:alpha=1`);
  }

  // Opacity / alpha
  parts.push(`format=rgba,colorchannelmixer=aa=${Math.max(0.05, Math.min(1, clip.transform.opacity)).toFixed(2)}`);

  return parts.join(',');
}

export function buildExportArgs(
  project: OrbcutProject,
  config: ExportConfig,
  assetPathResolver: (asset: MediaAsset) => string,
  outputPath: string
): string[] {
  const assetMap = new Map(project.assets.map((a) => [a.id, a]));
  const trackMap = new Map(project.tracks.map((t) => [t.id, t]));

  const visualClips = project.clips
    .filter((c) => {
      const track = trackMap.get(c.trackId);
      return (
        track &&
        track.visible &&
        (c.type === 'video' || c.type === 'image') &&
        c.assetId &&
        assetMap.has(c.assetId)
      );
    })
    .sort((a, b) => a.startTime - b.startTime);

  const textClips = project.clips
    .filter((c) => {
      const track = trackMap.get(c.trackId);
      return track && track.visible && c.type === 'text' && c.text?.content.trim();
    })
    .sort((a, b) => a.startTime - b.startTime);

  const stickerClips = project.clips
    .filter((c) => {
      const track = trackMap.get(c.trackId);
      return track && track.visible && c.type === 'sticker' && c.sticker;
    })
    .sort((a, b) => a.startTime - b.startTime);

  const audioClips = project.clips
    .filter((c) => {
      const track = trackMap.get(c.trackId);
      const asset = c.assetId ? assetMap.get(c.assetId) : undefined;
      if (!track || !track.visible || track.muted || c.audio.muted || !asset) return false;
      if (c.type === 'audio') return true;
      if (c.type === 'video' && !c.audioDetached && Boolean(asset.audioCodec || asset.channels)) {
        return true;
      }
      return false;
    })
    .sort((a, b) => a.startTime - b.startTime);

  const totalDuration = Math.max(
    1,
    project.clips.reduce((max, c) => Math.max(max, c.startTime + c.duration), 0)
  );

  const args: string[] = ['-y'];
  const filterSteps: string[] = [];

  // Input 0: Base black canvas for full timeline duration
  args.push(
    '-f',
    'lavfi',
    '-i',
    `color=c=${project.settings.backgroundColor.replace('#', '0x')}:s=${config.width}x${config.height}:r=${config.fps}:d=${totalDuration.toFixed(3)}`
  );

  let nextInputIdx = 1;
  const clipInputMap = new Map<string, number>();

  for (const clip of visualClips) {
    const asset = assetMap.get(clip.assetId!)!;
    const resolvedPath = assetPathResolver(asset);
    if (clip.type === 'image') {
      args.push('-loop', '1', '-t', clip.duration.toFixed(3), '-i', resolvedPath);
    } else {
      args.push('-i', resolvedPath);
    }
    clipInputMap.set(clip.id, nextInputIdx++);
  }

  for (const clip of audioClips) {
    if (clipInputMap.has(clip.id)) continue;
    const asset = assetMap.get(clip.assetId!)!;
    args.push('-i', assetPathResolver(asset));
    clipInputMap.set(clip.id, nextInputIdx++);
  }

  let currentVideoLabel = '[0:v]';

  visualClips.forEach((clip, idx) => {
    const inputIdx = clipInputMap.get(clip.id)!;
    const prepLabel = `[vprep${idx}]`;
    const shiftedLabel = `[vshift${idx}]`;
    const outLabel = `[vcomp${idx}]`;

    const chain = buildClipFilterChain(clip, config.width, config.height, config.fps);
    filterSteps.push(`[${inputIdx}:v]${chain}${prepLabel}`);
    filterSteps.push(
      `${prepLabel}setpts=PTS+${clip.startTime.toFixed(3)}/TB${shiftedLabel}`
    );
    const start = clip.startTime;
    const end = clip.startTime + clip.duration;
    const baseX = `(W-w)/2+(${Math.round(clip.transform.x)})`;
    const baseY = `(H-h)/2+(${Math.round(clip.transform.y)})`;
    let xExpr = baseX;
    if (clip.transitionIn.type === 'slide-left' && clip.transitionIn.duration > 0) {
      const d = Math.min(clip.transitionIn.duration, clip.duration / 2);
      xExpr = `if(lt(t,${(start + d).toFixed(3)}),(W-w)/2+(1-(t-${start.toFixed(3)})/${d.toFixed(3)})*W+(${Math.round(clip.transform.x)}),${baseX})`;
    }
    if (clip.transitionOut.type === 'slide-left' && clip.transitionOut.duration > 0) {
      const d = Math.min(clip.transitionOut.duration, clip.duration / 2);
      xExpr = `if(gt(t,${(end - d).toFixed(3)}),(W-w)/2-((t-${(end-d).toFixed(3)})/${d.toFixed(3)})*W+(${Math.round(clip.transform.x)}),${xExpr})`;
    }
    filterSteps.push(
      `${currentVideoLabel}${shiftedLabel}overlay=x='${xExpr}':y='${baseY}':enable='between(t,${start.toFixed(3)},${end.toFixed(3)})':eof_action=pass${outLabel}`
    );
    currentVideoLabel = outLabel;
  });

  // Burn in text overlays via drawtext
  textClips.forEach((clip, idx) => {
    if (!clip.text) return;
    const outLabel = `[vtxt${idx}]`;
    const safeText = escapeDrawtext(clip.text.content);
    const fontSize = Math.max(14, Math.round(clip.text.fontSize * (config.height / 720)));
    const yExpr = `(h-text_h)/2+(${Math.round(clip.transform.y * (config.height / 720))})`;
    const xExpr = `(w-text_w)/2+(${Math.round(clip.transform.x * (config.width / 1280))})`;
    const alignX = clip.text.align === 'left' ? `(${xExpr.replace('(w-text_w)/2', '0')})`
      : clip.text.align === 'right' ? `(w-text_w+${Math.round(clip.transform.x)})` : xExpr;
    const boxPart = clip.text.showBackground
      ? `:box=1:boxcolor=${clip.text.backgroundColor || 'black'}@0.85:boxborderw=10`
      : '';
    filterSteps.push(
      `${currentVideoLabel}drawtext=text='${safeText}':fontsize=${fontSize}:fontcolor=${clip.text.color}:x=${alignX}:y=${yExpr}${boxPart}:enable='between(t,${clip.startTime.toFixed(3)},${(clip.startTime + clip.duration).toFixed(3)})'${outLabel}`
    );
    currentVideoLabel = outLabel;
  });

  // Render sticker overlays as timed vector-like shapes and optional labels.
  stickerClips.forEach((clip, idx) => {
    if (!clip.sticker) return;
    const outLabel = `[vstk${idx}]`;
    const size = Math.max(24, Math.round(112 * clip.transform.scale));
    const x = `(iw-${size})/2+${Math.round(clip.transform.x)}`;
    const y = `(ih-${size})/2+${Math.round(clip.transform.y)}`;
    const color = clip.sticker.color || '#22d3ee';
    const box = `${currentVideoLabel}drawbox=x=${x}:y=${y}:w=${size}:h=${size}:color=${color}@${Math.max(0.1, Math.min(1, clip.transform.opacity)).toFixed(2)}:t=fill:enable='between(t,${clip.startTime.toFixed(3)},${(clip.startTime + clip.duration).toFixed(3)})'`;
    const label = clip.sticker.label ? `,drawtext=text='${escapeDrawtext(clip.sticker.label)}':fontsize=${Math.max(12, Math.round(20 * clip.transform.scale))}:fontcolor=white:x=(main_w-text_w)/2+${Math.round(clip.transform.x)}:y=(main_h-text_h)/2+${Math.round(clip.transform.y)}:enable='between(t,${clip.startTime.toFixed(3)},${(clip.startTime + clip.duration).toFixed(3)})'` : '';
    filterSteps.push(`${box}${label}${outLabel}`);
    currentVideoLabel = outLabel;
  });

  // Audio mixing
  let finalAudioLabel = '';
  if (audioClips.length > 0) {
    const audioLabels: string[] = [];
    audioClips.forEach((clip, idx) => {
      const inputIdx = clipInputMap.get(clip.id)!;
      const aLabel = `[aud${idx}]`;
      const delayMs = Math.round(clip.startTime * 1000);
      const clipSpeed = Math.max(0.25, Math.min(4, Number.isFinite(clip.speed) ? clip.speed : 1));
      const trimStart = Math.max(0, clip.sourceStart).toFixed(3);
      const trimEnd = Math.max(clip.sourceStart + 0.05, clip.sourceStart + clip.duration * clipSpeed).toFixed(3);
      const vol = Math.max(0, Math.min(2, clip.audio.volume)).toFixed(2);
      const aFilters = [
        `atrim=start=${trimStart}:end=${trimEnd}`,
        'asetpts=PTS-STARTPTS',
        ...buildAtempoFilters(clipSpeed),
        `volume=${vol}`,
        `adelay=${delayMs}|${delayMs}`,
      ];
      if (clip.audio.fadeIn > 0) {
        aFilters.push(`afade=t=in:st=0:d=${clip.audio.fadeIn.toFixed(2)}`);
      }
      if (clip.audio.fadeOut > 0) {
        const st = Math.max(0, clip.duration - clip.audio.fadeOut);
        aFilters.push(`afade=t=out:st=${st.toFixed(2)}:d=${clip.audio.fadeOut.toFixed(2)}`);
      }
      filterSteps.push(`[${inputIdx}:a]${aFilters.join(',')}${aLabel}`);
      audioLabels.push(aLabel);
    });

    if (audioLabels.length === 1) {
      finalAudioLabel = audioLabels[0];
    } else {
      finalAudioLabel = '[amixed]';
      filterSteps.push(
        `${audioLabels.join('')}amix=inputs=${audioLabels.length}:duration=longest:dropout_transition=0${finalAudioLabel}`
      );
    }
  } else {
    // Generate silent audio track matching timeline duration so output always has valid audio stream
    args.push('-f', 'lavfi', '-t', totalDuration.toFixed(3), '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000');
    finalAudioLabel = `[${nextInputIdx}:a]`;
  }

  if (filterSteps.length > 0) {
    args.push('-filter_complex', filterSteps.join(';'));
  }

  args.push('-map', currentVideoLabel, '-map', finalAudioLabel);

  // Codecs & container settings
  const videoCodec =
    config.container === 'webm'
      ? 'libvpx-vp9'
      : config.videoCodec || 'libx264';
  const audioCodec =
    config.container === 'webm'
      ? 'libopus'
      : config.audioCodec || 'aac';

  args.push(
    '-c:v',
    videoCodec,
    '-b:v',
    `${config.videoBitrateKbps}k`,
    '-r',
    String(config.fps),
    '-pix_fmt',
    'yuv420p'
  );

  if (videoCodec === 'libx264') {
    args.push('-preset', config.preset === 'draft' ? 'ultrafast' : 'medium', '-movflags', '+faststart');
  }

  args.push(
    '-c:a',
    audioCodec,
    '-b:a',
    `${config.audioBitrateKbps}k`,
    '-t',
    totalDuration.toFixed(3),
    '-progress',
    'pipe:1',
    '-nostats',
    outputPath
  );

  return args;
}
