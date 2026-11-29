import { PointFlowAIReasoner } from './ai-reasoner.js';

/**
 * Per-tab navigation state store.
 * @type {Map<number, TabState>}
 */
const tabStates = new Map();

/** @type {PointFlowAIReasoner|null} */
let reasonerInstance = null;

/**
 * Creates a fresh default state object for a tab.
 * @returns {object}
 */
function createDefaultTabState() {
  return {
    goal: null,
    isActive: false,
    currentStep: 0,
    steps: [],
    lastPageContext: null,
    lastElements: null,
    status: 'idle', // idle | analyzing | waiting | navigating | completed | error
    currentElementIndex: null,
    contentScriptReady: false,
    pendingGoal: false,
    lastError: null
  };
}

/**
 * Gets existing state for a tab or initializes a new entry in the Map.
 * @param {number} tabId
 * @returns {object}
 */
function getOrCreateTabState(tabId) {
  if (!tabStates.has(tabId)) {
    tabStates.set(tabId, createDefaultTabState());
  }
  return tabStates.get(tabId);
}

/**
 * Resets navigation state for a tab while preserving content script readiness.
 * @param {number} tabId
 * @returns {object}
 */
function resetTabState(tabId) {
  const existing = tabStates.get(tabId);
  const contentScriptReady = existing ? existing.contentScriptReady : false;
  const fresh = {
    ...createDefaultTabState(),
    contentScriptReady
  };
  tabStates.set(tabId, fresh);
  return fresh;
}

/**
 * Produces a serializable snapshot of tab state for messaging.
 * @param {object} state
 * @returns {object}
 */
function serializeTabState(state) {
  return {
    goal: state.goal,
    isActive: state.isActive,
    currentStep: state.currentStep,
    steps: [...state.steps],
    lastPageContext: state.lastPageContext,
    lastElements: state.lastElements,
    status: state.status,
    currentElementIndex: state.currentElementIndex,
    contentScriptReady: state.contentScriptReady,
    lastError: state.lastError
  };
}

/**
 * Resolves the AI reasoner interface whether analyzePageForGoal is static or an instance method.
 * @returns {typeof PointFlowAIReasoner | PointFlowAIReasoner}
 */
function getReasoner() {
  if (typeof PointFlowAIReasoner.analyzePageForGoal === 'function') {
    return PointFlowAIReasoner;
  }
  if (!reasonerInstance) {
    reasonerInstance = new PointFlowAIReasoner();
  }
  return reasonerInstance;
}

/**
 * Returns the currently active tab ID in the current/last-focused window.
 * @returns {Promise<number|null>}
 */
async function getActiveTabId() {
  try {
    let tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs || tabs.length === 0) {
      tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    }
    return tabs?.[0]?.id ?? null;
  } catch (error) {
    console.error('[PointFlow] Failed to get active tab ID:', error);
    return null;
  }
}

/**
 * Sends a message to the content script running in the given tab.
 * @param {number} tabId
 * @param {object} msg
 * @returns {Promise<any>}
 */
async function sendToContentScript(tabId, msg) {
  if (typeof tabId !== 'number' || tabId < 0) {
    console.warn('[PointFlow] Invalid tabId for sendToContentScript:', tabId);
    return null;
  }

  try {
    return await chrome.tabs.sendMessage(tabId, msg);
  } catch (error) {
    console.warn(`[PointFlow] Failed to send message to content script in tab ${tabId}:`, error?.message || error);
    return null;
  }
}

/**
 * Sends a message to the side panel with target: 'sidepanel'.
 * @param {object} msg
 * @returns {Promise<any>}
 */
async function sendToSidePanel(msg) {
  try {
    return await chrome.runtime.sendMessage({
      ...msg,
      target: 'sidepanel'
    });
  } catch (error) {
    // Side panel may not be open; suppress expected connection-missing errors.
    const message = error?.message || '';
    if (!message.includes('Receiving end does not exist') && !message.includes('Could not establish connection')) {
      console.warn('[PointFlow] Failed to send message to side panel:', error);
    }
    return null;
  }
}

/**
 * Side panel setup on extension install/update.
 */
