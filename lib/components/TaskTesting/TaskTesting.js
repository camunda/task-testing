/**
 * @import {
 *   Element
 * } from 'bpmn-js/lib/model/Types';
 *
 * @import {
 *   Config,
 *   ElementOutput,
 *   ElementOutputVariables,
 *   ExecutionLogEntry,
 *   InstanceStartedStatusData,
 *   TaskExecutionApi,
 *   TaskExecutionFinishedResult,
 *   TaskExecutionEventListeners,
 *   TaskExecutionState
 * } from '../../types';
 */

import React, { useCallback, useContext, useEffect, useMemo, useState, useRef } from 'react';

import {
  Badge,
  Button,
  C4Provider,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  EmptyState,
  IconButton,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger
} from '@camunda/design-system';

import Link from '../shared/Link';
import Spinner from '../shared/Spinner';

import {
  ChevronDown,
  ChevronRight,
  MousePointer2 as Cursor,
  Play as PlayFilledAlt,
  Settings,
  CircleStop as StopFilledAlt,
  TriangleAlert
} from '@camunda/design-system/icons';

import classNames from 'classnames';

import { useSelectedElement } from '../../hooks/useSelectedElement';

import { ElementConfig } from '../../ElementConfig';
import { ElementVariables } from '../../ElementVariables';

import Input from '../Input/Input';
import Output, { HeaderLink } from '../Output/Output';

import TaskExecution, { TASK_EXECUTION_EVENT, TASK_EXECUTION_STATE } from '../../TaskExecution';
import { EXECUTION_LOG_ENTRY_STATUS, EXECUTION_LOG_ENTRY_TYPE } from '../../ExecutionLog';

import { getVariables } from '../../utils/variables';
import { getElementOutput } from '../../utils/getElementOutput';

import { getOperateUrl } from '../../utils/getOperateUrl';

import '../../style/style.scss';
import { PluginContext, usePluginsProviderValue } from '../shared/plugins';

const DEFAULT_RENDER = () => null;

/**
 * @param {Object} props
 * @param {string} props.label - The tab label to display
 * @param {Function} [props.render=() => null] - Function that renders the
 * component
 * @param {React.ReactNode} [props.children] - Static content to render
 * @param {number} [props.priority=1000] - Priority for sorting, higher
 * priority means the tab is rendered left of the lower priority tabs
 * @param {boolean} [props.fullBleed=false] - Whether the tab renders foreign
 * HTML that should be quarantined in a full-bleed, scroll-isolated strip body
 * @param {Function} [props.onOpenExternal] - If provided, the strip header
 * renders a button that opens the content in its own window
 *
 * @returns {null}
 */
const PluginTab = ({ children = null, render = DEFAULT_RENDER, label, priority = 1000, fullBleed = false, onOpenExternal }) => {
  const { registerPlugin, unregisterPlugin } = useContext(PluginContext);

  useEffect(() => {
    const tab = { label, render, children, priority, fullBleed, onOpenExternal, type: 'output.body.tab' };
    registerPlugin(tab);

    return () => {
      unregisterPlugin(tab);
    };
  }, [ children, render, label, priority, fullBleed, onOpenExternal, registerPlugin, unregisterPlugin ]);

  return null;
};

/**
 * @param {Object} props
 * @param {Object} props.injector
 * @param {TaskExecutionApi} props.api
 * @param {boolean} [props.hasError] - Whether an error is present.
 * @param {string} [props.errorBannerTitle='Error'] - Title to display in the error banner when `hasError` is `true`.
 * @param {string} [props.errorBannerDescription] - Description to display in the error banner when `hasError` is `true`.
 * @param {string} props.errorBannerActionLabel - Label of the action button in the error banner, which calls `onConfigure`.
 * @param {string} [props.configureTooltip='Configure'] - Tooltip for the configure button.
 * @param {Function} [props.onConfigure] - Callback invoked when the user
 * clicks on the configure button.
 * @param {(() => boolean | Promise<boolean>)} [props.onTestTask] - Callback
 * invoked when the user clicks on the _Execute_ button. Should return `true`
 * to proceed with task execution or `false` to abort it. Can return a promise
 * resolving to a boolean.
 * @param {Config|undefined} [props.config]
 * @param {(config: Config) => void} [props.onConfigChanged] - Called when the configuration changes
 * @param {string} [props.operateBaseUrl]
 * @param {string} [props.tasklistBaseUrl]
 * @param {string} [props.documentationUrl]
 * @param {(element: Element) => void} [props.onTaskExecutionStarted] - Called with (element) when the user starts task execution
 * @param {(element: Element, result: TaskExecutionFinishedResult) => void} [props.onTaskExecutionFinished] - Called with (element, result) where result contains success and optional reason for failures. Not called for a host-owned `taskExecution`.
 * @param {TaskExecution} [props.taskExecution] - Task execution owned by the
 * host. When given, the panel uses it instead of creating its own, does not
 * cancel it on unmount, and does not record output: the host records it, e.g.
 * with `recordElementOutput`, and passes it back through `config`.
 * @param {React.ReactNode[]} [props.children=[]]
 */
