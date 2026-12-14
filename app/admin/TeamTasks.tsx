"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import { indiaDateTime } from "@/lib/adminTime";
import { downloadCatalogCsv } from "@/lib/catalogCsv";
import { taskStatuses, type TeamTask } from "@/lib/teamTasks";
import { assignTeamTask, updateTeamTask } from "./teamActions";
import { AdminMetrics } from "./OperationSummary";

const views = ["Today", "Upcoming", "Completed"] as const;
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
  const [view, setView] = useState<(typeof views)[number]>("Today");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [due, setDue] = useState("");
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef("");
  const todayTasks = tasks.filter((task) => taskDay(task) === today);
  const rows = tasks.filter((task) => {
    const day = taskDay(task);
    const inView = view === "Completed" ? task.status === "completed" :
      view === "Upcoming" ? day > today && task.status !== "completed" :
        day === today || (day < today && task.status !== "completed");
    return inView && (!status || task.status === status) && (!due || day === due) &&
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
      const result = await assignTeamTask(request.current, data);
      if (result.error) return setError(result.error);
      form.reset();
      dialog.current?.close();
      setMessage(result.success ?? "");
    });
  }
  return <>
    <div className="admin-page-heading"><div><h1>Team tasks</h1><p>Track assignments, due times and work in progress.</p></div>
      {assignees.length > 0 && <button type="button" className="admin-primary" onClick={() => {
        request.current = crypto.randomUUID();
        setError("");
        setMessage("");
        dialog.current?.showModal();
      }}><Plus size={16} aria-hidden="true" /> Assign task</button>}
    </div>
    {message && <p role="status">{message}</p>}
    <AdminMetrics metrics={[
      { label: "Tasks today", value: todayTasks.length },
      { label: "Completed today", value: todayTasks.filter((task) => task.status === "completed").length },
      { label: "In progress today", value: todayTasks.filter((task) => task.status === "in_progress").length },
      { label: "Pending today", value: todayTasks.filter((task) => task.status === "pending").length },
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
          <td><b>{task.title}</b></td><td>{task.assignee_name}</td><td>{indiaDateTime(task.due_at)}</td>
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
    <dialog ref={dialog} className="admin-search-dialog" aria-labelledby="assign-task-title" onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <div className="admin-search-head"><h2 id="assign-task-title">Assign task</h2>
        <button type="button" className="admin-icon-button" aria-label="Close assignment" disabled={pending} onClick={() => dialog.current?.close()}><X aria-hidden="true" /></button></div>
      <form className="catalog-admin-form admin-task-form" onSubmit={submit}>
        <label>Task<input name="title" required maxLength={120} /></label>
        <label>Owner<select name="assignee" required defaultValue=""><option value="" disabled>Select staff member</option>
          {assignees.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}</select></label>
        <label>Due date and time (IST)<input name="due" type="datetime-local" required /></label>
        <label>Priority<select name="priority"><option value="normal">Normal</option><option value="high">High</option></select></label>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <button className="admin-primary" disabled={pending}>{pending ? "Assigning…" : "Assign task"}</button>
      </form>
    </dialog>
  </>;
}
