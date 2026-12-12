import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { TemplateRuntimeStatus, TemplateSnapshot } from '../shared/templateContracts.js';
import { createTemplateRuntime } from './templateRuntime.js';

const PREVIEW_TEMPLATE_URL = '/templates/phase-zero/1.0.1/index.html';

interface TemplateFrameProps {
  snapshot: TemplateSnapshot;
  title: string;
  fallback: ReactNode;
  onStatusChange: (status: TemplateRuntimeStatus) => void;
  frameStyle?: CSSProperties;
}

export function TemplateFrame({ snapshot, title, fallback, onStatusChange, frameStyle }: TemplateFrameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const current = useRef({ snapshot, onStatusChange });
  const runtime = useRef<ReturnType<typeof createTemplateRuntime>>();
  const [status, setStatus] = useState<TemplateRuntimeStatus>('starting');

  useLayoutEffect(() => {
    current.current = { snapshot, onStatusChange };
  }, [snapshot, onStatusChange]);

  useLayoutEffect(() => {
    const session = createTemplateRuntime({
      getSnapshot: () => current.current.snapshot,
      onStatusChange: (next) => {
        setStatus(next);
        current.current.onStatusChange(next);
      },
    });
    runtime.current = session;
    return () => session.stop();
  }, []);

  useEffect(() => runtime.current?.publish(), [snapshot]);

  return (
    <>
      {status !== 'failed' && (
        <iframe
          ref={frame}
          src={PREVIEW_TEMPLATE_URL}
          title={title}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          hidden={status !== 'ready'}
          style={{ border: 0, ...frameStyle }}
          onLoad={() => runtime.current?.connect(frame.current?.contentWindow ?? null)}
        />
      )}
      {status !== 'ready' && fallback}
    </>
  );
}
