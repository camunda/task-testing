/**
 * @import {
 *   TaskTestingAPI
 * } from '../../../lib/types';
 */

import { useEffect, useState } from 'react';

import { render, screen, waitFor } from '@testing-library/react';

import { CloudElementTemplatesPropertiesProviderModule } from 'bpmn-js-element-templates';

import {
  BpmnPropertiesPanelModule,
  BpmnPropertiesProviderModule,
  ZeebePropertiesProviderModule
} from 'bpmn-js-properties-panel';

import { bootstrapModeler, inject, getModeler } from '../../helpers/modeler';
import {
  createDeployResponse,
  createElementInstanceDetails,
  createGetChildProcessInstancesResponse,
  createGetProcessInstanceElementInstancesResponse,
  createGetProcessInstanceIncidentResponse,
  createGetProcessInstanceJobsResponse,
  createGetProcessInstanceMessageSubscriptionsResponse,
  createGetProcessInstanceResponse,
  createGetProcessInstanceUserTasksResponse,
  createGetProcessInstanceVariablesResponse,
  createProcessInstanceDetails,
  createStartInstanceResponse
} from '../../helpers/responses';

import TaskTesting from '../../../lib/components/TaskTesting/TaskTesting';

import { DEFAULT_CONFIG, ElementConfig } from '../../../lib/ElementConfig';
import TaskExecution, {
  TASK_EXECUTION_EVENT,
  TASK_EXECUTION_FINISHED_REASON,
  TASK_EXECUTION_STATE,
  POLL_INTERVAL_MS
} from '../../../lib/TaskExecution';
import { recordElementOutput } from '../../../lib/recordElementOutput';

import diagramXML from '../../fixtures/diagram.bpmn';
import templates from '../../fixtures/elementTemplates.json';

