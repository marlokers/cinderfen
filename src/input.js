export function createInputController(canvas, onCommand) {
  const input = {
    keys: new Set(),
    mouseX: 640,
    mouseY: 360,
    mouseDown: false,
  };

  const toCanvasCoords = (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = event.clientX - rect.left;
    input.mouseY = event.clientY - rect.top;
  };

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    input.keys.add(event.code);
    onCommand({ type: 'keydown', code: event.code });
  });

  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
  });

  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouseDown = false;
  });

  canvas.addEventListener('mousemove', (event) => {
    toCanvasCoords(event);
  });

  canvas.addEventListener('mousedown', (event) => {
    toCanvasCoords(event);
    if (event.button === 2) {
      onCommand({ type: 'cancelBuild' });
      return;
    }
    if (event.button === 0) {
      input.mouseDown = true;
      onCommand({ type: 'pointerDown', x: input.mouseX, y: input.mouseY });
    }
  });

  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
  });

  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  return input;
}
