const goalInput = document.getElementById('goal-input');
const startBtn = document.getElementById('start-btn');
const stopBtn = document.getElementById('stop-btn');
const autoClickBtn = document.getElementById('auto-click-btn');
const newGoalBtn = document.getElementById('new-goal-btn');
const retryBtn = document.getElementById('retry-btn');

const goalSection = document.getElementById('goal-section');
const navigationSection = document.getElementById('navigation-section');
const completionSection = document.getElementById('completion-section');
const errorSection = document.getElementById('error-section');

const currentGoalText = document.getElementById('current-goal-text');
const stepNumber = document.getElementById('step-number');
const progressFill = document.getElementById('progress-fill');
const statusText = document.getElementById('status-text');
const loadingDots = document.querySelector('.pointflow-loading-dots');
const instructionArea = document.getElementById('instruction-area');
const instructionText = document.getElementById('instruction-text');
const reasonText = document.getElementById('reason-text');
const historyList = document.getElementById('history-list');
const completionMessage = document.getElementById('completion-message');
const errorMessage = document.getElementById('error-message');
const chipButtons = document.querySelectorAll('.pointflow-chip');

const state = {
  currentView: 'input',
  goal: '',
  stepCount: 0,
  history: []
};

const views = {
  input: goalSection,
  navigating: navigationSection,
  completed: completionSection,
  error: errorSection
};

const HISTORY_ICONS = {
  click: 'pointer',
  navigate: 'arrow',
  info: 'i'
};

/**
 * Safely send a runtime message to the background script.
 * @param {object} payload
 * @param {function} [callback]
 */
function sendRuntimeMessage(payload, callback) {
  if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function') {
    chrome.runtime.sendMessage(payload, (response) => {
      // Consume lastError to prevent unchecked runtime.lastError warnings when no listener responds.
      const err = chrome.runtime.lastError;
      if (!err && typeof callback === 'function') {
        callback(response);
      }
    });
  }
}

/**
 * Show or hide the animated loading dots in the status area.
 * @param {boolean} visible
 */
function setLoadingDotsVisible(visible) {
  if (loadingDots) {
    loadingDots.style.display = visible ? 'inline-flex' : 'none';
  }
}

/**
 * Switch between side panel sections and track the active view.
 * @param {'input'|'navigating'|'completed'|'error'} viewName
 */
function showView(viewName) {
  Object.entries(views).forEach(([name, section]) => {
    const isActive = name === viewName;
    section.hidden = !isActive;
    section.style.display = isActive ? 'flex' : 'none';
  });

  state.currentView = viewName;
}

/**
 * Update the step label and progress bar fill width.
 * @param {number} step
 */
function updateProgress(step) {
  const safeStep = Math.max(0, Number(step) || 0);
  stepNumber.textContent = `Step ${safeStep}`;
  const percentage = Math.min(safeStep * 20, 100);
  progressFill.style.width = `${percentage}%`;
}

/**
 * Reset navigation UI fields for a new navigation run.
 */
function resetNavigationUI() {
  state.stepCount = 0;
  state.history = [];
  historyList.innerHTML = '';
  updateProgress(0);
  setLoadingDotsVisible(true);
  statusText.textContent = 'Analyzing the page...';
  instructionText.textContent = '';
  reasonText.textContent = '';
  instructionArea.style.display = 'none';
  autoClickBtn.style.display = 'none';
}

/**
 * Add an entry to the navigation history list.
 * @param {string} text
 * @param {'click'|'navigate'|'info'} [type='info']
 */
function addHistoryEntry(text, type = 'info') {
  const iconName = HISTORY_ICONS[type] || HISTORY_ICONS.info;

  const li = document.createElement('li');
  li.className = 'pointflow-history-item';

  const iconSpan = document.createElement('span');
  iconSpan.className = 'pointflow-history-icon';
  iconSpan.dataset.type = type;
  iconSpan.textContent = iconName;
  iconSpan.setAttribute('aria-hidden', 'true');

  const textSpan = document.createElement('span');
  textSpan.className = 'pointflow-history-text';
  textSpan.textContent = text;

  li.appendChild(iconSpan);
  li.appendChild(textSpan);
  historyList.appendChild(li);

  state.history.push({ text, type });
}

/**
 * Sync the Start Navigation button disabled state with the textarea value.
 */
function updateStartButtonState() {
  startBtn.disabled = goalInput.value.trim().length === 0;
}

/**
 * Start navigating toward the provided goal string.
 * @param {string} goalText
 */
function beginNavigation(goalText) {
  const trimmedGoal = goalText.trim();
  if (!trimmedGoal) {
    return;
  }

  state.goal = trimmedGoal;
  resetNavigationUI();
  currentGoalText.textContent = trimmedGoal;
  showView('navigating');
  sendRuntimeMessage({ action: 'SET_GOAL', goal: trimmedGoal });
}

startBtn.addEventListener('click', () => {
  beginNavigation(goalInput.value);
});

stopBtn.addEventListener('click', () => {
  sendRuntimeMessage({ action: 'STOP_NAVIGATION' });
  showView('input');
});

autoClickBtn.addEventListener('click', () => {
  sendRuntimeMessage({ action: 'AUTO_CLICK' });
});

newGoalBtn.addEventListener('click', () => {
  showView('input');
  goalInput.value = '';
  updateStartButtonState();
  goalInput.focus();
});

