import { randomUUID } from 'node:crypto';
import type { ContentSuggestion } from '@kore/contracts';
import type { MediaSqliteStore } from '@kore/media-scanner';

function titleCase(input: string): string {
  return input
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(' ');
}

export interface PatternEngineOptions {
  maxSuggestions?: number;
  persist?: boolean;
}

export class PatternEngine {
  private readonly store: MediaSqliteStore;

  constructor(config: { store: MediaSqliteStore }) {
    this.store = config.store;
  }

  async generateSuggestions(
    scanRoot?: string,
    options?: PatternEngineOptions
  ): Promise<ContentSuggestion[]> {
    const entries = this.store.listAllShotsWithAssets(scanRoot);
    if (entries.length === 0) {
      return [];
    }

    const suggestions: ContentSuggestion[] = [];

    // Group shots by inferred team / top-level folder
    const byTeam = new Map<string, typeof entries>();
    const byGear = new Map<string, { shots: typeof entries; teams: Set<string> }>();

    for (const entry of entries) {
      const team =
        entry.shot.analysis?.teamName ??
        entry.asset.folderTags[0] ??
        'Featured Event';
      const teamBucket = byTeam.get(team) ?? [];
      teamBucket.push(entry);
      byTeam.set(team, teamBucket);

      const gearCandidates = new Set<string>(
        (entry.shot.analysis?.detectedGear ?? []).map((g) => g.trim().toLowerCase())
      );
      for (const folderTag of entry.asset.folderTags) {
        if (/goggle|proflex|marker|jersey|jt\b/i.test(folderTag)) {
          gearCandidates.add(folderTag.trim().toLowerCase());
        }
      }

      for (const gearKey of gearCandidates) {
        if (!gearKey) {
          continue;
        }
        const curr = byGear.get(gearKey) ?? { shots: [], teams: new Set<string>() };
        curr.shots.push(entry);
        curr.teams.add(team);
        byGear.set(gearKey, curr);
      }
    }

    // Engine A: Social Hype Reels & Team Spotlights
    const sortedTeams = [...byTeam.entries()].sort((a, b) => {
      const scoreA = a[1].reduce((s, x) => s + (x.shot.analysis?.actionScore ?? 6), 0);
      const scoreB = b[1].reduce((s, x) => s + (x.shot.analysis?.actionScore ?? 6), 0);
      return scoreB - scoreA;
    });

    for (const [teamName, teamEntries] of sortedTeams.slice(0, 2)) {
      const topShots = [...teamEntries]
        .sort((a, b) => (b.shot.analysis?.actionScore ?? 5) - (a.shot.analysis?.actionScore ?? 5))
        .slice(0, 8);
      if (topShots.length > 0) {
        const videoCount = topShots.filter((s) => s.asset.kind === 'video').length;
        suggestions.push({
          id: `sug_hype_${randomUUID().slice(0, 8)}`,
          mode: 'hype_reel',
          title: `${teamName} — High-Intensity Hype Reel`,
          rationale: `Found ${teamEntries.length} indexed shot(s) (${videoCount} video cut(s)) for ${teamName} sorted by peak action energy and audio impacts.`,
          recommendedAspectRatio: '9:16',
          targetDurationSec: 20,
          candidateShotIds: topShots.map((s) => s.shot.id),
          suggestedWebQueries: [`${teamName} paintball World Cup 2026 results`],
        });
      }
    }

    // Engine B: Brand & Gear Pattern Cuts
    const gearClusters = [...byGear.entries()]
      .filter(([, val]) => val.teams.size >= 2 || val.shots.length >= 3)
      .sort((a, b) => b[1].teams.size - a[1].teams.size || b[1].shots.length - a[1].shots.length);

    if (gearClusters.length > 0) {
      for (const [gearKey, cluster] of gearClusters.slice(0, 2)) {
        const topGearShots = [...cluster.shots]
          .sort((a, b) => (b.shot.analysis?.actionScore ?? 5) - (a.shot.analysis?.actionScore ?? 5))
          .slice(0, 10);
        const label = titleCase(gearKey);
        const teamList = [...cluster.teams].slice(0, 4).join(', ');
        suggestions.push({
          id: `sug_gear_${randomUUID().slice(0, 8)}`,
          mode: 'gear_showcase',
          title: `${label} Across ${cluster.teams.size} Teams — Pro Gear Cut`,
          rationale: `Pattern detected: ${label} appears in ${cluster.shots.length} shots spanning ${teamList}.`,
          recommendedAspectRatio: '9:16',
          targetDurationSec: 24,
          candidateShotIds: topGearShots.map((s) => s.shot.id),
          suggestedWebQueries: [`${label} pro paintball World Cup`],
        });
      }
    }

    // Engine C: Event Recaps & Stat Stories
    if (sortedTeams.length >= 2) {
      const recapShots: string[] = [];
      for (const [, teamEntries] of sortedTeams.slice(0, 6)) {
        const best = [...teamEntries].sort(
          (a, b) => (b.shot.analysis?.actionScore ?? 5) - (a.shot.analysis?.actionScore ?? 5)
        )[0];
        if (best) {
          recapShots.push(best.shot.id);
        }
      }
      const featuredNames = sortedTeams
        .slice(0, 4)
        .map(([name]) => name)
        .join(', ');
      suggestions.push({
        id: `sug_recap_${randomUUID().slice(0, 8)}`,
        mode: 'event_recap',
        title: `World Cup 2026 Multi-Team Event Recap (${sortedTeams.length} Teams)`,
        rationale: `Combines top highlight moments across ${featuredNames} with web-researched tournament standings and lower-thirds.`,
        recommendedAspectRatio: '9:16',
        targetDurationSec: 30,
        candidateShotIds: recapShots,
        suggestedWebQueries: [
          'NXL World Cup 2026 pro division standings winners',
          'World Cup 2026 paintball tournament results',
        ],
      });
    }

    const finalSuggestions =
      options?.maxSuggestions !== undefined
        ? suggestions.slice(0, Math.max(0, options.maxSuggestions))
        : suggestions;

    if (scanRoot && options?.persist !== false) {
      this.store.saveSuggestions(scanRoot, finalSuggestions);
    }

    return finalSuggestions;
  }
}