export default function TaskTesting(props) {
  return (
    <C4Provider>
      <TooltipProvider>
        <TaskTestingPanel { ...props } />
      </TooltipProvider>
    </C4Provider>
  );
}

/**
 * @param {Parameters<typeof TaskTesting>[0]} props
 */
function TaskTestingPanel({
  injector,
  api,
  hasError,
  errorBannerTitle = 'Error',
  errorBannerDescription,
  errorBannerActionLabel,
  configureTooltip = 'Configure',
  onConfigure,
  onTestTask,
  config,
  onConfigChanged = () => {},
  operateBaseUrl,
  tasklistBaseUrl,
  documentationUrl,
  onTaskExecutionStarted = () => {},
  onTaskExecutionFinished = () => {},
  taskExecution: hostTaskExecution,
  children = []
}) {

  /**
   * @type {React.RefObject<ElementVariables?>}
   */
  const elementVariablesRef = useRef(null);

  /**
   * @type {React.RefObject<ElementConfig?>}
   */
  const elementConfigRef = useRef(null);

  const [ variablesForElement, setVariablesForElement ] = useState([]);

  const [ taskExecutionState, setTaskExecutionState ] = useState(
    /** @type {TaskExecutionState} */ (hostTaskExecution?.getState() ?? TASK_EXECUTION_STATE.IDLE)
  );

  /** @type {React.RefObject<TaskExecutionState>} */
  const taskExecutionStateRef = useRef(taskExecutionState);

  /**
   * @type {ReturnType<typeof useState<string>>}
   */
  const [ input, setInput ] = useState();

  /**
   * @type {ReturnType<typeof useState<ElementOutput>>}
   */
  const [ output, setOutput ] = useState();
  const [ allOutputs, setAllOutputs ] = useState({});
  const [ inputError, setInputError ] = useState(null);

  /**
   * Operate URL of the currently executing task, used to link to Operate.
   */
  const [ currentOperateUrl, setCurrentOperateUrl ] = useState(/** @type {string|null} */ (null));

  const [ element, selectionInfo ] = useSelectedElement(injector);

  /**
   * @type {React.RefObject<TaskExecution?>}
   */
  const taskExecutionRef = useRef(null);

  const [ testTaskButtonEnabled, setTestTaskButtonEnabled ] = useState(true);

  /**
   * @type {[ExecutionLogEntry[], Function]}
   */
  const [ executionLog, setExecutionLog ] = useState([]);

  /** @type {[ElementOutputVariables|null, Function]} */
  const [ currentVariables, setCurrentVariables ] = useState(/** @type {ElementOutputVariables|null} */ (null));

  /**
   * Open state of the collapsible groups, keyed by group id. Groups default
   * based on whether a run exists when no explicit value is present.
   *
   * @type {[Record<string, boolean>, React.Dispatch<React.SetStateAction<Record<string, boolean>>>]}
   */
  const [ openGroups, setOpenGroups ] = useState(/** @type {Record<string, boolean>} */ ({}));

  const toggleGroup = useCallback((key, defaultOpen = true) => {
    setOpenGroups(groups => ({ ...groups, [key]: !(groups[key] ?? defaultOpen) }));
  }, []);

  // Number of top-level keys of the parsed input JSON, shown as a summary
  // chip on the collapsed input group header
  const inputVariableCount = useMemo(() => {
    if (!input) {
      return 0;
    }

    try {
      const parsed = JSON.parse(input);

      return parsed && typeof parsed === 'object' ? Object.keys(parsed).length : 0;
    } catch {
      return 0;
    }
  }, [ input ]);

  // Initialize services once the injector is available
  useEffect(() => {
    const elementVariables = new ElementVariables(injector);
    elementVariablesRef.current = elementVariables;

    const elementConfig = new ElementConfig(injector, elementVariables, config);
    elementConfigRef.current = elementConfig;

    const taskExecution = hostTaskExecution || new TaskExecution(injector, api);
    taskExecutionRef.current = taskExecution;

    taskExecutionStateRef.current = taskExecution.getState();
    setTaskExecutionState(taskExecution.getState());

    setExecutionLog(taskExecution.getExecutionLog());

    // Attaching to a host execution mid-run misses its instance started event
    if (taskExecution.getState() !== TASK_EXECUTION_STATE.IDLE && operateBaseUrl) {
      const processInstanceKey = getProcessInstanceKey(taskExecution.getExecutionLog());

      if (processInstanceKey) {
        setCurrentOperateUrl(getOperateUrl(operateBaseUrl, processInstanceKey));
      }
    }

    return () => {
      if (!hostTaskExecution) {
        taskExecution.cancelTaskExecution();
      }
    };
  }, [ injector, hostTaskExecution ]);

  // Get input variables for the selected element
  useEffect(() => {
    if (!element || !elementVariablesRef.current) {
      return;
    }

    elementVariablesRef.current.getVariablesForElement(element).then(variables => setVariablesForElement(variables));
  }, [ element ]);

  // Subscribe to `variables.changed` event fired by the Variables Resolver
  useEffect(() => {
    if (!elementVariablesRef.current) {
      return;
    }

    const handleVariablesChanged = async () => {
      if (!element || !elementVariablesRef.current) {
        return;
      }

      const variables = await elementVariablesRef.current.getVariablesForElement(element);

      setVariablesForElement(variables);

      if (elementConfigRef.current) {
        const mergedInput = await elementConfigRef.current.getMergedInputConfigForElement(element);

        // Only update if merge was successful
        if (mergedInput !== null) {
          elementConfigRef.current.setInputConfigForElement(element, mergedInput);
        }
      }
    };

    elementVariablesRef.current.on('variables.changed', handleVariablesChanged);

    return () => {
      if (elementVariablesRef.current) {
        elementVariablesRef.current.off('variables.changed', handleVariablesChanged);
      }
    };
  }, [ element ]);

  // Listen for changes in the config from the modeler
  useEffect(() => {
    if (!elementConfigRef.current) {
      return;
    }

    const handleConfigChanged = () => {
      if (!elementConfigRef.current) {
        return;
      }

      onConfigChanged(elementConfigRef.current.getConfig());

      if (!element) {
        return;
      }

      setInput(elementConfigRef.current.getInputConfigForElement(element));
      setOutput(elementConfigRef.current.getOutputConfigForElement(element));
      setAllOutputs(elementConfigRef.current.getConfig().output);
    };

    elementConfigRef.current.on('config.changed', handleConfigChanged);

    return () => {
      if (elementConfigRef.current) {
        elementConfigRef.current.off('config.changed', handleConfigChanged);
      }
    };
  }, [ element, onConfigChanged, setAllOutputs, setInput, setOutput ]);

  // Subscribe to task execution events
  useEffect(() => {
    const taskExecution = taskExecutionRef.current;

    if (!taskExecution) {
      return;
    }

    /**
     * @type {TaskExecutionEventListeners[typeof TASK_EXECUTION_EVENT.STATE_CHANGED]}
     */
    const handleStateChanged = (state) => {
      const previousState = taskExecutionStateRef.current;

      taskExecutionStateRef.current = state;

      // Reset on every run start, also for runs started by the host
      if (previousState === TASK_EXECUTION_STATE.IDLE && state === TASK_EXECUTION_STATE.DEPLOYING) {
        setCurrentVariables(null);

        if (element && !hostTaskExecution) {
          elementConfigRef.current?.setOutputConfigForElement(element, null);
        }
      }

      setTaskExecutionState(state);

      setExecutionLog(taskExecution.getExecutionLog());
    };

    /**
     * @type {TaskExecutionEventListeners[typeof TASK_EXECUTION_EVENT.DEPLOYED]}
     */
    const handleDeployed = () => {
      setExecutionLog(taskExecution.getExecutionLog());
    };

    /**
     * @type {TaskExecutionEventListeners[typeof TASK_EXECUTION_EVENT.INSTANCE_STARTED]}
     */
    const handleInstanceStarted = (startInstanceResponse) => {
      if (startInstanceResponse.success) {
        const operateUrl = operateBaseUrl ? getOperateUrl(operateBaseUrl, startInstanceResponse.response.processInstanceKey) : null;

        setCurrentOperateUrl(operateUrl);
      }

      setExecutionLog(taskExecution.getExecutionLog());
    };

    /**
     * @type {TaskExecutionEventListeners[typeof TASK_EXECUTION_EVENT.POLLED]}
     */
    const handlePolled = (result) => {

      // Compute live variables from poll response if variables and element
      // instances were successfully fetched, otherwise keep previous live
      // variables
      if (result.variablesResponse?.success && result.elementInstancesResponse?.success) {
        const variables = getVariables(
          result.variablesResponse.response.items,
          result.elementInstancesResponse.response.items || [],
          result.processInstanceKey,
          result.elementId
        );

        setCurrentVariables(variables);
      }

      setExecutionLog(taskExecution.getExecutionLog());
    };

    /**
     * @type {TaskExecutionEventListeners[typeof TASK_EXECUTION_EVENT.FINISHED]}
     */
    const handleFinished = (result) => {
      setExecutionLog(taskExecution.getExecutionLog());

      if (hostTaskExecution) {
        return;
      }

      const elementOutput = getElementOutput(result, element, {
        operateUrl: currentOperateUrl,
        executionLog: taskExecution.getExecutionLog(),
        startedAt: taskExecution.getStartedAt(),
        finishedAt: Date.now()
      });

      if (elementOutput) {
        elementConfigRef?.current?.setOutputConfigForElement(element, elementOutput);
      }

      onTaskExecutionFinished(element, result);
    };

    taskExecution.on(TASK_EXECUTION_EVENT.FINISHED, handleFinished);
    taskExecution.on(TASK_EXECUTION_EVENT.DEPLOYED, handleDeployed);
    taskExecution.on(TASK_EXECUTION_EVENT.INSTANCE_STARTED, handleInstanceStarted);
    taskExecution.on(TASK_EXECUTION_EVENT.POLLED, handlePolled);
    taskExecution.on(TASK_EXECUTION_EVENT.STATE_CHANGED, handleStateChanged);

    return () => {
      taskExecution.off(TASK_EXECUTION_EVENT.STATE_CHANGED, handleStateChanged);
      taskExecution.off(TASK_EXECUTION_EVENT.DEPLOYED, handleDeployed);
      taskExecution.off(TASK_EXECUTION_EVENT.INSTANCE_STARTED, handleInstanceStarted);
      taskExecution.off(TASK_EXECUTION_EVENT.POLLED, handlePolled);
      taskExecution.off(TASK_EXECUTION_EVENT.FINISHED, handleFinished);
    };
  }, [ element, operateBaseUrl, currentOperateUrl, onTaskExecutionFinished, hostTaskExecution ]);

  useEffect(() => {
    if (config && elementConfigRef.current) {
      if (JSON.stringify(config) !== JSON.stringify(elementConfigRef.current.getConfig())) {
        elementConfigRef.current.setConfig(config);
      }
    }
  }, [ config ]);

  useEffect(() => {

    // Reset group open state so the new element's defaults apply
    setOpenGroups({});

    if (!element) {
      setInput(undefined);

      return;
    }

    elementConfigRef?.current?.getMergedInputConfigForElement(element).then(
      merged => {
        if (merged !== null) {
          setInput(merged);
        } else {
          setInput(elementConfigRef?.current?.getInputConfigForElement(element));
        }
      }
    );
    setOutput(elementConfigRef?.current?.getOutputConfigForElement(element));
  }, [ element ]);

  const pluginsProviderValue = usePluginsProviderValue();

  const handleSetInput = useCallback((newInput) => {
    if (element && elementConfigRef.current) {
      elementConfigRef.current.setInputConfigForElement(element, newInput);
    }
  }, [ element ]);

  const handleResetInput = useCallback(async () => {
    if (element && elementConfigRef.current) {
      const prefilled = await elementConfigRef.current.getDefaultInputForElement(element);
      elementConfigRef.current.setInputConfigForElement(element, prefilled);
    }
  }, [ element ]);

  const handleExecuteTask = async () => {
    if (inputError
      || !element
      || !taskExecutionRef.current
      || !elementConfigRef.current) {
      return;
    }

    onTaskExecutionStarted(element);

    // Collapse the input group to focus on the run card
    setOpenGroups(groups => ({ ...groups, input: false }));

    const inputConfig = elementConfigRef.current.getInputConfigForElement(element);

    taskExecutionRef.current.executeTask(element, JSON.parse(inputConfig));
  };

  const handleCancelTaskExecution = () => {
    taskExecutionRef?.current?.cancelTaskExecution();
  };

  const handleResetOutput = useCallback(() => {
    if (element && elementConfigRef.current) {
      elementConfigRef.current.resetOutputConfigForElement(element);

      // No run exists after reset, expand the input group
      setOpenGroups(groups => ({ ...groups, input: true }));
    }
  }, [ element ]);

  if (!config) {
    return (
      <div className="task-testing__container task-testing__container--empty">
        <EmptyState size="sm" headingLevel={ 3 } heading="Configuring..." icon={ <Spinner /> } />
      </div>
    );
  }

  if (!element && selectionInfo) {
    return (
      <div className="task-testing__container task-testing__container--empty">
        <EmptyState
          size="sm"
          headingLevel={ 3 }
          heading={ selectionInfo.title || selectionInfo.message }
          description={ selectionInfo.title ? selectionInfo.message : undefined }
          icon={ <Cursor aria-hidden="true" /> }
          action={ documentationUrl && <Link href={ documentationUrl } target="_blank">Learn more</Link> }
        />
      </div>
    );
  }

  const showTooltip = hasError || !!inputError;
  const tooltipLabel = hasError ? errorBannerTitle : inputError;

  const isTaskExecuting = taskExecutionState !== TASK_EXECUTION_STATE.IDLE;

  // The input group is expanded when there is no run yet or the input has an
  // error, and collapsed once a run exists
  const inputOpen = openGroups.input ?? (!output || !!inputError);

  const inputBadge = inputError
    ? <TriangleAlert size={ 16 } className="task-testing-group__badge--error" aria-hidden="true" />
    : inputVariableCount > 0
      ? <Badge variant="neutral" className="task-testing-group__badge">{ inputVariableCount } { inputVariableCount === 1 ? 'variable' : 'variables' }</Badge>
      : null;

  /**
   * Handle clicking the _Execute_ button. If a task is currently executing,
   * it cancels the execution. If no task is executing, it either invokes the
   * `onTestTask` callback (if provided) or proceeds with task execution
   * directly (if the connection is configured). If the `onTestTask` callback
   * is provided, it is expected to return a boolean or a promise that resolves
   * to a boolean - `true` to proceed with task execution or `false` to abort
   * it.
   *
   * @returns {Promise<void>}
   */
  const handleTestTask = async () => {
    if (isTaskExecuting) {

      // cancel task execution
      handleCancelTaskExecution();

      return;
    }

    if (onTestTask) {

      // await result from onTestTask callback and disable _Execute_ button while waiting
      setTestTaskButtonEnabled(false);

      if (await onTestTask()) {
        handleExecuteTask();
      }

      setTestTaskButtonEnabled(true);
    } else if (!hasError) {

      // proceed with task execution
      handleExecuteTask();
    }
  };


  const testTaskButton = (
    <Button
      data-testid="test-task-btn"
      variant={ showTooltip || isTaskExecuting ? 'secondary' : 'default' }
      size="sm"
      onClick={ handleTestTask }
      disabled={ !testTaskButtonEnabled }>
      { isTaskExecuting ? <StopFilledAlt aria-hidden="true" /> : <PlayFilledAlt aria-hidden="true" /> }
      {isTaskExecuting ? 'Cancel' : 'Execute'}
    </Button>
  );

  return (
    <PluginContext.Provider value={ pluginsProviderValue }>
      <div className="task-testing__container">
        <div className="task-testing__container--header">
          <div className="task-testing__header-actions">
            { showTooltip ? (
              <Tooltip>
                <TooltipTrigger asChild>{ testTaskButton }</TooltipTrigger>
                <TooltipContent side="bottom" align="start">{ tooltipLabel }</TooltipContent>
              </Tooltip>
            ) : testTaskButton }
          </div>
          <div className="task-testing__header-actions-right">
            {
              onConfigure && <IconButton
                data-testid="configure-btn"
                variant="ghost"
                size="sm"
                label={ configureTooltip }
                icon={ Settings }
                onClick={ () => onConfigure() }
                disabled={ isTaskExecuting }
              />
            }
          </div>
        </div>
        <div className="task-testing__container--body">
          <Output
            element={ element }
            isConnectionConfigured={ !hasError }
            errorBannerTitle={ errorBannerTitle }
            errorBannerDescription={ errorBannerDescription }
            errorBannerActionLabel={ errorBannerActionLabel }
            onConfigure={ onConfigure }
            inputError={ inputError }
            isTaskExecuting={ isTaskExecuting }
            currentVariables={ currentVariables }
            output={ output }
            currentOperateUrl={ currentOperateUrl }
            onResetOutput={ handleResetOutput }
            taskExecutionState={ taskExecutionState }
            executionLog={ isTaskExecuting ? executionLog : (output?.executionLog || []) }
            operateBaseUrl={ operateBaseUrl }
            tasklistBaseUrl={ tasklistBaseUrl }
            executionStartedAt={ taskExecutionRef.current?.getStartedAt() ?? null }
          />
          <CollapsibleGroup
            label="Input"
            open={ inputOpen }
            badge={ !inputOpen ? inputBadge : null }
            onToggle={ () => toggleGroup('input', !output || !!inputError) }
          >
            <Input
              allOutputs={ allOutputs }
              input={ input }
              onErrorChange={ setInputError }
              onResetInput={ handleResetInput }
              onSetInput={ handleSetInput }
              variablesForElement={ variablesForElement }
            />
          </CollapsibleGroup>
        </div>
      </div>
      {children}
    </PluginContext.Provider>
  );
}


