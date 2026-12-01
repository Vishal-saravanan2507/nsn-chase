export function attachInputHandlers({
  canvas,
  touchButtons,
  onAction,
  onPauseToggle,
  onSecretWord,
  isPlaying,
  isPaused,
}) {
  let touchStartX = 0;
  let touchStartY = 0;
  let touchMoved = false;
  let secretBuffer = '';

  function handleKeyDown(e) {
    const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    const inSelect = tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA';

    // Secret "nsn" / "bus" / "dosa" typing anywhere (when not inside an input/select)
    if (!inSelect && e.key && e.key.length === 1) {
      secretBuffer = (secretBuffer + e.key.toLowerCase()).slice(-4);
      if (secretBuffer.endsWith('nsn') || secretBuffer.endsWith('bus') || secretBuffer === 'dosa') {
        secretBuffer = '';
        onSecretWord();
      }
    }

    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (isPlaying() || isPaused()) {
        e.preventDefault();
        onPauseToggle();
      }
      return;
    }

    if (!isPlaying()) return;

    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        e.preventDefault();
        onAction('left');
        break;
      case 'ArrowRight':
      case 'KeyD':
        e.preventDefault();
        onAction('right');
        break;
      case 'ArrowUp':
      case 'KeyW':
      case 'Space':
        e.preventDefault();
        onAction('up');
        break;
      case 'ArrowDown':
      case 'KeyS':
        e.preventDefault();
        onAction('down');
        break;
      default:
        break;
    }
  }

  function handleTouchStart(e) {
    if (!isPlaying()) return;
    if (!e.touches || e.touches.length === 0) return;
    const t = e.touches[0];
    touchStartX = t.clientX;
    touchStartY = t.clientY;
    touchMoved = false;
  }

  function handleTouchMove(e) {
    if (!isPlaying() || touchMoved) return;
    if (!e.touches || e.touches.length === 0) return;
    const t = e.touches[0];
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    const threshold = 30;

    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

    touchMoved = true;
    if (Math.abs(dx) > Math.abs(dy)) {
      onAction(dx > 0 ? 'right' : 'left');
    } else {
      onAction(dy < 0 ? 'up' : 'down');
    }
  }

  window.addEventListener('keydown', handleKeyDown);
  canvas.addEventListener('touchstart', handleTouchStart, { passive: true });
  canvas.addEventListener('touchmove', handleTouchMove, { passive: true });

  if (touchButtons) {
    const map = {
      left: touchButtons.left,
      right: touchButtons.right,
      up: touchButtons.up,
      down: touchButtons.down,
    };
    for (const [act, btn] of Object.entries(map)) {
      if (!btn) continue;
      btn.addEventListener('click', () => {
        if (isPlaying()) onAction(act);
      });
    }
  }

  return () => {
    window.removeEventListener('keydown', handleKeyDown);
    canvas.removeEventListener('touchstart', handleTouchStart);
    canvas.removeEventListener('touchmove', handleTouchMove);
  };
}
