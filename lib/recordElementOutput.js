/**
 * @import TaskExecution from './TaskExecution';
 *
 * @import {
 *   Element,
 *   ElementOutput,
 *   StartInstanceResponse,
 *   TaskExecutionFinishedResult,
 *   TaskExecutionState
 * } from './types';
 */

import { TASK_EXECUTION_EVENT, TASK_EXECUTION_STATE } from './TaskExecution';

import { getElementOutput } from './utils/getElementOutput';
import { getOperateUrl } from './utils/getOperateUrl';

/**
 * Record the output of every run of a task execution, whether a panel shows it
 * or not. Hosts that pass their own `taskExecution` to the panel use this to be
 * the single owner of the output stored in the config.
 *
 * @param {TaskExecution} taskExecution
 * @param {Object} options
 * @param {(element: Element, output: ElementOutput|null) => void} options.onOutput -
 * Called with `null` when a run starts and with the output when it finishes.
 * @param {() => string|undefined} [options.getOperateBaseUrl] - Called when the
 * process instance of a run starts, to link the output to Operate.
 *
 * @returns {() => void} Stops recording.
 */
export function recordElementOutput(taskExecution, { onOutput, getOperateBaseUrl = () => undefined }) {

  /** @type {string|null} */
  let operateUrl = null;

  /**
   * @param {TaskExecutionState} state
   */
  const handleStateChanged = (state) => {
    if (state !== TASK_EXECUTION_STATE.DEPLOYING) {
      return;
    }

    operateUrl = null;

    onOutput(/** @type {Element} */ (taskExecution.getElement()), null);
  };

  /**
   * @param {StartInstanceResponse} startInstanceResponse
   */
  const handleInstanceStarted = (startInstanceResponse) => {
    const operateBaseUrl = getOperateBaseUrl();

    if (startInstanceResponse.success && operateBaseUrl) {
      operateUrl = getOperateUrl(operateBaseUrl, startInstanceResponse.response.processInstanceKey);
    }
  };

  /**
   * @param {TaskExecutionFinishedResult} result
   */
  const handleFinished = (result) => {
    const element = /** @type {Element} */ (taskExecution.getElement());

    const output = getElementOutput(result, element, {
      operateUrl,
      executionLog: taskExecution.getExecutionLog(),
      startedAt: taskExecution.getStartedAt(),
      finishedAt: Date.now()
    });

    if (output) {
      onOutput(element, output);
    }
  };

  taskExecution.on(TASK_EXECUTION_EVENT.STATE_CHANGED, handleStateChanged);
  taskExecution.on(TASK_EXECUTION_EVENT.INSTANCE_STARTED, handleInstanceStarted);
  taskExecution.on(TASK_EXECUTION_EVENT.FINISHED, handleFinished);

  return () => {
    taskExecution.off(TASK_EXECUTION_EVENT.STATE_CHANGED, handleStateChanged);
    taskExecution.off(TASK_EXECUTION_EVENT.INSTANCE_STARTED, handleInstanceStarted);
    taskExecution.off(TASK_EXECUTION_EVENT.FINISHED, handleFinished);
  };
}