retryBtn.addEventListener('click', () => {
  if (!state.goal) {
    showView('input');
    return;
  }
  beginNavigation(state.goal);
});

chipButtons.forEach((chip) => {
  chip.addEventListener('click', () => {
    const goal = chip.getAttribute('data-goal') || '';
    goalInput.value = goal;
    updateStartButtonState();
    goalInput.focus();
  });
});

goalInput.addEventListener('input', updateStartButtonState);

goalInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    if (!startBtn.disabled) {
      startBtn.click();
    }
  }
});

if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((message) => {
    if (!message || message.target !== 'sidepanel') {
      return;
    }

    const action = message.action || message.type;

    switch (action) {
      case 'UPDATE_STATUS':
      case 'STATUS_UPDATE': {
        if (message.status === 'analyzing') {
          setLoadingDotsVisible(true);
          statusText.textContent = 'Analyzing the page...';
        } else if (message.status === 'navigating') {
          setLoadingDotsVisible(true);
          statusText.textContent = 'Navigating to the next page...';
        } else if (message.status === 'waiting') {
          setLoadingDotsVisible(false);
          statusText.textContent = message.message || 'Ready for your next step';
        } else {
          statusText.textContent = message.message || message.status || 'Working...';
        }
        break;
      }

      case 'SHOW_INSTRUCTION': {
        setLoadingDotsVisible(false);
        instructionText.textContent = message.instruction || '';
        reasonText.textContent = message.reason || '';
        instructionArea.style.display = 'block';
        const confidence = Number(message.confidence);
        autoClickBtn.style.display = confidence > 0.7 ? 'inline-flex' : 'none';
        break;
      }

      case 'ANALYSIS_RESULT': {
        setLoadingDotsVisible(false);
        const result = message.result || {};
        if (result.type === 'single' && result.result) {
          const r = result.result;
          instructionText.textContent = r.instruction || '';
          reasonText.textContent = r.reason || '';
          instructionArea.style.display = 'block';
          const conf = Number(r.confidence);
          autoClickBtn.style.display = conf > 0.7 ? 'inline-flex' : 'none';
          statusText.textContent = 'Found a matching element!';
          addHistoryEntry(r.instruction || 'Element highlighted', 'click');
        } else if (result.type === 'multiple' && result.result) {
          statusText.textContent = 'Multiple options found — please choose one on the page.';
          instructionArea.style.display = 'none';
          autoClickBtn.style.display = 'none';
        } else if (result.type === 'none') {
          statusText.textContent = (result.result && result.result.message) || 'No matching elements found on this page.';
          instructionArea.style.display = 'none';
          autoClickBtn.style.display = 'none';
        }
        break;
      }

      case 'NAVIGATION_COMPLETE':
      case 'GOAL_COMPLETED': {
        const msg = message.message || (message.result && message.result.message) || 'Goal completed!';
        completionMessage.textContent = msg;
        showView('completed');
        break;
      }

      case 'ERROR': {
        errorMessage.textContent = message.error || message.message || 'An unexpected error occurred.';
        showView('error');
        break;
      }

      case 'STEP_UPDATE':
      case 'STEP_COMPLETED': {
        state.stepCount = typeof message.currentStep === 'number' ? message.currentStep
          : typeof message.step === 'number' ? (message.step.step || message.step)
          : state.stepCount + 1;
        updateProgress(state.stepCount);
        const stepInfo = message.step || {};
        if (stepInfo.elementInfo) {
          addHistoryEntry(
            `Clicked: ${stepInfo.elementInfo.text || stepInfo.elementInfo.tagName || 'element'}`,
            'click'
          );
        }
        break;
      }

      case 'PAGE_LOADING': {
        statusText.textContent = 'Loading new page...';
        instructionArea.style.display = 'none';
        autoClickBtn.style.display = 'none';
        addHistoryEntry('Navigated to new page', 'navigate');
        break;
      }

      case 'PAGE_LOADED': {
        statusText.textContent = 'Analyzing the page...';
        break;
      }

      case 'NAVIGATION_STOPPED': {
        showView('input');
        break;
      }

      case 'TAB_ACTIVATED': {
        // Restore state when switching tabs
        if (message.isActive && message.goal) {
          state.goal = message.goal;
          currentGoalText.textContent = message.goal;
          state.stepCount = message.currentStep || 0;
          updateProgress(state.stepCount);
          showView('navigating');
        }
        break;
      }

      case 'ADD_HISTORY': {
        const entryText = message.text ?? message.entry ?? message.message ?? '';
        const entryType =
          message.entryType ||
          message.historyType ||
          'info';
        addHistoryEntry(entryText, entryType);
        break;
      }

      default:
        break;
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  updateStartButtonState();
  sendRuntimeMessage({ action: 'GET_STATUS' }, (res) => {
    if (res && res.isActive && res.goal) {
      state.goal = res.goal;
      currentGoalText.textContent = res.goal;
      state.stepCount = res.currentStep || 0;
      updateProgress(state.stepCount);
      showView('navigating');
      if (res.status === 'analyzing' || res.status === 'navigating') {
        setLoadingDotsVisible(true);
        statusText.textContent = res.status === 'analyzing' ? 'Analyzing the page...' : 'Navigating to the next page...';
      } else {
        setLoadingDotsVisible(false);
        statusText.textContent = 'Ready for your next step';
      }
    }
  });
  goalInput.focus();
});
