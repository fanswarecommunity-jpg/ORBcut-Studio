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

function buildClipFilterChain(clip: TimelineClip, width: number, height: number, fps: number): string {
  const parts: string[] = [];

  // Trim & speed
  if (clip.type === 'image') {
    parts.push(`fps=${fps}`);
  } else {
    const start = Math.max(0, clip.sourceStart).toFixed(3);
    const end = Math.max(clip.sourceStart + 0.05, clip.sourceStart + clip.duration * clip.speed).toFixed(3);
    parts.push(`trim=start=${start}:end=${end}`, 'setpts=PTS-STARTPTS');
    if (Math.abs(clip.speed - 1) > 0.01) {
      parts.push(`setpts=${(1 / clip.speed).toFixed(3)}*PTS`);
    }
    parts.push(`fps=${fps}`);
  }

  // Scale to canvas while preserving the source aspect ratio.
  const targetW = Math.max(16, Math.round((width * clip.transform.scale) / 2) * 2);
  const targetH = Math.max(16, Math.round((height * clip.transform.scale) / 2) * 2);
  parts.push(
    `scale=${targetW}:${targetH}:force_original_aspect_ratio=decrease`,
    'setsar=1'
  );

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

  // Alpha-based fades composite cleanly over lower tracks instead of fading to black.
  parts.push('format=rgba');
  if (clip.transitionIn.type !== 'none' && clip.transitionIn.duration > 0) {
    parts.push(`fade=t=in:st=0:d=${Math.min(clip.duration / 2, clip.transitionIn.duration).toFixed(2)}:alpha=1`);
  }
  if (clip.transitionOut.type !== 'none' && clip.transitionOut.duration > 0) {
    const d = Math.min(clip.duration / 2, clip.transitionOut.duration);
    const st = Math.max(0, clip.duration - d);
    parts.push(`fade=t=out:st=${st.toFixed(2)}:d=${d.toFixed(2)}:alpha=1`);
  }

  if (Math.abs(clip.transform.rotation) > 0.01) {
    parts.push(`rotate=${(clip.transform.rotation * Math.PI / 180).toFixed(5)}:ow=rotw(iw):oh=roth(ih):c=black@0`);
  }

  // Opacity / alpha
  if (clip.transform.opacity < 0.99) {
    parts.push(`format=rgba,colorchannelmixer=aa=${Math.max(0, Math.min(1, clip.transform.opacity)).toFixed(2)}`);
  }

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
    .filter((c) => trackMap.get(c.trackId)?.visible && c.type === 'sticker' && c.sticker)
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
    project.clips.reduce((max, c) => Math.max(max, c.startTime + c.duration), 0),
    project.captions.reduce((max, cue) => Math.max(max, cue.endTime), 0)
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
    const slideIn = clip.transitionIn.type === 'slide-left' && clip.transitionIn.duration > 0
      ? `if(lt(t\,${(clip.startTime + clip.transitionIn.duration).toFixed(3)})\,W-w-(t-${clip.startTime.toFixed(3)})*W/${clip.transitionIn.duration.toFixed(3)}\,0)` : '0';
    const slideOut = clip.transitionOut.type === 'slide-left' && clip.transitionOut.duration > 0
      ? `if(gt(t\,${(clip.startTime + clip.duration - clip.transitionOut.duration).toFixed(3)})\,(t-${(clip.startTime + clip.duration - clip.transitionOut.duration).toFixed(3)})*W/${clip.transitionOut.duration.toFixed(3)}\,0)` : '0';
    filterSteps.push(
      `${currentVideoLabel}${shiftedLabel}overlay=x='(W-w)/2+${Math.round(clip.transform.x * (config.width / 1280))}+${slideIn}-${slideOut}':y='(H-h)/2+${Math.round(clip.transform.y * (config.height / 720))}':enable='between(t,${clip.startTime.toFixed(3)},${(clip.startTime + clip.duration).toFixed(3)})':eof_action=pass${outLabel}`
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
    const offsetX = Math.round(clip.transform.x * (config.width / 1280));
    const xExpr = clip.text.align === 'left' ? `40+(${offsetX})` : clip.text.align === 'right' ? `w-text_w-40+(${offsetX})` : `(w-text_w)/2+(${offsetX})`;
    const textColor = /^#[0-9a-fA-F]{6}$/.test(clip.text.color) ? `0x${clip.text.color.slice(1)}` : clip.text.color;
    const bgColor = /^#[0-9a-fA-F]{6}$/.test(clip.text.backgroundColor) ? `0x${clip.text.backgroundColor.slice(1)}@0.75` : 'black@0.75';
    const boxPart = clip.text.showBackground ? `:box=1:boxcolor=${bgColor}:boxborderw=10` : '';
    filterSteps.push(
      `${currentVideoLabel}drawtext=text='${safeText}':fontsize=${fontSize}:fontcolor=${textColor}:x=${xExpr}:y=${yExpr}:borderw=${clip.text.fontWeight >= 700 ? 1 : 0}${boxPart}:enable='between(t,${clip.startTime.toFixed(3)},${(clip.startTime + clip.duration).toFixed(3)})'${outLabel}`
    );
    currentVideoLabel = outLabel;
  });

  // Burn subtitle cues into the final video (useful for social exports).
  project.captions.forEach((cue, idx) => {
    const outLabel = `[vcap${idx}]`;
    const caption = escapeDrawtext(cue.text);
    filterSteps.push(`${currentVideoLabel}drawtext=text='${caption}':fontsize=${Math.max(18, Math.round(config.height / 34))}:fontcolor=white:borderw=2:bordercolor=black@0.9:box=1:boxcolor=black@0.45:boxborderw=8:x=(w-text_w)/2:y=h-text_h-48:enable='between(t,${cue.startTime.toFixed(3)},${cue.endTime.toFixed(3)})'${outLabel}`);
    currentVideoLabel = outLabel;
  });

  // Render native vector-style sticker overlays directly in FFmpeg.
  stickerClips.forEach((clip, idx) => {
    const outLabel = `[vstk${idx}]`;
    const color = /^#[0-9a-fA-F]{6}$/.test(clip.sticker?.color || '') ? `0x${clip.sticker!.color.slice(1)}` : 'white';
    const colorBox = /^#[0-9a-fA-F]{6}$/.test(clip.sticker?.color || '') ? `${clip.sticker!.color}@0.9` : 'white@0.9';
    const x = `(w-text_w)/2+(${Math.round(clip.transform.x * config.width / 1280)})`;
    const y = `(h-text_h)/2+(${Math.round(clip.transform.y * config.height / 720)})`;
    const shape = clip.sticker?.shape || 'badge';
    const glyph = shape === 'arrow' ? '➜ ' : shape === 'orb' ? '● ' : shape === 'starburst' ? '✦ ' : '';
    const label = escapeDrawtext(`${glyph}${clip.sticker?.label || ''}`);
    const enable = `between(t,${clip.startTime.toFixed(3)},${(clip.startTime + clip.duration).toFixed(3)})`;
    if (shape === 'frame') {
      const frameLabel = `[vstkframe${idx}]`;
      filterSteps.push(`${currentVideoLabel}drawbox=x=iw*0.12:y=ih*0.12:w=iw*0.76:h=ih*0.76:color=${colorBox}:t=8:enable='${enable}'${frameLabel}`);
      filterSteps.push(`${frameLabel}drawtext=text='${label}':fontsize=${Math.max(18, Math.round(clip.transform.scale * 34))}:fontcolor=${color}:borderw=3:bordercolor=black@0.55:x=${x}:y=${y}:enable='${enable}'${outLabel}`);
    } else {
      const badge = shape === 'badge' ? `:box=1:boxcolor=${colorBox}:boxborderw=12` : '';
      filterSteps.push(`${currentVideoLabel}drawtext=text='${label}':fontsize=${Math.max(18, Math.round(clip.transform.scale * 38))}:fontcolor=${color}:borderw=3:bordercolor=black@0.55:x=${x}:y=${y}${badge}:enable='${enable}'${outLabel}`);
    }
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
      const trimStart = Math.max(0, clip.sourceStart).toFixed(3);
      const trimEnd = Math.max(clip.sourceStart + 0.05, clip.sourceStart + clip.duration * clip.speed).toFixed(3);
      const vol = Math.max(0, Math.min(2, clip.audio.volume)).toFixed(2);
      const aFilters = [
        `atrim=start=${trimStart}:end=${trimEnd}`,
        'asetpts=PTS-STARTPTS',
        `volume=${vol}`,
        `adelay=${delayMs}|${delayMs}`,
      ];
      if (Math.abs(clip.speed - 1) > 0.01) {
        let remaining = Math.max(0.25, Math.min(4, clip.speed));
        while (remaining < 0.5) { aFilters.push('atempo=0.5'); remaining /= 0.5; }
        while (remaining > 2) { aFilters.push('atempo=2'); remaining /= 2; }
        aFilters.push(`atempo=${remaining.toFixed(3)}`);
      }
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