chrome.runtime.onInstalled.addListener(async () => {
  try {
    if (chrome.sidePanel?.setPanelBehavior) {
      await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    }
  } catch (error) {
    console.error('[PointFlow] Error configuring side panel behavior:', error);
  }
});

/**
 * Handles CONTENT_SCRIPT_READY from a tab's content script.
 * Tracks ready state and starts/resumes any pending or active goal.
 */
async function handleContentScriptReady(tabId) {
  const state = getOrCreateTabState(tabId);
  state.contentScriptReady = true;

  const hasActiveGoal =
    Boolean(state.goal) &&
    (state.pendingGoal || (state.isActive && state.status !== 'completed' && state.status !== 'error'));

  if (hasActiveGoal) {
    state.pendingGoal = false;
    state.status = 'analyzing';

    await sendToContentScript(tabId, {
      type: 'START_NAVIGATION',
      goal: state.goal,
      currentStep: state.currentStep,
      steps: state.steps
    });

    await sendToSidePanel({
      type: 'STATUS_UPDATE',
      tabId,
      ...serializeTabState(state)
    });
  }

  return { success: true, tabId };
}

/**
 * Handles ANALYZE_PAGE from a tab's content script.
 * Stores context/elements, invokes PointFlowAIReasoner, and dispatches result to content script & side panel.
 */
async function handleAnalyzePage(tabId, message) {
  const state = getOrCreateTabState(tabId);
  const { pageContext = null, elements = [], goal } = message;

  state.lastPageContext = pageContext;
  state.lastElements = elements;
  if (goal) {
    state.goal = goal;
  }

  const activeGoal = state.goal;
  if (!activeGoal) {
    state.status = 'idle';
    return { success: false, error: 'No active goal set for this tab.' };
  }

  state.isActive = true;
  state.status = 'analyzing';
  state.lastError = null;

  await sendToSidePanel({
    type: 'STATUS_UPDATE',
    tabId,
    ...serializeTabState(state)
  });

  try {
    const reasoner = getReasoner();
    const result = await reasoner.analyzePageForGoal(activeGoal, pageContext, elements);

    if (!result || !result.type) {
      throw new Error('Invalid response received from AI reasoner.');
    }

    const payload = result.result && typeof result.result === 'object' ? result.result : result;

    switch (result.type) {
      case 'single': {
        const elementIndex = payload.elementIndex ?? payload.index ?? null;
        state.currentElementIndex = elementIndex;
        state.status = 'waiting';

        await sendToContentScript(tabId, {
          type: 'HIGHLIGHT_ELEMENT',
          elementIndex,
          instruction: payload.instruction || payload.reason || '',
          reason: payload.reason || payload.reasoning || '',
          reasoning: payload.reason || payload.reasoning || '',
          confidence: payload.confidence,
          autoClick: Boolean(payload.autoClick)
        });

        await sendToSidePanel({
          type: 'ANALYSIS_RESULT',
          tabId,
          result,
          ...serializeTabState(state)
        });
        break;
      }

      case 'multiple': {
        state.currentElementIndex = null;
        state.status = 'waiting';

        await sendToContentScript(tabId, {
          type: 'SHOW_CHOICES',
          choices: payload.choices || payload.elements || [],
          instruction: payload.instruction || payload.reason || '',
          message: payload.message || ''
        });

        await sendToSidePanel({
          type: 'ANALYSIS_RESULT',
          tabId,
          result,
          ...serializeTabState(state)
        });
        break;
      }

      case 'completed': {
        state.currentElementIndex = null;
        state.status = 'completed';
        state.isActive = false;
        state.pendingGoal = false;

        await sendToContentScript(tabId, {
          type: 'NAVIGATION_COMPLETED',
          message: payload.message || payload.reason || 'Goal completed'
        });

        await sendToSidePanel({
          type: 'GOAL_COMPLETED',
          tabId,
          message: payload.message || payload.reason || 'Goal completed!',
          result,
          ...serializeTabState(state)
        });
        break;
      }

      case 'none': {
        state.currentElementIndex = null;
        state.status = 'waiting';

        await sendToSidePanel({
          type: 'ANALYSIS_RESULT',
          tabId,
          result,
          ...serializeTabState(state)
        });
        break;
      }

      default: {
        state.currentElementIndex = null;
        state.status = 'waiting';

        await sendToSidePanel({
          type: 'ANALYSIS_RESULT',
          tabId,
          result,
          ...serializeTabState(state)
        });
        break;
      }
    }

    return { success: true, result, status: state.status };
  } catch (error) {
    console.error('[PointFlow] Error analyzing page:', error);
    const errorMessage = error?.message || 'Failed to analyze page';
    state.status = 'error';
    state.lastError = errorMessage;

    await sendToSidePanel({
      type: 'ERROR',
      tabId,
      error: errorMessage,
      ...serializeTabState(state)
    });

    return { success: false, error: errorMessage };
  }
}