describe('TaskTesting', function() {

  beforeEach(bootstrapModeler(diagramXML, {
    additionalModules: [
      BpmnPropertiesPanelModule,
      BpmnPropertiesProviderModule,
      ZeebePropertiesProviderModule,
      CloudElementTemplatesPropertiesProviderModule
    ]
  }));

  beforeEach(inject(function(elementTemplates) {
    elementTemplates.set(templates);
  }));


  it('should render', inject(function() {

    // when
    renderTaskTesting();

    // then
    expect(screen.getByText('Select a task, subprocess, or call activity to validate it.')).to.exist;
  }));


  it('should allow to test a task in an ad-hoc subprocess', inject(
    async function(elementRegistry, selection) {

      // given
      renderTaskTesting();

      // when
      selection.select(elementRegistry.get('AdHocSubProcessTask'));

      // then
      await screen.findByTestId('test-task-btn');
    })
  );


  it('should allow to test a task in a collapsed ad-hoc subprocess', inject(
    async function(elementRegistry, selection, canvas) {

      // given
      renderTaskTesting();

      // when
      canvas.setRootElement(canvas.findRoot('CollapsedSubProcess_plane'));
      selection.select(elementRegistry.get('CollapsedAdHocSubProcessTask'));

      // then
      await screen.findByTestId('test-task-btn');
    })
  );


  describe('Operate link', function() {

    it('should show during execution if operateBaseUrl provided', inject(async function(elementRegistry, selection) {

      // given
      const api = {
        deploy: sinon.spy(() => Promise.resolve(createDeployResponse())),
        startInstance: sinon.spy(() => Promise.resolve(createStartInstanceResponse())),
      };

      renderTaskTesting({
        operateBaseUrl: 'https://camunda.com',
        api
      });

      // when
      selection.select(elementRegistry.get('ServiceTask_3'));

      const button = await screen.findByTestId('test-task-btn');

      button.click();

      // then
      await screen.findByText('Open in Operate');
    }));


    it('should show after task execution', inject(async function(elementRegistry, selection) {

      // given
      renderTaskTesting({
        operateBaseUrl: 'https://camunda.com',
        config: {
          input: {},
          output: {
            ServiceTask_3: {
              success: true,
              variables: {},
              operateUrl: 'https://camunda.com/operate/1'
            }
          }
        }
      });

      // when
      selection.select(elementRegistry.get('ServiceTask_3'));

      // then
      await screen.findByText('Open in Operate');
    }));


    it('should not show if deployment failed', inject(async function(elementRegistry, selection) {

      // given
      const api = {
        deploy: sinon.spy(() => Promise.resolve(createDeployResponse({ success: false })))
      };

      renderTaskTesting({
        operateBaseUrl: 'https://camunda.com',
        api
      });

      // when
      selection.select(elementRegistry.get('ServiceTask_3'));

      const button = await screen.findByTestId('test-task-btn');

      button.click();

      // then
      await waitFor(() => {
        expect(api.deploy).to.have.been.called;
      });

      expect(screen.queryByText('Open in Operate')).to.not.exist;
    }));

  });


  describe('header state', function() {

    describe('hasError', function() {

      it('should show connection error card', inject(async function(elementRegistry, selection) {

        // given
        renderTaskTesting({
          hasError: true
        });

        // when
        selection.select(elementRegistry.get('ServiceTask_1'));

        // then
        await waitFor(async () => {
          expect(screen.getByRole('alert')).to.exist;
        });

        const title = document.querySelector('[data-slot="alert-title"]');

        expect(title).to.exist;
        expect(title.textContent).to.equal('Error');

        const button = await screen.findByTestId('test-task-btn');

        expect(button.getAttribute('data-variant')).to.equal('secondary');
      }));


      it('should not start execution when clicking "Execute"', inject(async function(elementRegistry, selection) {

        // given
        const deploySpy = sinon.spy(() => new Promise(() => {}));

        renderTaskTesting({
          hasError: true,
          api: {
            deploy: deploySpy
          }
        });

        // when
        selection.select(elementRegistry.get('ServiceTask_3'));

        const button = await screen.findByTestId('test-task-btn');

        await waitFor(() => {
          expect(screen.getByRole('alert')).to.exist;
        });

        button.click();

        // then
        await waitFor(() => {
          expect(deploySpy).not.to.have.been.called;
        });
      }));

    });


    describe('error', function() {

      it('should show connection error card with custom banner title', inject(async function(elementRegistry, selection) {

        // given
        renderTaskTesting({
          hasError: true,
          errorBannerTitle: 'Connection error'
        });

        // when
        selection.select(elementRegistry.get('ServiceTask_1'));

        // then
        await waitFor(async () => {
          expect(screen.getByRole('alert')).to.exist;
        });

        const title = document.querySelector('[data-slot="alert-title"]');

        expect(title).to.exist;
        expect(title.textContent).to.equal('Connection error');
      }));


      it('should show connection error card', inject(async function(elementRegistry, selection) {

        // given
        renderTaskTesting({
          hasError: true,
          errorBannerTitle: 'Error'
        });

        // when
        selection.select(elementRegistry.get('ServiceTask_1'));

        // then
        await waitFor(async () => {
          expect(screen.getByRole('alert')).to.exist;
        });

        const title = document.querySelector('[data-slot="alert-title"]');

        expect(title).to.exist;
        expect(title.textContent).to.equal('Error');
      }));

    });


    describe('input error', function() {

      it('should show input error placeholder and editor error state', inject(async function(elementRegistry, selection) {

        // given
        renderTaskTesting({
          config: {
            input: { ServiceTask_3: '{' },
            output: {}
          }
        });

        // when
        selection.select(elementRegistry.get('ServiceTask_3'));

        // then
        await waitFor(() => {
          expect(screen.getByText('Fix the input before executing.')).to.exist;
        });

        // input group is expanded and the editor shows the error state
        const editor = document.querySelector('.code__editor--error');

        expect(editor).to.exist;

        const button = await screen.findByTestId('test-task-btn');

        expect(button.getAttribute('data-variant')).to.equal('secondary');
      }));


      it('should not start execution when clicking "Execute"', inject(async function(elementRegistry, selection) {

        // given
        const deploySpy = sinon.spy(() => new Promise(() => {}));

        renderTaskTesting({
          config: {
            input: { ServiceTask_3: '{' },
            output: {}
          },
          api: {
            deploy: deploySpy
          }
        });

        // when
        selection.select(elementRegistry.get('ServiceTask_3'));

        const button = await screen.findByTestId('test-task-btn');

        await waitFor(() => {
          expect(screen.getByText('Fix the input before executing.')).to.exist;
        });

        button.click();

        // then
        await waitFor(() => {
          expect(deploySpy).not.to.have.been.called;
        });
      }));

    });

  });


  describe('event callbacks', function() {

    let clock;

    afterEach(function() {
      clock?.restore();
      clock = null;
    });

    it('should call onTaskExecutionStarted when task execution starts', inject(async function(elementRegistry, selection) {

      // given
      const onTaskExecutionStarted = sinon.spy();

      const api = {
        deploy: sinon.spy(() => new Promise(() => {})),
      };

      renderTaskTesting({
        onTaskExecutionStarted,
        api
      });

      // when
      selection.select(elementRegistry.get('ServiceTask_3'));

      const button = await screen.findByTestId('test-task-btn');

      button.click();

      // then
      await waitFor(() => {
        expect(onTaskExecutionStarted).to.have.been.calledOnce;
      });

      expect(onTaskExecutionStarted).to.have.been.calledOnce;
      expect(onTaskExecutionStarted).to.have.been.calledWithMatch(elementRegistry.get('ServiceTask_3'));
    }));


    it('should call onTaskExecutionFinished with error when deployment fails', inject(async function(elementRegistry, selection) {

      // given
      const onTaskExecutionFinished = sinon.spy();

      const api = {
        deploy: sinon.spy(() => Promise.resolve(createDeployResponse({ success: false, error: 'Deployment failed' }))),
      };

      renderTaskTesting({
        onTaskExecutionFinished,
        api
      });

      // when
      selection.select(elementRegistry.get('ServiceTask_3'));

      const button = await screen.findByTestId('test-task-btn');

      button.click();

      // then
      await waitFor(() => {
        expect(api.deploy).to.have.been.called;
      });

      await waitFor(() => {
        expect(onTaskExecutionFinished).to.have.been.calledOnce;
      });

      expect(onTaskExecutionFinished).to.have.been.calledWithMatch(elementRegistry.get('ServiceTask_3'), {
        success: false,
        reason: TASK_EXECUTION_FINISHED_REASON.ERROR,
        error: {
          message: 'Failed to deploy process definition',
          response: 'Deployment failed'
        }
      });
    }));


    it('should call onTaskExecutionFinished with error when start instance fails', inject(async function(elementRegistry, selection) {

      // given
      const onTaskExecutionFinished = sinon.spy();

      const api = {
        deploy: sinon.spy(() => Promise.resolve(createDeployResponse())),
        startInstance: sinon.spy(() => Promise.resolve(createStartInstanceResponse({ success: false, error: 'Start instance failed' }))),
      };

      renderTaskTesting({
        onTaskExecutionFinished,
        api
      });

      // when
      selection.select(elementRegistry.get('ServiceTask_3'));

      const button = await screen.findByTestId('test-task-btn');

      button.click();

      // then
      await waitFor(() => {
        expect(api.startInstance).to.have.been.called;
      });

      await waitFor(() => {
        expect(onTaskExecutionFinished).to.have.been.calledOnce;
      });

      expect(onTaskExecutionFinished).to.have.been.calledWithMatch(elementRegistry.get('ServiceTask_3'), {
        success: false,
        reason: TASK_EXECUTION_FINISHED_REASON.ERROR,
        error: {
          message: 'Failed to start process instance',
          response: 'Start instance failed'
        }
      });
    }));


    it('should call onTaskExecutionFinished when task execution finishes with success', inject(async function(elementRegistry, selection) {

      // given
      clock = getClock();

      const onTaskExecutionFinished = sinon.spy();

      const api = {
        deploy: sinon.spy(() => Promise.resolve(createDeployResponse())),
        getChildProcessInstances: sinon.spy(() => Promise.resolve(createGetChildProcessInstancesResponse())),
        getProcessInstance: sinon.spy(() => Promise.resolve(createGetProcessInstanceResponse({
          response: {
            items: [ createProcessInstanceDetails({ state: 'TERMINATED' }) ]
          }
        }))),
        getProcessInstanceElementInstances: sinon.spy(() => Promise.resolve(createGetProcessInstanceElementInstancesResponse({
          response: {
            items: [ createElementInstanceDetails({ elementId: 'ServiceTask_3', state: 'COMPLETED' }) ]
          }
        }))),
        getProcessInstanceIncident: sinon.spy(() => Promise.resolve(createGetProcessInstanceIncidentResponse())),
        getProcessInstanceJobs: sinon.spy(() => Promise.resolve(createGetProcessInstanceJobsResponse())),
        getProcessInstanceMessageSubscriptions: sinon.spy(() => Promise.resolve(createGetProcessInstanceMessageSubscriptionsResponse())),
        getProcessInstanceUserTasks: sinon.spy(() => Promise.resolve(createGetProcessInstanceUserTasksResponse())),
        getProcessInstanceVariables: sinon.spy(() => Promise.resolve(createGetProcessInstanceVariablesResponse())),
        startInstance: sinon.spy(() => Promise.resolve(createStartInstanceResponse()))
      };

      renderTaskTesting({
        operateBaseUrl: 'https://camunda.com',
        onTaskExecutionFinished,
        api
      });

      // when
      selection.select(elementRegistry.get('ServiceTask_3'));

      const button = await screen.findByTestId('test-task-btn');

      button.click();

      // then
      await clock.tickAsync(POLL_INTERVAL_MS);

      expect(onTaskExecutionFinished).to.have.been.calledOnce;
      expect(onTaskExecutionFinished).to.have.been.calledWithMatch(elementRegistry.get('ServiceTask_3'), {
        success: true
      });
    }));


    it('should record the output before calling onTaskExecutionFinished', inject(async function(elementRegistry, selection) {

      // given
      clock = getClock();

      const onConfigChanged = sinon.spy();
      const onTaskExecutionFinished = sinon.spy();

      renderTaskTesting({
        operateBaseUrl: 'https://camunda.com',
        onConfigChanged,
        onTaskExecutionFinished,
        api: createSuccessfulApi()
      });

      selection.select(elementRegistry.get('ServiceTask_3'));

      const button = await screen.findByTestId('test-task-btn');

      // when
      button.click();

      await clock.tickAsync(POLL_INTERVAL_MS);

      // then
      const outputCalls = onConfigChanged.getCalls().filter(call => 'ServiceTask_3' in call.args[0].output);

      expect(outputCalls).to.have.length(2);
      expect(outputCalls[0].args[0].output.ServiceTask_3).to.be.null;

      const output = outputCalls[1].args[0].output.ServiceTask_3;

      expect(output).to.include({ success: true });
      expect(output.operateUrl).to.match(/^https:\/\/camunda\.com\/processes\//);
      expect(output.executionLog).not.to.be.empty;

      expect(onTaskExecutionFinished).to.have.been.calledOnce;
      expect(outputCalls[1].calledBefore(onTaskExecutionFinished.firstCall)).to.be.true;
    }));


    it('should call onTaskExecutionFinished when task execution finishes with incident', inject(async function(elementRegistry, selection) {

      // given
      clock = getClock();

      const onTaskExecutionFinished = sinon.spy();

      const api = {
        deploy: sinon.spy(() => Promise.resolve(createDeployResponse())),
        getChildProcessInstances: sinon.spy(() => Promise.resolve(createGetChildProcessInstancesResponse())),
        getProcessInstance: sinon.spy(() => Promise.resolve(createGetProcessInstanceResponse({
          response: {
            items: [ createProcessInstanceDetails({ state: 'ACTIVE', hasIncident: true }) ]
          }
        }))),
        getProcessInstanceElementInstances: sinon.spy(() => Promise.resolve(createGetProcessInstanceElementInstancesResponse())),
        getProcessInstanceIncident: sinon.spy(() => Promise.resolve(createGetProcessInstanceIncidentResponse({
          response: {
            items: [ createGetProcessInstanceIncidentResponse({
              elementId: 'ServiceTask_3',
              errorMessage: 'No retries left',
              errorType: 'JOB_NO_RETRIES'
            }) ]
          }
        }))),
        getProcessInstanceJobs: sinon.spy(() => Promise.resolve(createGetProcessInstanceJobsResponse())),
        getProcessInstanceMessageSubscriptions: sinon.spy(() => Promise.resolve(createGetProcessInstanceMessageSubscriptionsResponse())),
        getProcessInstanceUserTasks: sinon.spy(() => Promise.resolve(createGetProcessInstanceUserTasksResponse())),
        getProcessInstanceVariables: sinon.spy(() => Promise.resolve(createGetProcessInstanceVariablesResponse())),
        startInstance: sinon.spy(() => Promise.resolve(createStartInstanceResponse()))
      };

      renderTaskTesting({
        operateBaseUrl: 'https://camunda.com',
        onTaskExecutionFinished,
        api
      });

      // when
      selection.select(elementRegistry.get('ServiceTask_3'));

      const button = await screen.findByTestId('test-task-btn');

      button.click();

      // then
      await clock.tickAsync(POLL_INTERVAL_MS);

      expect(onTaskExecutionFinished).to.have.been.calledOnce;
      expect(onTaskExecutionFinished).to.have.been.calledWithMatch(elementRegistry.get('ServiceTask_3'), {
        success: false,
        reason: TASK_EXECUTION_FINISHED_REASON.INCIDENT,
        incident: {
          errorMessage: 'No retries left',
          errorType: 'JOB_NO_RETRIES'
        }
      });
    }));


    it('should call onTaskExecutionFinished with reason "user.selectionChanged" when selection changes during task execution', inject(async function(elementRegistry, selection) {

      // given
      const onTaskExecutionFinished = sinon.spy();

      const api = {
        deploy: sinon.spy(() => new Promise(() => {})),
      };

      renderTaskTesting({
        onTaskExecutionFinished,
        api
      });

      selection.select(elementRegistry.get('ServiceTask_3'));

      const button = await screen.findByTestId('test-task-btn');

      button.click();

      await waitFor(() => {
        expect(api.deploy).to.have.been.called;
      });

      // when
      selection.select(elementRegistry.get('ServiceTask_1'));

      // then
      await waitFor(() => {
        expect(onTaskExecutionFinished).to.have.been.calledOnce;
      });

      expect(onTaskExecutionFinished).to.have.been.calledWithMatch(elementRegistry.get('ServiceTask_3'), {
        success: false,
        reason: TASK_EXECUTION_FINISHED_REASON.USER_SELECTION_CHANGED
      });
    }));


    it('should call onTaskExecutionFinished with reason "user.cancel" when task execution is manually canceled by the user', inject(async function(elementRegistry, selection) {

      // given
      const onTaskExecutionFinished = sinon.spy();

      const api = {
        deploy: sinon.spy(() => new Promise(() => {})),
      };

      renderTaskTesting({
        onTaskExecutionFinished,
        api
      });

      selection.select(elementRegistry.get('ServiceTask_3'));

      const button = await screen.findByTestId('test-task-btn');

      button.click();

      await waitFor(() => {
        expect(api.deploy).to.have.been.called;
      });

      await waitFor(() => {
        expect(button.textContent).to.equal('Cancel');
      });

      // when
      button.click();

      // then
      await waitFor(() => {
        expect(onTaskExecutionFinished).to.have.been.calledOnce;
      });

      expect(onTaskExecutionFinished).to.have.been.calledWithMatch(elementRegistry.get('ServiceTask_3'), {
        success: false,
        reason: TASK_EXECUTION_FINISHED_REASON.USER_CANCEL
      });
    }));

  });


  describe('Test button', function() {

    it('should start execution when connection configured and onTestTask not provided',
      inject(async function(elementRegistry, selection) {

        // given
        const spy = sinon.spy(() => new Promise(() => {}));

        renderTaskTesting({
          onTestTask: null,
          api: {
            deploy: spy
          }
        });

        selection.select(elementRegistry.get('ServiceTask_1'));

        // when
        const button = await screen.findByTestId('test-task-btn');

        button.click();

        // then
        await waitFor(() => {
          expect(spy).to.have.been.called;
        });
      }));


    it('should start execution when connection configured and onTestTask provided (return true)',
      inject(async function(elementRegistry, selection) {

        // given
        const spy = sinon.spy(() => new Promise(() => {}));

        renderTaskTesting({
          onTestTask: async () => true,
          api: {
            deploy: spy
          }
        });

        selection.select(elementRegistry.get('ServiceTask_1'));

        // when
        const button = await screen.findByTestId('test-task-btn');

        button.click();

        // then
        await waitFor(() => {
          expect(spy).to.have.been.called;
        });
      }));


    it('should disable _Execute_ button while awaiting onTestTask',
      inject(async function(elementRegistry, selection) {

        // given
        const spy = sinon.spy(() => new Promise(() => {}));

        let resolveOnTestTask;

        const onTestTaskPromise = new Promise((resolve) => {
          resolveOnTestTask = resolve;
        });

        const onTestTask = async () => {
          await onTestTaskPromise;
          return true;
        };

        renderTaskTesting({
          onTestTask,
          api: {
            deploy: spy
          }
        });

        selection.select(elementRegistry.get('ServiceTask_1'));

        // when
        const button = await screen.findByTestId('test-task-btn');

        await waitFor(() => {
          expect(button.getAttribute('disabled')).not.to.exist;
        });

        button.click();

        // then
        await waitFor(() => {
          expect(button.getAttribute('disabled')).to.exist;
        });

        // when
        resolveOnTestTask(true);

        // then
        await waitFor(() => {
          expect(spy).to.have.been.called;
        });

        await waitFor(() => {
          expect(button.getAttribute('disabled')).not.to.exist;
        });
      }));


    it('should not start execution when connection configured and onTestTask provided (return false)',
      inject(async function(elementRegistry, selection) {

        // given
        const spy = sinon.spy(() => new Promise(() => {}));

        renderTaskTesting({
          onTestTask: async () => false,
          api: {
            deploy: spy
          }
        });

        selection.select(elementRegistry.get('ServiceTask_1'));

        // when
        const button = await screen.findByTestId('test-task-btn');

        button.click();

        // then
        await waitFor(() => {
          expect(spy).not.to.have.been.called;
        });
      }));


    it('should cancel execution when task is executing',
      inject(async function(elementRegistry, selection) {

        // given
        const spy = sinon.spy(() => new Promise(() => {}));

        renderTaskTesting({
          onTestTask: null,
          api: {
            deploy: spy
          }
        });

        selection.select(elementRegistry.get('ServiceTask_1'));

        // when
        let button = await screen.findByTestId('test-task-btn');

        expect(button.textContent).to.equal('Execute');

        button.click();

        // then
        await waitFor(() => {
          expect(spy).to.have.been.called;
        });

        // when
        button = await screen.findByTestId('test-task-btn');

        await waitFor(() => {
          expect(button.textContent).to.equal('Cancel');
        });

        button.click();

        // then
        await waitFor(() => {
          expect(button.textContent).to.equal('Execute');
        });
      }));

  });


  describe('configure button', function() {

    it('should render if onConfigure provided', inject(async function(elementRegistry, selection) {

      // given
      const spy = sinon.spy();

      renderTaskTesting({
        onConfigure: spy
      });

      // when
      selection.select(elementRegistry.get('ServiceTask_1'));

      // then
      await waitFor(() => {
        expect(screen.findByTestId('configure-btn')).to.exist;
      });

      // when
      const button = await screen.findByTestId('configure-btn');

      button.click();

      // then
      await waitFor(() => {
        expect(spy).to.have.been.called;
      });
    }));


    it('should not render if onConfigure not provided', inject(async function(elementRegistry, selection) {

      // given
      renderTaskTesting({});

      selection.select(elementRegistry.get('ServiceTask_1'));

      // then
      await waitFor(() => {
        expect(screen.queryByTestId('configure-btn')).not.to.exist;
      });
    }));

  });


  describe('host-owned task execution', function() {

    it('should show running state for a run started by the host', inject(async function(elementRegistry, selection, injector) {

      // given
      const api = {
        ...DEFAULT_API,
        deploy: sinon.spy(() => new Promise(() => {}))
      };

      const taskExecution = new TaskExecution(injector, api);

      renderTaskTesting({ api, taskExecution });

      const element = elementRegistry.get('ServiceTask_3');

      selection.select(element);

      await screen.findByText('Execute');

      // when
      taskExecution.executeTask(element, {});

      // then
      await screen.findByText('Cancel');
      expect(api.deploy).to.have.been.calledOnce;
    }));


    it('should initialise running state from the host execution', inject(async function(elementRegistry, selection, injector) {

      // given
      const api = {
        ...DEFAULT_API,
        deploy: sinon.spy(() => new Promise(() => {}))
      };

      const taskExecution = new TaskExecution(injector, api);

      const element = elementRegistry.get('ServiceTask_3');

      selection.select(element);

      taskExecution.executeTask(element, {});

      // when
      renderTaskTesting({ api, taskExecution });

      // then
      expect(taskExecution.getState()).to.eql(TASK_EXECUTION_STATE.DEPLOYING);
      await screen.findByText('Cancel');
    }));


    it('should not cancel the host execution on unmount', inject(async function(elementRegistry, selection, injector) {

      // given
      const api = {
        ...DEFAULT_API,
        deploy: sinon.spy(() => new Promise(() => {}))
      };

      const taskExecution = new TaskExecution(injector, api);

      const cancelSpy = sinon.spy(taskExecution, 'cancelTaskExecution');

      const { unmount } = renderTaskTesting({ api, taskExecution });

      const element = elementRegistry.get('ServiceTask_3');

      selection.select(element);

      await screen.findByText('Execute');

      taskExecution.executeTask(element, {});

      // when
      unmount();

      // then
      expect(cancelSpy).not.to.have.been.called;
      expect(taskExecution.getState()).to.eql(TASK_EXECUTION_STATE.DEPLOYING);
    }));


    it('should show the complete log of a run started before mounting', inject(async function(elementRegistry, selection, injector) {

      // given
      const api = {
        ...DEFAULT_API,
        deploy: sinon.spy(() => Promise.resolve(createDeployResponse())),
        startInstance: sinon.spy(() => Promise.resolve(createStartInstanceResponse())),
        getProcessInstance: sinon.spy(() => new Promise(() => {}))
      };

      const taskExecution = new TaskExecution(injector, api);

      const element = elementRegistry.get('ServiceTask_3');

      selection.select(element);

      await taskExecution.executeTask(element, {});

      // when
      renderTaskTesting({ api, taskExecution, operateBaseUrl: 'https://camunda.com' });

      (await screen.findByText('Timeline')).click();

      // then
      await screen.findByText('Process deployed');
      expect(screen.getByText('Process instance started')).to.exist;
      expect(screen.getByText('Open in Operate')).to.exist;

      taskExecution.cancelTaskExecution();
    }));


    describe('output', function() {

      let clock;

      afterEach(function() {
        clock?.restore();
        clock = null;
      });


      it('should show the output of a run that finished before mounting', inject(async function(elementRegistry, selection, injector) {

        // given
        clock = getClock();

        const api = createSuccessfulApi();

        const taskExecution = new TaskExecution(injector, api);

        let config = DEFAULT_CONFIG;

        recordElementOutput(taskExecution, {
          onOutput: (element, output) => {
            config = { ...config, output: { ...config.output, [ element.id ]: output } };
          }
        });

        const element = elementRegistry.get('ServiceTask_3');

        selection.select(element);

        taskExecution.executeTask(element, {});

        await clock.tickAsync(POLL_INTERVAL_MS);

        // when
        renderTaskTesting({ api, taskExecution, config });

        // then
        await screen.findByText('Execution completed');
        expect(config.output.ServiceTask_3.executionLog).to.eql(taskExecution.getExecutionLog());
        expect(screen.getByText(`${ taskExecution.getExecutionLog().length } events`)).to.exist;
      }));


      it('should show the output the host records, recorded once', inject(async function(elementRegistry, selection, injector) {

        // given
        clock = getClock();

        const api = createSuccessfulApi();

        const taskExecution = new TaskExecution(injector, api);

        const onOutput = sinon.spy();
        const onTaskExecutionFinished = sinon.spy();

        const setOutputSpy = sinon.spy(ElementConfig.prototype, 'setOutputConfigForElement');

        render(<HostTaskTesting
          api={ api }
          taskExecution={ taskExecution }
          onOutput={ onOutput }
          onTaskExecutionFinished={ onTaskExecutionFinished }
        />);

        const element = elementRegistry.get('ServiceTask_3');

        selection.select(element);

        await screen.findByText('Execute');

        // when
        taskExecution.executeTask(element, {});

        await clock.tickAsync(POLL_INTERVAL_MS);

        // then
        await screen.findByText('Execution completed');

        expect(onOutput).to.have.been.calledTwice;
        expect(onOutput.firstCall).to.have.been.calledWith(element, null);
        expect(onOutput.secondCall.args[1]).to.include({ success: true });

        expect(setOutputSpy).not.to.have.been.called;
        expect(onTaskExecutionFinished).not.to.have.been.called;

        setOutputSpy.restore();
      }));


      it('should not record the output of a run the user starts', inject(async function(elementRegistry, selection, injector) {

        // given
        clock = getClock();

        const api = createSuccessfulApi();

        const taskExecution = new TaskExecution(injector, api);

        const onOutput = sinon.spy();
        const onTaskExecutionStarted = sinon.spy();
        const onTaskExecutionFinished = sinon.spy();

        const setOutputSpy = sinon.spy(ElementConfig.prototype, 'setOutputConfigForElement');

        render(<HostTaskTesting
          api={ api }
          taskExecution={ taskExecution }
          onOutput={ onOutput }
          onTaskExecutionStarted={ onTaskExecutionStarted }
          onTaskExecutionFinished={ onTaskExecutionFinished }
        />);

        selection.select(elementRegistry.get('ServiceTask_3'));

        const button = await screen.findByTestId('test-task-btn');

        // when
        button.click();

        await clock.tickAsync(POLL_INTERVAL_MS);

        // then
        await screen.findByText('Execution completed');

        expect(onTaskExecutionStarted).to.have.been.calledOnce;
        expect(onOutput).to.have.been.calledTwice;
        expect(setOutputSpy).not.to.have.been.called;
        expect(onTaskExecutionFinished).not.to.have.been.called;

        setOutputSpy.restore();
      }));


      it('should keep a host run going while no element is selected', inject(async function(elementRegistry, injector) {

        // given
        clock = getClock();

        const api = createSuccessfulApi();

        const taskExecution = new TaskExecution(injector, api);

        const finishedSpy = sinon.spy();

        taskExecution.on(TASK_EXECUTION_EVENT.FINISHED, finishedSpy);

        renderTaskTesting({ api, taskExecution });

        // when
        taskExecution.executeTask(elementRegistry.get('ServiceTask_3'), {});

        await clock.tickAsync(POLL_INTERVAL_MS);

        // then
        expect(finishedSpy).to.have.been.calledOnceWith(sinon.match({ success: true }));
      }));

    });

  });

});

/** @type {TaskTestingAPI} */
const DEFAULT_API = {
  deploy: () => {},
  getProcessInstance: () => {},
  getProcessInstanceElementInstances: () => {},
  getProcessInstanceIncident: () => {},
  getProcessInstanceJobs: () => {},
  getProcessInstanceMessageSubscriptions: () => {},
  getProcessInstanceUserTasks: () => {},
  getProcessInstanceVariables: () => {},
  startInstance: () => {}
};

function renderTaskTesting(props = {}) {
  const modeler = getModeler();

  const {
    injector = modeler.get('injector'),
    api = DEFAULT_API,
    hasError,
    errorBannerTitle,
    configureTooltip,
    onConfigure,
    onTestTask,
    config = DEFAULT_CONFIG,
    onConfigChanged = () => {},
    operateBaseUrl,
    documentationUrl,
    onTaskExecutionStarted = () => {},
    onTaskExecutionFinished = () => {},
    taskExecution
  } = props;

  return render(<TaskTesting
    injector={ injector }
    api={ api }
    hasError={ hasError }
    errorBannerTitle={ errorBannerTitle }
    configureTooltip={ configureTooltip }
    onConfigure={ onConfigure }
    onTestTask={ onTestTask }
    config={ config }
    onConfigChanged={ onConfigChanged }
    operateBaseUrl={ operateBaseUrl }
    documentationUrl={ documentationUrl }
    onTaskExecutionStarted={ onTaskExecutionStarted }
    onTaskExecutionFinished={ onTaskExecutionFinished }
    taskExecution={ taskExecution }
  />);
}

/**
 * Host that owns the task execution and the config, recording output with
 * `recordElementOutput`.
 */
function HostTaskTesting({ api, taskExecution, onOutput, ...props }) {
  const [ config, setConfig ] = useState(DEFAULT_CONFIG);

  useEffect(() => recordElementOutput(taskExecution, {
    onOutput: (element, output) => {
      onOutput(element, output);

      setConfig(config => ({ ...config, output: { ...config.output, [ element.id ]: output } }));
    }
  }), [ taskExecution, onOutput ]);

  return <TaskTesting
    { ...props }
    injector={ getModeler().get('injector') }
    api={ api }
    config={ config }
    onConfigChanged={ setConfig }
    taskExecution={ taskExecution }
  />;
}

function createSuccessfulApi() {
  return {
    deploy: sinon.spy(() => Promise.resolve(createDeployResponse())),
    getChildProcessInstances: sinon.spy(() => Promise.resolve(createGetChildProcessInstancesResponse())),
    getProcessInstance: sinon.spy(() => Promise.resolve(createGetProcessInstanceResponse({
      response: {
        items: [ createProcessInstanceDetails({ state: 'TERMINATED' }) ]
      }
    }))),
    getProcessInstanceElementInstances: sinon.spy(() => Promise.resolve(createGetProcessInstanceElementInstancesResponse({
      response: {
        items: [ createElementInstanceDetails({ elementId: 'ServiceTask_3', state: 'COMPLETED' }) ]
      }
    }))),
    getProcessInstanceIncident: sinon.spy(() => Promise.resolve(createGetProcessInstanceIncidentResponse())),
    getProcessInstanceJobs: sinon.spy(() => Promise.resolve(createGetProcessInstanceJobsResponse())),
    getProcessInstanceMessageSubscriptions: sinon.spy(() => Promise.resolve(createGetProcessInstanceMessageSubscriptionsResponse())),
    getProcessInstanceUserTasks: sinon.spy(() => Promise.resolve(createGetProcessInstanceUserTasksResponse())),
    getProcessInstanceVariables: sinon.spy(() => Promise.resolve(createGetProcessInstanceVariablesResponse())),
    startInstance: sinon.spy(() => Promise.resolve(createStartInstanceResponse()))
  };
}

function getClock() {

  // Only fake setTimeout/setInterval, leave requestAnimationFrame for React
  return sinon.useFakeTimers({ shouldAdvanceTime: true, toFake: [ 'setTimeout', 'setInterval' ] });
}
