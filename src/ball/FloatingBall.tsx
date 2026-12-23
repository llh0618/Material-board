import React, { useEffect, useRef, useState } from 'react';
import type { DroppedFilePayload, DropPayload } from '../shared/types';

function readFileAsDataUrl(file: File): Promise<DroppedFilePayload | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve({ name: file.name, type: file.type, dataUrl: reader.result });
      } else {
        resolve(null);
      }
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

interface OrbIconProps {
  dragOver: boolean;
  flashSuccess: boolean;
}

const OrbIcon: React.FC<OrbIconProps> = ({ dragOver, flashSuccess }) => {
  const gradId = flashSuccess ? 'orb-success' : dragOver ? 'orb-drag' : 'orb-idle';
  return (
    <svg
      width="56"
      height="56"
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="block select-none pointer-events-none"
    >
      <defs>
        <radialGradient id="orb-idle" cx="32%" cy="26%" r="76%">
          <stop offset="0%" stopColor="#818CF8" />
          <stop offset="42%" stopColor="#4F46E5" />
          <stop offset="82%" stopColor="#3B2DB8" />
          <stop offset="100%" stopColor="#261B70" />
        </radialGradient>
        <radialGradient id="orb-drag" cx="34%" cy="26%" r="74%">
          <stop offset="0%" stopColor="#A5B4FC" />
          <stop offset="40%" stopColor="#6366F1" />
          <stop offset="82%" stopColor="#6D28D9" />
          <stop offset="100%" stopColor="#4C1D95" />
        </radialGradient>
        <radialGradient id="orb-success" cx="32%" cy="26%" r="76%">
          <stop offset="0%" stopColor="#6EE7B7" />
          <stop offset="45%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#047857" />
        </radialGradient>
        <linearGradient id="orb-rim" x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
          <stop offset="45%" stopColor="#E0E7FF" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.58" />
        </linearGradient>
        <radialGradient id="orb-sheen" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.46" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="orb-bounce" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#C4B5FD" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#C4B5FD" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="card-front" x1="18" y1="24" x2="40" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E6E9FF" />
        </linearGradient>
        <linearGradient id="card-back" x1="22" y1="16" x2="46" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#C7D2FE" stopOpacity="0.44" />
        </linearGradient>
      </defs>

      {/* Main 3D glass sphere */}
      <circle cx="32" cy="32" r="29" fill={`url(#${gradId})`} />

      {/* Bottom ambient bounce glow */}
      <ellipse cx="34" cy="50" rx="18" ry="8" fill="url(#orb-bounce)" />

      {/* Top-left glass specular sheen */}
      <ellipse
        cx="23"
        cy="17"
        rx="14"
        ry="8.5"
        transform="rotate(-24 23 17)"
        fill="url(#orb-sheen)"
      />

      {/* Pearlescent glass inner rim */}
      <circle cx="32" cy="32" r="28" stroke="url(#orb-rim)" strokeWidth="1.6" />
      <circle cx="32" cy="32" r="29" stroke="rgba(255,255,255,0.22)" strokeWidth="0.8" />

      {flashSuccess ? (
        <path
          d="M21 33.2L28.4 40.6L43.5 24.8"
          stroke="#FFFFFF"
          strokeWidth="4.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <g>
          {/* Back frosted card */}
          <rect
            x="24"
            y="18"
            width="21"
            height="17"
            rx="4.2"
            transform="rotate(9 34.5 26.5)"
            fill="url(#card-back)"
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="0.9"
          />

          {/* Front crisp card */}
          <rect
            x="17"
            y="24.5"
            width="22.5"
            height="18.5"
            rx="4.5"
            transform="rotate(-5 28.25 33.75)"
            fill="url(#card-front)"
            stroke="#FFFFFF"
            strokeWidth="0.9"
          />

          {/* Subtle text lines inside front card */}
          <rect
            x="21.5"
            y="29.5"
            width="12.5"
            height="2.1"
            rx="1.05"
            transform="rotate(-5 27.75 30.55)"
            fill={dragOver ? '#6366F1' : '#4F46E5'}
            fillOpacity="0.65"
          />
          <rect
            x="22"
            y="34.2"
            width="8.8"
            height="2"
            rx="1"
            transform="rotate(-5 26.4 35.2)"
            fill={dragOver ? '#7C3AED' : '#6366F1'}
            fillOpacity="0.42"
          />

          {/* Warm golden-white capture spark */}
          <path
            d="M44.2 14.2L45.35 17.85L49 19L45.35 20.15L44.2 23.8L43.05 20.15L39.4 19L43.05 17.85L44.2 14.2Z"
            fill="#FEF3C7"
            stroke="#FFFFFF"
            strokeWidth="0.5"
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  );
};

export const FloatingBall: React.FC = () => {
  const [boardName, setBoardName] = useState('默认选题');
  const [dragOver, setDragOver] = useState(false);
  const [flashSuccess, setFlashSuccess] = useState(false);
  const dragDepthRef = useRef(0);
  const flashTimerRef = useRef<number | null>(null);

  const triggerFlashSuccess = () => {
    setFlashSuccess(true);
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlashSuccess(false), 1100);
  };

  useEffect(() => {
    void window.materialBoard.ballGetState().then((st) => {
      if (st?.activeBoardName) setBoardName(st.activeBoardName);
    });
    const unsubBoard = window.materialBoard.onActiveBoardChanged((name) => {
      setBoardName(name);
    });
    const unsubFlash = window.materialBoard.onBallFlashSuccess(() => {
      triggerFlashSuccess();
    });
    return () => {
      unsubBoard();
      unsubFlash();
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    window.materialBoard.ballStartDrag();
  };

  const handleDoubleClick = () => {
    void window.materialBoard.showMainWindow();
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    window.materialBoard.ballContextMenu();
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    if (dragDepthRef.current === 1) {
      setDragOver(true);
      void window.materialBoard.ballDragEnter();
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    if (!dragOver) setDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setDragOver(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setDragOver(false);

    const files: DroppedFilePayload[] = [];
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      for (const f of Array.from(e.dataTransfer.files)) {
        if (f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg|avif)$/i.test(f.name)) {
          const parsed = await readFileAsDataUrl(f);
          if (parsed) files.push(parsed);
        }
      }
    }

    const payload: DropPayload = {
      plainText: e.dataTransfer.getData('text/plain') || '',
      html: e.dataTransfer.getData('text/html') || '',
      uriList: e.dataTransfer.getData('text/uri-list') || '',
      url: e.dataTransfer.getData('URL') || '',
      files,
    };

    const res = await window.materialBoard.ballDrop(payload);
    if (res?.ok) {
      triggerFlashSuccess();
    }
  };

  const orbFilter = dragOver
    ? 'drop-shadow(0 4px 8px rgba(79, 70, 229, 0.48))'
    : flashSuccess
      ? 'drop-shadow(0 4px 8px rgba(16, 185, 129, 0.46))'
      : 'drop-shadow(0 4px 8px rgba(38, 27, 112, 0.34))';

  return (
    <div
      style={{ paddingTop: 34 }}
      className="w-full h-full box-border flex items-center justify-center bg-transparent relative"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Bounded ripple ring halo while dragging over (never clips window edge) */}
      {dragOver && (
        <span className="absolute w-[56px] h-[56px] rounded-full border-2 border-indigo-400/85 orb-ripple-ring pointer-events-none" />
      )}

      <button
        type="button"
        onMouseDown={handleMouseDown}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
        title={`素材板 · 投递到《${boardName}》\n拖拽文字/图片/链接到这里 · 双击打开白板 · 右键菜单`}
        style={{
          filter: orbFilter,
          background: 'transparent',
        }}
        className={`w-[56px] h-[56px] p-0 m-0 border-0 rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing outline-none transition-transform duration-150 ${
          dragOver ? 'scale-110' : flashSuccess ? 'scale-105' : 'hover:scale-105'
        }`}
      >
        <OrbIcon dragOver={dragOver} flashSuccess={flashSuccess} />
      </button>
    </div>
  );
};
