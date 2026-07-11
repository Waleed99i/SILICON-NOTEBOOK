import { useEffect, useRef } from 'react';

export interface MenuItem {
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}

export default function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    // Delay listener to avoid immediate close from the same right-click
    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClick);
      document.addEventListener('keydown', handleKeyDown);
    }, 0);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  // Adjust position to keep menu within viewport
  const adjustedX = Math.min(x, window.innerWidth - 200);
  const adjustedY = Math.min(y, window.innerHeight - items.length * 36 - 16);

  return (
    <div
      ref={menuRef}
      role="menu"
      className="fixed z-50 min-w-[180px] py-1 bg-bg-elevated border border-border-default rounded-lg shadow-dropdown animate-in"
      style={{ left: adjustedX, top: adjustedY }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item, i) => (
        <button
          key={i}
          role="menuitem"
          disabled={item.disabled}
          onClick={() => {
            if (!item.disabled) {
              item.onClick();
              onClose();
            }
          }}
          className={`
            w-full flex items-center gap-2.5 px-3 py-1.5 text-sm text-left
            transition-colors duration-100 cursor-pointer
            ${item.disabled
              ? 'text-text-disabled cursor-not-allowed'
              : item.danger
                ? 'text-text-danger hover:bg-bg-hover'
                : 'text-text-primary hover:bg-bg-hover'
            }
          `}
        >
          {item.icon && <span className="shrink-0 w-4 flex items-center justify-center">{item.icon}</span>}
          <span className="flex-1 truncate">{item.label}</span>
          {item.shortcut && (
            <span className="text-xs text-text-disabled">{item.shortcut}</span>
          )}
        </button>
      ))}
    </div>
  );
}