/**
 * Handles USER_CLICKED from content script.
 */
async function handleUserClicked(tabId, message, sender) {
  const state = getOrCreateTabState(tabId);
  const { elementIndex = null, elementInfo = null } = message;

  state.currentStep += 1;
  const stepRecord = {
    step: state.currentStep,
    elementIndex,
    elementInfo,
    url: sender?.tab?.url || state.lastPageContext?.url || null,
    timestamp: Date.now()
  };

  state.steps.push(stepRecord);
  state.currentElementIndex = elementIndex;
  state.status = 'navigating';

  await sendToSidePanel({
    type: 'STEP_COMPLETED',
    tabId,
    step: stepRecord,
    ...serializeTabState(state)
  });

  return {
    success: true,
    currentStep: state.currentStep,
    step: stepRecord
  };
}

/**
 * Handles ERROR from content script.
 */
async function handleContentError(tabId, message) {
  const state = getOrCreateTabState(tabId);
  const errorMessage =
    typeof message.error === 'string'
      ? message.error
      : message.error?.message || 'Unknown content script error';

  console.error(`[PointFlow] Content script error in tab ${tabId}:`, message.error);
  state.status = 'error';
  state.lastError = errorMessage;

  await sendToSidePanel({
    type: 'ERROR',
    tabId,
    error: errorMessage,
    ...serializeTabState(state)
  });

  return { success: true };
}

/**
 * Programmatically injects PointFlow content scripts and CSS into a tab
 * (needed for tabs that were already open before the extension was installed/reloaded).
 * @param {number} tabId
 * @returns {Promise<boolean>}
 */
async function ensureContentScriptsInjected(tabId) {
  try {
    if (!chrome.scripting) {
      return false;
    }

    try {
      await chrome.scripting.insertCSS({
        target: { tabId },
        files: ['content/content-styles.css']
      });
    } catch (cssErr) {
      // Non-fatal if CSS injection fails or already exists; continue to JS injection.
      console.warn('[PointFlow] CSS injection warning:', cssErr?.message || cssErr);
    }

    await chrome.scripting.executeScript({
      target: { tabId },
      files: [
        'content/dom-extractor.js',
        'content/ad-detector.js',
        'content/element-highlighter.js',
        'content/pointer-overlay.js',
        'content/navigation-detector.js',
        'content/content-main.js'
      ]
    });

    return true;
  } catch (error) {
    console.warn(`[PointFlow] Failed to inject content scripts into tab ${tabId}:`, error?.message || error);
    return false;
  }
}

/**
 * Handles SET_GOAL from the side panel.
 */
