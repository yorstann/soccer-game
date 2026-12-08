// Derby Senja — input: keyboard and mouse, with edge-triggered actions.
// One clear job: turn key presses and clicks into game intents.

export function createInput(canvas) {
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false,
    passPressed: false,
    shootPressed: false,
    shootHeld: false, // true while the shoot key / right button is held down
    shootReleased: false, // edge: the shoot key / right button just went up
    tacklePressed: false,
    switchPressed: false,
    confirmPressed: false,
    pausePressed: false,
    restartPressed: false,
    mutePressed: false,
    helpPressed: false,
    diffPressed: -1, // 0/1/2 when Digit1/2/3 is pressed, else -1
    mouseX: 0,
    mouseY: 0,
    mousePass: false,
    mouseShoot: false,
  };

  const keyMap = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ShiftLeft: 'sprint', ShiftRight: 'sprint',
  };

  function onKeyDown(event) {
    const held = keyMap[event.code];
    if (held) {
      input[held] = true;
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case 'Space': input.passPressed = true; event.preventDefault(); break;
      case 'Enter': input.shootPressed = true; input.shootHeld = true; input.confirmPressed = true; break;
      case 'KeyJ': input.shootPressed = true; input.shootHeld = true; break;
      case 'KeyX': input.tacklePressed = true; break;
      case 'KeyQ': case 'Tab': input.switchPressed = true; event.preventDefault(); break;
      case 'KeyP': case 'Escape': input.pausePressed = true; break;
      case 'KeyR': input.restartPressed = true; break;
      case 'KeyM': input.mutePressed = true; break;
      case 'KeyH': input.helpPressed = true; break;
      case 'Digit1': input.diffPressed = 0; break;
      case 'Digit2': input.diffPressed = 1; break;
      case 'Digit3': input.diffPressed = 2; break;
      default: break;
    }
  }

  function onKeyUp(event) {
    const held = keyMap[event.code];
    if (held) input[held] = false;
    if (event.code === 'Enter' || event.code === 'KeyJ') {
      input.shootHeld = false;
      input.shootReleased = true;
    }
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.mouseY = (event.clientY - rect.top) * (canvas.height / rect.height);
  }

  function onMouseDown(event) {
    onMouseMove(event);
    if (event.button === 0) input.mousePass = true;
    if (event.button === 2) {
      input.mouseShoot = true;
      input.shootHeld = true;
    }
  }

  function onMouseUp(event) {
    if (event.button === 2) {
      input.shootHeld = false;
      input.shootReleased = true;
    }
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', onContextMenu);

  // Edge-triggered intents are consumed once per frame by the game loop.
  input.consumeActions = function consumeActions() {
    const actions = {
      pass: input.passPressed || input.mousePass,
      shoot: input.shootPressed || input.mouseShoot,
      shootHeld: input.shootHeld,
      shootReleased: input.shootReleased,
      tackle: input.tacklePressed,
      switch: input.switchPressed,
      confirm: input.confirmPressed,
      pause: input.pausePressed,
      restart: input.restartPressed,
      mute: input.mutePressed,
      help: input.helpPressed,
      diff: input.diffPressed,
      // Raw mouse click, so the shootout can aim by click zone.
      mousePass: input.mousePass,
    };
    input.passPressed = false;
    input.shootPressed = false;
    input.shootReleased = false;
    input.tacklePressed = false;
    input.switchPressed = false;
    input.confirmPressed = false;
    input.pausePressed = false;
    input.restartPressed = false;
    input.mutePressed = false;
    input.helpPressed = false;
    input.diffPressed = -1;
    input.mousePass = false;
    input.mouseShoot = false;
    return actions;
  };

  return input;
}
