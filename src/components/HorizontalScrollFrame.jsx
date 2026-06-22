import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Minimize2 } from 'lucide-react';

const FIT_VIEWPORT_GUTTER = 12;
const FULLSCREEN_STACK_GAP = 18;

export default function HorizontalScrollFrame({
  children,
  frameClassName = '',
  viewportClassName = '',
  fullscreenBeforeContent = null,
  fullscreenAfterContent = null,
  fullscreenClassName = '',
  fullscreenFluid = false
}) {
  const viewportRef = useRef(null);
  const contentRef = useRef(null);
  const beforeContentRef = useRef(null);
  const afterContentRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [metrics, setMetrics] = useState({
    contentWidth: 0,
    viewportWidth: 0,
    contentHeight: 0,
    viewportHeight: 0,
    beforeHeight: 0,
    afterHeight: 0
  });

  useEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;

    if (!viewport || !content) {
      return undefined;
    }

    const updateMetrics = () => {
      const nextMetrics = {
        contentWidth: content.scrollWidth,
        viewportWidth: viewport.clientWidth,
        contentHeight: content.scrollHeight,
        viewportHeight: viewport.clientHeight,
        beforeHeight: isFullscreen ? beforeContentRef.current?.offsetHeight || 0 : 0,
        afterHeight: isFullscreen ? afterContentRef.current?.offsetHeight || 0 : 0
      };

      setMetrics((prev) => (
        prev.contentWidth === nextMetrics.contentWidth
          && prev.viewportWidth === nextMetrics.viewportWidth
          && prev.contentHeight === nextMetrics.contentHeight
          && prev.viewportHeight === nextMetrics.viewportHeight
          && prev.beforeHeight === nextMetrics.beforeHeight
          && prev.afterHeight === nextMetrics.afterHeight
          ? prev
          : nextMetrics
      ));
    };

    updateMetrics();

    const resizeObserver = new ResizeObserver(updateMetrics);
    resizeObserver.observe(viewport);
    resizeObserver.observe(content);
    if (beforeContentRef.current) {
      resizeObserver.observe(beforeContentRef.current);
    }
    if (afterContentRef.current) {
      resizeObserver.observe(afterContentRef.current);
    }

    window.addEventListener('resize', updateMetrics);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', updateMetrics);
    };
  }, [isFullscreen]);

  useEffect(() => {
    if (!isFullscreen) {
      document.body.classList.remove('table-fullscreen-open');
      return undefined;
    }

    document.body.classList.add('table-fullscreen-open');

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsFullscreen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('table-fullscreen-open');
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  const safeViewportWidth = Math.max(metrics.viewportWidth - FIT_VIEWPORT_GUTTER, 0);
  const safeViewportHeight = Math.max(metrics.viewportHeight - FIT_VIEWPORT_GUTTER, 0);
  const fullscreenGapCount = (fullscreenBeforeContent ? 1 : 0) + (fullscreenAfterContent ? 1 : 0);
  const availableFullscreenContentHeight = Math.max(
    safeViewportHeight - metrics.beforeHeight - metrics.afterHeight - (fullscreenGapCount * FULLSCREEN_STACK_GAP),
    0
  );

  const standardScale = metrics.contentWidth && safeViewportWidth
    ? Math.min(safeViewportWidth / metrics.contentWidth, 1)
    : 1;
  const fullscreenScale = isFullscreen && metrics.contentWidth && metrics.contentHeight && safeViewportWidth && safeViewportHeight
    ? Math.min(
      safeViewportWidth / metrics.contentWidth,
      (availableFullscreenContentHeight || safeViewportHeight) / metrics.contentHeight,
      1
    )
    : 1;
  const shouldUseFullscreenFluidLayout = isFullscreen && fullscreenFluid;
  const activeScale = shouldUseFullscreenFluidLayout ? 1 : (isFullscreen ? fullscreenScale : standardScale);

  const contentStyle = metrics.contentWidth
    ? {
      ...(shouldUseFullscreenFluidLayout
        ? {
          width: '100%',
          minWidth: '100%'
        }
        : isFullscreen
        ? {
          width: `${metrics.contentWidth}px`,
          minWidth: `${metrics.contentWidth}px`
        }
        : {}),
      transform: shouldUseFullscreenFluidLayout ? 'none' : `scale(${activeScale})`,
      transformOrigin: 'top left'
    }
    : undefined;

  const stageStyle = metrics.contentHeight
    ? (isFullscreen
      ? shouldUseFullscreenFluidLayout
        ? {
          width: '100%',
          height: 'auto'
        }
        : {
        width: `${metrics.contentWidth * activeScale}px`,
        height: `${metrics.contentHeight * activeScale}px`
      }
      : {
        width: '100%',
        height: `${metrics.contentHeight * activeScale}px`
      })
    : undefined;

  const scaledContent = (
    <div className={`horizontal-scroll-stage ${isFullscreen ? 'is-fullscreen' : ''}`.trim()} style={stageStyle}>
      <div
        ref={contentRef}
        className="horizontal-scroll-content"
        style={contentStyle}
      >
        {children}
      </div>
    </div>
  );

  const frame = (
    <div className={`horizontal-scroll-shell ${isFullscreen ? 'is-fullscreen' : ''} ${isFullscreen ? fullscreenClassName : ''}`.trim()}>
      <div className={`horizontal-scroll-frame ${frameClassName} ${isFullscreen ? 'is-fullscreen' : ''}`.trim()}>
        <div className="horizontal-scroll-toolbar">
          <button
            type="button"
            className={`table-view-toggle ${isFullscreen ? 'is-active' : ''}`.trim()}
            onClick={() => setIsFullscreen((prev) => !prev)}
          >
            <span className="table-view-toggle__icon" aria-hidden="true">
              {isFullscreen ? <Minimize2 size={16} strokeWidth={2.2} /> : <Maximize2 size={16} strokeWidth={2.2} />}
            </span>
            <span className="table-view-toggle__label">
              {isFullscreen ? 'Quitter le plein écran' : 'Activer le plein écran'}
            </span>
          </button>
        </div>
        <div
          ref={viewportRef}
          className={`scroll-sync-viewport ${viewportClassName} ${isFullscreen ? 'is-fullscreen' : ''}`.trim()}
        >
          {isFullscreen ? (
            <div className="horizontal-scroll-fullscreen-layout">
              {fullscreenBeforeContent && (
                <div ref={beforeContentRef} className="horizontal-scroll-fullscreen-section">
                  {fullscreenBeforeContent}
                </div>
              )}
              <div className="horizontal-scroll-fullscreen-table-shell">
                {scaledContent}
              </div>
              {fullscreenAfterContent && (
                <div ref={afterContentRef} className="horizontal-scroll-fullscreen-section">
                  {fullscreenAfterContent}
                </div>
              )}
            </div>
          ) : scaledContent}
        </div>
      </div>
    </div>
  );

  if (isFullscreen) {
    return createPortal(frame, document.body);
  }

  return frame;
}