async function handleSetGoal(message) {
  const tabId = message.tabId ?? (await getActiveTabId());
  if (tabId === null) {
    const error = 'No active tab found.';
    await sendToSidePanel({ type: 'ERROR', error });
    return { success: false, error };
  }

  const goal = typeof message.goal === 'string' ? message.goal.trim() : '';
  if (!goal) {
    return { success: false, error: 'Goal cannot be empty.' };
  }

  const state = resetTabState(tabId);
  state.goal = goal;
  state.isActive = true;
  state.status = 'analyzing';
  state.pendingGoal = false;

  await sendToSidePanel({
    type: 'STATUS_UPDATE',
    tabId,
    ...serializeTabState(state)
  });

  let response = await sendToContentScript(tabId, {
    type: 'START_NAVIGATION',
    goal
  });

  if (response === null) {
    // Content script may not be injected yet (e.g., tab was open before install/reload)
    const injected = await ensureContentScriptsInjected(tabId);
    if (injected) {
      response = await sendToContentScript(tabId, {
        type: 'START_NAVIGATION',
        goal
      });
    }
  }

  if (response === null) {
    const error = 'Cannot access this page. Try navigating to a regular website (not a chrome:// or extension page) and try again.';
    state.status = 'error';
    state.isActive = false;
    state.lastError = error;

    await sendToSidePanel({
      type: 'ERROR',
      tabId,
      error,
      ...serializeTabState(state)
    });

    return { success: false, tabId, error };
  }

  if (response.success === false) {
    const error = response.error || 'Failed to start navigation on this page.';
    state.status = 'error';
    state.isActive = false;
    state.lastError = error;

    await sendToSidePanel({
      type: 'ERROR',
      tabId,
      error,
      ...serializeTabState(state)
    });

    return { success: false, tabId, error };
  }

  state.contentScriptReady = true;
  state.pendingGoal = false;

  return {
    success: true,
    tabId,
    state: serializeTabState(state)
  };
}

/**
 * Handles STOP_NAVIGATION from the side panel.
 */
async function handleStopNavigation(message) {
  const tabId = message.tabId ?? (await getActiveTabId());
  if (tabId === null) {
    return { success: false, error: 'No active tab found.' };
  }

  await sendToContentScript(tabId, {
    type: 'STOP_NAVIGATION'
  });

  const state = resetTabState(tabId);

  await sendToSidePanel({
    type: 'NAVIGATION_STOPPED',
    tabId,
    ...serializeTabState(state)
  });

  return {
    success: true,
    tabId,
    state: serializeTabState(state)
  };
}

/**
 * Handles AUTO_CLICK from the side panel.
 */
async function handleAutoClick(message) {
  const tabId = message.tabId ?? (await getActiveTabId());
  if (tabId === null) {
    return { success: false, error: 'No active tab found.' };
  }

  const state = getOrCreateTabState(tabId);
  const elementIndex = message.elementIndex ?? state.currentElementIndex;

  if (elementIndex === null || elementIndex === undefined) {
    return { success: false, error: 'No current element index available for auto-click.' };
  }

  const response = await sendToContentScript(tabId, {
    type: 'AUTO_CLICK',
    elementIndex
  });

  if (response === null) {
    return { success: false, error: 'Failed to reach content script for auto-click.' };
  }

  return {
    success: true,
    tabId,
    elementIndex
  };
}

/**
 * Handles GET_STATUS from the side panel.
 */
async function handleGetStatus(message) {
  const tabId = message.tabId ?? (await getActiveTabId());
  if (tabId === null) {
    return {
      success: false,
      error: 'No active tab found.',
      state: createDefaultTabState()
    };
  }

  const state = getOrCreateTabState(tabId);
  const serialized = serializeTabState(state);
  return {
    success: true,
    tabId,
    ...serialized,
    state: serialized
  };
}

