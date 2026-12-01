import {
  assertNever,
  TimelinePlanSchema,
  type SemanticBlock,
  type TimelinePlan,
  type TimelineTrack,
  type TrackItem,
} from '@kore/contracts';
import type { MediaSqliteStore } from '@kore/media-scanner';

function createMediaTrackItem(
  id: string,
  shotId: string,
  startFrame: number,
  durationInFrames: number,
  fps: number,
  enterTransition: TrackItem['enterTransition'],
  store: MediaSqliteStore
): TrackItem {
  const found = store.getShotById(shotId);
  if (!found) {
    throw new Error(`Referenced shotId "${shotId}" was not found in SQLite media index`);
  }

  const { shot, asset } = found;
  if (asset.kind === 'video') {
    const desiredSec = durationInFrames / fps;
    const trimStartSec = shot.startSec;
    const maxEnd =
      shot.endSec > shot.startSec
        ? Math.min(asset.durationSec > 0 ? asset.durationSec : shot.endSec, shot.endSec)
        : asset.durationSec > 0
          ? asset.durationSec
          : shot.endSec;
    const trimEndSec = Math.min(maxEnd, Math.max(trimStartSec + 0.5, trimStartSec + desiredSec));
    const effectiveFrames = Math.max(
      1,
      Math.min(durationInFrames, Math.floor((trimEndSec - trimStartSec) * fps))
    );

    return {
      id,
      startFrame,
      durationInFrames: effectiveFrames,
      enterTransition,
      exitTransition: 'none',
      keyframes: [],
      payload: {
        kind: 'video_clip',
        assetId: asset.id,
        shotId: shot.id,
        trimStartSec: Number(trimStartSec.toFixed(3)),
        trimEndSec: Number(trimEndSec.toFixed(3)),
        playbackRate: 1,
        volume: 0.9,
        fit: 'cover',
      },
    };
  }

  return {
    id,
    startFrame,
    durationInFrames,
    enterTransition,
    exitTransition: 'none',
    keyframes: [],
    payload: {
      kind: 'photo_motion',
      assetId: asset.id,
      shotId: shot.id,
      motionPreset: 'ken_burns_in',
      fit: 'cover',
      frameStyle: 'full',
    },
  };
}

