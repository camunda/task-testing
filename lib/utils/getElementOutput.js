/**
 * @import {
 *   Element
 * } from 'bpmn-js/lib/model/Types';
 *
 * @import {
 *   ElementOutput,
 *   ElementOutputVariables,
 *   ExecutionLogEntry,
 *   TaskExecutionErrorResult,
 *   TaskExecutionFinishedResult,
 *   TaskExecutionIncidentResult,
 *   TaskExecutionPolledResult,
 *   TaskExecutionTerminatedResult
 * } from '../types';
 */

import { TASK_EXECUTION_FINISHED_REASON } from '../TaskExecution';

import { getVariables } from './variables';

/**
 * @param {TaskExecutionFinishedResult} result
 * @returns {result is TaskExecutionIncidentResult}
 */
function isIncidentResult(result) {
  return !result.success && result.reason === TASK_EXECUTION_FINISHED_REASON.INCIDENT;
}

/**
 * @param {TaskExecutionFinishedResult} result
 * @returns {result is TaskExecutionErrorResult}
 */
function isErrorResult(result) {
  return !result.success && result.reason === TASK_EXECUTION_FINISHED_REASON.ERROR;
}

/**
 * @param {TaskExecutionFinishedResult} result
 * @returns {result is TaskExecutionTerminatedResult}
 */
function isTerminatedResult(result) {
  return !result.success && result.reason === TASK_EXECUTION_FINISHED_REASON.TERMINATED;
}

/**
 * Extract computed variables from the last polled result of a finished
 * task execution (e.g. after user cancellation or selection change).
 *
 * @param {{ lastPolledResult?: TaskExecutionPolledResult | null }} result
 * @param {Element} element
 * @returns {ElementOutputVariables | undefined}
 */
function getVariablesFromLastPolledResult(result, element) {
  const polled = result.lastPolledResult;

  if (!polled?.variablesResponse?.success || !polled?.elementInstancesResponse?.success) {
    return undefined;
  }

  return getVariables(
    polled.variablesResponse.response.items,
    polled.elementInstancesResponse.response.items || [],
    polled.processInstanceKey,
    element.id
  );
}

/**
 * Map the result of a finished task execution to the output stored for the
 * tested element.
 *
 * @param {TaskExecutionFinishedResult} result
 * @param {Element} element
 * @param {Object} [options]
 * @param {string|null} [options.operateUrl]
 * @param {ExecutionLogEntry[]} [options.executionLog]
 * @param {number|null} [options.startedAt]
 * @param {number} [options.finishedAt]
 *
 * @returns {ElementOutput|undefined}
 */
export function getElementOutput(result, element, options = {}) {
  const {
    operateUrl,
    executionLog,
    startedAt,
    finishedAt
  } = options;

  const variables = getVariablesFromLastPolledResult(result, element);

  /** @type {Record<string, any>} */
  const run = { operateUrl, executionLog, startedAt, finishedAt };

  if (result.success) {
    return { success: true, variables, ...run };
  }

  if (isIncidentResult(result)) {
    return { success: false, variables, incident: result.incident, ...run };
  }

  if (isErrorResult(result)) {
    return { success: false, error: result.error, executionLog, startedAt, finishedAt };
  }

  if (isTerminatedResult(result)) {
    return { success: false, terminated: true, variables, ...run };
  }

  if (result.reason === TASK_EXECUTION_FINISHED_REASON.USER_CANCEL
    || result.reason === TASK_EXECUTION_FINISHED_REASON.USER_SELECTION_CHANGED) {
    return { success: false, canceled: true, variables, ...run };
  }

  return undefined;
}
