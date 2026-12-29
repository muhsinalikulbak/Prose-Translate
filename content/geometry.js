function getScaledBoxDimensions(fontSize) {
  const margin = 8;
  const maxWidth = window.innerWidth - margin * 2;
  const maxHeight = window.innerHeight - margin * 2;
  const minWidth = Math.min(MIN_BOX_WIDTH, maxWidth);
  const minHeight = Math.min(MIN_BOX_HEIGHT, maxHeight);
  const scale = fontSize / DEFAULT_FONT_SIZE;
  return {
    width: Math.max(minWidth, Math.min(maxWidth, DEFAULT_BOX_WIDTH * scale)),
    height: Math.max(minHeight, Math.min(maxHeight, DEFAULT_BOX_HEIGHT * scale))
  };
}

function resizeBoxForFont(previousSize, nextSize) {
  if (!translationBox || !shadowHost || !previousSize) return;
  const rect = translationBox.getBoundingClientRect();
  const margin = 8;
  const maxWidth = window.innerWidth - margin * 2;
  const maxHeight = window.innerHeight - margin * 2;
  const minWidth = Math.min(MIN_BOX_WIDTH, maxWidth);
  const minHeight = Math.min(MIN_BOX_HEIGHT, maxHeight);
  const ratio = nextSize / previousSize;
  const width = Math.max(minWidth, Math.min(maxWidth, rect.width * ratio));
  const height = Math.max(minHeight, Math.min(maxHeight, rect.height * ratio));
  const left = parseFloat(shadowHost.style.left) || rect.left;
  const top = parseFloat(shadowHost.style.top) || rect.top;
  const clampedLeft = Math.max(margin, Math.min(left, window.innerWidth - margin - width));
  const clampedTop = Math.max(margin, Math.min(top, window.innerHeight - margin - height));

  translationBox.style.width = width + 'px';
  translationBox.style.height = height + 'px';
  shadowHost.style.left = clampedLeft + 'px';
  shadowHost.style.top = clampedTop + 'px';
  boxMovedByUser = true;
}

// Keep the position within the viewport
function clampToViewport(element, left, top, margin = 8) {
  const rect = element.getBoundingClientRect();
  const maxLeft = window.innerWidth - rect.width - margin;
  const maxTop = window.innerHeight - rect.height - margin;
  return {
    left: Math.max(margin, Math.min(left, maxLeft)),
    top: Math.max(margin, Math.min(top, maxTop))
  };
}

// Find the point near the selection
function getAnchorPoint(selection) {
  if (lastMouseX !== null && lastMouseY !== null) {
    return { x: lastMouseX, y: lastMouseY };
  }

  const range = selection.getRangeAt(0);
  const rects = range.getClientRects();
  const rect = rects.length ? rects[rects.length - 1] : range.getBoundingClientRect();
  return { x: rect.right, y: rect.bottom };
}

// Position the box within the viewport
function positionBox(useAnchor) {
  if (!shadowHost || !translationBox) return;
  const margin = 8;
  const rect = translationBox.getBoundingClientRect();
  const width = rect.width;
  const height = rect.height;

  let left = parseFloat(shadowHost.style.left) || 0;
  let top = parseFloat(shadowHost.style.top) || 0;

  if (useAnchor && !boxMovedByUser) {
    left = boxAnchor.x + 5;
    top = boxAnchor.y + 10;

    // Shift left if it overflows to the right
    if (left + width > window.innerWidth - margin) {
      left = window.innerWidth - margin - width;
    }

    // Place above the anchor if there is no room below
    if (top + height > window.innerHeight - margin) {
      top = boxAnchor.y - height - 10;
    }
  }

  left = Math.max(margin, Math.min(left, window.innerWidth - margin - width));
  top = Math.max(margin, Math.min(top, window.innerHeight - margin - height));

  shadowHost.style.left = left + 'px';
  shadowHost.style.top = top + 'px';
}

// Start dragging from the header
function startDrag(e) {
  if (!shadowHost || !translationBox) return;

  isDragging = true;
  const startX = e.clientX;
  const startY = e.clientY;
  const startLeft = parseFloat(shadowHost.style.left) || 0;
  const startTop = parseFloat(shadowHost.style.top) || 0;
  const previousUserSelect = document.body.style.userSelect;
  document.body.style.userSelect = 'none';

  const onMove = (ev) => {
    const left = startLeft + (ev.clientX - startX);
    const top = startTop + (ev.clientY - startY);
    const position = clampToViewport(shadowHost, left, top);
    shadowHost.style.left = position.left + 'px';
    shadowHost.style.top = position.top + 'px';
    boxMovedByUser = true;
  };

  const onUp = () => {
    isDragging = false;
    document.body.style.userSelect = previousUserSelect;
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
  };

  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
}

function getContentNaturalHeight(content, padding) {
  const range = document.createRange();
  range.selectNodeContents(content);
  const rect = range.getBoundingClientRect();
  const textHeight = rect.height > 0 ? rect.height : content.scrollHeight;
  return Math.ceil(textHeight + padding);
}

