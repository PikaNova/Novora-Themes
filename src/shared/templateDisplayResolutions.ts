export interface TemplateDisplayResolution {
  id: string;
  label: string;
  width: number;
  height: number;
  support: 'baseline' | 'optional';
}

export const TEMPLATE_DISPLAY_RESOLUTIONS = [
  { id: 'full-hd-1080p', label: 'Full HD 1080p', width: 1920, height: 1080, support: 'baseline' },
  { id: 'hd-720p', label: 'HD 720p', width: 1280, height: 720, support: 'optional' },
  { id: 'qhd-1440p', label: 'QHD 1440p', width: 2560, height: 1440, support: 'optional' },
  { id: 'uhd-4k', label: '4K UHD', width: 3840, height: 2160, support: 'optional' },
  { id: 'dci-4k', label: 'DCI 4K', width: 4096, height: 2160, support: 'optional' },
] as const satisfies readonly TemplateDisplayResolution[];

export const TEMPLATE_BASELINE_RESOLUTION = TEMPLATE_DISPLAY_RESOLUTIONS.find(
  (resolution) => resolution.support === 'baseline',
)!;

export type TemplateDisplayResolutionId = (typeof TEMPLATE_DISPLAY_RESOLUTIONS)[number]['id'];

export function fitTemplateDisplayResolution(
  resolution: Pick<TemplateDisplayResolution, 'width' | 'height'>,
  availableWidth: number,
  availableHeight: number,
) {
  const scale = Math.min(availableWidth / resolution.width, availableHeight / resolution.height);
  return {
    scale,
    width: resolution.width * scale,
    height: resolution.height * scale,
  };
}
