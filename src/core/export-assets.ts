import type { Project } from './types';
import { decodeAssetPcm } from './audio-asset';
import { buildSessionPlan } from './session';

/** Resolve only audible dependencies. Never silently omit a referenced audio clip. */
export function exportAssets(project: Project, onlyTrack?: string) {
  const plan = buildSessionPlan(project, { onlyTrack });
  const anySolo = plan.trackMessages.some(t => t.message.solo);
  const audible = new Set(plan.trackMessages.filter(t => !t.message.mute && (!anySolo || t.message.solo)).map(t => t.index));
  const ids = new Set(plan.audio.filter(a => audible.has(a.trackIndex)).map(a => a.assetId));
  const assets = [...ids].map(id => {
    const asset = project.audioAssets?.find(a => a.id === id);
    const channels = asset && decodeAssetPcm(asset);
    if (!asset || !channels) throw new Error(`无法导出：音频素材 ${asset?.name || id} 缺失，请重新导入后重试。`);
    return { asset, channels };
  });
  const banks = new Set(project.tracks.filter((_, i) => audible.has(i)).map(t => t.instrument.sampleBank).filter((id): id is string => !!id));
  return { assets, banks };
}