function autoFitBoxToContent() {
  if (!translationBox || !shadowHost || boxResizedByUser) return;

  const header = translationBox.querySelector('.translation-header');
  const content = translationBox.querySelector('.translation-content');
  if (!header || !content) return;

  const settingsRow = translationBox.querySelector('.settings-row');
  const fallbackNote = translationBox.querySelector('.fallback-note');
  const headerHeight = header.getBoundingClientRect().height;
  const settingsHeight = settingsRow && !settingsRow.hidden ? settingsRow.getBoundingClientRect().height : 0;
  const fallbackHeight = fallbackNote ? fallbackNote.getBoundingClientRect().height : 0;
  const contentStyle = window.getComputedStyle(content);
  const contentPadding = (parseFloat(contentStyle.paddingTop) || 0) + (parseFloat(contentStyle.paddingBottom) || 0);

  const margin = 8;
  const maxViewportWidth = Math.max(1, window.innerWidth - margin * 2);
  const maxViewportHeight = Math.max(1, window.innerHeight - margin * 2);
  const thresholdHeight = Math.min(maxViewportHeight, Math.min(window.innerHeight * 0.7, MAX_AUTO_FIT_HEIGHT));
  const minWidth = Math.min(MIN_AUTO_FIT_WIDTH, maxViewportWidth);
  const maxWidth = Math.min(MAX_AUTO_FIT_WIDTH, maxViewportWidth);
  const minHeight = Math.min(MIN_AUTO_FIT_HEIGHT, thresholdHeight);

  const candidateWidths = [];
  for (let width = minWidth; width < maxWidth; width += 40) {
    candidateWidths.push(width);
  }
  candidateWidths.push(maxWidth);

  let best = null;
  for (const width of candidateWidths) {
    translationBox.style.width = width + 'px';
    const contentHeight = getContentNaturalHeight(content, contentPadding);
    const naturalHeight = headerHeight + settingsHeight + contentHeight + fallbackHeight;
    const fits = naturalHeight <= thresholdHeight + 0.5;
    const height = Math.min(thresholdHeight, Math.max(minHeight, naturalHeight));
    const aspect = width / height;
    const aspectPenalty = Math.abs(Math.log(aspect / AUTO_FIT_TARGET_ASPECT));
    const cost = aspectPenalty + (fits ? 0 : 10);
    const area = width * height;

    if (
      !best ||
      cost < best.cost - 0.001 ||
      (Math.abs(cost - best.cost) <= 0.001 && area < best.area)
    ) {
      best = { width, height, cost, area };
    }
  }

  translationBox.style.width = best.width + 'px';
  translationBox.style.height = best.height + 'px';

  const left = parseFloat(shadowHost.style.left) || 0;
  const top = parseFloat(shadowHost.style.top) || 0;
  const clampedLeft = Math.max(margin, Math.min(left, window.innerWidth - margin - best.width));
  const clampedTop = Math.max(margin, Math.min(top, window.innerHeight - margin - best.height));
  shadowHost.style.left = clampedLeft + 'px';
  shadowHost.style.top = clampedTop + 'px';
}

function scheduleAutoFit() {
  if (autoFitTimer !== null) clearTimeout(autoFitTimer);
  autoFitTimer = setTimeout(() => {
    autoFitTimer = null;
    autoFitBoxToContent();
  }, AUTO_FIT_DEBOUNCE_MS);
}

function cancelAutoFit() {
  if (autoFitTimer !== null) {
    clearTimeout(autoFitTimer);
    autoFitTimer = null;
  }
}

// Start resizing from corners or edges
function startResize(e, corner) {
  if (!shadowHost || !translationBox || !corner) return;

  isDragging = true;
  boxMovedByUser = true;
  boxResizedByUser = true;

  const startX = e.clientX;
  const startY = e.clientY;
  const startWidth = translationBox.getBoundingClientRect().width;
  const startHeight = translationBox.getBoundingClientRect().height;
  const startLeft = parseFloat(shadowHost.style.left) || 0;
  const startTop = parseFloat(shadowHost.style.top) || 0;
  const margin = 8;
  const previousUserSelect = document.body.style.userSelect;
  document.body.style.userSelect = 'none';

  const onMove = (ev) => {
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    const maxWidthViewport = window.innerWidth - margin * 2;
    const maxHeightViewport = window.innerHeight - margin * 2;
    const minWidth = Math.min(MIN_BOX_WIDTH, maxWidthViewport);
    const minHeight = Math.min(MIN_BOX_HEIGHT, maxHeightViewport);

    let newLeft = startLeft;
    let newTop = startTop;
    let newWidth = startWidth;
    let newHeight = startHeight;

    if (corner.includes('e')) {
      newWidth = Math.min(startWidth + dx, window.innerWidth - margin - startLeft);
    }
    if (corner.includes('w')) {
      const rightEdge = startLeft + startWidth;
      newWidth = Math.min(startWidth - dx, rightEdge - margin);
      newWidth = Math.max(newWidth, minWidth);
      newLeft = rightEdge - newWidth;
    }
    if (corner.includes('s')) {
      newHeight = Math.min(startHeight + dy, window.innerHeight - margin - startTop);
    }
    if (corner.includes('n')) {
      const bottomEdge = startTop + startHeight;
      newHeight = Math.min(startHeight - dy, bottomEdge - margin);
      newHeight = Math.max(newHeight, minHeight);
      newTop = bottomEdge - newHeight;
    }

    newWidth = Math.max(newWidth, minWidth);
    newHeight = Math.max(newHeight, minHeight);

    translationBox.style.width = newWidth + 'px';
    translationBox.style.height = newHeight + 'px';
    shadowHost.style.left = newLeft + 'px';
    shadowHost.style.top = newTop + 'px';
  };

  const onUp = () => {
    isDragging = false;
    document.body.style.userSelect = previousUserSelect;
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
  };

  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
}
