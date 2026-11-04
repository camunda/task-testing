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
| `onTaskExecutionStarted` | `(element) => void` | no | Called when task execution starts |
| `onTaskExecutionFinished` | `(element, result) => void` | no | Called when task execution ends |
| `taskExecution` | `TaskExecution` | no | Task execution owned by the host. The panel uses it instead of creating its own, shows runs the host starts on it, and does not cancel it on unmount |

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