TaskTesting.Tab = PluginTab;
TaskTesting.Link = HeaderLink;


/**
 * Collapsible group that stacks the task testing sections vertically, similar
 * to the groups in the properties panel.
 *
 * @param {Object} props
 * @param {string} props.label - The group header label.
 * @param {boolean} [props.open=true] - Whether the group is expanded.
 * @param {(open: boolean) => void} [props.onToggle] - Called with the new open state when the group is toggled.
 * @param {React.ReactNode} [props.badge] - Optional badge rendered on the right side of the header.
 * @param {React.ReactNode} props.children - The group content.
 * @returns {React.ReactElement} The rendered collapsible group.
 */
function CollapsibleGroup({ label, open = true, onToggle = () => {}, badge = null, children }) {
  return (
    <Collapsible
      className={ classNames('task-testing-group', { 'task-testing-group--open': open }) }
      open={ open }
      onOpenChange={ onToggle }
    >
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="task-testing-group__header"
        >
          <span className="task-testing-group__toggle">
            { open ? <ChevronDown size={ 16 } /> : <ChevronRight size={ 16 } /> }
          </span>
          <span className="task-testing-group__title">{ label }</span>
          { badge }
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="task-testing-group__content">
        { children }
      </CollapsibleContent>
    </Collapsible>
  );
}

/**
 * @param {ExecutionLogEntry[]} executionLog
 *
 * @returns {string|undefined}
 */
function getProcessInstanceKey(executionLog) {
  const entry = executionLog.find(entry => entry.type === EXECUTION_LOG_ENTRY_TYPE.STATUS
    && entry.status === EXECUTION_LOG_ENTRY_STATUS.INSTANCE_STARTED);

  return /** @type {InstanceStartedStatusData|undefined} */ (entry?.data)?.processInstanceKey;
}

