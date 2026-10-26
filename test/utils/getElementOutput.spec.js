import {
  createGetProcessInstanceElementInstancesResponse,
  createGetProcessInstanceVariablesResponse,
  DEFAULT_PROCESS_INSTANCE_KEY
} from '../helpers/responses';

import { TASK_EXECUTION_FINISHED_REASON } from '../../lib/TaskExecution';

import { getElementOutput } from '../../lib/utils/getElementOutput';

describe('getElementOutput', function() {

  const element = { id: 'ServiceTask_1' };

  const lastPolledResult = {
    processInstanceKey: DEFAULT_PROCESS_INSTANCE_KEY,
    variablesResponse: createGetProcessInstanceVariablesResponse(),
    elementInstancesResponse: createGetProcessInstanceElementInstancesResponse()
  };

  const run = {
    operateUrl: 'https://operate/processes/3',
    executionLog: [],
    startedAt: 1,
    finishedAt: 2
  };


  it('should map success', function() {

    // when
    const output = getElementOutput({ success: true, lastPolledResult }, element, run);

    // then
    expect(output).to.include({ success: true, ...run });
    expect(Object.values(output.variables)).to.have.length(1);
    expect(Object.values(output.variables)[0]).to.include({ name: 'foo', value: 'bar' });
  });


  it('should map incident', function() {

    // given
    const incident = { errorType: 'JOB_NO_RETRIES', errorMessage: 'failed' };

    // when
    const output = getElementOutput({
      success: false,
      reason: TASK_EXECUTION_FINISHED_REASON.INCIDENT,
      incident,
      lastPolledResult
    }, element, run);

    // then
    expect(output).to.include({ success: false, incident, ...run });
    expect(output.variables).to.exist;
  });


  it('should map error without variables and Operate link', function() {

    // given
    const error = { message: 'Failed to deploy' };

    // when
    const output = getElementOutput({
      success: false,
      reason: TASK_EXECUTION_FINISHED_REASON.ERROR,
      error,
      lastPolledResult
    }, element, run);

    // then
    expect(output).to.eql({
      success: false,
      error,
      executionLog: run.executionLog,
      startedAt: run.startedAt,
      finishedAt: run.finishedAt
    });
  });


  it('should map terminated', function() {

    // when
    const output = getElementOutput({
      success: false,
      reason: TASK_EXECUTION_FINISHED_REASON.TERMINATED,
      lastPolledResult
    }, element, run);

    // then
    expect(output).to.include({ success: false, terminated: true, ...run });
  });


  [
    TASK_EXECUTION_FINISHED_REASON.USER_CANCEL,
    TASK_EXECUTION_FINISHED_REASON.USER_SELECTION_CHANGED
  ].forEach(reason => {

    it(`should map ${ reason } to canceled`, function() {

      // when
      const output = getElementOutput({ success: false, reason, lastPolledResult: null }, element, run);

      // then
      expect(output).to.include({ success: false, canceled: true, ...run });
      expect(output.variables).not.to.exist;
    });

  });


  it('should not map variables if polling them failed', function() {

    // when
    const output = getElementOutput({
      success: true,
      lastPolledResult: {
        ...lastPolledResult,
        variablesResponse: { success: false, error: 'failed' }
      }
    }, element, run);

    // then
    expect(output.variables).not.to.exist;
  });

});
