'use strict';

(() => {
  const app = document.querySelector('[data-tour-app]');
  if (!app || !CSS.supports('transform-style', 'preserve-3d')) return;

  const scene = app.querySelector('[data-scene]');
  const camera = scene.querySelector('[data-camera]');
  const indicator = scene.querySelector('[data-map-position]');
  const viewLabel = scene.querySelector('[data-view-label]');
  const shelfSign = scene.querySelector('[data-shelf-sign]');
  const details = app.querySelector('[data-book-details]');
  const detailLink = details.querySelector('[data-detail-link]');
  const announcement = app.querySelector('[data-announcement]');
  const immersive = app.querySelector('[data-immersive]');
  const joystick = scene.querySelector('[data-joystick]');
  const controls = [...app.querySelectorAll('[data-tour-stop]')];
  const pages = [...app.querySelectorAll('[data-page-change]')];
  const roomGroups = [...app.querySelectorAll('[data-room-group]')];
  const listGroups = [...app.querySelectorAll('[data-paper-group]')];
  const pickerButtons = [...app.querySelectorAll('[data-pick-paper]')];
  const bookButtons = new Map([...scene.querySelectorAll('[data-room-book]')]
    .map(button => [button.dataset.roomBook, button]));
  const paperLinks = new Map([...app.querySelectorAll('[data-paper-link]')]
    .map(link => [link.dataset.paperLink, link]));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const entrance = { x: -162, y: -22, z: 620, yaw: 8, pitch: 2 };
  const atShelf = { x: 0, y: -8, z: 270, yaw: 0, pitch: 0 };
  let pose = { ...entrance };
  let lens = 720;
  let frame = 0;
  let shelf = 0;
  let selected = null;
  let gesture = null;
  let ignoreClickUntil = 0;
  let stick = null;
  let walkingFrame = 0;
  const walkingSpeed = 345;

  function draw() {
    const { x, y, z, yaw, pitch } = pose;
    camera.style.transform =
      `translateZ(${lens}px) rotateX(${pitch}deg) rotateY(${yaw}deg) translate3d(${-x}px, ${-y}px, ${-z}px)`;
    indicator.style.left = `${50 + x / 11}%`;
    indicator.style.top = `${23 + (z - 70) * .1}%`;
  }

  function resize() {
    lens = clamp(Math.min(scene.clientWidth * .97, scene.clientHeight * 1.62), 240, 850);
    scene.style.setProperty('--lens', lens + 'px');
    draw();
  }

  function go(next, duration = 650) {
    cancelAnimationFrame(frame);
    if (!duration || reduceMotion.matches) {
      pose = { ...next };
      draw();
      return;
    }
    const start = performance.now();
    const from = { ...pose };
    function animate(now) {
      const t = clamp((now - start) / duration, 0, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      for (const key of Object.keys(from)) pose[key] = from[key] + (next[key] - from[key]) * ease;
      draw();
      if (t < 1) frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
  }

  function label(active, view) {
    viewLabel.textContent = view;
    for (const button of controls) button.setAttribute('aria-pressed', String(button.dataset.tourStop === active));
  }

  function resetSelection() {
    selected?.classList.remove('is-selected');
    selected = null;
    details.hidden = true;
    for (const button of pickerButtons) button.setAttribute('aria-pressed', 'false');
  }

  function showShelf(page) {
    shelf = page;
    resetSelection();
    roomGroups.forEach((group, index) => { group.hidden = index !== page; });
    listGroups.forEach((group, index) => { group.hidden = index !== page; });
    if (pages.length) {
      pages[0].disabled = page === 0;
      pages[1].disabled = page >= roomGroups.length - 1;
      app.querySelector('[data-page-label]').textContent = `${page + 1} / ${roomGroups.length}`;
    }
    shelfSign.textContent = roomGroups.length > 1 ? `PAPER ARCHIVE · ${page + 1}` : 'PAPER ARCHIVE';
  }

  function pick(id, highlightedStop = null) {
    const book = bookButtons.get(id);
    const paper = paperLinks.get(id);
    if (!book || !paper) return;
    stopWalking();
    selected?.classList.remove('is-selected');
    selected = book.parentElement;
    selected.classList.add('is-selected');
    for (const button of pickerButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.pickPaper === id));
    }
    details.querySelector('[data-detail-venue]').textContent = paper.dataset.venue;
    details.querySelector('[data-detail-title]').textContent = paper.dataset.title;
    details.querySelector('[data-detail-en]').textContent = paper.dataset.en;
    details.querySelector('[data-detail-summary]').textContent = paper.dataset.summary;
    detailLink.href = paper.getAttribute('href');
    details.hidden = false;
    announcement.textContent = '已选中 ' + paper.dataset.title + '。可打开双语导读。';
    const { roomX, roomY } = book.dataset;
    label(highlightedStop, book.querySelector('strong').textContent);
    go({ x: Number(roomX), y: Number(roomY) - 6, z: 100, yaw: 0, pitch: 0 });
  }

  for (const button of controls) {
    button.addEventListener('click', () => {
      stopWalking();
      const stop = button.dataset.tourStop;
      if (stop === 'latest') {
        showShelf(0);
        const [newest] = bookButtons.keys();
        pick(newest, stop);
        return;
      }
      resetSelection();
      label(stop, stop === 'entry' ? '入口' : '馆藏书架');
      go(stop === 'entry' ? entrance : atShelf);
    });
  }

  for (const button of pickerButtons) button.addEventListener('click', () => pick(button.dataset.pickPaper));
  for (const [id, button] of bookButtons) {
    button.addEventListener('click', () => {
      if (performance.now() < ignoreClickUntil) return;
      pick(id);
      detailLink.focus({ preventScroll: true });
    });
  }
  for (const button of pages) {
    button.addEventListener('click', () => {
      const next = shelf + Number(button.dataset.pageChange);
      if (next < 0 || next >= roomGroups.length) return;
      stopWalking();
      showShelf(next);
      label('shelf', '馆藏书架');
      go(atShelf);
      if (button.disabled) pages.find(other => !other.disabled)?.focus();
    });
  }

  function translated(across, forward) {
    const angle = pose.yaw * Math.PI / 180;
    return {
      ...pose,
      x: clamp(pose.x + across * Math.cos(angle) - forward * Math.sin(angle), -445, 445),
      z: clamp(pose.z + across * Math.sin(angle) + forward * Math.cos(angle), 70, 725)
    };
  }

  function move(direction) {
    const step = 78;
    const forward = direction === 'forward' ? -step : direction === 'back' ? step : 0;
    const across = direction === 'left' ? -step : direction === 'right' ? step : 0;
    label(null, '自由浏览');
    go(translated(across, forward), 180);
  }

  const directions = new Map([
    ['ArrowUp', 'forward'], ['w', 'forward'], ['ArrowDown', 'back'], ['s', 'back'],
    ['ArrowLeft', 'left'], ['a', 'left'], ['ArrowRight', 'right'], ['d', 'right']
  ]);
  scene.addEventListener('keydown', event => {
    const direction = directions.get(event.key) || directions.get(event.key.toLowerCase());
    if (!direction || event.target !== scene || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    if (!stick) move(direction);
  });

  function updateStick(event) {
    const bounds = joystick.getBoundingClientRect();
    const x = event.clientX - bounds.left - bounds.width / 2;
    const y = event.clientY - bounds.top - bounds.height / 2;
    const distance = Math.hypot(x, y);
    const radius = bounds.width * .28;
    const reach = Math.min(distance, radius);
    const unitX = distance ? x / distance : 0;
    const unitY = distance ? y / distance : 0;
    joystick.style.setProperty('--stick-x', unitX * reach + 'px');
    joystick.style.setProperty('--stick-y', unitY * reach + 'px');
    const force = Math.max(0, (reach / radius - .12) / .88);
    stick.x = unitX * force;
    stick.y = unitY * force;
    if (force && !walkingFrame) {
      cancelAnimationFrame(frame);
      label(null, '自由浏览');
      stick.lastTime = performance.now();
      walkingFrame = requestAnimationFrame(walk);
    }
  }

  function walk(now) {
    walkingFrame = 0;
    if (!stick || (!stick.x && !stick.y)) return;
    const distance = walkingSpeed * clamp((now - stick.lastTime) / 1000, 0, .05);
    stick.lastTime = now;
    pose = translated(stick.x * distance, stick.y * distance);
    draw();
    walkingFrame = requestAnimationFrame(walk);
  }

  function stopWalking() {
    if (!stick) return;
    const { id } = stick;
    stick = null;
    cancelAnimationFrame(walkingFrame);
    walkingFrame = 0;
    joystick.classList.remove('is-active');
    joystick.style.setProperty('--stick-x', '0px');
    joystick.style.setProperty('--stick-y', '0px');
    if (joystick.hasPointerCapture(id)) joystick.releasePointerCapture(id);
  }

  joystick.addEventListener('pointerdown', event => {
    if (stick || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    cancelAnimationFrame(frame);
    stick = { id: event.pointerId, x: 0, y: 0, lastTime: 0 };
    joystick.setPointerCapture(event.pointerId);
    joystick.classList.add('is-active');
    updateStick(event);
  });
  joystick.addEventListener('pointermove', event => {
    if (stick?.id === event.pointerId) updateStick(event);
  });
  for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    joystick.addEventListener(eventName, event => {
      if (stick?.id === event.pointerId) stopWalking();
    });
  }
  window.addEventListener('blur', stopWalking);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopWalking();
  });

  const theater = document.createElement('dialog');
  if (immersive && typeof theater.showModal === 'function') {
    const marker = document.createComment('tour position');
    app.before(marker);
    theater.className = 'tour-dialog';
    theater.setAttribute('aria-label', '沉浸导览');
    document.body.append(theater);
    immersive.hidden = false;
    immersive.addEventListener('click', () => {
      stopWalking();
      if (theater.open) {
        theater.close();
        return;
      }
      theater.append(app);
      theater.showModal();
      immersive.textContent = '退出沉浸';
      immersive.setAttribute('aria-pressed', 'true');
      immersive.focus({ preventScroll: true });
    });
    theater.addEventListener('close', () => {
      stopWalking();
      marker.after(app);
      immersive.textContent = '沉浸模式';
      immersive.setAttribute('aria-pressed', 'false');
      immersive.focus({ preventScroll: true });
    });
  }

  scene.addEventListener('pointerdown', event => {
    if (gesture || event.button !== 0 || event.target.closest('[data-joystick]')) return;
    cancelAnimationFrame(frame);
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw: pose.yaw, pitch: pose.pitch, moved: false };
  });
  scene.addEventListener('pointermove', event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.moved) {
      if (Math.hypot(dx, dy) < 6) return;
      gesture.moved = true;
      scene.setPointerCapture(event.pointerId);
      scene.classList.add('is-dragging');
      label(null, '自由环顾');
    }
    go({ ...pose, yaw: clamp(gesture.yaw - dx * .16, -52, 52), pitch: clamp(gesture.pitch + dy * .13, -23, 23) }, 0);
  });
  function endGesture(event) {
    if (gesture?.id !== event.pointerId) return;
    if (gesture.moved) ignoreClickUntil = performance.now() + 200;
    gesture = null;
    scene.classList.remove('is-dragging');
  }
  scene.addEventListener('pointerup', endGesture);
  scene.addEventListener('pointercancel', endGesture);
  scene.addEventListener('lostpointercapture', endGesture);
  scene.addEventListener('pointerleave', event => {
    if (!scene.hasPointerCapture(event.pointerId)) endGesture(event);
  });

  app.hidden = false;
  document.querySelector('[data-tour-fallback]').hidden = true;
  showShelf(0);
  label('entry', '入口');
  resize();
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(scene);
  else window.addEventListener('resize', resize);
})();
