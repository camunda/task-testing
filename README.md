# @camunda/task-testing

[![CI](https://github.com/camunda/task-testing/actions/workflows/CI.yml/badge.svg)](https://github.com/camunda/task-testing/actions/workflows/CI.yml)

Validate a single building block of your BPMN diagram by executing it against a connected cluster.

## Usage

```js
import TaskTesting from '@camunda/task-testing';

function App() {
  ...

  <TaskTesting
    { ...props }
  >
    <TaskTesting.Tab label="My dynamic tab" render={ ({ output }) => <div>...</div> } />
    <TaskTesting.Tab label="My static tab">My static content</TaskTesting.Tab>
    <TaskTesting.Link href="https://example.com" render={ ({ output }) => <div>...</div> } />
    <TaskTesting.Link href="https://example.com">My static link</TaskTesting.Link>
  </TaskTesting>
}
```

### Props

| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `injector` | `Object` | yes | The [didi](https://github.com/nikku/didi) injector from the bpmn-js modeler |
| `api` | `TaskExecutionApi` | yes | API object with methods for deploying, starting instances, and polling |
| `hasError` | `boolean` | no | Whether an error is present |
| `config` | `Config` | no | Input/output configuration for elements |
| `onConfigChanged` | `(config: Config) => void` | no | Called when the configuration changes |
| `errorBannerTitle` | `string` | no | Title for the error banner (default: `'Error'`) |
| `errorBannerDescription` | `string` | no | Description for the error banner |
| `errorBannerActionLabel` | `string` | yes | Label of the error banner button, which calls `onConfigure` |
| `configureTooltip` | `string` | no | Tooltip for the configure button (default: `'Configure'`) |
| `onConfigure` | `Function` | no | Called when the user clicks the configure button |
| `onTestTask` | `() => boolean \| Promise<boolean>` | no | Called when the user clicks _Execute_. Return `true` to proceed, `false` to abort |
| `operateBaseUrl` | `string` | no | Base URL for Operate links |
| `tasklistBaseUrl` | `string` | no | Base URL for Tasklist links |
| `documentationUrl` | `string` | no | URL for the documentation link |
| `onTaskExecutionStarted` | `(element) => void` | no | Called when the user starts task execution from the panel |
| `onTaskExecutionFinished` | `(element, result) => void` | no | Called when task execution ends. Not called for a host-owned `taskExecution`, see [Host-owned task execution](https://github.com/camunda/task-testing#host-owned-task-execution) |
| `taskExecution` | `TaskExecution` | no | Task execution owned by the host, see [Host-owned task execution](https://github.com/camunda/task-testing#host-owned-task-execution) |

#### `TaskExecutionApi`

The `api` prop must implement the following methods. Each method should return a `{ success: true, response }` or `{ success: false, error }` object.

| Method | Description |
|--------|-------------|
| `deploy()` | Deploy the process definition |
| `startInstance(processDefinitionKey, elementId, variables)` | Start a process instance |
| `getProcessInstance(processInstanceKey)` | Search for a process instance |
| `getProcessInstanceElementInstances(processInstanceKey)` | Search element instances |
| `getProcessInstanceIncident(processInstanceKey)` | Search incidents |
| `getProcessInstanceJobs(processInstanceKey)` | Search jobs |
| `getProcessInstanceMessageSubscriptions(processInstanceKey)` | Search message subscriptions |
| `getProcessInstanceUserTasks(processInstanceKey)` | Search user tasks |
| `getProcessInstanceVariables(processInstanceKey)` | Search variables |

#### `onTaskExecutionFinished` result

The `result` parameter is a discriminated union:

- **`success: true`** — Task completed successfully. Contains `lastPolledResult` and `processInstanceKey`.
- **`success: false`** — Task did not complete successfully. Contains `reason`:
  - `'incident'` — An incident occurred (includes `incident` details)
  - `'terminated'` — Process instance was terminated
  - `'user.cancel'` — User clicked cancel
  - `'user.selectionChanged'` — User selected a different element
  - `'error'` — Deployment or start failed (includes `error` with `message`)

#### Plugins

Custom tabs and links can be added as children:

- **`<TaskTesting.Tab>`** — Adds a collapsible strip to the run card, below the built-in variables and timeline strips
  - `label` (string, required) — Strip label
  - `render` (function) — Render function receiving `{ output }`, for dynamic content
  - `children` (ReactNode) — Static content (alternative to `render`)
  - `priority` (number, default `1000`) — Higher priority strips appear first
  - `fullBleed` (boolean, default `false`) — Render the content edge to edge in a fixed-height, scroll-isolated body, for foreign HTML
  - `onOpenExternal` (function) — Adds a button to the strip header that calls it with `{ element, output, isTaskExecuting, executionLog }`, e.g. to open the content in its own window

- **`<TaskTesting.Link>`** — Adds a link to the output header
  - `href` (string, required) — Link URL
  - `target` (string) — Link target (e.g. `'_blank'`)
  - `render` (function) — Render function receiving `{ output }`, for dynamic content
  - `children` (ReactNode) — Static content (alternative to `render`)
  - `priority` (number, default `1000`) — Higher priority links appear first

#### Named exports

Besides the default `TaskTesting` component, the package exports:

- **`TaskExecution`**: runs a task test, e.g. to pass as `taskExecution` and start runs from the host with `new TaskExecution(injector, api).executeTask(element, variables)`. It keeps the state of the current or last run, whether a panel shows it or not:
  - `getState()`: current state, one of `TASK_EXECUTION_STATE`
  - `getExecutionLog()`: log entries of the run, complete from its start; updated before each event is emitted
  - `getElement()`: element the run tests
  - `getStartedAt()`: time the run started, in milliseconds
- **`TASK_EXECUTION_STATE`**, **`TASK_EXECUTION_EVENT`**, **`TASK_EXECUTION_FINISHED_REASON`**: states, events, and finished reasons of a `TaskExecution`
- **`getElementOutput(result, element, { operateUrl, executionLog, startedAt, finishedAt })`**: maps a finished result to the output the panel shows for the element
- **`recordElementOutput(taskExecution, { onOutput, getOperateBaseUrl })`**: records the output of every run of a `TaskExecution`, see [Host-owned task execution](https://github.com/camunda/task-testing#host-owned-task-execution). Returns a function that stops recording

#### Host-owned task execution

By default the panel creates its own `TaskExecution`, cancels it on unmount, stores the output of each run in `config`, and calls `onTaskExecutionStarted` and `onTaskExecutionFinished`.

A host that starts runs itself, e.g. while the panel is not mounted, passes its own `TaskExecution` as `taskExecution`. Then:

- The host creates one `TaskExecution` per modeler and passes the same instance on every render. The panel attaches to it, shows the runs started by the host or the user, and does not cancel it on unmount.
- The host owns the output. The panel does not store output in `config` and does not call `onTaskExecutionFinished`. Attach `recordElementOutput` once, when creating the execution, and pass the recorded output back through `config`. `onOutput(element, output)` is called with `null` when a run starts and with the output when it finishes.
- The host reads the result of a run from `TASK_EXECUTION_EVENT.FINISHED`, and its log from `getExecutionLog()`. A panel mounted mid-run shows the complete log.
- As in the default mode, selecting another element in the modeler cancels a running test with reason `'user.selectionChanged'`. Wait for the execution to be idle before starting another run.
- The host cancels the execution when the modeler is destroyed. The panel only cancels the execution it creates itself.

```js
import TaskTesting, { TaskExecution, recordElementOutput } from '@camunda/task-testing';

const taskExecution = new TaskExecution(injector, api);

recordElementOutput(taskExecution, {
  getOperateBaseUrl: () => operateBaseUrl,
  onOutput: (element, output) => updateConfig(config => ({
    ...config,
    output: { ...config.output, [ element.id ]: output }
  }))
});

<TaskTesting
  { ...props }
  taskExecution={ taskExecution }
  config={ config }
  onConfigChanged={ updateConfig }
/>
```

[See demo](https://github.com/camunda/task-testing/tree/main/demo)

## Development

Install the dependencies and spin up a local server at [http://localhost:3000](http://localhost:3000):

```
npm install

npm start
```

It requires a Camunda 8 instance to run.

We recommend using [Camunda 8 Run](https://docs.camunda.io/docs/self-managed/quickstart/developer-quickstart/c8run/) for development.

Without further setup, the demo connects to a local Camunda 8 Run using the defaults in `demo/.env.example`. To use another cluster, copy `demo/.env.example` to `demo/.env` and fill in your cluster credentials. Machine-specific overrides can go into `demo/.env.local`. Both files are gitignored — never commit credentials.

## Build

Run all tests and build the library:

```
npm run all
```

## License 

MIT