export function compileBlocksToTracks(
  blocks: SemanticBlock[],
  fps: 24 | 30 | 60,
  store: MediaSqliteStore
): { tracks: TimelineTrack[]; durationInFrames: number } {
  const mediaItems: TrackItem[] = [];
  const graphicItems: TrackItem[] = [];
  const textItems: TrackItem[] = [];
  const audioItems: TrackItem[] = [];

  let cursorFrame = 0;
  let itemSeq = 0;

  for (const block of blocks) {
    switch (block.blockType) {
      case 'hero_intro': {
        const frames = Math.max(15, Math.round(block.durationSec * fps));
        const mediaItem = createMediaTrackItem(
          `m_${(itemSeq += 1)}`,
          block.shotId,
          cursorFrame,
          frames,
          fps,
          'flash',
          store
        );
        mediaItems.push(mediaItem);
        textItems.push({
          id: `t_${(itemSeq += 1)}`,
          startFrame: cursorFrame,
          durationInFrames: mediaItem.durationInFrames,
          enterTransition: 'slide_up',
          exitTransition: 'crossfade',
          keyframes: [],
          payload: {
            kind: 'kinetic_text',
            text: block.headline,
            animationStyle: 'slam',
            fontSizePx: 84,
            color: '#FFFFFF',
            align: 'center',
            position: { xPct: 50, yPct: 45 },
          },
        });
        if (block.subtitle || block.badgeText) {
          graphicItems.push({
            id: `g_${(itemSeq += 1)}`,
            startFrame: cursorFrame + Math.min(8, mediaItem.durationInFrames - 1),
            durationInFrames: Math.max(1, mediaItem.durationInFrames - 8),
            enterTransition: 'crossfade',
            exitTransition: 'none',
            keyframes: [],
            payload: {
              kind: 'graphic_badge',
              variant: 'glass_card',
              primaryText: block.subtitle ?? block.badgeText ?? '',
              secondaryText: block.subtitle ? block.badgeText : undefined,
              position: { xPct: 50, yPct: 60 },
            },
          });
        }
        cursorFrame += mediaItem.durationInFrames;
        break;
      }

      case 'beat_montage': {
        for (const cut of block.cuts) {
          const frames = Math.max(12, Math.round(cut.durationSec * fps));
          const mediaItem = createMediaTrackItem(
            `m_${(itemSeq += 1)}`,
            cut.shotId,
            cursorFrame,
            frames,
            fps,
            block.transitionStyle,
            store
          );
          mediaItems.push(mediaItem);
          audioItems.push({
            id: `a_${(itemSeq += 1)}`,
            startFrame: cursorFrame,
            durationInFrames: Math.min(15, mediaItem.durationInFrames),
            enterTransition: 'none',
            exitTransition: 'none',
            keyframes: [],
            payload: {
              kind: 'audio_cue',
              builtInCue: 'whoosh',
              volume: 0.5,
            },
          });
          if (cut.captionText) {
            textItems.push({
              id: `t_${(itemSeq += 1)}`,
              startFrame: cursorFrame,
              durationInFrames: mediaItem.durationInFrames,
              enterTransition: 'cut',
              exitTransition: 'none',
              keyframes: [],
              payload: {
                kind: 'kinetic_text',
                text: cut.captionText,
                animationStyle: 'word_pop',
                fontSizePx: 60,
                color: '#FFFFFF',
                align: 'center',
                position: { xPct: 50, yPct: 80 },
              },
            });
          }
          cursorFrame += mediaItem.durationInFrames;
        }
        break;
      }

      case 'gear_callout': {
        const frames = Math.max(15, Math.round(block.durationSec * fps));
        const mediaItem = createMediaTrackItem(
          `m_${(itemSeq += 1)}`,
          block.shotId,
          cursorFrame,
          frames,
          fps,
          'whip_pan',
          store
        );
        mediaItems.push(mediaItem);
        graphicItems.push({
          id: `g_${(itemSeq += 1)}`,
          startFrame: cursorFrame,
          durationInFrames: mediaItem.durationInFrames,
          enterTransition: 'slide_left',
          exitTransition: 'crossfade',
          keyframes: [],
          payload: {
            kind: 'graphic_badge',
            variant: 'gear_pointer',
            primaryText: block.gearName,
            secondaryText: block.teamBadge ?? block.highlightLabel,
            position: { xPct: block.anchorXPct, yPct: block.anchorYPct },
          },
        });
        cursorFrame += mediaItem.durationInFrames;
        break;
      }

      case 'stat_story_card': {
        const frames = Math.max(15, Math.round(block.durationSec * fps));
        const mediaItem = createMediaTrackItem(
          `m_${(itemSeq += 1)}`,
          block.shotId,
          cursorFrame,
          frames,
          fps,
          'crossfade',
          store
        );
        mediaItems.push(mediaItem);
        graphicItems.push({
          id: `g_${(itemSeq += 1)}`,
          startFrame: cursorFrame,
          durationInFrames: mediaItem.durationInFrames,
          enterTransition: 'slide_up',
          exitTransition: 'crossfade',
          keyframes: [],
          payload: {
            kind: 'graphic_badge',
            variant: 'scoreboard',
            primaryText: block.headline,
            stats: block.stats,
            position: { xPct: 50, yPct: 78 },
          },
        });
        cursorFrame += mediaItem.durationInFrames;
        break;
      }

      case 'team_spotlight': {
        const frames = Math.max(15, Math.round(block.durationSec * fps));
        const spotlightStartFrame = cursorFrame;

        if (block.supportingShotIds.length > 0) {
          const allShotIds = [block.shotId, ...block.supportingShotIds];
          const count = allShotIds.length;
          const baseFrames = Math.max(12, Math.floor(frames / count));
          const remainder = frames >= count * 12 ? frames - baseFrames * count : 0;

          for (let i = 0; i < count; i += 1) {
            const sliceFrames = baseFrames + (i < remainder ? 1 : 0);
            const mediaItem = createMediaTrackItem(
              `m_${(itemSeq += 1)}`,
              allShotIds[i]!,
              cursorFrame,
              sliceFrames,
              fps,
              i === 0 ? 'slide_up' : 'cut',
              store
            );
            mediaItems.push(mediaItem);
            cursorFrame += mediaItem.durationInFrames;
          }
        } else {
          const mediaItem = createMediaTrackItem(
            `m_${(itemSeq += 1)}`,
            block.shotId,
            cursorFrame,
            frames,
            fps,
            'slide_up',
            store
          );
          mediaItems.push(mediaItem);
          cursorFrame += mediaItem.durationInFrames;
        }

        const spotlightDurationFrames = Math.max(1, cursorFrame - spotlightStartFrame);
        graphicItems.push({
          id: `g_${(itemSeq += 1)}`,
          startFrame: spotlightStartFrame,
          durationInFrames: spotlightDurationFrames,
          enterTransition: 'slide_left',
          exitTransition: 'crossfade',
          keyframes: [],
          payload: {
            kind: 'graphic_badge',
            variant: 'lower_third',
            primaryText: block.teamName,
            secondaryText: block.subtitle,
            position: { xPct: 50, yPct: 84 },
          },
        });
        break;
      }

      case 'outro_cta': {
        const frames = Math.max(15, Math.round(block.durationSec * fps));
        const mediaItem = createMediaTrackItem(
          `m_${(itemSeq += 1)}`,
          block.shotId,
          cursorFrame,
          frames,
          fps,
          'crossfade',
          store
        );
        mediaItems.push(mediaItem);
        textItems.push({
          id: `t_${(itemSeq += 1)}`,
          startFrame: cursorFrame,
          durationInFrames: mediaItem.durationInFrames,
          enterTransition: 'slide_up',
          exitTransition: 'none',
          keyframes: [],
          payload: {
            kind: 'kinetic_text',
            text: `${block.headline}\n${block.ctaText}`,
            animationStyle: 'stagger_lines',
            fontSizePx: 68,
            color: '#FFFFFF',
            align: 'center',
            position: { xPct: 50, yPct: 50 },
          },
        });
        if (block.eventTag && block.eventTag.trim().length > 0) {
          graphicItems.push({
            id: `g_${(itemSeq += 1)}`,
            startFrame: cursorFrame,
            durationInFrames: mediaItem.durationInFrames,
            enterTransition: 'crossfade',
            exitTransition: 'none',
            keyframes: [],
            payload: {
              kind: 'graphic_badge',
              variant: 'glass_card',
              primaryText: block.eventTag,
              position: { xPct: 50, yPct: 72 },
            },
          });
        }
        cursorFrame += mediaItem.durationInFrames;
        break;
      }

      default:
        assertNever(block);
    }
  }

  const tracks: TimelineTrack[] = [{ id: 'track_media', trackType: 'video_or_photo', items: mediaItems }];
  if (graphicItems.length > 0) {
    tracks.push({ id: 'track_graphics', trackType: 'overlay_graphic', items: graphicItems });
  }
  if (textItems.length > 0) {
    tracks.push({ id: 'track_text', trackType: 'typography', items: textItems });
  }
  if (audioItems.length > 0) {
    tracks.push({ id: 'track_audio', trackType: 'audio', items: audioItems });
  }

  return {
    tracks,
    durationInFrames: Math.max(30, cursorFrame),
  };
}

