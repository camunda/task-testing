import sinon from 'sinon';

import { bootstrapModeler, inject } from './helpers/modeler';
import {
  createDeployResponse,
  createEmptyGetProcessInstanceMessageSubscriptionsResponse,
  createEmptyGetProcessInstanceUserTasksResponse,
  createGetChildProcessInstancesResponse,
  createGetProcessInstanceElementInstancesResponse,
  createGetProcessInstanceJobsResponse,
  createGetProcessInstanceResponse,
  createGetProcessInstanceVariablesResponse,
  createStartInstanceResponse,
  DEFAULT_PROCESS_INSTANCE_KEY
} from './helpers/responses';

import TaskExecution, { POLL_INTERVAL_MS } from '../lib/TaskExecution';
import { recordElementOutput } from '../lib/recordElementOutput';

import diagramXML from './fixtures/diagram.bpmn';


describe('recordElementOutput', function() {

  let clock, api, taskExecution;

  beforeEach(function() {

    // Timeouts stay native: timers left by earlier component specs must not run on this clock
    clock = sinon.useFakeTimers({ toFake: [ 'Date', 'setInterval', 'clearInterval' ] });
  });

  afterEach(function() {
    clock.restore();
  });

  beforeEach(bootstrapModeler(diagramXML));

  beforeEach(inject(function(injector) {
    api = {
      deploy: sinon.stub().resolves(createDeployResponse()),
      getChildProcessInstances: sinon.stub().resolves(createGetChildProcessInstancesResponse()),
      getProcessInstance: sinon.stub().resolves(createGetProcessInstanceResponse()),
      getProcessInstanceElementInstances: sinon.stub().resolves(createGetProcessInstanceElementInstancesResponse()),
      getProcessInstanceIncident: sinon.stub().resolves({ success: false, error: 'Not implemented' }),
      getProcessInstanceJobs: sinon.stub().resolves(createGetProcessInstanceJobsResponse()),
      getProcessInstanceMessageSubscriptions: sinon.stub().resolves(createEmptyGetProcessInstanceMessageSubscriptionsResponse()),
      getProcessInstanceUserTasks: sinon.stub().resolves(createEmptyGetProcessInstanceUserTasksResponse()),
      getProcessInstanceVariables: sinon.stub().resolves(createGetProcessInstanceVariablesResponse()),
      startInstance: sinon.stub().resolves(createStartInstanceResponse())
    };

    taskExecution = new TaskExecution(injector, api);
  }));


  it('should clear the output when a run starts', inject(function(elementRegistry) {

    // given
    const onOutput = sinon.spy();

    recordElementOutput(taskExecution, { onOutput });

    api.deploy.returns(new Promise(() => {}));

    const element = elementRegistry.get('ServiceTask_1');

    // when
    taskExecution.executeTask(element, {});

    // then
    expect(onOutput).to.have.been.calledOnceWith(element, null);
  }));


  it('should record the output when a run finishes', inject(async function(elementRegistry) {

    // given
    const onOutput = sinon.spy();

    recordElementOutput(taskExecution, {
      onOutput,
      getOperateBaseUrl: () => 'https://operate.example.com'
    });

    const element = elementRegistry.get('ServiceTask_1');

    // when
    taskExecution.executeTask(element, {});

    await clock.tickAsync(POLL_INTERVAL_MS);

    // then
    expect(onOutput).to.have.been.calledTwice;

    const [ recordedElement, output ] = onOutput.secondCall.args;

    expect(recordedElement).to.equal(element);
    expect(output).to.include({
      success: true,
      operateUrl: `https://operate.example.com/processes/${ DEFAULT_PROCESS_INSTANCE_KEY }`,
      startedAt: 0,
      finishedAt: POLL_INTERVAL_MS
    });
    expect(output.executionLog).to.eql(taskExecution.getExecutionLog());
  }));


  it('should record the output of a canceled run', inject(function(elementRegistry) {

    // given
    const onOutput = sinon.spy();

    recordElementOutput(taskExecution, { onOutput });

    api.deploy.returns(new Promise(() => {}));

    const element = elementRegistry.get('ServiceTask_1');

    taskExecution.executeTask(element, {});

    // when
    taskExecution.cancelTaskExecution();

    // then
    expect(onOutput).to.have.been.calledTwice;
    expect(onOutput.secondCall.args[0]).to.equal(element);
    expect(onOutput.secondCall.args[1]).to.include({
      success: false,
      canceled: true,
      operateUrl: null
    });
  }));


  it('should not link to Operate without base URL', inject(async function(elementRegistry) {

    // given
    const onOutput = sinon.spy();

    recordElementOutput(taskExecution, { onOutput });

    // when
    taskExecution.executeTask(elementRegistry.get('ServiceTask_1'), {});

    await clock.tickAsync(POLL_INTERVAL_MS);

    // then
    expect(onOutput.secondCall.args[1]).to.include({
      success: true,
      operateUrl: null
    });
  }));


  it('should stop recording', inject(async function(elementRegistry) {

    // given
    const onOutput = sinon.spy();

    const stopRecording = recordElementOutput(taskExecution, { onOutput });

    // when
    stopRecording();

    taskExecution.executeTask(elementRegistry.get('ServiceTask_1'), {});

    await clock.tickAsync(POLL_INTERVAL_MS);

    // then
    expect(onOutput).not.to.have.been.called;
  }));

});