/**
 * Routes runtime messages from content scripts and the side panel.
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.target === 'sidepanel') {
    return false;
  }

  const msgType = message.type || message.action;
  if (!msgType) {
    return false;
  }

  (async () => {
    try {
      const senderTabId = sender?.tab?.id ?? null;

      switch (msgType) {
        // Content script messages
        case 'CONTENT_SCRIPT_READY': {
          const tabId = senderTabId ?? message.tabId ?? (await getActiveTabId());
          if (tabId === null) {
            sendResponse({ success: false, error: 'Missing tabId for CONTENT_SCRIPT_READY.' });
            return;
          }
          sendResponse(await handleContentScriptReady(tabId));
          break;
        }

        case 'ANALYZE_PAGE': {
          const tabId = senderTabId ?? message.tabId ?? (await getActiveTabId());
          if (tabId === null) {
            sendResponse({ success: false, error: 'Missing tabId for ANALYZE_PAGE.' });
            return;
          }
          sendResponse(await handleAnalyzePage(tabId, message));
          break;
        }

        case 'USER_CLICKED': {
          const tabId = senderTabId ?? message.tabId ?? (await getActiveTabId());
          if (tabId === null) {
            sendResponse({ success: false, error: 'Missing tabId for USER_CLICKED.' });
            return;
          }
          sendResponse(await handleUserClicked(tabId, message, sender));
          break;
        }

        case 'CHOICE_SELECTED': {
          const tabId = senderTabId ?? message.tabId ?? (await getActiveTabId());
          if (tabId === null) {
            sendResponse({ success: false, error: 'Missing tabId for CHOICE_SELECTED.' });
            return;
          }
          const state = getOrCreateTabState(tabId);
          const elementIndex = message.elementIndex ?? null;
          const choice = message.choice || {};
          state.currentElementIndex = elementIndex;
          state.status = 'waiting';

          if (elementIndex !== null) {
            await sendToContentScript(tabId, {
              type: 'HIGHLIGHT_ELEMENT',
              elementIndex,
              instruction: choice.title ? `Click "${choice.title}" to continue` : 'Click the selected element to continue',
              reason: choice.description || '',
              confidence: choice.confidence ?? 0.8
            });
          }

          await sendToSidePanel({
            type: 'SHOW_INSTRUCTION',
            tabId,
            instruction: choice.title ? `Click "${choice.title}" to continue` : 'Click the selected element to continue',
            reason: choice.description || '',
            confidence: choice.confidence ?? 0.8
          });

          sendResponse({ success: true, elementIndex });
          break;
        }

        case 'ERROR': {
          const tabId = senderTabId ?? message.tabId ?? (await getActiveTabId());
          if (tabId === null) {
            sendResponse({ success: false, error: 'Missing tabId for ERROR.' });
            return;
          }
          sendResponse(await handleContentError(tabId, message));
          break;
        }

        // Side panel messages
        case 'SET_GOAL': {
          sendResponse(await handleSetGoal(message));
          break;
        }

        case 'STOP_NAVIGATION': {
          sendResponse(await handleStopNavigation(message));
          break;
        }

        case 'AUTO_CLICK': {
          sendResponse(await handleAutoClick(message));
          break;
        }

        case 'GET_STATUS': {
          sendResponse(await handleGetStatus(message));
          break;
        }

        default: {
          sendResponse({ success: false, error: `Unknown message type: ${msgType}` });
          break;
        }
      }
    } catch (error) {
      console.error(`[PointFlow] Unhandled error processing message "${msgType}":`, error);
      sendResponse({ success: false, error: error?.message || 'Internal background error' });
    }
  })();

  // Keep message channel open for async sendResponse.
  return true;
});

/**
 * Clean up tab state when a tab is closed.
 */
chrome.tabs.onRemoved.addListener((tabId) => {
  tabStates.delete(tabId);
});

/**
 * Detect page loads and navigation transitions on tabs.
 */
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  try {
    const state = tabStates.get(tabId);
    if (!state) {
      return;
    }

    if (changeInfo.status === 'loading') {
      state.contentScriptReady = false;
      if (state.isActive && state.goal) {
        state.status = 'navigating';
        state.currentElementIndex = null;
        await sendToSidePanel({
          type: 'PAGE_LOADING',
          tabId,
          url: changeInfo.url || tab?.url || null,
          ...serializeTabState(state)
        });
      }
    } else if (changeInfo.status === 'complete') {
      await sendToSidePanel({
        type: 'PAGE_LOADED',
        tabId,
        url: tab?.url || null,
        title: tab?.title || null,
        ...serializeTabState(state)
      });
    }
  } catch (error) {
    console.error(`[PointFlow] Error in tabs.onUpdated for tab ${tabId}:`, error);
  }
});

/**
 * Update side panel when the user switches active tabs.
 */
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const { tabId } = activeInfo;
    const state = getOrCreateTabState(tabId);
    await sendToSidePanel({
      type: 'TAB_ACTIVATED',
      tabId,
      ...serializeTabState(state)
    });
  } catch (error) {
    console.error('[PointFlow] Error in tabs.onActivated:', error);
  }
});