export function validateAndNormalizeTimelinePlan(
  candidate: unknown,
  store: MediaSqliteStore
): { valid: true; plan: TimelinePlan } | { valid: false; errors: string[] } {
  const rawObj =
    candidate && typeof candidate === 'object' && !Array.isArray(candidate)
      ? ({ ...(candidate as Record<string, unknown>) } as Record<string, unknown>)
      : null;

  if (!rawObj) {
    return { valid: false, errors: ['Plan root must be a JSON object'] };
  }

  // If semantic blocks are supplied and tracks are omitted/empty, compile blocks into tracks first
  if (
    Array.isArray(rawObj.blocks) &&
    rawObj.blocks.length > 0 &&
    (!Array.isArray(rawObj.tracks) || rawObj.tracks.length === 0)
  ) {
    try {
      const fpsVal = rawObj.fps === 24 || rawObj.fps === 60 ? rawObj.fps : 30;
      const parsedBlocks = TimelinePlanSchema.shape.blocks.parse(rawObj.blocks);
      const compiled = compileBlocksToTracks(parsedBlocks, fpsVal, store);
      rawObj.tracks = compiled.tracks;
      rawObj.durationInFrames = compiled.durationInFrames;
    } catch (err) {
      return {
        valid: false,
        errors: [err instanceof Error ? err.message : String(err)],
      };
    }
  }

  const parsed = TimelinePlanSchema.safeParse(rawObj);
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`),
    };
  }

  const plan = parsed.data;
  const errors: string[] = [];
  let preClampMaxEndFrame = 0;
  let anyItemClamped = false;

  for (const track of plan.tracks) {
    for (const item of track.items) {
      const preClampItemEnd = item.startFrame + item.durationInFrames;
      if (preClampItemEnd > preClampMaxEndFrame) {
        preClampMaxEndFrame = preClampItemEnd;
      }

      const payload = item.payload;
      switch (payload.kind) {
        case 'video_clip': {
          const asset = store.getAssetById(payload.assetId);
          if (!asset) {
            errors.push(`video_clip item "${item.id}" references unknown assetId "${payload.assetId}"`);
            break;
          }
          if (asset.kind !== 'video') {
            errors.push(
              `video_clip item "${item.id}" references image asset "${payload.assetId}" (use photo_motion instead)`
            );
            break;
          }
          if (payload.shotId) {
            const shotEntry = store.getShotById(payload.shotId);
            if (!shotEntry) {
              errors.push(`video_clip item "${item.id}" references unknown shotId "${payload.shotId}"`);
              break;
            }
            if (shotEntry.asset.id !== payload.assetId) {
              errors.push(
                `video_clip item "${item.id}" shotId "${payload.shotId}" belongs to asset "${shotEntry.asset.id}", not "${payload.assetId}"`
              );
              break;
            }
          }
          if (payload.trimEndSec <= payload.trimStartSec) {
            errors.push(
              `video_clip "${item.id}" trimEndSec (${payload.trimEndSec}s) must be greater than trimStartSec (${payload.trimStartSec}s)`
            );
            break;
          }
          if (payload.trimStartSec >= asset.durationSec) {
            errors.push(
              `video_clip "${item.id}" trimStartSec (${payload.trimStartSec}s) >= source duration (${asset.durationSec}s)`
            );
            break;
          }
          if (payload.trimEndSec > asset.durationSec + 0.5) {
            errors.push(
              `video_clip "${item.id}" trimEndSec (${payload.trimEndSec}s) exceeds source duration (${asset.durationSec}s)`
            );
            break;
          }
          payload.trimEndSec = Math.min(payload.trimEndSec, asset.durationSec);
          const neededSourceSec = (item.durationInFrames / plan.fps) * payload.playbackRate;
          const availableSec = payload.trimEndSec - payload.trimStartSec;
          if (neededSourceSec > availableSec + 0.5) {
            errors.push(
              `video_clip "${item.id}" requires ${neededSourceSec.toFixed(3)}s of source media at ${payload.playbackRate}x playback, exceeding trim window (${availableSec.toFixed(3)}s)`
            );
            break;
          }
          if (neededSourceSec > availableSec + 0.05) {
            const clampedFrames = Math.max(
              1,
              Math.floor(((availableSec + 1e-9) / payload.playbackRate) * plan.fps)
            );
            if (clampedFrames < item.durationInFrames) {
              item.durationInFrames = clampedFrames;
              anyItemClamped = true;
            }
          }
          break;
        }

        case 'photo_motion': {
          const asset = store.getAssetById(payload.assetId);
          if (!asset) {
            errors.push(`photo_motion item "${item.id}" references unknown assetId "${payload.assetId}"`);
            break;
          }
          if (asset.kind !== 'image') {
            errors.push(
              `photo_motion item "${item.id}" references video asset "${payload.assetId}" (use video_clip instead)`
            );
            break;
          }
          if (payload.shotId) {
            const shotEntry = store.getShotById(payload.shotId);
            if (!shotEntry) {
              errors.push(`photo_motion item "${item.id}" references unknown shotId "${payload.shotId}"`);
              break;
            }
            if (shotEntry.asset.id !== payload.assetId) {
              errors.push(
                `photo_motion item "${item.id}" shotId "${payload.shotId}" belongs to asset "${shotEntry.asset.id}", not "${payload.assetId}"`
              );
              break;
            }
          }
          break;
        }

        case 'kinetic_text':
        case 'graphic_badge':
        case 'audio_cue': {
          if (payload.kind === 'audio_cue' && payload.sourceAssetId) {
            const audioAsset = store.getAssetById(payload.sourceAssetId);
            if (!audioAsset) {
              errors.push(
                `audio_cue item "${item.id}" references unknown sourceAssetId "${payload.sourceAssetId}"`
              );
            }
          }
          break;
        }

        default:
          assertNever(payload);
      }
    }
  }

  let actualMaxEndFrame = 0;
  for (const track of plan.tracks) {
    for (const item of track.items) {
      const itemEnd = item.startFrame + item.durationInFrames;
      if (itemEnd > actualMaxEndFrame) {
        actualMaxEndFrame = itemEnd;
      }
    }
  }

  if (plan.durationInFrames < actualMaxEndFrame) {
    plan.durationInFrames = actualMaxEndFrame;
  } else if (anyItemClamped && actualMaxEndFrame > 0 && plan.durationInFrames <= preClampMaxEndFrame) {
    plan.durationInFrames = actualMaxEndFrame;
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }
  return { valid: true, plan };
}
