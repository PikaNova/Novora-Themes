export const TEMPLATE_FIXTURE_PATH = '/templates/phase-zero/1.0.1/index.html';
export const TEMPLATE_DOCUMENT_CSP =
  "sandbox allow-scripts; default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";

export function previewFramePolicy(basePolicy: string): string {
  return basePolicy.replace("frame-src 'none'", "frame-src 'self'");
}
