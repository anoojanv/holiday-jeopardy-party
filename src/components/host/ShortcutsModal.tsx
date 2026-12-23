export interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS = [
  {
    title: 'Clue Judging & Board',
    items: [
      { keys: '1 – 4', desc: 'Mark Team 1–4 Correct (+$Value or +$Wager)' },
      { keys: 'Shift + 1–4', desc: 'Mark Team 1–4 Wrong (-$Value, or $0 in Family Mode)' },
      { keys: 'Space', desc: 'Reveal Answer on TV / Reveal Next Final Jeopardy Team' },
      { keys: 'T', desc: 'Start / Pause Clue Timer or 30s Final Jeopardy Think Clock' },
      { keys: 'Esc', desc: 'Return to Board (close clue) or close open modal' },
    ],
  },
  {
    title: 'Broadcast & Stage Flow',
    items: [
      { keys: 'I', desc: 'Toggle TV Intermission Cocoa Break + Holiday Lounge music' },
      { keys: 'Z', desc: 'Undo last score, wager, or board action (up to 30 steps)' },
      { keys: 'H', desc: 'Toggle Host Answer Peek Drawer (Single-Screen Mode)' },
      { keys: 'F', desc: 'Toggle Fullscreen' },
      { keys: '?', desc: 'Open / Close this Keyboard Shortcuts reference' },
    ],
  },
  {
    title: 'Studio Soundboard',
    items: [
      { keys: 'C', desc: 'Play Studio Audience Applause' },
      { keys: 'M', desc: 'Smoothly fade out & stop music (Mute toggle on TV)' },
    ],
  },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal-card modal-card-md">
        <div className="modal-header">
          <div>
            <h2 id="shortcuts-modal-title" className="modal-title">
              ⌨️ Host Keyboard Shortcuts
            </h2>
            <p className="modal-subtitle">
              Active in Host Console &amp; Single-Screen mode (automatically paused while typing in
              inputs).
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close shortcuts"
          >
            ✕
          </button>
        </div>

        <div className="shortcuts-grid">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="shortcuts-group">
              <h3 className="shortcuts-group-title">{group.title}</h3>
              <ul className="shortcuts-list">
                {group.items.map((item) => (
                  <li key={item.keys} className="shortcut-row">
                    <kbd className="shortcut-kbd">{item.keys}</kbd>
                    <span className="shortcut-desc">{item.desc}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="modal-footer">
          <button type="button" className="modal-btn modal-btn-gold" onClick={onClose}>
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
