"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import { indiaDateTime } from "@/lib/adminTime";
import { downloadCatalogCsv } from "@/lib/catalogCsv";
import { taskModules, taskStatuses, type TeamTask } from "@/lib/teamTasks";
import { assignTeamTask, readTaskActivity, updateTeamTask } from "./teamActions";
import { AdminMetrics } from "./OperationSummary";

const views = ["All tasks", "Today", "Upcoming", "Completed"] as const;
const dayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", dateStyle: "short" });
const taskDay = (task: TeamTask) => dayFormat.format(new Date(task.due_at));

export function TaskStatus({ task }: { task: TeamTask }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return <>
    <select className="admin-task-status" aria-label={`Status for ${task.title}`} value={task.status} disabled={pending} onChange={(event) => {
      const status = event.currentTarget.value;
      setError("");
      start(async () => {
        const result = await updateTeamTask(task.id, task.version, status);
        setError(result.error ?? "");
      });
    }}>
      {Object.entries(taskStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
    {error && <small role="alert">{error}</small>}
  </>;
}

export function TeamTasksWorkspace({ tasks, today, assignees }: {
  tasks: TeamTask[]; today: string; assignees: { id: string; name: string }[];
}) {
  const [view, setView] = useState<(typeof views)[number]>("All tasks");
  const [employee, setEmployee] = useState("");
  const [priority, setPriority] = useState("");
  const [selected, setSelected] = useState<TeamTask | null>(null);
  const [activity, setActivity] = useState<Awaited<ReturnType<typeof readTaskActivity>>>();
  const detail = useRef<HTMLDialogElement>(null);
  const detailRequest = useRef(0);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [due, setDue] = useState("");
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef("");
  const overdue = tasks.filter((task) => task.status !== "completed" && Date.parse(task.due_at) < Date.now());
  const rows = tasks.filter((task) => {
    const day = taskDay(task);
    const inView = view === "All tasks" || (view === "Completed" ? task.status === "completed" :
      view === "Upcoming" ? day > today && task.status !== "completed" :
        day === today || (day < today && task.status !== "completed"));
    return inView && (!employee || employee === task.assignee_id) && (!priority || priority === task.priority) && (!status || task.status === status) && (!due || day === due) &&
      `${task.title} ${task.assignee_name}`.toLowerCase().includes(query.trim().toLowerCase());
  });
  const pageCount = Math.max(1, Math.ceil(rows.length / 10));
  const currentPage = Math.min(page, pageCount);
  const first = (currentPage - 1) * 10;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setError("");
    start(async () => {
      const result = await assignTeamTask(selected?.id ?? request.current, data, selected?.version ?? null);
      if (result.error) return setError(result.error);
      form.reset();
      dialog.current?.close();
      setMessage(result.success ?? "");
    });
  }
  return <>
    <div className="admin-page-heading"><div><h1>Team tasks</h1><p>Track assignments, due times and work in progress.</p></div>
      {assignees.length > 0 && <button type="button" className="admin-primary" onClick={() => {
        setSelected(null);
        request.current = crypto.randomUUID();
        setError("");
        setMessage("");
        dialog.current?.showModal();
      }}><Plus size={16} aria-hidden="true" /> Create task</button>}
    </div>
    {message && <p role="status">{message}</p>}
    <AdminMetrics metrics={[
      { label: "Total tasks", value: tasks.length },
      { label: "Pending", value: tasks.filter((task) => task.status === "pending").length },
      { label: "In progress", value: tasks.filter((task) => task.status === "in_progress").length },
      { label: "Completed", value: tasks.filter((task) => task.status === "completed").length },
      { label: "Overdue", value: overdue.length },
    ]} />
    <div className="order-admin-tabs admin-task-tabs" aria-label="Task views">
      {views.map((name) => <button key={name} className="admin-secondary" aria-pressed={name === view} onClick={() => {
        setView(name); setDue(""); setStatus(""); setPage(1);
      }}>{name}</button>)}
    </div>
    <section className="admin-card admin-table-panel" aria-label="Team task list">
      <div className="catalog-admin-toolbar admin-table-toolbar">
        <label>Search<input type="search" placeholder="Search team tasks…" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></label>
        <label>Status<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {Object.entries(taskStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        {assignees.length > 0 && <label>Employee<select value={employee} onChange={(event) => { setEmployee(event.target.value); setPage(1); }}>
          <option value="">All employees</option>{assignees.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>}
        <label>Priority<select value={priority} onChange={(event) => { setPriority(event.target.value); setPage(1); }}>
          <option value="">All priorities</option><option value="normal">Normal</option><option value="high">High</option></select></label>
        <label>Due date<input type="date" value={due} onChange={(event) => { setDue(event.target.value); setPage(1); }} /></label>
        <button className="admin-secondary" type="button" disabled={!rows.length} onClick={() => downloadCatalogCsv("team-tasks.csv", [
          ["Task", "Owner", "Due (IST)", "Priority", "Status"], ...rows.map((task) => [
            task.title, task.assignee_name, indiaDateTime(task.due_at), task.priority, taskStatuses[task.status],
          ]),
        ])}>Export CSV</button>
      </div>
      <div className="catalog-admin-scroll"><table className="catalog-admin-table">
        <thead><tr><th>Task</th><th>Owner</th><th>Due (IST)</th><th>Priority</th><th>Status</th></tr></thead>
        <tbody>{rows.slice(first, first + 10).map((task) => <tr key={task.id}>
          <td><button type="button" className="admin-secondary" onClick={async () => {
            setSelected(task); setActivity(undefined); detail.current?.showModal();
            const requestId = ++detailRequest.current;
            const history = await readTaskActivity(task.id);
            if (requestId === detailRequest.current) setActivity(history);
          }}>{task.title}</button></td><td>{task.assignee_name}</td><td>{indiaDateTime(task.due_at)}</td>
          <td>{task.priority === "high" ? <strong>High</strong> : "Normal"}</td><td><TaskStatus task={task} /></td>
        </tr>)}</tbody>
      </table></div>
      {!rows.length && <p className="admin-table-empty">No tasks match this view.</p>}
      {!!rows.length && <div className="admin-table-footer">
        <span>Showing {first + 1}–{Math.min(first + 10, rows.length)} of {rows.length}</span>
        {pageCount > 1 && <div className="admin-row-actions">
          <button className="admin-secondary" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
          <button className="admin-secondary" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</button>
        </div>}
      </div>}
    </section>
    <dialog ref={detail} className="admin-search-dialog" aria-label="Task details">
      {selected && <div className="catalog-admin-form admin-task-form">
        <h2>{selected.title}</h2>
        <p>{selected.assignee_name} · {selected.business_module} · {indiaDateTime(selected.due_at)}</p>
        <p>{selected.description || "No description provided."}</p>
        {selected.internal_notes && <p><strong>Internal notes</strong><br/>{selected.internal_notes}</p>}
        <h3>Activity history</h3>
        {activity === undefined ? <p>Loading activity…</p> : activity === null ? <p role="alert">Activity could not be loaded.</p> :
          !activity.length ? <p>No recorded activity.</p> : <ul>{activity.map((entry) => <li key={entry.id}>
            {entry.action.replace("team_task_", "").replaceAll("_", " ")} · {indiaDateTime(entry.created_at)}</li>)}</ul>}
        <div className="admin-row-actions"><button type="button" className="admin-secondary" onClick={() => detail.current?.close()}>Close</button>
          {assignees.length > 0 && <button type="button" className="admin-primary" onClick={() => {
            detail.current?.close(); setError(""); dialog.current?.showModal();
          }}>Edit assignment</button>}</div>
      </div>}
    </dialog>
    <dialog ref={dialog} className="admin-search-dialog" aria-labelledby="assign-task-title" onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <div className="admin-search-head"><h2 id="assign-task-title">{selected ? "Edit task" : "Create task"}</h2>
        <button type="button" className="admin-icon-button" aria-label="Close assignment" disabled={pending} onClick={() => dialog.current?.close()}><X aria-hidden="true" /></button></div>
      <form key={selected?.id ?? "new"} className="catalog-admin-form admin-task-form" onSubmit={submit}>
        <label>Task<input name="title" defaultValue={selected?.title} required maxLength={120} /></label>
        <label>Owner<select name="assignee" required defaultValue={selected?.assignee_id ?? ""}><option value="" disabled>Select staff member</option>
          {assignees.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}</select></label>
        <label>Due date and time (IST)<input name="due" type="datetime-local" defaultValue={selected && new Date(Date.parse(selected.due_at) + 19_800_000).toISOString().slice(0, 16) || ""} required /></label>
        <label>Priority<select name="priority" defaultValue={selected?.priority}><option value="normal">Normal</option><option value="high">High</option></select></label>
        <label>Description<textarea name="description" maxLength={3000} defaultValue={selected?.description} /></label>
        <label>Business module<select name="module" defaultValue={selected?.business_module ?? "general"}>
          {taskModules.map((module) => <option key={module} value={module}>{module}</option>)}
        </select></label>
        <label>Internal notes<textarea name="notes" maxLength={3000} defaultValue={selected?.internal_notes} /></label>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <button className="admin-primary" disabled={pending}>{pending ? "Saving…" : "Save task"}</button>
      </form>
    </dialog>
  </>;
}
